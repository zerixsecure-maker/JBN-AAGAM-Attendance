'use client';
import { useMemo, useState } from 'react';
import { useApi, api, Loading, ErrorBox, ZonePill, Toast } from '@/components/util';
import MemberDrawer from '@/components/MemberDrawer';

export default function Members() {
  const { data, error, reload } = useApi('/api/data');
  const [tab, setTab] = useState('Active');
  const [search, setSearch] = useState('');
  const [edit, setEdit] = useState(null);   // {member, email, error}
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [open, setOpen] = useState(null);

  const zoneByRow = useMemo(() => Object.fromEntries((data?.dashboard.rows || []).map((r) => [r.row, r])), [data]);
  const list = useMemo(() => (data?.members || [])
    .filter((m) => (tab === 'Active' ? m.status !== 'Removed' : m.status === 'Removed'))
    .filter((m) => `${m.name} ${m.email}`.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => (a.sr ?? 999) - (b.sr ?? 999)), [data, tab, search]);

  if (error && !data) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return <Loading />;

  const active = data.members.filter((m) => m.status !== 'Removed');
  const former = data.members.length - active.length;
  const missing = active.filter((m) => !m.email).length;

  const saveEmail = async () => {
    setBusy(true);
    try {
      const r = await api('/api/members/email', { method: 'PATCH', body: JSON.stringify({ name: edit.member.name, email: edit.email.trim() }) });
      setToast(r.email ? `Email saved for ${r.name}` : `Email removed for ${r.name}`); setEdit(null); await reload();
    } catch (e) { setEdit((x) => ({ ...x, error: e.message })); } finally { setBusy(false); }
  };
  const openMember = open ? data.members.find((m) => m.row === open) : null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Members</h1>
          <p>{active.length} active · {former} former{missing ? ` · ${missing} active without email` : ''}</p>
        </div>
      </div>
      <p className="small muted" style={{ marginTop: -8, marginBottom: 16 }}>
        The list comes from the attendance sheet. To add or remove a member, update the sheet; the app picks it up automatically.
        Email addresses are kept by the app only, not in the attendance sheet.
      </p>

      <section className="card">
        <div className="card-pad" style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <div className="chips">
            <button className={`chip ${tab === 'Active' ? 'on' : ''}`} onClick={() => setTab('Active')}>Active ({active.length})</button>
            <button className={`chip ${tab === 'Removed' ? 'on' : ''}`} onClick={() => setTab('Removed')}>Former ({former})</button>
          </div>
          <input className="input" placeholder="Search name or email" value={search} onChange={(e) => setSearch(e.target.value)} style={{ width: 220 }} />
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>#</th><th>Name</th><th>Email</th><th>Zone now</th><th className="c hide-sm">Absent</th><th className="c hide-sm">Sub</th></tr></thead>
            <tbody>
              {list.map((m) => {
                const z = zoneByRow[m.row];
                return (
                  <tr key={m.row}>
                    <td className="muted num">{m.sr ?? ''}</td>
                    <td><button className="name" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', textAlign: 'left' }} onClick={() => setOpen(m.row)}>{m.name}</button></td>
                    <td className="small">
                      {m.email
                        ? <button style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'inherit', textAlign: 'left' }} title="Edit email" onClick={() => setEdit({ member: m, email: m.email })}>{m.email} <span className="muted">✎</span></button>
                        : <button className="btn sm" onClick={() => setEdit({ member: m, email: '' })}>+ Add email</button>}
                    </td>
                    <td><ZonePill zone={z?.zone} /></td>
                    <td className="c num hide-sm">{z?.A ?? ''}</td>
                    <td className="c num hide-sm">{z?.S ?? ''}</td>
                  </tr>
                );
              })}
              {list.length === 0 && <tr><td colSpan={6} className="empty">No members here.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {edit && (
        <div className="dialog-wrap" onClick={() => !busy && setEdit(null)}>
          <form className="dialog" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); saveEmail(); }}>
            <h3>Email for {edit.member.name}</h3>
            <p className="muted small" style={{ marginTop: 0 }}>Used for zone warning emails. Leave empty to remove.</p>
            <input className="input" type="email" autoFocus style={{ width: '100%' }} placeholder="name@example.com" value={edit.email} onChange={(e) => setEdit((x) => ({ ...x, email: e.target.value, error: null }))} />
            {edit.error && <p className="small" style={{ color: 'var(--red)' }}>{edit.error}</p>}
            <div className="actions">
              <button type="button" className="btn" onClick={() => setEdit(null)} disabled={busy}>Cancel</button>
              <button className="btn primary" disabled={busy}>{busy ? <span className="spinner" /> : 'Save'}</button>
            </div>
          </form>
        </div>
      )}
      <Toast msg={toast} onDone={() => setToast('')} />
      <MemberDrawer member={openMember} row={open ? zoneByRow[open] : null} meetings={data.meetings} dashboard={data.dashboard} onClose={() => setOpen(null)} />
    </>
  );
}
