// Where things live in the Google Sheet. Matches the workbook layout exactly.
export const CODES = ['P', 'A', 'S', 'M', 'SO', 'CC'];
export const CODE_LABEL = {
  P: 'Present', A: 'Absent', S: 'Substitute', M: 'Medical', SO: 'Socials', CC: 'Cross Chapter',
};

export const FIRST_ROW = 4;          // first member row on Members and on every meeting tab
export const LAST_ROW = 153;         // last member row (150 member slots)
export const REG_OFFSET = 5;         // Register row = member row + 5
export const REG_FIRST_COL = 4;      // Register column D = first meeting
export const REG_LAST_COL = 38;      // Register column AL = last meeting

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function colLetter(n) {
  let s = '';
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

// '2026-11-14' -> '14 Nov 26' (the meeting tab name)
export function tabName(iso) {
  const [y, m, d] = iso.split('-');
  return `${d} ${MONTHS[Number(m) - 1]} ${y.slice(2)}`;
}

// Google Sheets date serial -> 'YYYY-MM-DD'
export function serialToIso(serial) {
  const ms = Math.round((Number(serial) - 25569) * 86400000);
  return new Date(ms).toISOString().slice(0, 10);
}

// Turns any text into a value that can never become a formula when written to the sheet
export function cleanText(v, max = 120) {
  return String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
}
