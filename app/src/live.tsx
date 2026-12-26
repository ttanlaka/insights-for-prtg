// The network as a small living scene: PRTG at the top, one island for each group, one 3D picture for each device.
import { useEffect, useMemo, useRef, useState } from 'react';
import { countBy, plural, type Device as Dev, type Model } from './analysis.ts';
import { ART3D } from './art3d.ts';
import { kindOf } from './devices.tsx';
import { hover, useApp, useWidth } from './ui.tsx';
import { states, type State } from './wall.tsx';

const GROUPS = 7, EACH = 12, RANK: Record<State, number> = { down: 0, warn: 1, dark: 2, up: 3 }, LED: Record<State, string> = { down: 'down', warn: 'warn', up: 'up', dark: 'edge' };

/** The devices that fit into the scene, the ones with a problem first. */
export function cast(m: Model) {
  const now = states(m), all = [...m.devices.values()].filter((v) => now.has(v.id)), bad = (l: Dev[]) => Math.min(...l.map((v) => RANK[now.get(v.id)!.state])), rank = (v: Dev) => RANK[now.get(v.id)!.state];
  const groups = countBy(all, (v) => v.group).sort((a, b) => bad(a.list) - bad(b.list) || b.list.length - a.list.length).slice(0, GROUPS).map((g) => ({ name: g.key, list: (g.list.length > EACH ? g.list.slice().sort((a, b) => rank(a) - rank(b)) : g.list).slice(0, EACH), more: Math.max(0, g.list.length - EACH) }));
  // The biggest group stands in the middle, so the scene is balanced.
  const order: typeof groups = []; groups.sort((a, b) => b.list.length - a.list.length).forEach((g, i) => (i % 2 ? order.push(g) : order.unshift(g)));
  return { now, all, groups: order, whole: order.reduce((n, g) => n + g.list.length, 0) === all.length };
}

/** One device with its blinking lights. x and y are the point where it stands. */
function Sprite({ kind, x, y, size, state, i }: { kind: string; x: number; y: number; size: number; state: State; i: number }) {
  const left = x - size / 2, top = y - size * 0.73;
  return (
    <g className="drop" style={{ animationDelay: `${i * 22}ms` }}>
      <ellipse cx={x} cy={y} rx={size * 0.24} ry={size * 0.115} className="shade" />
      <use href={'#art-' + kind} x={left} y={top} width={size} height={size} opacity={state === 'dark' ? 0.38 : 1} />
      {state !== 'dark' && ART3D[kind][1].map(([a, b], k) => <circle key={k} cx={left + a * size} cy={top + b * size} r={Math.max(1.1, size * 0.0165)} fill={`var(--color-${LED[state]})`} className={state === 'down' ? 'lit lit-fast' : 'lit'} style={{ animationDelay: `${-((i * 7 + k * 5) % 23) / 10}s` }} />)}
    </g>
  );
}

export function Live() {
  const { m, go } = useApp(), [ref, w] = useWidth<HTMLDivElement>(), { now, all, groups } = useMemo(() => cast(m), [m]), svg = useRef<SVGSVGElement>(null), [seen, setSeen] = useState(true), n = countBy(all, (v) => now.get(v.id)!.state);
  // Nothing moves while nobody can see it.
  useEffect(() => { if (!svg.current) return; const o = new IntersectionObserver(([e]) => setSeen(e.isIntersecting)); o.observe(svg.current); return () => o.disconnect(); }, [w > 0]);   // eslint-disable-line
  const s = useMemo(() => {
    if (!w || !groups.length) return null;
    const sized = groups.map((g) => { const c = Math.ceil(Math.sqrt(g.list.length)); return { ...g, c, r: Math.ceil(g.list.length / c) }; }), GAP = 26, wide = (p: number) => sized.reduce((t, g) => t + (g.c + g.r) * p * 0.428 + GAP, -GAP);
    let size = 104; while (size > (w < 700 ? 66 : 70) && wide(size) > w - 8) size -= 1;
    const hw = size * 0.428, hh = hw / 2, rows: (typeof sized)[] = [[]]; let used = 0;
    for (const g of sized) { const gw = (g.c + g.r) * hw; if (used && used + gw > w - 8) { rows.push([]); used = 0; } rows.at(-1)!.push(g); used += gw + GAP; }
    const hub = { x: w / 2, y: size * 0.94 }; let y = hub.y + size * 0.62; const islands: { name: string; more: number; x: number; y: number; c: number; r: number; list: { v: Dev; x: number; y: number }[] }[] = [];
    for (const row of rows) {
      const H = Math.max(...row.map((g) => (g.c + g.r) * hh)), W = row.reduce((t, g) => t + (g.c + g.r) * hw + GAP, -GAP); let x = (w - W) / 2;
      for (const g of row) {
        const gw = (g.c + g.r) * hw, cx = x + gw / 2, cy = y + H / 2, at = (i: number, j: number) => ({ x: cx + (i - (g.c - 1) / 2 + j - (g.r - 1) / 2) * hw, y: cy + (i - (g.c - 1) / 2 - j + (g.r - 1) / 2) * hh });
        islands.push({ ...g, x: cx, y: cy, list: g.list.map((v, k) => ({ v, ...at(k % g.c, g.r - 1 - Math.floor(k / g.c)) })).sort((a, b) => a.y - b.y) }); x += gw + GAP;
      }
      y += H + 34 + size * 0.6;
    }
    return { size, hw, hh, hub, islands, H: y - size * 0.6 };
  }, [w, groups]);
  const diamond = (x: number, y: number, a: number, b: number) => `M${x - a} ${y}L${x} ${y - b}L${x + a} ${y}L${x} ${y + b}Z`;
  let k = 0;
  return (
    <section className="h-full overflow-hidden rounded-xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1"><h2 className="font-semibold">Your network</h2><p className="flex flex-wrap gap-x-5 text-sm text-soft">{([['down', 'down'], ['warn', 'warning'], ['dark', 'not watched'], ['up', 'up']] as [State, string][]).map(([t, x]) => { const c = n.find((y) => y.key === t)?.list.length; return c ? <span key={t}><i className={`led led-${t} mr-2 inline-block ${t === 'down' ? 'lit lit-fast' : ''}`} /><b className="num text-ink">{c}</b> {x}</span> : null; })}</p></div>
      <div ref={ref}>{s && <svg ref={svg} width={w} height={s.H} className={`scene block ${seen ? '' : 'rest'}`} role="group" aria-label={`Your network, ${plural(all.length, 'device')}`}>
        {s.islands.map((g, i) => {
          const top = g.y - (g.c + g.r) * s.hh / 2, mid = (s.hub.y + top) / 2, d = `M${s.hub.x} ${s.hub.y}C${s.hub.x} ${mid + 14} ${g.x} ${mid - 14} ${g.x} ${top}`, bad = g.list.some((x) => now.get(x.v.id)!.state === 'down');
          return <g key={g.name}><path d={d} className={`cable ${bad ? 'cable-bad' : ''}`} />
            <circle r={3} className="signal" style={{ offsetPath: `path("${d}")`, animationDelay: `${-i * 0.83}s` }} />{bad && [0, 1, 2].map((q) => <circle key={q} r={3.6} className="signal signal-bad" style={{ offsetPath: `path("${d}")`, animationDelay: `${q * -0.6}s` }} />)}</g>;
        })}
        <circle cx={s.hub.x} cy={s.hub.y - s.size * 0.37} r={s.size * 0.24} className="sonar" /><Sprite kind="prtg" x={s.hub.x} y={s.hub.y} size={s.size} state="up" i={0} />
        {s.islands.map((g) => { const a = (g.c + g.r) * s.hw / 2, b = a / 2; return (
          <g key={g.name}>
            <path d={`M${g.x - a} ${g.y}L${g.x} ${g.y + b}L${g.x + a} ${g.y}V${g.y + 7}L${g.x} ${g.y + b + 7}L${g.x - a} ${g.y + 7}Z`} fill="var(--color-line)" stroke="var(--color-line)" strokeWidth={6} strokeLinejoin="round" /><path d={diamond(g.x, g.y, a, b)} fill="var(--color-raised)" stroke="var(--color-raised)" strokeWidth={6} strokeLinejoin="round" />
            {g.list.map(({ v, x, y }) => { const q = now.get(v.id)!; return q.state === 'down' || q.state === 'warn' ? <path key={v.id} d={diamond(x, y, s.hw, s.hh)} fill={`var(--color-${q.state})`} className={q.state === 'down' ? 'alarm' : 'alarm alarm-slow'} /> : null; })}
            {g.list.map(({ v, x, y }) => { const q = now.get(v.id)!, open = () => go({ view: 'log', dev: v.id }); return (
              <g key={v.id} tabIndex={0} role="button" aria-label={`${v.name}, ${q.text}`} className="actor" onClick={open} onKeyDown={(e) => { if (e.key === 'Enter') open(); }} {...hover(`${v.name}\n${q.text}`)}><path d={diamond(x, y, s.hw * 0.86, s.hh * 0.86)} className="spot" /><Sprite kind={kindOf(v.name)} x={x} y={y} size={s.size} state={q.state} i={++k} /></g>); })}
            <text x={g.x} y={g.y + b + 27} textAnchor="middle" fontSize={13} fill="var(--color-soft)" stroke="var(--color-surface)" strokeWidth={6} strokeLinejoin="round" paintOrder="stroke">{g.name}{g.more > 0 && ` +${g.more}`}</text>
          </g>); })}
        {s.islands.map((g) => { const hit = g.list.find((x) => now.get(x.v.id)!.state === 'down'); if (!hit) return null; const { v, x, y } = hit, many = all.filter((o) => o.group === g.name && now.get(o.id)!.state === 'down').length, t = many > 1 ? `${many} down` : v.name.length > 18 ? v.name.slice(0, 17) + '…' : v.name, tw = t.length * 7 + 18, at = Math.max(tw / 2, Math.min(w - tw / 2, x)), ty = y - s.size * 0.72; return <g key={v.id} className="pointer-events-none"><rect x={at - tw / 2} y={ty - 15} width={tw} height={22} rx={11} fill="var(--color-down)" /><text x={at} y={ty} textAnchor="middle" fontSize={12.5} fontWeight={650} fill="var(--color-bg)">{t}</text></g>; })}
      </svg>}</div>
    </section>
  );
}
