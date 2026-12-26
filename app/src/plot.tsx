// All graphs over time. Drawn by uPlot, the engine behind the graphs in Grafana, because it stays fast with many points.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import { DAY, MIN, type Iv } from './analysis.ts';
import { timeTicks } from './field.tsx';
import { hover, short, tip, useApp, useWidth, when } from './ui.tsx';

/** A colour from index.css: down, warn, up, dark, ink, soft, mute, or c1 to c4 for measurements. */
export type Tone = string;
export type Line = { name: string; values: (number | null)[]; color: Tone; kind?: 'line' | 'area' | 'bars' | 'step'; dash?: boolean };
export type Graph = {
  /** Milliseconds. For bars: when each bar begins. */
  x: number[]; lines: Line[]; from: number; to: number;
  /** Length of one bar. */
  step?: number;
  marks?: { t: number; end: number; tone: Tone }[];
  limits?: { at: number; text: string; tone: Tone; zone?: 'below' }[];
  band?: { name: string; low: (number | null)[]; high: (number | null)[]; tone: Tone };
  min?: number; max?: number;
};
type Props = { data: Graph; show: (v: number) => string; label: string; height: number; left?: number; right?: number; sync?: string; onZoom?: (r: Iv) => void; also?: (t: number) => string; stats?: boolean; aside?: ReactNode; quiet?: boolean };

/** The last point that begins before t. */
export const floor = (x: number[], t: number) => { let lo = 0, hi = x.length; while (lo < hi) { const i = (lo + hi) >> 1; x[i] <= t ? (lo = i + 1) : (hi = i); } return lo - 1; };
const real = (l: Line) => l.values.filter((v): v is number => v !== null);
const COUNT = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000, 50000, 100000, 1e6, 1e7];
export const Swatch = ({ line }: { line: Pick<Line, 'color' | 'kind' | 'dash'> }) => line.kind === 'bars' ? <i className="inline-block size-2.5 flex-none rounded-[2px]" style={{ background: `var(--color-${line.color})` }} /> : <svg width={16} height={4} className="flex-none" aria-hidden><line x1={0} x2={16} y1={2} y2={2} stroke={`var(--color-${line.color})`} strokeWidth={2.5} strokeDasharray={line.dash ? '4 3' : undefined} /></svg>;

export function Plot({ data, show, label, height, left = 48, right = 8, sync, onZoom, also, stats, aside, quiet }: Props) {
  const { theme, a } = useApp(), [ref, w] = useWidth<HTMLDivElement>(), host = useRef<HTMLDivElement>(null), chart = useRef<uPlot | null>(null), [off, setOff] = useState<string[]>([]), read = useRef(new Map<string, HTMLElement>()), cb = useRef({ onZoom, also, show }); cb.current = { onZoom, also, show };
  const lines = useMemo(() => data.lines.filter((l) => !off.includes(l.name)), [data, off]), bars = data.lines.some((l) => l.kind === 'bars');
  /** What the legend says while nobody points at the graph: the sum of bars, or the latest value of a line. */
  const rest = (l: Line) => { const v = real(l); return !v.length ? 'no data' : show(l.kind === 'bars' ? v.reduce((a, b) => a + b, 0) : v[v.length - 1]); };
  const near = (t: number) => { const { x, step } = data; if (!x.length) return -1; const i = floor(x, t); if (step) return i >= 0 && t < x[i] + step * 1.05 ? i : -1; if (data.lines.some((l) => l.kind === 'step')) return i; return i < 0 ? 0 : i + 1 < x.length && x[i + 1] - t < t - x[i] ? i + 1 : i; };
  const ready = w > 0;

  useEffect(() => {
    if (!ready || !host.current) return;
    const css = getComputedStyle(document.documentElement), col = (n: Tone) => css.getPropertyValue('--color-' + n).trim(), px = devicePixelRatio, font = `${12 * px}px Archivo`;
    const stacked = lines.filter((l) => l.kind === 'bars'), over = lines.filter((l) => l.kind !== 'bars'), sum = data.x.map(() => 0);
    // Bars stand on top of each other, so the tallest sum is drawn first.
    const piles = stacked.map((l) => l.values.map((v, i) => (sum[i] += v ?? 0))).map((values, i) => ({ values, l: stacked[i] })).reverse();
    const fade = (tone: Tone, u: uPlot) => { const g = u.ctx.createLinearGradient(0, u.bbox.top, 0, u.bbox.top + u.bbox.height), c = col(tone); g.addColorStop(0, c + '66'); g.addColorStop(1, c + '08'); return g; };
    const series: uPlot.Series[] = [{}], rows: (number | null)[][] = [];
    if (data.band) for (const v of [data.band.high, data.band.low]) { rows.push(v); series.push({ stroke: 'transparent', width: 0, points: { show: false } }); }
    for (const p of piles) { rows.push(p.values); series.push({ fill: col(p.l.color), stroke: col('surface'), width: 1, points: { show: false }, paths: uPlot.paths.bars!({ size: [0.86, 34], align: 1, radius: 0.12 }) }); }
    for (const l of over) { rows.push(l.values); series.push({ stroke: col(l.color), width: l.dash ? 1.75 : 2, dash: l.dash ? [5, 5] : undefined, fill: l.kind === 'area' || (l.kind === 'step' && !l.dash) ? (u) => fade(l.color, u) : undefined, points: { show: false }, paths: l.kind === 'step' ? uPlot.paths.stepped!({ align: 1 }) : undefined }); }
    const first = data.band ? 3 : 1, dots = first + piles.length, dot = (_: uPlot, i: number) => (i >= dots && !bars ? col(over[i - dots].color) : 'transparent');
    const inside = (u: uPlot, f: (c: CanvasRenderingContext2D) => void) => { const c = u.ctx; c.save(); c.beginPath(); c.rect(u.bbox.left, u.bbox.top, u.bbox.width, u.bbox.height); c.clip(); f(c); c.restore(); };
    // A beating dot at the newest value, as long as it really is new.
    let newest = () => {};
    const top = Math.max(0, ...(data.limits ?? []).map((l) => l.at * 1.15));
    const u = new uPlot({
      width: host.current.clientWidth, height, padding: [8, right, 0, 0], legend: { show: false },
      scales: { x: { time: false, range: () => [data.from / 1000, data.to / 1000] }, y: { range: (_, lo, hi) => [data.min ?? Math.min(0, lo ?? 0), data.max ?? (Math.max(hi ?? 0, top) * 1.08 || 1)] } },
      series,
      bands: data.band ? [{ series: [1, 2], fill: col(data.band.tone) + '30' }] : [],
      axes: [
        { stroke: col('soft'), font: '12px Archivo', size: 26, gap: 7, grid: { show: !quiet, stroke: col('line'), width: 1 }, ticks: { show: false }, splits: (s) => timeTicks(data.from, data.to, Math.max(2, s.bbox.width / px / 92)).map((t) => t.t / 1000), values: () => timeTicks(data.from, data.to, Math.max(2, (host.current?.clientWidth ?? 600) - left - right) / 92).map((t) => t.text) },
        { stroke: col('soft'), font: '12px Archivo', size: left, gap: 8, space: 34, grid: { stroke: col('line'), width: 1 }, ticks: { show: false }, ...(bars && { incrs: COUNT }), values: (_, v) => v.map((x) => cb.current.show(x)) },
      ],
      cursor: { y: false, sync: sync ? { key: sync, setSeries: false } : undefined, drag: { x: !!onZoom, y: false, setScale: false, dist: 5 }, points: { size: 9, width: 2, fill: dot, stroke: (_, i) => (i >= dots && !bars ? col('surface') : 'transparent') } },
      hooks: {
        drawClear: [(u) => inside(u, (c) => {
          for (const m of data.marks ?? []) if (m.end > data.from && m.t < data.to) { const a = u.valToPos(m.t / 1000, 'x', true), b = Math.max(a + 2 * px, u.valToPos(m.end / 1000, 'x', true)), k = col(m.tone); c.fillStyle = k + '38'; c.fillRect(a, u.bbox.top, b - a, u.bbox.height); c.fillStyle = k; c.fillRect(a, u.bbox.top, b - a, 3 * px); }
          for (const l of data.limits ?? []) if (l.zone) { const y = u.valToPos(l.at, 'y', true); c.fillStyle = col(l.tone) + '1f'; c.fillRect(u.bbox.left, y, u.bbox.width, u.bbox.top + u.bbox.height - y); }
        })],
        draw: [() => newest(), (u) => inside(u, (c) => { for (const l of data.limits ?? []) { const y = Math.round(u.valToPos(l.at, 'y', true)); c.strokeStyle = col(l.tone); c.lineWidth = px; c.setLineDash([4 * px, 4 * px]); c.beginPath(); c.moveTo(u.bbox.left, y); c.lineTo(u.bbox.left + u.bbox.width, y); c.stroke(); c.setLineDash([]); c.font = font; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = col('soft'); c.fillText(l.text, u.bbox.left + 6 * px, y - u.bbox.top < 20 * px ? y + 16 * px : y - 6 * px); } })],
        setCursor: [(u) => { const at = u.cursor.left ?? -1, i = at < 0 ? -1 : near(u.posToVal(at, 'x') * 1000); for (const l of data.lines) { const n = read.current.get(l.name); if (n) n.textContent = i < 0 ? rest(l) : l.values[i] === null || l.values[i] === undefined ? 'no data' : cb.current.show(l.values[i]!); } }],
        setSelect: [(u) => { const { left: p, width } = u.select; if (width < 5) return; let a = u.posToVal(p, 'x') * 1000, b = u.posToVal(p + width, 'x') * 1000; u.setSelect({ left: 0, top: 0, width: 0, height: 0 }, false); tip(); if (b - a < 30 * MIN) [a, b] = [(a + b) / 2 - 15 * MIN, (a + b) / 2 + 15 * MIN]; cb.current.onZoom?.([a, b]); }],
      },
    }, [data.x.map((t) => t / 1000), ...rows] as uPlot.AlignedData, host.current);
    chart.current = u;
    const l0 = over[0], end0 = data.x.length - 1;
    if (a.live && data.lines.length === 1 && l0 && l0.kind === 'area' && !quiet && end0 > 0 && l0.values[end0] != null && data.to - data.x[end0] < (data.to - data.from) / 25) { const d = document.createElement('i'); d.className = 'newest'; d.style.setProperty('--tone', `var(--color-${l0.color})`); newest = () => { d.style.left = `${u.valToPos(data.x[end0] / 1000, 'x')}px`; d.style.top = `${u.valToPos(l0.values[end0]!, 'y')}px`; }; u.over.appendChild(d); }
    const move = (e: PointerEvent) => {
      const t = u.posToVal(e.clientX - u.over.getBoundingClientRect().left, 'x') * 1000, i = near(t); if (i < 0) { tip(); return; }
      if (e.buttons === 1 && onZoom) { tip(e, `Let go to zoom in\n${when(t)}`); return; }
      const at = data.x[i], end = Math.min(data.to, at + (data.step ?? 0)), title = !data.step ? when(bars ? at : data.lines.some((l) => l.kind === 'step') ? t : at) : data.step >= 7 * DAY ? `${short(at)} to ${short(at + 6 * DAY + DAY / 2)}` : data.step >= DAY ? short(at) : `${when(at)} to ${new Date(end).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
      const b = data.band, more = cb.current.also?.(t);
      tip(e, [title, ...lines.map((l) => `${l.name}: ${l.values[i] === null || l.values[i] === undefined ? 'no data' : cb.current.show(l.values[i]!)}`), ...(b && b.low[i] !== null && b.high[i] !== null ? [`${b.name}: ${cb.current.show(b.low[i]!)} to ${cb.current.show(b.high[i]!)}`] : []), ...(more ? [more] : [])].join('\n'));
    }, leave = () => tip();
    u.over.addEventListener('pointermove', move); u.over.addEventListener('pointerleave', leave);
    document.fonts.ready.then(() => { if (chart.current === u) u.redraw(false, true); });
    return () => { chart.current = null; u.destroy(); };
  }, [data, lines, ready, height, left, right, theme, sync, quiet]);   // eslint-disable-line
  useEffect(() => { if (chart.current && host.current) chart.current.setSize({ width: host.current.clientWidth, height }); }, [w, height]);

  const many = data.lines.length > 1, legend = !quiet && (
    <ul className={aside ? 'mt-1 space-y-1' : 'mb-2 flex flex-wrap items-center gap-x-6 gap-y-1'}>{data.lines.map((l) => { const v = real(l), on = !off.includes(l.name); return (
      <li key={l.name} className={`min-w-0 ${on ? '' : 'opacity-45'}`}>
        <button type="button" disabled={!many} aria-pressed={on} title={many ? (on ? 'Hide this line' : 'Show this line') : undefined} onClick={() => setOff(on ? (off.length + 1 < data.lines.length ? [...off, l.name] : off) : off.filter((x) => x !== l.name))} className={`flex max-w-full items-center gap-2 opacity-100! ${aside && !many ? '' : 'text-sm'}`}>
          <Swatch line={l} />{(!aside || many) && <span className="truncate text-soft">{l.name}</span>}<span ref={(n) => { if (n) read.current.set(l.name, n); else read.current.delete(l.name); }} className={`num whitespace-nowrap ${aside && !many ? 'text-[22px] leading-tight' : ''}`}>{rest(l)}</span>
        </button>
        {stats && v.length > 0 && <p className="text-xs text-soft tabular-nums">avg {show(v.reduce((a, b) => a + b, 0) / v.length)}, max {show(v.reduce((a, b) => Math.max(a, b)))}</p>}
      </li>); })}{data.band && <li className="flex items-center gap-2 text-sm text-soft"><i className="inline-block h-2.5 w-4 flex-none rounded-[2px]" style={{ background: `color-mix(in srgb, var(--color-${data.band.tone}) 30%, transparent)` }} />{data.band.name}</li>}</ul>);
  const plot = <div ref={ref} className="min-w-0"><div ref={host} role="img" aria-label={label} className={`plot ${onZoom ? 'cursor-crosshair' : ''}`} style={{ height }} /></div>;
  return aside ? <div className="grid grid-cols-[200px_minmax(0,1fr)] gap-x-4 max-md:grid-cols-1 max-md:gap-y-2"><div className="min-w-0">{aside}{legend}</div>{plot}</div> : <div>{legend}{plot}</div>;
}

export type Lane = { name: string; right?: ReactNode; note?: string; tone?: Tone; onClick?: () => void; parts: { t: number; end: number; tone: Tone; strength?: number; text: string }[] };
/** One row per service or sensor, with coloured pieces of time. Lines up with a Plot that has the same edges. */
export function Lanes({ rows, from, to, left, right, gap = 0, label }: { rows: Lane[]; from: number; to: number; left: number; right: number; gap?: number; label: string }) {
  const [ref, w] = useWidth<HTMLDivElement>(), W = Math.max(0, w - left - right), X = (t: number) => (Math.max(from, Math.min(to, t)) - from) / (to - from) * W;
  return (
    <div ref={ref} role="group" aria-label={label} className="space-y-1.5">{w > 0 && rows.map((r) => (
      <div key={r.name} className="flex items-center text-sm">
        <span style={{ width: left }} className="flex flex-none items-baseline justify-between gap-3 pr-3"><span className="min-w-0 truncate">{r.onClick ? <button type="button" onClick={r.onClick} className="max-w-full truncate align-bottom underline-offset-4 hover:underline">{r.name}</button> : r.name}</span>{r.note && <span className="whitespace-nowrap text-soft max-md:hidden">{r.note}</span>}</span>
        <svg width={W} height={20} className="flex-none overflow-hidden rounded-[3px]" role="img" aria-label={`${r.name}, ${r.parts.length} parts`}>
          <rect width={W} height={20} fill={`var(--color-${r.tone ?? 'raised'})`} fillOpacity={r.tone ? 0.5 : 0.6} />
          {r.parts.map((p, i) => { const a = X(p.t); return <rect key={i} x={Math.min(a, W - 2)} width={Math.max(gap ? 1 : 2, X(p.end) - a - gap)} height={20} rx={gap ? 1.5 : 0} fill={`var(--color-${p.tone})`} fillOpacity={p.strength ?? 1} {...hover(p.text)} />; })}
        </svg>
        <span style={{ width: right }} className="num flex-none pl-3 text-right whitespace-nowrap">{r.right}</span>
      </div>))}</div>
  );
}
