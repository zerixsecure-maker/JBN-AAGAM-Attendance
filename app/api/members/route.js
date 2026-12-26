import { addMember } from '@/lib/store';
import { handle, readJson } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  return handle(async () => addMember((await readJson(req)).name));
}
