// Same rules as the workbook's Dashboard:
//  RED     = effective absences >= 3   (effective absences = absences + every substitute beyond 3)
//  WARNING = effective absences >= 2, OR substitutes >= 2, OR absences + substitutes >= 5
//  SAFE    = everything else.  M, SO and CC never count against anyone.
//  Window  = meetings after (as-of date minus 6 months) up to and including the as-of date.

export function zoneOf(a, s) {
  const eff = a + Math.max(0, s - 3);
  if (eff >= 3) return 'RED';
  if (eff >= 2 || s >= 2 || a + s >= 5) return 'WARNING';
  return 'SAFE';
}

// Same as the spreadsheet EDATE(date, -months)
export function edate(iso, months) {
  const [y, m, d] = iso.split('-').map(Number);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12), nm = total % 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return `${ny}-${String(nm + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

function count(marks, meetings, inWindow) {
  const c = { P: 0, A: 0, S: 0, M: 0 };
  meetings.forEach((mt, i) => {
    if (!inWindow(mt.date)) return;
    const v = marks[i];
    if (v in c) c[v] += 1;
  });
  return c;
}

// from (optional, inclusive): custom range from..asOf instead of the rolling 6 months
export function computeDashboard(data, asOf, from = null) {
  const { members, meetings } = data;
  const start = from || edate(asOf, -6);
  const inWin = from ? (d) => d >= from && d <= asOf : (d) => d > start && d <= asOf;
  const windowMeetings = meetings.filter((m) => inWin(m.date));
  const next = meetings.find((m) => m.date > asOf) || null;
  const nextStart = next ? edate(next.date, -6) : null;

  const rows = members.map((mem) => {
    const c = count(mem.marks, meetings, inWin);
    const extra = Math.max(0, c.S - 3);
    const left = mem.status === 'Removed';
    let nextIf = null;
    let nc = null;
    if (next && !left) {
      nc = count(mem.marks, meetings, (d) => d > nextStart && d < next.date);
      nextIf = { P: zoneOf(nc.A, nc.S), A: zoneOf(nc.A + 1, nc.S), S: zoneOf(nc.A, nc.S + 1) };
    }
    return {
      row: mem.row, sr: mem.sr, name: mem.name, status: mem.status,
      ...c, extraSubs: extra, effAbs: c.A + extra,
      zone: left ? 'Left group' : zoneOf(c.A, c.S),
      nextIf, nextCounts: nc,
    };
  });

  const active = rows.filter((r) => r.status !== 'Removed');
  const tally = (z) => active.filter((r) => r.zone === z).length;
  return {
    asOf, windowStart: start, custom: Boolean(from),
    windowMeetings: windowMeetings.map((m) => m.date),
    next: next?.date || null, nextWindowStart: nextStart,
    totals: {
      active: active.length, RED: tally('RED'), WARNING: tally('WARNING'), SAFE: tally('SAFE'),
      // same as the sheet's "Would turn RED if absent next" (includes members already RED)
      redIfAbsent: active.filter((r) => r.nextIf?.A === 'RED').length,
      newRedIfAbsent: active.filter((r) => r.nextIf?.A === 'RED' && r.zone !== 'RED').length,
    },
    rows,
  };
}

// Per-meeting summary, same formulas as each meeting tab's Summary box
export function meetingStats(data) {
  return data.meetings.map((m, i) => {
    const c = { P: 0, A: 0, S: 0, M: 0, SO: 0, CC: 0, marked: 0 };
    for (const mem of data.members) {
      const v = mem.marks[i];
      if (v) { c.marked += 1; if (v in c) c[v] += 1; }
    }
    const base = c.P + c.A + c.S;
    return { ...m, ...c, pct: base ? (c.P + c.S) / base : null };
  });
}
