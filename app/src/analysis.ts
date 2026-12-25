// Turns the PRTG log into answers. No drawing and no network in here, so it can be tested on its own.
import { reasonOf, type Reason } from './reasons.ts';

export const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
export type Iv = [number, number];
export type Live = { status: number; message: string; value: string; tags: string; lastDown?: number };
export type Trend = { id: number; channel: string; points: number[] };   // one value per day, oldest first
export type Data = {
  v: 1; server: string; now: number;
  sensors: Record<string, [name: string, device: string, group: string, dev: number]>;
  rows: [id: number, t: number, code: number, text?: string][];
  live?: Record<string, Live>; trends?: Trend[]; sample?: boolean;
  /** Only with several servers. on: it is part of this view. */
  sites?: { id: string; name: string; url: string; now: number; error?: string; on: boolean }[];
};
/** With several servers, the ids of server number i start at i * SLOT. */
export const SLOT = 1e10, siteOf = (id: number) => Math.floor(id / SLOT), rawId = (id: number) => id % SLOT;
export type ServiceSetting = { cost?: number; target?: number; hours?: 'all' | 'work'; skip?: number[] };
/** delay: how many seconds PRTG waits. off: fixes that are switched off. first: devices the user named as the cause. */
export type MailChoice = { delay?: number; off?: string[]; first?: number[] };
export type Settings = { currency: string; services: Record<string, ServiceSetting>; mail?: MailChoice; parents?: Parents };
/** What a device depends on, chosen by the user. 0: nothing. */
export type Parents = Record<number, number>;

export type Failure = { id: number; t: number; end: number | null; len: number; text: string; sensor: string; device: string; group: string; dev: number; why: Reason; pattern: string; warned: number; inc: Incident };
export type Incident = { t: number; end: number; open: boolean; list: Failure[]; devs: Set<number>; title: string };
export type Device = { id: number; name: string; group: string; sensors: number[]; ping: boolean; down: Iv[] };
/** since: the oldest record of each server. full: from here on, all of them have records. */
export type Model = { d: Data; oldest: number; since: Map<number, number>; full: number; failures: Failure[]; incidents: Incident[]; devices: Map<number, Device>; blind: { id: number; t: number; end: number }[]; last: Map<number, { t: number; code: number }> };

const DOWN = 608, UNKNOWN = 601, WARNING = 609, PAUSED = new Set([603, 604, 605, 606, 615]);

/* ---------- Time ranges ---------- */
export function union(list: Iv[]): Iv[] {
  const out: Iv[] = [];
  for (const [a, b] of list.filter((x) => x[1] > x[0]).sort((x, y) => x[0] - y[0])) {
    const l = out[out.length - 1];
    if (l && a <= l[1]) l[1] = Math.max(l[1], b); else out.push([a, b]);
  }
  return out;
}
export const total = (list: Iv[]) => list.reduce((s, [a, b]) => s + b - a, 0);
/** The parts that two lists have in common. Both must come from union(). */
export function cross(x: Iv[], y: Iv[]): Iv[] {
  const out: Iv[] = [];
  for (let i = 0, j = 0; i < x.length && j < y.length;) {
    const a = Math.max(x[i][0], y[j][0]), b = Math.min(x[i][1], y[j][1]);
    if (b > a) out.push([a, b]);
    x[i][1] < y[j][1] ? i++ : j++;
  }
  return out;
}
/** Monday to Friday, 8:00 to 18:00 local time. */
export function workHours(from: number, to: number): Iv[] {
  const out: Iv[] = [], d = new Date(from); d.setHours(0, 0, 0, 0);
  for (; +d < to; d.setDate(d.getDate() + 1)) {
    if (d.getDay() % 6 === 0) continue;
    const a = new Date(d).setHours(8), b = new Date(d).setHours(18);
    if (b > from && a < to) out.push([Math.max(a, from), Math.min(b, to)]);
  }
  return out;
}
export const median = (a: number[]) => (a.length ? a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)] : 0);
export function countBy<T, K>(list: T[], key: (x: T) => K): { key: K; list: T[] }[] {
  const m = new Map<K, T[]>();
  for (const x of list) { const k = key(x), l = m.get(k); l ? l.push(x) : m.set(k, [x]); }
  return [...m].map(([key, list]) => ({ key, list })).sort((a, b) => b.list.length - a.list.length);
}

/* ---------- The log, put in order ---------- */
export function build(d: Data): Model {
  // Two devices with the same name in different groups get the group added, so people can tell them apart.
  const seenAs = new Map<string, number>(), twice = new Set<string>();
  for (const [, name, , dev] of Object.values(d.sensors)) { const o = seenAs.get(name); if (o !== undefined && o !== dev) twice.add(name); seenAs.set(name, dev); }
  const nameOf = (s: Data['sensors'][string]) => (twice.has(s[1]) ? `${s[1]} (${s[2]})` : s[1]);
  const failures: Failure[] = [], blind: Model['blind'] = [], state = new Map<number, { t: number; code: number }>(), open = new Map<number, Failure>(), dark = new Map<number, number>(), latest = new Map<number, Failure>();
  for (const [id, t, code, text = ''] of d.rows) {
    const s = d.sensors[id]; if (!s) continue;
    const before = state.get(id);
    if (code === DOWN) {
      const old = latest.get(id);
      // Down, then unknown, then down again: PRTG was restarted in between. It is still the same failure.
      if (!open.has(id) && old && before?.code === UNKNOWN && old.end === before.t && t - before.t < HOUR) { old.end = null; open.set(id, old); }
      if (!open.has(id)) {
        const why = reasonOf(text), f = { id, t, end: null, len: 0, text, sensor: s[0], device: nameOf(s), group: s[2], dev: s[3], why, pattern: why.id + '|' + text.replace(/\d+([.,]\d+)*/g, '#'), warned: before?.code === WARNING ? t - before.t : 0, inc: null! } as Failure;
        open.set(id, f); latest.set(id, f); failures.push(f);
      }
    } else if (open.has(id)) { open.get(id)!.end = t; open.delete(id); }
    if (code === UNKNOWN) { if (!dark.has(id)) dark.set(id, t); }
    else if (dark.has(id)) { blind.push({ id, t: dark.get(id)!, end: t }); dark.delete(id); }
    if (before?.code !== code) state.set(id, { t, code });
  }
  // PRTG says it is not down any more, but the log has no entry for that. Use the last time it was seen down.
  open.forEach((f, id) => { const l = d.live?.[id]; if (l && ![5, 13, 14].includes(l.status)) f.end = Math.max(f.t, Math.min(d.now, l.lastDown || f.t)); });
  dark.forEach((t, id) => blind.push({ id, t, end: d.now }));
  failures.forEach((f) => { f.len = (f.end ?? d.now) - f.t; });

  // Failures that start within two minutes of each other belong to one incident.
  // Two servers can fail in the same minute by chance, so an incident never spans two of them.
  const incidents: Incident[] = [], recent = new Map<number, { c: Incident; last: number }>();
  for (const f of failures) {
    const site = siteOf(f.id), r = recent.get(site); let c = r?.c;
    if (!c || f.t - r!.last > 2 * MIN || f.t - c.t > 10 * MIN) { c = { t: f.t, end: 0, open: false, list: [], devs: new Set(), title: '' }; incidents.push(c); }
    recent.set(site, { c, last: f.t }); c.list.push(f); c.devs.add(f.dev); f.inc = c;
  }
  for (const x of incidents) {
    const groups = new Set(x.list.map((f) => f.group)), n = new Set(x.list.map((f) => f.id)).size, a = x.list[0];
    x.open = x.list.some((f) => f.end === null); x.end = Math.max(...x.list.map((f) => f.t + f.len));
    x.title = n === 1 ? `${a.sensor} on ${a.device}` : x.devs.size === 1 ? `${a.device}, ${n} sensors` : groups.size === 1 ? `${a.group}, ${x.devs.size} devices` : `${x.devs.size} devices in ${groups.size} groups`;
  }

  // A device counts as down while its Ping is down. Without Ping, all its sensors have to be down.
  const devices = new Map<number, Device>(), bySensor = new Map<number, Iv[]>();
  for (const f of failures) if (f.why.id !== 'limit') { const l = bySensor.get(f.id) ?? []; l.push([f.t, f.t + f.len]); bySensor.set(f.id, l); }
  for (const id in d.sensors) { const s = d.sensors[id]; if (!devices.has(s[3])) devices.set(s[3], { id: s[3], name: nameOf(s), group: s[2], sensors: [], ping: false, down: [] }); devices.get(s[3])!.sensors.push(+id); }
  for (const v of devices.values()) {
    const pings = v.sensors.filter((id) => /^ping\b/i.test(d.sensors[id][0])); v.ping = pings.length > 0;
    const lists = (pings.length ? pings : v.sensors).map((id) => union(bySensor.get(id) ?? []));
    v.down = lists.reduce((a, b) => (a.length ? cross(a, b) : a));
  }
  const since = new Map<number, number>(); for (const id in d.sensors) since.set(siteOf(+id), d.now);
  if (since.size > 1) { const left = new Set(since.keys()); for (const r of d.rows) { const s = siteOf(r[0]); if (left.delete(s)) { since.set(s, r[1]); if (!left.size) break; } } } else if (d.rows.length) for (const s of since.keys()) since.set(s, d.rows[0][1]);
  return { d, oldest: d.rows.length ? d.rows[0][1] : d.now, since, full: since.size ? Math.max(...since.values()) : d.now, failures, incidents, devices, blind, last: state };
}

/* ---------- Answers for one period ---------- */
export type Service = { name: string; devices: Device[]; counted: Device[]; parked: Set<number>; down: Iv[]; lost: number; window: number; share: number; target: number; allowed: number; ok: boolean; seen: number; known: boolean; cost: number | null; rate: number; hours: 'all' | 'work'; months: { t: number; share: number | null }[] };
export type Cause = { key: string; title: string; means: string; checks: string[]; note: string; list: Failure[]; incidents: Incident[]; devs: Set<number>; time: number; outage: number; cost: number | null; open: boolean; last: number };
export type Watch = { id: number; kind: 'paused' | 'ack' | 'warning' | 'unknown' | 'unusual'; since: number | null; sensor: string; device: string; text: string };
export type Dark = { t: number; end: number; sensors: number; devices: string[]; groups: string[] };
export type Forecast = { id: number; name: string; device: string; channel: string; points: number[]; now: number; perDay: number; limit: number; days: number | null; soonest: number | null; latest: number | null; fast: number; slow: number; noise: number };
export type Finding = { key: string; tone: 'red' | 'amber' | 'blue'; title: string; text: string; impact: string; unit: string; go: { view: string; cause?: string; service?: string; still?: boolean } };
export type Answers = {
  from: number; to: number; live: boolean; start: number; failures: Failure[]; incidents: Incident[]; services: Service[]; causes: Cause[]; dark: Dark[]; seen: number;
  watch: Watch[]; noPing: Device[]; forecasts: Forecast[]; brief: number; warned: Failure[]; forgotten: Device[]; lost: number; cost: number | null; findings: Finding[]; openNow: Failure[];
};

/** Down for more than a week without a break: probably switched off for good. It does not count for its service unless the user wants it to. */
const isParked = (v: Device, now: number) => { const l = v.down[v.down.length - 1]; return !!l && l[1] >= now && now - l[0] > 7 * DAY; };

function services(m: Model, begin: number, to: number, s: Settings): Service[] {
  const { now } = m.d;
  return countBy([...m.devices.values()], (v) => v.group).map(({ key: name, list }) => {
    // Before its server's first record, nobody knows how a service was.
    const oldest = m.since.get(siteOf(list[0].id)) ?? m.oldest, start = Math.max(begin, oldest);
    const o = s.services[name] ?? {}, parked = new Set(list.filter((v) => isParked(v, now)).map((v) => v.id)), skip = new Set(o.skip ?? parked), counted = list.filter((v) => !skip.has(v.id)), target = o.target ?? 99.5, hours = o.hours ?? 'all', rate = o.cost ?? 0;
    const frame = (a: number, b: number): Iv[] => (b <= a ? [] : hours === 'work' ? workHours(a, b) : [[a, b]]);
    const all = union(counted.flatMap((v) => v.down.map((x) => [...x] as Iv))), win = frame(start, to), down = cross(all, win), window = total(win), lost = total(down), share = window ? 1 - lost / window : 1;
    const months: Service['months'] = [], d = new Date(now); d.setDate(1); d.setHours(0, 0, 0, 0); d.setMonth(d.getMonth() - 11);
    for (let i = 0; i < 12; i++) { const a = +d; d.setMonth(d.getMonth() + 1); const w = frame(Math.max(a, oldest), Math.min(+d, now)), t = total(w); months.push({ t: a, share: t ? 1 - total(cross(all, w)) / t : null }); }
    const allowed = window * (1 - target / 100), ids = new Set(counted.flatMap((v) => v.sensors)), all2 = Math.max(0, to - start) * ids.size;
    // Nobody can say a service was fine when PRTG did not watch it.
    const seen = all2 > 0 ? 1 - m.blind.reduce((x, b) => x + (ids.has(b.id) ? Math.max(0, Math.min(b.end, to) - Math.max(b.t, start)) : 0), 0) / all2 : 0, known = seen >= 0.9;
    return { name, devices: list, counted, parked, down, lost, window, share, target, allowed, ok: known && lost <= allowed, seen, known, cost: rate ? lost / HOUR * rate : null, rate, hours, months };
  }).sort((a, b) => b.lost - a.lost);
}

function causes(m: Model, list: Failure[], sv: Service[]): Cause[] {
  const groupOf = new Map(sv.map((x) => [x.name, x]));
  // Name the root of each incident, then put incidents with the same root together.
  const root = (x: Incident): [string, string] => {
    const a = x.list[0], probe = x.list.find((f) => f.why.id === 'probe'), groups = [...new Set(x.list.map((f) => f.group))].sort();
    if (probe) return ['probe|' + probe.id, `The probe ${probe.group} loses its connection`];
    if (x.devs.size > 2) return ['wide|' + groups.join('|'), groups.length === 1 ? `${groups[0]} fails as a whole` : `${groups.slice(0, 2).join(' and ')}${groups.length > 2 ? ' and more' : ''} fail together`];
    const dev = m.devices.get(a.dev)!, off = x.list.find((f) => /^ping\b/i.test(f.sensor) && f.why.id !== 'limit');
    if (x.devs.size === 1 && (off || (x.list.length > 2 && x.list.length >= dev.sensors.length / 2))) return ['dev|' + a.dev, `${a.device} drops off the network`];
    return [`one|${a.id}|${a.why.id}`, `${a.sensor} on ${a.device}: ${a.why.label.toLowerCase().replace(/snmp/, 'SNMP').replace(/windows/, 'Windows')}`];
  };
  const incs = [...new Set(list.map((f) => f.inc))], names = new Map<string, string>();
  return countBy(incs, (x) => { const [k, t] = root(x); names.set(k, t); return k; }).map(({ key, list: incidents }) => {
    const fs = incidents.flatMap((x) => x.list), devs = new Set(fs.map((f) => f.dev)), span = union(fs.map((f) => [f.t, f.t + f.len] as Iv));
    let outage = 0, cost: number | null = null;
    for (const { key: g, list: gf } of countBy(fs, (f) => f.group)) {
      const s = groupOf.get(g); if (!s) continue;
      const mine = union(countBy(gf, (f) => f.dev).filter((x) => s.counted.some((v) => v.id === x.key)).flatMap((x) => cross(m.devices.get(x.key)!.down, union(x.list.map((f) => [f.t, f.t + f.len] as Iv)))));
      const lost = total(cross(mine, s.down)); outage += lost; if (s.rate) cost = (cost ?? 0) + lost / HOUR * s.rate;
    }
    const main = countBy(fs, (f) => f.why).sort((a, b) => b.list.length - a.list.length)[0].key;
    const hours = new Array(24).fill(0) as number[]; incidents.forEach((x) => { hours[new Date(x.t).getHours()]++; });
    const top = hours.indexOf(Math.max(...hours)), mid = median(incidents.map((x) => x.end - x.t)), n = incidents.length;
    const note = n >= 5 && hours[top] / n >= 0.6 ? `${hours[top]} of ${n} times it started between ${top}:00 and ${top + 1}:00. Look at what runs then, such as a backup or an update.`
      : n >= 5 && mid < 10 * MIN ? 'It usually comes back within minutes. ' + (main.id === 'limit' ? 'The limit is probably too tight, or PRTG should wait longer before it reports an error.' : main.id === 'probe' ? 'Short drops like this are often restarts, or a PC going to sleep.' : 'That points to a weak connection, such as a bad cable or Wi-Fi.') : '';
    const wide = key.startsWith('wide|');
    return { key, title: names.get(key)!, means: wide ? 'Several devices fail in the same two minutes. The cause is something they share, such as a router, switch, power or VPN.' : main.means, checks: wide ? ['Find what these devices share, such as a router or a power strip, and check its log.', 'Add monitoring for that shared part, so PRTG names it first.'] : main.checks, note, list: fs, incidents, devs, time: total(span), outage, cost, open: incidents.some((x) => x.open), last: Math.max(...incidents.map((x) => x.t)) };
  }).sort((a, b) => b.outage - a.outage || b.list.length - a.list.length);
}

/** Straight-line forecast that ignores outliers (median of all slopes). Null days: no clear downward trend. */
export function forecast(points: number[], limit: number): { perDay: number; days: number | null; soonest: number | null; latest: number | null; fast: number; slow: number; noise: number } {
  const p = points.slice(-60), slopes: number[] = [];
  const none = { days: null, soonest: null, latest: null };
  if (p.length < 7) return { perDay: 0, ...none, fast: 0, slow: 0, noise: 0 };
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) slopes.push((p[j] - p[i]) / (j - i));
  // 95 % range of the slope (Kendall). It widens with noise and shrinks with more days.
  slopes.sort((x, y) => x - y); const N = slopes.length, L = p.length, c = 1.96 * Math.sqrt(L * (L - 1) * (2 * L + 5) / 18), fast = slopes[Math.max(0, Math.floor((N - c) / 2))], slow = slopes[Math.min(N - 1, Math.ceil((N + c) / 2))];
  const perDay = median(slopes), base = median(p.map((v, i) => v - perDay * i)), noise = median(p.map((v, i) => Math.abs(v - base - perDay * i))), now = p[p.length - 1];
  if (perDay >= 0 || -perDay * p.length < Math.max(1, 3 * noise)) return { perDay, ...none, fast, slow, noise };
  // Free space also jumps around its own trend, so the typical jump is added on both sides.
  const reach = (v: number, k: number) => (v <= limit ? 0 : k < 0 ? (v - limit) / -k : null);
  return { perDay, days: reach(now, perDay), soonest: reach(now - noise, fast), latest: reach(now + noise, slow), fast, slow, noise };
}
function forecasts(m: Model): Forecast[] {
  return (m.d.trends ?? []).filter((t) => m.d.sensors[t.id] && t.points.length).map((t) => {
    const s = m.d.sensors[t.id], text = m.failures.filter((f) => f.id === t.id).pop()?.text ?? '', hit = /limit of (\d+(?:[.,]\d+)?) ?%/i.exec(text), limit = hit ? parseFloat(hit[1].replace(',', '.')) : 10, f = forecast(t.points, limit);
    return { id: t.id, name: s[0], device: m.devices.get(s[3])!.name, channel: t.channel, points: t.points, now: +t.points[t.points.length - 1].toFixed(1), limit, ...f };
  }).sort((a, b) => (a.days ?? 1e9) - (b.days ?? 1e9) || a.now - b.now);
}

function darkTimes(m: Model, start: number, to: number) {
  const list = m.blind.filter((b) => b.end > start && b.t < to).map((b) => ({ ...b, t: Math.max(b.t, start), end: Math.min(b.end, to) })).sort((a, b) => a.t - b.t);
  const dark: (Dark & { ids: Set<number>; last: number })[] = [], open = new Map<string, typeof dark[0]>();
  for (const b of list) {
    const g = m.d.sensors[b.id][2]; let c = open.get(g);
    if (!c || b.t - c.last > 30 * MIN) { c = { t: b.t, end: b.end, sensors: 0, devices: [], groups: [], ids: new Set(), last: b.t }; dark.push(c); open.set(g, c); }
    c.last = b.t; c.end = Math.max(c.end, b.end); c.ids.add(b.id);
  }
  for (const c of dark) { const s = [...c.ids].map((id) => m.d.sensors[id]); c.sensors = c.ids.size; c.devices = [...new Set(s.map((x) => x[1]))]; c.groups = [...new Set(s.map((x) => x[2]))]; }
  let span = 0; for (const id in m.d.sensors) span += Math.max(0, to - Math.max(start, m.since.get(siteOf(+id)) ?? start));
  return { dark: dark as Dark[], seen: span > 0 ? 1 - list.reduce((a, b) => a + b.end - b.t, 0) / span : 1 };
}

const KIND: Record<number, Watch['kind']> = { 1: 'unknown', 4: 'warning', 6: 'unknown', 7: 'paused', 12: 'paused', 13: 'ack', 10: 'unusual' };
function watching(m: Model): Watch[] {
  const out: Watch[] = [];
  for (const id in m.d.live ?? {}) {
    const l = m.d.live![id], kind = KIND[l.status], s = m.d.sensors[id]; if (!kind || !s) continue;
    const e = m.last.get(+id), fits = e && (kind === 'warning' ? e.code === WARNING : kind === 'unknown' ? e.code === UNKNOWN : kind === 'paused' ? PAUSED.has(e.code) : kind === 'unusual' ? e.code === 610 : e.code === DOWN);
    out.push({ id: +id, kind, since: fits ? e.t : null, sensor: s[0], device: m.devices.get(s[3])!.name, text: l.message });
  }
  return out.sort((a, b) => (a.since ?? 0) - (b.since ?? 0));
}

export const plural = (n: number, w: string) => `${n.toLocaleString('en')} ${w}${n === 1 ? '' : 's'}`;
export function span(ms: number): string {
  const m = ms / MIN;
  if (m < 1) return m > 0 ? '< 1 min' : '0 min';
  if (m < 60) return Math.round(m) + ' min';
  if (m < 2880) return +(m / 60).toFixed(1) + ' h';
  return +(m / 1440).toFixed(m < 14400 ? 1 : 0) + ' days';
}
export const money = (n: number, currency: string) => new Intl.NumberFormat('en', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n);
/** Always rounded down, so a missed target never looks like a met one. */
export const percent = (x: number) => { const p = x * 100, d = p > 90 ? 100 : 10; return (p >= 100 ? '100' : (Math.floor(p * d + 1e-6) / d).toFixed(p > 90 ? 2 : 1)) + '\u00a0%'; };

export function answer(m: Model, days: number, s: Settings, range?: Iv | null): Answers {
  const { now } = m.d, from = range?.[0] ?? now - days * DAY, to = Math.min(now, range?.[1] ?? now), live = to >= now, start = Math.max(from, m.oldest), failures = m.failures.filter((f) => f.t >= from && f.t <= to), incidents = [...new Set(failures.map((f) => f.inc))];
  const sv = services(m, start, to, s), cs = causes(m, failures, sv), { dark, seen } = darkTimes(m, start, to), fc = forecasts(m);
  const brief = failures.filter((f) => f.end !== null && f.len < 5 * MIN).length, warned = failures.filter((f) => f.warned >= 30 * MIN), openNow = failures.filter((f) => f.end === null).sort((a, b) => a.t - b.t);
  const priced = sv.filter((x) => x.cost !== null), cost = priced.length ? priced.reduce((a, x) => a + x.cost!, 0) : null, lost = sv.reduce((a, x) => a + x.lost, 0);

  const F: Finding[] = [], add = (f: Finding) => { F.push(f); };
  const forgotten = [...m.devices.values()].filter((v) => isParked(v, now)), away = new Set(forgotten.map((v) => v.id)), fresh = openNow.filter((f) => !away.has(f.dev));
  if (live && fresh.length) add({ key: 'open', tone: 'red', title: fresh.length === 1 ? `${fresh[0].sensor} on ${fresh[0].device} is down` : `${fresh.length} sensors are down right now`, text: fresh.length === 1 ? fresh[0].why.means : `The oldest is ${fresh[0].sensor} on ${fresh[0].device}.`, impact: span(fresh[0].len), unit: 'and counting', go: { view: 'log', still: true } });
  if (live && forgotten.length) { const v = forgotten.sort((x, y) => x.down.at(-1)![0] - y.down.at(-1)![0])[0]; add({ key: 'forgotten', tone: 'red', title: forgotten.length === 1 ? `${v.name} looks forgotten` : `${forgotten.length} devices look forgotten`, text: `${v.name} has been down without a break. Repair it, or remove it from PRTG so it stops hiding real problems.`, impact: span(now - v.down.at(-1)![0]), unit: 'down', go: { view: 'gaps' } }); }
  const full = fc.find((x) => x.days !== null && x.days < 45 && !fresh.some((f) => f.id === x.id));
  if (live && full) add({ key: 'full', tone: 'red', title: `${full.name} on ${full.device} will run low`, text: `It loses ${Math.abs(full.perDay).toFixed(1)} points a day and reaches the ${full.limit} % limit soon.`, impact: full.days! < 1 ? 'now' : `${Math.round(full.days!)} days`, unit: full.days! < 1 ? 'at the limit' : 'left', go: { view: 'forecast' } });
  const missed = sv.filter((x) => x.known && !x.ok);
  if (missed.length) add({ key: 'sla', tone: 'red', title: missed.length === 1 ? `${missed[0].name} missed its target` : `${missed.length} services missed their target`, text: `${missed[0].name} was interrupted for ${span(missed[0].lost)}. A ${missed[0].target} % target allows ${span(missed[0].allowed)}.`, impact: missed[0].cost ? money(missed[0].cost, s.currency) : span(missed[0].lost - missed[0].allowed), unit: missed[0].cost ? 'lost' : 'too much', go: { view: 'services', service: missed[0].name } });
  const top = cs.find((x) => [...x.devs].some((v) => !away.has(v)));
  if (top && top.outage > 0 && lost > 0 && top.incidents.length > 1) add({ key: 'cause', tone: 'red', title: top.title, text: `${plural(top.incidents.length, 'time')} in this period. No other cause interrupts your services longer.`, impact: Math.round(top.outage / Math.max(1, cs.reduce((a, c) => a + c.outage, 0)) * 100) + ' %', unit: 'of lost time', go: { view: 'causes', cause: top.key } });
  if (seen < 0.99) { const w = dark.slice().sort((a, b) => (b.end - b.t) * b.sensors - (a.end - a.t) * a.sensors)[0]; add({ key: 'dark', tone: 'blue', title: 'PRTG was partly blind', text: live && w.end >= now ? `It has not seen ${w.devices.length === 1 ? w.devices[0] : w.groups[0]} for ${span(w.end - w.t)}. Whatever fails there is in no report.` : `${plural(dark.length, 'time')} it lost sight of sensors, once for ${span(w.end - w.t)}. Whatever failed then is in no report.`, impact: percent(1 - seen), unit: 'unseen', go: { view: 'gaps' } }); }
  const timed = cs.filter((c) => c.note && c !== top).sort((a, b) => b.list.length - a.list.length)[0];
  if (timed) add({ key: 'timed', tone: 'amber', title: timed.title, text: timed.note, impact: timed.incidents.length.toLocaleString('en'), unit: 'times', go: { view: 'causes', cause: timed.key } });
  if (warned.length > 2) add({ key: 'warned', tone: 'amber', title: 'Warnings came hours before the failure', text: `Before ${plural(warned.length, 'failure')}, the sensor already showed a warning. A notification for warnings gives you that time.`, impact: span(median(warned.map((f) => f.warned))), unit: 'typical head start', go: { view: 'gaps' } });
  if (failures.length > 20 && brief / failures.length > 0.25) add({ key: 'noise', tone: 'amber', title: 'Many alarms solved themselves', text: `${brief.toLocaleString('en')} of ${failures.length.toLocaleString('en')} were over within 5 minutes. Let PRTG wait 5 minutes before it notifies you.`, impact: Math.round(brief / failures.length * 100) + ' %', unit: 'noise', go: { view: 'emails' } });
  return { from, to, live, start, failures, incidents, services: sv, causes: cs, dark, seen, watch: watching(m), noPing: [...m.devices.values()].filter((v) => !v.ping), forecasts: fc, brief, warned, forgotten, lost, cost, findings: F, openNow };
}

/* ---------- Shapes in the data ---------- */
/** Two devices that keep failing within the same two minutes. first: how often a failed before b. */
export type Link = { a: number; b: number; n: number; first: number };
export function links(incs: Incident[]): Link[] {
  const out = new Map<string, Link>(), count = new Map<number, number>();
  for (const x of incs) {
    const order = [...new Set(x.list.map((f) => f.dev))]; order.forEach((d) => count.set(d, (count.get(d) ?? 0) + 1));
    if (order.length > 40) continue;     // everything at once says nothing about two devices
    for (let i = 0; i < order.length; i++) for (let j = i + 1; j < order.length; j++) {
      const swap = order[i] > order[j], a = swap ? order[j] : order[i], b = swap ? order[i] : order[j], k = a + '|' + b, l = out.get(k) ?? { a, b, n: 0, first: 0 };
      l.n++; if (!swap) l.first++; out.set(k, l);
    }
  }
  return [...out.values()].filter((l) => l.n > 1 && l.n / Math.min(count.get(l.a)!, count.get(l.b)!) >= 0.25).sort((x, y) => y.n - x.n).slice(0, 300);
}
/** How many failures start in each hour of the week. Monday is row 0. */
export function rhythm(list: Failure[]): number[][] {
  const g = Array.from({ length: 7 }, () => new Array(24).fill(0) as number[]);
  for (const f of list) { const d = new Date(f.t); g[(d.getDay() + 6) % 7][d.getHours()]++; }
  return g;
}
/** Share of failures that lasted longer than ms. */
export const lasting = (sorted: number[], ms: number) => { let lo = 0, hi = sorted.length; while (lo < hi) { const i = (lo + hi) >> 1; sorted[i] <= ms ? (lo = i + 1) : (hi = i); } return sorted.length ? 1 - lo / sorted.length : 0; };

/** The one sentence at the top of the page. */
export function headline(a: Answers): string {
  if (!a.failures.length) return 'Nothing failed in this period';
  const by = a.causes.slice().sort((x, y) => y.list.length - x.list.length), n = Math.min(3, by.length), share = by.slice(0, n).reduce((s, c) => s + c.list.length, 0) / a.failures.length;
  if (by.length <= 3) return `${plural(by.length, 'cause')} explain${by.length === 1 ? 's' : ''} all ${plural(a.failures.length, 'alarm')}`;
  return `${['', 'One', 'Two', 'Three'][n]} causes create ${Math.round(share * 100)}\u00a0% of your ${a.failures.length.toLocaleString('en')} alarms`;
}
