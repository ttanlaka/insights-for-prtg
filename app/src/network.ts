// What depends on what, how a failure spread, and why a device is the probable root. No drawing in here.
import { median, plural, siteOf, type Cause, type Device, type Incident, type Model, type Settings } from './analysis.ts';
import { analyse, evidence, NETWORK } from './noise.ts';

/** set: chosen by the user. seen: they kept failing together. PRTG does not tell this app about real cables. */
export type Link = { parent: number; kind: 'set' | 'seen'; hits: number; of: number };
export function dependencies(m: Model, s: Settings): Map<number, Link> {
  const out = new Map<number, Link>(), parents = s.parents ?? {}, r = analyse(m, m.oldest, m.d.now, { first: s.mail?.first, parents });
  const loops = (dev: number, to: number) => { for (let p: number | undefined = to; p !== undefined; p = out.get(p)?.parent) if (p === dev) return true; return false; };
  const proof = new Map<number, [number, number]>();
  for (const x of r.rules) if (x.kind === 'dep') { const e = evidence(r, x); x.members!.forEach((d, i) => proof.set(d, [e.filter((y) => y.after[i] !== null).length, e.length])); }
  for (const d in parents) { const p = parents[d]; if (p && m.devices.has(+d) && m.devices.has(p) && siteOf(+d) === siteOf(p) && !loops(+d, p)) { const [hits, of] = proof.get(+d) ?? [0, 0]; out.set(+d, { parent: p, kind: 'set', hits, of }); } }
  for (const x of r.rules) if (x.kind === 'dep') for (const d of x.members!) if (parents[d] === undefined && !loops(d, x.master!)) { const [hits, of] = proof.get(d)!; out.set(d, { parent: x.master!, kind: 'seen', hits, of }); }
  return out;
}

/** Would this choice make a circle with what the user already chose? */
export function circular(links: Map<number, Link>, dev: number, parent: number): boolean {
  for (let p: number | undefined = parent; p !== undefined;) { if (p === dev) return true; const l = links.get(p); p = l?.kind === 'set' ? l.parent : undefined; }
  return false;
}

export type Node = { key: string; kind: 'root' | 'group' | 'dev'; id: number; name: string; depth: number; y: number; up: string | null; hidden: number };
/** The tree from left to right. y counts rows. */
export function layout(m: Model, links: Map<number, Link>, folded: Set<string>): { nodes: Node[]; rows: number } {
  const nodes: Node[] = [], kids = new Map<number, Device[]>(), groups = new Map<string, Device[]>(); let row = 0;
  for (const v of m.devices.values()) { const p = links.get(v.id)?.parent; if (p !== undefined) kids.get(p)?.push(v) ?? kids.set(p, [v]); else groups.get(v.group)?.push(v) ?? groups.set(v.group, [v]); }
  const size = (v: Device): number => 1 + (kids.get(v.id) ?? []).reduce((n, k) => n + size(k), 0);
  const place = (n: Node, below: (() => Node)[]) => { nodes.push(n); const ys = below.map((f) => f().y); n.y = ys.length ? (ys[0] + ys[ys.length - 1]) / 2 : row++; return n; };
  const dev = (v: Device, up: string, depth: number): Node => place({ key: 'd' + v.id, kind: 'dev', id: v.id, name: v.name, depth, y: 0, up, hidden: 0 }, (kids.get(v.id) ?? []).map((k) => () => dev(k, 'd' + v.id, depth + 1)));
  const tops = new Map<number, [string, Device[]][]>(); for (const g of groups) { const s = siteOf(g[1][0].id); tops.get(s)?.push(g) ?? tops.set(s, [g]); }
  for (const [site, own] of tops) place({ key: 'root' + site, kind: 'root', id: 0, name: m.d.sites?.[site].name ?? 'PRTG', depth: 0, y: 0, up: null, hidden: 0 }, own.map(([g, list]) => () => {
    const shut = folded.has(g), n = place({ key: 'g' + g, kind: 'group', id: 0, name: g, depth: 1, y: 0, up: 'root' + site, hidden: shut ? list.reduce((a, v) => a + size(v), 0) : 0 }, shut ? [] : list.sort((a, b) => size(b) - size(a)).map((v) => () => dev(v, 'g' + g, 2)));
    row += 0.5; return n;
  }));
  return { nodes, rows: row };
}

export const incidentKey = (x: Incident) => `${x.t}|${x.list[0].id}`;
/** One incident as a list of moments: a device gets its first alarm, or its last one ends. */
export type Moment = { t: number; dev: number; down: boolean; sensors: number };
export function moments(x: Incident): Moment[] {
  const out: Moment[] = [];
  for (const dev of x.devs) { const l = x.list.filter((f) => f.dev === dev); out.push({ t: Math.min(...l.map((f) => f.t)), dev, down: true, sensors: l.length }); if (l.every((f) => f.end !== null)) out.push({ t: Math.max(...l.map((f) => f.end!)), dev, down: false, sensors: l.length }); }
  return out.sort((a, b) => a.t - b.t || +b.down - +a.down);
}

export type Why = { root: Device | null; level: 'strong' | 'likely' | 'unclear'; reasons: { ok: boolean; text: string }[]; other: { name: string; met: number } | null };
const times = (k: number, n: number) => (n === 1 ? (k ? 'the one time' : '0 of 1 times') : k === n ? `all ${n} times` : `${k} of ${n} times`);
/** Simple checks that a person can repeat in the log. The level is only how many of them are met. */
export function explain(m: Model, c: Cause, links: Map<number, Link>): Why {
  const n = c.incidents.length, level = (met: number, of: number): Why['level'] => (met >= of - 1 ? 'strong' : met >= of - 2 ? 'likely' : 'unclear');
  if (c.key.startsWith('probe|')) return { root: null, level: 'strong', reasons: [{ ok: true, text: 'PRTG itself reported that the probe was disconnected.' }, { ok: true, text: 'Everything behind a probe goes dark with it, so the devices are probably fine.' }], other: null };
  if (c.devs.size === 1) {
    const root = m.devices.get([...c.devs][0])!, alone = c.incidents.filter((x) => x.devs.size === 1).length, isPing = (id: number) => /^ping\b/i.test(m.d.sensors[id][0]), ping = c.incidents.filter((x) => x.list.some((f) => isPing(f.id) && f.why.id !== 'limit')).length, one = new Set(c.list.map((f) => f.id)).size === 1;
    const said = c.list.filter((f) => f.why.id === c.list[0].why.id).length;
    const reasons = [
      { ok: alone === n, text: `Nothing else failed within two minutes, ${times(alone, n)}.` },
      ping ? { ok: ping / n >= 0.6, text: `Ping failed too, ${times(ping, n)}. So the device or its connection was gone, not only one service.` } : { ok: one, text: one ? `Only the sensor ${c.list[0].sensor} failed. ${root.ping ? 'Ping stayed up, so the device was reachable.' : 'The device has no Ping sensor, so nobody knows if it was reachable.'}` : 'Several sensors failed, but Ping did not.' },
      { ok: said / c.list.length >= 0.8, text: `${said} of ${plural(c.list.length, 'message')} point to the same kind of problem: ${c.list[0].why.label.toLowerCase()}.` },
      { ok: n >= 3, text: n >= 3 ? `It happened ${plural(n, 'time')}, so it is a pattern.` : 'It happened fewer than 3 times. That can be chance.' },
    ];
    return { root, level: level(reasons.filter((r) => r.ok).length, 4), reasons, other: null };
  }
  // The regulars: devices that take part most of the time. One rare guest must not hide the root.
  const regular = [...c.devs].filter((d) => c.incidents.filter((x) => x.devs.has(d)).length >= n / 2);
  const check = (d: number) => {
    const v = m.devices.get(d)!, ping = (x: Incident) => x.list.some((f) => f.dev === d && (!v.ping || /^ping\b/i.test(f.sensor)) && f.why.id !== 'limit'), inIt = c.incidents.filter((x) => x.devs.has(d)).length, first = c.incidents.filter((x) => x.list.some((f) => f.dev === d && f.t - x.t < 1000)).length;
    const own = m.incidents.filter(ping), rest = regular.filter((y) => y !== d), drag = own.filter((x) => rest.filter((y) => x.devs.has(y)).length >= Math.max(1, rest.length / 2)).length, set = [...links].filter(([k, l]) => l.kind === 'set' && l.parent === d && c.devs.has(k)).length, net = NETWORK.test(v.name);
    const reasons = [
      { ok: inIt / n >= 0.9, text: `${v.name} was part of it ${times(inIt, n)}.` },
      { ok: first / n >= 0.6, text: `It was the first to fail, ${times(first, n)}.` },
      { ok: rest.length > 0 && own.length > 0 && drag / own.length >= 0.8, text: own.length ? `When ${v.name} went down, at least half of the usual others failed with it: ${times(drag, own.length)}.` : `${v.name} never went down completely.` },
      { ok: set > 0 || net, text: set ? `You set ${plural(set, 'device')} as depending on it.` : net ? 'Its name says it is network equipment, which other devices need.' : 'Its name does not say that others need it.' },
      { ok: n >= 3, text: n >= 3 ? `It happened ${plural(n, 'time')}, so it is a pattern.` : 'It happened fewer than 3 times. That can be chance.' },
    ];
    return { v, reasons, met: reasons.filter((r) => r.ok).length, sure: inIt / n + first / n + (own.length ? drag / own.length : 0) + (set ? 2 : net ? 0.5 : 0) };
  };
  const all = [...c.devs].map(check).sort((a, b) => b.met - a.met || b.sure - a.sure), [best, next] = all;
  return { root: best.v, level: next && next.met === best.met && next.sure > best.sure - 0.25 ? 'unclear' : level(best.met, 5), reasons: best.reasons, other: next ? { name: next.v.name, met: next.met } : null };
}
/** How long it took until the last device had failed. */
export const spread = (c: Cause) => median(c.incidents.map((x) => x.list[x.list.length - 1].t - x.t));
