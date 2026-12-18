#!/usr/bin/env python3
"""Extract spatially associated checklist candidates from searchable or scanned PDFs.

OCR is a fallback, never an approval signal. Every candidate remains review-only.
"""
import argparse, hashlib, json, re
from pathlib import Path
import fitz

CHECKPOINT = re.compile(r"^\d+(?:\.\d+){1,3}$")
SECTION_NUMBER = re.compile(r"^\d+(?:\.\d+)?\.?$")

def _cluster_rows(words):
    """Group text baselines using each word's font geometry."""
    clusters=[]
    for word in sorted(words,key=lambda w:((w[1]+w[3])/2,w[0])):
        cy=(float(word[1])+float(word[3]))/2
        tol=max(1.0,min(3.2,(float(word[3])-float(word[1]))*.38))
        row=next((r for r in reversed(clusters) if abs(r["cy"]-cy)<=max(tol,r["tol"])),None)
        if row is None:
            row={"cy":cy,"tol":tol,"words":[]};clusters.append(row)
        row["words"].append(word)
        row["cy"]=sum((float(w[1])+float(w[3]))/2 for w in row["words"])/len(row["words"])
        row["tol"]=max(row["tol"],tol)
    for row in clusters: row["words"].sort(key=lambda w:w[0])
    return sorted(clusters,key=lambda r:r["cy"])

def _table_columns(page,words):
    """Discover serial/checklist columns from the Sl. No header and its vector grid."""
    header_rows=_cluster_rows([w for w in words if 70<=((float(w[1])+float(w[3]))/2)<=max(120,page.rect.height*.25)])
    header=next((r for r in header_rows if "sl." in " ".join(str(w[4]).casefold() for w in r["words"]) and "no" in " ".join(str(w[4]).casefold() for w in r["words"])),None)
    if not header:
        # PDFs without a detectable table grid remain review-only candidates.
        serials=[w for w in words if CHECKPOINT.fullmatch(str(w[4]).strip()) or str(w[4]).strip()=="9"]
        if not serials: raise ValueError(f"Page {page.number+1}: no checkpoint identifiers were found.")
        serial_left=max(0,min(float(w[0]) for w in serials)-4)
        serial_right=max(float(w[2]) for w in serials)+4
        return {"serialLeft":serial_left,"serialRight":serial_right,"checklistLeft":serial_right,
                "checklistRight":float(page.rect.width),"gridEdges":[],"columnRegions":[],"gridDetected":False}
    labels=[w for w in header["words"] if str(w[4]).casefold() in ("sl.","no")]
    left_label=min(float(w[0]) for w in labels);right_label=max(float(w[2]) for w in labels)
    y0=min(float(w[1]) for w in header["words"]);y1=max(float(w[3]) for w in header["words"])
    edges=[]
    for drawing in page.get_drawings():
        for item in drawing.get("items",[]):
            if item[0]=="l":
                a,b=item[1],item[2]
                if abs(a.x-b.x)<=.8 and min(a.y,b.y)<=y1+2 and max(a.y,b.y)>=y0-2: edges.append((a.x+b.x)/2)
            elif item[0]=="re":
                rect=item[1]
                if rect.y0<=y1+2 and rect.y1>=y0-2: edges.extend((rect.x0,rect.x1))
    edges=sorted({round(float(x),2) for x in edges if 0<=x<=page.rect.width})
    lefts=[x for x in edges if x<=left_label+1];rights=[x for x in edges if x>right_label+1]
    if not lefts or len(rights)<2: raise ValueError(f"Page {page.number+1}: table grid does not define serial and checklist columns.")
    serial_left=max(lefts);serial_right=rights[0];checklist_right=rights[1]
    if serial_right-serial_left<12 or checklist_right-serial_right<40: raise ValueError("Detected checklist columns are too narrow to map safely.")
    regions=[]
    for left,right in zip(edges,edges[1:]):
        if right-left<3: continue
        labels=[str(w[4]) for w in header["words"]
                if left-0.5<=((float(w[0])+float(w[2]))/2)<=right+0.5]
        regions.append({"left":left,"right":right,"header":" ".join(labels).strip()})
    return {"serialLeft":serial_left,"serialRight":serial_right,"checklistLeft":serial_right,
            "checklistRight":checklist_right,"gridEdges":edges,"columnRegions":regions,"gridDetected":True}

def _is_section_heading(row,columns):
    words=[w for w in row["words"] if columns["checklistLeft"]+1<=((float(w[0])+float(w[2]))/2)<=columns["checklistRight"]-1]
    if not columns.get("gridDetected"):
        words=list(row["words"])
    if not words: return None
    words.sort(key=lambda w:w[0]);token=str(words[0][4]).strip()
    if (not SECTION_NUMBER.fullmatch(token)) or (not columns.get("gridDetected") and not re.fullmatch(r"\d+\.",token)): return None
    title=" ".join(str(w[4]) for w in words[1:]).strip()
    centre=(min(float(w[0]) for w in words)+max(float(w[2]) for w in words))/2
    if len(title)<2: return None
    if columns.get("gridDetected") and centre<columns["checklistLeft"]+(columns["checklistRight"]-columns["checklistLeft"])*.35: return None
    return title


def _ocr_words(page):
    """Return PyMuPDF-compatible word tuples and confidence values for image-only pages."""
    try:
        import io
        import pytesseract
        from PIL import Image
    except ImportError as error:
        raise RuntimeError("This PDF contains scanned pages. Install pytesseract and Pillow and ensure the Tesseract OCR binary is available.") from error
    scale = 2.5
    pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False)
    image = Image.open(io.BytesIO(pix.tobytes("png")))
    data = pytesseract.image_to_data(image, output_type=pytesseract.Output.DICT, config="--psm 6")
    words, confidences = [], []
    for index, raw in enumerate(data["text"]):
        token = str(raw).strip()
        try:
            confidence = float(data["conf"][index])
        except (TypeError, ValueError):
            confidence = -1
        if not token or confidence < 0:
            continue
        x0 = float(data["left"][index]) / scale
        y0 = float(data["top"][index]) / scale
        x1 = x0 + float(data["width"][index]) / scale
        y1 = y0 + float(data["height"][index]) / scale
        words.append((x0, y0, x1, y1, token, data["block_num"][index],
                      data["line_num"][index], index))
        confidences.append(confidence)
    return words, (round(sum(confidences) / len(confidences), 1) if confidences else 0)

def _rows(page, words=None):
    return _cluster_rows(page.get_text("words",sort=True) if words is None else words)

def _drawing_geometry(page):
    """Capture vector table rules in PDF points for deterministic cell mapping."""
    lines=[]
    for drawing in page.get_drawings():
        for item in drawing.get("items",[]):
            if item[0]=="l":
                p1,p2=item[1],item[2]
                x1,y1,x2,y2=map(float,(p1.x,p1.y,p2.x,p2.y))
                if abs(x1-x2)<=0.8 and abs(y1-y2)>3:
                    lines.append({"orientation":"vertical","x":round((x1+x2)/2,2),"y0":round(min(y1,y2),2),"y1":round(max(y1,y2),2)})
                elif abs(y1-y2)<=0.8 and abs(x1-x2)>3:
                    lines.append({"orientation":"horizontal","y":round((y1+y2)/2,2),"x0":round(min(x1,x2),2),"x1":round(max(x1,x2),2)})
            elif item[0]=="re":
                rect=item[1];x0,y0,x1,y1=map(float,(rect.x0,rect.y0,rect.x1,rect.y1))
                if x1-x0>3 and y1-y0>3:
                    lines.extend([
                      {"orientation":"vertical","x":round(x0,2),"y0":round(y0,2),"y1":round(y1,2)},
                      {"orientation":"vertical","x":round(x1,2),"y0":round(y0,2),"y1":round(y1,2)},
                      {"orientation":"horizontal","y":round(y0,2),"x0":round(x0,2),"x1":round(x1,2)},
                      {"orientation":"horizontal","y":round(y1,2),"x0":round(x0,2),"x1":round(x1,2)}])
    unique={}
    for line in lines:
        key=tuple(sorted(line.items()))
        unique[key]=line
    return list(unique.values())

def analyse(source: Path):
    raw=source.read_bytes()
    if not raw.startswith(b"%PDF-"):
        raise ValueError("Input does not have a valid PDF header.")
    document=fitz.open(stream=raw,filetype="pdf")
    if document.is_encrypted and not document.authenticate(""):
        raise ValueError("Encrypted PDFs are not supported for automatic extraction.")
    if len(document) < 1:
        raise ValueError("PDF contains no pages.")
    pages=[];checkpoints=[];latest_section=None
    for page_index,page in enumerate(document):
        words=page.get_text("words",sort=True)
        extraction_method="text"
        ocr_confidence=None
        if len(words) < 4 or (len(words) < 12 and bool(page.get_images(full=True))):
            words,ocr_confidence=_ocr_words(page)
            extraction_method="ocr"
        rows=_cluster_rows(words)
        columns=_table_columns(page,words)
        serial_rows=[]
        section_rows=set()
        for row_index,row in enumerate(rows):
            row_words=row["words"]
            heading=_is_section_heading(row,columns)
            if heading:
                latest_section=heading
                section_rows.add(row_index)
            serial=next((w for w in row_words if
                         columns["serialLeft"]-1<=((float(w[0])+float(w[2]))/2)<=columns["serialRight"]+1 and
                         (str(w[4]).strip()=="9" or CHECKPOINT.fullmatch(str(w[4]).strip()))),None)
            if serial:
                ident="9.0" if serial[4].strip()=="9" else serial[4].strip()
                serial_rows.append((row_index,ident,serial,latest_section or f"Page {page_index+1}"))
        page_candidates=[]
        for position,(row_index,ident,serial,section_title) in enumerate(serial_rows):
            next_row=serial_rows[position+1][0] if position+1<len(serial_rows) else len(rows)
            content_lines=[]
            for content_row_index in range(row_index,next_row):
                if content_row_index in section_rows:
                    continue
                content_words=[w for w in rows[content_row_index]["words"]
                               if columns["checklistLeft"]+1<=((float(w[0])+float(w[2]))/2)<=columns["checklistRight"]-1]
                if content_words:
                    first=str(content_words[0][4]).strip()
                    centre=(min(float(w[0]) for w in content_words)+max(float(w[2]) for w in content_words))/2
                    if SECTION_NUMBER.fullmatch(first) and centre>columns["checklistLeft"]+(columns["checklistRight"]-columns["checklistLeft"])*.35:
                        continue
                    content_lines.append(" ".join(str(w[4]) for w in content_words).strip())
            text=" ".join(line for line in content_lines if line).strip()
            if ident=="9.0":
                text="Other details" if re.search(r"\bother\s+details\b"," ".join(str(w[4]) for w in words),re.I) else text
            item={"id":ident,"page":page_index+1,
                "bbox":[round(float(v),2) for v in serial[:4]],
                "descriptionCandidate":text,"sectionTitleCandidate":section_title,
                "sourceLines":content_lines,"extractionMethod":extraction_method,
                "ocrMeanConfidence":ocr_confidence,"reviewRequired":True}
            checkpoints.append(item);page_candidates.append(item)
        text_lines=[]
        for row in rows:
            row_words=row["words"]
            if row_words:
                text_lines.append({"text":" ".join(w[4] for w in row_words),
                    "bbox":[round(min(w[0] for w in row_words),2),round(min(w[1] for w in row_words),2),
                            round(max(w[2] for w in row_words),2),round(max(w[3] for w in row_words),2)]})
        page_text="\n".join(item["text"] for item in text_lines)
        pages.append({"page":page_index+1,"width":round(page.rect.width,3),
            "height":round(page.rect.height,3),"rotation":page.rotation,"tableColumns":columns,
            "text":page_text,"textLines":text_lines,"words":[{"text":str(w[4]),"bbox":[round(float(v),2) for v in w[:4]]} for w in words],"extractionMethod":extraction_method,
            "ocrMeanConfidence":ocr_confidence,"checkpointCandidates":page_candidates,
            "drawingCount":len(page.get_drawings()),"drawingLines":_drawing_geometry(page)})
    ids=[item["id"] for item in checkpoints]
    duplicates=sorted({ident for ident in ids if ids.count(ident)>1})
    child_numbers={}
    for ident in ids:
        parts=ident.split(".")
        if len(parts)>1 and parts[-1].isdigit():
            child_numbers.setdefault(".".join(parts[:-1]),set()).add(int(parts[-1]))
    numbering_gaps=[]
    for parent,numbers in child_numbers.items():
        if numbers:
            numbering_gaps.extend(parent+"."+str(number) for number in range(1,max(numbers)+1) if number not in numbers)
    full_text="\n".join(page["text"] for page in pages)
    doc_match=re.search(r"Doc(?:ument)?\s*Number\s*:\s*([A-Za-z0-9_-]+)",full_text,re.IGNORECASE)
    return {"candidateVersion":4,"documentNumber":doc_match.group(1) if doc_match else None,
        "numberingGaps":numbering_gaps,"sourceFile":source.name,"sourceBytes":len(raw),
        "sha256":hashlib.sha256(raw).hexdigest(),"pageCount":len(document),"pages":pages,
        "checkpointCandidates":checkpoints,"duplicateCheckpointIds":duplicates,
        "ocrPages":[p["page"] for p in pages if p["extractionMethod"]=="ocr"],
        "requiresHumanReview":True,"activationAllowed":False,
        "reviewChecklist":["Compare every extracted ID and description with every rendered source page.",
            "Review OCR confidence and manually correct uncertain characters, serial IDs and wording.",
            "Review multi-line and merged-cell text; spatial association is a candidate, not semantic interpretation.",
            "Confirm no checklist row is missing, duplicated or merged with a neighbouring row.",
            "Investigate numbering gaps without inventing missing checklist items.",
            "Map status, remarks, metadata, signature and evidence areas explicitly before approval."]}

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("pdf",type=Path)
    parser.add_argument("--output",type=Path,default=Path("template-candidate.json"))
    args=parser.parse_args()
    if not args.pdf.is_file() or args.pdf.suffix.lower()!=".pdf":
        raise SystemExit("Input must be an existing PDF file.")
    try: result=analyse(args.pdf)
    except Exception as error: raise SystemExit(f"PDF analysis failed safely: {error}")
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(result,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
    print(f"Analysed {result['pageCount']} pages; found {len(result['checkpointCandidates'])} checkpoint candidates; OCR pages: {result['ocrPages']}.")
    print("Review-only candidate created; activation remains blocked pending human verification.")

if __name__=="__main__": main()
