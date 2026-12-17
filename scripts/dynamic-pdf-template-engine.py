#!/usr/bin/env python3
"""Dynamic, review-first PDF checklist analysis.

Extracts page-specific geometry, checkpoint rows and response-column candidates.
It deliberately never approves or publishes a template: uncertain mappings must
be confirmed by an administrator before the active checklist can change.
"""
from __future__ import annotations
import argparse, hashlib, json, re
from collections import Counter
from pathlib import Path
import fitz

ID_RE = re.compile(r"^\d+(?:\.\d+){1,3}$")
LABELS = {
    "pass": ("pass", "passed", "yes", "satisfactory"),
    "fail": ("fail", "failed", "no", "unsatisfactory"),
    "notAvailable": ("n/a", "na", "not applicable", "not available"),
    "remarks": ("remarks", "remark", "comments", "observations"),
}
def norm(s: str) -> str:
    return re.sub(r"[^a-z0-9/]+", " ", s.casefold()).strip()

def words_for_page(page):
    words = page.get_text("words", sort=True)
    method = "text"
    ocr_confidence = None
    if len(words) < 4 or (len(words) < 12 and page.get_images(full=True)):
        try:
            import io, pytesseract
            from PIL import Image
        except ImportError as exc:
            raise RuntimeError("Scanned PDF detected; OCR dependencies are unavailable.") from exc
        scale = 2.5
        pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False)
        image = Image.open(io.BytesIO(pix.tobytes("png")))
        data = pytesseract.image_to_data(image, output_type=pytesseract.Output.DICT, config="--psm 6")
        words, conf = [], []
        for i, raw in enumerate(data["text"]):
            token = str(raw).strip()
            try: score = float(data["conf"][i])
            except (ValueError, TypeError): score = -1
            if not token or score < 0: continue
            x, y = float(data["left"][i])/scale, float(data["top"][i])/scale
            words.append((x, y, x+float(data["width"][i])/scale,
                          y+float(data["height"][i])/scale, token, 0, 0, i))
            conf.append(score)
        method = "ocr"
        ocr_confidence = round(sum(conf)/len(conf), 1) if conf else 0
    return words, method, ocr_confidence

def cluster_lines(words, tolerance=2.5):
    lines=[]
    for w in sorted(words, key=lambda x: ((x[1]+x[3])/2, x[0])):
        cy=(float(w[1])+float(w[3]))/2
        line=next((r for r in lines if abs(r["cy"]-cy)<=tolerance), None)
        if line is None:
            line={"cy":cy,"words":[]}; lines.append(line)
        line["words"].append(w)
    for line in lines: line["words"].sort(key=lambda x:x[0])
    return sorted(lines,key=lambda x:x["cy"])

def detect_columns(page, words):
    """Infer status/remarks column centres from explicit labels and table geometry."""
    lines=cluster_lines(words)
    label_hits={}
    for line in lines:
        text=norm(" ".join(w[4] for w in line["words"]))
        for key, variants in LABELS.items():
            if key not in label_hits:
                for label in variants:
                    if re.search(r"(?<![a-z])"+re.escape(norm(label))+r"(?![a-z])", text):
                        matching=[w for w in line["words"] if norm(w[4]) in norm(label).split()]
                        if matching:
                            label_hits[key]=sum((w[0]+w[2])/2 for w in matching)/len(matching)
                            break
    drawings=page.get_drawings()
    vertical=[]; horizontal=[]
    for drawing in drawings:
        for item in drawing.get("items",[]):
            if item[0]=="l":
                p1,p2=item[1],item[2]
                if abs(p1.x-p2.x)<=1.2 and abs(p1.y-p2.y)>8:
                    vertical.append(round((p1.x+p2.x)/2,1))
                elif abs(p1.y-p2.y)<=1.2 and abs(p1.x-p2.x)>8:
                    horizontal.append(round((p1.y+p2.y)/2,1))
            elif item[0]=="re":
                rect=item[1]
                vertical.extend([round(rect.x0,1),round(rect.x1,1)])
                horizontal.extend([round(rect.y0,1),round(rect.y1,1)])
    vertical_counts=Counter(vertical)
    boundaries=sorted(x for x,count in vertical_counts.items() if count>=2)
    result={"labels":label_hits,"verticalBoundaries":boundaries,"horizontalBoundaries":sorted(set(horizontal))}
    ordered=[(key,label_hits[key]) for key in ("pass","fail","notAvailable","remarks") if key in label_hits]
    if all(k in label_hits for k in ("pass","fail","notAvailable","remarks")):
        xs=[label_hits[k] for k in ("pass","fail","notAvailable","remarks")]
        if xs[0]<xs[1]<xs[2]<xs[3]:
            result["statusColumns"]={"passCenterX":xs[0],"failCenterX":xs[1],"notAvailableCenterX":xs[2],
                                     "remarksLeft":xs[3],"remarksRight":float(page.rect.width)}
            result["confidence"]="high"
        else: result["confidence"]="low"
    elif all(k in label_hits for k in ("pass","fail","notAvailable")):
        xs=[label_hits[k] for k in ("pass","fail","notAvailable")]
        if xs[0]<xs[1]<xs[2]:
            result["statusColumns"]={"passCenterX":xs[0],"failCenterX":xs[1],"notAvailableCenterX":xs[2]}
            result["confidence"]="medium"
        else: result["confidence"]="low"
    else:
        result["confidence"]="low"
    # Repeated vertical rules are supporting evidence, not a substitute for labels.
    if len(boundaries)>=4: result["tableGeometryEvidence"]="repeated-vector-boundaries"
    return result

def analyse(pdf_path: Path):
    raw=pdf_path.read_bytes()
    if not raw.startswith(b"%PDF-"): raise ValueError("Invalid PDF signature.")
    doc=fitz.open(stream=raw,filetype="pdf")
    if doc.is_encrypted and not doc.authenticate(""): raise ValueError("Encrypted PDF is unsupported.")
    if not len(doc): raise ValueError("PDF contains no pages.")
    page_results=[]; checkpoints=[]; section="Unclassified"
    for page_index,page in enumerate(doc):
        words,method,ocr_conf=words_for_page(page)
        lines=cluster_lines(words)
        page_items=[]
        for idx,line in enumerate(lines):
            row_words=line["words"]
            serial=next((w for w in row_words if float(w[0])<130 and ID_RE.fullmatch(w[4].strip())),None)
            if not serial: continue
            ident=serial[4].strip()
            text_words=[w for w in row_words if w[0]>=serial[2]-0.5 and w[0]<page.rect.width*.72]
            description=" ".join(w[4] for w in text_words).strip()
            item={"id":ident,"page":page_index+1,"rowCenterY":round(line["cy"],2),
                  "serialBBox":[round(float(v),2) for v in serial[:4]],
                  "descriptionCandidate":description,"sectionCandidate":section,
                  "extractionMethod":method,"ocrMeanConfidence":ocr_conf}
            page_items.append(item);checkpoints.append(item)
        # Associate section headings from text lines that are not checkpoint rows.
        for line in lines:
            text=" ".join(w[4] for w in line["words"]).strip()
            if text and not any(ID_RE.fullmatch(w[4].strip()) for w in line["words"]):
                if re.match(r"^\d+[\.)]?\s+\S",text) and len(text)<140:
                    section=text
        columns=detect_columns(page,words)
        page_results.append({"page":page_index+1,"width":round(page.rect.width,3),
            "height":round(page.rect.height,3),"rotation":page.rotation,
            "extractionMethod":method,"ocrMeanConfidence":ocr_conf,
            "checkpointCandidates":page_items,"columns":columns,
            "drawingCount":len(page.get_drawings())})
    ids=[x["id"] for x in checkpoints]
    duplicates=sorted(k for k,v in Counter(ids).items() if v>1)
    page_maps={}
    for p in page_results:
        pno=p["page"]; page_maps[str(pno)]={"width":p["width"],"height":p["height"],
          "rotation":p["rotation"],"columns":p["columns"].get("statusColumns"),
          "columnConfidence":p["columns"]["confidence"],
          "rows":{x["id"]:x["rowCenterY"] for x in p["checkpointCandidates"]}}
    return {"engineVersion":1,"sourceFile":pdf_path.name,"sourceBytes":len(raw),
      "sha256":hashlib.sha256(raw).hexdigest(),"pageCount":len(doc),
      "pages":page_results,"checkpointCandidates":checkpoints,
      "duplicateCheckpointIds":duplicates,"pageMaps":page_maps,
      "mappingConfidence":"high" if checkpoints and not duplicates and all(p["columns"]["confidence"]=="high" for p in page_results) else "review-required",
      "requiresAdminReview":True,"activationAllowed":False,
      "reviewReasons":(["Duplicate checkpoint IDs detected."] if duplicates else [])+
        [f"Page {p['page']}: response columns need confirmation." for p in page_results if p["columns"]["confidence"]!="high"]+
        (["OCR was used; verify extracted IDs and wording against rendered pages."] if any(p["extractionMethod"]=="ocr" for p in page_results) else [])}

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("pdf",type=Path);parser.add_argument("--output",type=Path,default=Path("dynamic-template-candidate.json"))
    args=parser.parse_args()
    try: result=analyse(args.pdf)
    except Exception as exc: raise SystemExit("Dynamic PDF analysis failed safely: "+str(exc))
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(result,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    print(f"Analysed {result['pageCount']} pages; extracted {len(result['checkpointCandidates'])} checkpoint candidates.")
    print("Review required; this engine cannot approve or publish a template.")
if __name__=="__main__": main()
