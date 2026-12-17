#!/usr/bin/env python3
"""Zero-touch publisher for structurally identical Daily Airworthiness PDF revisions.

The known v3 checklist is the only supported geometry profile. The uploaded PDF
is activated automatically only when page geometry, checkpoint sequence, and
extracted wording match the approved profile. Any ambiguity fails closed.
"""
import argparse, hashlib, json, re, shutil
from datetime import datetime, timezone
from difflib import SequenceMatcher
from pathlib import Path
import fitz

ROOT=Path(__file__).resolve().parents[1]
BASELINE=ROOT/"assets/templates/IF_YETI_TD0_FTR_CKT_005/v3/template-package.json"
MANIFEST=ROOT/"js/daily-airworthiness-pdf-manifest.js"
STATUS=ROOT/"data/daily-airworthiness-publication-status.json"
SW=ROOT/"service-worker.js"

def flat_items(package):
    return [item for section in package["sections"] for item in section.get("items",[])]

def norm(value):
    return re.sub(r"[^a-z0-9]+","",str(value).casefold())

def publish(pdf_path: Path, candidate_path: Path):
    raw=pdf_path.read_bytes()
    if len(raw)<100 or not raw.startswith(b"%PDF-"):
        raise ValueError("Uploaded source is not a valid PDF.")
    digest=hashlib.sha256(raw).hexdigest()
    candidate=json.loads(candidate_path.read_text(encoding="utf-8"))
    baseline=json.loads(BASELINE.read_text(encoding="utf-8"))
    if candidate.get("duplicateCheckpointIds"):
        raise ValueError("Duplicate checkpoint IDs detected; publication blocked.")
    doc=fitz.open(stream=raw,filetype="pdf")
    if doc.is_encrypted and not doc.authenticate(""):
        raise ValueError("Encrypted PDF cannot be processed.")
    if len(doc)!=baseline["document"]["pageCount"]:
        raise ValueError("Page count differs from the approved Daily Airworthiness layout.")
    expected_pages=baseline["document"]["pageCount"]
    for index,page in enumerate(doc):
        rect=page.rect
        if page.rotation!=0 or abs(rect.width-842)>0.75 or abs(rect.height-595)>0.75:
            raise ValueError(f"Page {index+1} geometry/rotation differs from the approved 842 x 595 pt landscape layout.")
    expected=flat_items(baseline)
    columns=baseline.get("template",{}).get("columns",{})
    required_columns=("passCenterX","failCenterX","notAvailableCenterX","remarksLeft","remarksRight")
    if any(not isinstance(columns.get(key),(int,float)) for key in required_columns):
        raise ValueError("Status/remarks column map is incomplete; publication blocked.")
    if len(baseline.get("template",{}).get("rows",{})) != sum(1 for item in expected if item.get("id")!="9.0"):
        raise ValueError("Checkpoint row map is incomplete; publication blocked.")
    found=candidate.get("checkpointCandidates",[])
    expected_ids=[str(x["id"]) for x in expected]
    found_ids=[str(x["id"]) for x in found]
    # PDF text extraction order can differ from visual row order because some
    # generators write text objects in column/content-stream order. Match by
    # explicit checkpoint ID, then independently validate every item's wording,
    # page and approved row coordinate below. Never sort or guess by proximity.
    found_by_id={}
    for item in found:
        ident=str(item.get("id",""))
        if ident in found_by_id:
            raise ValueError(f"Duplicate extracted checkpoint ID {ident}; publication blocked.")
        found_by_id[ident]=item
    expected_set=set(expected_ids)
    found_set=set(found_by_id)
    missing=sorted(expected_set-found_set)
    unexpected=sorted(found_set-expected_set)
    if missing or unexpected or len(found)!=len(expected):
        raise ValueError(
            "Extracted checkpoint identity set differs from the approved profile "
            f"(missing={missing}, unexpected={unexpected}, expected={len(expected)}, found={len(found)}). "
            "Previous checklist remains active."
        )
    for old in expected:
        new=found_by_id[str(old["id"])]
        if old["id"]=="9.0":
            if int(new.get("page",0))!=2:
                raise ValueError("Checker/Reviewer field was detected on an unexpected page.")
            continue
        actual=norm(new.get("descriptionCandidate",""))
        reference=norm(old.get("title",""))
        # Short labels (e.g. UAV Weight) need exact matching; longer labels allow only
        # minor extraction whitespace/punctuation loss, never a materially changed phrase.
        ratio=SequenceMatcher(None,actual,reference).ratio()
        if not actual or ratio < (1.0 if len(reference)<12 else 0.96):
            raise ValueError(f"Checkpoint {old['id']} wording differs or is ambiguous (text match {ratio:.3f}); publication blocked.")
        page=int(new.get("page",0))
        row=baseline["template"]["rows"].get(old["id"])
        if not row or page!=row[0]:
            raise ValueError(f"Checkpoint {old['id']} was detected on an unexpected page.")
        bbox=new.get("bbox") or []
        if len(bbox)!=4 or abs(((float(bbox[1])+float(bbox[3]))/2)-float(row[1]))>4.0:
            raise ValueError(f"Checkpoint {old['id']} row position differs from the approved mapped coordinate.")
    # Reuse only the already approved and validated coordinate profile. Do not infer
    # new coordinates from OCR. Keep the canonical approved checklist structure.
    version="v-"+digest[:12]
    template_id=baseline["document"]["templateId"]
    version_dir=ROOT/"assets"/"templates"/template_id/version
    if version_dir.exists():
        raise ValueError("Immutable version already exists.")
    version_dir.mkdir(parents=True)
    filename="Daily-Airworthiness-Checklist.pdf"
    (version_dir/filename).write_bytes(raw)
    package=baseline
    package["document"]["version"]=version
    package["document"]["pageCount"]=expected_pages
    package["template"]["version"]=version
    package["template"]["sourceFile"]=filename
    package["sourcePdf"]={"path":f"assets/templates/{template_id}/{version}/{filename}","sha256":digest}
    package["activation"]={
      "status":"approved","reviewRequired":False,
      "approvedAt":datetime.now(timezone.utc).isoformat(),
      "approvedBy":"Automated validated publication",
      "approvalReference":"GitHub Actions automated profile, geometry, wording, sequence and SHA-256 checks",
      "sourceSha256":digest
    }
    (version_dir/"template-package.json").write_text(json.dumps(package,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    manifest=MANIFEST.read_text(encoding="utf-8")
    manifest,new_count=re.subn(r'(YETI_DAILY_AIRWORTHINESS_PDF_PACKAGE_URL\s*=\s*["\'])[^"\']+(["\'];)',
       lambda m:m.group(1)+f"./assets/templates/{template_id}/{version}/template-package.json"+m.group(2),manifest,count=1)
    if new_count!=1:
        shutil.rmtree(version_dir)
        raise ValueError("Could not safely update the active package pointer.")
    sw=SW.read_text(encoding="utf-8")
    match=re.search(r"const CACHE='yeti-flight-trial-shell-v(\d+)';",sw)
    if not match:
        shutil.rmtree(version_dir)
        raise ValueError("Could not locate service-worker cache version.")
    new_sw=sw[:match.start()]+f"const CACHE='yeti-flight-trial-shell-v{int(match.group(1))+1}';"+sw[match.end():]
    # Stage all generated data; workflow commits the pointer and assets atomically.
    MANIFEST.write_text(manifest,encoding="utf-8")
    SW.write_text(new_sw,encoding="utf-8")
    status={
      "state":"published","sourceSha256":digest,"templateId":template_id,"version":version,
      "packageUrl":f"./assets/templates/{template_id}/{version}/template-package.json",
      "checkpointCount":len(expected),"pageCount":expected_pages,
      "message":"Automated validation passed. The new Daily Airworthiness PDF and matching checklist are published.",
      "updatedAt":datetime.now(timezone.utc).isoformat()
    }
    STATUS.write_text(json.dumps(status,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(status,indent=2))

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--pdf",type=Path,required=True)
    parser.add_argument("--candidate",type=Path,required=True)
    args=parser.parse_args()
    publish(args.pdf,args.candidate)
