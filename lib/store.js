// App data: member emails, message settings and the mail log.
// Stored in a SEPARATE Google Sheet (APP_DATA_SHEET_ID) — never in the attendance file.
import fs from 'node:fs/promises';
import path from 'node:path';
import * as g from './google.js';
import { loadAttendance } from './source.js';
import { cleanText, colLetter } from './layout.js';

export class UserError extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }
export const EMAIL_RE = /^[^\s@<>(),;:"[\]]+@[^\s@<>(),;:"[\]]+\.[a-z]{2,}$/i;

const useFile = () => Boolean(process.env.APP_DATA_FILE);
const q = (tab) => `'${tab.replace(/'/g, "''")}'`;
const norm = (v) => (v === null || v === undefined ? '' : String(v));
const TABS = { emails: ['Emails', ['Member', 'Email']], settings: ['Settings', ['Setting', 'Value']], log: ['Mail Log', ['Sent at (IST)', 'Member', 'Email', 'Zone', 'Subject', 'Result']] };

async function fileLoad() {
  try { return JSON.parse(await fs.readFile(path.resolve(process.env.APP_DATA_FILE), 'utf8')); }
  catch { return { emails: {}, settings: {}, mailLog: [] }; }
}
async function fileSave(db) { await fs.writeFile(path.resolve(process.env.APP_DATA_FILE), JSON.stringify(db, null, 1)); }

let titlesCache = null;
async function ensureTab(key) {
  const [title, header] = TABS[key];
  titlesCache ||= await g.sheetTitles();
  if (titlesCache.includes(title)) return title;
  await g.structureUpdate([{ addSheet: { properties: { title, gridProperties: { rowCount: 1000, columnCount: header.length } } } }]);
  await g.batchUpdate([{ range: `${q(title)}!A1:${colLetter(header.length)}1`, values: [header] }]);
  titlesCache.push(title);
  return title;
}
async function readTab(key, cols) {
  const title = await ensureTab(key);
  const [rows] = await g.batchGet([`${q(title)}!A2:${cols}5000`]);
  return rows;
}

// ---------- emails (keyed by member name) ----------
export async function getEmails() {
  if (useFile()) return (await fileLoad()).emails || {};
  const out = {};
  for (const r of await readTab('emails', 'B')) if (norm(r[0]).trim()) out[norm(r[0]).trim()] = norm(r[1]).trim();
  return out;
}

export async function setEmail(name, rawEmail) {
  const email = cleanText(rawEmail, 120).toLowerCase();
  if (email && !EMAIL_RE.test(email)) throw new UserError('That does not look like a valid email address.');
  const att = await loadAttendance();
  const member = att.members.find((m) => m.name === name);
  if (!member) throw new UserError('Unknown member.', 404);
  if (useFile()) {
    const db = await fileLoad(); db.emails ||= {}; db.emails[name] = email; await fileSave(db);
    return { name, email };
  }
  const rows = await readTab('emails', 'B');
  const idx = rows.findIndex((r) => norm(r[0]).trim() === name);
  const at = idx >= 0 ? idx + 2 : rows.length + 2;
  await g.batchUpdate([{ range: `${q(TABS.emails[0])}!A${at}:B${at}`, values: [[name, email]] }]);
  return { name, email };
}

// ---------- settings ----------
export async function getSettingsRaw() {
  if (useFile()) return (await fileLoad()).settings || {};
  const out = {};
  for (const r of await readTab('settings', 'B')) if (norm(r[0])) out[norm(r[0])] = norm(r[1]);
  return out;
}
export async function saveSettingsRaw(obj) {
  const entries = Object.entries(obj).map(([k, v]) => [k, String(v ?? '')]);
  if (useFile()) { const db = await fileLoad(); db.settings = Object.fromEntries(entries); await fileSave(db); return; }
  const title = await ensureTab('settings');
  await g.batchUpdate([{ range: `${q(title)}!A2:B${entries.length + 1}`, values: entries }]);
}

// ---------- mail log ----------
export async function logMails(rows) {
  if (!rows.length) return;
  if (useFile()) { const db = await fileLoad(); db.mailLog = [...(db.mailLog || []), ...rows]; await fileSave(db); return; }
  const title = await ensureTab('log');
  await g.append(`${q(title)}!A1`, rows.map((r) => [r.at, r.name, r.email, r.zone, r.subject, r.result]));
}
export async function lastMailed() {
  const rows = useFile()
    ? ((await fileLoad()).mailLog || []).map((r) => [r.at, r.name, r.email, r.zone, r.subject, r.result])
    : await readTab('log', 'F');
  const out = {};
  for (const r of rows) if (norm(r[5]).startsWith('Sent')) out[norm(r[1])] = { at: norm(r[0]), zone: norm(r[3]) };
  return out;
}

// ---------- combined view ----------
export async function getData({ fresh = false } = {}) {
  const [att, emails] = await Promise.all([loadAttendance({ fresh }), getEmails()]);
  return { ...att, members: att.members.map((m) => ({ ...m, email: emails[m.name] || '' })) };
}
