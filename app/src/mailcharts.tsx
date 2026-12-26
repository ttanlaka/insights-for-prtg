import { useMemo } from 'react';
import { Device } from './devices.tsx';
import { plural } from './analysis.ts';
import { evidence, length, wait, type Alarm, type Result, type Rule } from './noise.ts';
import { date, hover, short, useWidth, when } from './ui.tsx';

const nice = (max: number) => { const u = 10 ** Math.floor(Math.log10(Math.max(1, max))); return Math.max(1, [0.2, 0.5, 1, 2].map((f) => f * u).find((s) => max / s <= 4) ?? u * 5); };

/** A long period is shown in weeks. */
export const perWeek = (r: Result) => r.to - r.from > 100 * 86400;
/** Emails per day or week. Red would still arrive, grey would not. */
export function Days({ r, clock }: { r: Result; clock: number | null }) {
  const [ref, w] = useWidth<HTMLDivElement>(), H = 176, L = 34, B = 22, size = perWeek(r) ? 7 : 1;
  const days = useMemo(() => {
    const out: { t: number; sent: number; quiet: number }[] = [], at = new Map<string, number>(), key = (t: number) => new Date(t * 1000).toDateString(), d = new Date(r.from * 1000); d.setHours(0, 0, 0, 0);
    for (let i = 0; +d / 1000 <= r.to; d.setDate(d.getDate() + 1), i++) { if (i % size === 0) out.push({ t: +d, sent: 0, quiet: 0 }); at.set(d.toDateString(), out.length - 1); }
    for (const a of r.alarms) { const x = out[at.get(key(a.start))!]; if (x) a.by ? x.quiet++ : x.sent++; } return out;
  }, [r]);
  const max = Math.max(1, ...days.map((d) => d.sent + d.quiet)), step = nice(max), top = Math.ceil(max / step) * step, slot = (w - L) / days.length, bar = Math.min(34, slot * 0.74), Y = (v: number) => 6 + (1 - v / top) * (H - B - 6), every = Math.ceil(days.length / Math.max(3, w / 90));
  return (
    <div ref={ref}>{w > 0 && <svg width={w} height={H} role="img" aria-label="Alarm emails over time, split into still sent and stopped">
      {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => <g key={i}><line x1={L} x2={w} y1={Y(i * step)} y2={Y(i * step)} stroke="var(--color-line)" /><text x={L - 9} y={Y(i * step) + 4} textAnchor="end" fontSize={12} fill="var(--color-soft)">{i * step}</text></g>)}
      {days.map((d, i) => { const x = L + i * slot + (slot - bar) / 2, on = clock === null || d.t / 1000 <= clock; return (
        <g key={d.t} opacity={on ? 1 : 0.15}>
          {d.quiet > 0 && <rect x={x} y={Y(d.sent + d.quiet)} width={bar} height={Y(d.sent) - Y(d.sent + d.quiet) - (d.sent ? 1.5 : 0)} rx={1.5} fill="var(--color-mute)" />}{d.sent > 0 && <rect x={x} y={Y(d.sent)} width={bar} height={Y(0) - Y(d.sent)} rx={1.5} fill="var(--color-down)" />}
          {i % every === 0 && x + bar / 2 < w - 20 && <text x={x + bar / 2} y={H - 4} textAnchor="middle" fontSize={12} fill="var(--color-soft)">{short(d.t)}</text>}
          <rect x={L + i * slot} y={0} width={slot} height={H - B} fill="transparent" {...hover(`${size > 1 ? 'Week from ' : ''}${date(d.t)}\n${plural(d.sent, 'email')} still sent\n${plural(d.quiet, 'email')} stopped`)} />
        </g>); })}
    </svg>}</div>
  );
}

/** How the number of emails falls when PRTG waits longer. */
export function Waiting({ steps, now, before, after, onPick }: { steps: number[]; now: number; before: number[]; after: number[]; onPick: (s: number) => void }) {
  const [ref, w] = useWidth<HTMLDivElement>(), H = 230, B = 24, max = Math.max(1, ...before), X = (i: number) => 11 + i / (steps.length - 1) * (w - 22), Y = (v: number) => 20 + (1 - v / max) * (H - B - 24), at = steps.indexOf(now), few = w < 460;
  const line = (l: number[]) => 'M' + l.map((v, i) => `${X(i)} ${Y(v)}`).join('L');
  return (
    <div ref={ref}>
      {w > 0 && <svg width={w} height={H} role="img" aria-label="Emails for each waiting time, without fixes and with the chosen ones">
        <line x1={0} x2={w} y1={Y(0)} y2={Y(0)} stroke="var(--color-line)" /><line x1={X(at)} x2={X(at)} y1={0} y2={Y(0)} stroke="var(--color-ink)" strokeOpacity={0.55} />
        <path d={`${line(before)}L${X(steps.length - 1)} ${Y(0)}L${X(0)} ${Y(0)}Z`} fill="var(--color-mute)" fillOpacity={0.16} /><path d={line(before)} fill="none" stroke="var(--color-mute)" strokeWidth={2} /><path d={line(after)} fill="none" stroke="var(--color-down)" strokeWidth={2} />
        {steps.map((s, i) => <g key={s} className="cursor-pointer" onClick={() => onPick(s)} {...hover(`${i ? 'Wait ' : ''}${i ? wait(s) : 'No wait'}\n${plural(before[i], 'email')} without fixes\n${plural(after[i], 'email')} with the chosen fixes`)}>
          <rect x={X(i) - w / steps.length / 2} y={0} width={w / steps.length} height={H} fill="transparent" />
          {[[before[i], 'mute'], [after[i], 'down']].map(([v, c]) => <circle key={c} cx={X(i)} cy={Y(v as number)} r={i === at ? 5.5 : 3} fill={`var(--color-${c})`} stroke="var(--color-bg)" strokeWidth={i === at ? 2 : 0} />)}
          {(!few || i % 2 === 0) && <text x={X(i)} y={H - 5} textAnchor={i ? (i === steps.length - 1 ? 'end' : 'middle') : 'start'} dx={i === steps.length - 1 ? 11 : i ? 0 : -11} fontSize={12} fill={i === at ? 'var(--color-ink)' : 'var(--color-soft)'}>{s < 60 ? `${s} s` : s < 3600 ? `${s / 60} min` : `${s / 3600} h`}</text>}
        </g>)}
        <text x={X(steps.length - 1) + 11} y={Y(Math.max(before.at(-1)!, before.at(-2)!)) - 11} textAnchor="end" fontSize={12.5} fill="var(--color-soft)">Without fixes</text>
      </svg>}
      <input type="range" className="mt-1 block w-full accent-ink" min={0} max={steps.length - 1} value={at} aria-label="Waiting time" aria-valuetext={wait(now)} onChange={(e) => onPick(steps[+e.target.value])} />
    </div>
  );
}

/** The proof for one dependency: a column for every time the master failed, a row for every device. */
export function Proof({ r, rule }: { r: Result; rule: Rule }) {
  const [ref, w] = useWidth<HTMLDivElement>(), e = useMemo(() => evidence(r, rule), [r, rule]), L = Math.min(150, w * 0.36), cell = Math.min(24, (w - L) / Math.max(1, e.length)), row = 26, rows = [rule.master!, ...rule.members!].slice(0, 26), cut = (s: string) => (s.length > L / 7.4 ? s.slice(0, Math.floor(L / 7.4) - 1) + '…' : s);
  return (
    <div ref={ref}>{w > 0 && <svg width={w} height={rows.length * row + 22} role="img" aria-label={`${plural(e.length, 'failure')} of ${r.devices.get(rule.master!)}, and which devices failed with it`}>
      {rows.map((d, y) => <g key={d}><text x={0} y={y * row + 16} fontSize={13.5} fontWeight={y ? 400 : 650} fill={y ? 'var(--color-soft)' : 'var(--color-ink)'}>{cut(r.devices.get(d)!)}</text>
        {e.map((x, i) => { const off = y ? x.after[y - 1] : 0, hit = off !== null; return <rect key={i} x={L + i * cell} y={y * row + 2} width={Math.max(1.5, cell - 2)} height={row - 5} rx={2} fill={!hit ? 'transparent' : y ? 'var(--color-mute)' : 'var(--color-down)'} stroke={hit ? 'none' : 'var(--color-line)'} {...hover(`${when(x.t * 1000)}\n${y ? (hit ? `${r.devices.get(d)} failed ${Math.abs(off) < 1 ? 'at the same moment' : `${length(Math.abs(off))} ${off < 0 ? 'earlier' : 'later'}`}` : `${r.devices.get(d)} stayed up`) : `${r.devices.get(d)} was down for ${x.end === Infinity ? 'the rest of the period' : length(x.end - x.t)}`}`)} />; })}</g>)}
      {e.length > 0 && <><text x={L} y={rows.length * row + 16} fontSize={12} fill="var(--color-soft)">{short(e[0].t * 1000)}</text>{e.length * cell > 110 && <text x={L + e.length * cell} y={rows.length * row + 16} textAnchor="end" fontSize={12} fill="var(--color-soft)">{short(e.at(-1)!.t * 1000)}</text>}</>}
    </svg>}</div>
  );
}

/** The sensors that send most emails. One small block per email. */
export function Loudest({ r }: { r: Result }) {
  const list = useMemo(() => { const m = new Map<number, Alarm[]>(); for (const a of r.alarms) m.get(a.id)?.push(a) ?? m.set(a.id, [a]); return [...m].map(([id, l]) => ({ id, all: l.length, sent: l.filter((a) => !a.by).length })).sort((a, b) => b.all - a.all).slice(0, 8); }, [r]), max = list[0]?.all ?? 1;
  return (
    <ul>{list.map((x) => { const s = r.sensors.get(x.id)!; return (
      <li key={x.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_84px] items-center gap-4 border-b border-line py-2.5" {...hover(`${s.name} on ${r.devices.get(s.dev)}\n${plural(x.all, 'email')} without fixes\n${plural(x.sent, 'email')} with the chosen fixes`)}>
        <span className="truncate"><Device name={r.devices.get(s.dev)!} className="mr-2.5 align-[-4px]" /><b className="font-semibold">{r.devices.get(s.dev)}</b> <span className="text-soft">{s.name}</span></span>
        <span className="relative h-2.5"><span className="absolute inset-y-0 left-0 rounded-xs bg-mute" style={{ width: `${x.all / max * 100}%` }} /><span className="absolute inset-y-0 left-0 rounded-xs bg-down transition-[width] duration-500" style={{ width: `${x.sent / max * 100}%` }} /></span>
        <span className="num text-right">{x.sent} <span className="text-soft">of {x.all}</span></span>
      </li>); })}</ul>
  );
}
