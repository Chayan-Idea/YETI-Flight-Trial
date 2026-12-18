import importlib.util,pathlib,unittest
ROOT=pathlib.Path(__file__).resolve().parents[1]
SPEC=importlib.util.spec_from_file_location("luc_publisher",ROOT/"scripts"/"auto-publish-loading-unloading-pdf.py")
MOD=importlib.util.module_from_spec(SPEC);SPEC.loader.exec_module(MOD)
ORIGINAL_SHA="2bbce862bcf1df55f2a5caa7f93e5705bb708cc7fb5c2292c97ddd796f296a9c"
class LoadingUnloadingPublicationTests(unittest.TestCase):
 def setUp(self):
  self.source=ROOT/"tests"/"fixtures"/"YETI-Loading-Unloading-Checklist.pdf"
  if not self.source.exists():self.skipTest("Workflow must reconstruct the source PDF fixture before running this suite.")
  self.result=MOD.analyse(self.source)
 def test_original_reference_pdf_structure(self):
  if self.result["sha256"]==ORIGINAL_SHA:
   self.assertEqual(self.result["checkpointCount"],21)
   self.assertEqual(self.result["sectionCount"],4)
   self.assertEqual([len(s["items"]) for s in self.result["sections"]],[6,6,4,5])
   self.assertEqual([s["title"] for s in self.result["sections"]],["1. Pre-Loading Inspection","2. Loading Into Truck","3. In-Transit Security Confirmation","4. Unloading at Test Ground"])
 def test_all_extracted_rows_have_unique_internal_ids_and_source_text(self):
  items=[i for s in self.result["sections"] for i in s["items"]]
  ids=[i["id"] for i in items]
  self.assertGreater(len(items),0);self.assertEqual(len(ids),len(set(ids)))
  self.assertTrue(all(i["displayId"] and i["title"] and i["expected"] for i in items))
  self.assertEqual(len(self.result["template"]["rows"]),len(items))
 def test_only_pdf_major_headings_create_sections(self):
  self.assertGreater(len(self.result["sections"]),0)
  self.assertTrue(all(s["title"] and s["items"] for s in self.result["sections"]))
 def test_mapping_geometry_is_page_specific_and_source_bounded(self):
  self.assertEqual(len(self.result["pageGeometries"]),self.result["pageCount"])
  for item_id,(page,top) in self.result["template"]["rows"].items():
   geometry=self.result["pageGeometries"][page-1]
   self.assertGreaterEqual(top,0);self.assertLess(top,geometry["height"])
if __name__=="__main__":unittest.main()
