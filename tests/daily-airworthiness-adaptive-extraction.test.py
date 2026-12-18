#!/usr/bin/env python3
"""Regression tests for adaptive, per-page PDF table extraction."""
import importlib.util
import tempfile
from pathlib import Path
import fitz

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location("analyzer",ROOT/"scripts/analyze-pdf-template.py")
analyzer=importlib.util.module_from_spec(spec);spec.loader.exec_module(analyzer)

def make_page(doc, page_no, ids, shifted=False):
    page=doc.new_page(width=842,height=595)
    # Deliberately use a different table width/column geometry from the live PDF.
    x=[35,145,470,535,595,665,805] if shifted else [53,107,484,509,534,583,790]
    top=90
    for xx in x: page.draw_line((xx,top),(xx,top+420),color=(0,0,0),width=.5)
    page.draw_line((x[0],top),(x[-1],top),color=(0,0,0),width=.5)
    page.draw_line((x[0],110),(x[-1],110),color=(0,0,0),width=.5)
    page.insert_text((x[0]+8,103),"Sl. No",fontsize=7)
    page.insert_text((x[1]+110,103),"Checklist",fontsize=7)
    page.insert_text((x[2]+5,103),"Pass",fontsize=7)
    page.insert_text((x[3]+5,103),"Fail",fontsize=7)
    page.insert_text((x[4]+5,103),"Not Available",fontsize=7)
    page.insert_text((x[5]+20,103),"Remarks",fontsize=7)
    y=110
    for ident,description,kind in ids:
        height=24 if kind=="multi" else 14
        page.draw_line((x[0],y+height),(x[-1],y+height),color=(0,0,0),width=.5)
        if kind=="section":
            page.insert_text((x[1]+150,y+10),ident,fontsize=7)
            page.insert_text((x[1]+180,y+10),description,fontsize=7)
        elif kind=="other":
            page.insert_text((x[1]+180,y+10),"9. Other details",fontsize=7)
            page.insert_text((x[0]+12,y+height-4),"9",fontsize=7)
        else:
            page.insert_text((x[0]+12,y+10),ident,fontsize=7)
            if kind=="multi":
                page.insert_text((x[1]+5,y+9),description[0],fontsize=7)
                page.insert_text((x[1]+5,y+18),description[1],fontsize=7)
            else:
                page.insert_text((x[1]+5,y+10),description,fontsize=7)
        y+=height

doc=fitz.open()
make_page(doc,1,[
 ("1.","UAV Specification","section"),
 ("1.1",("UAV Total weight","along X / longitudinal axis"),"multi"),
 ("1.2","along Y / lateral axis","normal"),
 ("2.","Safety & Crew","section"),
 ("2.1","Team is briefed on flight trial emergency procedures.","normal"),
],shifted=True)
make_page(doc,2,[
 ("2.2","Emergency equipment available.","normal"),
 ("9","Other details","other"),
],shifted=True)
with tempfile.TemporaryDirectory() as tmp:
    pdf=Path(tmp)/"adaptive.pdf";doc.save(pdf);doc.close()
    result=analyzer.analyse(pdf)
    candidates=result["checkpointCandidates"]
    ids=[x["id"] for x in candidates]
    assert ids==["1.1","1.2","2.1","2.2","9.0"],ids
    by_id={x["id"]:x for x in candidates}
    assert by_id["1.1"]["descriptionCandidate"]=="UAV Total weight along X / longitudinal axis",by_id["1.1"]
    assert by_id["1.2"]["descriptionCandidate"]=="along Y / lateral axis",by_id["1.2"]
    assert by_id["2.1"]["sectionTitleCandidate"]=="Safety & Crew",by_id["2.1"]
    assert by_id["9.0"]["descriptionCandidate"]=="Other details",by_id["9.0"]
    assert result["pages"][0]["tableColumns"]["serialRight"]==145
print("Adaptive PDF extraction tests passed: shifted columns, merged multi-line cells, section headings and Other Details.")


# A gap in source numbering is informational, not a publication blocker.
# Exact heading/description matches must also survive cleanup (e.g. 9. Other details).
publisher_spec=importlib.util.spec_from_file_location(
    "publisher",ROOT/"scripts/auto-publish-daily-airworthiness-pdf.py")
publisher=importlib.util.module_from_spec(publisher_spec);publisher_spec.loader.exec_module(publisher)
sections=publisher._sections({"checkpointCandidates":[
    {"id":"4.1","page":1,"descriptionCandidate":"Wing inspection","sectionTitleCandidate":"Wing inspection"},
    {"id":"4.3","page":1,"descriptionCandidate":"Tail inspection","sectionTitleCandidate":"Tail inspection"},
    {"id":"9.0","page":2,"descriptionCandidate":"Other details","sectionTitleCandidate":"Other details"},
]})
published_ids=[item["id"] for section in sections for item in section["items"]]
assert published_ids==["4.1","4.3","9.0"],published_ids
assert sections[-1]["items"][0]["title"]=="Other details"
assert sections[0]["items"][0]["title"]=="Wing inspection"
print("Publication regression passed: numbering gaps tolerated and exact-match descriptions preserved.")
