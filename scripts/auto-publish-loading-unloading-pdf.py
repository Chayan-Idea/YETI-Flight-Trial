#!/usr/bin/env python3
"""Publish a PDF-native Loading-Unloading checklist from its JSON intake."""
import argparse,hashlib,json,re,shutil
from datetime import datetime,timezone
from pathlib import Path
import fitz
ROOT=Path(__file__).resolve().parents[1]
TEMPLATE_ID="IF_YETI_TD0_FTR_CKT_003"
MANIFEST=ROOT/"js/loading-unloading-pdf-manifest.js"
STATUS=ROOT/"data/loading-unloading-publication-status.json"
SW=ROOT/"service-worker.js"
def norm(s): return re.sub(r"\s+"," ",str(s or "")).strip()
def grouped_lines(page):
 words=sorted(page.get_text("words"),key=lambda w:((w[1]+w[3])/2,w[0]));groups=[]
 for w in words:
  cy=(w[1]+w[3])/2;g=next((x for x in groups if abs(x[0]-cy)<=2),None)
  if g:g[1].append(w)
  else:groups.append([cy,[w]])
 return [(cy,sorted(ws,key=lambda w:w[0])) for cy,ws in sorted(groups,key=lambda x:x[0])]
def horizontal_rules(page,table_left,table_right):
 ys=[]
 for d in page.get_drawings():
  for item in d.get("items",[]):
   if item[0]!="l":continue
   a,b=item[1],item[2]
   if abs(a.y-b.y)<=.8 and min(a.x,b.x)<=table_left+3 and max(a.x,b.x)>=table_right-3 and abs(a.x-b.x)>=(table_right-table_left-6):ys.append((a.y+b.y)/2)
 out=[]
 for y in sorted(ys):
  if not out or abs(y-out[-1])>1:out.append(y)
 return out
def vertical_boundaries(page):
 xs=[]
 for drawing in page.get_drawings():
  for item in drawing.get("items",[]):
   if item[0]!="l":continue
   a,b=item[1],item[2]
   if abs(a.x-b.x)<=.8 and abs(a.y-b.y)>=35 and 45<=((a.x+b.x)/2)<=810:xs.append((a.x+b.x)/2)
 out=[]
 for x in sorted(xs):
  if not out or abs(x-out[-1])>1:out.append(x)
 return out
def cell_text(words,x0,x1,top,bottom):
 selected=[w for w in words if x0<=((w[0]+w[2])/2)<x1 and top-.4<=((w[1]+w[3])/2)<=bottom+.4]
 selected.sort(key=lambda w:(((w[1]+w[3])/2),w[0]));lines=[]
 for w in selected:
  cy=(w[1]+w[3])/2;line=next((x for x in lines if abs(x[0]-cy)<=2),None)
  if line:line[1].append(w)
  else:lines.append([cy,[w]])
 return norm(" ".join(" ".join(w[4] for w in sorted(ws,key=lambda z:z[0])) for _,ws in sorted(lines,key=lambda x:x[0])))
def analyse(pdf_path):
 raw=pdf_path.read_bytes();doc=fitz.open(stream=raw,filetype="pdf")
 if not doc:raise ValueError("PDF contains no pages.")
 sections=[];row_map={};row_heights={};geometries=[];page_columns=[];total=0;current=None
 for pi,page in enumerate(doc):
  pn=pi+1;width,height=float(page.rect.width),float(page.rect.height)
  geometries.append({"page":pn,"width":round(width,3),"height":round(height,3),"rotation":int(page.rotation)})
  words=page.get_text("words");lines=grouped_lines(page);rules=horizontal_rules(page)
  if not rules:raise ValueError(f"Page {pn}: horizontal table boundaries were not detected.")
  events=[]
  for cy,ws in lines:
   if not ws:continue
   first=ws[0]
   if first[0]<columns[1] and re.fullmatch(r"\d+\.",str(first[4]).strip()):
    title=norm(str(first[4]).strip()+" "+" ".join(w[4] for w in ws[1:]))
    if title:events.append((cy,"section",title))
   serial=next((w for w in ws if columns[0]-2<=((w[0]+w[2])/2)<=columns[1]+2 and re.fullmatch(r"\d+\.\d+",str(w[4]).strip())),None)
   if serial:events.append((cy,"checkpoint",str(serial[4]).strip()))
  for cy,kind,value in sorted(events,key=lambda x:x[0]):
   if kind=="section":current={"title":value,"items":[]};sections.append(current);continue
   if current is None:raise ValueError(f"Checkpoint {value} has no preceding major PDF heading.")
   before=[y for y in rules if y<cy+.1];after=[y for y in rules if y>cy+.1]
   if not before or not after:raise ValueError(f"Checkpoint {value} on page {pn} has no complete row boundaries.")
   top,bottom=max(before),min(after)
   if bottom-top<5 or bottom-top>80:raise ValueError(f"Checkpoint {value} has implausible row height.")
   task=cell_text(words,columns[1],columns[2],top,bottom);expected=cell_text(words,columns[2],columns[3],top,bottom)
   if not task or not expected:raise ValueError(f"Checkpoint {value}: task/expected cell extraction is incomplete.")
   ident=f"p{pn:03d}-r{total+1:04d}"
   current["items"].append({"id":ident,"displayId":value,"title":task,"expected":expected})
   row_map[ident]=[pn,round(top,2)];row_heights[ident]=round(bottom-top,2);total+=1
 sections=[s for s in sections if s["items"]];ids=[i["displayId"] for s in sections for i in s["items"]]
 if not total or not sections:raise ValueError("No PDF-defined checklist rows/sections were found.")
 if len(row_map)!=total or len(set(row_map))!=total:raise ValueError("Physical row identities are not unique.")
 if hashlib.sha256(raw).hexdigest()=="2bbce862bcf1df55f2a5caa7f93e5705bb708cc7fb5c2292c97ddd796f296a9c":
  counts=[len(s["items"]) for s in sections]
  if total!=21 or counts!=[6,6,4,5]:raise ValueError(f"Original LUC regression mismatch: expected 21 rows / [6,6,4,5], got {total} / {counts}.")
 header_words=doc[0].get_text("words")
 date=next((w for w in header_words if str(w[4]).strip().lower()=="date:"),None)
 time=next((w for w in header_words if str(w[4]).strip().lower()=="time:"),None)
 if not date or not time:raise ValueError("Source PDF Date/Time labels were not detected.")
 def box(word,key):
  x=round(float(word[2])+3,2)
  return {"page":1,"x":x,"y":round((word[1]+word[3])/2-4.5,2),"width":round(first["width"]-x-8,2),"height":9}
 first=geometries[0]
 template={"templateId":TEMPLATE_ID,"version":"candidate","sourcePages":doc.page_count,"mappingMode":"source-pdf-overlay",
  "pageGeometries":geometries,"page":{"width":first["width"],"height":first["height"]},"rows":row_map,
  "rowGeometry":{"defaultHeight":13.04,"heights":row_heights},
  "sourceColumns":{"boundaries":page_columns[0]},"columns":{"passCenterX":round((page_columns[0][3]+page_columns[0][4])/2,2),"failCenterX":round((page_columns[0][4]+page_columns[0][5])/2,2),"remarksLeft":page_columns[0][5],"remarksRight":page_columns[0][6]},
  "header":{"loadingDate":box(date,"loadingDate"),"loadingTime":box(time,"loadingTime")},
  "fieldBoxes":{},"specialFields":{},"signatureMode":"append-signature-page"}
 return {"sections":sections,"template":template,"pageGeometries":geometries,"checkpointCount":total,"sectionCount":len(sections),
  "duplicateDisplayIds":sorted({x for x in ids if ids.count(x)>1}),"sha256":hashlib.sha256(raw).hexdigest(),"pageCount":doc.page_count}
def main():
 ap=argparse.ArgumentParser();ap.add_argument("--pdf",required=True,type=Path);args=ap.parse_args()
 if not args.pdf.is_file() or args.pdf.suffix.lower()!=".pdf":raise SystemExit("Input must be an existing PDF.")
 result=analyse(args.pdf);digest=result["sha256"];version="v-"+digest[:12]+"-g1"
 out=ROOT/"assets/templates"/TEMPLATE_ID/version;out.mkdir(parents=True,exist_ok=True)
 pdf_name="Loading-Unloading-Checklist.pdf";shutil.copyfile(args.pdf,out/pdf_name)
 result["template"]["version"]=version
 pkg={"packageVersion":1,"activation":{"status":"approved","approvedAt":datetime.now(timezone.utc).isoformat(),"approvedBy":"YETI Loading-Unloading PDF intake validation","approvalReference":"Automatic source-PDF structural and geometry validation"},
  "document":{"templateId":TEMPLATE_ID,"version":version,"pageCount":result["pageCount"],"pageWidth":result["pageGeometries"][0]["width"],"pageHeight":result["pageGeometries"][0]["height"],"pageGeometries":result["pageGeometries"],"orientation":"landscape" if result["pageGeometries"][0]["width"]>=result["pageGeometries"][0]["height"] else "portrait","title":"Loading & Unloading Checklist"},
  "sourcePdf":{"path":f"assets/templates/{TEMPLATE_ID}/{version}/{pdf_name}","sha256":digest},"template":result["template"],"sections":result["sections"],
  "extraction":{"method":"PyMuPDF text plus vector table geometry","checkpointCount":result["checkpointCount"],"sectionCount":result["sectionCount"],"duplicateDisplayIds":result["duplicateDisplayIds"],"numberingGaps":[]}}
 (out/"template-package.json").write_text(json.dumps(pkg,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
 MANIFEST.write_text('/* Active Loading-Unloading PDF package pointer. */\nwindow.YETI_LOADING_UNLOADING_PDF_PACKAGE_URL='+json.dumps("./"+str(out.relative_to(ROOT)/"template-package.json"))+';\n',encoding="utf-8")
 sw=SW.read_text(encoding="utf-8");sw=re.sub(r"yeti-flight-trial-shell-v(\d+)",lambda m:"yeti-flight-trial-shell-v"+str(int(m.group(1))+1),sw,count=1);SW.write_text(sw,encoding="utf-8")
 STATUS.write_text(json.dumps({"state":"published","sourceSha256":digest,"version":version,"checkpointCount":result["checkpointCount"],"sectionCount":result["sectionCount"],"pageCount":result["pageCount"],"mappingMode":"source-pdf-overlay","signatureMode":"append-signature-page","message":f"Published {result['checkpointCount']} checkpoints in {result['sectionCount']} PDF-defined major sections.","updatedAt":datetime.now(timezone.utc).isoformat()},indent=2)+"\n",encoding="utf-8")
 print(json.dumps({"version":version,"checkpointCount":result["checkpointCount"],"sectionCount":result["sectionCount"],"sha256":digest,"sections":[{"title":s["title"],"ids":[i["displayId"] for i in s["items"]]} for s in result["sections"]]},indent=2))
if __name__=="__main__":main()
