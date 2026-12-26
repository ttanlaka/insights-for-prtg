import { Play, Square } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AtOnce, Lasting, Rhythm } from './charts.tsx';
import { Field, fieldHeight, type FieldHandle } from './field.tsx';
import { film, FailureMap, type MapHandle } from './map.tsx';
import { date, Head, Info, useApp } from './ui.tsx';

const Key = ({ color, children }: { color: string; children: ReactNode }) => <span className="whitespace-nowrap"><i className={`mr-2 inline-block h-3 w-1 ${color} align-[-1px]`} />{children}</span>;

const HOW = [
  ['Failure', 'From Down to the next Up of the same sensor.'],
  ['Failed together', 'Started within two minutes of each other. A line needs two such cases, and a quarter of the failures of the quieter device.'],
  ['Cause', 'Failures with the same root: group, device or sensor.'],
  ['Interrupted service', 'A service is a PRTG group. It is interrupted while one of its devices is down.'],
  ['Forecast', 'The middle trend of the last 60 days, with a 95 % range.'],
  ['Seen by PRTG', 'Time without the state Unknown. Below 90 %, a service gets no verdict.'],
];
export function Timeline() {
  const { m, a, go, nav, setRange, theme } = useApp(), map = useRef<MapHandle>(null), field = useRef<FieldHandle>(null), stamp = useRef<HTMLSpanElement>(null), stop = useRef<(() => void) | null>(null), [playing, setPlaying] = useState(false);
  const at = useCallback((t: number | null) => { const n = map.current?.at(t) ?? 0; field.current?.at(t); if (stamp.current) stamp.current.textContent = t === null ? '' : `${date(t)}, ${n.toLocaleString('en')} failures`; }, []);
  const end = useCallback(() => { stop.current?.(); stop.current = null; setPlaying(false); at(null); }, [at]);
  useEffect(() => end, [end, a]);
  const play = () => { if (playing) { end(); return; } setPlaying(true); stop.current = film(a.from, a.to, 16000, at, end); };
  return (
    <>
      <Head title="Every failure on one page" info={'Every mark is one failure. Marks in one column failed together.\nDrag across it to zoom in.'} />
      <section aria-label="All failures over time">
        <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2">
          <button type="button" onClick={play} className="inline-flex items-center gap-2 rounded-full bg-ink py-1.5 pr-4 pl-3.5 font-medium text-bg transition-opacity hover:opacity-85">{playing ? <Square size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}{playing ? 'Stop' : 'Play the period'}</button>
          <span ref={stamp} className="num text-lg empty:hidden" />
          <p className="ml-auto flex flex-wrap gap-x-5 text-sm text-soft"><Key color="bg-down">Failed</Key><Key color="bg-warn">Over a limit</Key><Key color="bg-dark/60">Not seen</Key></p>
        </div>
        <div className="mb-3 max-md:hidden"><AtOnce left={248} /></div>
        <Field m={m} from={a.from} to={a.to} theme={theme} onZoom={setRange} onPick={(failure) => go({ ...nav, failure })} handle={(h) => { field.current = h; }} style={{ height: fieldHeight(m) }} />
      </section>

      <div className="mt-14 grid grid-cols-[minmax(0,7fr)_minmax(0,5fr)] gap-x-14 gap-y-12 max-xl:grid-cols-1">
        <section className="col-span-full">
          <h2 className="wide text-xl">What fails together<Info text="Lines join devices that keep failing within two minutes of each other." /></h2>
          <FailureMap m={m} list={a.failures} onPick={(dev) => go({ view: 'log', dev })} handle={(h) => { map.current = h; }} className="mt-3 h-[clamp(380px,54vh,600px)]" />
        </section>
        <Rhythm list={a.failures} />
        <Lasting list={a.failures} />
      </div>
      <details className="group mt-14 border-t border-line pt-4">
        <summary className="cursor-pointer font-medium marker:text-soft">How this is counted</summary>
        <dl className="mt-4 grid gap-x-14 gap-y-5 pb-4 md:grid-cols-2 xl:grid-cols-3">{HOW.map(([t, x]) => <div key={t}><dt className="font-semibold">{t}</dt><dd className="mt-0.5 text-soft">{x}</dd></div>)}</dl>
      </details>
    </>
  );
}
