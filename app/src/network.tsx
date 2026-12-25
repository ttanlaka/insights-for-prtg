// The network as a tree. Shows the state now, or plays one failure back step by step.
import { Check, ChevronLeft, Minus, Pause, Play } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { plural, siteOf, span, type Cause, type Incident } from './analysis.ts';
import { Device, kindOf } from './devices.tsx';
import { circular, dependencies, explain, incidentKey, layout, moments, type Link } from './network.ts';
import { Button, Empty, Head, hover, useApp, when } from './ui.tsx';
import { states } from './wall.tsx';

export const useLinks = () => { const { m, settings } = useApp(); return useMemo(() => dependencies(m, settings), [m, settings.parents, settings.mail?.first]); };   // eslint-disable-line
const LEVEL = { strong: ['Strong evidence', 'text-up'], likely: ['Likely', 'text-warn'], unclear: ['Not clear', 'text-dark'] } as const;

/** The reasons behind a probable root cause, with the ones that speak against it. */
export function WhyRoot({ c }: { c: Cause }) {
  const { m } = useApp(), links = useLinks(), w = useMemo(() => explain(m, c, links), [m, c, links]), met = w.reasons.filter((r) => r.ok).length;
  return (
    <div>
      <p className="flex items-center gap-3">{w.root && <Device name={w.root.name} size={30} cutout="var(--color-surface)" />}<span><b className="font-semibold">{w.root ? w.root.name : 'The probe'}</b><span className={`block text-sm ${LEVEL[w.level][1]}`}>{LEVEL[w.level][0]}, {met} of {w.reasons.length} checks met</span></span></p>
      <ul className="mt-3 space-y-2">{w.reasons.map((r) => <li key={r.text} className="flex gap-2.5">{r.ok ? <Check size={18} className="mt-0.5 flex-none text-up" aria-label="Met" /> : <Minus size={18} className="mt-0.5 flex-none text-soft" aria-label="Not met" />}<span className={r.ok ? '' : 'text-soft'}>{r.text}</span></li>)}</ul>
      {w.other && <p className="mt-3 text-soft">Next candidate: {w.other.name}, {w.other.met} of {w.reasons.length}.</p>}
      {c.devs.size > 1 && <p className="mt-3 text-sm text-soft">PRTG checks a sensor only about once a minute. When devices fail within the same minute, the order alone is no proof.</p>}
    </div>
  );
}

const ROW = 33, column = (d: number) => (d === 0 ? 22 : d === 1 ? 118 : 292 + (d - 2) * 196), short = (s: string) => (s.length > 20 ? s.slice(0, 19) + '…' : s);
type Look = 'down' | 'warn' | 'dark' | 'up' | 'was' | 'calm';
const COLOR: Record<Look, string> = { down: 'var(--color-down)', warn: 'var(--color-warn)', dark: 'var(--color-dark)', up: 'var(--color-ink)', was: 'var(--color-up)', calm: 'var(--color-edge)' };

export function NetworkMap() {
  const { m, a, nav, go, settings, setSettings } = useApp(), links = useLinks(), now = useMemo(() => states(m), [m]), big = m.devices.size > 70;
  const [folded, setFolded] = useState(() => new Set<string>(big ? [...new Set([...m.devices.values()].map((v) => v.group))] : [])), [picked, pick] = useState<number | null>(null);
  const list = useMemo(() => a.incidents.filter((x) => x.devs.size > 1).sort((x, y) => y.devs.size - x.devs.size || y.list.length - x.list.length).slice(0, 14), [a]), inc = nav.incident === undefined ? undefined : a.incidents.find((x) => incidentKey(x) === nav.incident);
  const open = (x?: Incident) => { pick(null); if (x) setFolded((o) => new Set([...o].filter((g) => !x.list.some((f) => f.group === g)))); go({ view: 'map', incident: x && incidentKey(x) }); };
  const steps = useMemo(() => (inc ? moments(inc) : []), [inc]), [at, setAt] = useState(0), [playing, play] = useState(false);
  useEffect(() => { setAt(0); play(!!inc && !matchMedia('(prefers-reduced-motion: reduce)').matches); if (!inc) setAt(0); }, [inc]);
  useEffect(() => { if (!playing) return; if (at >= steps.length) { play(false); return; } const t = setTimeout(() => setAt(at + 1), at === 0 ? 700 : Math.max(180, Math.min(750, 9000 / steps.length))); return () => clearTimeout(t); }, [playing, at, steps]);
  const { nodes, rows } = useMemo(() => layout(m, links, folded), [m, links, folded]), by = new Map(nodes.map((n) => [n.key, n]));
  // Long server names push the rest of the tree to the right.
  const wide = Math.max(...nodes.filter((n) => n.kind === 'root').map((n) => Math.min(20, n.name.length) * 8.2 + 16), 64), X = (d: number) => column(d) + (d ? wide - 64 : 0);
  const during = new Map<number, Look>(); for (const s of steps.slice(0, at)) during.set(s.dev, s.down ? 'down' : 'was');
  const look = (id: number): Look => (inc ? during.get(id) ?? 'calm' : now.get(id)?.state ?? 'calm'), W = X(Math.max(2, ...nodes.map((n) => n.depth))) + 190, H = rows * ROW + 20, Y = (n: { y: number }) => n.y * ROW + 22, end = (n: { name: string; depth: number }) => (n.depth ? X(n.depth) + 25 + Math.min(20, n.name.length) * 6.9 : wide);
  const cause = inc && a.causes.find((c) => c.incidents.includes(inc)), seen = [...links.values()].filter((l) => l.kind === 'seen').length, set = links.size - seen, last = at ? steps[at - 1] : null, v = picked === null ? null : m.devices.get(picked);
  return (
    <>
      <Head title={inc ? 'How this failure spread' : 'What depends on what'}>{inc ? 'Red devices have an alarm, green ones came back. Moving lines show the way it probably spread.' : 'Worked out from your alarm history, because PRTG does not know your cables. Click a device to correct it.'}</Head>
      <div className="grid grid-cols-[minmax(0,1fr)_340px] items-start gap-x-8 gap-y-8 max-xl:grid-cols-1">
        <section aria-label="Network map" className="min-w-0">
          <p className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-soft">{([['set', `Set by you, ${set}`], ['seen', `Failed together, ${seen}`], ['in', 'Only in the same group']] as const).map(([k, t]) => <span key={k} className="flex items-center gap-2"><svg width={26} height={6} aria-hidden><line x1={0} x2={26} y1={3} y2={3} className={`wire wire-${k}`} /></svg>{t}</span>)}</p>
          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <svg width={W} height={H} className="tree block" role="group" aria-label="Devices and what they depend on">
              {nodes.map((n) => { const p = n.up ? by.get(n.up)! : null; if (!p) return null; const l = n.kind === 'dev' ? links.get(n.id) : undefined, x1 = end(p), x2 = X(n.depth) - 14, mid = (x1 + x2) / 2, hot = n.kind === 'dev' && look(n.id) === 'down' && inc && (!l || look(l.parent) === 'down'); return <path key={n.key} d={`M${x1} ${Y(p)}C${mid} ${Y(p)} ${mid} ${Y(n)} ${x2} ${Y(n)}`} className={`wire wire-${l?.kind ?? 'in'} ${hot && l ? 'hot' : ''}`} />; })}
              {nodes.map((n) => {
                if (n.kind === 'root') return <text key={n.key} x={8} y={Y(n) + 5} fontWeight={650} fontSize={14} fill="var(--color-ink)">{short(n.name)}</text>;
                if (n.kind === 'group') { const flip = () => setFolded((o) => { const s = new Set(o); if (!s.delete(n.name)) s.add(n.name); return s; }); return <g key={n.key} tabIndex={0} role="button" aria-expanded={!n.hidden} aria-label={n.name} className="knot" onClick={flip} onKeyDown={(e) => { if (e.key === 'Enter') flip(); }}><rect x={X(1) - 12} y={Y(n) - 14} width={end(n) - X(1) + 14} height={28} rx={7} fill="var(--color-raised)" /><text x={X(1)} y={Y(n) + 5} fontWeight={600} fontSize={13.5} fill="var(--color-ink)">{short(n.name)}</text>{n.hidden > 0 && <text x={end(n) + 12} y={Y(n) + 5} fontSize={13} fill="var(--color-soft)">{plural(n.hidden, 'device')}, click to open</text>}</g>; }
                const s = look(n.id), l = links.get(n.id);
                return <g key={n.key} tabIndex={0} role="button" aria-label={n.name} className={`knot ${picked === n.id ? 'on' : ''}`} style={{ color: COLOR[s], ['--cut' as string]: 'var(--color-surface)' }} onClick={() => pick(n.id)} onKeyDown={(e) => { if (e.key === 'Enter') pick(n.id); }} {...hover(`${n.name}\n${inc ? { down: 'has an alarm', was: 'is back', calm: 'not affected so far' }[s as 'down'] : now.get(n.id)?.text ?? 'no state known'}${l ? `\nDepends on ${m.devices.get(l.parent)!.name}${l.kind === 'set' ? ', set by you' : `, failed with it ${l.hits} of ${l.of} times`}` : ''}`)}>
                  <rect x={X(n.depth) - 15} y={Y(n) - 15} width={end(n) - X(n.depth) + 14} height={30} rx={7} className="back" />{inc && s === 'down' && <circle cx={X(n.depth)} cy={Y(n)} r={12} className="ping" />}
                  <use href={'#dev-' + kindOf(n.name)} x={X(n.depth) - 10} y={Y(n) - 10} width={20} height={20} /><text x={X(n.depth) + 17} y={Y(n) + 4.5} fontSize={13} fill={s === 'calm' ? 'var(--color-soft)' : 'var(--color-ink)'}>{short(n.name)}</text></g>;
              })}
            </svg>
          </div>
        </section>
        <aside className="min-w-0">
          {v ? <Pick key={v.id} dev={v.id} links={links} close={() => pick(null)} save={(p) => { const next = { ...settings.parents }; if (p === undefined) delete next[v.id]; else next[v.id] = p; setSettings({ ...settings, parents: next }); }} />
            : inc ? <>
              <button type="button" onClick={() => open()} className="mb-3 inline-flex items-center gap-1 text-soft hover:text-ink"><ChevronLeft size={17} />All failures</button>
              <h2 className="wide text-xl leading-tight">{inc.title}</h2><p className="mt-1 text-soft">{when(inc.t)}, {inc.open ? 'still down' : `over after ${span(inc.end - inc.t)}`}</p>
              <div className="mt-4 flex items-center gap-3"><button type="button" aria-label={playing ? 'Pause' : 'Play'} onClick={() => { if (!playing && at >= steps.length) setAt(0); play(!playing); }} className="rounded-full bg-ink p-2.5 text-bg hover:opacity-85">{playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}</button><input type="range" aria-label="Step of the failure" className="min-w-0 flex-1 accent-ink" min={0} max={steps.length} value={at} onChange={(e) => { play(false); setAt(+e.target.value); }} /></div>
              <p className="mt-2 min-h-11" aria-live="off">{last ? <><b className="num">{new Date(last.t).toLocaleTimeString('en-GB')}</b> <span className="text-soft">+{last.t - inc.t < 60000 ? `${Math.round((last.t - inc.t) / 1000)} s` : span(last.t - inc.t)}</span><span className="block">{m.devices.get(last.dev)!.name} {last.down ? `fails, ${plural(last.sensors, 'sensor')}` : 'is back'}</span></> : <span className="text-soft">Before the failure</span>}</p>
              {cause && <><h3 className="wide mt-7 mb-3 text-base">Probable root cause</h3><WhyRoot c={cause} /><Button className="mt-5" onClick={() => go({ view: 'causes', cause: cause.key })}>See all {cause.incidents.length} times</Button></>}
            </> : <>
              <h2 className="wide text-xl">Replay a failure</h2><p className="mt-1 mb-2 text-soft">The biggest ones in this period.</p>
              {list.length ? <ul>{list.map((x) => <li key={incidentKey(x)} className="border-b border-line"><button type="button" onClick={() => open(x)} className="group flex w-full items-center gap-3 py-2.5 text-left"><Play size={15} className="flex-none text-soft group-hover:text-ink" fill="currentColor" /><span className="min-w-0 flex-1"><span className="block truncate font-medium group-hover:underline group-hover:underline-offset-4">{x.title}</span><span className="text-sm text-soft">{when(x.t)}, {span(x.end - x.t)}</span></span></button></li>)}</ul> : <Empty>No failure in this period hit more than one device.</Empty>}
            </>}
        </aside>
      </div>
    </>
  );
}

function Pick({ dev, links, close, save }: { dev: number; links: Map<number, Link>; close: () => void; save: (parent?: number) => void }) {
  const { m, go, settings } = useApp(), v = m.devices.get(dev)!, link = links.get(dev), own = settings.parents?.[dev], others = [...m.devices.values()].filter((x) => siteOf(x.id) === siteOf(dev) && !circular(links, dev, x.id)).sort((a, b) => +(b.group === v.group) - +(a.group === v.group) || a.name.localeCompare(b.name));
  return (
    <>
      <button type="button" onClick={close} className="mb-3 inline-flex items-center gap-1 text-soft hover:text-ink"><ChevronLeft size={17} />Back</button>
      <Device name={v.name} size={40} className="mb-2 block" /><h2 className="wide text-xl leading-tight">{v.name}</h2><p className="text-soft">{v.group}, {plural(v.sensors.length, 'sensor')}</p>
      <label className="mt-5 block font-medium">Depends on<select className="field mt-1 block w-full font-normal" value={own === undefined ? 'auto' : own} onChange={(e) => save(e.target.value === 'auto' ? undefined : +e.target.value)}><option value="auto">Let the app work it out</option><option value={0}>Nothing</option>{others.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <p className="mt-3 text-soft">{link ? link.kind === 'set' ? `You set this.${link.of ? ` It failed together with ${m.devices.get(link.parent)!.name} ${link.hits} of ${link.of} times.` : ''}` : `${m.devices.get(link.parent)!.name} failed ${plural(link.of, 'time')}, and ${v.name} failed with it ${link.hits} times.` : own === 0 ? 'You said it depends on nothing.' : 'The history shows no clear dependency.'}</p>
      <p className="mt-3 text-sm text-soft">This changes the map and the email estimate. It does not change anything in PRTG.</p>
      <Button className="mt-5" onClick={() => go({ view: 'log', dev })}>See its failures</Button>
    </>
  );
}
