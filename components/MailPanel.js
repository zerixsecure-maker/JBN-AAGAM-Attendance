'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ZonePill, fmtDate } from './util';
import { buildMail, DEFAULTS } from '@/lib/mailtext';

const ZONES = ['RED', 'WARNING'];

const isPhone = () => typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

// Opens a ready-made draft. On a phone: the mail app (Gmail). On a computer: Gmail in the browser,
// in whichever Google account is signed in there.
export function draftUrl(to, subject, body) {
  if (isPhone()) {
    return `mailto:${encodeURIComponent(to || '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }
  const p = new URLSearchParams({ view: 'cm', fs: '1', to: to || '', su: subject, body });
  return `https://mail.google.com/mail/?${p.toString()}`;
}

export default function MailPanel({ data }) {
  const d = data.dashboard;
  const settings = { ...DEFAULTS, ...(data.settings || {}) };
  const memberByRow = useMemo(() => new Map(data.members.map((m) => [m.row, m])), [data]);
  const list = useMemo(() => d.rows.filter((r) => r.status !== 'Removed' && ZONES.includes(r.zone))
    .sort((a, b) => ZONES.indexOf(a.zone) - ZONES.indexOf(b.zone) || b.effAbs - a.effAbs || a.name.localeCompare(b.name)), [d]);
  const [sel, setSel] = useState(new Set());
  const [queue, setQueue] = useState(null);     // [row] for bulk
  const [opened, setOpened] = useState(new Set());
  const [peek, setPeek] = useState(null);

  const mailFor = (r) => {
    const m = memberByRow.get(r.row);
    const mail = buildMail(settings, r, d);
    return { ...mail, to: m?.email || '', url: draftUrl(m?.email || '', mail.subject, mail.text) };
  };
  const openDraft = (r) => {
    window.open(mailFor(r).url, '_blank', 'noopener');
    setOpened((s) => new Set(s).add(r.row));
  };
  const toggle = (row) => setSel((s) => { const n = new Set(s); n.has(row) ? n.delete(row) : n.add(row); return n; });
  const zoneRows = (z) => list.filter((r) => r.zone === z);
  const zoneAll = (z) => zoneRows(z).length > 0 && zoneRows(z).every((r) => sel.has(r.row));
  const toggleZone = (z) => setSel((s) => {
    const n = new Set(s); const all = zoneAll(z);
    zoneRows(z).forEach((r) => (all ? n.delete(r.row) : n.add(r.row)));
    return n;
  });

  const qRows = queue ? list.filter((r) => queue.includes(r.row)) : [];
  const nextUp = qRows.find((r) => !opened.has(r.row));
  const noEmail = list.filter((r) => !memberByRow.get(r.row)?.email).length;

  return (
    <section className="card" style={{ marginBottom: 16 }}>
      <div className="card-pad" style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center', paddingBottom: 8 }}>
        <div>
          <h2 style={{ margin: 0 }}>Send zone warnings</h2>
          <p className="small muted" style={{ margin: '4px 0 0' }}>
            Opens a ready-made email in Gmail with the member’s name and numbers filled in. You check it and press Send from your own account.
          </p>
        </div>
        <div className="toolbar">
          <Link href="/settings" className="btn sm">Edit messages</Link>
          <button className="btn primary" disabled={sel.size === 0} onClick={() => setQueue([...sel])}>Email selected ({sel.size})</button>
        </div>
      </div>
      {noEmail > 0 && (
        <p className="small muted" style={{ margin: '0 20px 10px' }}>
          {noEmail} of these {noEmail > 1 ? 'have' : 'has'} no saved email, so the “To” box will be empty and you can type it in Gmail.
          You can save emails on the <Link href="/members" style={{ textDecoration: 'underline' }}>Members page</Link>.
        </p>
      )}
      {list.length === 0 ? <div className="empty">Everyone is in the safe zone for this period.</div> : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th style={{ width: 36 }}></th><th>Member</th><th>Zone</th><th className="c">Absent</th><th className="c">Sub</th><th className="hide-sm">Email</th><th></th></tr>
            </thead>
            {ZONES.map((z) => {
              const rows = zoneRows(z);
              if (!rows.length) return null;
              return (
                <tbody key={z}>
                  <tr>
                    <td colSpan={7} style={{ background: z === 'RED' ? 'var(--red-bg)' : 'var(--amber-bg)', padding: '8px 12px' }}>
                      <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center', fontWeight: 700, cursor: 'pointer' }}>
                        <input type="checkbox" checked={zoneAll(z)} onChange={() => toggleZone(z)} />
                        Select all {z === 'RED' ? 'red' : 'warning'} ({rows.length})
                      </label>
                    </td>
                  </tr>
                  {rows.map((r) => {
                    const m = memberByRow.get(r.row);
                    return (
                      <tr key={r.row}>
                        <td><input type="checkbox" checked={sel.has(r.row)} onChange={() => toggle(r.row)} aria-label={`Select ${r.name}`} /></td>
                        <td className="name">{r.name}{opened.has(r.row) && <span className="small" style={{ color: 'var(--green)', fontWeight: 600 }}> · draft opened</span>}</td>
                        <td><ZonePill zone={r.zone} /></td>
                        <td className="c num">{r.A}</td>
                        <td className="c num">{r.S}</td>
                        <td className="hide-sm small muted">{m?.email || '—'}</td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <button className="btn sm" onClick={() => setPeek(r)} style={{ marginRight: 6 }}>Preview</button>
                          <button className="btn sm primary" onClick={() => openDraft(r)}>Open in Gmail</button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              );
            })}
          </table>
        </div>
      )}

      {peek && (() => {
        const mail = mailFor(peek);
        return (
          <div className="dialog-wrap" onClick={() => setPeek(null)}>
            <div className="dialog" style={{ width: 'min(600px, 100%)', maxHeight: '90vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
              <h3>{peek.name}</h3>
              <div className="small muted">To: {mail.to || '(type the address in Gmail)'}</div>
              <div style={{ marginTop: 10, background: '#faf9f6', border: '1px solid var(--line)', borderRadius: 10, padding: 14 }}>
                <div style={{ fontWeight: 700 }}>{mail.subject}</div>
                <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 14, margin: '10px 0 0' }}>{mail.text}</pre>
              </div>
              <div className="actions">
                <button className="btn" onClick={() => setPeek(null)}>Close</button>
                <button className="btn primary" onClick={() => { openDraft(peek); setPeek(null); }}>Open in Gmail</button>
              </div>
            </div>
          </div>
        );
      })()}

      {queue && (
        <div className="dialog-wrap" onClick={() => setQueue(null)}>
          <div className="dialog" style={{ width: 'min(560px, 100%)', maxHeight: '90vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h3>Email {qRows.length} member{qRows.length === 1 ? '' : 's'}</h3>
            <p className="small muted" style={{ marginTop: 0 }}>
              Each person gets their own personalised draft. Press <b>Open next</b> to open them one by one, then press Send in Gmail for each.
              Period: {d.custom ? `${fmtDate(d.windowStart)} – ${fmtDate(d.asOf)}` : `6 months up to ${fmtDate(d.asOf)}`}.
            </p>
            <div className="list">
              {qRows.map((r) => (
                <div className="list-row" key={r.row}>
                  <span><b>{r.name}</b> <span className="small muted">{memberByRow.get(r.row)?.email || 'no email saved'}</span></span>
                  <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <ZonePill zone={r.zone} />
                    {opened.has(r.row)
                      ? <span className="small" style={{ color: 'var(--green)', fontWeight: 650 }}>Opened ✓</span>
                      : <button className="btn sm" onClick={() => openDraft(r)}>Open</button>}
                  </span>
                </div>
              ))}
            </div>
            <div className="actions">
              <button className="btn" onClick={() => { setQueue(null); setSel(new Set()); }}>{nextUp ? 'Close' : 'Done'}</button>
              {nextUp && <button className="btn primary" onClick={() => openDraft(nextUp)}>Open next: {nextUp.name.split(' ')[0]} ({qRows.filter((r) => opened.has(r.row)).length + 1}/{qRows.length})</button>}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
