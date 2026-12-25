// The start page: one widget for every question people ask first. People can move and hide them.
import { motion } from 'motion/react';
import { ArrowRight, Check, CircleCheck, CircleHelp, CircleX, GripVertical, ListChecks, MonitorCheck, Plus, RotateCcw, Server, ServerCrash, Settings2, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { countBy, DAY, headline, median, money, percent, plural, siteOf, span, type Finding } from './analysis.ts';
import { Device } from './devices.tsx';
import { SCREEN } from './icons.tsx';
import { analyse } from './noise.ts';
import { Delta, Spark } from './spark.tsx';
import { buckets, change, devicesHit, lostTime, pack, tally, unseen, versus } from './trend.ts';
import { Button, Num, short, useApp, useWidth, when, type Nav } from './ui.tsx';
import { states, Wall } from './wall.tsx';

const Title = ({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) => <h2 className="flex items-center gap-2.5 font-semibold"><Icon size={18} className="flex-none text-soft" />{children}</h2>;
const BOX = 'h-full rounded-xl border border-line bg-surface p-5';
/** A widget. The whole card opens the screen behind it. */
function Card({ icon, title, to, more, trend, children }: { icon: LucideIcon; title: string; to: Nav; more: string; trend?: ReactNode; children: ReactNode }) {
  const { go } = useApp();
  return (
    <section className={`relative flex min-w-0 flex-col transition-colors hover:border-edge ${BOX}`}>
      <Title icon={icon}>{title}</Title><div className="mt-3 mb-4 flex-1">{children}</div>
      {trend && <div className="relative z-10 mb-4 cursor-pointer" onClick={() => go(to)}>{trend}</div>}
      <button type="button" onClick={() => go(to)} className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-soft after:absolute after:inset-0 after:rounded-xl hover:text-ink">{more}<ArrowRight size={15} /></button>
    </section>
  );
}
const Big = ({ children, tone = '' }: { children: ReactNode; tone?: string }) => <span className={`num block text-[34px] leading-none ${tone}`}>{children}</span>;

/** A small screen with 40 envelopes. The red ones are still needed. */
function Inbox({ share }: { share: number }) {
  const red = Math.max(share > 0 ? 1 : 0, Math.round(share * 40));
  return (
    <svg viewBox="0 0 150 104" className="w-[120px] flex-none" aria-hidden>
      <rect x={1} y={1} width={148} height={84} rx={7} fill="var(--color-raised)" stroke="var(--color-edge)" /><rect x={7} y={7} width={136} height={72} rx={3} fill="var(--color-bg)" /><path d="M64 85h22l4 12H60z" fill="var(--color-raised)" /><rect x={48} y={97} width={54} height={4} rx={2} fill="var(--color-edge)" />
      {Array.from({ length: 40 }, (_, i) => { const x = 13 + (i % 8) * 16, y = 12.5 + Math.floor(i / 8) * 12.8; return <g key={i}><rect x={x} y={y} width={12} height={8.6} rx={1.2} fill={i < red ? 'var(--color-down)' : 'var(--color-mute)'} /><path d={`M${x + 1.5} ${y + 1.8}l4.500 3.400 4.500-3.400`} fill="none" stroke="var(--color-bg)" strokeWidth={1.1} /></g>; })}
    </svg>
  );
}

const ICON: Record<string, LucideIcon> = { open: ServerCrash, forgotten: ServerCrash, full: SCREEN.forecast, sla: SCREEN.services, cause: SCREEN.causes, timed: SCREEN.causes, dark: SCREEN.gaps, mail: SCREEN.emails, noise: SCREEN.emails, warned: TriangleAlert };
const tone = (f: Finding) => (f.tone === 'red' ? 'text-down' : f.tone === 'amber' ? 'text-warn' : 'text-dark');

/* ---------- The widgets and their places ---------- */
/** size: the least columns out of 12. */
const WIDGETS = { sites: ['Your PRTG servers', 12], now: ['Right now', 3], services: ['Services', 3], emails: ['Alarm emails', 3], disk: ['Next full disk', 3], first: ['Do these first', 5], devices: ['Devices that fail most', 4], seen: ['Seen by PRTG', 3], wall: ['Your devices', 12] } as const;
type Id = keyof typeof WIDGETS;
const ALL = Object.keys(WIDGETS) as Id[];
type Places = { order: Id[]; hidden: Id[] };
function read(): Places {
  try { const p = JSON.parse(localStorage.getItem('home') ?? '') as Places, order = [...new Set(p.order)].filter((x) => ALL.includes(x)); return { order: [...ALL.filter((x) => x === 'sites' && !order.includes(x)), ...order, ...ALL.filter((x) => x !== 'sites' && !order.includes(x))], hidden: p.hidden.filter((x) => ALL.includes(x)) }; } catch { return { order: ALL, hidden: [] }; }
}
function Board({ widgets }: { widgets: Record<Id, ReactNode> }) {
  const [places, keep] = useState(read), [edit, setEdit] = useState(false), [held, hold] = useState<Id | null>(null), [ref, w] = useWidth<HTMLDivElement>(), latest = useRef(places), wait = useRef(0); latest.current = places;
  const save = (p: Places) => { latest.current = p; keep(p); try { localStorage.setItem('home', JSON.stringify(p)); } catch { /* private window */ } };
  const shown = places.order.filter((x) => widgets[x] && !places.hidden.includes(x)), cols = pack(shown.map((x) => (w >= 1040 ? WIDGETS[x][1] : w >= 620 ? Math.min(12, WIDGETS[x][1] > 3 ? 12 : 6) : 12)));
  const put = (id: Id, at: Id) => { const { order, hidden } = latest.current, from = order.indexOf(id), to = order.indexOf(at); if (from === to) return; const next = order.filter((x) => x !== id); next.splice(to, 0, id); save({ order: next, hidden }); };
  const step = (id: Id, by: number) => { const at = shown[shown.indexOf(id) + by]; if (at) put(id, at); };
  const grab = (id: Id) => ({
    onPointerDown: (e: React.PointerEvent) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); hold(id); },
    // The others slide away first. Reading the place under the pointer during that would move things back and forth.
    onPointerMove: (e: React.PointerEvent) => { if (!e.currentTarget.hasPointerCapture(e.pointerId) || e.timeStamp < wait.current) return; const at = document.elementsFromPoint(e.clientX, e.clientY).map((x) => x.closest<HTMLElement>('[data-widget]')?.dataset.widget).find(Boolean) as Id | undefined; if (at && at !== id) { wait.current = e.timeStamp + 320; put(id, at); } },
    onPointerUp: () => hold(null), onPointerCancel: () => hold(null),
  });
  return (
    <>
      <div className="mt-6 mb-3 flex min-h-8 flex-wrap items-center gap-x-3 gap-y-2">
        {edit && <p className="mr-auto text-soft">Drag a widget to its new place, or hide it with the cross.</p>}
        {edit && places.hidden.filter((x) => widgets[x]).map((x) => <button key={x} type="button" onClick={() => save({ ...places, hidden: places.hidden.filter((y) => y !== x) })} className="inline-flex items-center gap-1.5 rounded-full border border-edge px-3 py-1 text-sm font-medium hover:bg-raised"><Plus size={15} />{WIDGETS[x][0]}</button>)}
        {edit && <button type="button" onClick={() => save({ order: ALL, hidden: [] })} className="inline-flex items-center gap-1.5 px-2 py-1 text-sm font-medium text-soft hover:text-ink"><RotateCcw size={15} />Start over</button>}
        {edit ? <Button strong className="py-1!" onClick={() => setEdit(false)}><Check size={16} />Done</Button> : <button type="button" onClick={() => setEdit(true)} className="ml-auto inline-flex items-center gap-1.5 text-sm font-medium text-soft hover:text-ink"><Settings2 size={16} />Arrange widgets</button>}
      </div>
      <div ref={ref} className="grid grid-cols-12 gap-4">
        {w > 0 && shown.map((id, i) => (
          <motion.div key={id} data-widget={id} layout={edit ? 'position' : false} transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }} className={`relative min-w-0 ${held === id ? 'z-20' : ''}`} style={{ gridColumn: `span ${cols[i]}` }}>
            {widgets[id]}
            {edit && <div className={`absolute inset-0 z-20 cursor-grab rounded-xl border-2 active:cursor-grabbing ${held === id ? 'border-ink bg-ink/10' : 'border-dashed border-edge hover:border-soft'}`} {...(matchMedia('(pointer: fine)').matches ? grab(id) : {})} />}
            {edit && <div className="absolute top-3 right-3 z-30 flex gap-1.5">
              <button type="button" aria-label={`Move ${WIDGETS[id][0]}. Use the arrow keys.`} className="cursor-grab touch-none rounded-lg bg-ink p-2 text-bg" {...grab(id)} onKeyDown={(e) => { const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (by) { e.preventDefault(); step(id, by); } }}><GripVertical size={16} /></button>
              <button type="button" aria-label={`Hide ${WIDGETS[id][0]}`} className="rounded-lg bg-ink p-2 text-bg" onClick={() => save({ ...places, hidden: [...places.hidden, id] })}><X size={16} /></button></div>}
          </motion.div>))}
      </div>
    </>
  );
}

export function Home() {
  const { m, a, mail, days, go, settings, setOnly } = useApp(), now = useMemo(() => [...states(m)].map(([id, s]) => ({ v: m.devices.get(id)!, s: s.state })), [m]), down = now.filter((x) => x.s === 'down'), look = [...down, ...now.filter((x) => x.s === 'warn')];
  const active = a.services.filter((s) => s.window > 0), known = active.filter((s) => s.known), hit = known.filter((s) => s.ok).length, disk = a.forecasts[0], top = countBy(a.failures, (f) => f.dev).slice(0, 8);
  const v = useMemo(() => versus(m, a, days, settings), [m, a, days, settings.services]);   // eslint-disable-line
  const sent = useMemo(() => { const o = { delay: settings.mail?.delay }, n = (x: typeof a) => analyse(m, x.from, x.to, o).before; return v && change(n(v.now), n(v.before)); }, [m, v, settings.mail?.delay]);   // eslint-disable-line
  const t = useMemo(() => { const b = buckets(a), at = (i: number) => (b[i].to - b[i].from < 2 * DAY ? `From ${when(b[i].from)}` : `${short(b[i].from)} to ${short(b[i].to)}`); return { at, hit: devicesHit(b, a), lost: lostTime(b, a), mail: tally(b, mail.alarms.map((x) => x.start * 1000)), blind: unseen(b, m) }; }, [m, a, mail]);
  const than = !v ? '' : v.half ? ` in the last ${v.length}` : ` than the ${v.length} before`, typical = (x: typeof a) => median(x.incidents.map((i) => i.end - i.t)), devs = (x: typeof a) => new Set(x.failures.map((f) => f.dev)).size, dark = a.dark.slice().sort((x, y) => (y.end - y.t) * y.sensors - (x.end - x.t) * x.sensors).slice(0, 4);
  const widgets: Record<Id, ReactNode> = {
    sites: (m.d.sites?.filter((s) => s.on).length ?? 0) > 1 && <section className={BOX}>
      <Title icon={Server}>Your PRTG servers</Title>
      <ul className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(100%,230px),1fr))] gap-3">{m.d.sites!.map((s, i) => { const own = now.filter((x) => siteOf(x.v.id) === i), bad = own.filter((x) => x.s === 'down').length, lost = a.services.filter((x) => siteOf(x.devices[0].id) === i).reduce((n, x) => n + x.lost, 0); return (
        <li key={s.id}><button type="button" onClick={() => setOnly(s.id)} className="group h-full w-full rounded-lg bg-raised px-4 py-3 text-left transition-colors hover:bg-line">
          <span className="flex items-center gap-2.5"><i className={`led led-${s.error ? 'dark' : bad ? 'down' : 'up'} flex-none`} /><span className="min-w-0 flex-1 truncate font-semibold">{s.name}</span><ArrowRight size={16} className="flex-none text-soft group-hover:text-ink" /></span>
          <span className={`mt-1 block ${s.error ? 'text-dark' : bad ? 'text-down' : 'text-soft'}`}>{s.error ? `Not reachable, read ${when(s.now)}` : bad ? `${bad} of ${plural(own.length, 'device')} with an alarm` : `${plural(own.length, 'device')}, no alarm now`}</span>
          <span className="block text-sm text-soft">{plural(a.failures.filter((f) => siteOf(f.id) === i).length, 'alarm')} in this period, {span(lost)} interrupted</span></button></li>); })}</ul>
    </section>,
    now: <Card icon={MonitorCheck} title="Right now" to={{ view: 'log', still: true }} more="See the open alarms" trend={<><Spark values={t.hit} label="Devices with an alarm over the period" say={(i) => `${t.at(i)}\n${plural(t.hit[i], 'device')} with an alarm`} /><p className="mt-1 text-sm text-soft">Devices with alarms over time</p></>}>
      <Big tone={down.length ? 'text-down' : 'text-up'}>{down.length ? <Num value={down.length} show={(n) => String(Math.round(n))} /> : 'All up'}</Big>
      <p className="mt-1 text-soft">{down.length ? `of ${plural(now.length, 'device')} ${down.length === 1 ? 'has' : 'have'} an alarm` : `${plural(now.length, 'device')} answered`}</p>
      {look.length > 0 && <ul className="mt-3 space-y-2">{look.slice(0, 3).map(({ v, s }) => <li key={v.id} className="flex items-center gap-2.5"><Device name={v.name} size={22} className={s === 'down' ? 'text-down' : 'text-warn'} cutout="var(--color-surface)" /><span className="min-w-0 flex-1 truncate">{v.name}</span><span className="text-sm text-soft">{s === 'down' ? 'alarm' : 'warning'}</span></li>)}</ul>}
    </Card>,
    services: <Card icon={SCREEN.services} title="Services" to={{ view: 'services' }} more="Set targets and costs" trend={<><Spark values={t.lost} label="Interrupted time over the period" say={(i) => `${t.at(i)}\n${span(t.lost[i])} interrupted`} /><Delta c={v && change(v.now.lost, v.before.lost, false)} after={than} /></>}>
      <div className="flex items-baseline justify-between gap-3"><Big tone={!known.length ? 'text-dark' : hit < known.length ? 'text-warn' : 'text-up'}>{known.length ? `${hit} of ${known.length}` : 'Unknown'}</Big>{a.cost !== null && <span className="num text-lg"><Num value={a.cost} show={(n) => money(n, settings.currency)} /> <span className="text-sm font-normal text-soft">lost</span></span>}</div>
      <p className="mt-1 text-soft">on target, {span(a.lost)} interrupted{active.length > known.length && <span className="block text-dark">{active.length - known.length} not watched enough to judge</span>}</p>
      <ul className="mt-3 space-y-1">{active.slice(0, 3).map((s) => { const I = !s.known ? CircleHelp : s.ok ? CircleCheck : CircleX; return <li key={s.name} className="flex items-center gap-2"><I size={16} className={`flex-none ${!s.known ? 'text-dark' : s.ok ? 'text-up' : 'text-down'}`} /><span className="min-w-0 flex-1 truncate">{s.name}</span><span className="num">{s.known ? percent(s.share) : 'unknown'}</span></li>; })}</ul>
    </Card>,
    emails: <Card icon={SCREEN.emails} title="Alarm emails" to={{ view: 'emails' }} more="See the fixes" trend={mail.before > 0 && <><Spark values={t.mail} label="Estimated emails over the period" say={(i) => `${t.at(i)}\nabout ${plural(t.mail[i], 'email')}`} /><Delta c={sent} after={than} /></>}>
      <Big tone={mail.after < mail.before ? 'text-warn' : ''}>{mail.before ? <Num value={(mail.before - mail.after) / mail.before * 100} show={(n) => `${Math.round(n)}\u00a0%`} /> : 'None'}</Big>
      <p className="mt-1 text-soft">{mail.before ? 'estimated potential to reduce them' : 'in this period'}</p>
      {mail.before > 0 && <div className="mt-3 flex items-end gap-4"><Inbox share={mail.after / mail.before} /><p className="pb-1 leading-snug"><span className="num block text-lg text-down">{mail.after.toLocaleString('en')}</span><span className="text-sm text-soft">left of about {mail.before.toLocaleString('en')}</span></p></div>}
    </Card>,
    disk: <Card icon={SCREEN.forecast} title="Next full disk" to={{ view: 'forecast' }} more="See all disks" trend={disk && disk.points.length > 1 && <><Spark values={disk.points} label={`Free space on ${disk.device}`} say={(i) => { const ago = disk.points.length - 1 - i; return `${ago ? plural(ago, 'day') + ' ago' : 'Now'}\n${disk.points[i].toFixed(1)} % free on ${disk.device}`; }} /><p className="mt-1 text-sm text-soft">{disk.device}, free space in {disk.points.length} days</p></>}>
      {!disk ? <p className="text-soft">No disk with a history was found yet.</p> : <>
        <Big tone={disk.days === null ? 'text-up' : disk.days < 14 ? 'text-down' : 'text-warn'}>{disk.days === null ? 'None' : disk.days < 1 ? 'Now' : plural(Math.round(disk.days), 'day')}</Big>
        <p className="mt-1 text-soft">{disk.days === null ? 'No disk is filling up' : disk.days < 1 ? 'at its limit' : 'until it reaches its limit'}</p>
        <ul className="mt-3 space-y-3">{a.forecasts.slice(0, 2).map((f) => <li key={f.id + f.channel} className="flex items-center gap-3"><Device name={f.device} size={26} className="text-soft" cutout="var(--color-surface)" /><div className="min-w-0 flex-1"><p className="flex justify-between gap-2"><span className="truncate">{f.device}</span><span className="num whitespace-nowrap">{f.now} % free</span></p><div className="relative mt-1.5 h-2 rounded-full bg-raised"><div className={`h-full rounded-full ${f.now <= f.limit ? 'bg-down' : f.days !== null ? 'bg-warn' : 'bg-up'}`} style={{ width: `${100 - f.now}%` }} /><span className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-ink" style={{ left: `${100 - f.limit}%` }} /></div></div></li>)}</ul></>}
    </Card>,
    first: <section className={BOX}>
      <Title icon={ListChecks}>Do these first</Title>
      <ul className="mt-2">{a.findings.slice(0, 6).map((f) => { const I = ICON[f.key] ?? CircleHelp; return (
        <li key={f.key} className="border-b border-line last:border-0"><button type="button" onClick={() => go(f.go as Nav)} className="group grid w-full grid-cols-[24px_1fr_auto] gap-x-3.5 py-3.5 text-left">
          <I size={22} className={`mt-0.5 ${tone(f)}`} /><span><span className="font-semibold group-hover:underline group-hover:underline-offset-4">{f.title}</span><span className="mt-0.5 block text-soft">{f.text}</span></span>
          <span className="max-w-28 text-right"><span className={`num block text-xl leading-tight ${tone(f)}`}>{f.impact}</span><span className="text-sm text-soft">{f.unit}</span></span></button></li>); })}</ul>
      {!a.findings.length && <p className="mt-3 text-soft">Nothing needs you in this period.</p>}
    </section>,
    devices: <section className={BOX}>
      <Title icon={ServerCrash}>Devices that fail most</Title>
      <ul className="mt-3">{top.map(({ key, list }) => { const v = m.devices.get(key)!; return <li key={key}><button type="button" onClick={() => go({ view: 'log', dev: key })} className="group grid w-full grid-cols-[28px_minmax(0,1.200fr)_minmax(0,1fr)_44px] items-center gap-x-3 py-2 text-left"><Device name={v.name} size={24} cutout="var(--color-surface)" /><span className="truncate group-hover:underline group-hover:underline-offset-4">{v.name}</span><span className="h-2 rounded-full bg-raised"><span className="block h-full rounded-full bg-down" style={{ width: `${list.length / top[0].list.length * 100}%` }} /></span><span className="num text-right">{list.length.toLocaleString('en')}</span></button></li>; })}</ul>
      {!top.length && <p className="text-soft">Nothing failed.</p>}
    </section>,
    seen: <Card icon={SCREEN.gaps} title="Seen by PRTG" to={{ view: 'gaps' }} more="See the blind spots" trend={dark.length > 0 && <><Spark values={t.blind} label="Unseen time over the period" say={(i) => `${t.at(i)}\n${(t.blind[i] * 100).toFixed(1)} % not seen`} /><p className="mt-1 text-sm text-soft">Unseen time over the period</p></>}>
      <Big tone={a.seen < 0.99 ? 'text-dark' : 'text-up'}><Num value={a.seen} show={percent} /></Big><p className="mt-1 text-soft">{a.seen < 0.99 ? 'of the time. What failed in the rest is in no report.' : 'of the time. Nearly nothing was missed.'}</p>
      {dark.length > 0 && <><h3 className="mt-5 text-sm font-semibold text-soft">Longest gaps</h3><ul className="mt-1.5 space-y-1.5">{dark.map((x) => <li key={x.t + x.groups[0]} className="flex justify-between gap-3"><span className="min-w-0 truncate">{x.devices.length === 1 ? x.devices[0] : x.groups[0]}<span className="block text-sm text-soft">{short(x.t)}</span></span><span className="num">{span(x.end - x.t)}</span></li>)}</ul></>}
    </Card>,
    wall: <Wall />,
  };
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
        <h1 className="wide max-w-[22ch] text-[clamp(28px,2.5vw,42px)] leading-[1.06]">{headline(a)}</h1>
        {v && <section aria-label="Compared with before"><p className="mb-2 text-sm text-soft">{v.half ? `Last ${v.length}, against the ${v.length} before` : `Compared with the ${v.length} before`}</p>
          <dl className="flex flex-wrap gap-x-9 gap-y-4">{([['Alarms', v.now.failures.length.toLocaleString('en'), change(v.now.failures.length, v.before.failures.length)], ['Devices hit', String(devs(v.now)), change(devs(v.now), devs(v.before))], ['Typical length', span(typical(v.now)), change(typical(v.now), typical(v.before), false)]] as const).map(([name, value, c]) => <div key={name}><dt className="text-sm text-soft">{name}</dt><dd><span className="num block text-[26px] leading-tight">{value}</span><Delta c={c} /></dd></div>)}</dl></section>}
      </div>
      <Board widgets={widgets} />
    </>
  );
}
