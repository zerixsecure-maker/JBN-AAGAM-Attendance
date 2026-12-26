'use client';
import { useCallback, useEffect, useState } from 'react';

const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const W = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const parts = (iso) => iso.split('-').map(Number);
export const fmtDate = (iso) => { if (!iso) return '—'; const [y, m, d] = parts(iso); return `${d} ${M[m - 1]} ${y}`; };
export const fmtShort = (iso) => { const [, m, d] = parts(iso); return `${d} ${M[m - 1]}`; };
export const fmtMonth = (iso) => { const [y, m] = parts(iso); return `${['January','February','March','April','May','June','July','August','September','October','November','December'][m - 1]} ${y}`; };
export const weekday = (iso) => { const [y, m, d] = parts(iso); return W[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; };
export const pct = (v) => (v === null || v === undefined ? '—' : `${Math.round(v * 100)}%`);

export async function api(url, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export function useApi(url) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try { setState({ data: await api(url), error: null, loading: false }); }
    catch (e) { setState((s) => ({ ...s, error: e.message, loading: false })); }
  }, [url]);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}

export function ZonePill({ zone }) {
  if (!zone) return null;
  const cls = zone === 'Left group' ? 'z-Left' : `z-${zone}`;
  return <span className={`pill ${cls}`}>{zone === 'Left group' ? 'Left group' : zone}</span>;
}

export function Loading({ text = 'Loading from the sheet…' }) {
  return <div className="center"><span className="spinner" /><span>{text}</span></div>;
}

export function ErrorBox({ error, onRetry }) {
  return (
    <div className="banner err">
      <div>
        <b>Couldn’t load the sheet.</b> {error}
        {onRetry && <> <button className="btn sm" style={{ marginLeft: 8 }} onClick={onRetry}>Try again</button></>}
      </div>
    </div>
  );
}

export function Toast({ msg, onDone }) {
  useEffect(() => { if (!msg) return; const t = setTimeout(onDone, 3500); return () => clearTimeout(t); }, [msg, onDone]);
  return msg ? <div className="toast" role="status">{msg}</div> : null;
}

export function Confirm({ title, children, confirmText = 'Confirm', danger, onConfirm, onCancel, busy }) {
  return (
    <div className="dialog-wrap" onClick={onCancel}>
      <div className="dialog" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <h3>{title}</h3>
        <div className="muted">{children}</div>
        <div className="actions">
          <button className="btn" onClick={onCancel} disabled={busy}>Cancel</button>
          <button className={`btn ${danger ? 'danger' : 'primary'}`} onClick={onConfirm} disabled={busy}>
            {busy ? <span className="spinner" /> : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
