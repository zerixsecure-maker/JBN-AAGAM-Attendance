import { getMeeting, saveMeeting } from '@/lib/store';
import { handle, readJson } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function GET(_req, { params }) {
  const { date } = await params;
  return handle(() => getMeeting(date));
}

export async function POST(req, { params }) {
  const { date } = await params;
  return handle(async () => {
    const body = await readJson(req);
    return saveMeeting(date, body.changes);
  });
}
