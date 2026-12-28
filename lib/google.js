// Minimal Google Sheets client using a service account (no extra packages).
import crypto from 'node:crypto';

let cached = { token: null, exp: 0 };

// Accepts the private key however it was pasted: with or without quotes, with \n or real line breaks,
// or the whole JSON key file in GOOGLE_SERVICE_ACCOUNT_JSON.
export function normalizeKey(raw) {
  let k = String(raw || '').trim();
  if (k.startsWith('{')) { try { k = JSON.parse(k).private_key || ''; } catch { /* not JSON */ } }
  k = k.replace(/^["']+|["',]+$/g, '').trim();
  k = k.replace(/\\r/g, '').replace(/\\n/g, '\n').replace(/\r/g, '');
  const m = k.match(/-----BEGIN PRIVATE KEY-----([\s\S]*?)-----END PRIVATE KEY-----/);
  if (!m) return '';
  const body = m[1].replace(/[^A-Za-z0-9+/=]/g, '');
  return `-----BEGIN PRIVATE KEY-----\n${body.match(/.{1,64}/g).join('\n')}\n-----END PRIVATE KEY-----\n`;
}

function credentials() {
  let email = (process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || '').trim().replace(/^["']|["']$/g, '');
  let rawKey = process.env.GOOGLE_PRIVATE_KEY;
  if (process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    try {
      const j = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
      email ||= j.client_email; rawKey ||= j.private_key;
    } catch { throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON is not valid JSON. Paste the whole key file content.'); }
  }
  const key = normalizeKey(rawKey);
  if (!email) throw new Error('GOOGLE_SERVICE_ACCOUNT_EMAIL is not set (see README).');
  if (!key) throw new Error('GOOGLE_PRIVATE_KEY is missing or incomplete. It must include the -----BEGIN PRIVATE KEY----- and -----END PRIVATE KEY----- lines.');
  return { email, key };
}

function b64url(input) {
  return Buffer.from(input).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

async function accessToken() {
  if (cached.token && Date.now() < cached.exp - 60_000) return cached.token;
  const { email, key } = credentials();
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(JSON.stringify({
    iss: email, scope: 'https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive.readonly',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
  }));
  const signature = crypto.createSign('RSA-SHA256').update(`${header}.${claim}`).sign(key);
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${header}.${claim}.${b64url(signature)}`,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Google sign-in failed: ${data.error_description || data.error}`);
  cached = { token: data.access_token, exp: Date.now() + data.expires_in * 1000 };
  return cached.token;
}

async function call(path, { method = 'GET', body, query } = {}) {
  const id = process.env.APP_DATA_SHEET_ID;
  if (!id) throw new Error('APP_DATA_SHEET_ID is not set (see README).');
  const url = new URL(`https://sheets.googleapis.com/v4/spreadsheets/${id}${path}`);
  for (const [k, v] of Object.entries(query || {})) {
    for (const item of [].concat(v)) url.searchParams.append(k, item);
  }
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || res.statusText;
    if (/not supported for this document/i.test(msg)) {
      throw new Error('APP_DATA_SHEET_ID must point to a Google Sheet, not an Excel file (see README).');
    }
    throw new Error(res.status === 403 || res.status === 404
      ? `Cannot open the app data sheet (${msg}). Check APP_DATA_SHEET_ID and that it is shared with the service account as Editor.`
      : `Google Sheets error: ${msg}`);
  }
  return data;
}

// Read several ranges at once. render: 'UNFORMATTED_VALUE' | 'FORMULA'
export async function batchGet(ranges, render = 'UNFORMATTED_VALUE') {
  const data = await call('/values:batchGet', {
    query: { ranges, valueRenderOption: render, dateTimeRenderOption: 'SERIAL_NUMBER', majorDimension: 'ROWS' },
  });
  return (data.valueRanges || []).map((r) => r.values || []);
}

// Write cells exactly as given (RAW: text is never treated as a formula)
export async function batchUpdate(data) {
  if (!data.length) return;
  await call('/values:batchUpdate', { method: 'POST', body: { valueInputOption: 'RAW', data } });
}

// Spreadsheet-level changes (e.g. add a tab)
export async function structureUpdate(requests) {
  return call(':batchUpdate', { method: 'POST', body: { requests } });
}

export async function sheetTitles() {
  const data = await call('', { query: { fields: 'sheets.properties.title' } });
  return (data.sheets || []).map((s) => s.properties.title);
}

export async function append(range, values) {
  return call(`/values/${encodeURIComponent(range)}:append`, {
    method: 'POST',
    query: { valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS' },
    body: { values },
  });
}

// Download the attendance file (read-only). Works for an Excel file in Drive or a Google Sheet.
export async function downloadSpreadsheet(fileId) {
  const token = await accessToken();
  const auth = { Authorization: `Bearer ${token}` };
  const base = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`;
  const meta = await fetch(`${base}?fields=mimeType,modifiedTime&supportsAllDrives=true`, { headers: auth, cache: 'no-store' });
  const m = await meta.json().catch(() => ({}));
  if (!meta.ok) {
    throw new Error(meta.status === 404 || meta.status === 403
      ? 'Cannot open the attendance file. Check ATTENDANCE_FILE_ID and that the file is shared with the service account (Viewer is enough).'
      : `Google Drive error: ${m?.error?.message || meta.statusText}`);
  }
  const url = m.mimeType === 'application/vnd.google-apps.spreadsheet'
    ? `${base}/export?mimeType=${encodeURIComponent('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}`
    : `${base}?alt=media&supportsAllDrives=true`;
  const res = await fetch(url, { headers: auth, cache: 'no-store' });
  if (!res.ok) throw new Error(`Could not download the attendance file (${res.status}).`);
  return { buffer: Buffer.from(await res.arrayBuffer()), modifiedTime: m.modifiedTime };
}
