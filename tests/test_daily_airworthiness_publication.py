"""Regression tests for PDF-native checklist identity and numbering tolerance."""
import importlib.util
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location(
    "daily_pdf_publisher", ROOT / "scripts" / "auto-publish-daily-airworthiness-pdf.py"
)
PUBLISHER = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(PUBLISHER)


class PublicationIdentityTests(unittest.TestCase):
    def test_duplicate_printed_serials_get_distinct_internal_rows(self):
        source = [
            {"id": "5.1", "page": 1, "sectionTitleCandidate": "Section 5",
             "descriptionCandidate": "Cracks, dents and aesthetics"},
            {"id": "5.1", "page": 1, "sectionTitleCandidate": "Section 5",
             "descriptionCandidate": "Screws fitment and loose parts"},
            {"id": "5.3", "page": 1, "sectionTitleCandidate": "Section 5",
             "descriptionCandidate": "FOD in the wing"},
        ]
        assigned = PUBLISHER._assign_internal_row_keys(source)
        self.assertEqual(len({row["rowKey"] for row in assigned}), 3)
        self.assertEqual([row["sourceId"] for row in assigned], ["5.1", "5.1", "5.3"])
        candidate = {"checkpointCandidates": assigned}
        sections = PUBLISHER._sections(candidate, {
            assigned[0]["rowKey"]: [{"key": "weight"}],
            assigned[1]["rowKey"]: [{"key": "torque"}],
        })
        items = sections[0]["items"]
        self.assertEqual([item["displayId"] for item in items], ["5.1", "5.1", "5.3"])
        self.assertEqual(len({item["id"] for item in items}), 3)
        self.assertEqual(items[0]["valueFields"][0]["key"], "weight")
        self.assertEqual(items[1]["valueFields"][0]["key"], "torque")

    def test_numbering_gaps_are_metadata_not_a_publication_error(self):
        candidate = {
            "checkpointCandidates": [
                {"id": "4.1", "page": 1, "sectionTitleCandidate": "Section 4",
                 "descriptionCandidate": "First item"},
                {"id": "4.3", "page": 1, "sectionTitleCandidate": "Section 4",
                 "descriptionCandidate": "Third item"},
            ],
            "numberingGaps": ["4.2"],
        }
        assigned = PUBLISHER._assign_internal_row_keys(candidate["checkpointCandidates"])
        candidate["checkpointCandidates"] = assigned
        sections = PUBLISHER._sections(candidate)
        self.assertEqual([item["displayId"] for item in sections[0]["items"]], ["4.1", "4.3"])
        self.assertEqual(candidate["numberingGaps"], ["4.2"])


    def test_cg_axis_rows_stay_under_one_cg_section_when_pdf_heading_overlaps(self):
        source = [
            {"id": "1.1", "page": 1, "sectionTitleCandidate": "UAV Specification",
             "descriptionCandidate": "UAV Total weight"},
            {"id": "1.2", "page": 1, "sectionTitleCandidate": "UAV Specification",
             "descriptionCandidate": "CG Point along X / longitudinal axis"},
            {"id": "1.3", "page": 1, "sectionTitleCandidate": "UAV Specification",
             "descriptionCandidate": "CG Point along y / lateral axis"},
            {"id": "1.4", "page": 1, "sectionTitleCandidate": "UAV Specification",
             "descriptionCandidate": "CG Point along z / vertical axis"},
            {"id": "2.1", "page": 1, "sectionTitleCandidate": "Safety & Crew",
             "descriptionCandidate": "Safety checks completed"},
        ]
        assigned = PUBLISHER._assign_internal_row_keys(source)
        sections = PUBLISHER._sections({"checkpointCandidates": assigned})
        by_title = {section["title"]: [item["displayId"] for item in section["items"]]
                    for section in sections}
        self.assertEqual(by_title["UAV Specification"], ["1.1", "1.2", "1.3", "1.4"])\n        self.assertEqual(by_title["Safety & Crew"], ["2.1"])


    def test_only_source_major_heading_is_a_section_not_decimal_subheadings(self):
        analyzer_spec = importlib.util.spec_from_file_location(
            "pdf_analyzer", ROOT / "scripts" / "analyze-pdf-template.py"
        )
        analyzer = importlib.util.module_from_spec(analyzer_spec)
        analyzer_spec.loader.exec_module(analyzer)
        columns = {"checklistLeft": 100, "checklistRight": 800, "gridDetected": True}
        def row(number, title):
            return {"words": [
                (120, 100, 140, 112, number),
                (150, 100, 190, 112, title),
            ]}
        self.assertEqual(analyzer._is_section_heading(row("1.", "UAV Specification"), columns),
                         "UAV Specification")
        self.assertIsNone(analyzer._is_section_heading(row("1.1", "UAV WEIGHT"), columns))
        self.assertIsNone(analyzer._is_section_heading(row("1.2", "UAV CG POINT"), columns))

    def test_renderer_does_not_infer_subgroups_from_checkpoint_ids(self):
        renderer = (ROOT / "js" / "flight-preparation.js").read_text(encoding="utf-8")
        self.assertNotIn("function subsectionFor", renderer)
        self.assertNotIn("function groupedItems", renderer)
        self.assertIn("let content=items.map(i=>{", renderer)
        self.assertNotIn("subsection-heading", renderer)

    def test_row_keys_are_stable_and_page_scoped(self):
        source = [{"id": "1.1", "page": 2}, {"id": "1.1", "page": 3}]
        first = PUBLISHER._assign_internal_row_keys(source)
        second = PUBLISHER._assign_internal_row_keys(source)
        self.assertEqual([x["rowKey"] for x in first], [x["rowKey"] for x in second])
        self.assertNotEqual(first[0]["rowKey"], first[1]["rowKey"])


if __name__ == "__main__":
    unittest.main()
