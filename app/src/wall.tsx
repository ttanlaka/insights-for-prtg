// Every device as a small tile with its picture and its state right now.
import { useMemo } from 'react';
import { countBy, plural, type Model } from './analysis.ts';
import { Device } from './devices.tsx';
import { hover, useApp } from './ui.tsx';

type State = 'down' | 'warn' | 'dark' | 'up';
const WORDS: Record<State, string> = { down: 'down', warn: 'warning', dark: 'not watched', up: 'up' }, RANK: Record<State, number> = { down: 0, warn: 1, dark: 2, up: 3 };
const state = (code: number): State => ([5, 13, 14].includes(code) ? 'down' : [4, 10].includes(code) ? 'warn' : [3, 2].includes(code) ? 'up' : 'dark');
/** A device is as bad as its worst sensor. Paused only counts when every sensor is paused. */
export function states(m: Model): Map<number, { state: State; text: string }> {
  const by = new Map<number, { s: State; name: string }[]>();
  for (const id in m.d.live) { const x = m.d.sensors[id]; if (x) (by.get(x[3]) ?? by.set(x[3], []).get(x[3])!).push({ s: state(m.d.live[id].status), name: x[0] }); }
  return new Map([...by].map(([dev, l]) => { const s: State = l.some((x) => x.s === 'down') ? 'down' : l.some((x) => x.s === 'warn') ? 'warn' : l.some((x) => x.s === 'up') ? 'up' : 'dark'; return [dev, { state: s, text: s === 'up' ? plural(l.length, 'sensor') + ', all fine' : `${WORDS[s]}: ${l.filter((x) => x.s === s).map((x) => x.name).slice(0, 3).join(', ')}` }]; }));
}
export function Wall() {
  const { m, go } = useApp(), now = useMemo(() => states(m), [m]), all = [...m.devices.values()].filter((v) => now.has(v.id)), n = countBy(all, (v) => now.get(v.id)!.state);
  if (!all.length) return null;
  const shown = all.sort((a, b) => RANK[now.get(a.id)!.state] - RANK[now.get(b.id)!.state]).slice(0, 160), groups = countBy(shown, (v) => v.group);
  return (
    <section className="h-full rounded-xl border border-line bg-surface p-5">
      <div className="mb-4 flex flex-wrap items-baseline gap-x-6 gap-y-1"><h2 className="font-semibold">Your devices {m.d.sample ? 'right now' : 'at the last reading'}</h2><p className="flex flex-wrap gap-x-5 text-soft">{(['down', 'warn', 'dark', 'up'] as State[]).map((s) => { const c = n.find((x) => x.key === s)?.list.length; return c ? <span key={s}><i className={`led led-${s} mr-2 inline-block`} />{c} {WORDS[s]}</span> : null; })}</p></div>
      <div className="flex flex-wrap gap-x-9 gap-y-6">{groups.map((g) => (
        <div key={g.key} className="min-w-0"><h3 className="mb-2 text-sm font-semibold text-soft">{g.key}</h3>
          <div className="flex flex-wrap gap-2">{g.list.map((v) => { const x = now.get(v.id)!; return (
            <button key={v.id} type="button" onClick={() => go({ view: 'log', dev: v.id })} aria-label={`${v.name}, ${x.text}`} {...hover(`${v.name}\n${x.text}`)} className={`tile tile-${x.state} relative w-[92px] rounded-lg px-1.5 pt-3.5 pb-2 text-center`}>
              <i className={`led led-${x.state} absolute top-2 right-2`} /><Device name={v.name} size={34} className="tile-art" cutout="var(--color-surface)" /><span className="mt-1.5 block truncate text-xs">{v.name}</span>
            </button>); })}</div></div>))}
      </div>
      {all.length > shown.length && <p className="mt-3 text-sm text-soft">{all.length - shown.length} more devices are fine and not drawn.</p>}
    </section>
  );
}
