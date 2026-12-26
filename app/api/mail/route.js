import { getData, logMails, EMAIL_RE, UserError } from '@/lib/store';
import { computeDashboard } from '@/lib/zones';
import { getSettings, buildMail, sendOne, mailConfigured, ZONES_MAILED } from '@/lib/mail';
import { handle, readJson, todayIST, isIsoDate } from '@/lib/api';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const stamp = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');

// Body: { asOf, from?, rows: [memberRow], pin?, preview? }
// Zones and addresses are worked out here from the sheet, never taken from the browser.
export async function POST(req) {
  return handle(async () => {
    const body = await readJson(req);
    if (process.env.SEND_PIN && body.pin !== process.env.SEND_PIN && !body.preview) throw new UserError('Wrong send PIN.', 403);
    const rows = [...new Set((body.rows || []).map(Number))];
    if (!rows.length) throw new UserError('Choose at least one member.');
    if (rows.length > 100) throw new UserError('At most 100 emails at a time.');
    const asOf = isIsoDate(body.asOf) ? body.asOf : todayIST();
    const from = isIsoDate(body.from) && body.from <= asOf ? body.from : null;
    const [data, settings] = await Promise.all([getData(), getSettings()]);
    const dash = computeDashboard(data, asOf, from);
    const byRow = new Map(dash.rows.map((r) => [r.row, r]));
    const emailOf = new Map(data.members.map((m) => [m.row, m.email]));

    const plan = rows.map((row) => {
      const r = byRow.get(row);
      if (!r) return { row, ok: false, error: 'Not a member' };
      const email = emailOf.get(row);
      if (r.status === 'Removed') return { row, name: r.name, ok: false, error: 'Has left the group' };
      if (!ZONES_MAILED.includes(r.zone)) return { row, name: r.name, ok: false, error: `Zone is ${r.zone}` };
      if (!email || !EMAIL_RE.test(email)) return { row, name: r.name, ok: false, error: 'No email address' };
      return { row, name: r.name, email, zone: r.zone, mail: buildMail(settings, r, dash), ok: true };
    });
    if (body.preview) return { results: plan.map(({ row, name, email, zone, mail, ok, error }) => ({ row, name, email, zone, ok, error, subject: mail?.subject, text: mail?.text })) };

    if (!mailConfigured().ok) throw new UserError('Email sending is not set up yet (see README → Email).', 409);
    const results = [];
    const log = [];
    for (const p of plan) {
      if (!p.ok) { results.push(p); continue; }
      try {
        await sendOne(settings, p.email, p.mail);
        results.push({ row: p.row, name: p.name, email: p.email, zone: p.zone, ok: true });
        log.push({ at: stamp(), name: p.name, email: p.email, zone: p.zone, subject: p.mail.subject, result: 'Sent' });
      } catch (e) {
        results.push({ row: p.row, name: p.name, email: p.email, zone: p.zone, ok: false, error: e.message });
        log.push({ at: stamp(), name: p.name, email: p.email, zone: p.zone, subject: p.mail.subject, result: `Failed: ${e.message}`.slice(0, 200) });
      }
    }
    await logMails(log).catch(() => {});
    return { results, sent: results.filter((r) => r.ok).length };
  });
}
