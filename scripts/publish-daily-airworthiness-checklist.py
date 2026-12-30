#!/usr/bin/env python3
"""Validate and publish an Admin-submitted Daily Airworthiness checklist master."""
import json, pathlib, sys
from datetime import datetime, timezone
ROOT=pathlib.Path(__file__).resolve().parents[1]
PENDING=ROOT/'pending-checklist/daily-airworthiness-checklist.json'
MASTER=ROOT/'data/daily-airworthiness-checklist.json'
STATUS=ROOT/'data/daily-airworthiness-checklist-publication-status.json'
VERSIONS=ROOT/'data/checklist-versions'
def fail(message): raise SystemExit('CHECKLIST PUBLICATION REJECTED: '+message)
def load(path):
 try:return json.loads(path.read_text(encoding='utf-8'))
 except Exception as exc:fail(f'Invalid JSON in {path}: {exc}')
def validate(doc,old):
 if doc.get('schemaVersion')!=1 or doc.get('checklistId')!='IF_YETI_TD0_FTR_CKT_005':fail('Unsupported schema or checklist ID.')
 if doc.get('lifecycle',{}).get('deletionPolicy')!='disable-archive':fail('Deletion policy must remain disable/archive.')
 if doc.get('publication',{}).get('policy')!='preview-and-publish':fail('Publication policy must remain Preview and Publish.')
 sections=doc.get('sections')
 if not isinstance(sections,list) or not sections:fail('At least one section is required.')
 section_ids=set();item_ids=set();numbers=set();count=0
 for section in sections:
  sid=section.get('id');title=str(section.get('title','')).strip()
  if not sid or sid in section_ids or not title:fail('Section IDs must be unique and titles non-empty.')
  section_ids.add(sid)
  if not isinstance(section.get('order'),int):fail('Section order must be an integer.')
  items=section.get('checkpoints')
  if not isinstance(items,list):fail('Section checkpoints must be an array.')
  for item in items:
   iid=item.get('id');number=str(item.get('displayId','')).strip();description=str(item.get('description','')).strip()
   if not iid or iid in item_ids or not number or not description:fail('Checkpoint ID, display number and description are required and IDs must be unique.')
   if number in numbers:fail('Duplicate display number: '+number)
   if not isinstance(item.get('order'),int):fail('Checkpoint order must be an integer.')
   if not isinstance(item.get('enabled'),bool) or not isinstance(item.get('archived'),bool):fail('Checkpoint lifecycle flags are required.')
   if not isinstance(item.get('acceptanceCriteria',[]),list):fail('Acceptance criteria must be an array.')
   item_ids.add(iid);numbers.add(number);count+=1
 for section in old.get('sections',[]):
  if section['id'] not in section_ids:fail('Existing section cannot be deleted; disable/archive it instead.')
  new_section=next(s for s in sections if s['id']==section['id'])
  new_ids={i['id'] for i in new_section['checkpoints']}
  for old_section in old.get('sections',[]):
   if old_section['id']==section['id']:
    for item in old_section['checkpoints']:
     if item['id'] not in new_ids:fail('Existing checkpoint '+item['id']+' cannot be hard-deleted; disable/archive it.')
 if count<1:fail('Published checklist cannot be empty.')
 return count
def main():
 if not PENDING.exists():
  print('No pending checklist upload; nothing to publish.');return
 incoming=load(PENDING);old=load(MASTER)
 count=validate(incoming,old)
 revision=int(old.get('revision',1))+1
 incoming['revision']=revision
 incoming['publication']={'status':'published','policy':'preview-and-publish','publishedAt':datetime.now(timezone.utc).isoformat(),'publishedBy':'GitHub-controlled Admin publication','sourceRevision':old.get('revision',1)}
 VERSIONS.mkdir(parents=True,exist_ok=True)
 archive=VERSIONS/f'revision-{int(old.get("revision",1)):04d}.json'
 if not archive.exists():archive.write_text(json.dumps(old,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
 MASTER.write_text(json.dumps(incoming,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
 STATUS.write_text(json.dumps({'state':'published','checklistId':incoming['checklistId'],'revision':revision,'sectionCount':len(incoming['sections']),'checkpointCount':count,'publishedAt':incoming['publication']['publishedAt'],'archivedRevision':old.get('revision',1)},indent=2)+'\n',encoding='utf-8')
 PENDING.unlink()
 sw=ROOT/'service-worker.js';text=sw.read_text(encoding='utf-8')
 import re
 match=re.search(r"yeti-flight-trial-shell-v(\\d+)",text)
 if not match:fail('Service worker cache version is missing.')
 text=text[:match.start(1)]+str(int(match.group(1))+1)+text[match.end(1):]
 sw.write_text(text,encoding='utf-8')
 print(f'Published Daily Airworthiness revision {revision}: {len(incoming["sections"])} sections, {count} checkpoints.')
if __name__=='__main__':main()
