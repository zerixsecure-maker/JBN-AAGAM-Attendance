'use client';
import { use, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { api, Loading, ErrorBox, Toast, fmtDate, weekday, pct } from '@/components/util';

const CODES = ['P', 'A', 'S', 'M', 'SO', 'CC'];
const LABEL = { P: 'Present', A: 'Absent', S: 'Substitute', M: 'Medical', SO: 'Socials', CC: 'Cross Chapter' };
const blank = { status: '', sub: '', remark: '' };
const same = (a, b) => a.status === b.status && (a.sub || '') === (b.sub || '') && (a.remark || '') === (b.remark || '');

export default function MeetingEditor({ params }) {
  const { date } = use(params);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [edits, setEdits] = useState({});       // row -> entry
  const [selected, setSelected] = useState(new Set());
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');
  const [notice, setNotice] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try { setData(await api(`/api/meetings/${date}`)); setEdits({}); setSelected(new Set()); }
    catch (e) { setError(e.message); }
  }, [date]);
  useEffect(() => { load(); }, [load]);

  const dirty = useMemo(() => {
    if (!data) return [];
    return data.members.filter((m) => edits[m.row] && !same(edits[m.row], m.entry));
  }, [data, edits]);

  useEffect(() => {
    const warn = (e) => { if (dirty.length) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty.length]);

  if (error && !data) return <ErrorBox error={error} onRetry={load} />;
  if (!data) return <Loading />;

  const entryOf = (m) => edits[m.row] || m.entry;
  const setEntry = (row, patch) => setEdits((e) => {
    const m = data.members.find((x) => x.row === row);
    const next = { ...(e[row] || m.entry), ...patch };
    if (next.status !== 'S') next.sub = '';
    return { ...e, [row]: next };
  });
  const toggleCode = (m, code) => setEntry(m.row, { status: entryOf(m).status === code ? '' : code });

  const q = search.trim().toLowerCase();
  const visible = data.members.filter((m) => m.name.toLowerCase().includes(q));
  const allSel = visible.length > 0 && visible.every((m) => selected.has(m.row));
  const toggleAll = () => setSelected((s) => {
    const n = new Set(s);
    if (allSel) visible.forEach((m) => n.delete(m.row)); else visible.forEach((m) => n.add(m.row));
    return n;
  });
  const toggleOne = (row) => setSelected((s) => { const n = new Set(s); n.has(row) ? n.delete(row) : n.add(row); return n; });
  const bulk = (code) => {
    setEdits((e) => {
      const out = { ...e };
      for (const row of selected) {
        const m = data.members.find((x) => x.row === row);
        const nx = { ...(out[row] || m.entry), status: code };
        if (code !== 'S') nx.sub = '';
        out[row] = nx;
      }
      return out;
    });
  };
  const markUnmarkedPresent = () => setEdits((e) => {
    const out = { ...e };
    for (const m of data.members) if (m.status !== 'Removed' && !entryOf(m).status) out[m.row] = { ...entryOf(m), status: 'P' };
    return out;
  });

  const save = async () => {
    setSaving(true); setNotice(null);
    try {
      const changes = dirty.map((m) => ({ row: m.row, from: m.entry, to: edits[m.row] }));
      const res = await api(`/api/meetings/${date}`, { method: 'POST', body: JSON.stringify({ changes }) });
      if (res.conflicts?.length) {
        setNotice({ type: 'err', text: `Saved ${res.saved}. ${res.conflicts.length} not saved because someone else changed them meanwhile: ${res.conflicts.map((c) => c.name).join(', ')}. The page now shows the latest marks; please check them.` });
      } else {
        setToast(`Saved ${res.saved} change${res.saved === 1 ? '' : 's'} to the sheet`);
      }
      await load();
    } catch (e) {
      setNotice({ type: 'err', text: `Not saved: ${e.message}` });
    } finally { setSaving(false); }
  };

  const counts = { P: 0, A: 0, S: 0, M: 0, SO: 0, CC: 0, none: 0 };
  data.members.forEach((m) => { const s = entryOf(m).status; if (s) counts[s] += 1; else if (m.status !== 'Removed') counts.none += 1; });
  const base = counts.P + counts.A + counts.S;
  const subsMissing = data.members.filter((m) => entryOf(m).status === 'S' && !entryOf(m).sub).length;

  return (
    <>
      <div className="page-head">
        <div>
          <Link href="/attendance" className="small muted">← All meetings</Link>
          <h1 style={{ marginTop: 4 }}>{weekday(date)}, {fmtDate(date)}</h1>
          <p>Meeting {data.meeting.number} · saved to the “{data.meeting.tab}” tab of the sheet</p>
        </div>
        <div className="counts">
          {CODES.map((c) => counts[c] > 0 && <span key={c} className={`c-${c}`}>{counts[c]} {LABEL[c]}</span>)}
          <span style={{ background: 'var(--grey-bg)', color: 'var(--muted)' }}>{counts.none} not marked</span>
          <span style={{ background: '#fff', border: '1px solid var(--line)' }}>Attendance {base ? pct((counts.P + counts.S) / base) : '—'}</span>
        </div>
      </div>

      {notice && <div className={`banner ${notice.type}`}><div>{notice.text}</div></div>}

      <div className="ebar">
        <div className="toolbar">
          <label className="btn" style={{ cursor: 'pointer' }}>
            <input type="checkbox" checked={allSel} onChange={toggleAll} /> Select all{selected.size ? ` (${selected.size})` : ''}
          </label>
          {selected.size > 0 ? (
            <>
              <span className="small muted">Mark selected as</span>
              <div className="seg">
                {CODES.map((c) => <button key={c} className={`c-${c}`} onClick={() => bulk(c)} title={LABEL[c]}>{c}</button>)}
                <button onClick={() => bulk('')} title="Clear mark">Clear</button>
              </div>
              <button className="btn sm" onClick={() => setSelected(new Set())}>Deselect</button>
            </>
          ) : (
            <button className="btn" onClick={markUnmarkedPresent} disabled={counts.none === 0}>Mark everyone unmarked as Present</button>
          )}
          <input className="input" placeholder="Search name" value={search} onChange={(e) => setSearch(e.target.value)} style={{ marginLeft: 'auto', width: 190 }} />
        </div>
      </div>

      <div className="card" style={{ overflow: 'hidden' }}>
        {visible.map((m) => {
          const e = entryOf(m);
          const changed = edits[m.row] && !same(edits[m.row], m.entry);
          return (
            <div key={m.row} className={`erow ${changed ? 'changed' : ''} ${selected.has(m.row) ? 'sel' : ''}`}>
              <input type="checkbox" checked={selected.has(m.row)} onChange={() => toggleOne(m.row)} aria-label={`Select ${m.name}`} />
              <div>
                <div className="name">{m.name}</div>
                <div className="small muted">{m.status === 'Removed' ? 'Left the group' : `#${m.sr ?? ''}`}{changed ? ' · unsaved' : ''}</div>
              </div>
              <div className="seg" role="group" aria-label={`Mark ${m.name}`}>
                {CODES.map((c) => (
                  <button key={c} className={`c-${c} ${e.status === c ? 'on' : ''}`} onClick={() => toggleCode(m, c)} title={LABEL[c]} aria-pressed={e.status === c}>{c}</button>
                ))}
              </div>
              <div className="extra">
                {e.status === 'S' && (
                  <input className="input" placeholder="Substitute's name" value={e.sub || ''} onChange={(ev) => setEntry(m.row, { sub: ev.target.value })} />
                )}
                <input className="input" placeholder="Remark (optional)" value={e.remark || ''} onChange={(ev) => setEntry(m.row, { remark: ev.target.value })} />
              </div>
            </div>
          );
        })}
        {visible.length === 0 && <div className="empty">No members match.</div>}
      </div>

      {dirty.length > 0 && (
        <div className="savebar">
          <span><b>{dirty.length}</b> unsaved change{dirty.length > 1 ? 's' : ''}{subsMissing ? ` · ${subsMissing} substitute name${subsMissing > 1 ? 's' : ''} missing` : ''}</span>
          <button className="btn ghost" onClick={() => setEdits({})} disabled={saving}>Discard</button>
          <button className="btn primary" onClick={save} disabled={saving}>{saving ? <span className="spinner" /> : 'Save to sheet'}</button>
        </div>
      )}
      <Toast msg={toast} onDone={() => setToast('')} />
    </>
  );
}
