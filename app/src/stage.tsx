// Every email is one envelope. It lies in the inbox, or on the pile of the fix that would have stopped it.
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { length, type Alarm, type Result } from './noise.ts';
import { tip, when, type Theme } from './ui.tsx';

type Dot = { a: Alarm; x: number; y: number; fx: number; fy: number; tx: number; ty: number; t0: number; ms: number; quiet: boolean; was: boolean; show: number; gone: boolean };
/** Space between envelopes, so that all of them fit into the inbox. */
export const pitchFor = (total: number, width: number) => Math.max(4, Math.min(21, Math.sqrt(width * 330 / Math.max(1, total))));
export const pileHeight = (n: number, width: number, pitch: number) => Math.max(1, Math.ceil(n / Math.max(1, Math.floor(width / pitch)))) * pitch * 0.82;

export function Stage({ r, pitch, clock, hot, theme, why, children, className }: { r: Result; pitch: number; clock: number | null; hot: string | null; theme: Theme; why: (a: Alarm) => string; children: ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), dots = useRef(new Map<string, Dot>()), live = useRef({ raf: 0, W: 0, H: 0 }), now = useRef({ r, pitch, clock, hot, theme, why }); now.current = { r, pitch, clock, hot, theme, why };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const paint = () => {
    const c = canvas.current!.getContext('2d')!, l = live.current, css = getComputedStyle(document.documentElement), col = (n: string) => css.getPropertyValue('--color-' + n).trim(), red = col('down'), grey = col('mute'), ink = col('ink'), bg = col('bg'), { pitch, hot } = now.current, t = performance.now(), w = Math.max(2, pitch * 0.76), h = w * 0.7;
    l.raf = 0; c.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0); c.clearRect(0, 0, l.W, l.H); let more = false; c.lineWidth = Math.max(1, w / 13);
    const draw = (d: Dot, fill: string) => {
      c.fillStyle = fill; c.beginPath(); if (w > 6) c.roundRect(d.x, d.y, w, h, w * 0.11); else c.rect(d.x, d.y, w, h); c.fill();
      if (w > 8) { c.strokeStyle = bg; c.beginPath(); c.moveTo(d.x + w * 0.1, d.y + h * 0.16); c.lineTo(d.x + w / 2, d.y + h * 0.6); c.lineTo(d.x + w * 0.9, d.y + h * 0.16); c.stroke(); }
    };
    const flying: Dot[] = [];
    for (const [k, d] of dots.current) {
      const p = d.ms ? Math.max(0, Math.min(1, (t - d.t0) / d.ms)) : 1, e = 1 - (1 - p) ** 3;
      d.x = d.fx + (d.tx - d.fx) * e; d.y = d.fy + (d.ty - d.fy) * e - Math.sin(Math.PI * e) * Math.min(46, Math.abs(d.tx - d.fx) * 0.1);
      const s = d.gone ? 0 : 1; if (d.show !== s) { d.show += Math.sign(s - d.show) * 0.12; if (Math.abs(s - d.show) < 0.12) d.show = s; more = true; }
      if (d.gone && d.show === 0) { dots.current.delete(k); continue; } if (p < 1) { more = true; flying.push(d); continue; }
      c.globalAlpha = d.show * (hot && d.a.by !== hot ? 0.3 : 1); draw(d, d.quiet ? (hot === d.a.by ? ink : grey) : red);
    }
    for (const d of flying) { const p = (t - d.t0) / d.ms; c.globalAlpha = d.show; draw(d, (p > 0.45 ? d.quiet : d.was) ? grey : red); }
    c.globalAlpha = 1; if (more) l.raf = requestAnimationFrame(paint);
  };
  const again = () => { live.current.raf ||= requestAnimationFrame(paint); };
  const place = (jump = false) => {
    const b = box.current!.getBoundingClientRect(), l = live.current, { r, pitch, clock } = now.current, cv = canvas.current!; if (!b.width) return;
    if (l.W !== b.width || l.H !== b.height) { if (l.W !== b.width) jump = true; l.W = b.width; l.H = b.height; cv.width = b.width * devicePixelRatio; cv.height = b.height * devicePixelRatio; }
    const piles = new Map<string, { x: number; y: number; cols: number; n: number }>(); box.current!.querySelectorAll<HTMLElement>('[data-pile]').forEach((e) => { const q = e.getBoundingClientRect(); piles.set(e.dataset.pile!, { x: q.left - b.left, y: q.top - b.top, cols: Math.max(1, Math.floor(q.width / pitch)), n: 0 }); });
    const t = performance.now(), seen = new Set<string>(), fresh = !dots.current.size;
    for (const a of r.alarms) {
      if (clock !== null && a.start > clock) break; const p = piles.get(a.by || 'inbox'); if (!p) continue;
      const i = p.n++, x = p.x + (i % p.cols) * pitch, y = p.y + Math.floor(i / p.cols) * pitch * 0.82, quiet = !!a.by; seen.add(a.key); let d = dots.current.get(a.key);
      if (!d) { const fall = clock !== null && !still; const sx = fall ? (a.start - r.from) / (r.to - r.from) * b.width : x, sy = fall ? b.height + 10 : y; d = { a, x: sx, y: sy, fx: sx, fy: sy, tx: x, ty: y, t0: t, ms: fall ? 620 : 0, quiet, was: false, show: fall || fresh ? 1 : 0, gone: false }; dots.current.set(a.key, d); continue; }
      d.a = a; if (d.gone) d.gone = false;
      if (d.tx !== x || d.ty !== y || d.quiet !== quiet) { const slide = jump || still; d.fx = slide ? x : d.x; d.fy = slide ? y : d.y; d.t0 = t + (slide || clock !== null ? 0 : (i % 40) * 5); d.ms = slide ? 0 : 620; d.was = d.quiet; d.quiet = quiet; d.tx = x; d.ty = y; }
    }
    for (const [k, d] of dots.current) if (!seen.has(k)) { if (clock !== null) dots.current.delete(k); else d.gone = true; }
    again();
  };
  useLayoutEffect(() => place(), [r, pitch, clock]);   // eslint-disable-line
  useEffect(again, [hot, theme]);   // eslint-disable-line
  useEffect(() => { const o = new ResizeObserver(() => place()); o.observe(box.current!); document.fonts.ready.then(() => place(true)); return () => { o.disconnect(); cancelAnimationFrame(live.current.raf); live.current.raf = 0; }; }, []);   // eslint-disable-line
  const move = (e: React.PointerEvent) => {
    const b = box.current!.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let hit: Dot | null = null; for (const d of dots.current.values()) if (x >= d.x - 1 && x < d.x + pitch && y >= d.y - 1 && y < d.y + pitch * 0.82) { hit = d; break; }
    if (hit) { const a = hit.a; tip(e, `${r.sensors.get(a.id)!.name} on ${r.devices.get(a.dev)}\n${when(a.start * 1000)}, ${a.end === Infinity ? 'still down' : `down for ${length(a.end - a.start)}`}\n${why(a)}`); } else tip();
  };
  return <div ref={box} className={`relative ${className ?? ''}`} onPointerMove={move} onPointerLeave={() => tip()}>{children}<canvas ref={canvas} aria-hidden className="pointer-events-none absolute inset-0 size-full" /></div>;
}
