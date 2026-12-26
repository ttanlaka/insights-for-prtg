// Measurements such as ping times or CPU load: reading them from a PRTG answer, and putting them in order. No drawing in here.
import { DAY, HOUR, MIN } from './analysis.ts';

export type Channel = { name: string; unit: string; values: (number | null)[] };
export type Values = { t: number[]; channels: Channel[] };

/** The length of one average. Short periods show more detail. The helper only allows these four. */
export const stepFor = (length: number) => (length <= 2 * DAY ? 5 * MIN : length <= 9 * DAY ? 15 * MIN : length <= 45 * DAY ? HOUR : 6 * HOUR);
/** Rounded to whole steps, so the same question is not asked again every minute. */
export function frame(from: number, to: number) { const step = stepFor(to - from), a = Math.floor(from / step) * step; return { from: a, to: Math.max(a + step, Math.floor(to / step) * step), step }; }

/** "1,234.5 kbit" and "1.234,5 kbit" both become 1234.5. */
export function number(s: string): number {
  let x = (/-?\d[\d.,\u00a0\u202f']*/.exec(s)?.[0] ?? '').replace(/[\u00a0\u202f']/g, '');
  const c = x.lastIndexOf(','), p = x.lastIndexOf('.');
  if (c >= 0 && p >= 0) x = c > p ? x.replace(/\./g, '').replace(',', '.') : x.replace(/,/g, '');
  else if (c >= 0) x = /^-?[1-9]\d{0,2}(,\d{3})+$/.test(x) ? x.replace(/,/g, '') : x.replace(',', '.');
  return x ? parseFloat(x) : NaN;
}
const unitIn = (s: string) => /[\d.,]\s*([^\d\s.,<>#]\S*)/.exec(s)?.[1] ?? '';
const SKIP = /^(datetime|coverage|abdeckung)|_raw$|\((raw|volume|volumen)\)|^(downtime|ausfallzeit)$/i;

/** last: the latest value as PRTG shows it, such as "24 %". The numbers themselves come without a unit. */
export function readValues(answer: any, from: number, step: number, last = ''): Values {
  const rows: any[] = Array.isArray(answer?.histdata) ? answer.histdata : [], names = new Set<string>();
  for (const r of rows) for (const k in r) if (!SKIP.test(k)) names.add(k);
  const t = rows.map((r, i) => (typeof r.datetime_raw === 'number' && r.datetime_raw > 40000 ? Math.round((r.datetime_raw - 25569) * 86400) * 1000 : from + i * step)), shown = unitIn(last);
  const channels = [...names].map((name): Channel => {
    let own = ''; const values = rows.map((r) => { const v = r[name]; if (typeof v === 'number') return Number.isFinite(v) ? v : null; if (typeof v !== 'string' || !v.trim()) return null; own ||= unitIn(v); const n = number(v); return Number.isFinite(n) ? n : null; });
    const seen = values.filter((v) => v !== null) as number[], share = seen.every((v) => v >= 0 && v <= 100), guess = own || shown;
    const unit = own ? tidy(own) : /speed|geschwindigkeit/i.test(name) ? 'speed' : share && /%|percent|prozent|free space|freier (speicher|platz)|loss|verlust/i.test(name) ? '%' : /byte/i.test(name) || /^[kmgt]?byte/i.test(guess) ? 'bytes' : /bit\/s/i.test(guess) ? 'speed' : guess === '%' && !share ? '' : tidy(guess);
    return { name, unit, values };
  });
  return { t, channels: channels.filter((c) => c.values.some((v) => v !== null)) };
}
const tidy = (u: string) => (/^m(illi)?sec|^ms$/i.test(u) ? 'ms' : u);

const scaled = (v: number, base: number, names: string[]) => { let i = 0, x = Math.abs(v); while (x >= base && i < names.length - 1) { x /= base; i++; } return `${+(v < 0 ? -x : x).toFixed(x < 10 && i ? 1 : 0)} ${names[i]}`; };
/** Turns a number into text people read. PRTG counts speed in bytes a second and shows it in bits. */
export function shower(unit: string): (v: number) => string {
  if (unit === 'speed') return (v) => (v ? scaled(v * 8, 1000, ['bit/s', 'kbit/s', 'Mbit/s', 'Gbit/s']) : '0');
  if (unit === 'bytes') return (v) => (v ? scaled(v, 1024, ['B', 'KB', 'MB', 'GB', 'TB']) : '0');
  if (unit === 'ms') return (v) => (v >= 10000 ? `${+(v / 1000).toFixed(1)} s` : `${+v.toFixed(v < 10 ? 1 : 0)} ms`);
  return (v) => `${Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('en') : +v.toFixed(Math.abs(v) < 10 ? 2 : 1)}${unit ? (unit.length > 9 ? '' : '\u00a0' + unit) : ''}`;
}

export type Panel = { unit: string; lines: Channel[]; low?: Channel; high?: Channel };
/** Channels with the same unit share a graph. Two units never share one, because that misleads. */
export function panels(v: Values): Panel[] {
  const by = new Map<string, Channel[]>(); for (const c of v.channels) by.get(c.unit)?.push(c) ?? by.set(c.unit, [c]);
  if (by.has('%') && by.has('bytes')) by.delete('bytes');
  return [...by].flatMap(([unit, all]): Panel[] => {
    // Ping: the smallest and the largest answer time belong around the average.
    const low = all.find((c) => /^min(imum)?$/i.test(c.name)), high = all.find((c) => /^max(imum)?$/i.test(c.name)), both = !!low && !!high, lines = both ? all.filter((c) => c !== low && c !== high) : all;
    // Packet loss that never happened is not worth a graph.
    if (!lines.length || (lines.every((c) => /loss|verlust/i.test(c.name)) && lines.every((c) => c.values.every((x) => !x)))) return [];
    return [{ unit, lines: lines.slice(0, 4), ...(both && { low, high }) }];
  }).slice(0, 2);
}

/** What is usual for this hour, on working days and on weekends apart: the middle 80 %, a little wider. Needs a week. */
export function usual(t: number[], values: (number | null)[]): { low: (number | null)[]; high: (number | null)[] } | null {
  if (t.length < 24 || t[t.length - 1] - t[0] < 6 * DAY) return null;
  // Packet loss is nearly always zero. A band around that says nothing.
  const seen = values.filter((v) => v !== null).sort((a, b) => a! - b!) as number[]; if (seen[Math.floor(seen.length * 0.1)] === seen[Math.floor(seen.length * 0.8)]) return null;
  const key = (x: number) => { const d = new Date(x); return (d.getDay() % 6 === 0 ? 24 : 0) + d.getHours(); }, by = new Map<number, number[]>();
  t.forEach((x, i) => { const v = values[i]; if (v !== null && v !== undefined) by.get(key(x))?.push(v) ?? by.set(key(x), [v]); });
  const range = new Map([...by].filter(([, l]) => l.length >= 4).map(([k, l]) => { l.sort((a, b) => a - b); const a = l[Math.floor((l.length - 1) * 0.1)], b = l[Math.ceil((l.length - 1) * 0.9)], room = (b - a) * 0.2; return [k, [Math.max(Math.min(0, l[0]), a - room), b + room]] as const; }));
  return range.size ? { low: t.map((x) => range.get(key(x))?.[0] ?? null), high: t.map((x) => range.get(key(x))?.[1] ?? null) } : null;
}
