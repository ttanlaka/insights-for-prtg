import { useMemo, useState } from 'react';
import { DAY, HOUR, lasting, median, MIN, plural, rhythm, span, type Cause, type Failure } from './analysis.ts';
import { hover, tip, useWidth } from './ui.tsx';

const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], hour = (h: number) => `${h % 24}:00`;

/** When in the week failures start. */
export function Rhythm({ list }: { list: Failure[] }) {
  const [ref, w] = useWidth<HTMLDivElement>(), g = useMemo(() => rhythm(list), [list]), max = Math.max(1, ...g.flat()), L = 40, row = 27, cell = (w - L) / 24;
  const hours = Array.from({ length: 24 }, (_, h) => g.reduce((s, d) => s + d[h], 0)), top = hours.indexOf(Math.max(...hours));
  return (
    <div>
      <h2 className="wide text-xl">When failures start</h2>
      <p className="mt-1 text-soft">{list.length ? <>The busiest hour is {hour(top)} to {hour(top + 1)}, with {plural(hours[top], 'failure')}.</> : 'Nothing failed in this period.'}</p>
      <div ref={ref} className="mt-4">{w > 0 && <svg width={w} height={7 * row + 22} role="img" aria-label="Failures by hour and weekday">
        {g.map((d, y) => <g key={y}><text x={0} y={y * row + 17} fontSize={12.5} fill="var(--color-soft)">{WEEK[y].slice(0, 3)}</text>{d.map((n, h) => <rect key={h} x={L + h * cell} y={y * row} width={Math.max(1, cell - 2)} height={row - 2} rx={2} fill={n ? 'var(--color-down)' : 'var(--color-raised)'} fillOpacity={n ? 0.16 + 0.84 * Math.sqrt(n / max) : 0.6} {...hover(`${WEEK[y]}, ${hour(h)} to ${hour(h + 1)}\n${n ? plural(n, 'failure') : 'No failures'}`)} />)}</g>)}
        {[0, 6, 12, 18].map((h) => <text key={h} x={L + h * cell} y={7 * row + 15} fontSize={12.5} fill="var(--color-soft)">{hour(h)}</text>)}
      </svg>}</div>
    </div>
  );
}

const MARKS: [number, string][] = [[MIN, '1 min'], [5 * MIN, '5 min'], [30 * MIN, '30 min'], [2 * HOUR, '2 h'], [8 * HOUR, '8 h'], [DAY, '1 day'], [7 * DAY, '1 week']];
/** How many failures are still open after a given time. */
export function Lasting({ list }: { list: Failure[] }) {
  const [ref, w] = useWidth<HTMLDivElement>(), len = useMemo(() => list.filter((f) => f.end !== null).map((f) => f.len).sort((a, b) => a - b), [list]), [at, setAt] = useState<number | null>(null), H = 211, B = 22, half = median(len);
  const lo = Math.log(MIN), hi = Math.log(Math.max(DAY, Math.min(30 * DAY, len.at(-1) ?? DAY))), X = (ms: number) => (Math.log(Math.max(MIN, ms)) - lo) / (hi - lo) * w, inv = (x: number) => Math.exp(lo + x / w * (hi - lo)), Y = (s: number) => 4 + (1 - s) * (H - B - 4);
  const line = w ? Array.from({ length: Math.ceil(w / 2) + 1 }, (_, i) => `${i * 2} ${Y(lasting(len, inv(i * 2))).toFixed(1)}`).join('L') : '';
  return (
    <div>
      <h2 className="wide text-xl">How long failures last</h2>
      <p className="mt-1 text-soft">{len.length ? <>Half are over after {span(half)}. {Math.round(lasting(len, 2 * HOUR) * 100)} % need more than 2 hours.</> : 'No failure has ended in this period.'}</p>
      <div ref={ref} className="mt-4">{w > 0 && len.length > 0 && <svg width={w} height={H} role="img" aria-label={`Share of failures still down over time. Half are over after ${span(half)}.`} onPointerMove={(e) => { const x = Math.max(0, Math.min(w, e.clientX - e.currentTarget.getBoundingClientRect().left)); setAt(x); tip(e, `After ${span(inv(x))}\n${Math.round(lasting(len, inv(x)) * 100)} % are still down`); }} onPointerLeave={() => { setAt(null); tip(); }}>
        {[0, 0.5, 1].map((s) => <g key={s}><line x1={0} x2={w} y1={Y(s)} y2={Y(s)} stroke="var(--color-line)" />{s > 0 && <text x={w} y={Y(s) + 15} textAnchor="end" fontSize={12.5} fill="var(--color-soft)">{s * 100} % still down</text>}</g>)}
        <path d={`M0 ${Y(0)}L${line}L${w} ${Y(0)}Z`} fill="var(--color-down)" fillOpacity={0.14} /><path d={'M' + line} fill="none" stroke="var(--color-down)" strokeWidth={2} strokeLinejoin="round" />
        <circle cx={X(half)} cy={Y(lasting(len, half))} r={4.5} fill="var(--color-down)" stroke="var(--color-bg)" strokeWidth={2} />
        {at !== null && <><line x1={at} x2={at} y1={0} y2={H - B} stroke="var(--color-ink)" strokeOpacity={0.6} /><circle cx={at} cy={Y(lasting(len, inv(at)))} r={4} fill="var(--color-ink)" /></>}
        {MARKS.filter(([t]) => X(t) < w - 30).map(([t, s], i, l) => (w > 420 || i % 2 === 0 || l.length < 5) && <text key={t} x={X(t)} y={H - 5} fontSize={12.5} textAnchor={i ? 'middle' : 'start'} fill="var(--color-soft)">{s}</text>)}
      </svg>}</div>
    </div>
  );
}

/** How few causes create most alarms. Every bar is one cause. */
export function Pareto({ causes }: { causes: Cause[] }) {
  const [ref, w] = useWidth<HTMLDivElement>(), list = useMemo(() => causes.slice().sort((a, b) => b.list.length - a.list.length), [causes]), all = list.reduce((s, c) => s + c.list.length, 0), H = 132;
  let sum = 0; const run = list.map((c) => (sum += c.list.length) / all), most = run.findIndex((x) => x >= 0.8) + 1, few = list.slice(0, Math.max(40, most)), rest = list.length - few.length, bw = Math.min(26, (w - (rest ? 150 : 0)) / Math.max(1, few.length)), end = bw * few.length, max = list[0]?.list.length ?? 1;
  if (list.length < 5) return null;
  return (
    <div ref={ref} className="mb-9">
      <p className="mb-3"><b className="font-semibold">{most} of {list.length} causes create 80 % of all alarms.</b> <span className="text-soft">Each bar is one cause, the line adds them up.</span></p>
      {w > 0 && <svg width={w} height={H} role="img" aria-label={`${most} of ${list.length} causes create 80 percent of all alarms`}>
        <rect x={0} y={0} width={most * bw} height={H} fill="var(--color-raised)" fillOpacity={0.7} />
        {few.map((c, i) => <rect key={c.key} x={i * bw} y={H - Math.max(2, c.list.length / max * (H - 8))} width={Math.max(1, bw - (bw > 5 ? 2 : 0.6))} height={Math.max(2, c.list.length / max * (H - 8))} fill="var(--color-down)" fillOpacity={i < most ? 0.95 : 0.4} />)}
        <path d={'M' + run.slice(0, few.length).map((x, i) => `${(i + 0.5) * bw} ${4 + (1 - x) * (H - 8)}`).join('L')} fill="none" stroke="var(--color-ink)" strokeWidth={1.75} />
        {rest > 0 && <><text x={end + 12} y={18} fontSize={12.5} fill="var(--color-soft)">{Math.floor(run[few.length - 1] * 100)} % so far</text><text x={end + 12} y={H - 4} fontSize={12.5} fill="var(--color-soft)">and {rest} smaller causes</text></>}
        {few.map((c, i) => <rect key={c.key} x={i * bw} y={0} width={bw} height={H} fill="transparent" {...hover(`${c.title}\n${plural(c.list.length, 'alarm')}\nThe first ${i + 1} make ${Math.round(run[i] * 100)} %`)} />)}
      </svg>}
    </div>
  );
}
