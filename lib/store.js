// Reads and writes attendance. Uses the Google Sheet, or a local JSON file when DATA_FILE is set (development).
import fs from 'node:fs/promises';
import path from 'node:path';
import * as g from './google.js';
import {
  CODES, FIRST_ROW, LAST_ROW, REG_OFFSET, colLetter, tabName, serialToIso, cleanText,
} from './layout.js';

const useFile = () => Boolean(process.env.DATA_FILE);
const q = (tab) => `'${tab.replace(/'/g, "''")}'`;
const norm = (v) => (v === null || v === undefined ? '' : String(v));
const sameEntry = (a, b) => norm(a.status) === norm(b.status) && norm(a.sub) === norm(b.sub) && norm(a.remark) === norm(b.remark);

export class UserError extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }

// ---------- local file backend (development / tests only) ----------
async function fileLoad() {
  return JSON.parse(await fs.readFile(path.resolve(process.env.DATA_FILE), 'utf8'));
}
async function fileSave(db) {
  await fs.writeFile(path.resolve(process.env.DATA_FILE), JSON.stringify(db, null, 1));
}
function fileTypeOf(db, tab) {
  const vals = Object.values(db.tabs[tab] || {}).map((e) => norm(e[0]).toUpperCase());
  if (vals.includes('SO')) return 'Socials';
  if (vals.includes('CC')) return 'Cross Ch.';
  return 'Meeting';
}

// ---------- shared shape ----------
// { members: [{row, sr, name, status, marks: [code per meeting]}], meetings: [{date, tab, number, type}] }
export async function getData() {
  if (useFile()) {
    const db = await fileLoad();
    const meetings = db.meetings.map((m, i) => ({ date: m.date, tab: tabName(m.date), number: i + 1, type: fileTypeOf(db, tabName(m.date)) }));
    const members = db.members.filter((m) => m.name).map((m) => ({
      ...m, status: m.status || 'Active',
      marks: meetings.map((mt) => norm(db.tabs[mt.tab]?.[m.row]?.[0]).toUpperCase()),
    }));
    return { members, meetings };
  }
  const [mem, dates, types, reg] = await g.batchGet([
    `Members!A${FIRST_ROW}:C${LAST_ROW}`,
    'Register!D5:AL5', 'Register!D7:AL7',
    `Register!D${FIRST_ROW + REG_OFFSET}:AL${LAST_ROW + REG_OFFSET}`,
  ]);
  const meetings = (dates[0] || []).filter((d) => d !== '' && d !== null).map((d, i) => ({
    date: serialToIso(d), tab: tabName(serialToIso(d)), number: i + 1, type: norm(types[0]?.[i]) || 'Meeting',
  }));
  const members = [];
  mem.forEach((r, i) => {
    const name = norm(r[1]).trim();
    if (!name) return;
    const regRow = reg[i] || [];
    members.push({
      row: FIRST_ROW + i, sr: r[0] === '' ? null : Number(r[0]), name,
      status: norm(r[2]) || 'Active',
      marks: meetings.map((_, j) => norm(regRow[j]).toUpperCase()),
    });
  });
  return { members, meetings };
}

// One meeting's entries: { [row]: {status, sub, remark} }
async function readMeeting(tab) {
  if (useFile()) {
    const db = await fileLoad();
    const out = {};
    for (const [row, e] of Object.entries(db.tabs[tab] || {})) out[row] = { status: norm(e[0]).toUpperCase(), sub: norm(e[1]), remark: norm(e[2]) };
    return out;
  }
  const [vals] = await g.batchGet([`${q(tab)}!C${FIRST_ROW}:E${LAST_ROW}`]);
  const out = {};
  vals.forEach((r, i) => {
    if (!r.some((v) => norm(v) !== '')) return;
    out[FIRST_ROW + i] = { status: norm(r[0]).toUpperCase(), sub: norm(r[1]), remark: norm(r[2]) };
  });
  return out;
}

export async function getMeeting(date) {
  const data = await getData();
  const meeting = data.meetings.find((m) => m.date === date);
  if (!meeting) throw new UserError('That meeting date is not in the sheet.', 404);
  const entries = await readMeeting(meeting.tab);
  const idx = meeting.number - 1;
  return {
    meeting,
    members: data.members
      .filter((m) => m.status !== 'Removed' || entries[m.row] || m.marks[idx])
      .map((m) => ({ row: m.row, sr: m.sr, name: m.name, status: m.status, entry: entries[m.row] || { status: '', sub: '', remark: '' } })),
  };
}

// changes: [{ row, from: {status, sub, remark}, to: {status, sub, remark} }]
// A row that someone else changed after you opened the page is not overwritten; it is reported back.
export async function saveMeeting(date, changes) {
  if (!Array.isArray(changes) || changes.length === 0) return { saved: 0, conflicts: [] };
  if (changes.length > LAST_ROW) throw new UserError('Too many changes in one save.');
  const data = await getData();
  const meeting = data.meetings.find((m) => m.date === date);
  if (!meeting) throw new UserError('That meeting date is not in the sheet.', 404);
  const rows = new Set(data.members.map((m) => m.row));
  const current = await readMeeting(meeting.tab);
  const blank = { status: '', sub: '', remark: '' };
  const writes = [];
  const conflicts = [];
  for (const ch of changes) {
    const row = Number(ch.row);
    if (!rows.has(row)) throw new UserError(`Row ${ch.row} is not a member.`);
    const to = {
      status: norm(ch.to?.status).toUpperCase(),
      sub: cleanText(ch.to?.sub, 80),
      remark: cleanText(ch.to?.remark, 200),
    };
    if (to.status && !CODES.includes(to.status)) throw new UserError(`"${to.status}" is not a valid mark.`);
    if (to.status !== 'S') to.sub = '';
    const now = current[row] || blank;
    if (sameEntry(now, to)) continue;
    if (!sameEntry(now, { ...blank, ...ch.from })) {
      const m = data.members.find((x) => x.row === row);
      conflicts.push({ row, name: m?.name, now });
      continue;
    }
    writes.push({ row, to });
  }
  if (useFile()) {
    const db = await fileLoad();
    db.tabs[meeting.tab] ||= {};
    for (const w of writes) db.tabs[meeting.tab][w.row] = [w.to.status, w.to.sub, w.to.remark];
    await fileSave(db);
  } else {
    await g.batchUpdate(writes.map((w) => ({
      range: `${q(meeting.tab)}!C${w.row}:E${w.row}`,
      values: [[w.to.status, w.to.sub, w.to.remark]],
    })));
  }
  return { saved: writes.length, conflicts };
}

export async function addMember(rawName) {
  const name = cleanText(rawName, 80).replace(/\s+/g, ' ');
  if (name.length < 2) throw new UserError('Please enter the member\'s full name.');
  if (/^[=+\-@]/.test(name)) throw new UserError('A name cannot start with = + - or @.');
  if (useFile()) {
    const db = await fileLoad();
    if (db.members.some((m) => m.name && m.name.toLowerCase() === name.toLowerCase())) throw new UserError(`${name} is already on the list.`);
    const used = new Set(db.members.filter((m) => m.name).map((m) => m.row));
    let row = FIRST_ROW; while (used.has(row)) row++;
    if (row > LAST_ROW) throw new UserError('The sheet has no free member rows left.');
    const sr = Math.max(0, ...db.members.map((m) => m.sr || 0)) + 1;
    db.members = db.members.filter((m) => m.row !== row);
    db.members.push({ row, sr, name, status: 'Active' });
    db.members.sort((a, b) => a.row - b.row);
    await fileSave(db);
    return { row, sr, name };
  }
  const [mem] = await g.batchGet([`Members!A${FIRST_ROW}:C${LAST_ROW}`]);
  if (mem.some((r) => norm(r[1]).trim().toLowerCase() === name.toLowerCase())) throw new UserError(`${name} is already on the list.`);
  let idx = 0;
  while (idx < mem.length && norm(mem[idx][1]).trim() !== '') idx++;
  const row = FIRST_ROW + idx;
  if (row > LAST_ROW) throw new UserError('The sheet has no free member rows left.');
  // The row must already carry the tracker's formulas (the sheet was prepared for the app)
  const [reg] = await g.batchGet([`Register!B${row + REG_OFFSET}:D${row + REG_OFFSET}`], 'FORMULA');
  if (!String(reg?.[0]?.[2] ?? '').startsWith('=')) {
    throw new UserError('This sheet has not been prepared for new members yet (row has no formulas). See "Preparing the sheet" in the README.', 409);
  }
  const sr = Math.max(0, ...mem.map((r) => Number(r[0]) || 0)) + 1;
  await g.batchUpdate([{ range: `Members!A${row}:C${row}`, values: [[sr, name, 'Active']] }]);
  return { row, sr, name };
}

export async function setMembership(row, status) {
  row = Number(row);
  if (!['Active', 'Removed'].includes(status)) throw new UserError('Status must be Active or Removed.');
  if (!(row >= FIRST_ROW && row <= LAST_ROW)) throw new UserError('Unknown member.');
  if (useFile()) {
    const db = await fileLoad();
    const m = db.members.find((x) => x.row === row && x.name);
    if (!m) throw new UserError('Unknown member.', 404);
    m.status = status;
    await fileSave(db);
    return { row, name: m.name, status };
  }
  const [cur] = await g.batchGet([`Members!B${row}:C${row}`]);
  const name = norm(cur?.[0]?.[0]).trim();
  if (!name) throw new UserError('Unknown member.', 404);
  await g.batchUpdate([{ range: `Members!C${row}`, values: [[status]] }]);
  return { row, name, status };
}

export { colLetter };
