// Reads the attendance workbook. READ-ONLY: this app never writes to the attendance file.
import ExcelJS from 'exceljs';
import fs from 'node:fs/promises';
import { downloadSpreadsheet } from './google.js';
import { FIRST_ROW, LAST_ROW, tabName } from './layout.js';

let cache = { at: 0, data: null };
const TTL = 30_000;

const val = (cell) => {
  const v = cell.value;
  if (v && typeof v === 'object') {
    if ('result' in v) return v.result;
    if ('richText' in v) return v.richText.map((t) => t.text).join('');
    if (v instanceof Date) return v;
    if ('text' in v) return v.text;
    if ('formula' in v || 'sharedFormula' in v) return null;   // formula saved without a result = empty
  }
  return v;
};
const str = (v) => (v === null || v === undefined ? '' : String(v)).trim();
const iso = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : null);

export function parseWorkbook(wb) {
  const reg = wb.getWorksheet('Register');
  const mem = wb.getWorksheet('Members');
  if (!reg || !mem) throw new Error('The attendance file does not have the expected Register and Members tabs.');
  const meetings = [];
  for (let c = 4; c <= 38; c++) {
    const d = iso(val(reg.getCell(5, c)));
    if (!d) continue;
    meetings.push({ date: d, tab: tabName(d), number: meetings.length + 1, type: str(val(reg.getCell(7, c))) || 'Meeting' });
  }
  const tabs = meetings.map((m) => wb.getWorksheet(m.tab));
  const members = [];
  for (let r = FIRST_ROW; r <= LAST_ROW; r++) {
    const name = str(val(mem.getCell(r, 2)));
    if (!name) continue;
    const sr = Number(val(mem.getCell(r, 1))) || null;
    members.push({
      row: r, sr, name, status: str(val(mem.getCell(r, 3))) || 'Active',
      marks: tabs.map((ws) => (ws ? str(val(ws.getCell(r, 3))).toUpperCase() : '')),
      subs: tabs.map((ws) => (ws ? str(val(ws.getCell(r, 4))) : '')),
      remarks: tabs.map((ws) => (ws ? str(val(ws.getCell(r, 5))) : '')),
    });
  }
  return { members, meetings };
}

export async function loadAttendance({ fresh = false } = {}) {
  if (!fresh && cache.data && Date.now() - cache.at < TTL) return cache.data;
  let buffer; let modifiedTime = null;
  if (process.env.ATTENDANCE_XLSX) buffer = await fs.readFile(process.env.ATTENDANCE_XLSX);   // local development
  else {
    const id = process.env.ATTENDANCE_FILE_ID;
    if (!id) throw new Error('ATTENDANCE_FILE_ID is not set (see README).');
    ({ buffer, modifiedTime } = await downloadSpreadsheet(id));
  }
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const data = { ...parseWorkbook(wb), modifiedTime };
  cache = { at: Date.now(), data };
  return data;
}
