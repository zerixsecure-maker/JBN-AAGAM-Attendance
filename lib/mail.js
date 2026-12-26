// Zone warning e-mails: templates, placeholders and sending.
import nodemailer from 'nodemailer';
import { getSettingsRaw } from './store.js';

export const ZONES_MAILED = ['RED', 'WARNING'];

export const DEFAULTS = {
  fromName: 'JBN Aagam Goregaon M-Com',
  replyTo: '',
  signature: 'Regards,\nM-Com, JBN Aagam Goregaon',
  'WARNING.subject': 'Attendance reminder – {name}',
  'WARNING.body':
    'Dear {first_name},\n\nThis is a gentle reminder about your attendance at JBN Aagam Goregaon.\n\n' +
    'Between {period_start} and {as_of} you have {absences} absence(s) and {substitutes} substitute(s), which puts you in the WARNING zone.\n\n' +
    'Members with 3 effective absences in a rolling 6 months move to the RED zone. Please try to attend the next meeting on {next_meeting}.\n\n{signature}',
  'RED.subject': 'Important: attendance limit reached – {name}',
  'RED.body':
    'Dear {first_name},\n\nAs per the chapter attendance policy, you have reached the attendance limit.\n\n' +
    'Between {period_start} and {as_of} you have {absences} absence(s) and {substitutes} substitute(s) — {effective_absences} effective absence(s), which puts you in the RED zone.\n\n' +
    'Please get in touch with the M-Com before the next meeting on {next_meeting}.\n\n{signature}',
};

export const PLACEHOLDERS = {
  '{name}': 'Full name',
  '{first_name}': 'First name',
  '{zone}': 'RED or WARNING',
  '{absences}': 'Absences in the period',
  '{substitutes}': 'Substitutes in the period',
  '{effective_absences}': 'Absences + substitutes beyond 3',
  '{as_of}': 'End date of the period',
  '{period_start}': 'First meeting counted',
  '{next_meeting}': 'Next meeting date',
  '{signature}': 'Signature from Settings',
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmt = (iso) => { if (!iso) return 'the next meeting'; const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };

export async function getSettings() {
  return { ...DEFAULTS, ...(await getSettingsRaw()) };
}

export function firstName(name) {
  const parts = name.split(/\s+/).filter((p) => !/^(dr|ca|cs|mr|mrs|ms)\.?$/i.test(p));
  return parts[0] || name;
}

export function render(template, vars) {
  return String(template).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

export function buildMail(settings, row, dash) {
  const vars = {
    name: row.name,
    first_name: firstName(row.name),
    zone: row.zone,
    absences: row.A,
    substitutes: row.S,
    effective_absences: row.effAbs,
    as_of: fmt(dash.asOf),
    period_start: fmt(dash.custom ? dash.windowStart : dash.windowMeetings[0] || dash.windowStart),
    next_meeting: fmt(dash.next),
  };
  vars.signature = render(settings.signature, vars);
  return {
    subject: render(settings[`${row.zone}.subject`], vars).replace(/[\r\n]+/g, ' ').slice(0, 200),
    text: render(settings[`${row.zone}.body`], vars),
  };
}

export function mailConfigured() {
  if (process.env.MAIL_DRY_RUN === '1') return { ok: true, mode: 'dry-run', from: 'test@example.com' };
  if (process.env.SMTP_USER && process.env.SMTP_PASS) return { ok: true, mode: 'smtp', from: process.env.SMTP_USER };
  return { ok: false, mode: 'none', from: '' };
}

let transport;
function getTransport() {
  if (!transport) {
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: Number(process.env.SMTP_PORT || 465),
      secure: Number(process.env.SMTP_PORT || 465) === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transport;
}

export async function sendOne(settings, to, mail) {
  const cfg = mailConfigured();
  if (!cfg.ok) throw new Error('Email sending is not set up yet (see README → Email).');
  if (cfg.mode === 'dry-run') return { id: 'dry-run' };
  const info = await getTransport().sendMail({
    from: { name: settings.fromName.replace(/[\r\n"]/g, ''), address: process.env.SMTP_USER },
    to,
    replyTo: settings.replyTo || undefined,
    subject: mail.subject,
    text: mail.text,
  });
  return { id: info.messageId };
}
