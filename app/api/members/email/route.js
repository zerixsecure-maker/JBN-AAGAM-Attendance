import { setEmail } from '@/lib/store';
import { handle, readJson } from '@/lib/api';

export const dynamic = 'force-dynamic';

// Only the member's email can be changed here (stored in the app data sheet, not the attendance file).
export async function PATCH(req) {
  return handle(async () => {
    const body = await readJson(req);
    return setEmail(String(body.name || ''), body.email);
  });
}
