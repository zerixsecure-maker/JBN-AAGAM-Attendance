'use client';
import { useMemo, useState } from 'react';
import { useApi, api, Loading, ErrorBox, ZonePill, Toast, Confirm } from '@/components/util';
import MemberDrawer from '@/components/MemberDrawer';

export default function Members() {
  const { data, error, reload } = useApi('/api/data');
  const [tab, setTab] = useState('Active');
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(null);   // {type:'add'|'remove'|'restore', member?}
  const [toast, setToast] = useState('');
  const [err, setErr] = useState('');
  const [open, setOpen] = useState(null);

  const zoneByRow = useMemo(() => Object.fromEntries((data?.dashboard.rows || []).map((r) => [r.row, r])), [data]);
  const list = useMemo(() => (data?.members || [])
    .filter((m) => (tab === 'Active' ? m.status !== 'Removed' : m.status === 'Removed'))
    .filter((m) => m.name.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name)), [data, tab, search]);

  if (error && !data) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return <Loading />;

  const activeCount = data.members.filter((m) => m.status !== 'Removed').length;
  const formerCount = data.members.length - activeCount;
  const clean = name.trim().replace(/\s+/g, ' ');
  const similar = clean.length > 2 ? data.members.filter((m) => m.name.toLowerCase().includes(clean.toLowerCase()) || clean.toLowerCase().includes(m.name.toLowerCase())) : [];

  const run = async () => {
    setBusy(true); setErr('');
    try {
      if (confirm.type === 'add') {
        const r = await api('/api/members', { method: 'POST', body: JSON.stringify({ name: clean }) });
        setToast(`${r.name} added to the sheet`); setName('');
      } else {
        const status = confirm.type === 'remove' ? 'Removed' : 'Active';
        const r = await api(`/api/members/${confirm.member.row}`, { method: 'PATCH', body: JSON.stringify({ status }) });
        setToast(status === 'Removed' ? `${r.name} moved to former members` : `${r.name} is active again`);
      }
      setConfirm(null);
      await reload();
    } catch (e) { setErr(e.message); setConfirm(null); }
    finally { setBusy(false); }
  };

  const openMember = open ? data.members.find((m) => m.row === open) : null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Members</h1>
          <p>{activeCount} active · {formerCount} former · changes are saved straight to the Members tab</p>
        </div>
      </div>

      <section className="card card-pad" style={{ marginBottom: 16 }}>
        <h2>Add a new member</h2>
        <form className="toolbar" onSubmit={(e) => { e.preventDefault(); if (clean.length >= 2) setConfirm({ type: 'add' }); }}>
          <input className="input" style={{ flex: 1, minWidth: 220 }} placeholder="Full name, as it should appear in the sheet" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
          <button className="btn primary" disabled={clean.length < 2}>Add member</button>
        </form>
        {similar.length > 0 && (
          <p className="small" style={{ color: 'var(--amber)', margin: '8px 0 0' }}>
            Similar name already on the list: {similar.map((m) => `${m.name}${m.status === 'Removed' ? ' (former — you can restore instead)' : ''}`).join(', ')}
          </p>
        )}
        <p className="small muted" style={{ margin: '8px 0 0' }}>New members start with a clean record. They appear in every meeting from now on.</p>
      </section>

      {err && <div className="banner err"><div>{err}</div></div>}

      <section className="card">
        <div className="card-pad" style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <div className="chips">
            <button className={`chip ${tab === 'Active' ? 'on' : ''}`} onClick={() => setTab('Active')}>Active ({activeCount})</button>
            <button className={`chip ${tab === 'Removed' ? 'on' : ''}`} onClick={() => setTab('Removed')}>Former ({formerCount})</button>
          </div>
          <input className="input" placeholder="Search name" value={search} onChange={(e) => setSearch(e.target.value)} style={{ width: 200 }} />
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>#</th><th>Name</th><th>Zone now</th><th className="c hide-sm">Absent</th><th className="c hide-sm">Sub</th><th></th></tr></thead>
            <tbody>
              {list.map((m) => {
                const z = zoneByRow[m.row];
                return (
                  <tr key={m.row}>
                    <td className="muted num">{m.sr ?? ''}</td>
                    <td><button className="name" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', textAlign: 'left' }} onClick={() => setOpen(m.row)}>{m.name}</button></td>
                    <td><ZonePill zone={z?.zone} /></td>
                    <td className="c num hide-sm">{z?.A ?? ''}</td>
                    <td className="c num hide-sm">{z?.S ?? ''}</td>
                    <td style={{ textAlign: 'right' }}>
                      {m.status === 'Removed'
                        ? <button className="btn sm" onClick={() => setConfirm({ type: 'restore', member: m })}>Restore</button>
                        : <button className="btn sm danger" onClick={() => setConfirm({ type: 'remove', member: m })}>Remove</button>}
                    </td>
                  </tr>
                );
              })}
              {list.length === 0 && <tr><td colSpan={6} className="empty">No members here.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {confirm?.type === 'add' && (
        <Confirm title={`Add ${clean}?`} confirmText="Add to sheet" onConfirm={run} onCancel={() => setConfirm(null)} busy={busy}>
          They’ll be added to the Members tab and appear on every meeting tab and the Dashboard.
        </Confirm>
      )}
      {confirm?.type === 'remove' && (
        <Confirm title={`Remove ${confirm.member.name}?`} confirmText="Remove" danger onConfirm={run} onCancel={() => setConfirm(null)} busy={busy}>
          They’ll be marked “Removed” and moved to former members. Their past attendance stays in the sheet, and they’re no longer counted in the totals. You can restore them any time.
        </Confirm>
      )}
      {confirm?.type === 'restore' && (
        <Confirm title={`Restore ${confirm.member.name}?`} confirmText="Restore" onConfirm={run} onCancel={() => setConfirm(null)} busy={busy}>
          They’ll be active again and counted in the totals, with their earlier attendance included.
        </Confirm>
      )}
      <Toast msg={toast} onDone={() => setToast('')} />
      <MemberDrawer member={openMember} row={open ? zoneByRow[open] : null} meetings={data.meetings} dashboard={data.dashboard} onClose={() => setOpen(null)} />
    </>
  );
}
