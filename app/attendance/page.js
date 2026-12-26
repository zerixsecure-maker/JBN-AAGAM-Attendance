'use client';
import Link from 'next/link';
import { useApi, Loading, ErrorBox, fmtMonth, weekday, pct } from '@/components/util';

export default function AttendanceGrid() {
  const { data, error, reload } = useApi('/api/data');
  if (error && !data) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return <Loading />;

  const today = data.today;
  const active = data.members.filter((m) => m.status !== 'Removed').length;
  const next = data.meetings.find((m) => m.date >= today)?.date;
  const byMonth = [];
  for (const m of data.meetings) {
    const key = m.date.slice(0, 7);
    if (!byMonth.length || byMonth.at(-1).key !== key) byMonth.push({ key, items: [] });
    byMonth.at(-1).items.push(m);
  }
  const todo = data.meetings.filter((m) => m.date <= today && m.marked === 0).length;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Attendance</h1>
          <p>{data.meetings.length} meetings · tap a date to mark attendance{todo ? ` · ${todo} past meeting${todo > 1 ? 's' : ''} not marked` : ''}</p>
        </div>
      </div>
      {byMonth.slice().reverse().map((grp) => (
        <section className="month" key={grp.key}>
          <h3>{fmtMonth(grp.items[0].date)}</h3>
          <div className="mgrid">
            {grp.items.map((m) => {
              const upcoming = m.date > today;
              const notMarked = !upcoming && m.marked === 0;
              const event = m.type !== 'Meeting';
              return (
                <Link key={m.date} href={`/attendance/${m.date}`} className={`mcard ${notMarked ? 'todo' : ''} ${m.date === next ? 'next' : ''}`}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <div className="d num">{Number(m.date.slice(8))} {fmtMonth(m.date).split(' ')[0].slice(0, 3)}</div>
                      <div className="w">{weekday(m.date)} · #{m.number}</div>
                    </div>
                    {event && m.marked > 0 && <span className="tag violet">{m.type === 'Socials' ? 'Socials' : 'Cross Chapter'}</span>}
                    {m.date === next && <span className="tag">Next</span>}
                  </div>
                  <div className="meta">
                    {upcoming && m.marked === 0 ? <span className="muted">Upcoming</span>
                      : notMarked ? <span style={{ color: 'var(--amber)', fontWeight: 650 }}>Not marked yet</span>
                        : <span className="muted num">{m.marked}/{active} marked</span>}
                    {!event && m.pct !== null && <b className="num">{pct(m.pct)}</b>}
                  </div>
                  {m.marked > 0 && !event && <div className="progress"><i style={{ width: `${Math.round((m.pct || 0) * 100)}%` }} /></div>}
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}
