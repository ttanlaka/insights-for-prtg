// The record: one row per device, time from left to right, one mark per failure. Failures that belong together line up as a column.
import { useEffect, useRef } from 'react';
import { countBy, DAY, HOUR, MIN, plural, span, type Failure, type Iv, type Model } from './analysis.ts';
import { tip, when, type Theme } from './ui.tsx';

export type FieldHandle = { at: (t: number | null) => void };
type Row = { id: number; name: string; list: Failure[]; blind: Iv[]; y: number };
const MOST = 140;

/** Devices in a fixed order, so rows never jump when the period changes. */
function arrange(m: Model) {
  const by = new Map<number, Failure[]>(), blind = new Map<number, Iv[]>();
  for (const f of m.failures) by.get(f.dev)?.push(f) ?? by.set(f.dev, [f]);
  for (const b of m.blind) { const d = m.d.sensors[b.id]?.[3]; if (d !== undefined) blind.get(d)?.push([b.t, b.end]) ?? blind.set(d, [[b.t, b.end]]); }
  const n = (id: number) => by.get(id)?.length ?? 0, all = [...m.devices.values()].sort((a, b) => n(b.id) - n(a.id)), shown = all.slice(0, MOST);
  const groups = countBy(shown, (v) => v.group).map((g) => ({ name: g.key, rows: g.list.map((v) => ({ id: v.id, name: v.name, list: by.get(v.id) ?? [], blind: (blind.get(v.id) ?? []).filter((x, i, l) => !i || x[0] - l[i - 1][0] > MIN), y: 0 }) as Row), sum: g.list.reduce((s, v) => s + n(v.id), 0) })).sort((a, b) => b.sum - a.sum);
  return { groups, rows: groups.flatMap((g) => g.rows), hidden: all.length - shown.length };
}
export const fieldHeight = (m: Model) => { const n = Math.min(MOST, m.devices.size), g = new Set([...m.devices.values()].map((v) => v.group)).size; return Math.max(170, Math.min(470, n * 14 + g * 9 + 28)); };

const STEPS = [HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR, DAY, 2 * DAY, 7 * DAY, 14 * DAY];
export function timeTicks(a: number, b: number, most: number): { t: number; text: string }[] {
  const out: { t: number; text: string }[] = [], step = STEPS.find((s) => (b - a) / s <= most), d = new Date(a);
  if (!step) { const months = Math.max(1, Math.ceil((b - a) / (30 * DAY) / most)); d.setDate(1); d.setHours(0, 0, 0, 0); for (; +d < b; d.setMonth(d.getMonth() + months)) if (+d >= a) out.push({ t: +d, text: d.toLocaleString('en-GB', d.getMonth() ? { month: 'short' } : { month: 'short', year: 'numeric' }) }); return out; }
  d.setHours(0, 0, 0, 0);
  if (step >= DAY) for (; +d < b; d.setDate(d.getDate() + step / DAY)) { if (+d >= a) out.push({ t: +d, text: d.toLocaleString('en-GB', { day: 'numeric', month: 'short' }) }); }
  else for (let t = +d; t < b; t += step) if (t >= a) { const h = new Date(t); out.push({ t, text: h.toLocaleString('en-GB', h.getHours() ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short' }) }); }
  return out;
}

export function Field({ m, from, to, theme, onZoom, onPick, handle, className, style }: { m: Model; from: number; to: number; theme: Theme; onZoom?: (r: Iv) => void; onPick?: (f: Failure) => void; handle?: (h: FieldHandle | null) => void; className?: string; style?: React.CSSProperties }) {
  const box = useRef<HTMLDivElement>(null), go = useRef<(a: number, b: number) => void>(undefined), cb = useRef({ onZoom, onPick }); cb.current = { onZoom, onPick };
  useEffect(() => {
    const host = box.current!, canvas = host.querySelector('canvas')!, c = canvas.getContext('2d')!, { groups, rows, hidden } = arrange(m), css = getComputedStyle(document.documentElement), col = (n: string) => css.getPropertyValue('--color-' + n).trim();
    const C = { ink: col('ink'), soft: col('soft'), line: col('line'), raised: col('raised'), down: col('down'), warn: col('warn'), dark: col('dark'), bg: col('bg') };
    let W = 0, H = 0, L = 0, rh = 10, d0 = from, d1 = to, head: number | null = null, hot: Failure | null = null, drag: [number, number] | null = null, raf = 0;
    const X = (t: number) => L + (t - d0) / (d1 - d0) * (W - L), T = (x: number) => d0 + (Math.max(L, Math.min(W, x)) - L) / (W - L) * (d1 - d0);
    const cut = (s: string, w: number) => { if (c.measureText(s).width <= w) return s; while (s && c.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; };
    function draw() {
      raf = 0; c.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0); c.clearRect(0, 0, W, H);
      const bottom = H - 24, names = rh >= 11 && L > 150, h = Math.max(1, rh - (rh > 4 ? 1.5 : 0.5));
      c.textBaseline = 'middle';
      for (const t of timeTicks(d0, d1, Math.max(3, (W - L) / 95))) { const x = Math.round(X(t.t)) + 0.5; c.strokeStyle = C.line; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, bottom + 4); c.stroke(); c.fillStyle = C.soft; c.font = '12px Archivo'; if (x < W - 34) c.fillText(t.text, x + 4, H - 9); }
      for (const g of groups) {
        const y = g.rows[0].y, gh = g.rows.length * rh;
        c.fillStyle = C.ink; c.font = '600 13px Archivo'; if (gh > 9) c.fillText(cut(g.name, names ? 108 : L - 12), 0, y + Math.min(gh / 2, 7.5));
        for (const r of g.rows) {
          c.globalAlpha = 0.55; c.fillStyle = C.raised; c.fillRect(L, r.y, W - L, h); c.globalAlpha = 1;
          if (names) { c.fillStyle = hot?.dev === r.id ? C.ink : C.soft; c.font = '12px Archivo'; c.fillText(cut(r.name, L - 128), 118, r.y + h / 2 + 0.5); }
          c.fillStyle = C.dark; c.globalAlpha = 0.4; for (const [a, b] of r.blind) if (b > d0 && a < d1) { const x = Math.max(L, X(a)); c.fillRect(x, r.y, Math.max(1.5, Math.min(W, X(b)) - x), h); }
          c.globalAlpha = 1;
        }
      }
      for (const r of rows) for (const f of r.list) {
        if (f.t > d1 || f.t + f.len < d0) continue;
        const mine = hot && f.inc === hot.inc, x = Math.max(L, X(f.t)), w = Math.max(mine ? 2.5 : 1.8, Math.min(W, X(f.t + f.len)) - x);
        c.globalAlpha = head !== null && f.t > head ? 0.13 : hot ? (mine ? 1 : 0.22) : 0.86; c.fillStyle = mine ? C.ink : f.why.id === 'limit' ? C.warn : C.down; c.fillRect(Math.min(x, W - 1.8), r.y, w, h);
      }
      c.globalAlpha = 1;
      if (hot && hot.inc.devs.size > 1) { const x = X(hot.inc.t) - 1.5; c.strokeStyle = C.ink; c.globalAlpha = 0.5; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, bottom); c.stroke(); c.globalAlpha = 1; }
      if (head !== null) { const x = X(head); c.fillStyle = C.ink; c.fillRect(x - 1, 0, 2, bottom); }
      if (drag) { const [a, b] = [Math.min(...drag), Math.max(...drag)]; c.fillStyle = C.ink; c.globalAlpha = 0.14; c.fillRect(a, 0, b - a, bottom); c.globalAlpha = 1; c.fillRect(a, 0, 1.5, bottom); c.fillRect(b - 1.5, 0, 1.5, bottom); }
      if (hidden) { c.fillStyle = C.soft; c.font = '12px Archivo'; c.fillText(`${hidden} quieter devices not drawn`, 0, H - 9); }
    }
    const again = () => { raf ||= requestAnimationFrame(draw); };
    function size() { const w = host.clientWidth, h = host.clientHeight; if (!w || (w === W && h === H)) return; W = w; H = h; L = w < 720 ? 92 : 248; canvas.width = w * devicePixelRatio; canvas.height = h * devicePixelRatio; rh = (H - 24 - 7 * (groups.length - 1)) / Math.max(1, rows.length); rh = Math.min(rh, 26); let y = 0; for (const g of groups) { for (const r of g.rows) { r.y = y; y += rh; } y += 7; } draw(); }
    const o = new ResizeObserver(size); o.observe(host); size(); document.fonts.ready.then(again);

    // The time axis glides to a new period, so people keep their place.
    let zoom = 0; go.current = (a, b) => {
      cancelAnimationFrame(zoom); if (a === d0 && b === d1) return;
      if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) { d0 = a; d1 = b; again(); return; }
      const p = d0, q = d1, s = performance.now(); const f = (n: number) => { const k = Math.min(1, Math.max(0, (n - s) / 420)), e = 1 - (1 - k) ** 3; d0 = p + (a - p) * e; d1 = q + (b - q) * e; draw(); if (k < 1) zoom = requestAnimationFrame(f); }; zoom = requestAnimationFrame(f);
    };
    const near = (e: PointerEvent | MouseEvent): Failure | null => {
      const b = canvas.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, r = rows.find((r) => y >= r.y && y < r.y + rh); if (!r || x < L - 4) return null;
      let best: Failure | null = null, dist = 7; for (const f of r.list) { const a = X(f.t), z = Math.max(a + 2, X(f.t + f.len)), d = x < a ? a - x : x > z ? x - z : 0; if (d < dist || (d === dist && best)) { best = f; dist = d; } } return best;
    };
    canvas.onpointerdown = (e) => { if (e.button || !cb.current.onZoom) return; const x = e.clientX - canvas.getBoundingClientRect().left; if (x < L) return; canvas.setPointerCapture(e.pointerId); drag = [x, x]; tip(); };
    canvas.onpointermove = (e) => {
      if (drag) { drag[1] = Math.max(L, Math.min(W, e.clientX - canvas.getBoundingClientRect().left)); again(); if (Math.abs(drag[1] - drag[0]) > 5) tip(e, `${when(T(Math.min(...drag)))}\nto ${when(T(Math.max(...drag)))}`); return; }
      const f = near(e); if (f !== hot) { hot = f; canvas.style.cursor = f ? 'pointer' : 'crosshair'; again(); }
      if (f) { const n = f.inc.devs.size; tip(e, `${f.sensor} on ${f.device}\n${when(f.t)}, ${f.end === null ? 'still down' : span(f.len)}\n${f.why.label}${n > 1 ? `\nTogether with ${plural(n - 1, 'other device')}` : ''}`); } else tip();
    };
    canvas.onpointerup = (e) => { const d = drag; drag = null; tip(); again(); if (d && Math.abs(d[1] - d[0]) > 5) { const a = T(Math.min(...d)), b = T(Math.max(...d)); cb.current.onZoom?.(b - a < 30 * MIN ? [(a + b) / 2 - 15 * MIN, (a + b) / 2 + 15 * MIN] : [a, b]); } else { const f = near(e); if (f) cb.current.onPick?.(f); } };
    canvas.onpointercancel = () => { drag = null; again(); };
    canvas.onpointerleave = () => { if (hot) { hot = null; again(); } tip(); };
    handle?.({ at: (t) => { head = t; again(); } });
    return () => { o.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(zoom); handle?.(null); };
  }, [m, theme]);   // eslint-disable-line
  useEffect(() => go.current?.(from, to), [from, to]);
  return <div ref={box} className={className} style={style}><canvas className="block size-full touch-pan-y" role="img" aria-label="Every failure over time, one row per device. The error log shows the same failures as a list." /></div>;
}
