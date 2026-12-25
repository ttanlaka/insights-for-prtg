// The failure map: one circle per device, grouped like in PRTG. Circles glide to their size, also during playback.
import { forceCollide, forceSimulation, forceX, forceY } from 'd3-force';
import { useEffect, useRef } from 'react';
import { plural, type Failure, type Model } from './analysis.ts';
import { tip } from './ui.tsx';

export type MapHandle = { at: (t: number | null) => number };
type Node = { id: number; name: string; group: string; t: number[]; r: number; x: number; y: number; n: number; now: number; to: number; e: SVGGElement; dot: SVGCircleElement; beat: SVGCircleElement; a: SVGTextElement; b: SVGTextElement };

const NS = 'http://www.w3.org/2000/svg';
function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, text?: string): SVGElementTagNameMap[K] { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, String(attrs[k])); if (text !== undefined) n.textContent = text; return n; }
const size = (n: number, max: number) => (n ? 9 + 45 * Math.sqrt(n / max) : 6);
function pack(list: { r: number; x?: number; y?: number }[], gap: number, wide: number) {
  list.forEach((o, i) => { o.x = Math.cos(i * 2.4) * 12 * Math.sqrt(i) * wide; o.y = Math.sin(i * 2.4) * 12 * Math.sqrt(i); });
  forceSimulation(list as any).force('x', forceX(0).strength(0.06 / wide)).force('y', forceY(0).strength(0.06 * wide)).force('c', forceCollide((d: any) => d.r + gap / 2).iterations(4)).stop().tick(260);
}
/** The first index with a value above t. */
const upTo = (a: number[], t: number) => { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; a[m] <= t ? (lo = m + 1) : (hi = m); } return lo; };

function draw(host: HTMLElement, m: Model, list: Failure[], onPick?: (dev: number) => void) {
  const W = host.clientWidth, H = host.clientHeight, times = new Map<number, number[]>();
  list.forEach((f) => { const l = times.get(f.dev); l ? l.push(f.t) : times.set(f.dev, [f.t]); });
  const open = new Set(list.filter((f) => f.end === null).map((f) => f.dev)), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const all = [...m.devices.values()].map((v) => ({ id: v.id, name: v.name, group: v.group, t: times.get(v.id) ?? [] }) as Node).sort((a, b) => b.t.length - a.t.length), nodes = all.slice(0, 250), max = Math.max(1, nodes[0]?.t.length ?? 1);
  const groups = new Map<string, Node[]>(); nodes.forEach((x) => { x.r = size(x.t.length, max); groups.has(x.group) ? groups.get(x.group)!.push(x) : groups.set(x.group, [x]); });
  const rings = [...groups].map(([name, g]) => { pack(g, 5, 1); return { name, g, r: Math.max(32, ...g.map((x) => Math.hypot(x.x, x.y) + x.r)) + 10, x: 0, y: 0 }; }).sort((a, b) => b.r - a.r);
  pack(rings, 30, Math.min(2.6, Math.max(0.75, W / H)));
  const x0 = Math.min(...rings.map((g) => g.x - g.r)), x1 = Math.max(...rings.map((g) => g.x + g.r)), y0 = Math.min(...rings.map((g) => g.y - g.r)) - 24, y1 = Math.max(...rings.map((g) => g.y + g.r));
  const k = Math.min(1.7, (W - 24) / (x1 - x0), (H - 24) / (y1 - y0)), ox = W / 2 - k * (x0 + x1) / 2, oy = H / 2 - k * (y0 + y1) / 2;
  const svg = el('svg', { width: W, height: H, role: 'group', 'aria-label': 'Devices by group. Bigger circles had more failures.' }); svg.style.display = 'block';
  for (const g of rings) {
    const gx = ox + k * g.x, gy = oy + k * g.y;
    svg.append(el('circle', { cx: gx, cy: gy, r: k * g.r, fill: '#fff', 'fill-opacity': 0.022, stroke: '#2f3d43' }), el('text', { x: gx, y: gy - k * g.r - 8, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 600, fill: '#cfdcde' }, g.name));
    for (const x of g.g) {
      x.e = el('g', { transform: `translate(${gx + k * x.x} ${gy + k * x.y})` }); x.dot = el('circle', { class: 'dot' }); x.beat = el('circle', { class: 'beat' }); x.a = el('text', { 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 650, fill: '#fff', 'pointer-events': 'none' }); x.b = el('text', { 'text-anchor': 'middle', y: 14, 'font-size': 12, fill: '#fff', 'pointer-events': 'none' }, x.name);
      x.e.append(x.dot, x.a, x.b, x.beat); x.n = -1; x.now = 0; svg.append(x.e);
      if (onPick) {
        x.e.setAttribute('tabindex', '0'); x.e.setAttribute('role', 'button'); x.e.setAttribute('aria-label', `${x.name}, ${plural(x.t.length, 'failure')}`);
        x.e.onpointermove = (v) => tip(v, `${x.name}\n${x.n ? plural(x.n, 'failure') : 'No failures'}${open.has(x.id) ? ', down now' : ''}`); x.e.onpointerleave = () => tip();
        x.e.onclick = () => { tip(); onPick(x.id); }; x.e.onkeydown = (v) => { if (v.key === 'Enter') onPick(x.id); };
      }
    }
  }
  if (all.length > nodes.length) svg.append(el('text', { x: 12, y: H - 12, 'font-size': 13, fill: '#9fb2b6' }, `${all.length - nodes.length} quieter devices are not drawn`));
  host.replaceChildren(svg);

  let raf = 0;
  const paint = (x: Node) => { const fits = x.n > 0 && x.name.length * 6.4 + 10 <= 2 * x.now; x.dot.setAttribute('r', x.now.toFixed(2)); x.beat.setAttribute('r', x.now.toFixed(2)); x.a.style.display = x.n && x.now > 9 ? '' : 'none'; x.a.setAttribute('y', fits ? '-1' : '5'); x.b.style.display = fits ? '' : 'none'; };
  const glide = () => { raf = 0; let more = false; for (const x of nodes) { const d = x.to - x.now; if (Math.abs(d) < 0.05) { if (d) { x.now = x.to; paint(x); } continue; } x.now += d * 0.16; paint(x); more = true; } if (more) raf = requestAnimationFrame(glide); };
  function at(t: number | null): number {
    let sum = 0;
    for (const x of nodes) {
      const n = t === null ? x.t.length : upTo(x.t, t), grew = t !== null && x.n >= 0 && n > x.n; sum += n;
      x.beat.style.display = t === null && open.has(x.id) ? '' : 'none'; x.e.setAttribute('class', `dev${n ? '' : ' zero'}${grew ? ' hit' : ''}`);
      if (n !== x.n) { x.n = n; x.a.textContent = n.toLocaleString('en'); x.to = Math.max(3, k * size(n, max)); }
    }
    if (still || document.hidden) nodes.forEach((x) => { x.now = x.to; paint(x); }); else if (!raf) raf = requestAnimationFrame(glide);
    return sum;
  }
  return { at, stop: () => cancelAnimationFrame(raf) };
}
export function FailureMap({ m, list, onPick, handle, className }: { m: Model; list: Failure[]; onPick?: (dev: number) => void; handle?: (h: MapHandle | null) => void; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const n = ref.current!; let d: ReturnType<typeof draw> | null = null, size = '';
    const run = () => { const s = n.clientWidth + 'x' + n.clientHeight; if (s === size || !n.clientWidth) return; size = s; d?.stop(); d = draw(n, m, list, onPick); d.at(null); handle?.(d); };
    run(); const o = new ResizeObserver(run); o.observe(n);
    return () => { o.disconnect(); d?.stop(); handle?.(null); };
  }, [m, list]);   // eslint-disable-line
  return <div ref={ref} className={className} style={{ backgroundImage: 'radial-gradient(#1d272b 1px, transparent 1.2px)', backgroundSize: '22px 22px' }} />;
}
/** Runs from one time to another and calls step for every picture. Returns a stop function. */
export function film(from: number, to: number, ms: number, step: (t: number) => void, done: () => void) {
  let first = 0, raf = requestAnimationFrame(function f(now) { first ||= now; const p = Math.min(1, (now - first) / ms); step(from + (to - from) * p); if (p < 1) raf = requestAnimationFrame(f); else done(); });
  return () => cancelAnimationFrame(raf);
}
