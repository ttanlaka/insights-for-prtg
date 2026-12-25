// Finds unnecessary alarm emails and replays the history with fixes switched on or off.
// It works on the failures from build(), so this screen and all others count the same things. All times in here are in seconds.
import { plural, siteOf, type Finding, type Model, type Parents } from './analysis.ts';

export type Options = { delay?: number; times?: number; first?: number[]; off?: string[]; parents?: Parents };
export type Alarm = { key: string; id: number; dev: number; start: number; end: number; by: string };
export type Rule = { key: string; kind: 'dep' | 'own' | 'flap'; saves: number; parts: { name: string; n: number }[]; master?: number; members?: number[]; together?: number; of?: number; unsure?: boolean };
export type Result = { alarms: Alarm[]; before: number; after: number; rules: Rule[]; tooShort: number; noPing: number; from: number; to: number; delay: number; devices: Map<number, string>; sensors: Map<number, { name: string; dev: number }>; ping: Map<number, number> };

export const FLAP = { count: 5, hours: 24, wait: 300 }, TOGETHER = 300, SHARE = 0.8, RECOVERY = 300;
export const NETWORK = /(router|switch|firewall|gateway|load.?balancer|netscaler|core|vpn|\blb\b|\bsw\b|\bfw\b|\bgw\b)/i;

/** Would PRTG have kept quiet about this alarm, because its master was down as well? */
function covered(a: Alarm, masters: Alarm[] | undefined, delay: number) {
  for (const m of masters ?? []) { if (m.start > a.start + delay) break; if (m.end > a.start && a.end <= m.end + RECOVERY) return true; }
  return false;
}

/** from and to are in milliseconds, like everywhere else in the app. */
export function analyse(m: Model, from: number, to: number, o: Options = {}): Result {
  const now = m.d.now / 1000, delay = o.delay ?? 60, times = o.times ?? 3, first = new Set(o.first ?? []), off = new Set(o.off ?? []);
  const sensors = new Map(Object.entries(m.d.sensors).map(([id, s]) => [+id, { name: s[0], dev: s[3] }])), devices = new Map([...m.devices].map(([id, v]) => [id, v.name])), ping = new Map<number, number>();
  sensors.forEach((s, id) => { if (/^ping\b/i.test(s.name) && !ping.has(s.dev)) ping.set(s.dev, id); });
  const all = m.failures.filter((f) => f.t >= from && f.t <= to).map((f): Alarm => ({ key: `${f.id}|${f.t}`, id: f.id, dev: f.dev, start: f.t / 1000, end: f.end === null ? Infinity : f.end / 1000, by: '' })), alarms = all.filter((a) => Math.min(a.end, now) - a.start >= delay), of = new Map<number, Alarm[]>();
  for (const a of alarms) of.get(a.id)?.push(a) ?? of.set(a.id, [a]);

  // Which devices fail together?
  const down = alarms.filter((a) => ping.get(a.dev) === a.id), count = new Map<number, number>(), pairs = new Map<number, Map<number, number>>();
  for (const a of down) count.set(a.dev, (count.get(a.dev) ?? 0) + 1);
  down.forEach((a, i) => {
    const hit = new Set<number>();
    for (const step of [-1, 1]) for (let j = i + step; j >= 0 && j < down.length && Math.abs(down[j].start - a.start) <= TOGETHER; j += step) if (down[j].dev !== a.dev && siteOf(down[j].dev) === siteOf(a.dev)) hit.add(down[j].dev);
    const p = pairs.get(a.dev) ?? new Map<number, number>(); pairs.set(a.dev, p); hit.forEach((x) => p.set(x, (p.get(x) ?? 0) + 1));
  });
  const follows = new Map<number, Map<number, number>>();   // follows[a][b]: how often b failed when a failed, if that is nearly always
  pairs.forEach((p, a) => p.forEach((n, b) => { if (n >= times && n / count.get(a)! >= SHARE) (follows.get(a) ?? follows.set(a, new Map()).get(a)!).set(b, n); }));

  // Who is more likely the cause? Chosen by the user, then network equipment, then the one with most followers.
  const rank = (x: number) => (first.has(x) ? 1e9 : 0) + (NETWORK.test(devices.get(x)!) ? 1e6 : 0) + 100 * (follows.get(x)?.size ?? 0) + 1 / (1 + x);
  const master = new Map<number, number>(), unsure = new Set<number>(), told = o.parents ?? {}, circle = (b: number, a: number) => { let p: number | undefined = a; while (p !== undefined && p !== b) p = master.get(p); return p === b; };
  for (const b in told) if (told[b] && devices.has(+b) && devices.has(told[b]) && siteOf(+b) === siteOf(told[b]) && !circle(+b, told[b])) master.set(+b, told[b]);
  for (const b of count.keys()) {
    if (told[b] !== undefined) continue;
    let best: { a: number; hits: number; rank: number; both: boolean } | null = null;
    follows.forEach((f, a) => {
      const hits = f.get(b); if (hits === undefined) return; const both = !!follows.get(b)?.has(a), r = rank(a); if (both && r < rank(b)) return;
      if (!best || hits > best.hits || (hits === best.hits && r > best.rank)) best = { a, hits, rank: r, both };
    });
    const x = best as { a: number; rank: number; both: boolean } | null; if (!x) continue;
    if (circle(b, x.a)) continue;
    master.set(b, x.a); if (x.both && x.rank < 1e6) unsure.add(b);
  }

  // Replay the history with the fixes, one after the other.
  const groups = new Map<number, number[]>(); master.forEach((a, b) => groups.get(a)?.push(b) ?? groups.set(a, [b]));
  const run = (skip: Set<string>): Rule[] => {
    const rules: Rule[] = [], tally = (l: Map<string, number>) => [...l].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n); alarms.forEach((a) => { a.by = ''; });
    const take = (key: string, test: (a: Alarm) => boolean, name: (a: Alarm) => string) => { const l = new Map<string, number>(); let saves = 0; for (const a of alarms) if (!a.by && test(a)) { a.by = key; saves++; l.set(name(a), (l.get(name(a)) ?? 0) + 1); } return { saves, parts: tally(l) }; };
    const device = (a: Alarm) => devices.get(a.dev)!;
    groups.forEach((members, a) => {
      const key = 'dep' + a; if (skip.has(key)) return; const set = new Set(members), t = take(key, (x) => set.has(x.dev) && covered(x, of.get(ping.get(a)!), delay), device);
      if (t.saves) rules.push({ key, kind: 'dep', ...t, master: a, members: members.slice().sort((x, y) => devices.get(x)!.localeCompare(devices.get(y)!)), together: Math.min(...members.map((x) => follows.get(a)?.get(x) ?? 0)), of: count.get(a) ?? 0, unsure: members.some((x) => unsure.has(x)) });
    });
    if (!skip.has('own')) { const t = take('own', (x) => { const p = ping.get(x.dev); return p !== undefined && p !== x.id && covered(x, of.get(p), delay); }, device); if (t.saves) rules.push({ key: 'own', kind: 'own', ...t }); }
    if (!skip.has('flap') && delay < FLAP.wait) {
      const short = new Map<number, Alarm[]>(); for (const x of alarms) if (!x.by && ping.get(x.dev) !== x.id && Math.min(x.end, now) - x.start < FLAP.wait) short.get(x.id)?.push(x) ?? short.set(x.id, [x]);
      const hot = new Set<Alarm>(); short.forEach((l) => { if (l.some((x, i) => i >= FLAP.count - 1 && x.start - l[i - FLAP.count + 1].start <= FLAP.hours * 3600)) l.forEach((x) => hot.add(x)); });
      const t = take('flap', (x) => hot.has(x), (x) => `${device(x)}, ${sensors.get(x.id)!.name}`); if (t.saves) rules.push({ key: 'flap', kind: 'flap', ...t });
    }
    return rules;
  };
  // Every fix stays in the list. One that is switched off shows what it would save with all others on.
  const full = run(new Set()).sort((a, b) => b.saves - a.saves); let rules = full;
  if (full.some((r) => off.has(r.key))) { const now = new Map(run(off).map((r) => [r.key, r])); rules = full.map((r) => (off.has(r.key) ? r : now.get(r.key) ?? { ...r, saves: 0, parts: [] })); }
  return { alarms, before: alarms.length, after: alarms.filter((a) => !a.by).length, rules, tooShort: all.length - alarms.length, noPing: [...devices.keys()].filter((x) => !ping.has(x)).length, from: Math.max(from, m.oldest) / 1000, to: to / 1000, delay, devices, sensors, ping };
}

/** For every time the master failed: when each follower failed, in seconds after it. */
export function evidence(r: Result, rule: Rule): { t: number; end: number; after: (number | null)[] }[] {
  const list = (dev: number) => r.alarms.filter((a) => a.id === r.ping.get(dev)), own = rule.members!.map(list);
  return list(rule.master!).map((m) => ({ t: m.start, end: m.end, after: own.map((l) => { const x = l.filter((a) => Math.abs(a.start - m.start) <= TOGETHER).sort((a, b) => Math.abs(a.start - m.start) - Math.abs(b.start - m.start))[0]; return x ? x.start - m.start : null; }) }));
}

/* ---------- Words ---------- */
export const wait = (s: number) => (s === 0 ? 'no wait' : s < 60 ? `${s} seconds` : s < 3600 ? plural(s / 60, 'minute') : plural(s / 3600, 'hour'));
export const length = (s: number) => (s < 90 ? `${Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : s < 172800 ? `${Math.round(s / 360) / 10} h` : `${Math.round(s / 86400)} days`);
export const names = (l: string[], max = 4) => (l.length <= max ? l.slice(0, -1).join(', ') + (l.length > 1 ? ' and ' : '') + l.at(-1) : `${l.slice(0, max).join(', ')} and ${l.length - max} more`);
export function words(r: Result, x: Rule): { title: string; why: string; steps: string[]; note: string } {
  if (x.kind === 'dep') {
    const m = r.devices.get(x.master!)!, l = x.members!.map((d) => r.devices.get(d)!), one = l.length === 1, often = ` failed with it ${x.together! >= x.of! ? 'every time' : `at least ${plural(x.together!, 'time')}`}.`;
    return {
      title: `Let ${names(l)} depend on ${m}`, why: `${m} failed ${plural(x.of!, 'time')}. ${!x.together ? `You set on the map that ${one ? 'this device depends' : 'these devices depend'} on it.` : one ? 'This device' + often : 'Each of these devices' + often}`,
      steps: [`Open the settings of ${one ? l[0] : 'each device'} in PRTG.`, 'Go to Schedules, Dependencies, and Maintenance Window and turn off inheritance.', 'Choose Select a sensor.', `Pick the sensor ${r.sensors.get(r.ping.get(x.master!)!)!.name} on ${m}.`],
      note: x.unsure ? 'They always fail together, so the history cannot show which one is the cause.' : '',
    };
  }
  if (x.kind === 'own') return { title: 'Let Ping speak for the whole device', why: `${plural(x.parts.length, 'device')} went down completely, and every sensor sent its own email.`, steps: ['Open the settings of the Ping sensor on each device.', 'Go to Schedules, Dependencies, and Maintenance Window.', 'Choose Master sensor for parent.'], note: '' };
  return { title: `Wait ${FLAP.wait / 60} minutes on flapping sensors`, why: `${plural(x.parts.length, 'sensor')} kept failing for a short time and recovering.`, steps: ['Open each sensor and go to its notification triggers.', 'Turn off inheritance and add a state trigger.', `Set the waiting time to ${FLAP.wait} seconds.`, 'Then find out why the sensor flaps.'], note: `Failures shorter than ${FLAP.wait / 60} minutes on these sensors will no longer send anything, and longer ones arrive later.` };
}

/** The line for the to-do list on the first page. */
export function mailFinding(r: Result, off: string[]): Finding | null {
  const less = r.before - r.after, top = r.rules.find((x) => !off.includes(x.key));
  return r.before < 10 || less / r.before < 0.2 || !top ? null : { key: 'mail', tone: 'amber', title: `Estimated potential to reduce alarm emails by ${Math.round(less / r.before * 100)}\u00a0%`, text: `This is an estimate. The best first fix: ${words(r, top).title}.`, impact: less.toLocaleString('en'), unit: 'fewer, estimated', go: { view: 'emails' } };
}
