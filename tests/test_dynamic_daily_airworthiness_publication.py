import importlib.util,json,tempfile,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('publisher',ROOT/'scripts/publish-daily-airworthiness-checklist.py')
publisher=importlib.util.module_from_spec(spec);spec.loader.exec_module(publisher)
class PublicationValidation(unittest.TestCase):
 def test_current_master_is_valid_and_complete(self):
  master=json.loads((ROOT/'data/daily-airworthiness-checklist.json').read_text())
  count=publisher.validate(master,master)
  self.assertEqual(count,63)
 def test_hard_delete_is_rejected(self):
  old=json.loads((ROOT/'data/daily-airworthiness-checklist.json').read_text())
  new=json.loads(json.dumps(old));new['sections'][0]['checkpoints'].pop()
  with self.assertRaises(SystemExit):publisher.validate(new,old)
 def test_duplicate_display_number_is_rejected(self):
  old=json.loads((ROOT/'data/daily-airworthiness-checklist.json').read_text())
  new=json.loads(json.dumps(old));new['sections'][0]['checkpoints'][1]['displayId']=new['sections'][0]['checkpoints'][0]['displayId']
  with self.assertRaises(SystemExit):publisher.validate(new,old)
if __name__=='__main__':unittest.main()
