"""Prepare the attendance workbook for the web app (add/remove members).
Keeps every existing value, mark and zone rule. Changes:
 - member capacity extended from 60 to CAP rows (Members, every meeting tab, Register)
 - Dashboard: one list for all members; Removed members show "Left group" and are not counted
"""
import sys, copy, re, openpyxl
from openpyxl.formatting.formatting import ConditionalFormattingList
from openpyxl.formatting.rule import CellIsRule
from openpyxl.styles import PatternFill, Font
src, dst = sys.argv[1], sys.argv[2]
CAP = 150; LAST = 3 + CAP            # last member row on Members / meeting tabs (153)
RLAST = LAST + 5                     # Register last row (158)
DFIRST = 17; DLAST = DFIRST + CAP - 1  # Dashboard rows 17..166
wb = openpyxl.load_workbook(src)
meet = [s for s in wb.sheetnames if re.match(r'\d\d \w{3} \d\d$', s)]

def copy_style(ws, fr, to, cols):
    for c in cols:
        a, b = ws.cell(fr, c), ws.cell(to, c)
        if a.has_style: b._style = copy.copy(a._style)
    ws.row_dimensions[to].height = ws.row_dimensions[fr].height

def remap_cf(ws, fn):
    new = ConditionalFormattingList()
    for cf in ws.conditional_formatting:
        rng = fn(str(cf.sqref))
        if rng:
            for r in cf.rules: new.add(rng, r)
    ws.conditional_formatting = new

# ---- meeting tabs
for n in meet:
    ws = wb[n]
    for r in range(64, LAST + 1):
        copy_style(ws, 63, r, range(1, 6))
        ws.cell(r, 1).value = f'=IF(Members!B{r}="","",Members!A{r})'
        ws.cell(r, 2).value = f'=IF(Members!B{r}="","",Members!B{r}&IF(Members!C{r}="Removed","  (left group)",""))'
    for r in range(4, 11):
        v = ws.cell(r, 8).value
        if isinstance(v, str): ws.cell(r, 8).value = v.replace('C4:C63', f'C4:C{LAST}')
    # "Not marked" = members on the list with no mark (empty spare rows are not counted)
    ws.cell(9, 8).value = f'=SUMPRODUCT((B4:B{LAST}<>"")*(C4:C{LAST}=""))'
    for dv in ws.data_validations.dataValidation:
        if str(dv.sqref) == 'C4:C63': dv.sqref = openpyxl.worksheet.cell_range.MultiCellRange(f'C4:C{LAST}')
    remap_cf(ws, lambda s: f'C4:C{LAST}' if s == 'C4:C63' else s)

# ---- Register
ws = wb['Register']
cols = [openpyxl.utils.get_column_letter(c) for c in range(4, 39)]
dates = [ws.cell(5, c).value for c in range(4, 39)]
tabs = [d.strftime('%d %b %y') for d in dates]
for g in range(69, RLAST + 1):
    m = g - 5
    copy_style(ws, 68, g, range(1, 39))
    ws.cell(g, 1).value = f'=IF(Members!B{m}="","",Members!A{m})'
    ws.cell(g, 2).value = f'=IF(Members!B{m}="","",Members!B{m})'
    ws.cell(g, 3).value = f'=IF(Members!B{m}="","",Members!C{m})'
    for i, t in enumerate(tabs):
        ws.cell(g, 4 + i).value = f"=IF('{t}'!C{m}=\"\",\"\",UPPER('{t}'!C{m}))"
for c in range(4, 39):
    for r in (6, 7):
        v = ws.cell(r, c).value
        if isinstance(v, str):
            ws.cell(r, c).value = v.replace('!C4:C63', f'!C4:C{LAST}').replace(re.search(r'[A-Z]+9:[A-Z]+68', v).group(0) if re.search(r'[A-Z]+9:[A-Z]+68', v) else '@@', f'{openpyxl.utils.get_column_letter(c)}9:{openpyxl.utils.get_column_letter(c)}{RLAST}')
remap_cf(ws, lambda s: f'D9:AL{RLAST}' if s == 'D9:AL68' else s)

# ---- Dashboard
ws = wb['Dashboard']
ws.unmerge_cells('A74:L74')
tpl = 18
W = 'Register!$D$5:$AL$5'
def zone(a, s):
    return (f'IF(({a})+MAX(0,({s})-3)>=3,"RED",IF(OR(({a})+MAX(0,({s})-3)>=2,({s})>=2,({a})+({s})>=5),"WARNING","SAFE"))')
for r in range(DFIRST, DLAST + 1):
    m = r - 13; g = r - 8
    if r > 72: copy_style(ws, tpl, r, range(1, 15))
    for c in range(1, 15):
        if r > 72: ws.cell(r, c).value = None
    blank = f'$B{r}=""'
    left = f'Members!$C{m}="Removed"'
    cnt = lambda code: f'=IF({blank},"",SUMPRODUCT(({W}>$C$5)*({W}<=$C$4)*(Register!$D{g}:$AL{g}="{code}")))'
    ws.cell(r, 1).value = f'=IF(Members!B{m}="","",Members!A{m})'
    ws.cell(r, 2).value = f'=IF(Members!B{m}="","",Members!B{m})'
    ws.cell(r, 3).value = cnt('P'); ws.cell(r, 4).value = cnt('A')
    ws.cell(r, 5).value = cnt('S'); ws.cell(r, 6).value = cnt('M')
    ws.cell(r, 7).value = f'=IF({blank},"",MAX(0,E{r}-3))'
    ws.cell(r, 8).value = f'=IF({blank},"",D{r}+G{r})'
    ws.cell(r, 9).value = f'=IF({blank},"",IF({left},"Left group",{zone(f"D{r}", f"E{r}")}))'
    nxt = lambda a, s: f'=IF({blank},"",IF({left},"Left group",IF(ISNUMBER($C$9),{zone(a, s)},"-")))'
    ws.cell(r, 10).value = nxt(f'M{r}', f'N{r}')
    ws.cell(r, 11).value = nxt(f'M{r}+1', f'N{r}')
    ws.cell(r, 12).value = nxt(f'M{r}', f'N{r}+1')
    for c, code in ((13, 'A'), (14, 'S')):
        ws.cell(r, c).value = (f'=IF({blank},"",IF(ISNUMBER($C$9),SUMPRODUCT(({W}>$C$10)*({W}<$C$9)'
                               f'*(Register!$D{g}:$AL{g}="{code}")),0))')
ws['E4'] = f'=COUNTIF(Members!C4:C{LAST},"Active")'
ws['G4'] = f'=COUNTIF(I{DFIRST}:I{DLAST},"RED")'
ws['H4'] = f'=COUNTIF(I{DFIRST}:I{DLAST},"WARNING")'
ws['I4'] = f'=COUNTIF(I{DFIRST}:I{DLAST},"SAFE")'
ws['J4'] = f'=COUNTIF(K{DFIRST}:K{DLAST},"RED")'
remap_cf(ws, lambda s: f'I{DFIRST}:L{DLAST}' if s == 'I17:L72' else (None if s == 'I76:I79' else s))
ws.conditional_formatting.add(f'A{DFIRST}:L{DLAST}', CellIsRule(operator='equal', formula=['"Left group"'],
                              fill=PatternFill('solid', fgColor='FFEDEDED'), font=Font(color='FF7F7F7F')))
ws['A15'] = 'Members marked "Removed" on the Members tab show "Left group" and are not counted.'

wm = wb['Members']
for r in range(64, LAST + 1): copy_style(wm, 59, r, range(1, 4))
wm['A2'] = ('Membership is Active or Removed. Removed members stay on the list so their attendance history is kept. '
            f'New members go in the first empty row (up to row {LAST}); the web app does this automatically.')
wb.save(dst)
print('ok', len(meet), 'meeting tabs')
