'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { api, ZonePill, fmtDate } from './util';

const ZONES = ['RED', 'WARNING'];

export default function MailPanel({ data, query, onSent }) {
  const d = data.dashboard;
  const memberByRow = useMemo(() => new Map(data.members.map((m) => [m.row, m])), [data]);
  const list = useMemo(() => d.rows.filter((r) => r.status !== 'Removed' && ZONES.includes(r.zone))
    .sort((a, b) => ZONES.indexOf(a.zone) - ZONES.indexOf(b.zone) || b.effAbs - a.effAbs || a.name.localeCompare(b.name)), [d]);
  const [sel, setSel] = useState(new Set());
  const [modal, setModal] = useState(null); // {rows, preview, results, busy, error, pin, open}

  const withEmail = (r) => Boolean(memberByRow.get(r.row)?.email);
  const toggle = (row) => setSel((s) => { const n = new Set(s); n.has(row) ? n.delete(row) : n.add(row); return n; });
  const zoneRows = (z) => list.filter((r) => r.zone === z && withEmail(r));
  const zoneAll = (z) => zoneRows(z).length > 0 && zoneRows(z).every((r) => sel.has(r.row));
  const toggleZone = (z) => setSel((s) => {
    const n = new Set(s); const all = zoneAll(z);
    zoneRows(z).forEach((r) => (all ? n.delete(r.row) : n.add(r.row)));
    return n;
  });

  const open = async (rows) => {
    setModal({ rows, busy: true });
    try {
      const res = await api('/api/mail', { method: 'POST', body: JSON.stringify({ ...query, rows, preview: true }) });
      setModal({ rows, preview: res.results, busy: false, pin: '', open: res.results.find((r) => r.ok)?.row });
    } catch (e) { setModal({ rows, busy: false, error: e.message }); }
  };
  const send = async () => {
    setModal((m) => ({ ...m, busy: true, error: null }));
    try {
      const rows = modal.preview.filter((p) => p.ok).map((p) => p.row);
      const res = await api('/api/mail', { method: 'POST', body: JSON.stringify({ ...query, rows, pin: modal.pin }) });
      setModal((m) => ({ ...m, busy: false, results: res.results }));
      setSel(new Set());
      onSent?.();
    } catch (e) { setModal((m) => ({ ...m, busy: false, error: e.message })); }
  };

  const ready = modal?.preview?.filter((p) => p.ok) || [];
  const skipped = modal?.preview?.filter((p) => !p.ok) || [];
  const noEmail = list.filter((r) => !withEmail(r)).length;

  return (
    <section className="card" style={{ marginBottom: 16 }}>
      <div className="card-pad" style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center', paddingBottom: 8 }}>
        <div>
          <h2 style={{ margin: 0 }}>Send zone warnings</h2>
          <p className="small muted" style={{ margin: '4px 0 0' }}>
            Each person gets their own email with their name and counts. Messages are set in <Link href="/settings" style={{ textDecoration: 'underline' }}>Settings</Link>.
          </p>
        </div>
        <div className="toolbar">
          <Link href="/settings" className="btn sm">Edit messages</Link>
          <button className="btn primary" disabled={sel.size === 0} onClick={() => open([...sel])}>Preview &amp; send ({sel.size})</button>
        </div>
      </div>
      {!data.mail?.ok && (
        <div className="banner" style={{ margin: '0 20px 12px' }}><div>Email sending isn’t set up yet, so you can preview messages but not send them. See “Email” in the README.</div></div>
      )}
      {noEmail > 0 && (
        <p className="small" style={{ margin: '0 20px 10px', color: 'var(--amber)' }}>
          {noEmail} member{noEmail > 1 ? 's' : ''} below {noEmail > 1 ? 'have' : 'has'} no email address. <Link href="/members" style={{ textDecoration: 'underline' }}>Add emails on the Members page</Link>.
        </p>
      )}
      {list.length === 0 ? <div className="empty">Everyone is in the safe zone for this period.</div> : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th style={{ width: 36 }}></th><th>Member</th><th>Zone</th><th className="c">Absent</th><th className="c">Sub</th><th className="hide-sm">Email</th><th className="hide-sm">Last mailed</th><th></th></tr>
            </thead>
            {ZONES.map((z) => {
              const rows = list.filter((r) => r.zone === z);
              if (!rows.length) return null;
              return (
                <tbody key={z}>
                  <tr>
                    <td colSpan={8} style={{ background: z === 'RED' ? 'var(--red-bg)' : 'var(--amber-bg)', padding: '8px 12px' }}>
                      <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center', fontWeight: 700, cursor: 'pointer' }}>
                        <input type="checkbox" checked={zoneAll(z)} onChange={() => toggleZone(z)} disabled={!zoneRows(z).length} />
                        Select all {z === 'RED' ? 'red' : 'warning'} ({zoneRows(z).length}{zoneRows(z).length !== rows.length ? ` of ${rows.length} with email` : ''})
                      </label>
                    </td>
                  </tr>
                  {rows.map((r) => {
                    const m = memberByRow.get(r.row);
                    return (
                      <tr key={r.row}>
                        <td><input type="checkbox" checked={sel.has(r.row)} disabled={!m?.email} onChange={() => toggle(r.row)} aria-label={`Select ${r.name}`} /></td>
                        <td className="name">{r.name}</td>
                        <td><ZonePill zone={r.zone} /></td>
                        <td className="c num">{r.A}</td>
                        <td className="c num">{r.S}</td>
                        <td className="hide-sm small">{m?.email || <Link href="/members" className="muted" style={{ textDecoration: 'underline' }}>Add email</Link>}</td>
                        <td className="hide-sm small muted">{m?.lastMailed ? m.lastMailed.at.slice(0, 10).split('-').reverse().join('/') : '—'}</td>
                        <td style={{ textAlign: 'right' }}><button className="btn sm" disabled={!m?.email} onClick={() => open([r.row])}>Send</button></td>
                      </tr>
                    );
                  })}
                </tbody>
              );
            })}
          </table>
        </div>
      )}

      {modal && (
        <div className="dialog-wrap" onClick={() => !modal.busy && setModal(null)}>
          <div className="dialog" style={{ width: 'min(640px, 100%)', maxHeight: '90vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            {modal.results ? (
              <>
                <h3>{modal.results.filter((r) => r.ok).length} email{modal.results.filter((r) => r.ok).length === 1 ? '' : 's'} sent</h3>
                <div className="list">
                  {modal.results.map((r) => (
                    <div className="list-row" key={r.row}><span className="name">{r.name}</span>
                      <span className="small" style={{ color: r.ok ? 'var(--green)' : 'var(--red)' }}>{r.ok ? `Sent to ${r.email}` : r.error}</span></div>
                  ))}
                </div>
                <p className="small muted">Every send is recorded in the “Mail Log” tab of the app data sheet.</p>
                <div className="actions"><button className="btn primary" onClick={() => setModal(null)}>Done</button></div>
              </>
            ) : modal.busy && !modal.preview ? (
              <div className="center"><span className="spinner" /> Preparing messages…</div>
            ) : (
              <>
                <h3>Send {ready.length} email{ready.length === 1 ? '' : 's'}?</h3>
                <p className="small muted" style={{ marginTop: 0 }}>Period: {d.custom ? `${fmtDate(d.windowStart)} – ${fmtDate(d.asOf)}` : `6 months up to ${fmtDate(d.asOf)}`}. Each person receives a separate email; nobody sees the others.</p>
                {modal.error && <div className="banner err"><div>{modal.error}</div></div>}
                {skipped.length > 0 && (
                  <div className="banner"><div><b>Not sent to {skipped.length}:</b> {skipped.map((s) => `${s.name || 'Row ' + s.row} (${s.error})`).join(', ')}</div></div>
                )}
                <div className="list">
                  {ready.map((p) => (
                    <div key={p.row} style={{ borderBottom: '1px solid var(--line)', padding: '8px 0' }}>
                      <button onClick={() => setModal((m) => ({ ...m, open: m.open === p.row ? null : p.row }))}
                        style={{ display: 'flex', width: '100%', justifyContent: 'space-between', gap: 8, background: 'none', border: 0, padding: 0, cursor: 'pointer', textAlign: 'left' }}>
                        <span><b>{p.name}</b> <span className="small muted">· {p.email}</span></span>
                        <ZonePill zone={p.zone} />
                      </button>
                      {modal.open === p.row && (
                        <div style={{ marginTop: 8, background: '#faf9f6', border: '1px solid var(--line)', borderRadius: 10, padding: 12 }}>
                          <div className="small"><b>Subject:</b> {p.subject}</div>
                          <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 13, margin: '8px 0 0' }}>{p.text}</pre>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                {data.mail?.needsPin && (
                  <input className="input" type="password" placeholder="Send PIN" value={modal.pin} onChange={(e) => setModal((m) => ({ ...m, pin: e.target.value }))} style={{ marginTop: 12, width: '100%' }} />
                )}
                <div className="actions">
                  <button className="btn" onClick={() => setModal(null)} disabled={modal.busy}>Cancel</button>
                  <button className="btn primary" onClick={send} disabled={modal.busy || !ready.length || !data.mail?.ok}>
                    {modal.busy ? <span className="spinner" /> : `Send ${ready.length} email${ready.length === 1 ? '' : 's'}`}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
