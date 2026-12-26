import { setMembership } from '@/lib/store';
import { handle, readJson } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function PATCH(req, { params }) {
  const { row } = await params;
  return handle(async () => setMembership(row, (await readJson(req)).status));
}
