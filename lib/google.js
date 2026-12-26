// Minimal Google Sheets client using a service account (no extra packages).
import crypto from 'node:crypto';

let cached = { token: null, exp: 0 };

function b64url(input) {
  return Buffer.from(input).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

async function accessToken() {
  if (cached.token && Date.now() < cached.exp - 60_000) return cached.token;
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const key = (process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n');
  if (!email || !key) throw new Error('Google service account is not configured (see README).');
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(JSON.stringify({
    iss: email, scope: 'https://www.googleapis.com/auth/spreadsheets',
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
  const id = process.env.GOOGLE_SHEET_ID;
  if (!id) throw new Error('GOOGLE_SHEET_ID is not set (see README).');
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
    throw new Error(res.status === 403 || res.status === 404
      ? `Cannot open the Google Sheet (${msg}). Check GOOGLE_SHEET_ID and that the sheet is shared with the service account as Editor.`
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
