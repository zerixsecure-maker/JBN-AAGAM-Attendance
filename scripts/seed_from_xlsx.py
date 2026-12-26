"""Local development only: turn an exported copy of the sheet into dev-data/sheet.json.
Usage: python3 scripts/seed_from_xlsx.py "attendance tracker.xlsx" dev-data/sheet.json
(dev-data/ is git-ignored, so real names never go to GitHub.)"""
import sys, json, os, openpyxl
wb = openpyxl.load_workbook(sys.argv[1], data_only=True)
reg = wb['Register']
dates = [reg.cell(5, c).value for c in range(4, 39)]
meetings = [{'date': d.strftime('%Y-%m-%d')} for d in dates if d]
mem = wb['Members']
members = []
for r in range(4, 154):
    name = mem.cell(r, 2).value
    if name:
        members.append({'row': r, 'sr': int(mem.cell(r, 1).value or 0) or None, 'name': str(name).strip(), 'status': mem.cell(r, 3).value or 'Active'})
tabs = {}
for d in dates:
    t = d.strftime('%d %b %y'); ws = wb[t]; tabs[t] = {}
    for r in range(4, 154):
        vals = [ws.cell(r, c).value for c in (3, 4, 5)]
        if any(v not in (None, '') for v in vals):
            tabs[t][r] = ['' if v is None else str(v) for v in vals]
os.makedirs(os.path.dirname(sys.argv[2]) or '.', exist_ok=True)
json.dump({'members': members, 'meetings': meetings, 'tabs': tabs}, open(sys.argv[2], 'w'), indent=1)
print(len(members), 'members,', len(meetings), 'meetings')
