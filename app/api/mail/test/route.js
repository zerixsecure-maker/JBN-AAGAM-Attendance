import { getData } from '@/lib/store';
import { computeDashboard } from '@/lib/zones';
import { getSettings, buildMail, sendOne, mailConfigured, DEFAULTS } from '@/lib/mail';
import { handle, readJson, todayIST } from '@/lib/api';
import { UserError } from '@/lib/store';

export const dynamic = 'force-dynamic';

// Sends a sample of one zone's mail to the sender's own mailbox only.
export async function POST(req) {
  return handle(async () => {
    const body = await readJson(req);
    const zone = body.zone === 'RED' ? 'RED' : 'WARNING';
    const cfg = mailConfigured();
    if (!cfg.ok) throw new UserError('Email sending is not set up yet (see README → Email).', 409);
    const settings = { ...(await getSettings()) };
    for (const k of Object.keys(DEFAULTS)) if (typeof body.settings?.[k] === 'string') settings[k] = body.settings[k];
    const dash = computeDashboard(await getData(), todayIST());
    const sample = dash.rows.find((r) => r.zone === zone) || { name: 'Sample Member', zone, A: 2, S: 1, effAbs: 2 };
    const mail = buildMail(settings, { ...sample, zone }, dash);
    await sendOne(settings, cfg.from, { subject: `[TEST] ${mail.subject}`, text: mail.text });
    return { sentTo: cfg.mode === 'dry-run' ? 'dry run' : cfg.from };
  });
}
