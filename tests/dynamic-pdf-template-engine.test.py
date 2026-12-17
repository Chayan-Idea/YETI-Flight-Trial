import importlib.util, tempfile, unittest
from pathlib import Path
import fitz

MODULE_PATH = Path(__file__).resolve().parents[1] / "scripts" / "dynamic-pdf-template-engine.py"
SPEC = importlib.util.spec_from_file_location("dynamic_pdf_template_engine", MODULE_PATH)
ENGINE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(ENGINE)
analyse = ENGINE.analyse

class DynamicPdfEngineTests(unittest.TestCase):
    def make_pdf(self, pagespec):
        doc=fitz.open()
        for width,height,rows in pagespec:
            page=doc.new_page(width=width,height=height)
            page.insert_text((25,25),"CHECKLIST")
            for y,ident,text in rows:
                page.insert_text((30,y),ident)
                page.insert_text((110,y),text)
            page.insert_text((width*.55,25),"PASS")
            page.insert_text((width*.64,25),"FAIL")
            page.insert_text((width*.73,25),"N/A")
            page.insert_text((width*.82,25),"REMARKS")
        return doc

    def test_variable_page_count_and_geometry(self):
        doc=self.make_pdf([(600,800,[(120,"1.1","Battery check"),(160,"1.2","Cable check")]),
                           (900,600,[(130,"2.1","Control check")])])
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/"multi.pdf";doc.save(path);doc.close()
            result=analyse(path)
        self.assertEqual(result["pageCount"],2)
        self.assertEqual(len(result["checkpointCandidates"]),3)
        self.assertEqual(result["pageMaps"]["1"]["width"],600)
        self.assertEqual(result["pageMaps"]["2"]["width"],900)

    def test_duplicate_ids_are_flagged_and_never_approved(self):
        doc=self.make_pdf([(600,800,[(120,"1.1","Battery"),(160,"1.1","Duplicate")])])
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/"dup.pdf";doc.save(path);doc.close()
            result=analyse(path)
        self.assertEqual(result["duplicateCheckpointIds"],["1.1"])
        self.assertFalse(result["activationAllowed"])

    def test_unknown_column_layout_requires_review(self):
        doc=fitz.open();page=doc.new_page(width=500,height=700)
        page.insert_text((30,100),"1.1");page.insert_text((100,100),"Check item")
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/"unknown.pdf";doc.save(path);doc.close()
            result=analyse(path)
        self.assertEqual(result["mappingConfidence"],"review-required")
        self.assertTrue(result["requiresAdminReview"])
        self.assertFalse(result["activationAllowed"])

if __name__=="__main__": unittest.main()
