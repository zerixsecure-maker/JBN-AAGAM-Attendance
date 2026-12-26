import { saveSettingsRaw } from '@/lib/store';
import { getSettings, DEFAULTS, PLACEHOLDERS, mailConfigured } from '@/lib/mail';
import { handle, readJson } from '@/lib/api';
import { UserError } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET() {
  return handle(async () => ({
    settings: await getSettings(), defaults: DEFAULTS, placeholders: PLACEHOLDERS,
    mail: { ...mailConfigured(), needsPin: Boolean(process.env.SEND_PIN) },
  }));
}

export async function PUT(req) {
  return handle(async () => {
    const body = await readJson(req);
    const out = {};
    for (const key of Object.keys(DEFAULTS)) {
      const v = String(body.settings?.[key] ?? DEFAULTS[key]);
      const max = key.endsWith('.body') || key === 'signature' ? 4000 : 200;
      if (v.length > max) throw new UserError(`"${key}" is too long.`);
      out[key] = v.replace(/\r\n/g, '\n');
    }
    if (out.replyTo && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(out.replyTo)) throw new UserError('Reply-to must be an email address or empty.');
    await saveSettingsRaw(out);
    return { settings: out };
  });
}
