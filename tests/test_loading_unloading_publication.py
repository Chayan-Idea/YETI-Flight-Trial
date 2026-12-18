import importlib.util,pathlib,unittest
ROOT=pathlib.Path(__file__).resolve().parents[1]
SPEC=importlib.util.spec_from_file_location("luc_publisher",ROOT/"scripts"/"auto-publish-loading-unloading-pdf.py")
MOD=importlib.util.module_from_spec(SPEC);SPEC.loader.exec_module(MOD)
class LoadingUnloadingPublicationTests(unittest.TestCase):
 def test_original_pdf_has_21_checkpoints_and_four_major_stages(self):
  source=ROOT/"tests"/"fixtures"/"YETI-Loading-Unloading-Checklist.pdf"
  if not source.exists():self.skipTest("Source PDF fixture is not included in this CI run.")
  result=MOD.analyse(source)
  self.assertEqual(result["checkpointCount"],21);self.assertEqual(result["sectionCount"],4)
  self.assertEqual([len(s["items"]) for s in result["sections"]],[6,6,4,5])
  self.assertEqual([s["title"] for s in result["sections"]],["Pre-Loading Inspection","Loading Into Truck","In-Transit Security Confirmation","Unloading at Test Ground"])
 def test_internal_row_ids_are_unique_and_display_ids_are_preserved(self):
  source=ROOT/"tests"/"fixtures"/"YETI-Loading-Unloading-Checklist.pdf"
  if not source.exists():self.skipTest("Source PDF fixture is not included in this CI run.")
  result=MOD.analyse(source);items=[i for s in result["sections"] for i in s["items"]]
  ids=[i["id"] for i in items];self.assertEqual(len(ids),21);self.assertEqual(len(set(ids)),21)
  self.assertEqual(items[0]["displayId"],"1.1");self.assertEqual(items[-1]["displayId"],"4.5")
 def test_only_major_pdf_headings_create_sections(self):
  source=ROOT/"tests"/"fixtures"/"YETI-Loading-Unloading-Checklist.pdf"
  if not source.exists():self.skipTest("Source PDF fixture is not included in this CI run.")
  result=MOD.analyse(source);self.assertEqual(len(result["sections"]),4)
if __name__=="__main__":unittest.main()
