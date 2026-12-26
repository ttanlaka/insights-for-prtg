// Made-up measurements that fit the made-up failures of the sample. Never used with a real PRTG.
import { DAY, HOUR, type Iv, type Model } from './analysis.ts';
import type { Channel, Values } from './values.ts';

const chance = (n: number) => { const x = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x); };
const seedOf = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 99991, 7);

export function measure(m: Model, id: number, from: number, to: number, step: number): Values {
  const [name, device, , dev] = m.d.sensors[id], seed = seedOf(device + name), at = (iv: Iv) => iv[1] > from && iv[0] < to, mine = m.failures.filter((f) => f.id === id && f.t - f.warned < to && f.t + f.len > from), off = m.devices.get(dev)!.down.filter((x) => x[1] + 3 * HOUR > from && x[0] - 3 * HOUR < to);
  const silent: Iv[] = [...mine.filter((f) => f.why.id !== 'limit').map((f): Iv => [f.t, f.t + f.len]), ...off, ...m.blind.filter((b) => b.id === id).map((b): Iv => [b.t, b.end])].filter(at), limit = mine.filter((f) => f.why.id === 'limit');
  const part = (a: number, b: number, t: number) => Math.max(0, Math.min(b, t + step) - Math.max(a, t)) / step;
  const slow = (t: number, every: number, k: number) => { const i = Math.floor(t / every), p = t / every - i, e = p * p * (3 - 2 * p); return chance(i + seed + k) * (1 - e) + chance(i + 1 + seed + k) * e; };
  const t: number[] = [], rows: Record<string, (number | null)[]> = {}, put = (k: string, v: number | null) => { (rows[k] ??= []).push(v); }, own = m.d.trends?.find((x) => x.id === id)?.points, flat = 25 + chance(seed) * 45;
  for (let x = from; x < to; x += step) {
    const d = new Date(x + step / 2), h = d.getHours() + d.getMinutes() / 60, busy = Math.exp(-(((h - 13) / 4.2) ** 2)) * (d.getDay() % 6 ? 1 : 0.25), jitter = chance(x / step + seed * 3), drift = slow(x, 5 * HOUR, 0), gone = silent.reduce((s, [a, b]) => s + part(a, b, x), 0) > 0.5, over = Math.min(1, limit.reduce((s, f) => s + part(f.t, f.t + f.len, x), 0)), soon = Math.min(1, limit.reduce((s, f) => s + (f.warned ? part(f.t - f.warned, f.t, x) : 0), 0));
    // The line gets slower before and after a device drops off.
    const strain = Math.max(0, ...off.map(([a, b]) => (x < a ? 1 - (a - x) / (2.5 * HOUR) : x > b ? 1 - (x - b) / HOUR : 1)));
    t.push(x);
    if (name === 'Ping') { const base = 2 + chance(seed) * 22, v = base * (1 + 0.5 * busy + 0.35 * drift + 0.25 * jitter + 2.6 * strain); put('Ping Time', gone ? null : v); put('Minimum', gone ? null : v * (0.72 - 0.1 * jitter)); put('Maximum', gone ? null : v * (1.35 + 0.9 * chance(x / step + seed) ** 3)); put('Packet Loss', gone ? null : strain > 0.35 ? Math.round(strain * 22 * jitter) : 0); }
    else if (name === 'CPU Load') { const v = 9 + 38 * busy + 14 * drift + 9 * jitter; put('Total', gone ? null : Math.min(99.4, v + (88 + 3 * jitter - v) * soon + (97.6 + 1.6 * jitter - v) * over)); }
    else if (name === 'Memory') { const v = 78 - ((x / DAY + chance(seed) * 9) % 9) * 4.6 - 7 * busy - 2 * jitter; put('Percent Available Memory', gone ? null : v); }
    else if (name === 'Traffic') { const big = 2e5 + chance(seed) * 3e6, v = big * (0.12 + 0.9 * busy + 0.3 * drift * busy + 0.12 * jitter); put('Traffic In (speed)', gone ? null : v); put('Traffic Out (speed)', gone ? null : v * (0.28 + 0.16 * slow(x, 9 * HOUR, 5))); }
    else if (name === 'HTTP') { const v = 70 + chance(seed) * 130; put('Loading Time', gone ? null : v * (1 + 1.1 * busy + 0.5 * drift + 0.35 * jitter + 1.8 * strain)); }
    else if (name === 'Disk Free') {
      const ago = (m.d.now - x) / DAY, i = (own?.length ?? 0) - 1 - ago, p = Math.max(0, Math.min((own?.length ?? 1) - 2, Math.floor(i)));
      const v = own ? (i >= 0 ? own[p] + (own[p + 1] - own[p]) * Math.min(1, i - p) : own[0] + 12 * slow(x, 40 * DAY, 9) - 12 * slow(m.d.now - 60 * DAY, 40 * DAY, 9)) : flat + 9 * slow(x, 20 * DAY, 3) - 0.5 * jitter;
      put('Free Space C:', gone ? null : own && ago < 60 ? v : v + (6.5 + jitter - v) * over);
    }
    else put('Days to Expiration', gone ? null : Math.floor(90 - ((x / DAY + chance(seed) * 90) % 90)));
  }
  const unit = (k: string) => (/Time$|imum$/.test(k) ? 'ms' : /speed/.test(k) ? 'speed' : /Days/.test(k) ? 'days' : '%');
  return { t, channels: Object.entries(rows).map(([k, values]): Channel => ({ name: k, unit: unit(k), values })) };
}
