// Puts several PRTG servers on one screen. Every server keeps its own files; they only meet in here.
import { DAY, MIN, siteOf, SLOT, type Data, type Settings } from './analysis.ts';

/** One server. error: it could not be read, so its data ends at data.now. */
export type Part = { id: string; name: string; url: string; data: Data; error?: string; saved?: boolean };
export type Sets = Record<string, Settings>;
export const NO_SETTINGS: Settings = { currency: 'EUR', services: {} };

const groupsOf = (d: Data) => new Set(Object.values(d.sensors).map((s) => s[2]));
/** Two servers with the same name get a number, so people can tell them apart. */
const labels = (parts: Part[]) => parts.map((p, i) => { const n = parts.slice(0, i).filter((x) => x.name === p.name).length; return n ? `${p.name} ${n + 1}` : p.name; });
/** A group that exists on two servers is two groups, so it gets the name of its server. */
function groupNames(parts: Part[]) {
  const label = labels(parts), count = new Map<string, number>(); for (const p of parts) for (const g of groupsOf(p.data)) count.set(g, (count.get(g) ?? 0) + 1);
  return (i: number, g: string) => ((count.get(g) ?? 0) > 1 ? `${g} (${label[i]})` : g);
}

/** only: the id of one server, or null for all. The ids of server i start at i * SLOT, so they never mix. */
export function merge(parts: Part[], only: string | null = null): Data {
  if (parts.length === 1) return parts[0].data;
  const name = groupNames(parts), label = labels(parts), one = parts.some((p) => p.id === only), on = parts.map((p) => !one || p.id === only), now = Math.max(...parts.filter((_, i) => on[i]).map((p) => p.data.now)), sample = parts.every((p) => p.data.sample);
  const out: Data = { v: 1, server: sample ? parts[0].data.server : one ? label[on.indexOf(true)] : `All ${parts.length} servers`, now, sensors: {}, rows: [], live: {}, trends: [], sample, sites: parts.map((p, i) => ({ id: p.id, name: label[i], url: p.url, now: p.data.now, error: p.error, on: on[i] })) };
  parts.forEach(({ data: d }, i) => {
    if (!on[i]) return; const up = i * SLOT, late = now - d.now > 10 * MIN;
    for (const id in d.sensors) { const s = d.sensors[id]; out.sensors[+id + up] = [s[0], s[1], name(i, s[2]), s[3] + up]; }
    for (const id in d.live) out.live![+id + up] = late ? { ...d.live[id], status: 1 } : d.live[id];
    for (const r of d.rows) out.rows.push(r.length > 3 ? [r[0] + up, r[1], r[2], r[3]] : [r[0] + up, r[1], r[2]]);
    // Nobody knows what happened on this server since it was last read. That must not look like uptime.
    if (late) for (const id in d.sensors) out.rows.push([+id + up, d.now, 601]);
    for (const t of d.trends ?? []) out.trends!.push({ ...t, id: t.id + up });
  });
  out.rows.sort((a, b) => a[1] - b[1]);
  return out;
}

const DEP = /^dep\d+$/;
/** The settings of all servers as one. Currency and waiting time come from the first server. */
export function joinSettings(parts: Part[], sets: Sets): Settings {
  if (parts.length < 2) return sets[parts[0]?.id] ?? NO_SETTINGS;
  const name = groupNames(parts), first = sets[parts[0].id], off = (first?.mail?.off ?? []).filter((k) => !DEP.test(k)), lead: number[] = [], out: Settings = { currency: first?.currency ?? 'EUR', services: {}, parents: {} };
  parts.forEach((p, i) => {
    const s = sets[p.id], up = (d: number) => d + i * SLOT; if (!s) return;
    for (const g of groupsOf(p.data)) { const x = s.services[g]; if (x) out.services[name(i, g)] = x.skip ? { ...x, skip: x.skip.map(up) } : x; }
    for (const d in s.parents) out.parents![up(+d)] = s.parents[+d] ? up(s.parents[+d]) : 0;
    off.push(...(s.mail?.off ?? []).filter((k) => DEP.test(k)).map((k) => 'dep' + up(+k.slice(3)))); lead.push(...(s.mail?.first ?? []).map(up));
  });
  out.mail = { ...(first?.mail?.delay !== undefined && { delay: first.mail.delay }), off, first: lead };
  return out;
}
/** Back to one set for each server, with the ids and names that server uses itself. */
export function splitSettings(parts: Part[], sets: Sets, all: Settings): Sets {
  if (parts.length === 1) return { [parts[0].id]: all };
  const name = groupNames(parts);
  return Object.fromEntries(parts.map((p, i): [string, Settings] => {
    const mine = (d: number) => siteOf(d) === i, low = (d: number) => d - i * SLOT, services = { ...sets[p.id]?.services }, parents: Record<number, number> = {};
    for (const g of groupsOf(p.data)) { const x = all.services[name(i, g)]; if (x) services[g] = x.skip ? { ...x, skip: x.skip.filter(mine).map(low) } : x; }
    for (const d in all.parents) if (mine(+d)) parents[low(+d)] = all.parents[+d] ? low(all.parents[+d]) : 0;
    const off = (all.mail?.off ?? []).filter((k) => !DEP.test(k) || mine(+k.slice(3))).map((k) => (DEP.test(k) ? 'dep' + low(+k.slice(3)) : k));
    return [p.id, { currency: all.currency, services, parents, mail: { ...(all.mail?.delay !== undefined && { delay: all.mail.delay }), off, first: (all.mail?.first ?? []).filter(mine).map(low) } }];
  }));
}

/** The sample as two servers, so people can try the view with several. */
export function sampleParts(d: Data): Part[] {
  const cut = (id: string, name: string, mine: (group: string) => boolean): Part => {
    const own = new Set(Object.keys(d.sensors).filter((x) => mine(d.sensors[x][2])).map(Number)), pick = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).filter(([k]) => own.has(+k)));
    return { id, name, url: '', data: { ...d, sensors: pick(d.sensors), live: pick(d.live ?? {}), rows: d.rows.filter((r) => own.has(r[0])), trends: d.trends?.filter((t) => own.has(t.id)) } };
  }, branch = (g: string) => g.startsWith('Branch');
  return [cut('main', 'Headquarters', (g) => !branch(g)), cut('branches', 'Branch offices', branch)];
}
/** Servers whose log starts later than the chosen period. */
export const shortLogs = (since: Map<number, number>, from: number) => [...since].filter(([, t]) => t > from + 3 * DAY).map(([i, t]) => ({ i, t }));
