'use client';
import { useEffect, useRef, useState } from 'react';
import { api, Loading, ErrorBox, Toast } from '@/components/util';

const SAMPLE = {
  name: 'Rahul Mehta', first_name: 'Rahul', absences: 2, substitutes: 1, effective_absences: 2,
  as_of: '26 Dec 2026', period_start: '27 Jun 2026', next_meeting: '9 Jan 2027',
};
const render = (t, v) => String(t || '').replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m));

export default function Settings() {
  const [state, setState] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');
  const [zone, setZone] = useState('WARNING');
  const bodyRef = useRef(null);

  const load = async () => {
    setError(null);
    try { const s = await api('/api/settings'); setState(s); setForm(s.settings); } catch (e) { setError(e.message); }
  };
  useEffect(() => { load(); }, []);

  if (error && !state) return <ErrorBox error={error} onRetry={load} />;
  if (!form) return <Loading />;

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const dirty = JSON.stringify(form) !== JSON.stringify(state.settings);
  const vars = { ...SAMPLE, zone, ...(zone === 'RED' ? { absences: 3, effective_absences: 3 } : {}) };
  vars.signature = render(form.signature, vars);

  const insert = (ph) => {
    const el = bodyRef.current; const key = `${zone}.body`;
    if (!el) return set(key, form[key] + ph);
    const a = el.selectionStart, b = el.selectionEnd;
    set(key, form[key].slice(0, a) + ph + form[key].slice(b));
    requestAnimationFrame(() => { el.focus(); el.selectionStart = el.selectionEnd = a + ph.length; });
  };
  const save = async () => {
    setSaving(true); setError(null);
    try { const r = await api('/api/settings', { method: 'PUT', body: JSON.stringify({ settings: form }) }); setState((s) => ({ ...s, settings: r.settings })); setForm(r.settings); setToast('Settings saved'); }
    catch (e) { setError(e.message); } finally { setSaving(false); }
  };
  const test = async () => {
    setError(null);
    try { const r = await api('/api/mail/test', { method: 'POST', body: JSON.stringify({ zone, settings: form }) }); setToast(`Test email sent to ${r.sentTo}`); }
    catch (e) { setError(e.message); }
  };
  const reset = () => { set(`${zone}.subject`, state.defaults[`${zone}.subject`]); set(`${zone}.body`, state.defaults[`${zone}.body`]); };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <p>Warning emails for each zone. Saved in the app data sheet (never in the attendance sheet).</p>
        </div>
        <div className="toolbar">
          <button className="btn" onClick={() => setForm(state.settings)} disabled={!dirty || saving}>Discard</button>
          <button className="btn primary" onClick={save} disabled={!dirty || saving}>{saving ? <span className="spinner" /> : 'Save settings'}</button>
        </div>
      </div>

      {error && <div className="banner err"><div>{error}</div></div>}
      {!state.mail.ok && (
        <div className="banner"><div>Email sending isn’t set up yet. You can write and save messages now; sending starts once the email settings are added in Vercel (README → Email).</div></div>
      )}

      <section className="card card-pad" style={{ marginBottom: 16 }}>
        <h2>Sender</h2>
        <div className="grid two">
          <label className="small">Sender name<input className="input" style={{ width: '100%', marginTop: 4 }} value={form.fromName} onChange={(e) => set('fromName', e.target.value)} maxLength={80} /></label>
          <label className="small">Replies go to (optional)<input className="input" style={{ width: '100%', marginTop: 4 }} placeholder="e.g. mcom@yourdomain.com" value={form.replyTo} onChange={(e) => set('replyTo', e.target.value)} maxLength={120} /></label>
        </div>
        <label className="small" style={{ display: 'block', marginTop: 12 }}>Signature (used where a message has {'{signature}'})
          <textarea className="input" style={{ width: '100%', height: 70, marginTop: 4, padding: 10 }} value={form.signature} onChange={(e) => set('signature', e.target.value)} />
        </label>
      </section>

      <section className="card card-pad">
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
          <div className="chips">
            {['WARNING', 'RED'].map((z) => <button key={z} className={`chip ${zone === z ? 'on' : ''}`} onClick={() => setZone(z)}>{z === 'RED' ? 'Red zone message' : 'Warning zone message'}</button>)}
          </div>
          <div className="toolbar">
            <button className="btn sm" onClick={reset}>Restore default</button>
            <button className="btn sm" onClick={test} disabled={!state.mail.ok}>Send me a test</button>
          </div>
        </div>
        <div className="grid two">
          <div>
            <label className="small">Subject
              <input className="input" style={{ width: '100%', marginTop: 4 }} value={form[`${zone}.subject`]} onChange={(e) => set(`${zone}.subject`, e.target.value)} maxLength={200} />
            </label>
            <label className="small" style={{ display: 'block', marginTop: 12 }}>Message
              <textarea ref={bodyRef} className="input" style={{ width: '100%', height: 300, marginTop: 4, padding: 10, lineHeight: 1.5 }} value={form[`${zone}.body`]} onChange={(e) => set(`${zone}.body`, e.target.value)} />
            </label>
            <div className="small muted" style={{ marginTop: 8 }}>Click to insert — each person’s own details are filled in when sent:</div>
            <div className="chips" style={{ marginTop: 6 }}>
              {Object.entries(state.placeholders).map(([ph, label]) => <button key={ph} className="chip" title={label} onClick={() => insert(ph)}>{ph}</button>)}
            </div>
          </div>
          <div>
            <div className="small muted" style={{ marginBottom: 4 }}>Preview (sample member)</div>
            <div style={{ border: '1px solid var(--line)', borderRadius: 12, background: '#faf9f6', padding: 16 }}>
              <div className="small muted">From: {form.fromName}</div>
              <div style={{ fontWeight: 700, margin: '6px 0 12px' }}>{render(form[`${zone}.subject`], vars)}</div>
              <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 14, margin: 0 }}>{render(form[`${zone}.body`], vars)}</pre>
            </div>
          </div>
        </div>
      </section>
      <Toast msg={toast} onDone={() => setToast('')} />
    </>
  );
}
