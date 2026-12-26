// How a period compares with the one before, and how numbers moved inside it. No drawing in here.
import { answer, cross, DAY, HOUR, MIN, total, type Answers, type Model, type Iv, type Settings } from './analysis.ts';

export const period = (ms: number) => { const d = Math.round(ms / DAY); return d >= 60 ? `${Math.round(d / 30.4)} months` : d === 1 ? 'day' : `${d} days`; };
/** half: the log does not reach back far enough, so the later half is compared with the earlier half. */
export type Versus = { now: Answers; before: Answers; half: boolean; length: string };
export function versus(m: Model, a: Answers, days: number, s: Settings): Versus | null {
  const len = a.to - a.from;
  if (a.from - len >= m.full) return { now: a, before: answer(m, days, s, [a.from - len, a.from - 1]), half: false, length: period(len) };
  const begin = Math.max(a.start, m.full), mid = (begin + a.to) / 2; if (a.to - mid < 3 * DAY) return null;
  return { now: answer(m, days, s, [mid, a.to]), before: answer(m, days, s, [begin, mid - 1]), half: true, length: period(a.to - mid) };
}
/** Small counts are shown as they are, because "50 % more" says nothing about 2 and 3. */
export type Change = { dir: -1 | 0 | 1; text: string };
export function change(now: number, before: number, counts = true): Change | null {
  if (!now && !before) return null;
  const dir = Math.sign(now - before) as Change['dir'];
  if (counts && now + before < 20) return { dir, text: `${before} before` };
  if (!before) return { dir, text: 'none before' };
  const p = Math.round((now - before) / before * 100);
  if (Math.abs(p) < 5) return { dir: 0, text: 'about the same' };
  return { dir, text: p > 200 ? `${(now / before).toFixed(1)} times as much` : `${Math.abs(p)}\u00a0% ${p < 0 ? 'less' : 'more'}` };
}

export type Bucket = { from: number; to: number };
export const buckets = (a: Answers, n = 24): Bucket[] => { const step = (a.to - a.start) / n; return Array.from({ length: n }, (_, i) => ({ from: a.start + i * step, to: a.start + (i + 1) * step })); };
/** How many of these moments fall into each part. */
export function tally(b: Bucket[], times: number[]): number[] {
  const out = new Array(b.length).fill(0) as number[], start = b[0].from, step = b[0].to - start;
  if (step > 0) for (const t of times) { const i = Math.floor((t - start) / step); if (i >= 0 && i <= b.length) out[Math.min(b.length - 1, i)]++; }
  return out;
}
export const devicesHit = (b: Bucket[], a: Answers) => b.map((x) => new Set(a.failures.filter((f) => f.t < x.to && f.t + f.len > x.from).map((f) => f.dev)).size);
export const lostTime = (b: Bucket[], a: Answers) => b.map((x) => a.services.reduce((n, s) => n + total(cross(s.down, [[x.from, x.to]])), 0));
export function unseen(b: Bucket[], m: Model): number[] {
  const n = Object.keys(m.d.sensors).length || 1;
  return b.map((x) => m.blind.reduce((s, y) => s + Math.max(0, Math.min(y.end, x.to) - Math.max(y.t, x.from)), 0) / n / Math.max(1, x.to - x.from));
}

/* ---------- Bars that begin at round times ---------- */
export type Slots = { at: number[]; step: number };
/** Bars of one hour, one day or one week, never of 7 hours and 13 minutes. */
export function slots(from: number, to: number, most: number): Slots {
  const step = [MIN, 5 * MIN, 15 * MIN, HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR, DAY].find((s) => (to - from) / s <= most) ?? 7 * DAY, d = new Date(from), at: number[] = []; d.setHours(0, 0, 0, 0);
  if (step < DAY) for (let t = +d; t < to; t += step) { if (t + step > from) at.push(t); }
  else { if (step > DAY) d.setDate(d.getDate() - (d.getDay() + 6) % 7); while (+d < to) { at.push(+d); d.setDate(d.getDate() + step / DAY); } }
  return { at, step };
}
const place = (at: number[], t: number) => { let lo = 0, hi = at.length; while (lo < hi) { const i = (lo + hi) >> 1; at[i] <= t ? (lo = i + 1) : (hi = i); } return lo - 1; };
export function count(s: Slots, times: number[]): number[] { const out = s.at.map(() => 0); for (const t of times) { const i = place(s.at, t); if (i >= 0) out[i]++; } return out; }
/** How much time of these ranges falls into each bar, in milliseconds. */
export function shares(s: Slots, list: Iv[]): number[] {
  const out = s.at.map(() => 0);
  for (const [a, b] of list) for (let i = Math.max(0, place(s.at, a)); i < out.length && s.at[i] < b; i++) out[i] += Math.max(0, Math.min(b, s.at[i + 1] ?? s.at[i] + s.step) - Math.max(a, s.at[i]));
  return out;
}

/* ---------- Widgets on the home page ---------- */
/** Fills every row of 12 columns, whatever the order is. size: the least columns a widget needs. */
export function pack(sizes: number[]): number[] {
  const out: number[] = []; let row: number[] = [], used = 0;
  const flush = () => { let left = 12 - used; for (let i = 0; left > 0 && row.length; i = (i + 1) % row.length) { row[i]++; left--; } out.push(...row); row = []; used = 0; };
  for (const s of sizes) { if (used + s > 12) flush(); row.push(s); used += s; }
  if (row.length) flush();
  return out;
}
