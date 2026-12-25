import { motion } from 'motion/react';
import { ArrowRight, Play, Square } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { headline, money, percent, span, type Dark, type Service } from './analysis.ts';
import { film, FailureMap, type MapHandle } from './map.tsx';
import { date, hover, Num, short, useApp, useWidth, when, type View } from './ui.tsx';

const WHERE = 'Where it failed';
/** One lane per service, with every interruption at its place in time. */
function Lanes({ services, dark, from, to, head, onScrub }: { services: Service[]; dark: Dark[]; from: number; to: number; head: React.RefObject<SVGLineElement | null>; onScrub: (t: number | null) => void }) {
  const [ref, w] = useWidth<HTMLDivElement>(), L = w < 520 ? 96 : 132, row = 30, H = services.length * row, X = (t: number) => L + (Math.max(t, from) - from) / (to - from) * (w - L);
  const steps = Math.max(2, Math.floor((w - L) / 110)), move = (e: React.PointerEvent) => { const b = ref.current!.getBoundingClientRect(); onScrub(from + Math.max(0, Math.min(1, (e.clientX - b.left - L) / (w - L))) * (to - from)); };
  return (
    <div ref={ref} className="min-w-0 flex-1 cursor-ew-resize touch-none select-none" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={(e) => { if (e.buttons) move(e); }} onPointerUp={() => onScrub(null)}>
      {w > 0 && (
        <svg width={w} height={H + 20} role="img" aria-label="Interruptions of each service over time">
          {services.map((s, i) => {
            const y = i * row, name = s.name.length > L / 7.2 ? s.name.slice(0, Math.floor(L / 7.2) - 1) + '…' : s.name;
            return (
              <g key={s.name}>
                <text x={0} y={y + 19} fontSize={13.5} fill="var(--color-soft)">{name}</text>
                <rect x={L} y={y + 5} width={w - L} height={20} rx={3} fill="var(--color-raised)" />
                {dark.filter((d) => d.groups.includes(s.name)).map((d, j) => <rect key={'d' + j} x={X(d.t)} y={y + 5} width={Math.max(2, X(d.end) - X(d.t))} height={20} fill="var(--color-dark)" fillOpacity={0.45} {...hover(`${s.name}\nNot seen by PRTG for ${span(d.end - d.t)}\n${when(d.t)}`)} />)}
                {s.down.map((d, j) => <rect key={j} x={Math.min(w - 2, X(d[0]))} y={y + 5} width={Math.max(2.5, X(d[1]) - X(d[0]))} height={20} fill="var(--color-down)" {...hover(`${s.name}\nInterrupted for ${span(d[1] - d[0])}\n${when(d[0])}`)} />)}
              </g>
            );
          })}
          {Array.from({ length: steps }, (_, i) => { const t = from + (to - from) * i / steps; return <text key={i} x={X(t)} y={H + 15} fontSize={12.5} fill="var(--color-soft)">{short(t)}</text>; })}
          <line ref={head} y1={0} y2={H} stroke="#fff" strokeWidth={2} visibility="hidden" />
        </svg>
      )}
    </div>
  );
}
function Fact({ value, label, tone = '', to }: { value: ReactNode; label: ReactNode; tone?: string; to: View }) {
  const { go } = useApp();
  return <button type="button" onClick={() => go({ view: to })} className="group border-line px-6 text-left not-first:border-l first:pl-0 max-lg:odd:border-l-0 max-lg:odd:pl-0 max-lg:mb-5"><span className={`num block text-[34px] leading-tight ${tone}`}>{value}</span><span className="text-soft group-hover:text-ink">{label}</span></button>;
}
export function Overview() {
  const { m, a, go, settings, days } = useApp(), map = useRef<MapHandle>(null), head = useRef<SVGLineElement>(null), stamp = useRef<HTMLDivElement>(null), stop = useRef<(() => void) | null>(null), [playing, setPlaying] = useState(false);
  const now = m.d.now, active = a.services.filter((s) => s.window > 0), known = active.filter((s) => s.known), hit = known.filter((s) => s.ok).length, dim = active.length - known.length, down = a.openNow.length;
  const at = useCallback((t: number | null) => {
    const n = map.current?.at(t) ?? 0, l = head.current, box = l?.ownerSVGElement;
    if (stamp.current) { stamp.current.innerHTML = t === null ? WHERE : `<span>${date(t)}</span><span class="text-down">${n.toLocaleString('en')} failures</span>`; }
    if (l && box) { const W = box.clientWidth, L = W < 520 ? 96 : 132; l.setAttribute('visibility', t === null ? 'hidden' : 'visible'); if (t !== null) { const x = String(L + (t - a.from) / (now - a.from) * (W - L)); l.setAttribute('x1', x); l.setAttribute('x2', x); } }
  }, [a, now]);
  const end = useCallback(() => { stop.current?.(); stop.current = null; setPlaying(false); at(null); }, [at]);
  useEffect(() => end, [end]);
  const play = () => { if (playing) { end(); return; } setPlaying(true); stop.current = film(a.from, now, 15000, at, end); };
  return (
    <>
      <h1 className="wide max-w-[22ch] text-[clamp(32px,3.3vw,52px)] leading-[1.04]">{headline(a)}</h1>
      <div className="mt-7 grid grid-cols-4 max-lg:grid-cols-2">
        <Fact to="services" value={a.cost !== null ? <Num value={a.cost} show={(n) => money(n, settings.currency)} /> : <Num value={a.lost} show={span} />} label={a.cost !== null ? `lost in ${span(a.lost)} of interruptions` : 'of interrupted services'} />
        <Fact to="services" value={known.length ? `${hit} of ${known.length}` : 'Unknown'} tone={!known.length ? 'text-dark' : hit < known.length ? 'text-warn' : 'text-up'} label={<>services on target{dim > 0 && <span className="block text-dark">{dim} more not watched enough</span>}</>} />
        <Fact to="log" value={<Num value={down} show={(n) => String(Math.round(n))} />} tone={down ? 'text-down' : 'text-up'} label={down === 1 ? 'sensor down now' : 'sensors down now'} />
        <Fact to="gaps" value={<Num value={a.seen} show={percent} />} tone={a.seen < 0.99 ? 'text-dark' : ''} label="of the time seen by PRTG" />
      </div>
      <div className="mt-8 grid grid-cols-[minmax(0,1fr)_minmax(360px,440px)] gap-x-10 gap-y-8 max-xl:grid-cols-1">
        <div className="min-w-0">
          <div className="overflow-hidden rounded-t-2xl bg-surface">
            <div ref={stamp} className="wide flex h-13 items-center gap-x-4 px-5 pt-2 text-xl whitespace-nowrap">{WHERE}</div>
            <FailureMap m={m} list={a.failures} onPick={(dev) => go({ view: 'log', dev })} handle={(h) => { map.current = h; }} className="h-[clamp(320px,37vh,520px)]" />
          </div>
          <div className="flex items-center gap-5 rounded-b-2xl border-t border-line bg-surface px-5 pt-4 pb-3">
            <button type="button" onClick={play} aria-label={playing ? 'Stop' : 'Play the period'} className="grid size-13 flex-none place-items-center rounded-full bg-ink text-bg transition-transform hover:scale-105">{playing ? <Square size={18} fill="currentColor" /> : <Play size={20} fill="currentColor" className="ml-0.5" />}</button>
            <Lanes services={active.slice(0, 7)} dark={a.dark} from={a.from} to={now} head={head} onScrub={(t) => { if (playing) end(); at(t); }} />
          </div>
          <p className="mt-3 flex flex-wrap gap-x-5 text-sm text-soft"><span><i className="mr-2 inline-block size-2.5 rounded-full bg-down" />Failures, or service interrupted</span><span><i className="mr-2 inline-block size-2.5 rounded-full bg-dark" />Not seen by PRTG</span></p>
        </div>
        <div>
          <h2 className="wide text-xl">Do these first</h2>
          <ul className="mt-2">
            {a.findings.slice(0, 6).map((f, i) => (
              <motion.li key={f.key + days} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05, duration: 0.3 }} className="border-b border-line last:border-0">
                <button type="button" onClick={() => go(f.go as any)} className="group grid w-full grid-cols-[1fr_auto] gap-x-5 py-4 text-left">
                  <span><span className="font-semibold group-hover:underline group-hover:underline-offset-4">{f.title}</span><span className="mt-0.5 block text-soft">{f.text}</span></span>
                  <span className="max-w-28 text-right"><span className={`num block text-2xl leading-tight ${f.tone === 'red' ? 'text-down' : f.tone === 'amber' ? 'text-warn' : 'text-dark'}`}>{f.impact}</span><span className="text-sm text-soft">{f.unit}</span></span>
                </button>
              </motion.li>
            ))}
          </ul>
          {!a.findings.length && <p className="mt-4 text-soft">Nothing needs you in this period.</p>}
          {a.causes.length > 0 && <button type="button" onClick={() => go({ view: 'causes' })} className="mt-3 inline-flex items-center gap-2 font-medium hover:underline hover:underline-offset-4">See all causes <ArrowRight size={17} /></button>}
        </div>
      </div>
    </>
  );
}
