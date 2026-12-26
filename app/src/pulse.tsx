// The big picture: alarms and services on one time axis, and the whole year day by day.
import { Activity, CalendarDays } from 'lucide-react';
import { useMemo } from 'react';
import { DAY, percent, plural, siteOf, span, type Failure } from './analysis.ts';
import { floor, Lanes, Plot, Swatch, type Graph, type Lane } from './plot.tsx';
import { count, shares, slots } from './trend.ts';
import { date, hover, useApp, useWidth, when } from './ui.tsx';

const whole = (v: number) => Math.round(v).toLocaleString('en');
/** Alarms as bars, split into real failures and crossed limits. */
export function useAlarms(list: Failure[], most: number): Graph {
  const { a } = useApp();
  return useMemo(() => {
    const s = slots(a.from, a.to, most);
    return { x: s.at, step: s.step, from: a.from, to: a.to, lines: [
      { name: 'Failed', color: 'down', kind: 'bars', values: count(s, list.filter((f) => f.why.id !== 'limit').map((f) => f.t)) }, { name: 'Crossed a limit', color: 'warn', kind: 'bars', values: count(s, list.filter((f) => f.why.id === 'limit').map((f) => f.t)) },
    ] };
  }, [list, a.from, a.to, most]);
}

export function Pulse() {
  const { m, a, setRange, go } = useApp(), [ref, w] = useWidth<HTMLDivElement>(), L = w < 700 ? 96 : 138, R = 70, most = w < 700 ? 40 : 95, data = useAlarms(a.failures, most);
  const rows = useMemo<Lane[]>(() => {
    const s = slots(a.from, a.to, most);
    return a.services.filter((x) => x.window > 0).slice(0, 8).map((x) => {
      const ids = new Set(x.counted.flatMap((v) => v.sensors)), blind = shares(s, m.blind.filter((b) => ids.has(b.id)).map((b) => [b.t, b.end])), lost = shares(s, x.down), since = m.since.get(siteOf(x.devices[0].id)) ?? m.oldest;
      return { name: x.name, right: x.known ? percent(x.share) : 'unknown', onClick: () => go({ view: 'services', service: x.name }), parts: s.at.flatMap((t, i) => {
        const end = Math.min(a.to, t + s.step); if (end <= Math.max(since, a.from)) return [];
        const gone = blind[i] / Math.max(1, ids.size), label = s.step >= DAY ? `${date(t)}${s.step > DAY ? `, ${Math.round(s.step / DAY)} days` : ''}` : when(t), dark = gone > 0.25 && !lost[i];
        return [{ t, end, tone: lost[i] ? 'down' : dark ? 'dark' : 'up', strength: lost[i] ? 0.5 + 0.5 * Math.sqrt(Math.min(1, lost[i] / Math.min(s.step, DAY) * 3)) : dark ? 0.75 : 0.5, text: `${x.name}\n${label}\n${lost[i] ? `Interrupted for ${span(lost[i])}` : dark ? 'Partly not seen by PRTG' : 'No interruption'}` }];
      }) };
    });
  }, [m, a, most, go]);
  return (
    <section className="h-full rounded-xl border border-line bg-surface p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-1"><h2 className="flex items-center gap-2.5 font-semibold"><Activity size={18} className="flex-none text-soft" />Alarms and services</h2></div>
      <div ref={ref}>{w > 0 && <><Plot data={data} show={whole} label={`${plural(a.failures.length, 'alarm')} over time`} height={226} left={L} right={R} onZoom={setRange} />
        <div className="mt-4"><Lanes rows={rows} from={a.from} to={a.to} left={L} right={R} gap={1.5} label="Services over time" /></div></>}</div>
      <p className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-soft">{([['up', 'Running'], ['down', 'Interrupted'], ['dark', 'Not seen']] as const).map(([color, t]) => <span key={t} className="inline-flex items-center gap-2"><Swatch line={{ color, kind: 'bars' }} />{t}</span>)}</p>
    </section>
  );
}

/** Every day of the last year as one square. */
export function Year() {
  const { m, a, setRange, go } = useApp(), [ref, w] = useWidth<HTMLDivElement>();
  const y = useMemo(() => {
    const days: { t: number; n: number }[] = [], d = new Date(m.d.now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - 364); while (+d <= m.d.now) { days.push({ t: +d, n: 0 }); d.setDate(d.getDate() + 1); }
    const at = days.map((x) => x.t); for (const f of m.failures) { const i = floor(at, f.t); if (i >= 0) days[i].n++; }
    const known = days.filter((x) => x.t + DAY > m.oldest); let run = 0, best = 0; for (const x of known) { run = x.n ? 0 : run + 1; best = Math.max(best, run); }
    return { days, known, best, calm: known.filter((x) => !x.n).length, worst: known.reduce((p, x) => (x.n > p.n ? x : p), known[0] ?? days[0]) };
  }, [m]);
  const lead = (new Date(y.days[0].t).getDay() + 6) % 7, weeks = Math.ceil((lead + y.days.length) / 7), L = 34, c = Math.min(22, (w - L) / weeks), H = 7 * c + 20, open = (t: number) => { setRange([t, Math.min(m.d.now, t + DAY)]); go({ view: 'timeline' }); };
  const facts: [string, string, (() => void)?][] = [[`${y.calm} of ${y.known.length}`, 'days without an alarm'], [plural(y.best, 'day'), 'longest quiet time'], [date(y.worst.t), `worst day, ${plural(y.worst.n, 'alarm')}`, () => open(y.worst.t)]];
  return (
    <section className="h-full rounded-xl border border-line bg-surface p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-1"><h2 className="flex items-center gap-2.5 font-semibold"><CalendarDays size={18} className="flex-none text-soft" />The year, day by day</h2><p className="flex items-center gap-1.5 text-sm text-soft">Quiet{[0, 0.3, 0.5, 0.75, 1].map((o) => <i key={o} className="inline-block size-3 rounded-[3px]" style={{ background: o ? 'var(--color-down)' : 'var(--color-raised)', opacity: o || 1 }} />)}Busy</p></div>
      <div className="flex flex-wrap items-center gap-x-10 gap-y-5"><div ref={ref} className="min-w-0 flex-1 basis-[560px] max-sm:basis-full">{w > 0 && <svg width={w} height={H} role="group" aria-label="Alarms for every day of the last year. Click a day to open it.">
        {['Mon', 'Wed', 'Fri'].map((t, i) => c > 8 && <text key={t} x={0} y={20 + (i * 2 + 0.72) * c} fontSize={12} fill="var(--color-soft)">{t}</text>)}
        {y.days.map((x, i) => { const p = lead + i, col = Math.floor(p / 7), d = new Date(x.t), old = x.t + DAY <= m.oldest, on = x.t + DAY > a.from && x.t < a.to; return (
          <g key={x.t}>{d.getDate() === 1 && col < weeks - 1 && <text x={L + col * c} y={12} fontSize={12} fill="var(--color-soft)">{d.toLocaleString('en-GB', { month: 'short' })}</text>}
            <rect x={L + col * c} y={20 + (p % 7) * c} width={Math.max(1, c - Math.min(3, c * 0.2))} height={Math.max(1, c - Math.min(3, c * 0.2))} rx={Math.min(3, c * 0.2)} className={old ? '' : 'day pop'} style={{ animationDelay: `${col * 14}ms` }} fill={old ? 'none' : x.n ? 'var(--color-down)' : 'var(--color-raised)'} stroke={old ? 'var(--color-line)' : 'none'} fillOpacity={(x.n ? 0.28 + 0.72 * Math.sqrt(Math.min(1, x.n / Math.max(4, y.worst.n * 0.5))) : 1)} opacity={on ? 1 : 0.35} onClick={old ? undefined : () => open(x.t)} {...hover(`${date(x.t)}\n${old ? 'Before the first record' : x.n ? plural(x.n, 'alarm') : 'No alarm'}`)} /></g>); })}
      </svg>}</div>
        <dl className="flex flex-wrap gap-x-9 gap-y-4 xl:w-48 xl:flex-col">{facts.map(([v, t, run]) => <div key={t} className="flex flex-col-reverse"><dt className="text-sm text-soft">{t}</dt><dd className="num text-xl">{run ? <button type="button" onClick={run} className="underline decoration-edge underline-offset-4 hover:decoration-ink">{v}</button> : v}</dd></div>)}</dl></div>
    </section>
  );
}
