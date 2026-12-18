#!/usr/bin/env python3
"""Publish a PDF-native Loading-Unloading checklist from a JSON intake."""
import argparse,hashlib,json,re,shutil
from datetime import datetime,timezone
from pathlib import Path
import fitz
ROOT=Path(__file__).resolve().parents[1]
TEMPLATE_ID="IF_YETI_TD0_FTR_CKT_003"
MANIFEST=ROOT/"js/loading-unloading-pdf-manifest.js"
STATUS=ROOT/"data/loading-unloading-publication-status.json"
SW=ROOT/"service-worker.js"
EXPECTED_REFERENCE_SHA="102009e86b56a9c542ec4736a377920133429e8ddb45200fa1b1d544bab32902"
def norm(v): return re.sub(r"\s+"," ",str(v or "")).strip()
def grouped_lines(page):
 words=sorted(page.get_text("words"),key=lambda w:((w[1]+w[3])/2,w[0]));groups=[]
 for w in words:
  cy=(w[1]+w[3])/2;g=next((x for x in groups if abs(x[0]-cy)<=2),None)
  if g:g[1].append(w)
  else:groups.append([cy,[w]])
 return [(cy,sorted(ws,key=lambda w:w[0])) for cy,ws in sorted(groups,key=lambda x:x[0])]
def vertical_boundaries(page):
 xs=[]
 for d in page.get_drawings():
  for it in d.get("items",[]):
   if it[0]=="l":
    a,b=it[1],it[2]
    if abs(a.x-b.x)<=.8 and abs(a.y-b.y)>=35 and 45<=((a.x+b.x)/2)<=810:xs.append((a.x+b.x)/2)
 out=[]
 for x in sorted(xs):
  if not out or abs(x-out[-1])>1:out.append(x)
 return out
def horizontal_rules(page,left,right):
 ys=[]
 for d in page.get_drawings():
  for it in d.get("items",[]):
   if it[0]=="l":
    a,b=it[1],it[2]
    if abs(a.y-b.y)<=.8 and min(a.x,b.x)<=left+3 and max(a.x,b.x)>=right-3 and abs(a.x-b.x)>=(right-left-6):ys.append((a.y+b.y)/2)
 out=[]
 for y in sorted(ys):
  if not out or abs(y-out[-1])>1:out.append(y)
 return out
def cell_text(words,x0,x1,top,bottom):
 selected=[w for w in words if x0<=((w[0]+w[2])/2)<x1 and top-.4<=((w[1]+w[3])/2)<=bottom+.4]
 selected.sort(key=lambda w:(((w[1]+w[3])/2),w[0]));lines=[]
 for w in selected:
  cy=(w[1]+w[3])/2;line=next((x for x in lines if abs(x[0]-cy)<=2),None)
  if line:line[1].append(w)
  else:lines.append([cy,[w]])
 return norm(" ".join(" ".join(w[4] for w in sorted(ws,key=lambda z:z[0])) for _,ws in sorted(lines,key=lambda x:x[0])))
def label_y(lines,needles):
 for cy,ws in lines:
  line=norm(" ".join(w[4] for w in ws)).lower()
  if all(n in line for n in needles):return cy
 return None
def header_value_box(page,needles,page_number):
 lines=grouped_lines(page);rules=horizontal_rules(page,490.0,790.0)
 for cy,ws in lines:
  line=norm(" ".join(w[4] for w in ws)).lower()
  if not all(n in line for n in needles):continue
  label_right=max(w[2] for w in ws)
  above=[y for y in rules if y<=cy+.1];below=[y for y in rules if y>cy+.1]
  if not above or not below:return None
  top,bottom=max(above),min(below)
  xs=[]
  for drawing in page.get_drawings():
   for item in drawing.get("items",[]):
    if item[0]!="l":continue
    a,b=item[1],item[2]
    if abs(a.x-b.x)<=.8 and min(a.y,b.y)<=top+.5 and max(a.y,b.y)>=bottom-.5 and (a.x+b.x)/2>label_right+.5:
     xs.append((a.x+b.x)/2)
  edges=[]
  for x in sorted(xs):
   if not edges or abs(x-edges[-1])>1:edges.append(x)
  if len(edges)<2:return None
  left,right=edges[0],edges[1]
  if right-left<24 or bottom-top<3:return None
  return {"page":page_number,"x":round(left+.8,2),"y":round(top+.4,2),"width":round(right-left-1.6,2),"height":round(bottom-top-.8,2)}
 return None
def column_mapping(cols):
 if len(cols)==6:
  return {"passCenterX":round((cols[2]+cols[3])/2,2),"failCenterX":round((cols[3]+cols[4])/2,2),"remarksLeft":cols[4],"remarksRight":cols[5]}
 if len(cols)==7:
  return {"passCenterX":round((cols[2]+cols[3])/2,2),"failCenterX":round((cols[3]+cols[4])/2,2),"remarksLeft":cols[5],"remarksRight":cols[6]}
 raise ValueError(f"Expected six or seven checklist boundaries; detected {cols}.")
def analyse(pdf_path):
 raw=pdf_path.read_bytes();doc=fitz.open(stream=raw,filetype="pdf")
 if not doc or doc.page_count<1:raise ValueError("PDF contains no pages.")
 sections=[];row_map={};row_heights={};geometries=[];page_columns={};total=0;current=None;signature_page=None
 for pi,page in enumerate(doc):
  pn=pi+1;width,height=float(page.rect.width),float(page.rect.height)
  geometries.append({"page":pn,"width":round(width,3),"height":round(height,3),"rotation":int(page.rotation)})
  words=page.get_text("words");lines=grouped_lines(page)
  serial_lines=[(cy,ws) for cy,ws in lines if any(re.fullmatch(r"\d+\.\d+",str(w[4]).strip()) for w in ws)]
  # Signature/continuation pages are not checklist-grid pages.
  if not serial_lines:
   if pn>1 and signature_page is None:signature_page=pn
   continue
  cols=vertical_boundaries(page)
  if len(cols) not in (6,7):raise ValueError(f"Page {pn}: expected six checklist boundaries (or seven for legacy layouts); detected {cols}.")
  if page_columns:
   ref=next(iter(page_columns.values()))
   if any(abs(a-b)>1.5 for a,b in zip(ref,cols)):raise ValueError(f"Page {pn}: checklist column geometry differs from the first checklist page.")
  page_columns[pn]=cols;rules=horizontal_rules(page,cols[0],cols[-1])
  if len(rules)<5:raise ValueError(f"Page {pn}: horizontal checklist row boundaries were not detected.")
  for cy,ws in lines:
   if not ws:continue
   first=ws[0]
   if cols[1]-2<=first[0]<=cols[2]+2 and re.fullmatch(r"\d+\.",str(first[4]).strip()):
    title=norm(str(first[4]).strip()+" "+" ".join(w[4] for w in ws[1:]))
    if title:current={"title":title,"items":[]};sections.append(current)
   serial=next((w for w in ws if cols[0]-2<=((w[0]+w[2])/2)<=cols[1]+2 and re.fullmatch(r"\d+\.\d+",str(w[4]).strip())),None)
   if not serial:continue
   display_id=str(serial[4]).strip()
   if current is None:raise ValueError(f"Checkpoint {display_id} has no preceding major PDF heading.")
   before=[y for y in rules if y<cy+.1];after=[y for y in rules if y>cy+.1]
   if not before or not after:raise ValueError(f"Checkpoint {display_id} on page {pn} has no complete row boundaries.")
   top,bottom=max(before),min(after)
   if bottom-top<5 or bottom-top>80:raise ValueError(f"Checkpoint {display_id} has implausible row height.")
   cell=cell_text(words,cols[1],cols[2],top,bottom)
   match=re.search(r"Expected\s+Condition\s*:\s*",cell,re.I)
   if not match:raise ValueError(f"Checkpoint {display_id}: expected-condition text is missing from the Checklist cell.")
   task=norm(cell[:match.start()]);expected=norm(cell[match.end():])
   if not task or not expected:raise ValueError(f"Checkpoint {display_id}: task/expected-condition extraction is incomplete.")
   ident=f"p{pn:03d}-r{total+1:04d}"
   current["items"].append({"id":ident,"displayId":display_id,"title":task,"expected":expected})
   row_map[ident]=[pn,round(top,2)];row_heights[ident]=round(bottom-top,2);total+=1
 sections=[s for s in sections if s["items"]]
 if not total or not sections:raise ValueError("No PDF-defined checklist rows/sections were found.")
 ids=[i["displayId"] for s in sections for i in s["items"]]
 if len(row_map)!=total or len(set(row_map))!=total:raise ValueError("Physical checkpoint row identities are not unique.")
 if hashlib.sha256(raw).hexdigest()==EXPECTED_REFERENCE_SHA:
  counts=[len(s["items"]) for s in sections]
  if total!=21 or counts!=[6,6,4,5]:raise ValueError(f"Reference PDF regression mismatch: expected 21 checkpoints / [6,6,4,5], got {total} / {counts}.")
 header_labels={"loadingUavNameId":["uav","name/id"],"loadingFrom":["loading","location"],"loadingDate":["loading","date"],"unloadingAt":["unloading","location"],"unloadingDate":["unloading","date"]}
 header_pages=[]
 for pn,page in enumerate(doc,1):
  page_header={}
  for key,needles in header_labels.items():
   box=header_value_box(page,needles,pn)
   if box:page_header[key]=box
  if page_header:header_pages.append({"page":pn,"fields":page_header})
 header=next((entry["fields"] for entry in header_pages if entry["page"]==1),{})
 if not header.get("loadingDate") or not header.get("unloadingDate"):raise ValueError("Loading Date / Unloading Date header fields were not detected on source page 1.")
 first=geometries[0];cols=next(iter(page_columns.values()));special={}
 detected_columns=column_mapping(cols)
 required_header_keys=set(header_labels)
 header_continuations=[]
 if signature_page:
  page_two_header=next((entry for entry in header_pages if entry["page"]==signature_page),None)
  # Only use direct repeated-label overlays when every field is detected on the continuation page.
  # A partial set is replaced by one complete, reserved details block to avoid missing/duplicated values.
  if page_two_header and required_header_keys.issubset(page_two_header["fields"]):
   header_continuations=[page_two_header]
  else:
   special["continuationDetails"]={"page":signature_page,"x":53.0,"y":20.0,"width":737.0,"height":78.0}
  srules=horizontal_rules(doc[signature_page-1],53.0,791.0)
  candidates=[y for y in srules if y>100]
  if candidates:
   top=min(candidates);bottom=max(candidates)
   if bottom-top>=20:special["checkerReviewer"]={"page":signature_page,"x":106.2,"y":round(top+1,2),"width":683.0,"height":round(bottom-top-2,2)}
  if "continuationDetails" in special and "checkerReviewer" in special and special["continuationDetails"]["y"]+special["continuationDetails"]["height"]>=special["checkerReviewer"]["y"]:
   raise ValueError("Continuation details block would overlap the page-2 signature cell.")
 template={"templateId":TEMPLATE_ID,"version":"candidate","sourcePages":doc.page_count,"mappingMode":"source-pdf-overlay","pageGeometries":geometries,"page":{"width":first["width"],"height":first["height"]},"rows":row_map,"rowGeometry":{"defaultHeight":13.04,"heights":row_heights},"sourceColumns":{"boundaries":cols},"columns":detected_columns,"header":header,"headerPages":header_continuations,"fieldBoxes":{},"specialFields":special,"signatureMode":"source-signature-cell" if "checkerReviewer" in special else "append-signature-page"}
 return {"sections":sections,"template":template,"pageGeometries":geometries,"checkpointCount":total,"sectionCount":len(sections),"duplicateDisplayIds":sorted({x for x in ids if ids.count(x)>1}),"sha256":hashlib.sha256(raw).hexdigest(),"pageCount":doc.page_count}
def main():
 ap=argparse.ArgumentParser();ap.add_argument("--pdf",required=True,type=Path);args=ap.parse_args()
 if not args.pdf.is_file() or args.pdf.suffix.lower()!=".pdf":raise SystemExit("Input must be an existing PDF.")
 result=analyse(args.pdf);digest=result["sha256"];version="v-"+digest[:12]+"-g3"
 out=ROOT/"assets/templates"/TEMPLATE_ID/version;out.mkdir(parents=True,exist_ok=True)
 pdf_name="Loading-Unloading-Checklist.pdf";shutil.copyfile(args.pdf,out/pdf_name);result["template"]["version"]=version
 pkg={"packageVersion":1,"activation":{"status":"approved","approvedAt":datetime.now(timezone.utc).isoformat(),"approvedBy":"YETI Loading-Unloading PDF intake validation","approvalReference":"Automatic source-PDF structural, text and geometry validation"},"document":{"templateId":TEMPLATE_ID,"version":version,"pageCount":result["pageCount"],"pageWidth":result["pageGeometries"][0]["width"],"pageHeight":result["pageGeometries"][0]["height"],"pageGeometries":result["pageGeometries"],"orientation":"landscape" if result["pageGeometries"][0]["width"]>=result["pageGeometries"][0]["height"] else "portrait","title":"Loading & Unloading Checklist"},"sourcePdf":{"path":f"assets/templates/{TEMPLATE_ID}/{version}/{pdf_name}","sha256":digest},"template":result["template"],"sections":result["sections"],"extraction":{"method":"PyMuPDF text plus page-aware vector table geometry","checkpointCount":result["checkpointCount"],"sectionCount":result["sectionCount"],"duplicateDisplayIds":result["duplicateDisplayIds"],"numberingGaps":[]}}
 (out/"template-package.json").write_text(json.dumps(pkg,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
 MANIFEST.write_text('/* Active Loading-Unloading PDF package pointer. */\nwindow.YETI_LOADING_UNLOADING_PDF_PACKAGE_URL='+json.dumps("./"+str(out.relative_to(ROOT)/"template-package.json"))+';\n',encoding="utf-8")
 sw=SW.read_text(encoding="utf-8");sw=re.sub(r"yeti-flight-trial-shell-v(\d+)",lambda m:"yeti-flight-trial-shell-v"+str(int(m.group(1))+1),sw,count=1);SW.write_text(sw,encoding="utf-8")
 STATUS.write_text(json.dumps({"state":"published","sourceSha256":digest,"version":version,"checkpointCount":result["checkpointCount"],"sectionCount":result["sectionCount"],"pageCount":result["pageCount"],"mappingMode":"source-pdf-overlay","signatureMode":result["template"]["signatureMode"],"message":f"Published {result['checkpointCount']} checkpoints in {result['sectionCount']} PDF-defined sections.","updatedAt":datetime.now(timezone.utc).isoformat()},indent=2)+"\n",encoding="utf-8")
 print(json.dumps({"version":version,"checkpointCount":result["checkpointCount"],"sectionCount":result["sectionCount"],"sha256":digest,"sections":[{"title":s["title"],"ids":[i["displayId"] for i in s["items"]]} for s in result["sections"]],"signature":result["template"]["specialFields"].get("checkerReviewer")},indent=2))
if __name__=="__main__":main()
