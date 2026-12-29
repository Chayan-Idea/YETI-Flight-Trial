import hashlib, importlib.util, json, re, tempfile
from pathlib import Path
import fitz

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location("auto_publisher",ROOT/"scripts/auto-publish-daily-airworthiness-pdf.py")
mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)

def fixture(temp,count=64):
    mod.ROOT=temp
    mod.MANIFEST=temp/"js/daily-airworthiness-pdf-manifest.js";mod.MANIFEST.parent.mkdir()
    mod.MANIFEST.write_text('window.YETI_DAILY_AIRWORTHINESS_PDF_PACKAGE_URL="./old/package.json";')
    mod.STATUS=temp/"data/daily-airworthiness-publication-status.json";mod.STATUS.parent.mkdir()
    mod.SW=temp/"service-worker.js";mod.SW.write_text("const CACHE='yeti-flight-trial-shell-v240';")
    pdf=temp/"source.pdf";doc=fitz.open()
    for _ in range(3): doc.new_page(width=842,height=595)
    doc.save(pdf);doc.close()
    raw=pdf.read_bytes()
    candidates=[];words=[]
    for page in range(1,4):
        words.append({"text":"Pass","bbox":[495,70,510,80]})
        words.append({"text":"Fail","bbox":[520,70,535,80]})
        words.append({"text":"Not","bbox":[548,70,560,80]});words.append({"text":"Available","bbox":[561,70,590,80]})
        words.append({"text":"Remarks","bbox":[600,70,645,80]})
    for n in range(count):
        page=n//24+1;row=n%24;y=100+row*16
        ident=f"{n//8+1}.{n%8+1}"
        candidates.append({"id":ident,"page":page,"descriptionCandidate":f"New PDF checkpoint {n+1}",
            "sectionTitleCandidate":f"Section {n//8+1} - New section","bbox":[30,y,45,y+8]})
    candidate={"sha256":hashlib.sha256(raw).hexdigest(),"pageCount":3,"sourceFile":"new-checklist.pdf",
        "pages":[{"page":n,"words":words[(n-1)*5:n*5]+([{"text":"Trial","bbox":[30,40,48,48]},{"text":"Phase","bbox":[49,40,78,48]},{"text":"Trial","bbox":[130,40,148,48]},{"text":"Stage","bbox":[149,40,178,48]},{"text":"Flight","bbox":[230,40,252,48]},{"text":"Place","bbox":[253,40,280,48]},{"text":"Flight","bbox":[340,40,362,48]},{"text":"Date","bbox":[363,40,385,48]}] if n==1 else []),
            "drawingLines":[{"orientation":"vertical","x":110,"y0":35,"y1":52},{"orientation":"vertical","x":210,"y0":35,"y1":52},{"orientation":"vertical","x":320,"y0":35,"y1":52},{"orientation":"vertical","x":430,"y0":35,"y1":52},{"orientation":"vertical","x":500,"y0":35,"y1":52},{"orientation":"horizontal","y":35,"x0":20,"x1":842},{"orientation":"horizontal","y":52,"x0":20,"x1":842},
                            {"orientation":"vertical","x":500,"y0":70,"y1":570},{"orientation":"vertical","x":520,"y0":70,"y1":570},{"orientation":"vertical","x":540,"y0":70,"y1":570},{"orientation":"vertical","x":570,"y0":70,"y1":570}]} for n in range(1,4)],
        "checkpointCandidates":candidates,"duplicateCheckpointIds":[]}
    candidate_path=temp/"candidate.json";candidate_path.write_text(json.dumps(candidate))
    return pdf,candidate_path,count

def test_new_64_checkpoint_pdf_is_independent():
    with tempfile.TemporaryDirectory() as folder:
        temp=Path(folder);pdf,candidate,count=fixture(temp,64)
        data=json.loads(candidate.read_text())
        # Repeat the Trial Information labels on page 2 with a different cell layout.
        # The active header mapping must remain anchored to page 1.
        page2=data["pages"][1]
        page2["words"] += [
            {"text":"Trial","bbox":[40,40,58,48]},{"text":"Phase","bbox":[59,40,88,48]},
            {"text":"Trial","bbox":[160,40,178,48]},{"text":"Stage","bbox":[179,40,208,48]},
            {"text":"Flight","bbox":[260,40,282,48]},{"text":"Place","bbox":[283,40,310,48]},
            {"text":"Flight","bbox":[370,40,392,48]},{"text":"Date","bbox":[393,40,415,48]}
        ]
        page2["drawingLines"] += [
            {"orientation":"vertical","x":120,"y0":35,"y1":52},{"orientation":"vertical","x":220,"y0":35,"y1":52},
            {"orientation":"vertical","x":330,"y0":35,"y1":52},{"orientation":"vertical","x":440,"y0":35,"y1":52},
            {"orientation":"vertical","x":510,"y0":35,"y1":52}
        ]
        # The same Trial Information must also map to page 3, with page-specific coordinates.
        page3=data["pages"][2]
        page3["words"] += [
            {"text":"Trial","bbox":[30,40,48,48]},{"text":"Phase","bbox":[49,40,78,48]},
            {"text":"Trial","bbox":[130,40,148,48]},{"text":"Stage","bbox":[149,40,178,48]},
            {"text":"Flight","bbox":[230,40,252,48]},{"text":"Place","bbox":[253,40,280,48]},
            {"text":"Flight","bbox":[340,40,362,48]},{"text":"Date","bbox":[363,40,385,48]}
        ]
        page3["drawingLines"] += [
            {"orientation":"vertical","x":110,"y0":35,"y1":52},{"orientation":"vertical","x":210,"y0":35,"y1":52},
            {"orientation":"vertical","x":320,"y0":35,"y1":52},{"orientation":"vertical","x":430,"y0":35,"y1":52},
            {"orientation":"vertical","x":500,"y0":35,"y1":52}
        ]
        candidate.write_text(json.dumps(data))
        mod.publish(pdf,candidate)
        status=json.loads(mod.STATUS.read_text())
        assert status["state"]=="published" and status["checkpointCount"]==64
        package=json.loads((temp/status["packageUrl"].removeprefix("./")).read_text())
        ids=[item["id"] for section in package["sections"] for item in section["items"]]
        assert len(ids)==64 and len(package["template"]["rows"])==64
        assert package["document"]["pageCount"]==3
        assert package["template"]["columns"]["passCenterX"]==502.5
        assert package["template"]["columns"]["failCenterX"]==527.5
        assert package["template"]["columns"]["notAvailableCenterX"]==569
        assert set(package["template"]["header"])=={"trialPhase","trialStage","flightPlace","flightDate"}
        assert all(box["width"]>=24 and box["height"]>0 for box in package["template"]["header"].values())
        assert all(box["page"]==1 for box in package["template"]["header"].values()), "Trial Information must map to the first PDF page, even when later pages repeat the labels."
        header_pages={entry["page"]:entry["fields"] for entry in package["template"]["headerPages"]}
        assert set(header_pages)=={2,3}, "Trial Information should be mapped on every page containing its labels."
        assert set(header_pages[2])=={"trialPhase","trialStage","flightPlace","flightDate"}
        assert set(header_pages[3])=={"trialPhase","trialStage","flightPlace","flightDate"}
        assert all(box["page"]==page for page,fields in header_pages.items() for box in fields.values())
        assert package["template"]["signatureMode"]=="append-signature-page"
        assert package["extraction"]["previousTemplateDependency"] is False
        assert "old/package" not in mod.MANIFEST.read_text()
        assert mod.SW.read_text().startswith("const CACHE='yeti-flight-trial-shell-v241'")

def test_same_pdf_retry_is_idempotent():
    with tempfile.TemporaryDirectory() as folder:
        temp=Path(folder);pdf,candidate,count=fixture(temp,64)
        mod.publish(pdf,candidate)
        status=json.loads(mod.STATUS.read_text())
        package_path=temp/status["packageUrl"].removeprefix("./")
        first_package=package_path.read_bytes()
        mod.publish(pdf,candidate)
        second=json.loads(mod.STATUS.read_text())
        assert second["state"]=="published" and second["checkpointCount"]==64
        assert package_path.read_bytes()==first_package
        assert mod.SW.read_text().startswith("const CACHE='yeti-flight-trial-shell-v242'")

def test_checkpoint_count_is_not_fixed():
    with tempfile.TemporaryDirectory() as folder:
        temp=Path(folder);pdf,candidate,count=fixture(temp,37)
        mod.publish(pdf,candidate)
        status=json.loads(mod.STATUS.read_text())
        assert status["checkpointCount"]==37

def test_duplicate_printed_ids_publish_as_distinct_physical_rows():
    with tempfile.TemporaryDirectory() as folder:
        temp=Path(folder);pdf,candidate,_=fixture(temp,64)
        data=json.loads(candidate.read_text())
        duplicate=data["checkpointCandidates"][0]["id"]
        data["checkpointCandidates"][-1]["id"]=duplicate
        data["duplicateCheckpointIds"]=[duplicate]
        candidate.write_text(json.dumps(data))
        mod.publish(pdf,candidate)
        status=json.loads(mod.STATUS.read_text())
        assert status["state"]=="published" and status["checkpointCount"]==64
        package=json.loads((temp/status["packageUrl"].removeprefix("./")).read_text())
        items=[item for section in package["sections"] for item in section["items"]]
        row_keys=[item["id"] for item in items]
        display_ids=[item["displayId"] for item in items]
        assert len(set(row_keys))==64
        assert display_ids[0]==display_ids[-1]==duplicate
        assert len(package["template"]["rows"])==64
        assert package["extraction"]["duplicatePrintedIds"]==[duplicate]
        assert mod.MANIFEST.read_text()!= 'window.YETI_DAILY_AIRWORTHINESS_PDF_PACKAGE_URL="./old/package.json";'

def test_mixed_page_sizes_publish_with_page_specific_preview_geometry():
    with tempfile.TemporaryDirectory() as folder:
        temp=Path(folder);pdf,candidate,_=fixture(temp,12)
        doc=fitz.open()
        doc.new_page(width=842,height=595)
        doc.new_page(width=612,height=792)
        doc.new_page(width=842,height=595)
        replacement=temp/"mixed.pdf";doc.save(replacement);doc.close()
        data=json.loads(candidate.read_text())
        data["sha256"]=hashlib.sha256(replacement.read_bytes()).hexdigest()
        candidate.write_text(json.dumps(data))
        mod.publish(replacement,candidate)
        status=json.loads(mod.STATUS.read_text())
        package=json.loads((temp/status["packageUrl"].removeprefix("./")).read_text())
        assert status["state"]=="published"
        assert status["mappingMode"]=="web-checklist-fallback"
        assert [page["width"] for page in package["document"]["pageGeometries"]]==[842,612,842]
        assert package["template"]["rows"]=={}
        assert sum(len(section["items"]) for section in package["sections"])==12


def test_source_checksum_mismatch_fails():
    with tempfile.TemporaryDirectory() as folder:
        temp=Path(folder);pdf,candidate,_=fixture(temp,64)
        data=json.loads(candidate.read_text());data["sha256"]="0"*64;candidate.write_text(json.dumps(data))
        try: mod.publish(pdf,candidate)
        except ValueError as error: assert "checksum" in str(error)
        else: raise AssertionError("Checksum mismatch must be rejected.")


def test_missing_status_geometry_publishes_without_guessed_pdf_overlay():
    with tempfile.TemporaryDirectory() as folder:
        temp=Path(folder);pdf,candidate,_=fixture(temp,12)
        data=json.loads(candidate.read_text())
        for page in data["pages"]:
            page["words"]=[w for w in page["words"] if w["text"]=="Remarks"]
            page["drawingLines"]=[]
        candidate.write_text(json.dumps(data))
        mod.publish(pdf,candidate)
        status=json.loads(mod.STATUS.read_text())
        assert status["state"]=="published"
        assert status["mappingMode"]=="web-checklist-fallback"
        package=json.loads((temp/status["packageUrl"].removeprefix("./")).read_text())
        assert package["template"]["rows"]=={}
        assert package["template"]["columns"]=={}
        assert sum(len(section["items"]) for section in package["sections"])==12


def test_special_cells_are_mapped_from_vector_rules():
    candidate={"pages":[{"page":2,"words":[
        {"text":"9.","bbox":[265,318,270,325]},
        {"text":"Other","bbox":[271,318,291,325]},
        {"text":"details","bbox":[293,318,316,325]},
        {"text":"Checker","bbox":[663,318,684,325]},
        {"text":"+","bbox":[686,318,689,325]},
        {"text":"Reviewer","bbox":[691,318,716,325]}
    ],"drawingLines":[
        {"orientation":"horizontal","y":316.47,"x0":53.26,"x1":790.19},
        {"orientation":"horizontal","y":326.05,"x0":53.26,"x1":790.19},
        {"orientation":"horizontal","y":352.47,"x0":53.26,"x1":790.19},
        {"orientation":"vertical","x":53.44,"y0":326.05,"y1":352.47},
        {"orientation":"vertical","x":105.82,"y0":326.05,"y1":352.47},
        {"orientation":"vertical","x":588.93,"y0":326.05,"y1":352.47},
        {"orientation":"vertical","x":790.01,"y0":326.05,"y1":352.47}
    ]}]}
    fields=mod._infer_special_fields(candidate,842,595)
    assert fields["otherDetails"]=={"page":2,"x":105.82,"y":326.05,"width":483.11,"height":26.42}
    assert fields["checkerReviewer"]=={"page":2,"x":588.93,"y":326.05,"width":201.08,"height":26.42}

    # Source PDFs also commonly print "Checker / Reviewer Signature".
    # The same vector-cell geometry must be found without relying on '+'.
    slash_candidate=json.loads(json.dumps(candidate))
    slash_candidate["pages"][0]["words"]=[
        word for word in slash_candidate["pages"][0]["words"]
        if word["text"] not in {"Checker","+","Reviewer"}
    ] + [
        {"text":"Checker","bbox":[663,318,684,325]},
        {"text":"/","bbox":[686,318,689,325]},
        {"text":"Reviewer","bbox":[691,318,716,325]},
        {"text":"Signature","bbox":[718,318,748,325]}
    ]
    slash_fields=mod._infer_special_fields(slash_candidate,842,595)
    assert slash_fields["checkerReviewer"]==fields["checkerReviewer"]

    and_candidate=json.loads(json.dumps(slash_candidate))
    and_candidate["pages"][0]["words"]=[
        word for word in and_candidate["pages"][0]["words"]
        if word["text"] not in {"Checker","/","Reviewer","Signature"}
    ] + [
        {"text":"Checker","bbox":[663,318,684,325]},
        {"text":"and","bbox":[686,318,700,325]},
        {"text":"Reviewer","bbox":[702,318,727,325]}
    ]
    and_fields=mod._infer_special_fields(and_candidate,842,595)
    assert and_fields["checkerReviewer"]==fields["checkerReviewer"]

    # Exact label and table geometry from the approved two-page PDF:
    # "17. Checker Signature" in the checklist column, with its signature
    # input in the following blank table cell.
    source_signature={
        "pages":[{
            "page":2,
            "words":[
                {"text":"17.","bbox":[391.72,416.46,400.24,423.12]},
                {"text":"Checker","bbox":[401.74,416.46,423.69,423.12]},
                {"text":"Signature","bbox":[425.2,416.46,451.44,423.12]}
            ],
            "drawingLines":[
                {"orientation":"horizontal","y":414.63,"x0":53.25,"x1":790.2},
                {"orientation":"horizontal","y":424.32,"x0":53.25,"x1":790.2},
                {"orientation":"horizontal","y":472.62,"x0":53.25,"x1":790.2},
                *[{"orientation":"vertical","x":x,"y0":424.32,"y1":472.62}
                  for x in (53.25,53.43,53.61,107.22,790.02,790.2)]
            ]
        }]
    }
    source_fields=mod._infer_special_fields(source_signature,842,595)
    assert source_fields["checkerReviewer"]=={
        "page":2,"x":107.22,"y":424.32,"width":682.8,"height":48.3
    }



def test_dynamic_uav_specification_fields_map_to_individual_cells():
    candidate={"pages":[{"page":1,"words":[
        {"text":"1.1","bbox":[75.25,107.77,83.41,114.23]},
        {"text":"1.2","bbox":[75.25,126.92,83.41,133.38]},
        {"text":"UAV","bbox":[328.81,107.77,339.92,114.23]},
        {"text":"Total","bbox":[341.38,107.77,354.01,114.23]},
        {"text":"weight","bbox":[355.47,107.77,373.23,114.23]},
        {"text":"along","bbox":[318.88,117.35,333.27,123.8]},
        {"text":"x","bbox":[334.73,117.35,337.53,123.8]},
        {"text":"longitudinal","bbox":[338.99,117.35,372.33,123.8]},
        {"text":"axis","bbox":[373.79,117.35,383.62,123.8]},
        {"text":"along","bbox":[325.97,126.92,340.37,133.38]},
        {"text":"y","bbox":[341.83,126.92,344.74,133.38]},
        {"text":"lateral","bbox":[346.2,126.92,365.19,133.38]},
        {"text":"axis","bbox":[366.65,126.92,376.48,133.38]},
        {"text":"along","bbox":[324.91,136.5,339.3,142.95]},
        {"text":"z","bbox":[340.76,136.5,343.31,142.95]},
        {"text":"vertical","bbox":[344.77,136.5,366.44,142.95]},
        {"text":"axis","bbox":[367.9,136.5,377.73,142.95]}
    ],"drawingLines":[
        *[{"orientation":"horizontal","y":y,"x0":53.26,"x1":790.19}
          for y in (105.82,115.4,144.12)],
        *[{"orientation":"horizontal","y":y,"x0":209.3,"x1":790.19}
          for y in (124.97,134.55)],
        *[{"orientation":"vertical","x":x,"y0":105.64,"y1":144.3}
          for x in (53.26,105.57,209.3,493.18,790.19)]
    ]}]}
    checkpoints=[
      {"id":"1.1","page":1,"bbox":[75.25,107.77,83.41,114.23]},
      {"id":"1.2","page":1,"bbox":[75.25,126.92,83.41,133.38]}
    ]
    fields,boxes=mod._infer_dynamic_value_fields(candidate,checkpoints,842)
    assert [f["key"] for f in fields["1.1"]]==["totalWeight"]
    assert [f["key"] for f in fields["1.2"]]==["cgX","cgY","cgZ"]
    assert set(boxes)=={"totalWeight","cgX","cgY","cgZ"}
    assert all(box["x"]==493.18 and box["width"]==297.01 for box in boxes.values())
    assert {round(box["height"],2) for box in boxes.values()}=={9.57,9.58}



def test_uploaded_reference_pdf_maps_all_four_uav_specification_cells():
    root=Path(__file__).resolve().parents[1]
    # This is a regression test for the original UAV specification-cell
    # geometry, so it must use an immutable fixture rather than whichever
    # replacement PDF is currently active in production.
    package_path=root/"assets/templates/IF_YETI_TD0_FTR_CKT_005/v-001f13d68272-g4/template-package.json"
    assert package_path.is_file(),"Pinned UAV specification regression package must exist."
    package=json.loads(package_path.read_text())
    pdf_path=root/package["sourcePdf"]["path"]
    analyzer_spec=importlib.util.spec_from_file_location("pdf_analyzer",root/"scripts/analyze-pdf-template.py")
    analyzer=importlib.util.module_from_spec(analyzer_spec);analyzer_spec.loader.exec_module(analyzer)
    candidate=analyzer.analyse(pdf_path)
    fields,boxes=mod._infer_dynamic_value_fields(candidate,candidate["checkpointCandidates"],package["document"]["pageWidth"])
    assert [field["key"] for field in fields["1.1"]]==["totalWeight"]
    assert [field["key"] for field in fields["1.2"]]==["cgX","cgY","cgZ"]
    assert set(boxes)=={"totalWeight","cgX","cgY","cgZ"}
    assert all(abs(box["x"]-493.18)<0.5 and abs(box["width"]-296.9)<0.5 for box in boxes.values())
    assert all(box["page"]==1 for box in boxes.values())


def test_checkpoint_description_separates_subsection_and_corrects_known_ocr_error():
    candidate={"checkpointCandidates":[{
        "id":"1.1","page":1,"sectionTitleCandidate":"UAV Weight",
        "descriptionCandidate":"UAV Weight UAV Total weight along x /loggituninal axis"
    }]}
    sections=mod._sections(candidate)
    assert sections[0]["title"]=="UAV Weight"
    assert sections[0]["items"][0]["title"]=="UAV Total weight along X / longitudinal axis"
    # Prefix removal must be boundary-aware; do not strip partial words.
    other=mod._sections({"checkpointCandidates":[{
        "id":"1.2","page":1,"sectionTitleCandidate":"UAV Weight",
        "descriptionCandidate":"UAV Weighting sensor calibration"
    }]})
    assert other[0]["items"][0]["title"]=="UAV Weighting sensor calibration"


if __name__=="__main__":
    test_new_64_checkpoint_pdf_is_independent()
    test_same_pdf_retry_is_idempotent()
    test_checkpoint_count_is_not_fixed()
    test_duplicate_printed_ids_publish_as_distinct_physical_rows()
    test_mixed_page_sizes_publish_with_page_specific_preview_geometry()
    test_source_checksum_mismatch_fails()
    test_missing_status_geometry_publishes_without_guessed_pdf_overlay()
    test_special_cells_are_mapped_from_vector_rules()
    test_dynamic_uav_specification_fields_map_to_individual_cells()
    test_uploaded_reference_pdf_maps_all_four_uav_specification_cells()
    test_checkpoint_description_separates_subsection_and_corrects_known_ocr_error()
    print("PDF-native Daily Airworthiness publisher tests passed.")
