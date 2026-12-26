'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useApi, Loading, ErrorBox, ZonePill, fmtDate, fmtShort, pct } from '@/components/util';
import MemberDrawer from '@/components/MemberDrawer';
import MailPanel from '@/components/MailPanel';

const FILTERS = [['ALL', 'All'], ['RED', 'Red'], ['WARNING', 'Warning'], ['SAFE', 'Safe'], ['RISK', 'At risk next']];

export default function Dashboard() {
  const [mode, setMode] = useState('rolling');   // 'rolling' | 'custom'
  const [asOf, setAsOf] = useState('');
  const [from, setFrom] = useState('');
  const [fresh, setFresh] = useState(0);
  const qs = new URLSearchParams();
  if (asOf) qs.set('asOf', asOf);
  if (mode === 'custom' && from) qs.set('from', from);
  if (fresh) { qs.set('fresh', '1'); qs.set('t', String(fresh)); }
  const { data, error, loading, reload } = useApi(`/api/data${qs.toString() ? `?${qs}` : ''}`);
  const [filter, setFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(null);

  const d = data?.dashboard;
  const atRisk = useMemo(() => (d ? d.rows.filter((r) => r.status !== 'Removed' && r.zone !== 'RED' && r.nextIf?.A === 'RED') : []), [d]);
  const red = useMemo(() => (d ? d.rows.filter((r) => r.zone === 'RED') : []), [d]);
  const rows = useMemo(() => {
    if (!d) return [];
    const order = { RED: 0, WARNING: 1, SAFE: 2, 'Left group': 3 };
    return d.rows
      .filter((r) => r.status !== 'Removed')
      .filter((r) => (filter === 'ALL' ? true : filter === 'RISK' ? atRisk.includes(r) : r.zone === filter))
      .filter((r) => r.name.toLowerCase().includes(search.trim().toLowerCase()))
      .sort((a, b) => order[a.zone] - order[b.zone] || b.effAbs - a.effAbs || b.S - a.S || a.name.localeCompare(b.name));
  }, [d, filter, search, atRisk]);

  if (error && !data) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return <Loading />;

  const today = data.today;
  const unmarked = data.meetings.filter((m) => m.date <= d.asOf && m.date >= (d.custom ? d.windowStart : '0') && m.marked === 0);
  const recent = data.meetings.filter((m) => m.date <= d.asOf && m.marked > 0).slice(-12);
  const maxPct = 1;
  const openMember = open ? data.members.find((m) => m.row === open) : null;
  const openRow = open ? d.rows.find((r) => r.row === open) : null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Attendance dashboard</h1>
          <p>
            {d.custom ? `${fmtDate(d.windowStart)} – ${fmtDate(d.asOf)}` : d.asOf === today ? 'Last 6 months, as of today' : `Last 6 months, as of ${fmtDate(d.asOf)}`} · counting {d.windowMeetings.length} meetings
            {d.windowMeetings.length > 0 && <> ({fmtShort(d.windowMeetings[0])} – {fmtShort(d.windowMeetings.at(-1))})</>}
            {data.sheetUpdated && <> · sheet updated {new Date(data.sheetUpdated).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</>}
          </p>
        </div>
        <div className="toolbar">
          <div className="chips">
            <button className={`chip ${mode === 'rolling' ? 'on' : ''}`} onClick={() => setMode('rolling')}>Rolling 6 months</button>
            <button className={`chip ${mode === 'custom' ? 'on' : ''}`} onClick={() => { setMode('custom'); if (!from) setFrom(d.windowMeetings[0] || d.windowStart); }}>Custom range</button>
          </div>
          {mode === 'custom' && (
            <>
              <label className="small muted" htmlFor="from">From</label>
              <input id="from" className="input" type="date" value={from} max={asOf || d.asOf} onChange={(e) => setFrom(e.target.value)} />
            </>
          )}
          <label className="small muted" htmlFor="asof">{mode === 'custom' ? 'To' : 'As of'}</label>
          <input id="asof" className="input" type="date" value={asOf || d.asOf} onChange={(e) => setAsOf(e.target.value)} />
          {mode === 'rolling' && (
            <select className="select" value="" onChange={(e) => e.target.value && setAsOf(e.target.value)} aria-label="Pick a meeting date">
              <option value="">Pick a meeting…</option>
              {data.meetings.map((m) => <option key={m.date} value={m.date}>{fmtDate(m.date)}</option>)}
            </select>
          )}
          {(asOf || mode === 'custom') && <button className="btn sm" onClick={() => { setAsOf(''); setMode('rolling'); }}>Reset</button>}
          <button className="btn" onClick={() => setFresh(Date.now())} title="Read the latest version of the sheet">Refresh</button>
          <Link href="/members" className="btn">Members</Link>
        </div>
      </div>

      {unmarked.length > 0 && (
        <div className="banner">
          <div>
            <b>{unmarked.map((m) => fmtShort(m.date)).join(', ')} {unmarked.length > 1 ? 'are' : 'is'} not marked yet.</b>{' '}
            Unmarked meetings count as nothing, so some members may look safer than they are. Mark them in the attendance sheet.
          </div>
        </div>
      )}
      {loading && <div className="small muted" style={{ marginBottom: 8 }}><span className="spinner" /> Updating…</div>}

      <section className="grid stats" style={{ marginBottom: 16 }}>
        <button className={`stat ${filter === 'ALL' ? 'sel' : ''}`} onClick={() => setFilter('ALL')}>
          <div className="label">Active members</div><div className="value num">{d.totals.active}</div><div className="sub">in the group now</div>
        </button>
        <button className={`stat red ${filter === 'RED' ? 'sel' : ''}`} onClick={() => setFilter('RED')}>
          <div className="label">Red zone</div><div className="value num">{d.totals.RED}</div><div className="sub">3+ effective absences</div>
        </button>
        <button className={`stat warning ${filter === 'WARNING' ? 'sel' : ''}`} onClick={() => setFilter('WARNING')}>
          <div className="label">Warning</div><div className="value num">{d.totals.WARNING}</div><div className="sub">close to the limit</div>
        </button>
        <button className={`stat safe ${filter === 'SAFE' ? 'sel' : ''}`} onClick={() => setFilter('SAFE')}>
          <div className="label">Safe</div><div className="value num">{d.totals.SAFE}</div><div className="sub">no concerns</div>
        </button>
        <button className={`stat ${filter === 'RISK' ? 'sel' : ''}`} onClick={() => setFilter('RISK')}>
          <div className="label">At risk next meeting</div><div className="value num">{d.totals.newRedIfAbsent}</div>
          <div className="sub">{d.next ? `turn red if absent on ${fmtShort(d.next)}` : 'no more meetings scheduled'}</div>
        </button>
      </section>

      <section className="grid two" style={{ marginBottom: 16 }}>
        <div className="card card-pad">
          <h2>Red zone <span className="muted small">({red.length})</span></h2>
          {red.length === 0 ? <div className="empty">Nobody is in the red zone.</div> : (
            <div className="list">
              {red.map((r) => (
                <button key={r.row} className="list-row" style={{ border: 0, borderBottom: '1px solid var(--line)', background: 'none', textAlign: 'left', cursor: 'pointer' }} onClick={() => setOpen(r.row)}>
                  <span className="name">{r.name}</span>
                  <span className="small muted num">{r.A} absent · {r.S} sub{r.nextIf?.P === 'RED' ? ' · still red next meeting' : r.nextIf ? ' · clears if present next' : ''}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="card card-pad">
          <h2>At risk at the next meeting {d.next && <span className="muted small">({fmtDate(d.next)})</span>}</h2>
          {atRisk.length === 0 ? <div className="empty">Nobody turns red with one more absence.</div> : (
            <div className="list">
              {atRisk.map((r) => (
                <button key={r.row} className="list-row" style={{ border: 0, borderBottom: '1px solid var(--line)', background: 'none', textAlign: 'left', cursor: 'pointer' }} onClick={() => setOpen(r.row)}>
                  <span className="name">{r.name}</span>
                  <span className="small muted">turns red if absent{r.nextIf.S === 'RED' ? ' or substitute' : ''}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      <MailPanel data={data} query={{ asOf: d.asOf, from: d.custom ? d.windowStart : undefined }} onSent={reload} />

      {recent.length > 0 && (
        <section className="card card-pad" style={{ marginBottom: 16 }}>
          <h2>Attendance per meeting <span className="muted small">(present + substitute, last {recent.length} recorded)</span></h2>
          <div className="bars">
            {recent.map((m) => {
              const event = m.pct === null;
              const h = event ? 30 : Math.max(6, (m.pct / maxPct) * 100);
              return (
                <div key={m.date} className="bar" title={`${fmtDate(m.date)}: ${event ? m.type : pct(m.pct)}`}>
                  <span className="num">{event ? (m.type === 'Socials' ? 'SO' : 'CC') : pct(m.pct)}</span>
                  <div className="bar-track"><div className={`bar-fill ${event ? 'event' : ''}`} style={{ height: `${h}%` }} /></div>
                  <span>{fmtShort(m.date)}</span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="card">
        <div className="card-pad" style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <h2 style={{ margin: 0 }}>All members <span className="muted small">({rows.length})</span></h2>
          <div className="toolbar">
            <div className="chips">
              {FILTERS.map(([k, t]) => <button key={k} className={`chip ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{t}</button>)}
            </div>
            <input className="input" placeholder="Search name" value={search} onChange={(e) => setSearch(e.target.value)} style={{ width: 180 }} />
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Member</th><th className="c">Present</th><th className="c">Absent</th><th className="c">Sub</th>
                <th className="c hide-sm">Medical</th><th className="c">Eff. absences</th><th>Zone now</th>
                <th className="hide-sm">If absent next</th><th className="hide-sm">If substitute next</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.row} className="click" onClick={() => setOpen(r.row)}>
                  <td className="name">{r.name}</td>
                  <td className="c num">{r.P}</td>
                  <td className="c num">{r.A || <span className="muted">0</span>}</td>
                  <td className="c num">{r.S || <span className="muted">0</span>}</td>
                  <td className="c num hide-sm">{r.M || <span className="muted">0</span>}</td>
                  <td className="c num"><b>{r.effAbs}</b></td>
                  <td><ZonePill zone={r.zone} /></td>
                  <td className="hide-sm">{r.nextIf ? <ZonePill zone={r.nextIf.A} /> : <span className="muted">—</span>}</td>
                  <td className="hide-sm">{r.nextIf ? <ZonePill zone={r.nextIf.S} /> : <span className="muted">—</span>}</td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={9} className="empty">No members match.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <p className="muted small" style={{ marginTop: 14 }}>
        Rules: red at 3 absences; warning at 2 absences, 2 substitutes, or 5 absences + substitutes together.
        Every substitute beyond 3 counts as an absence. Medical, Socials and Cross Chapter are never counted against anyone.
      </p>

      <MemberDrawer member={openMember} row={openRow} meetings={data.meetings} dashboard={d} onClose={() => setOpen(null)} />
    </>
  );
}
