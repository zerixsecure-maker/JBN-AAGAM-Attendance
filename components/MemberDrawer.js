'use client';
import { ZonePill, fmtDate, fmtShort } from './util';

const LABEL = { P: 'Present', A: 'Absent', S: 'Substitute', M: 'Medical', SO: 'Socials', CC: 'Cross Chapter' };

export default function MemberDrawer({ member, row, meetings, dashboard, onClose }) {
  if (!member) return null;
  const inWindow = (d) => d > dashboard.windowStart && d <= dashboard.asOf;
  const recorded = meetings.filter((m) => m.marked > 0 || member.marks[m.number - 1]);
  return (
    <div className="overlay" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()} aria-label={`${member.name} details`}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div>
            <div className="muted small">Member #{member.sr ?? '—'}{member.status === 'Removed' ? ' · left the group' : ''}</div>
            <h2 style={{ margin: '2px 0 8px', fontSize: 22 }}>{member.name}</h2>
            {row && <ZonePill zone={row.zone} />}
          </div>
          <button className="btn sm" onClick={onClose}>Close</button>
        </div>

        {row && (
          <>
            <p className="muted small" style={{ marginTop: 16 }}>
              Last 6 months up to {fmtDate(dashboard.asOf)}
            </p>
            <div className="counts">
              <span className="c-P">{row.P} present</span>
              <span className="c-A">{row.A} absent</span>
              <span className="c-S">{row.S} substitute</span>
              <span className="c-M">{row.M} medical</span>
            </div>
            <p className="small" style={{ marginTop: 10 }}>
              Effective absences: <b>{row.effAbs}</b>
              {row.extraSubs > 0 && <span className="muted"> (includes {row.extraSubs} substitute{row.extraSubs > 1 ? 's' : ''} beyond 3)</span>}
            </p>
            {row.nextIf && dashboard.next && (
              <div className="card card-pad" style={{ marginTop: 14, boxShadow: 'none' }}>
                <div className="small muted" style={{ marginBottom: 8 }}>At the next meeting, {fmtShort(dashboard.next)}:</div>
                <div className="list">
                  {[['Present', 'P'], ['Absent', 'A'], ['Sends a substitute', 'S']].map(([t, k]) => (
                    <div className="list-row" key={k}><span>If {t.toLowerCase()}</span><ZonePill zone={row.nextIf[k]} /></div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        <h3 style={{ fontSize: 14, margin: '22px 0 10px' }}>Meeting history</h3>
        {recorded.length === 0 ? <div className="empty">No meetings recorded yet.</div> : (
          <div className="hist">
            {recorded.slice().reverse().map((m) => {
              const v = member.marks[m.number - 1];
              return (
                <div key={m.date} className={`${v ? `c-${v}` : ''} ${inWindow(m.date) ? '' : 'out'}`} title={`${fmtDate(m.date)}: ${LABEL[v] || 'Not marked'}`}>
                  <b>{v || '–'}</b>{fmtShort(m.date)}
                </div>
              );
            })}
          </div>
        )}
        <p className="muted small" style={{ marginTop: 10 }}>Faded boxes are outside the current 6-month window.</p>
      </aside>
    </div>
  );
}
