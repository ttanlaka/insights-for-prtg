import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, Download, ExternalLink, Play, Printer, Search } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { countBy, DAY, headline, median, MIN, money, percent, plural, rawId, siteOf, span, type Cause, type Failure, type Forecast, type Service, type ServiceSetting } from './analysis.ts';
import { Pareto } from './charts.tsx';
import { Device } from './devices.tsx';
import { saveFile } from './data.ts';
import { incidentKey } from './network.ts';
import { WhyRoot } from './network.tsx';
import { words } from './noise.ts';
import { REASONS } from './reasons.ts';
import { Button, date, Drawer, Empty, full, Head, hover, month, Pills, Section, short, Ticks, useApp, useWidth, when } from './ui.tsx';

const Steps = ({ items }: { items: string[] }) => <ol className="list-decimal space-y-1.5 pl-5 marker:text-soft">{items.map((t) => <li key={t}>{t}</li>)}</ol>;
const H3 = ({ children }: { children: ReactNode }) => <h3 className="wide mt-7 mb-2 text-base">{children}</h3>;
const Quote = ({ children }: { children: ReactNode }) => <p className="mt-4 rounded-lg bg-bg px-4 py-3 font-mono text-[13px] leading-relaxed break-words">{children}</p>;

/* ---------- Causes ---------- */
export function Causes() {
  const { a, go, nav, settings } = useApp(), priced = a.cost !== null, [sort, setSort] = useState<'time' | 'alarms' | 'cost'>('time');
  const list = useMemo(() => a.causes.slice().sort((x, y) => (sort === 'alarms' ? y.list.length - x.list.length : sort === 'cost' ? (y.cost ?? 0) - (x.cost ?? 0) : y.outage - x.outage) || y.list.length - x.list.length), [a, sort]);
  const value = (c: Cause) => (sort === 'alarms' ? c.list.length : sort === 'cost' ? c.cost ?? 0 : c.outage), all = list.reduce((s, c) => s + value(c), 0), top = list.length ? value(list[0]) : 0, open = a.causes.find((c) => c.key === nav.cause), three = all ? Math.round(list.slice(0, 3).reduce((s, c) => s + value(c), 0) / all * 100) : 0, [shown, more] = useState(25);
  if (!list.length) return <><Head title="No causes to fix" /><Empty>Nothing failed in this period.</Empty></>;
  return (
    <>
      <Head title={all && list.length > 3 ? `The first three make up ${three}\u00a0% of your ${sort === 'alarms' ? 'alarms' : sort === 'cost' ? 'downtime cost' : 'lost time'}` : 'What causes your failures'}>{plural(a.failures.length, 'alarm')} come from {plural(list.length, 'cause')}. Failures that start together and share a root are counted as one cause.</Head>
      <Pareto causes={a.causes} />
      <Pills label="Sort causes" value={sort} onChange={setSort} items={[['time', 'Lost service time'], ['alarms', 'Number of alarms'], ...(priced ? [['cost', 'Cost'] as ['cost', string]] : [])]} />
      <ul className="mt-5">
        {list.slice(0, shown).map((c) => (
          <motion.li layout="position" transition={{ type: 'spring', stiffness: 420, damping: 40 }} key={c.key} className="border-b border-line">
            <button type="button" onClick={() => go({ view: 'causes', cause: c.key })} className="grid w-full grid-cols-[minmax(0,5fr)_minmax(0,4fr)_110px] items-center gap-x-8 py-4 text-left transition-colors hover:bg-surface max-lg:grid-cols-[1fr_auto]">
              <span className="flex min-w-0 gap-4"><CauseArt c={c} /><span className="min-w-0 flex-1"><span className="font-semibold">{c.title}</span>{c.open && <span className="ml-3 text-sm font-medium text-down">down now</span>}<span className="mt-0.5 block text-soft">{plural(c.incidents.length, 'time')}, {plural(c.list.length, 'alarm')}, last on {short(c.last)}</span>{top > 0 && <span className="mt-2 block h-1 rounded-full bg-raised"><motion.span className="block h-full rounded-full bg-down" initial={false} animate={{ width: `${value(c) / top * 100}%` }} /></span>}</span></span>
              <span className="max-lg:hidden"><Ticks from={a.from} to={a.to} items={c.incidents.map((x) => ({ t: x.t, end: x.end, text: `${when(x.t)}\n${x.title}\n${x.open ? 'still down' : span(x.end - x.t)}` }))} /></span>
              <span className="text-right"><span className="num block text-xl">{sort === 'alarms' ? c.list.length.toLocaleString('en') : sort === 'cost' ? money(c.cost ?? 0, settings.currency) : c.outage ? span(c.outage) : 'none'}</span><span className="text-sm text-soft">{sort === 'alarms' ? 'alarms' : sort === 'cost' ? 'lost' : 'lost time'}</span></span>
            </button>
          </motion.li>
        ))}
      </ul>
      {list.length > shown && <Button className="mt-5" onClick={() => more(shown + 50)}>Show more, {list.length - shown} left</Button>}
      <Drawer open={!!open} onClose={() => go({ view: 'causes' })} label={open?.title ?? ''}>{open && <CauseDetail c={open} />}</Drawer>
    </>
  );
}
/** The devices behind a cause, the first one to fail in front. */
function CauseArt({ c }: { c: Cause }) {
  const { m } = useApp(), names = [...new Set([c.incidents[0].list[0].dev, ...c.devs])].slice(0, 3).map((d) => m.devices.get(d)!.name);
  return <span className="flex w-[74px] flex-none flex-wrap content-center items-center gap-1 text-soft">{names.map((n, i) => <Device key={i} name={n} size={names.length === 1 ? 32 : 22} />)}</span>;
}
function CauseDetail({ c }: { c: Cause }) {
  const { a, m, go, settings } = useApp(), x = c.incidents.slice().sort((p, q) => q.list.length - p.list.length || q.t - p.t)[0], names = [...c.devs].map((v) => m.devices.get(v)!.name);
  return (
    <>
      <h2 className="wide pr-10 text-2xl leading-tight">{c.title}</h2>
      <p className="mt-3">{c.means}</p>
      <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-3">{([[plural(c.incidents.length, 'time'), 'in this period'], [c.outage ? span(c.outage) : 'none', 'lost service time'], ...(c.cost ? [[money(c.cost, settings.currency), 'cost']] : []), [span(median(c.incidents.map((i) => i.end - i.t))), 'typical length']] as [string, string][]).map(([v, l]) => <div key={l} className="flex flex-col-reverse"><dt className="text-sm text-soft">{l}</dt><dd className="num text-xl">{v}</dd></div>)}</dl>
      {c.note && <p className="mt-5 rounded-lg bg-raised px-4 py-3">{c.note}</p>}
      <H3>Probable root cause, and why</H3><WhyRoot c={c} />
      {c.devs.size > 1 && <Button className="mt-4" onClick={() => go({ view: 'map', incident: incidentKey(x) })}><Play size={15} fill="currentColor" />Replay it on the map</Button>}
      <H3>What to check</H3><Steps items={c.checks} />
      <H3>When it happened</H3>
      <Ticks from={a.from} to={a.to} height={30} items={c.incidents.map((i) => ({ t: i.t, end: i.end, text: `${when(i.t)}\n${i.open ? 'still down' : span(i.end - i.t)}` }))} />
      <div className="mt-1 flex justify-between text-sm text-soft"><span>{short(a.from)}</span><span>{a.live ? 'today' : short(a.to)}</span></div>
      <H3>{c.incidents.length > 1 ? 'The biggest one, step by step' : 'Step by step'}</H3>
      <p className="mb-3 text-soft">{full(x.t)}, {x.open ? 'still down' : `over after ${span(x.end - x.t)}`}</p>
      <Spread list={x.list} from={x.t} to={x.end} />
      <H3>{plural(names.length, 'device')}</H3><ul className="flex flex-wrap gap-2">{names.slice(0, 16).map((n) => <li key={n} className="flex items-center gap-2 rounded-lg bg-raised px-3 py-1.5 text-sm"><Device name={n} cutout="var(--color-raised)" />{n}</li>)}</ul>{names.length > 16 && <p className="mt-2 text-soft">and {names.length - 16} more</p>}
      <Button className="mt-6" onClick={() => go({ view: 'log', cause: c.key })}>See these failures in the log</Button>
    </>
  );
}
function Spread({ list, from, to }: { list: Failure[]; from: number; to: number }) {
  const start = Math.max(1, Math.min(to - from, (list[list.length - 1].t - from) * 6 || to - from));
  return <ul className="space-y-1">{list.slice(0, 14).map((f) => <li key={f.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] items-center gap-4 text-sm"><span className="truncate" title={`${f.sensor} on ${f.device}`}>{f.device}, {f.sensor}</span><span className="block h-3 rounded-xs bg-raised"><span className="block h-full rounded-xs bg-down" style={{ marginLeft: `${Math.min(97, (f.t - from) / start * 100)}%`, width: `${Math.max(3, Math.min(100 - (f.t - from) / start * 100, f.len / start * 100))}%` }} {...hover(`${f.sensor} on ${f.device}\n${when(f.t)}, ${f.end === null ? 'still down' : span(f.len)}\n${f.text}`)} /></span></li>)}{list.length > 14 && <li className="text-sm text-soft">and {list.length - 14} more</li>}</ul>;
}

/* ---------- Services ---------- */
export function Services() {
  const { a, settings, setSettings, nav } = useApp(), [edit, setEdit] = useState<string | null>(null), miss = a.services.filter((s) => s.known && !s.ok), dim = a.services.filter((s) => !s.known).length, change = (name: string, p: ServiceSetting) => setSettings({ ...settings, services: { ...settings.services, [name]: { ...settings.services[name], ...p } } });
  return (
    <>
      <Head title={miss.length ? `${plural(miss.length, 'service')} missed ${miss.length === 1 ? 'its' : 'their'} target` : dim ? `${plural(dim, 'service')} ${dim === 1 ? 'was' : 'were'} not watched enough to judge` : 'Every service is on target'}>A service is interrupted while at least one of its devices is down. Set what an hour costs you and which uptime you promise, and the app does the rest.</Head>
      <label className="mb-2 flex items-center gap-3 text-soft">Currency<select className="field py-1.5 text-ink" value={settings.currency} onChange={(e) => setSettings({ ...settings, currency: e.target.value })}>{['EUR', 'USD', 'GBP', 'CHF'].map((c) => <option key={c}>{c}</option>)}</select></label>
      <ul>{a.services.map((s) => <ServiceRow key={s.name} s={s} lit={nav.service === s.name} open={edit === s.name} toggle={() => setEdit(edit === s.name ? null : s.name)} change={(p) => change(s.name, p)} />)}</ul>
      <p className="mt-6 text-sm text-soft">Months start on the first. The first month counts from the oldest record, {date(a.start)}. Without Ping, a device counts as down when all its sensors are down. A crossed limit is not an interruption.</p>
    </>
  );
}
function ServiceRow({ s, open, lit, toggle, change }: { s: Service; open: boolean; lit: boolean; toggle: () => void; change: (p: ServiceSetting) => void }) {
  const { settings } = useApp(), used = s.allowed ? s.lost / s.allowed : s.lost ? 9 : 0, scale = Math.max(1, used), counted = new Set(s.counted.map((v) => v.id)), out = s.devices.filter((v) => !counted.has(v.id));
  return (
    <li className={`border-b border-line py-5 ${lit ? 'bg-surface' : ''}`}>
      <div className="grid grid-cols-[minmax(150px,1.2fr)_150px_minmax(200px,1.6fr)_minmax(190px,1.4fr)_auto] items-center gap-x-8 gap-y-4 max-xl:grid-cols-2">
        <div><h2 className="wide text-lg leading-tight">{s.name}</h2><p className="text-soft">{plural(s.counted.length, 'device')}{s.hours === 'work' && ', working hours'}</p><p className="mt-1.5 flex flex-wrap gap-1.5 text-soft">{s.counted.slice(0, 12).map((v) => <span key={v.id} {...hover(v.name)}><Device name={v.name} size={17} /></span>)}</p>{out.length > 0 && <p className="text-sm text-dark">{out.length === 1 ? out[0].name : `${out.length} devices`} left out</p>}</div>
        <div><p className={`num text-[28px] leading-tight ${!s.known ? 'text-dark' : s.ok ? 'text-up' : 'text-down'}`}>{s.known ? percent(s.share) : 'Unknown'}</p><p className="text-sm text-soft">{s.known ? `target ${s.target} %` : s.counted.length ? `PRTG saw it ${percent(s.seen)} of the time` : 'all its devices are left out'}</p></div>
        <div>
          <p className="mb-1.5">{s.lost <= s.allowed ? <>{span(s.lost)} used of {span(s.allowed)} allowed</> : <>{span(s.lost)} lost, {span(s.allowed)} allowed</>}</p>
          <div className="relative h-2.5 rounded-full bg-raised"><motion.div className={`h-full rounded-full ${!s.known ? 'bg-dark' : s.ok ? 'bg-up' : 'bg-down'}`} initial={{ width: 0 }} animate={{ width: `${Math.min(100, used / scale * 100)}%` }} transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }} />{s.lost > s.allowed && <span className="absolute -top-1 -bottom-1 w-0.5 bg-ink" style={{ left: `${100 / scale}%` }} {...hover('The target allows this much')} />}</div>
          <p className="mt-1.5 text-soft">{s.cost !== null ? <><b className="num text-ink">{money(s.cost, settings.currency)}</b> lost at {money(s.rate, settings.currency)} an hour</> : <button type="button" onClick={toggle} className="underline underline-offset-4 hover:text-ink">Add what an hour costs</button>}</p>
        </div>
        <div className="flex gap-1">{s.months.map((x) => <div key={x.t} className="min-w-0 flex-1 text-center text-xs text-soft" {...hover(`${month(x.t)}: ${x.share === null || !s.known ? 'not enough records' : percent(x.share)}`)}><div className={`mb-1 h-7 rounded-[3px] ${x.share === null || !s.known ? 'border border-line' : x.share * 100 >= s.target ? 'bg-up/70' : 'bg-down'}`} />{month(x.t)[0]}</div>)}</div>
        <button type="button" onClick={toggle} aria-expanded={open} className="inline-flex items-center gap-1.5 justify-self-end rounded-lg px-3 py-2 text-soft hover:bg-raised hover:text-ink">Edit<ChevronDown size={16} className={`transition-transform ${open ? 'rotate-180' : ''}`} /></button>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }} className="overflow-hidden">
            <div className="mt-5 grid gap-6 rounded-xl bg-surface p-5 lg:grid-cols-[auto_1fr]">
              <div className="flex flex-wrap gap-5 lg:w-64 lg:flex-col">
                <label className="block">One hour costs ({settings.currency})<input className="field mt-1 block w-full" type="number" min={0} step={10} defaultValue={s.rate || ''} placeholder="0" onChange={(e) => change({ cost: Math.max(0, +e.target.value || 0) })} /></label>
                <label className="block">Promised uptime<select className="field mt-1 block w-full" value={s.target} onChange={(e) => change({ target: +e.target.value })}>{[95, 98, 99, 99.5, 99.9, 99.95, 99.99].map((t) => <option key={t} value={t}>{t} %</option>)}</select></label>
                <label className="block">Counts<select className="field mt-1 block w-full" value={s.hours} onChange={(e) => change({ hours: e.target.value as 'all' | 'work' })}><option value="all">Day and night</option><option value="work">Monday to Friday, 8 to 18</option></select></label>
              </div>
              <fieldset><legend className="mb-2">These devices interrupt the service when they are down</legend><div className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2 xl:grid-cols-3">{s.devices.map((v) => <label key={v.id} className="flex items-start gap-2.5"><input type="checkbox" className="mt-1 size-4 accent-ink" checked={counted.has(v.id)} onChange={(e) => change({ skip: s.devices.filter((x) => (x.id === v.id ? !e.target.checked : !counted.has(x.id))).map((x) => x.id) })} /><span className="min-w-0 break-words">{v.name}{s.parked.has(v.id) && <span className="block text-sm text-dark">down for more than a week</span>}</span></label>)}</div></fieldset>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}

/* ---------- Forecast ---------- */
export function Forecasts() {
  const { a, trendStep } = useApp(), soon = a.forecasts.filter((f) => f.days !== null), rest = a.forecasts.filter((f) => f.days === null), near = soon[0];
  return (
    <>
      <Head title={near ? (near.days! < 1 ? `${near.device} is already at its limit` : `${near.device} runs low in ${plural(Math.round(near.days!), 'day')}`) : a.forecasts.length ? 'No disk is filling up' : 'What will fail next'}>PRTG tells you when a disk is full. This page tells you before, from the last 60 days of free space. The shaded cone shows how sure the trend is. It assumes that nothing changes suddenly.</Head>
      {trendStep && trendStep[0] < trendStep[1] && <p className="mb-6 text-dark" role="status">Reading disk {trendStep[0] + 1} of {trendStep[1]}. PRTG only allows a few of these questions a minute, so this runs in the background.</p>}
      {!a.forecasts.length && !trendStep && <Empty>No disk sensors with a percentage were found, or PRTG has no history for them yet.</Empty>}
      <ul>{soon.map((f) => <DiskRow key={f.id + f.channel} f={f} />)}</ul>
      {rest.length > 0 && <Section className="mt-10" title="Steady" note="No clear downward trend."><ul className="grid gap-x-12 lg:grid-cols-2">{rest.map((f) => <li key={f.id + f.channel} className="flex items-baseline justify-between gap-4 border-b border-line py-2.5"><span className="min-w-0">{f.name} on {f.device} <span className="text-soft">{f.channel}</span></span><span className="num">{f.now} % free</span></li>)}</ul></Section>}
    </>
  );
}
function DiskRow({ f }: { f: Forecast }) {
  const [ref, w] = useWidth<HTMLDivElement>(), H = 130, ahead = Math.min(60, Math.max(14, Math.ceil(f.days ?? 0) + 4)), n = f.points.length, top = Math.max(...f.points, f.limit * 1.5) * 1.08, X = (i: number) => i / (n - 1 + ahead) * w, Y = (v: number) => 6 + (H - 26) * (1 - Math.max(0, v) / top), d = f.days ?? 0, hit = Math.min(ahead, d);
  const cone = `M${X(n - 1)} ${Y(f.now)}L${X(n + 1)} ${Y(f.now - f.noise + f.fast)}L${X(n - 1 + ahead)} ${Y(Math.max(0, f.now - f.noise + f.fast * ahead))}L${X(n - 1 + ahead)} ${Y(Math.max(0, f.now + f.noise + f.slow * ahead))}L${X(n + 1)} ${Y(f.now + f.noise + f.slow)}Z`, likely = d >= 1 && f.soonest !== null && f.latest !== null && f.latest < 1000 ? `likely ${Math.floor(f.soonest)} to ${Math.ceil(f.latest)} days` : null;
  const when = f.days !== null && d >= 1 ? short(Date.now() + d * DAY) : null;
  return (
    <li className="grid grid-cols-[minmax(190px,1fr)_minmax(0,3fr)_150px] items-center gap-8 border-b border-line py-5 max-lg:grid-cols-1 max-lg:gap-3">
      <div><h2 className="wide flex items-center gap-2.5 text-lg leading-tight"><Device name={f.device} size={20} />{f.device}</h2><p className="text-soft">{f.name}, {f.channel}</p><p className="mt-1">{f.now} % free, {Math.abs(f.perDay).toFixed(1)} points less every day</p></div>
      <div ref={ref}>{w > 0 && <svg width={w} height={H} role="img" aria-label={`Free space of ${f.device}, now ${f.now} percent`}>
        <rect x={0} y={Y(f.limit)} width={w} height={Y(0) - Y(f.limit)} fill="var(--color-down)" fillOpacity={0.12} /><line x1={0} x2={w} y1={Y(f.limit)} y2={Y(f.limit)} stroke="var(--color-down)" /><text x={0} y={Y(f.limit) - 5} fontSize={12.5} fill="var(--color-soft)">Limit {f.limit} %</text>
        <path d={'M' + f.points.map((v, i) => `${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('L')} fill="none" stroke="var(--color-ink)" strokeWidth={2} strokeLinejoin="round" />
        {d >= 1 && <><path d={cone} fill="var(--color-warn)" fillOpacity={0.22} /><line x1={X(n - 1)} y1={Y(f.now)} x2={X(n - 1 + hit)} y2={Y(f.now + f.perDay * hit)} stroke="var(--color-warn)" strokeWidth={2} strokeDasharray="5 5" />{d <= ahead && <circle cx={X(n - 1 + hit)} cy={Y(f.now + f.perDay * hit)} r={5} fill="var(--color-warn)" />}</>}
        <text x={0} y={H - 3} fontSize={12.5} fill="var(--color-soft)">{n} days ago</text><text x={X(n - 1)} y={H - 3} fontSize={12.5} textAnchor="middle" fill="var(--color-soft)">today</text>
      </svg>}</div>
      <div className="text-right max-lg:text-left"><p className={`num text-3xl leading-tight ${d < 14 ? 'text-down' : 'text-warn'}`}>{d < 1 ? 'now' : plural(Math.round(d), 'day')}</p><p className="text-sm text-soft">{when ? `around ${when}` : 'at the limit'}{likely && <span className="block">{likely}</span>}</p></div>
    </li>
  );
}

/* ---------- Blind spots ---------- */
const KINDS = { paused: 'Paused', ack: 'Acknowledged and still down', warning: 'Warning', unknown: 'Unknown', unusual: 'Unusual' } as const;
export function Gaps() {
  const { a, m, go } = useApp(), now = m.d.now, old = a.watch.filter((w) => w.kind !== 'unknown'), byGroup = countBy(a.dark.flatMap((d) => d.groups.map((g) => ({ g, d }))), (x) => x.g);
  const n = a.forgotten.length + byGroup.length + old.length;
  return (
    <>
      <Head title={n ? 'What PRTG does not tell you' : 'No blind spots found'}>Things that look fine in PRTG, but hide failures.</Head>
      <div className="space-y-12">
        {a.forgotten.length > 0 && <Section title="Forgotten devices" note="Down for more than a week without a break. They hide real problems between old red ones, so they are left out of your service numbers."><ul>{a.forgotten.map((v) => <li key={v.id} className="border-b border-line"><button type="button" onClick={() => go({ view: 'log', dev: v.id })} className="flex w-full items-baseline justify-between gap-6 py-3 text-left hover:bg-surface"><span><Device name={v.name} className="mr-2.5 align-[-4px] text-down" /><b className="font-semibold">{v.name}</b> <span className="text-soft">in {v.group}. Repair it, or pause or remove it in PRTG.</span></span><span className="num text-xl whitespace-nowrap text-down">{span(now - v.down.at(-1)![0])}</span></button></li>)}</ul></Section>}
        {byGroup.length > 0 && <Section title="Times PRTG saw nothing" note={`PRTG watched ${percent(a.seen)} of the time. The rest is missing from its reports, usually because a probe was off or asleep.`}><ul className="space-y-4">{byGroup.map(({ key, list }) => <li key={key} className="grid grid-cols-[minmax(130px,220px)_1fr_90px] items-center gap-5 max-sm:grid-cols-1 max-sm:gap-1.5"><span>{key} <span className="text-soft">{plural(list.length, 'time')}</span></span><Ticks tone="dark" from={a.from} to={a.to} items={list.map(({ d }) => ({ t: d.t, end: d.end, text: `${when(d.t)}\n${d.end >= now ? 'still unseen' : span(d.end - d.t)}\n${plural(d.sensors, 'sensor')} on ${d.devices.slice(0, 3).join(', ')}` }))} /><span className="num text-right max-sm:text-left">{span(list.reduce((s, x) => s + x.d.end - x.d.t, 0))}</span></li>)}</ul></Section>}
        {old.length > 0 && <Section title="Nobody is looking at these" note="Sensors that are paused, acknowledged or stuck in a warning. PRTG sends no new alarm for them."><div className="overflow-x-auto"><table className="w-full text-left"><tbody>{old.slice(0, 40).map((w) => <tr key={w.id} className="border-b border-line align-baseline"><td className="py-3 pr-5 whitespace-nowrap"><span className={w.kind === 'warning' || w.kind === 'unusual' ? 'text-warn' : 'text-dark'}>{KINDS[w.kind]}</span></td><td className="py-3 pr-5"><b className="font-semibold">{w.sensor}</b> on {w.device}<span className="block text-soft">{w.text}</span></td><td className="num py-3 text-right whitespace-nowrap">{w.since ? `for ${span(now - w.since)}` : 'since before the log'}</td></tr>)}</tbody></table></div></Section>}
        {a.warned.length > 0 && <Section title="Early warnings" note="These sensors showed a warning at least 30 minutes before they failed. Add a notification for the Warning state in PRTG and you get that time to react."><ul>{countBy(a.warned, (f) => f.id).slice(0, 8).map(({ key, list }) => <li key={key} className="flex items-baseline justify-between gap-6 border-b border-line py-3"><span><b className="font-semibold">{list[0].sensor}</b> on {list[0].device} <span className="text-soft">{plural(list.length, 'time')}</span></span><span className="text-right whitespace-nowrap"><span className="num text-xl">{span(median(list.map((f) => f.warned)))}</span><span className="block text-sm text-soft">head start</span></span></li>)}</ul></Section>}
        {a.noPing.length > 0 && <Section title="Devices without a Ping sensor" note="Without Ping, nobody can tell a dead device from a broken service. Add one Ping sensor to each."><p>{a.noPing.slice(0, 30).map((v) => v.name).join(', ')}{a.noPing.length > 30 && ` and ${a.noPing.length - 30} more`}</p></Section>}
      </div>
    </>
  );
}

/* ---------- Error log ---------- */
export function Log() {
  const { a, m, nav, go } = useApp(), [mode, setMode] = useState<'same' | 'each'>('each'), [shown, setShown] = useState(100), [pattern, setPattern] = useState<string | null>(null), cause = nav.cause ? a.causes.find((c) => c.key === nav.cause) : null, dev = nav.dev === undefined ? null : m.devices.get(nav.dev), q = nav.q ?? '';
  const set = (p: object) => { setShown(100); go({ ...nav, failure: undefined, ...p }); };
  const base = useMemo(() => { const ids = cause && new Set(cause.list); return a.failures.filter((f) => (!ids || ids.has(f)) && (!dev || f.dev === dev.id)); }, [a, cause, dev]);
  const list = useMemo(() => { const words = q.toLowerCase().split(/\s+/).filter(Boolean); return base.filter((f) => (!nav.why || f.why.id === nav.why) && (!nav.still || f.end === null) && (!pattern || f.pattern === pattern) && words.every((w) => `${f.device} ${f.sensor} ${f.group} ${f.text} ${f.why.label}`.toLowerCase().includes(w))).reverse(); }, [base, q, nav.why, nav.still, pattern]);
  const kinds = new Set(base.map((f) => f.why.id)), same = useMemo(() => countBy(list, (f) => f.pattern), [list]);
  const csv = () => {
    // A leading = + - @ would run as a formula in Excel, so it gets a quote in front.
    const cell = (v: unknown) => { let s = String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }, iso = (t: number) => new Date(t - new Date(t).getTimezoneOffset() * MIN).toISOString().slice(0, 19).replace('T', ' ');
    saveFile(`prtg-errors-${iso(m.d.now).slice(0, 10)}.csv`, 'text/csv', '\ufeff' + [[...(m.d.sites ? ['Server'] : []), 'Started', 'Ended', 'Minutes down', 'Group', 'Device', 'Sensor', 'Kind of error', 'PRTG message'], ...list.map((f) => [...(m.d.sites ? [m.d.sites[siteOf(f.id)].name] : []), iso(f.t), f.end ? iso(f.end) : 'still down', Math.round(f.len / MIN), f.group, f.device, f.sensor, f.why.label, f.text])].map((l) => l.map(cell).join(';')).join('\r\n'));
  };
  const Chip = ({ text, off }: { text: string; off: () => void }) => <button type="button" onClick={off} className="rounded-full bg-raised px-3.5 py-1.5 text-sm hover:bg-line">{text} ✕</button>;
  return (
    <>
      <Head title={dev ? `What went wrong on ${dev.name}` : 'Every error, in plain words'}>Click a failure to see what it means, what to check and what else failed at that moment.</Head>
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-56 flex-1 sm:max-w-sm"><Search size={17} className="absolute top-3 left-3 text-soft" /><input type="search" aria-label="Search the error log" placeholder="Search device, sensor or error" className="field w-full pl-9!" value={q} onChange={(e) => set({ q: e.target.value })} /></label>
        <select aria-label="Kind of error" className="field" value={nav.why ?? ''} onChange={(e) => set({ why: e.target.value || undefined })}><option value="">All kinds of errors</option>{REASONS.filter((r) => kinds.has(r.id) || r.id === nav.why).map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select>
        <Pills label="Show" value={mode} onChange={(v) => { setMode(v); setPattern(null); setShown(100); }} items={[['each', 'Every failure'], ['same', 'Same errors together']]} />
        <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-ink" checked={!!nav.still} onChange={(e) => set({ still: e.target.checked || undefined })} />Still down</label>
        <Button className="ml-auto" onClick={csv}><Download size={16} />Excel</Button>
      </div>
      <div className="mt-4 mb-2 flex flex-wrap items-center gap-3 text-soft"><span>{mode === 'same' ? plural(same.length, 'different error') : plural(list.length, 'failure')}</span>{cause && <Chip text={cause.title} off={() => set({ cause: undefined })} />}{dev && <Chip text={dev.name} off={() => set({ dev: undefined })} />}{pattern && <Chip text="Only this error" off={() => setPattern(null)} />}</div>
      {!list.length ? <Empty>No failure matches. Try another word or a longer period.</Empty> : (
        <div className="overflow-x-auto"><table className="w-full text-left">
          <thead className="text-sm text-soft"><tr className="border-b border-line">{(mode === 'same' ? ['Times', 'Error', 'Sensors', 'Last seen'] : ['Started', 'Sensor', 'What went wrong', 'Down for']).map((t) => <th key={t} className="py-2 pr-6 font-medium whitespace-nowrap">{t}</th>)}</tr></thead>
          <tbody>
            {mode === 'same' ? same.slice(0, shown).map(({ key, list: l }) => <tr key={key} onClick={() => { setPattern(key); setMode('each'); }} className="cursor-pointer border-b border-line align-baseline hover:bg-surface"><td className="num py-3 pr-6 text-xl">{l.length.toLocaleString('en')}</td><td className="w-full py-3 pr-6"><button type="button" className="font-semibold">{l[0].why.label}</button><span className="block break-words text-soft">{l[0].text || 'PRTG recorded no message'}</span></td><td className="num py-3 pr-6">{new Set(l.map((f) => f.id)).size}</td><td className="py-3 whitespace-nowrap">{when(l[0].t)}</td></tr>)
              : list.slice(0, shown).map((f) => <tr key={f.id + '|' + f.t} onClick={() => go({ ...nav, failure: f })} className="cursor-pointer border-b border-line align-baseline hover:bg-surface"><td className="py-3 pr-6 whitespace-nowrap tabular-nums">{when(f.t)}</td><td className="min-w-40 py-3 pr-6"><button type="button" className="text-left font-semibold">{f.sensor}</button><span className="flex items-center gap-1.5 whitespace-nowrap text-soft"><Device name={f.device} size={14} />{f.device}</span></td><td className="w-full min-w-60 py-3 pr-6">{f.why.label}<span className="line-clamp-2 break-words text-soft">{f.text}</span></td><td className={`num py-3 whitespace-nowrap ${f.end === null ? 'text-down' : ''}`}>{span(f.len)}{f.end === null && <span className="block text-sm font-normal">still down</span>}</td></tr>)}
          </tbody></table></div>)}
      {(mode === 'same' ? same.length : list.length) > shown && <Button className="mt-5" onClick={() => setShown(shown + 200)}>Show more</Button>}
    </>
  );
}
export function FailureDetail({ f }: { f: Failure }) {
  const { a, m, mail, go } = useApp(), site = m.d.sites?.[siteOf(f.id)], url = site ? site.url : m.d.server, by = mail.alarms.find((x) => x.id === f.id && x.start * 1000 === f.t)?.by, fix = mail.rules.find((x) => x.key === by), hist = a.failures.filter((x) => x.id === f.id), same = f.inc.list.filter((x) => x !== f), cause = a.causes.find((c) => c.list.includes(f));
  return (
    <>
      <Device name={f.device} size={44} className="mb-3 text-ink" cutout="var(--color-surface)" /><h2 className="wide pr-10 text-2xl leading-tight">{f.sensor} on {f.device}</h2>
      <p className={`mt-2 font-medium ${f.end === null ? 'text-down' : 'text-up'}`}>{f.end === null ? `Still down, since ${span(f.len)}` : `Recovered after ${span(f.len)}`}</p>
      <p className="text-soft">{full(f.t)}, {f.group}{site && ` on ${site.name}`}</p><Quote>{f.text || 'PRTG recorded no message'}</Quote>
      <H3>{f.why.label}</H3><p>{f.why.means}</p><H3>What to check</H3><Steps items={f.why.checks} />
      {f.warned >= 30 * MIN && <p className="mt-5 rounded-lg bg-raised px-4 py-3">The sensor already showed a warning {span(f.warned)} earlier.</p>}
      {fix && <p className="mt-5 rounded-lg bg-raised px-4 py-3">You probably did not need an email for this one. <button type="button" className="text-left underline underline-offset-4" onClick={() => go({ view: 'emails', fix: fix.key })}>{words(mail, fix).title}</button></p>}
      <H3>This sensor in the period</H3><Ticks from={a.from} to={a.to} height={28} items={hist.map((x) => ({ t: x.t, end: x.t + x.len, on: x === f, text: `${when(x.t)}\n${x.end === null ? 'still down' : span(x.len)}` }))} />
      <p className="mt-2 text-soft">{hist.length > 1 ? `${plural(hist.length, 'failure')}, usually for ${span(median(hist.map((x) => x.len)))}.` : 'Its only failure in this period.'}</p>
      <H3>Failed at the same time</H3>{same.length ? <Spread list={f.inc.list} from={f.inc.t} to={f.inc.end} /> : <p className="text-soft">Nothing else. The problem is probably only here.</p>}
      <div className="mt-7 flex flex-wrap gap-3">{cause && <Button onClick={() => go({ view: 'causes', cause: cause.key })}>See the cause</Button>}{!m.d.sample && /^https?:\/\//.test(url) && <a className="inline-flex items-center gap-2 rounded-lg bg-raised px-4 py-2 font-medium hover:bg-line" href={`${url}/sensor.htm?id=${rawId(f.id)}`} target="_blank" rel="noopener noreferrer">Open in PRTG<ExternalLink size={16} /></a>}</div>
    </>
  );
}

/* ---------- Report ---------- */
export function Report() {
  const { a, m, settings } = useApp(), known = a.services.filter((s) => s.known), hit = known.filter((s) => s.ok).length, dim = a.services.length - known.length, soon = a.forecasts.filter((f) => f.days !== null && f.days < 90).slice(0, 4), top = a.causes.slice(0, 5), H = ({ children }: { children: ReactNode }) => <h2 className="wide mt-9 mb-3 text-lg">{children}</h2>;
  const quick = a.findings.filter((f) => f.key !== 'cause' && f.key !== 'sla').slice(0, 5);
  return (
    <>
      <div className="noprint mb-6 flex flex-wrap items-center justify-between gap-4"><p className="text-soft">One page for your manager or your customer. It uses the period you selected.</p><Button strong onClick={() => print()}><Printer size={17} />Print or save as PDF</Button></div>
      <article className="sheet mx-auto max-w-[860px] rounded-xl px-14 py-12 shadow-2xl max-sm:px-6">
        <p className="faint">IT service report, {date(a.start)} to {date(a.to)}{m.d.sites && `. ${m.d.sites.filter((s) => s.on).map((s) => s.name).join(', ')}`}{m.d.sample && '. Demo environment · Simulated data'}</p>
        <h1 className="wide mt-2 text-[34px] leading-[1.1]">{!known.length ? 'Not enough data to judge the services' : hit === known.length && !dim ? 'All services met their target' : `${hit} of ${known.length} services met their target`}</h1>
        <p className="mt-4 text-base">Services were interrupted for {span(a.lost)} in total{a.cost !== null && <>, which cost about <b>{money(a.cost, settings.currency)}</b></>}. {headline(a)}.{dim > 0 && ` ${plural(dim, 'service')} could not be judged, because PRTG did not watch ${dim === 1 ? 'it' : 'them'} enough.`}</p>
        <H>Services</H>
        <div className="overflow-x-auto"><table className="w-full text-left"><thead className="faint text-sm"><tr className="rule border-b">{['Service', 'Uptime', 'Target', 'Interrupted', ...(a.cost !== null ? ['Cost'] : []), 'Result'].map((t) => <th key={t} className="py-1.5 pr-4 font-medium">{t}</th>)}</tr></thead><tbody>{a.services.map((s) => <tr key={s.name} className="rule border-b"><td className="py-2 pr-4 font-semibold">{s.name}</td><td className="num py-2 pr-4">{s.known ? percent(s.share) : 'unknown'}</td><td className="num py-2 pr-4">{s.target} %</td><td className="py-2 pr-4">{span(s.lost)}</td>{a.cost !== null && <td className="num py-2 pr-4">{s.cost === null ? '' : money(s.cost, settings.currency)}</td>}<td className="py-2 font-semibold" style={{ color: !s.known ? '#3f62a3' : s.ok ? '#177a4c' : '#c22d20' }}>{!s.known ? 'Unknown' : s.ok ? 'Met' : 'Missed'}</td></tr>)}</tbody></table></div>
        {top.length > 0 && <><H>Main causes</H><ol className="space-y-2.5">{top.map((c, i) => <li key={c.key} className="grid grid-cols-[22px_1fr_auto] gap-x-2"><span className="num">{i + 1}</span><span><b>{c.title}</b><span className="faint block">{c.checks[0]}</span></span><span className="text-right">{c.outage ? span(c.outage) : 'no lost time'}<span className="faint block text-sm">{plural(c.list.length, 'alarm')}</span></span></li>)}</ol></>}
        {soon.length > 0 && <><H>What comes next</H><ul className="space-y-1">{soon.map((f) => <li key={f.id + f.channel}><b>{f.device}</b>: {f.name} {f.days! < 1 ? 'is at its limit now' : `reaches its limit in about ${plural(Math.round(f.days!), 'day')}`} ({f.now} % free).</li>)}</ul></>}
        {quick.length > 0 && <><H>Recommended</H><ul className="space-y-2">{quick.map((f) => <li key={f.key}><b>{f.title}.</b> {f.text}</li>)}</ul></>}
        <p className="faint rule mt-10 border-t pt-3 text-sm">A service counts as interrupted while at least one of its devices is down. PRTG watched {percent(a.seen)} of the time. Made with Insights for PRTG.</p>
      </article>
    </>
  );
}
