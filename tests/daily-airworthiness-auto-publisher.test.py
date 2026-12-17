import importlib.util, json, tempfile
from pathlib import Path
import fitz

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location("auto_publisher",ROOT/"scripts/auto-publish-daily-airworthiness-pdf.py")
mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)

def fixture(temp):
    baseline=json.loads((ROOT/"assets/templates/IF_YETI_TD0_FTR_CKT_005/v3/template-package.json").read_text())
    mod.ROOT=temp
    mod.BASELINE=temp/"baseline.json";mod.BASELINE.write_text(json.dumps(baseline))
    mod.MANIFEST=temp/"js/daily-airworthiness-pdf-manifest.js";mod.MANIFEST.parent.mkdir()
    mod.MANIFEST.write_text('window.YETI_DAILY_AIRWORTHINESS_PDF_PACKAGE_URL="./old/package.json";')
    mod.STATUS=temp/"data/daily-airworthiness-publication-status.json";mod.STATUS.parent.mkdir()
    mod.SW=temp/"service-worker.js";mod.SW.write_text("const CACHE='yeti-flight-trial-shell-v240';")
    pdf=temp/"source.pdf"
    doc=fitz.open()
    for _ in range(2): doc.new_page(width=842,height=595)
    doc.save(pdf);doc.close()
    expected=[i for sec in baseline["sections"] for i in sec["items"]]
    candidate=[]
    for item in expected:
        if item["id"]=="9.0":
            candidate.append({"id":"9.0","page":2,"descriptionCandidate":"Other details","bbox":[0,315,10,317]})
            continue
        page,y=baseline["template"]["rows"][item["id"]]
        candidate.append({"id":item["id"],"page":page,"descriptionCandidate":item["title"],"bbox":[0,y-1,10,y+1]})
    candidate_path=temp/"candidate.json";candidate_path.write_text(json.dumps({"checkpointCandidates":candidate,"duplicateCheckpointIds":[]}))
    return pdf,candidate_path,expected

def test_valid_known_layout():
    with tempfile.TemporaryDirectory() as folder:
        temp=Path(folder);pdf,candidate,expected=fixture(temp)
        mod.publish(pdf,candidate)
        manifest=mod.MANIFEST.read_text()
        assert "v-" in manifest and "old/package" not in manifest
        status=json.loads(mod.STATUS.read_text());assert status["state"]=="published"
        package_path=temp/status["packageUrl"].removeprefix("./")
        package=json.loads(package_path.read_text())
        assert package["activation"]["status"]=="approved"
        assert len(package["template"]["rows"])==len(expected)-1
        assert mod.SW.read_text().startswith("const CACHE='yeti-flight-trial-shell-v241'")

def test_reordered_extraction_is_mapped_by_checkpoint_id():
    with tempfile.TemporaryDirectory() as folder:
        temp=Path(folder);pdf,candidate,_=fixture(temp)
        data=json.loads(candidate.read_text())
        data["checkpointCandidates"]=list(reversed(data["checkpointCandidates"]))
        candidate.write_text(json.dumps(data))
        mod.publish(pdf,candidate)
        status=json.loads(mod.STATUS.read_text())
        assert status["state"]=="published"
        assert status["checkpointCount"]==61

def test_changed_checkpoint_fails_closed():
    with tempfile.TemporaryDirectory() as folder:
        temp=Path(folder);pdf,candidate,_=fixture(temp)
        data=json.loads(candidate.read_text());data["checkpointCandidates"][0]["id"]="99.1";candidate.write_text(json.dumps(data))
        before=mod.MANIFEST.read_text()
        try: mod.publish(pdf,candidate)
        except ValueError as error: assert "identity set" in str(error)
        else: raise AssertionError("Changed checkpoint sequence must be rejected.")
        assert mod.MANIFEST.read_text()==before
        assert not mod.STATUS.exists()

if __name__=="__main__":
    test_valid_known_layout()
    test_reordered_extraction_is_mapped_by_checkpoint_id()
    test_changed_checkpoint_fails_closed()
    print("Daily Airworthiness automatic publisher tests passed.")
