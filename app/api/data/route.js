import { getData } from '@/lib/store';
import { computeDashboard, meetingStats } from '@/lib/zones';
import { handle, todayIST, isIsoDate } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  return handle(async () => {
    const asOfParam = new URL(req.url).searchParams.get('asOf');
    const today = todayIST();
    const asOf = isIsoDate(asOfParam) ? asOfParam : today;
    const data = await getData();
    const stats = meetingStats(data);
    return {
      today,
      dashboard: computeDashboard(data, asOf),
      meetings: stats.map(({ date, tab, number, type, P, A, S, M, SO, CC, marked, pct }) => ({ date, tab, number, type, P, A, S, M, SO, CC, marked, pct })),
      members: data.members.map((m) => ({ row: m.row, sr: m.sr, name: m.name, status: m.status, marks: m.marks })),
    };
  });
}
