import importlib.util,pathlib,unittest
ROOT=pathlib.Path(__file__).resolve().parents[1]
SPEC=importlib.util.spec_from_file_location("luc_publisher",ROOT/"scripts"/"auto-publish-loading-unloading-pdf.py")
MOD=importlib.util.module_from_spec(SPEC);SPEC.loader.exec_module(MOD)
ORIGINAL_SHA="102009e86b56a9c542ec4736a377920133429e8ddb45200fa1b1d544bab32902"
class LoadingUnloadingPublicationTests(unittest.TestCase):
 def setUp(self):
  self.source=ROOT/"tests"/"fixtures"/"YETI-Loading-Unloading-Checklist.pdf"
  if not self.source.exists():self.skipTest("Workflow must reconstruct the source PDF fixture before running this suite.")
  self.result=MOD.analyse(self.source)
 def test_five_column_pdf_geometry_maps_pass_fail_and_remarks(self):
  cols=[53.24,108.06,490.48,535.82,582.27,790.02]
  mapped=MOD.column_mapping(cols)
  self.assertAlmostEqual(mapped["passCenterX"],513.15,places=1)
  self.assertAlmostEqual(mapped["failCenterX"],559.05,places=1)
  self.assertAlmostEqual(mapped["remarksLeft"],582.27,places=1)
  self.assertAlmostEqual(mapped["remarksRight"],790.02,places=1)
 def test_legacy_six_column_geometry_remains_supported(self):
  cols=[50,100,400,450,500,550,800]
  mapped=MOD.column_mapping(cols)
  self.assertEqual(mapped["remarksLeft"],550)
  self.assertEqual(mapped["remarksRight"],800)
 def test_unsupported_column_count_fails_closed(self):
  with self.assertRaises(ValueError):MOD.column_mapping([50,100,200,300,400])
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

 def test_signature_continuation_page_is_mapped_without_checklist_grid(self):
  box=self.result["template"]["specialFields"].get("checkerReviewer")
  self.assertIsNotNone(box)
  self.assertEqual(box["page"],2)
  self.assertGreater(box["width"],600)
  self.assertGreater(box["height"],20)
 def test_header_labels_match_uploaded_pdf(self):
  header=self.result["template"]["header"]
  for key in ["loadingUavNameId","loadingFrom","loadingDate","unloadingAt","unloadingDate"]:
   self.assertIn(key,header)
 def test_second_pdf_page_contains_all_user_inputs_without_overlapping_signature(self):
  template=self.result["template"];page_two=next((x for x in template.get("headerPages",[]) if x.get("page")==2),None)
  required={"loadingUavNameId","loadingFrom","loadingDate","unloadingAt","unloadingDate"}
  details=template.get("specialFields",{}).get("continuationDetails")
  if page_two:
   self.assertTrue(required.issubset(page_two.get("fields",{})))
  else:
   self.assertIsNotNone(details,"Page 2 must map every Loading-Unloading user input.")
   self.assertEqual(details["page"],2)
   self.assertGreater(details["width"],600)
   signature=template.get("specialFields",{}).get("checkerReviewer")
   self.assertIsNotNone(signature,"Page-2 signature destination must remain mapped.")
   self.assertLess(details["y"]+details["height"],signature["y"],"Page-2 details must not overlap the signature cell.")

 def test_signature_continuation_page_is_mapped_without_checklist_grid(self):
  box=self.result["template"]["specialFields"].get("checkerReviewer")
  self.assertIsNotNone(box);self.assertEqual(box["page"],2)
  self.assertGreater(box["width"],600);self.assertGreater(box["height"],20)
 def test_header_labels_match_uploaded_pdf(self):
  header=self.result["template"]["header"]
  for key in ["loadingUavNameId","loadingFrom","loadingDate","unloadingAt","unloadingDate"]:
   self.assertIn(key,header)
if __name__=="__main__":unittest.main()
