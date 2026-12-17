#!/usr/bin/env python3
"""Publish a Daily Airworthiness checklist generated solely from the newly uploaded PDF.

No previous checklist, checkpoint count, ID set, wording profile, page count or
coordinate profile is consulted. The uploaded PDF is the sole content source.
"""
import argparse, hashlib, json, re, shutil
from collections import OrderedDict
from datetime import datetime, timezone
from pathlib import Path
import fitz

ROOT=Path(__file__).resolve().parents[1]
MANIFEST=ROOT/"js/daily-airworthiness-pdf-manifest.js"
STATUS=ROOT/"data/daily-airworthiness-publication-status.json"
SW=ROOT/"service-worker.js"
TEMPLATE_ID="IF_YETI_TD0_FTR_CKT_005"

def _norm(value):
    return re.sub(r"[^a-z0-9]+","",str(value).casefold())

def _infer_columns(candidate, page_width):
    words=[w for page in candidate.get("pages",[]) for w in page.get("words",[])]
    hits={}
    aliases={
      "pass":{"pass","passed"},
      "fail":{"fail","failed"},
      "notAvailable":{"na","n/a","notavailable","notapplicable"},
      "remarks":{"remark","remarks","comments","observation","observations"}
    }
    for word in words:
        token=_norm(word.get("text",""))
        for key,values in aliases.items():
            if token in values:
                hits.setdefault(key,[]).append((float(word["bbox"][1]),float(word["bbox"][0]),float(word["bbox"][2])))
    columns={}
    if all(key in hits for key in ("pass","fail","notAvailable")):
        values=[]
        for key in ("pass","fail","notAvailable"):
            top=min(hit[0] for hit in hits[key])
            header=[hit for hit in hits[key] if hit[0]<=top+8]
            values.append(sum((hit[1]+hit[2])/2 for hit in header)/len(header))
        if values==sorted(values) and len(set(values))==3:
            columns.update(passCenterX=values[0],failCenterX=values[1],notAvailableCenterX=values[2])
    if hits.get("remarks"):
        top=min(hit[0] for hit in hits["remarks"])
        header=[hit for hit in hits["remarks"] if hit[0]<=top+8]
        left=min(hit[1] for hit in header)
        columns.update(remarksLeft=left,remarksRight=float(page_width))
    return columns

def _sections(candidate):
    grouped=OrderedDict()
    for item in candidate.get("checkpointCandidates",[]):
        ident=str(item.get("id","")).strip()
        title=str(item.get("descriptionCandidate","")).strip()
        if not ident or not title:
            raise ValueError("A checkpoint is missing its extracted ID or description; publication blocked.")
        section=str(item.get("sectionTitleCandidate") or ("Page "+str(item.get("page",1)))).strip()
        if not section or section.lower().startswith("page "):
            section="Extracted checklist"
        grouped.setdefault(section,[]).append({"id":ident,"title":title,"criteria":[]})
    return [{"title":title,"items":items} for title,items in grouped.items()]

def publish(pdf_path: Path, candidate_path: Path):
    raw=pdf_path.read_bytes()
    if len(raw)<100 or not raw.startswith(b"%PDF-"):
        raise ValueError("Uploaded source is not a valid PDF.")
    digest=hashlib.sha256(raw).hexdigest()
    candidate=json.loads(candidate_path.read_text(encoding="utf-8"))
    if candidate.get("sha256") and candidate["sha256"].lower()!=digest:
        raise ValueError("Extracted candidate checksum does not match the uploaded PDF.")
    if candidate.get("duplicateCheckpointIds"):
        raise ValueError("Duplicate checkpoint IDs detected in the new PDF; publication blocked.")
    found=candidate.get("checkpointCandidates",[])
    if not found:
        raise ValueError("No checklist checkpoints could be extracted from the new PDF.")
    ids=[str(item.get("id","")).strip() for item in found]
    if any(not ident for ident in ids) or len(set(ids))!=len(ids):
        raise ValueError("Every checkpoint in the new PDF must have one unique, non-empty ID.")
    sections=_sections(candidate)
    doc=fitz.open(stream=raw,filetype="pdf")
    if doc.is_encrypted and not doc.authenticate(""):
        raise ValueError("Encrypted PDF cannot be processed.")
    if len(doc)<1 or len(doc)!=int(candidate.get("pageCount",0)):
        raise ValueError("PDF page count and extracted page metadata do not match.")
    pages=list(doc)
    dimensions={(round(p.rect.width,2),round(p.rect.height,2)) for p in pages}
    if len(dimensions)!=1:
        raise ValueError("Mixed page sizes are not yet supported for source-PDF overlay mapping.")
    page_width,page_height=next(iter(dimensions))
    if any(p.rotation!=0 for p in pages):
        raise ValueError("Rotated PDF pages must be normalized before automatic overlay mapping.")
    rows={}
    row_heights={}
    by_page={}
    for item in found:
        page=int(item.get("page",0));bbox=item.get("bbox") or []
        if page<1 or page>len(pages) or len(bbox)!=4:
            raise ValueError("Checkpoint "+str(item.get("id"))+" has invalid page geometry.")
        x0,y0,x1,y1=map(float,bbox)
        if not (0<=x0<=x1<=page_width and 0<=y0<=y1<=page_height):
            raise ValueError("Checkpoint "+str(item.get("id"))+" lies outside its source page.")
        row_top=y0
        rows[str(item["id"])]=[page,row_top]
        by_page.setdefault(page,[]).append((row_top,str(item["id"]),y1-y0))
    for page,items in by_page.items():
        items.sort()
        for index,(center,ident,bbox_height) in enumerate(items):
            next_center=items[index+1][0] if index+1<len(items) else None
            gap=(next_center-center) if next_center is not None else None
            row_heights[ident]=min(gap,12) if gap and 0.5<gap<=12 else max(6,min(18,bbox_height*2))
    columns=_infer_columns(candidate,page_width)
    # A source with no explicit status/remarks headers still becomes a working
    # checklist. In that case the original PDF is shown unchanged and answers
    # remain available in the web checklist; no guessed overlay coordinates.
    version="v-"+digest[:12]
    version_dir=ROOT/"assets"/"templates"/TEMPLATE_ID/version
    package_path=version_dir/"template-package.json"
    filename="Daily-Airworthiness-Checklist.pdf"
    created_version=False
    if version_dir.exists():
        if not package_path.exists():
            raise ValueError("An incomplete immutable version directory already exists.")
        package=json.loads(package_path.read_text(encoding="utf-8"))
        existing_pdf=ROOT/package.get("sourcePdf",{}).get("path","")
        if package.get("activation",{}).get("status")!="approved" or package.get("sourcePdf",{}).get("sha256","").lower()!=digest or not existing_pdf.is_file() or hashlib.sha256(existing_pdf.read_bytes()).hexdigest()!=digest:
            raise ValueError("Existing immutable version does not match the uploaded PDF checksum.")
        sections_count=int(package.get("extraction",{}).get("sectionCount",len(package.get("sections",[]))))
    else:
        version_dir.mkdir(parents=True)
        created_version=True
        (version_dir/filename).write_bytes(raw)
        sections_count=len(sections)
        package={
          "packageVersion":1,
          "activation":{"status":"approved","approvedAt":datetime.now(timezone.utc).isoformat(),
            "approvedBy":"Automated PDF-native publication",
            "approvalReference":"GitHub Actions: source PDF checksum, extraction completeness, unique checkpoint identity and geometry validation",
            "approvalNote":"Checklist content, checkpoint count, IDs, sections, page count and row geometry were generated from this uploaded PDF only."},
          "document":{"templateId":TEMPLATE_ID,"version":version,"pageCount":len(pages),
            "pageWidth":page_width,"pageHeight":page_height,"orientation":"landscape" if page_width>=page_height else "portrait",
            "title":Path(candidate.get("sourceFile","Daily Airworthiness Checklist")).stem},
          "sourcePdf":{"path":f"assets/templates/{TEMPLATE_ID}/{version}/{filename}","sha256":digest},
          "template":{"templateId":TEMPLATE_ID,"version":version,"sourcePages":len(pages),"sourceFile":filename,
            "page":{"width":page_width,"height":page_height,"unit":"pt","orientation":"landscape" if page_width>=page_height else "portrait"},
            "rows":rows,"rowGeometry":{"heights":row_heights},"columns":columns,
            "signatureMode":"append-signature-page"},
          "sections":sections,
          "extraction":{"checkpointCount":len(ids),"sectionCount":sections_count,
            "pageCount":len(pages),"source":"uploaded-pdf","previousTemplateDependency":False}
        }
        package_path.write_text(json.dumps(package,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    manifest=MANIFEST.read_text(encoding="utf-8")
    package_pointer=f'YETI_DAILY_AIRWORTHINESS_PDF_PACKAGE_URL="./assets/templates/{TEMPLATE_ID}/{version}/template-package.json";'
    manifest_changed=package_pointer not in manifest
    if manifest_changed:
        manifest,new_count=re.subn(r'YETI_DAILY_AIRWORTHINESS_PDF_PACKAGE_URL\s*=\s*"[^"]+";',package_pointer,manifest,count=1)
        if new_count!=1:
            if created_version: shutil.rmtree(version_dir)
            raise ValueError("Could not safely update the active package pointer.")
    sw=SW.read_text(encoding="utf-8")
    match=re.search(r"const CACHE='yeti-flight-trial-shell-v(\d+)';",sw)
    if not match:
        if created_version: shutil.rmtree(version_dir)
        raise ValueError("Could not locate service-worker cache version.")
    new_sw=sw[:match.start()]+f"const CACHE='yeti-flight-trial-shell-v{int(match.group(1))+1}';"+sw[match.end():]
    if manifest_changed: MANIFEST.write_text(manifest,encoding="utf-8")
    SW.write_text(new_sw,encoding="utf-8")
    status={"state":"published","sourceSha256":digest,"templateId":TEMPLATE_ID,"version":version,
      "packageUrl":f"./assets/templates/{TEMPLATE_ID}/{version}/template-package.json",
      "checkpointCount":len(ids),"sectionCount":sections_count,"pageCount":len(pages),
      "message":f"New PDF published with {len(ids)} dynamically extracted checkpoints. No previous checklist profile was used.",
      "updatedAt":datetime.now(timezone.utc).isoformat()}
    STATUS.write_text(json.dumps(status,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(status,indent=2))

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--pdf",type=Path,required=True)
    parser.add_argument("--candidate",type=Path,required=True)
    args=parser.parse_args()
    publish(args.pdf,args.candidate)
