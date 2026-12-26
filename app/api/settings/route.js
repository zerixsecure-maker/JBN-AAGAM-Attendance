import { saveSettingsRaw, UserError } from '@/lib/store';
import { DEFAULTS, PLACEHOLDERS } from '@/lib/mailtext';
import { getSettings } from '@/lib/settings';
import { handle, readJson } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function GET() {
  return handle(async () => ({ settings: await getSettings(), defaults: DEFAULTS, placeholders: PLACEHOLDERS }));
}

export async function PUT(req) {
  return handle(async () => {
    const body = await readJson(req);
    const out = {};
    for (const key of Object.keys(DEFAULTS)) {
      const v = String(body.settings?.[key] ?? DEFAULTS[key]);
      if (v.length > (key.endsWith('.body') || key === 'signature' ? 4000 : 200)) throw new UserError(`"${key}" is too long.`);
      out[key] = v.replace(/\r\n/g, '\n');
    }
    await saveSettingsRaw(out);
    return { settings: out };
  });
}
