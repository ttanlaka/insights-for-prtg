// The network of failures: one circle per device, and a line between devices that keep failing together.
import { forceCollide, forceSimulation, forceX, forceY } from 'd3-force';
import { useEffect, useRef } from 'react';
import { links, plural, type Failure, type Incident, type Link, type Model } from './analysis.ts';
import { kindOf } from './devices.tsx';
import { tip } from './ui.tsx';

export type MapHandle = { at: (t: number | null) => number };
type Node = { id: number; name: string; group: string; t: number[]; r: number; x: number; y: number; px: number; py: number; n: number; now: number; to: number; e: SVGGElement; dot: SVGCircleElement; beat: SVGCircleElement; a: SVGTextElement; b: SVGTextElement; art: SVGUseElement; pill: SVGGElement; back: SVGRectElement };
type Line = Link & { e: SVGPathElement };

const NS = 'http://www.w3.org/2000/svg';
function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, text?: string): SVGElementTagNameMap[K] { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, String(attrs[k])); if (text !== undefined) n.textContent = text; return n; }
const size = (n: number, max: number) => (n ? 13 + 21 * Math.sqrt(n / max) : 11);
function pack(list: { r: number; room?: number; x?: number; y?: number }[], gap: number, wide: number) {
  list.forEach((o, i) => { o.x = Math.cos(i * 2.4) * 16 * Math.sqrt(i) * wide; o.y = Math.sin(i * 2.4) * 16 * Math.sqrt(i); });
  forceSimulation(list as any).force('x', forceX(0).strength(0.06 / wide)).force('y', forceY(0).strength(0.06 * wide)).force('c', forceCollide((d: any) => (d.room ?? d.r) + gap / 2).iterations(4)).stop().tick(260);
}
/** The first index with a value above t. */
const upTo = (a: number[], t: number) => { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; a[m] <= t ? (lo = m + 1) : (hi = m); } return lo; };

function draw(host: HTMLElement, m: Model, list: Failure[], onPick?: (dev: number) => void) {
  const W = host.clientWidth, H = host.clientHeight, times = new Map<number, number[]>();
  list.forEach((f) => { const l = times.get(f.dev); l ? l.push(f.t) : times.set(f.dev, [f.t]); });
  const open = new Set(list.filter((f) => f.end === null).map((f) => f.dev)), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const all = [...m.devices.values()].map((v) => ({ id: v.id, name: v.name, group: v.group, t: times.get(v.id) ?? [] }) as Node).sort((a, b) => b.t.length - a.t.length), nodes = all.slice(0, 250), max = Math.max(1, nodes[0]?.t.length ?? 1), named = nodes.length <= 70;
  const groups = new Map<string, Node[]>(); nodes.forEach((x) => { x.r = size(x.t.length, max); (x as any).room = named ? Math.max(x.r + 14, Math.min(58, x.name.length * 3.7 + 6)) : x.r + 3; groups.has(x.group) ? groups.get(x.group)!.push(x) : groups.set(x.group, [x]); });
  const rings = [...groups].map(([name, g]) => { pack(g, 5, 1); return { name, g, r: Math.max(34, ...g.map((x) => Math.hypot(x.x, x.y) + Math.max(x.r, 14))) + 14, x: 0, y: 0 }; }).sort((a, b) => b.r - a.r);
  pack(rings, 40, Math.min(2.8, Math.max(0.7, W / H)));
  const x0 = Math.min(...rings.map((g) => g.x - g.r)), x1 = Math.max(...rings.map((g) => g.x + g.r)), y0 = Math.min(...rings.map((g) => g.y - g.r)) - 22, y1 = Math.max(...rings.map((g) => g.y + g.r));
  const k = Math.min(1.8, (W - 24) / (x1 - x0), (H - 28) / (y1 - y0)), ox = W / 2 - k * (x0 + x1) / 2, oy = H / 2 - k * (y0 + y1) / 2, text = named && k > 0.72;
  const svg = el('svg', { width: W, height: H, role: 'group', 'aria-label': 'Devices by group. Bigger circles had more failures. Lines join devices that fail together.', class: 'net' }), low = el('g', {}), top = el('g', {}); svg.style.display = 'block'; svg.append(low, top);
  const byId = new Map(nodes.map((x) => [x.id, x])), lines: Line[] = [];
  const focus = (x: Node | null) => {
    svg.classList.toggle('focus', !!x); const near = new Set<number>(x ? [x.id] : []);
    for (const l of lines) { const on = !!x && (l.a === x.id || l.b === x.id); l.e.classList.toggle('on', on); if (on) { near.add(l.a); near.add(l.b); } }
    for (const n of nodes) n.e.classList.toggle('on', near.has(n.id));
  };
  for (const g of rings) {
    const gx = ox + k * g.x, gy = oy + k * g.y;
    low.append(el('circle', { cx: gx, cy: gy, r: k * g.r, class: 'ring' }), el('text', { x: gx, y: gy - k * g.r - 8, 'text-anchor': 'middle', 'font-size': 13.5, 'font-weight': 600, fill: 'var(--color-ink)' }, g.name));
    for (const x of g.g) {
      x.px = gx + k * x.x; x.py = gy + k * x.y;
      x.e = el('g', { transform: `translate(${x.px} ${x.py})` }); x.dot = el('circle', { class: 'dot' }); x.beat = el('circle', { class: 'beat' }); x.art = el('use', { href: '#dev-' + kindOf(x.name), class: 'art' }); x.pill = el('g', {}); x.back = el('rect', { height: 17, y: -8.5, rx: 8.5, class: 'pill' }); x.a = el('text', { 'text-anchor': 'middle', y: 4.2, 'font-size': 11.5, 'font-weight': 640, class: 'cnt' }); x.pill.append(x.back, x.a); x.b = el('text', { 'text-anchor': 'middle', 'font-size': 11.5, class: 'nam' }, x.name);
      x.e.append(x.dot, x.art, x.beat, x.pill, x.b); x.n = -1; x.now = 0; top.append(x.e);
      if (onPick) {
        x.e.setAttribute('tabindex', '0'); x.e.setAttribute('role', 'button'); x.e.setAttribute('aria-label', `${x.name}, ${plural(x.t.length, 'failure')}`);
        x.e.onpointerenter = () => focus(x); x.e.onfocus = () => focus(x); x.e.onblur = () => focus(null);
        x.e.onpointermove = (v) => { const own = lines.filter((l) => l.a === x.id || l.b === x.id).sort((p, q) => q.n - p.n)[0], other = own && byId.get(own.a === x.id ? own.b : own.a)!, first = own && (own.a === x.id ? own.first : own.n - own.first); tip(v, `${x.name}\n${x.n ? plural(x.n, 'failure') : 'No failures'}${open.has(x.id) ? ', down now' : ''}${own ? `\nFailed ${own.n} times together with ${other.name}\nand was first in ${first} of them` : ''}`); };
        x.e.onpointerleave = () => { focus(null); tip(); };
        x.e.onclick = () => { tip(); onPick(x.id); }; x.e.onkeydown = (v) => { if (v.key === 'Enter') onPick(x.id); };
      }
    }
  }
  const incs: Incident[] = [...new Set(list.map((f) => f.inc))], ls = links(incs).filter((l) => byId.has(l.a) && byId.has(l.b)), lm = Math.max(1, ls[0]?.n ?? 1), find = new Map<string, Line>();
  for (const l of ls) { const a = byId.get(l.a)!, b = byId.get(l.b)!, dx = b.px - a.px, dy = b.py - a.py, e = el('path', { d: `M${a.px} ${a.py}Q${(a.px + b.px) / 2 - dy * 0.16} ${(a.py + b.py) / 2 + dx * 0.16} ${b.px} ${b.py}`, class: 'lnk', 'stroke-width': (0.8 + 3.4 * l.n / lm).toFixed(2) }); low.append(e); const line = { ...l, e }; lines.push(line); find.set(l.a + '|' + l.b, line); }
  if (all.length > nodes.length) low.append(el('text', { x: 4, y: H - 8, 'font-size': 12, fill: 'var(--color-soft)' }, `${all.length - nodes.length} quieter devices are not drawn`));
  host.replaceChildren(svg);

  let raf = 0, last: number | null = null; const wide = incs.filter((x) => x.devs.size > 1 && x.devs.size <= 40).sort((a, b) => a.t - b.t);
  const paint = (x: Node) => { const r = x.now.toFixed(2); x.dot.setAttribute('r', r); x.beat.setAttribute('r', r); const s = x.now * 1.12; for (const [k, v] of [['x', -s / 2], ['y', -s / 2], ['width', s], ['height', s]] as const) x.art.setAttribute(k, v.toFixed(2)); x.art.style.display = x.now > 7 ? '' : 'none'; x.pill.style.display = x.n && x.now > 9 ? '' : 'none'; x.pill.setAttribute('transform', `translate(${(x.now * 0.78).toFixed(2)} ${(-x.now * 0.78).toFixed(2)})`); x.b.setAttribute('y', String(x.now + 13)); };
  const glide = () => { raf = 0; let more = false; for (const x of nodes) { const d = x.to - x.now; if (Math.abs(d) < 0.05) { if (d) { x.now = x.to; paint(x); } continue; } x.now += d * 0.16; paint(x); more = true; } if (more) raf = requestAnimationFrame(glide); };
  if (!text) svg.classList.add('quiet');
  function at(t: number | null): number {
    let sum = 0;
    if (t !== null && last !== null && t > last && !still) for (const x of wide) if (x.t > last && x.t <= t) { const d = [...x.devs].sort((a, b) => a - b); for (let i = 0; i < d.length; i++) for (let j = i + 1; j < d.length; j++) { const l = find.get(d[i] + '|' + d[j]); if (l) l.e.animate([{ stroke: 'var(--color-down)', strokeOpacity: 1 }, { stroke: 'var(--color-down)', strokeOpacity: 0.1 }], { duration: 900, easing: 'ease-out' }); } }
    last = t;
    for (const x of nodes) {
      const n = t === null ? x.t.length : upTo(x.t, t), grew = t !== null && x.n >= 0 && n > x.n; sum += n;
      x.beat.style.display = t === null && open.has(x.id) ? '' : 'none'; x.e.classList.toggle('zero', !n); x.e.classList.add('dev'); if (grew && !still) x.dot.animate([{ fillOpacity: 1 }, { fillOpacity: 0.55 }], { duration: 700 });
      if (n !== x.n) { x.n = n; x.a.textContent = n.toLocaleString('en'); const pw = 10 + 6.6 * x.a.textContent.length; x.back.setAttribute('width', String(pw)); x.back.setAttribute('x', String(-pw / 2)); x.to = Math.max(3, Math.min(1.25, k) * size(n, max)); }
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
  return <div ref={ref} className={className} />;
}
/** Runs from one time to another and calls step for every picture. Returns a stop function. */
export function film(from: number, to: number, ms: number, step: (t: number) => void, done: () => void) {
  let first = 0, raf = requestAnimationFrame(function f(now) { first ||= now; const p = Math.min(1, (now - first) / ms); step(from + (to - from) * p); if (p < 1) raf = requestAnimationFrame(f); else done(); });
  return () => cancelAnimationFrame(raf);
}
