import { getData, lastMailed } from '@/lib/store';
import { computeDashboard, meetingStats } from '@/lib/zones';
import { mailConfigured } from '@/lib/mail';
import { handle, todayIST, isIsoDate } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  return handle(async () => {
    const sp = new URL(req.url).searchParams;
    const today = todayIST();
    const asOf = isIsoDate(sp.get('asOf')) ? sp.get('asOf') : today;
    const from = isIsoDate(sp.get('from')) && sp.get('from') <= asOf ? sp.get('from') : null;
    const [data, mailed] = await Promise.all([getData({ fresh: sp.get('fresh') === '1' }), lastMailed().catch(() => ({}))]);
    const stats = meetingStats(data);
    return {
      today,
      sheetUpdated: data.modifiedTime || null,
      mail: { ...mailConfigured(), from: undefined, needsPin: Boolean(process.env.SEND_PIN) },
      dashboard: computeDashboard(data, asOf, from),
      meetings: stats.map(({ date, tab, number, type, P, A, S, M, SO, CC, marked, pct }) => ({ date, tab, number, type, P, A, S, M, SO, CC, marked, pct })),
      members: data.members.map((m) => ({
        row: m.row, sr: m.sr, name: m.name, status: m.status, email: m.email, marks: m.marks, lastMailed: mailed[m.name] || null,
      })),
    };
  });
}
