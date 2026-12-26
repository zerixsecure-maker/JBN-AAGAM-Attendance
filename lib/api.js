import { NextResponse } from 'next/server';
import { UserError } from './store.js';

export function todayIST() {
  return new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
}
export const isIsoDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');

export async function handle(fn) {
  try {
    return NextResponse.json(await fn(), { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    const status = e instanceof UserError ? e.status : 500;
    if (status === 500) console.error(e);
    return NextResponse.json({ error: e.message || 'Something went wrong.' }, { status });
  }
}

export async function readJson(req) {
  try { return await req.json(); } catch { throw new UserError('Invalid request.'); }
}
