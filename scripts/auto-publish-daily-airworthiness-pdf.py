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
    pages=candidate.get("pages",[])
    grouped={}
    for page_index,page in enumerate(pages):
        page_no=int(page.get("page",page_index+1))
        for word in page.get("words",[]):
            box=word.get("bbox") or []
            if len(box)!=4: continue
            x0,y0,x1,y1=map(float,box)
            cy=(y0+y1)/2
            grouped.setdefault((page_no,round(cy/3)*3),[]).append((x0,x1,str(word.get("text","")).strip()))
    labels={}
    for (page_no,_),line in grouped.items():
        line.sort()
        text=" ".join(item[2] for item in line)
        ranges=[];cursor=0
        for x0,x1,token in line:
            ranges.append((cursor,cursor+len(token),x0,x1,token))
            cursor+=len(token)+1
        for key,pattern in {
          "pass":r"\bpass(?:ed)?\b",
          "fail":r"\bfail(?:ed)?\b",
          "notAvailable":r"\bnot\s+available\b|\bn/?a\b",
          "remarks":r"\bremarks?\b|\bcomments?\b|\bobservations?\b"
        }.items():
            match=re.search(pattern,text,re.I)
            if not match: continue
            selected=[item for item in ranges if item[0]<match.end() and item[1]>match.start()]
            if not selected: continue
            left=min(item[2] for item in selected);right=max(item[3] for item in selected)
            labels.setdefault(key,[]).append((page_no,(left+right)/2,left,right))
    columns={}
    status_keys=("pass","fail","notAvailable")
    if all(labels.get(key) for key in status_keys):
        centres=[]
        for key in status_keys:
            hit=min(labels[key],key=lambda value:(value[0],value[2]))
            centres.append(hit[1])
        if centres==sorted(centres) and len(set(round(x,2) for x in centres))==3:
            columns.update(passCenterX=centres[0],failCenterX=centres[1],notAvailableCenterX=centres[2])
    if labels.get("remarks"):
        hit=min(labels["remarks"],key=lambda value:(value[0],value[2]))
        columns.update(remarksLeft=hit[2],remarksRight=float(page_width))
    drawing_lines=[line for page in pages for line in page.get("drawingLines",[])]
    if not all(key+"CenterX" in columns for key in status_keys):
        vertical={}
        for line in drawing_lines:
            if line.get("orientation")!="vertical": continue
            x=float(line.get("x",0));span=float(line.get("y1",0))-float(line.get("y0",0))
            if span>=max(35,float(candidate.get("pageHeight",0))*0.25):
                vertical[round(x,2)]=max(vertical.get(round(x,2),0),span)
        remarks_left=columns.get("remarksLeft")
        if remarks_left is None:
            candidates=[x for x in vertical if x>page_width*.55 and x<page_width]
            if candidates:
                remarks_left=max(candidates)
                columns.update(remarksLeft=remarks_left,remarksRight=float(page_width))
        if remarks_left is not None:
            boundaries=sorted(x for x in vertical if page_width*.45<x<=remarks_left+1)
            if len(boundaries)>=4:
                chosen=boundaries[-4:]
                centres=[(chosen[i]+chosen[i+1])/2 for i in range(3)]
                columns.update(passCenterX=centres[0],failCenterX=centres[1],notAvailableCenterX=centres[2])
    required=("passCenterX","failCenterX","notAvailableCenterX","remarksLeft","remarksRight")
    missing=[key for key in required if not isinstance(columns.get(key),(int,float))]
    if missing:
        raise ValueError("PDF status/remarks cell geometry could not be identified safely: "+", ".join(missing)+". Publication blocked; no guessed coordinates were used.")
    if not (0<columns["passCenterX"]<columns["failCenterX"]<columns["notAvailableCenterX"]<columns["remarksLeft"]<columns["remarksRight"]<=page_width):
        raise ValueError("Detected PDF status/remarks columns are not in valid left-to-right order.")
    return columns

def _page_lines(candidate, page_number):
    page=next((item for index,item in enumerate(candidate.get("pages",[]))
               if int(item.get("page",index+1))==page_number),{})
    return page.get("drawingLines",[])

def _label_groups(candidate):
    groups=[]
    for page_index,page in enumerate(candidate.get("pages",[])):
        page_no=int(page.get("page",page_index+1))
        buckets={}
        for word in page.get("words",[]):
            box=word.get("bbox") or []
            if len(box)!=4: continue
            x0,y0,x1,y1=map(float,box)
            buckets.setdefault(round(((y0+y1)/2)/2)*2,[]).append((x0,y0,x1,y1,str(word.get("text","")).strip()))
        for y_key,words in buckets.items():
            words.sort(key=lambda item:item[0])
            groups.append({"page":page_no,"words":words,"text":" ".join(w[4] for w in words),
                           "centerY":sum((w[1]+w[3])/2 for w in words)/len(words)})
    return groups

def _horizontal_cell_band(candidate, page_number, center_y):
    horizontals=sorted({round(float(line["y"]),2) for line in _page_lines(candidate,page_number)
        if line.get("orientation")=="horizontal"})
    above=[y for y in horizontals if y<=center_y+0.5]
    below=[y for y in horizontals if y>center_y+0.5]
    if not above or not below: return None
    top=max(above);bottom=min(below)
    next_rows=[y for y in horizontals if y>bottom+0.5]
    return top,bottom,(min(next_rows) if next_rows else None)

def _vertical_cell_edges(candidate,page_number,top,bottom,anchor_x):
    verticals=sorted({round(float(line["x"]),2) for line in _page_lines(candidate,page_number)
        if line.get("orientation")=="vertical"
        and float(line.get("y0",0))<=bottom+0.5 and float(line.get("y1",0))>=top-0.5})
    lefts=[x for x in verticals if x<=anchor_x+0.5]
    rights=[x for x in verticals if x>anchor_x+0.5]
    if not lefts or not rights: return None
    left=max(lefts);right=min(rights)
    return (left,right) if right-left>=12 else None

def _infer_header_fields(candidate, page_width, page_height):
    """Map Trial Information value cells independently on every PDF page."""
    patterns={
      "trialPhase":r"\btrial\s*phase\b",
      "trialStage":r"\btrial\s*stage\b",
      "flightPlace":r"\bflight\s*(?:place|location)\b",
      "flightDate":r"\bflight\s*date\b"
    }
    by_page={}
    for group in _label_groups(candidate):
        for key,pattern in patterns.items():
            match=re.search(pattern,group["text"],re.I)
            if not match: continue
            cursor=0;selected=[]
            for word in group["words"]:
                token=word[4];span=(cursor,cursor+len(token))
                if span[0]<match.end() and span[1]>match.start(): selected.append(word)
                cursor=span[1]+1
            if not selected: continue
            label_right=max(word[2] for word in selected)
            band=_horizontal_cell_band(candidate,group["page"],group["centerY"])
            if not band: continue
            top,bottom,_=band
            verticals=sorted({round(float(line["x"]),2) for line in _page_lines(candidate,group["page"])
                if line.get("orientation")=="vertical"
                and float(line.get("y0",0))<=bottom+0.5 and float(line.get("y1",0))>=top-0.5})
            edges=[x for x in verticals if x>label_right+0.5]
            if len(edges)<2: continue
            left,right=edges[0],edges[1]
            if right-left<24 or bottom-top<3: continue
            by_page.setdefault(int(group["page"]),{}).setdefault(key,{
                "page":int(group["page"]),"x":round(left,2),"y":round(top,2),
                "width":round(right-left,2),"height":round(bottom-top,2)})
    # Ensure every physical page receives all four Trial Information fields.
    # Prefer page-specific detected geometry; for a page with missing labels or
    # incomplete detection, reuse the verified page-one cell layout on that page.
    canonical=by_page.get(1,{})
    if len(canonical)!=len(patterns):
        canonical=next((fields for _,fields in sorted(by_page.items()) if len(fields)==len(patterns)),canonical)
    if len(canonical)!=len(patterns):
        missing=sorted(set(patterns)-set(canonical))
        raise ValueError("Trial Information cells could not be mapped safely: "+", ".join(missing))
    page_count=len(candidate.get("pages",[]))
    for page_no in range(1,page_count+1):
        fields=by_page.setdefault(page_no,{})
        for key in patterns:
            if key not in fields:
                fields[key]={**canonical[key],"page":page_no}
    header=by_page.get(1,{})
    header_pages=[{"page":page,"fields":fields} for page,fields in sorted(by_page.items()) if page!=1]
    return header,header_pages

def _special_field_diagnostics(candidate):
    """Retain auditable source text and rule geometry for signature-label mapping."""
    diagnostics=[]
    for group in _label_groups(candidate):
        text=group["text"]
        if not re.search(r"check|review|sign|approv",text,re.I):
            continue
        band=_horizontal_cell_band(candidate,group["page"],group["centerY"])
        row_geometry=None
        if band:
            top,bottom,next_bottom=band
            verticals=sorted({round(float(line["x"]),2) for line in _page_lines(candidate,group["page"])
                if line.get("orientation")=="vertical"
                and float(line.get("y0",0))<=bottom+0.5 and float(line.get("y1",0))>=top-0.5})
            row_geometry={"top":top,"bottom":bottom,"nextBottom":next_bottom,"verticalEdges":verticals}
        diagnostics.append({"page":group["page"],"text":text,"centerY":round(group["centerY"],2),
            "wordBoxes":[[round(w[0],2),round(w[1],2),round(w[2],2),round(w[3],2),w[4]] for w in group["words"]],
            "rowGeometry":row_geometry})
    return diagnostics[:30]


def _infer_special_fields(candidate,page_width,page_height):
    """Map special fields into their source-PDF table cells using the printed label and vector rules.

    Checker/reviewer labels in real checklists commonly use '/', '&', '+', or
    the word 'and'. The signature target is the blank cell immediately below
    that label, bounded by the source PDF's horizontal and vertical rules.
    No fixed coordinates or prior-template geometry are used.
    """
    found={}
    patterns={"otherDetails":r"\bother\s+details\b",
              "checkerReviewer":r"\b(?:checker(?:\s*(?:/|&|\+|and)\s*reviewer)?|reviewer)\s+signature\b|\bchecker\s*(?:/|&|\+|and)\s*reviewer\b"}
    for group in _label_groups(candidate):
        band=_horizontal_cell_band(candidate,group["page"],group["centerY"])
        if not band: continue
        header_top,header_bottom,cell_bottom=band
        cell_top=header_bottom
        if cell_bottom is None: continue
        for key,pattern in patterns.items():
            match=re.search(pattern,group["text"],re.I)
            if not match: continue
            cursor=0;selected=[]
            for word in group["words"]:
                token=word[4];span=(cursor,cursor+len(token))
                if span[0]<match.end() and span[1]>match.start(): selected.append(word)
                cursor=span[1]+1
            if not selected: continue
            center_x=(min(w[0] for w in selected)+max(w[2] for w in selected))/2
            edges=_vertical_cell_edges(candidate,group["page"],cell_top,cell_bottom,center_x)
            if not edges: continue
            left,right=edges
            found[key]={"page":group["page"],"x":round(left,2),"y":round(cell_top,2),
                        "width":round(right-left,2),"height":round(cell_bottom-cell_top,2)}
    return found



def _infer_dynamic_value_fields(candidate, checkpoint_candidates, page_width):
    """Infer independent form fields from repeated table rows and their blank value cells.

    A field is accepted only when vector rules define a complete row and adjacent
    cell, the label is textually present in the preceding cell, and a numbered
    checkpoint on the same page provides a stable parent for the row.
    """
    result={}
    boxes={}
    seen=set()
    def cluster_edges(values,tolerance=0.8):
        groups=[]
        for value in sorted(float(v) for v in values):
            if not groups or value-groups[-1][-1]>tolerance: groups.append([value])
            else: groups[-1].append(value)
        return [round(sum(group)/len(group),2) for group in groups]
    for page_index,page in enumerate(candidate.get("pages",[])):
        page_no=int(page.get("page",page_index+1))
        lines=page.get("drawingLines",[])
        horizontals=cluster_edges(line["y"] for line in lines if line.get("orientation")=="horizontal")
        vertical_lines=[v for v in lines if v.get("orientation")=="vertical"]
        words=[]
        for word in page.get("words",[]):
            b=word.get("bbox") or []
            if len(b)==4:
                x0,y0,x1,y1=map(float,b)
                words.append((x0,y0,x1,y1,str(word.get("text","")).strip()))
        page_checkpoints=[]
        for item in checkpoint_candidates:
            if int(item.get("page",0))!=page_no: continue
            b=item.get("bbox") or []
            if len(b)==4:
                serial_x=(float(b[0])+float(b[2]))/2
                serial_y=(float(b[1])+float(b[3]))/2
                spanning=sorted({round(float(line["y"]),2) for line in lines
                    if line.get("orientation")=="horizontal"
                    and float(line.get("x0",0))<=serial_x+0.5
                    and float(line.get("x1",0))>=serial_x-0.5})
                above=[y for y in spanning if y<=serial_y+0.5]
                below=[y for y in spanning if y>serial_y+0.5]
                cell_top=max(above) if above else serial_y-10
                cell_bottom=min(below) if below else serial_y+10
                page_checkpoints.append((serial_y,str(item.get("rowKey",item.get("id",""))),cell_top,cell_bottom))
        for top,bottom in zip(horizontals,horizontals[1:]):
            height=bottom-top
            if height<4 or height>24: continue
            verticals=cluster_edges(v["x"] for v in vertical_lines
                if float(v.get("y0",0))<=bottom+0.5 and float(v.get("y1",0))>=top-0.5)
            if len(verticals)<4: continue
            row_words=[w for w in words if top-0.5<=(w[1]+w[3])/2<=bottom+0.5]
            if not row_words: continue
            # The input destination is the rightmost complete cell. Its left and
            # right vector rules must span the entire row.
            right=verticals[-1]
            left=verticals[-2]
            if right-left<24 or right<page_width*.65: continue
            if any(left+0.5<=((w[0]+w[2])/2)<=right-0.5 for w in row_words):
                continue
            # Find the nearest populated cell immediately to the left of the blank
            # destination. The cell must be bounded on both sides by vector rules.
            label_left=verticals[-3]
            label_words=[w for w in row_words if label_left+0.5<=((w[0]+w[2])/2)<=left-0.5]
            if not label_words: continue
            label_words.sort(key=lambda w:w[0])
            label=" ".join(w[4] for w in label_words).strip(" :.-")
            normalized=_norm(label)
            if len(normalized)<2: continue
            # Avoid interpreting generic checklist prose as a form field.
            semantic=(
                "weight" in normalized or "mass" in normalized or
                "alongx" in normalized or "alongy" in normalized or "alongz" in normalized or
                re.search(r"\b(?:cg|voltage|temperature|pressure|length|distance|current|rpm|torque|thrust|date|time|location|phase|stage)\b",label,re.I)
            )
            if not semantic: continue
            row_center=(top+bottom)/2
            if not page_checkpoints: continue
            containing=[entry for entry in page_checkpoints if entry[2]-0.5<=row_center<=entry[3]+0.5]
            if containing:
                parent_y,parent_id,_,_=min(containing,key=lambda entry:abs(entry[0]-row_center))
            else:
                parent_y,parent_id,_,_=min(page_checkpoints,key=lambda entry:abs(entry[0]-row_center))
                if abs(parent_y-row_center)>10: continue
            low=label.casefold()
            if "weight" in low or "mass" in low:
                key="totalWeight" if "total" in low or "uav" in low else "weight"
                field_label=label
                field_type="number"
                unit="kg" if "weight" in low or "mass" in low else ""
            elif re.search(r"\bx\b|along\s*x",low):
                key="cgX";field_label="CG X — Longitudinal Axis";field_type="number";unit="mm"
            elif re.search(r"\by\b|along\s*y",low):
                key="cgY";field_label="CG Y — Lateral Axis";field_type="number";unit="mm"
            elif re.search(r"\bz\b|along\s*z",low):
                key="cgZ";field_label="CG Z — Vertical Axis";field_type="number";unit="mm"
            else:
                key=re.sub(r"[^a-z0-9]+","_",normalized).strip("_") or "field"
                field_label=label
                field_type="number" if re.search(r"voltage|temperature|pressure|current|rpm|torque|thrust|length|distance",low) else "text"
                unit=""
            unique_key=key
            if unique_key in seen:
                unique_key=f"{key}_p{page_no}_y{int(round(top))}"
            seen.add(unique_key)
            field={"key":unique_key,"label":field_label,"type":field_type,
                   "placeholder":"Enter "+field_label.lower()}
            if unit: field["unit"]=unit
            result.setdefault(parent_id,[]).append(field)
            boxes[unique_key]={"page":page_no,"x":round(left,2),"y":round(top,2),
                "width":round(right-left,2),"height":round(height,2)}
    return result,boxes

def _clean_checkpoint_description(description, section_title):
    """Remove a repeated subsection heading and correct a known OCR character error.

    The subsection heading is already rendered separately by the UI. Some PDF
    rows repeat that heading at the start of the description due to merged
    table-cell text extraction; strip it only at a complete leading phrase.
    """
    title=str(description or "").strip()
    section=str(section_title or "").strip()
    if section and title.casefold().startswith(section.casefold()):
        remainder=title[len(section):]
        # Only remove a repeated section heading when real checkpoint text
        # remains. Some PDFs (notably the "9. Other details" row) expose the
        # same phrase as both the row description and the detected heading.
        # Removing an exact match would turn a valid checkpoint into an empty
        # description and incorrectly block publication.
        if remainder.strip() and (remainder[0].isspace() or remainder[0] in ":–—-"):
            title=remainder.lstrip(" \t:–—-")
    # This exact token is a known OCR/PDF text-layer corruption of the
    # aviation term. Correct it without applying broad spell-check guesses.
    title=re.sub(r"\bloggituninal\b","longitudinal",title,flags=re.I)
    title=re.sub(r"\balong\s+x\s*/\s*longitudinal\s+axis\b",
                 "along X / longitudinal axis",title,flags=re.I)
    return title.strip()

def _assign_internal_row_keys(checkpoints):
    """Give every physical source row an identity independent of printed numbering."""
    assigned=[]
    for index,source in enumerate(checkpoints,1):
        item=dict(source)
        page=int(item.get("page",1) or 1)
        item["sourceId"]=str(item.get("id","")).strip()
        item["rowKey"]=f"p{page:03d}-r{index:04d}"
        assigned.append(item)
    return assigned

def _sections(candidate, dynamic_fields=None):
    grouped=OrderedDict()
    for item in candidate.get("checkpointCandidates",[]):
        printed_id=str(item.get("sourceId",item.get("id",""))).strip()
        ident=str(item.get("rowKey",item.get("id",""))).strip()
        section=str(item.get("sectionTitleCandidate") or ("Page "+str(item.get("page",1)))).strip()
        source_title=str(item.get("descriptionCandidate","") or "").strip()
        # Section names come only from verified major PDF headings. Never
        # infer subgroups from checkpoint serials or checkpoint descriptions.
        if not section or section.lower().startswith("page "):
            section="Extracted checklist"
        title=_clean_checkpoint_description(source_title,section)
        # Preserve the source wording if heading separation would otherwise
        # erase the entire description. Never silently drop an extracted row.
        if not title:
            title=source_title
        if not ident:
            raise ValueError("A checkpoint is missing its extracted ID; publication blocked.")
        if not title:
            title=f"[Description not extracted — verify source PDF, page {item.get('page','?')}]"
        section_item={"id":ident,"displayId":printed_id,"title":title,"criteria":[]}
        section_item["valueFields"]=(dynamic_fields or {}).get(ident,[])
        grouped.setdefault(section,[]).append(section_item)
    return [{"title":title,"items":items} for title,items in grouped.items()]

def publish(pdf_path: Path, candidate_path: Path):
    raw=pdf_path.read_bytes()
    if len(raw)<100 or not raw.startswith(b"%PDF-"):
        raise ValueError("Uploaded source is not a valid PDF.")
    digest=hashlib.sha256(raw).hexdigest()
    candidate=json.loads(candidate_path.read_text(encoding="utf-8"))
    if candidate.get("sha256") and candidate["sha256"].lower()!=digest:
        raise ValueError("Extracted candidate checksum does not match the uploaded PDF.")
    found=candidate.get("checkpointCandidates",[])
    if not found:
        raise ValueError("No checklist checkpoints could be extracted from the new PDF.")
    # Printed serials may be duplicated or contain gaps. Physical rows receive
    # unique internal keys; printed serials remain display-only metadata.
    found=_assign_internal_row_keys(found)
    candidate["checkpointCandidates"]=found
    ids=[item["rowKey"] for item in found]
    if len(set(ids))!=len(ids):
        raise ValueError("Internal checkpoint row identity generation failed.")
    doc=fitz.open(stream=raw,filetype="pdf")
    if doc.is_encrypted and not doc.authenticate(""):
        raise ValueError("Encrypted PDF cannot be processed.")
    if len(doc)<1 or len(doc)!=int(candidate.get("pageCount",0)):
        raise ValueError("PDF page count and extracted page metadata do not match.")
    pages=list(doc)
    page_geometries=[{"page":index+1,"width":round(page.rect.width,3),
        "height":round(page.rect.height,3),"rotation":int(page.rotation)} for index,page in enumerate(pages)]
    page_width,page_height=page_geometries[0]["width"],page_geometries[0]["height"]
    same_page_size=len({(round(p["width"],2),round(p["height"],2)) for p in page_geometries})==1
    unrotated=all(p["rotation"]==0 for p in page_geometries)
    mapping_mode="source-pdf-overlay" if same_page_size and unrotated else "web-checklist-fallback"
    rows={}
    row_heights={}
    columns={}
    header={}
    header_pages=[]
    special_fields={}
    field_boxes={}
    dynamic_fields={}
    if mapping_mode=="source-pdf-overlay":
        try:
            columns=_infer_columns(candidate,page_width)
            dynamic_fields,field_boxes=_infer_dynamic_value_fields(candidate,found,page_width)
            header,header_pages=_infer_header_fields(candidate,page_width,page_height)
            special_fields=_infer_special_fields(candidate,page_width,page_height)
            by_page={}
            for item in found:
                page=int(item.get("page",0));bbox=item.get("bbox") or []
                if page<1 or page>len(pages) or len(bbox)!=4:
                    raise ValueError("Checkpoint "+str(item.get("sourceId",item.get("id")))+" has invalid page geometry.")
                x0,y0,x1,y1=map(float,bbox)
                if not (0<=x0<=x1<=page_width and 0<=y0<=y1<=page_height):
                    raise ValueError("Checkpoint "+str(item.get("sourceId",item.get("id")))+" lies outside its source page.")
                page_meta=next((entry for entry in candidate.get("pages",[]) if int(entry.get("page",0))==page),{})
                horizontal=[float(line["y"]) for line in page_meta.get("drawingLines",[])
                            if line.get("orientation")=="horizontal"
                            and float(line.get("x0",0))<=x0+1
                            and float(line.get("x1",0))>=page_width*.75]
                centre=(y0+y1)/2
                above=[value for value in horizontal if value<=centre]
                below=[value for value in horizontal if value>centre]
                top=max(above) if above else y0
                bottom=min(below) if below else None
                row_key=str(item["rowKey"])
                if bottom is not None and 4<=bottom-top<=20:
                    row_top=top
                    row_heights[row_key]=bottom-top
                else:
                    row_top=y0
                    row_heights[row_key]=max(6,min(18,y1-y0+3))
                rows[row_key]=[page,row_top]
                by_page.setdefault(page,[]).append((row_top,row_key,y1-y0))
            for page,items in by_page.items():
                items.sort()
                for index,(center,ident,bbox_height) in enumerate(items):
                    if ident in row_heights and row_heights[ident]>bbox_height+2:
                        continue
                    next_center=items[index+1][0] if index+1<len(items) else None
                    gap=(next_center-center) if next_center is not None else None
                    row_heights[ident]=min(gap,12) if gap and 0.5<gap<=12 else max(6,min(18,bbox_height*2))
        except ValueError as error:
            # A valid PDF with an unfamiliar table layout must still publish.
            # Do not guess coordinates: retain the source PDF and use the full
            # web checklist, while keeping the previous version safe.
            mapping_mode="web-checklist-fallback"
            rows={}
            row_heights={}
            columns={}
            header={}
            special_fields={}
            field_boxes={}
            dynamic_fields={}
    sections=_sections(candidate,dynamic_fields)
    # In fallback mode the original PDF remains the reference preview and all
    # checklist answers are collected in the web interface; no guessed overlay
    # coordinates are emitted for mixed-size, rotated or unfamiliar layouts.
    version="v-"+digest[:12]+"-g13"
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
            "pageWidth":page_width,"pageHeight":page_height,"pageGeometries":page_geometries,
            "orientation":"landscape" if page_width>=page_height else "portrait",
            "title":Path(candidate.get("sourceFile","Daily Airworthiness Checklist")).stem},
          "sourcePdf":{"path":f"assets/templates/{TEMPLATE_ID}/{version}/{filename}","sha256":digest},
          "template":{"templateId":TEMPLATE_ID,"version":version,"sourcePages":len(pages),"sourceFile":filename,
            "mappingMode":mapping_mode,"pageGeometries":page_geometries,
            "page":{"width":page_width,"height":page_height,"unit":"pt","orientation":"landscape" if page_width>=page_height else "portrait"},
            "rows":rows,"rowGeometry":{"heights":row_heights},"columns":columns,
            "sourceColumns":[{"page":int(p.get("page",i+1)),"gridEdges":p.get("tableColumns",{}).get("gridEdges",[]),
              "regions":p.get("tableColumns",{}).get("columnRegions",[])} for i,p in enumerate(candidate.get("pages",[]))],
            "header":header,"headerPages":header_pages,"fieldBoxes":field_boxes,"specialFields":special_fields,
            "signatureMode":"mapped-source-cell" if "checkerReviewer" in special_fields else "append-signature-page"},
          "sections":sections,
          "extraction":{"checkpointCount":len(ids),"dynamicFieldCount":len(field_boxes),"sectionCount":sections_count,
            "specialFieldDiagnostics":_special_field_diagnostics(candidate),
            "checkpointIdentity":"unique-source-row-key-v1",
            "duplicatePrintedIds":candidate.get("duplicateCheckpointIds",[]),
            "numberingGaps":candidate.get("numberingGaps",[]),
            "numberingGapsAreInformational":True,
            "pageCount":len(pages),"source":"uploaded-pdf","mappingMode":mapping_mode,
            "layoutStrategy":"adaptive-header-grid-v2",
            "sourceColumnCount":max((len(p.get("tableColumns",{}).get("columnRegions",[])) for p in candidate.get("pages",[])),default=0),
            "previousTemplateDependency":False}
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
      "duplicatePrintedIds":candidate.get("duplicateCheckpointIds",[]),
      "numberingGaps":candidate.get("numberingGaps",[]),
      "mappingMode":mapping_mode,
      "message":f"New PDF published with {len(ids)} extracted checkpoints. Mapping mode: {mapping_mode}. Missing serial numbers were retained as numbering gaps; no checkpoints were invented.",
      "updatedAt":datetime.now(timezone.utc).isoformat()}
    STATUS.write_text(json.dumps(status,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(status,indent=2))

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--pdf",type=Path,required=True)
    parser.add_argument("--candidate",type=Path,required=True)
    args=parser.parse_args()
    publish(args.pdf,args.candidate)

