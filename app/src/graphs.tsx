// The measurements of one device below each other on one time axis, with its failures marked in every graph.
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { countBy, HOUR, plural, siteOf, span, type Failure } from './analysis.ts';
import { Device } from './devices.tsx';
import { measure } from './measure.ts';
import { Lanes, Plot, type Graph, type Lane } from './plot.tsx';
import { Button, Empty, Head, useApp, when } from './ui.tsx';
import { frame, panels, readValues, shower, usual, type Panel, type Values } from './values.ts';

const FIRST = 5, ORDER = [/^ping/i, /cpu|prozessor|load/i, /memory|speicher|ram/i, /traffic|datenverkehr|bandwidth/i, /http|web/i, /disk|volume|festplatte/i];
const rank = (name: string) => { const i = ORDER.findIndex((r) => r.test(name)); return i < 0 ? ORDER.length : i; };
type Slot = Values | { error: string };
const kept = new Map<string, Slot>();

/** Reads one sensor after the other. Answers are kept, so going back is instant. */
function useValues(ids: number[], from: number, to: number): { get: (id: number) => Slot | undefined; waiting: boolean } {
  const { m, read } = useApp(), [, again] = useState(0), f = frame(from, to), key = (id: number) => `${m.d.sites?.[siteOf(id)]?.url ?? m.d.server}|${id}|${f.from}|${f.to}`, list = ids.join();
  const made = useMemo(() => (read ? null : new Map(ids.map((id) => [id, measure(m, id, f.from, f.to, f.step)]))), [m, read, list, f.from, f.to]);   // eslint-disable-line
  useEffect(() => {
    if (!read) return; let on = true;
    // People drag the period around. Only the place where they stop is worth a question.
    const wait = setTimeout(() => { for (const id of ids) if (!kept.has(key(id))) { const k = key(id); read(id, f.from, f.to, f.step, () => on).then((x) => { if (x) { if (kept.size > 80) kept.delete(kept.keys().next().value!); kept.set(k, readValues(x, f.from, f.step, m.d.live?.[id]?.value)); } }, (e) => { if (on) kept.set(k, { error: (e as Error).message }); }).finally(() => { if (on) again((n) => n + 1); }); } }, 500);
    return () => { on = false; clearTimeout(wait); };
  }, [read, list, f.from, f.to]);   // eslint-disable-line
  // While a newer answer is on its way, the last one of this sensor stays on screen.
  const last = useRef(new Map<number, { size: number; from: number; v: Slot }>());
  const get = (id: number) => { if (made) return made.get(id); const v = kept.get(key(id)), o = last.current.get(id); if (v) { last.current.set(id, { size: f.step, from: f.from, v }); return v; } return o && o.size === f.step && Math.abs(o.from - f.from) <= 2 * HOUR ? o.v : undefined; };
  return { get, waiting: ids.some((id) => !get(id)) };
}

function Measured({ name, p, v, fails, from, to }: { name: string; p: Panel; v: Values; fails: Failure[]; from: number; to: number }) {
  const { setRange } = useApp(), show = useMemo(() => shower(p.unit), [p.unit]);
  const data = useMemo<Graph>(() => {
    const one = p.lines.length === 1, u = p.low ? null : one ? usual(v.t, p.lines[0].values) : null, limits = fails.map((f) => /(?:limit of|limit von|grenzwert von) (-?\d+(?:[.,]\d+)?) ?%/i.exec(f.text)).find(Boolean), at = p.unit === '%' && limits ? parseFloat(limits[1].replace(',', '.')) : null, below = !!limits && /below|unter/i.test(fails.map((f) => f.text).join(' '));
    return {
      x: v.t, from, to, lines: p.lines.map((c, i) => ({ name: c.name.replace(/ \((speed|geschwindigkeit)\)$/i, ''), values: c.values, color: `c${i + 1}`, kind: one ? 'area' : 'line' })),
      band: p.low ? { name: 'Fastest to slowest', low: p.low.values, high: p.high!.values, tone: 'c1' } : u ? { name: 'Usual for this hour', ...u, tone: 'mute' } : undefined,
      marks: fails.map((f) => ({ t: f.t, end: f.t + f.len, tone: f.why.id === 'limit' ? 'warn' : 'down' })),
      limits: at === null ? [] : [{ at, text: `Limit ${at} %`, tone: 'down', ...(below && { zone: 'below' as const }) }],
      ...(p.unit === '%' && p.lines.some((c) => c.values.some((x) => x !== null && x > 60)) && { max: 100 }),
    };
  }, [p, v, fails, from, to]);
  const also = (t: number) => { const f = fails.find((f) => t >= f.t - (to - from) / 400 && t <= f.t + f.len + (to - from) / 400); return f ? `Failed: ${f.why.label}, ${f.end === null ? 'still down' : span(f.len)}` : ''; };
  return <Plot data={data} show={show} label={`${name} over time`} height={168} left={64} sync="device" onZoom={setRange} also={also} stats aside={<h2 className="font-semibold">{name}<span className="block text-sm font-normal text-soft">{p.lines.length === 1 ? p.lines[0].name : p.unit === 'speed' ? 'Speed' : `${p.lines.length} values`}</span></h2>} />;
}

export function Graphs() {
  const { m, a, nav, go, read } = useApp(), [all, setAll] = useState<number | null>(null), closed = !read && !m.d.sample;
  const busy = useMemo(() => countBy(a.failures, (f) => f.dev).map((x) => x.key), [a]), groups = useMemo(() => countBy([...m.devices.values()], (v) => v.group), [m]), flat = groups.flatMap((g) => g.list);
  const dev = m.devices.get(nav.dev ?? -1) ?? m.devices.get(a.openNow[0]?.dev ?? busy[0] ?? -1) ?? flat[0], sensors = useMemo(() => (dev?.sensors ?? []).slice().sort((x, y) => rank(m.d.sensors[x][0]) - rank(m.d.sensors[y][0])), [dev, m]), shown = all === dev?.id ? sensors : sensors.slice(0, FIRST), from = Math.max(a.from, m.since.get(siteOf(dev?.id ?? 0)) ?? a.from), to = a.to;
  const { get, waiting } = useValues(closed ? [] : shown, from, to), fails = useMemo(() => new Map(sensors.map((id) => [id, m.failures.filter((f) => f.id === id && f.t + f.len > from && f.t < to)])), [sensors, m, from, to]);
  const lanes = useMemo<Lane[]>(() => sensors.map((id) => { const l = fails.get(id)!; return { name: m.d.sensors[id][0], tone: 'up', note: l.length ? plural(l.length, 'failure') : '', parts: [...m.blind.filter((b) => b.id === id && b.end > from && b.t < to).map((b) => ({ t: b.t, end: b.end, tone: 'dark', text: `${when(b.t)}\nNot seen by PRTG for ${span(b.end - b.t)}` })), ...l.map((f) => ({ t: f.t, end: f.t + f.len, tone: f.why.id === 'limit' ? 'warn' : 'down', text: `${when(f.t)}, ${f.end === null ? 'still down' : span(f.len)}\n${f.why.label}` }))] }; }), [sensors, fails, m, from, to]);
  const split = useMemo(() => new Map<Values, Panel[]>(), [m]), cut = (v: Values) => { let p = split.get(v); if (!p) split.set(v, (p = panels(v))); return p; };
  if (!dev) return <><Head title="No devices yet" /><Empty>PRTG has no sensors for this key.</Empty></>;
  const n = [...fails.values()].reduce((s, l) => s + l.length, 0), move = (by: number) => go({ view: 'graphs', dev: flat[(flat.indexOf(dev) + by + flat.length) % flat.length].id });
  return (
    <>
      <Head title={n ? `${dev.name} failed ${plural(n, 'time').replace('1 time', 'once')}` : `${dev.name} ran without a failure`} info={`Drag across a graph to zoom in.\nEach point is the average of ${({ 300000: '5 minutes', 900000: '15 minutes', 3600000: 'one hour' } as Record<number, string>)[frame(from, to).step] ?? '6 hours'}.\nGaps are times without an answer.`} />
      <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-3">
        <span className="flex items-center gap-1"><Button aria-label="Device before" className="px-2.5!" onClick={() => move(-1)}><ChevronLeft size={17} /></Button>
          <select aria-label="Device" className="field max-w-64 truncate" value={dev.id} onChange={(e) => go({ view: 'graphs', dev: +e.target.value })}>{groups.map((g) => <optgroup key={g.key} label={g.key}>{g.list.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</optgroup>)}</select>
          <Button aria-label="Next device" className="px-2.5!" onClick={() => move(1)}><ChevronRight size={17} /></Button></span>
        {busy.slice(0, 5).map((id) => { const v = m.devices.get(id)!; return <button key={id} type="button" aria-pressed={id === dev.id} onClick={() => go({ view: 'graphs', dev: id })} className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm hover:border-edge aria-pressed:border-ink"><Device name={v.name} size={17} cutout="var(--color-surface)" />{v.name}</button>; })}
      </div>
      <section className="rounded-xl border border-line bg-surface p-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6"><h2 className="font-semibold">Sensors</h2><p className="flex flex-wrap gap-x-5 text-sm text-soft">{[['up', 'Up'], ['down', 'Failed'], ['warn', 'Over a limit'], ['dark', 'Not seen']].map(([t, x]) => <span key={t}><i className={`led led-${t} mr-2 inline-block`} />{x}</span>)}</p></div>
        <Lanes rows={lanes} from={from} to={to} left={window.innerWidth < 768 ? 110 : 280} right={8} label="State of each sensor over time" />
      </section>
      {closed ? <div className="mt-4"><Empty>Measurements are not part of a saved copy. Open the app to see them.</Empty></div> : (
        <div className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface px-5">
          {shown.flatMap((id) => {
            const v = get(id), name = m.d.sensors[id][0], parts = v && !('error' in v) ? cut(v) : [];
            if (parts.length) return parts.map((p, i) => <div key={id + p.unit + i} className="py-5"><Measured name={name} p={p} v={v as Values} fails={fails.get(id)!} from={from} to={to} /></div>);
            return [<div key={id} className="grid min-h-16 grid-cols-[200px_minmax(0,1fr)] items-center gap-x-4 py-5 max-md:grid-cols-1"><h2 className="font-semibold">{name}</h2>{v ? <p className="text-soft">{'error' in v ? v.error : 'No measurements in this period.'}</p> : <div className="wait grid h-40 place-items-center rounded-lg text-soft">Reading</div>}</div>];
          })}
        </div>)}
      {!closed && shown.length < sensors.length && <Button className="mt-4" onClick={() => setAll(dev.id)}>Show {plural(sensors.length - shown.length, 'more sensor')}</Button>}
      {read && waiting && <p className="mt-4 text-sm text-soft">PRTG only answers five graphs a minute. More are coming.</p>}
    </>
  );
}
