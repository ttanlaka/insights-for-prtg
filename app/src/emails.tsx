// Which alarm emails could probably be avoided, and which settings in PRTG would stop them.
import { ChevronRight, ClipboardList, Play, Square } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from 'react';
import { plural, type MailChoice } from './analysis.ts';
import { saveFile } from './data.ts';
import { kindOf } from './devices.tsx';
import { Days, Loudest, perWeek, Proof, Waiting } from './mailcharts.tsx';
import { analyse, wait, words, type Alarm, type Result, type Rule } from './noise.ts';
import { pileHeight, pitchFor, Stage } from './stage.tsx';
import { Button, date, Drawer, Num, useApp, useWidth, type Theme } from './ui.tsx';

const WAITS = [0, 30, 60, 120, 300, 600, 900, 1800, 3600];
const Switch = ({ on, label, onChange }: { on: boolean; label: string; onChange: () => void }) => <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onChange} className={`relative mt-0.5 h-[22px] w-10 flex-none rounded-full transition-colors ${on ? 'bg-ink' : 'bg-edge'}`}><span className={`absolute top-[3px] left-[3px] size-4 rounded-full bg-bg transition-transform ${on ? 'translate-x-[18px]' : ''}`} /></button>;

/** Runs through the period and tells at which moment the replay is. */
function useReplay(r: Result): [number | null, () => void] {
  const [clock, set] = useState<number | null>(null), [on, run] = useState(false);
  useEffect(() => { if (!on) return; let raf = 0, first = 0; const f = (n: number) => { first ||= n; const p = (n - first) / 13000; if (p >= 1) { set(null); run(false); return; } set(r.from + (r.to - r.from) * p); raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf); }, [on]);   // eslint-disable-line
  return [clock, () => { set(on ? null : r.from); run(!on); }];
}

/** Who depends on whom, as a small drawing. */
function Chain({ r, x, big }: { r: Result; x: Rule; big?: boolean }) {
  const l = x.kind === 'dep' ? x.members!.map((d) => r.devices.get(d)!) : x.parts.map((p) => p.name.split(',')[0]), max = big ? 6 : 5, s = big ? 34 : 24, shown = l.slice(0, max), H = s + (big ? 26 : 0), gap = big ? 74 : 32, x0 = x.kind === 'dep' ? (big ? 104 : 54) : 0, cut = (n: string) => (n.length > 11 ? n.slice(0, 10) + '…' : n), y = s / 2;
  const use = (n: string, cx: number, tone: string) => <g key={cx} style={{ color: tone, ['--cut' as string]: big ? 'var(--color-surface)' : 'var(--color-bg)' }}><use href={'#dev-' + kindOf(n)} x={cx} y={0} width={s} height={s} />{big && <text x={cx + s / 2} y={H - 6} textAnchor="middle" fontSize={11.5} fill="var(--color-soft)">{cut(n)}</text>}</g>;
  return <svg width={x0 + shown.length * gap + 44 + (big ? 20 : 0)} height={H} viewBox={`${big ? -20 : 0} 0 ${x0 + shown.length * gap + 44 + (big ? 20 : 0)} ${H}`} className="max-w-full" aria-hidden>
    {x.kind === 'dep' && <>{use(r.devices.get(x.master!)!, 0, 'var(--color-ink)')}<path d={`M${s + 7} ${y}H${x0 - 9}m-5-4 5 4-5 4`} fill="none" stroke="var(--color-soft)" strokeWidth={1.8} /></>}
    {shown.map((n, i) => use(n, x0 + i * gap, 'var(--color-mute)'))}{l.length > max && <text x={x0 + max * gap} y={y + 4.5} fontSize={13} fill="var(--color-soft)">+{l.length - max}</text>}
  </svg>;
}

/** The inbox on the left, the fixes on the right. */
function Piles({ r, theme, clock, toggle, off, open }: { r: Result; theme: Theme; clock: number | null; toggle: (k: string) => void; off: string[]; open: (x: Rule) => void }) {
  const [inbox, iw] = useWidth<HTMLDivElement>(), [side, sw] = useWidth<HTMLDivElement>(), [hot, setHot] = useState<string | null>(null), pitch = pitchFor(r.before, iw || 500), text = useMemo(() => new Map(r.rules.map((x) => [x.key, words(r, x).title])), [r]);
  const count = (key: string) => { if (clock === null) return r.alarms.reduce((n, a) => n + +(a.by === key), 0); let n = 0; for (const a of r.alarms) { if (a.start > clock) break; if (a.by === key) n++; } return n; };
  const why = (a: Alarm) => (a.by ? `Stopped by: ${text.get(a.by)}` : 'Still sent');
  return (
    <Stage r={r} pitch={pitch} clock={clock} hot={hot} theme={theme} why={why} className="grid grid-cols-[minmax(0,5fr)_minmax(0,6fr)] gap-x-14 gap-y-10 max-lg:grid-cols-1">
      <section>
        <p className="flex items-baseline gap-3"><span className="num text-[44px] leading-none text-down">{count('').toLocaleString('en')}</span><span className="text-soft">still sent{clock === null && r.after < r.before && `, ${Math.round((r.before - r.after) / r.before * 100)} % fewer`}</span></p>
        {/* The inbox is a computer screen. It is big enough for all emails, so a clean inbox looks clean. */}
        <div className="mt-5 rounded-2xl border border-edge bg-raised p-2.5">
          <div className="overflow-hidden rounded-lg bg-bg">
            <div className="flex items-center gap-2 border-b border-line px-4 py-2 text-sm text-soft"><i className="size-2.5 rounded-full bg-edge" /><i className="size-2.5 rounded-full bg-edge" /><i className="size-2.5 rounded-full bg-edge" /><span className="ml-2">Your inbox</span></div>
            <div className="px-4 pt-4 pb-3"><div ref={inbox} data-pile="inbox" style={{ height: pileHeight(r.before, iw || 500, pitch) }} /></div>
          </div>
        </div>
        <div aria-hidden className="mx-auto h-9 w-24 bg-raised [clip-path:polygon(12%_0,88%_0,100%_100%,0_100%)]" /><div aria-hidden className="mx-auto h-1.5 w-52 rounded-full bg-edge" />
      </section>
      <section>
        <p className="flex items-baseline gap-3"><span className="num text-[44px] leading-none">{(clock === null ? r.before - r.after : r.alarms.reduce((n, a) => n + +(!!a.by && a.start <= clock), 0)).toLocaleString('en')}</span><span className="text-soft">stopped by these fixes</span></p>
        <div ref={side} className="mt-5">
          {!r.rules.length && <p className="text-soft">Nothing to fix. Every email in this period had its own reason.</p>}
          {r.rules.map((x) => { const on = !off.includes(x.key), t = words(r, x); return (
            <article key={x.key} className="border-t border-line py-3.5" onPointerEnter={() => setHot(on ? x.key : null)} onPointerLeave={() => setHot(null)}>
              <div className="flex items-start gap-3.5">
                <Switch on={on} label={t.title} onChange={() => { setHot(null); toggle(x.key); }} />
                <button type="button" onClick={() => open(x)} className={`group min-w-0 flex-1 text-left font-semibold ${on ? '' : 'text-soft'}`}><span className="group-hover:underline group-hover:underline-offset-4">{t.title.slice(0, t.title.lastIndexOf(' ') + 1)}<span className="whitespace-nowrap">{t.title.slice(t.title.lastIndexOf(' ') + 1)}<ChevronRight size={16} className="ml-1 inline align-[-3px] text-soft" /></span></span>{x.unsure && <span className="block text-sm font-normal text-warn">Please check which one comes first</span>}<span className="mt-2 block"><Chain r={r} x={x} /></span></button>
                <span className="num text-lg leading-6 whitespace-nowrap">{on ? count(x.key).toLocaleString('en') : <span className="text-soft">would stop {x.saves}</span>}</span>
              </div>
              <div data-pile={x.key} className="mt-2.5" style={{ height: on ? pileHeight(x.saves, sw || 500, pitch) : 0 }} />
            </article>); })}
        </div>
      </section>
    </Stage>
  );
}

/** The setting and its effect, before and after. */
function Compare({ r, x, on }: { r: Result; x: Rule; on: boolean }) {
  const with_ = on ? r.after : r.after - x.saves, without = with_ + x.saves, ping = x.kind === 'dep' ? `${r.sensors.get(r.ping.get(x.master!)!)!.name} on ${r.devices.get(x.master!)}` : '';
  // The busiest ten minutes: how many emails this one fix stops at once.
  const l = r.alarms.filter((a) => a.by === x.key).map((a) => a.start); let most = 0; for (let i = 0, j = 0; i < l.length; i++) { while (l[i] - l[j] > 600) j++; most = Math.max(most, i - j + 1); }
  const rows: [string, string, string][] = [
    x.kind === 'dep' ? ['Dependency', 'Parent object', ping] : x.kind === 'own' ? ['Ping sensor', 'A normal sensor', 'Master sensor for parent'] : ['Waiting time', wait(r.delay), '5 minutes'],
    ['Emails in this period', without.toLocaleString('en'), with_.toLocaleString('en')],
    ...(on && most > 1 && x.kind !== 'flap' ? [['Emails in the worst 10 minutes', `${most + 1} or more`, '1 or more'] as [string, string, string]] : []),
    ['You hear about a real failure', `after ${wait(r.delay)}`, x.kind === 'flap' ? 'after 5 minutes on these sensors' : 'no change, from the master sensor'],
  ];
  return (
    <div className="mt-6 overflow-x-auto"><table className="w-full text-left"><thead className="text-sm text-soft"><tr className="border-b border-line"><th className="py-1.5 pr-4 font-medium"><span className="sr-only">Setting</span></th><th className="py-1.5 pr-4 font-medium">Before</th><th className="py-1.5 font-medium">After</th></tr></thead>
      <tbody>{rows.map(([t, a, b]) => <tr key={t} className="border-b border-line align-baseline"><th scope="row" className="py-2.5 pr-4 font-normal text-soft">{t}</th><td className="py-2.5 pr-4">{a}</td><td className="py-2.5 font-semibold">{b}</td></tr>)}</tbody></table>
      <p className="mt-2 text-sm text-soft">"Before" is the PRTG default. The app cannot read your current setting.</p></div>
  );
}

function Detail({ r, x, on, toggle, swap }: { r: Result; x: Rule; on: boolean; toggle: () => void; swap: (dev: number) => void }) {
  const t = words(r, x), H = ({ children }: { children: ReactNode }) => <h3 className="wide mt-7 mb-2 text-base">{children}</h3>;
  return (
    <>
      <h2 className="wide pr-10 text-2xl leading-tight">{t.title}</h2><div className="mt-5"><Chain r={r} x={x} big /></div><p className="mt-4">{t.why}</p>
      <p className="mt-5 flex items-center gap-3.5"><Switch on={on} label={t.title} onChange={toggle} /><span><b className="num text-xl">{plural(x.saves, 'email')}</b> {on ? 'stopped' : 'would be stopped'}, estimated</span></p>
      <Compare r={r} x={x} on={on} />
      {t.note && <p className="mt-5 rounded-lg bg-raised px-4 py-3">{t.note}</p>}
      {x.unsure && <div className="mt-4"><p className="mb-2">Which one do the others need to work?</p><div className="flex flex-wrap gap-2"><span className="rounded-full bg-ink px-3.5 py-1.5 font-medium text-bg">{r.devices.get(x.master!)}</span>{x.members!.slice(0, 6).map((d) => <button key={d} type="button" onClick={() => swap(d)} className="rounded-full bg-raised px-3.5 py-1.5 font-medium hover:bg-line">{r.devices.get(d)}</button>)}</div></div>}
      {x.kind === 'dep' ? <><H>The proof</H><p className="mb-4 text-soft">Each column is one failure of {r.devices.get(x.master!)}. A filled box means the device failed within 5 minutes of it.</p><Proof r={r} rule={x} /></>
        : <><H>{x.kind === 'own' ? 'Devices' : 'Sensors'}</H><ul>{x.parts.slice(0, 14).map((p) => <li key={p.name} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_40px] items-center gap-4 py-1"><span className="truncate" title={p.name}>{p.name}</span><span className="h-2.5"><span className="block h-full rounded-xs bg-mute" style={{ width: `${p.n / x.parts[0].n * 100}%` }} /></span><span className="num text-right">{p.n}</span></li>)}</ul>{x.parts.length > 14 && <p className="text-soft">and {x.parts.length - 14} more</p>}</>}
      <H>How to set it in PRTG</H><ol className="list-decimal space-y-1.5 pl-5 marker:text-soft">{t.steps.map((s) => <li key={s}>{s}</li>)}</ol>
      <p className="mt-5 text-soft">Try it on one device first. The suggestion comes from what happened, not from your network plan.</p>
    </>
  );
}

const todo = (r: Result, rules: Rule[]) => [`PRTG alarm emails: ${r.before} in ${Math.max(1, Math.round((r.to - r.from) / 86400))} days, ${r.after} with these changes`, ...rules.flatMap((x, i) => { const t = words(r, x), l = x.kind === 'dep' ? x.members!.map((d) => r.devices.get(d)!) : x.parts.map((p) => p.name); return ['', `${i + 1}. ${t.title} (${x.saves} fewer)`, `   ${t.why}`, ...(l.length > 1 ? [`   For: ${l.join(', ')}`] : []), ...t.steps.map((s) => `   - ${s}`), ...(t.note ? [`   Note: ${t.note}`] : [])]; })].join('\r\n');

export function Emails() {
  const { m, a, mail: r, nav, go, settings, setSettings, theme } = useApp(), c = settings.mail ?? {}, off = c.off ?? [], [copied, setCopied] = useState(false), slow = useDeferredValue(c);
  const curve = useMemo(() => { const l = WAITS.map((delay) => analyse(m, a.from, a.to, { ...slow, delay, parents: settings.parents })); return { before: l.map((x) => x.before), after: l.map((x) => x.after) }; }, [m, a.from, a.to, slow, settings.parents]);
  const [clock, replay] = useReplay(r), on = r.rules.filter((x) => !off.includes(x.key)), x = r.rules.find((y) => y.key === nav.fix), open = (fix?: string) => go({ view: 'emails', fix });
  const change = (p: MailChoice) => { if (clock !== null) replay(); setSettings({ ...settings, mail: { ...c, ...p } }); }, toggle = (k: string) => change({ off: off.includes(k) ? off.filter((y) => y !== k) : [...off, k] });
  const copy = async () => { try { await navigator.clipboard.writeText(todo(r, on)); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { saveFile('prtg-email-fixes.txt', 'text/plain', todo(r, on)); } };
  return (
    <>
        <h1 className="wide max-w-[20ch] text-[clamp(28px,2.5vw,42px)] leading-[1.06]">{!r.before ? 'No alarm emails in this period' : <>About <Num value={r.before} show={(n) => Math.round(n).toLocaleString('en')} /> alarm {r.before === 1 ? 'email' : 'emails'} {r.after < r.before ? <>could have been <span className="text-down"><Num value={r.after} show={(n) => Math.round(n).toLocaleString('en')} /></span></> : on.length || !r.rules.length ? 'and no obvious noise' : 'with every fix switched off'}</>}</h1>
        <p className="mt-3 max-w-[75ch] text-base text-soft">An estimate: the app counts one email for every failure longer than your waiting time. It cannot see your real notification settings. Switch a fix off and its emails come back.</p>
        <div className="mt-6 mb-10 flex flex-wrap items-center gap-x-6 gap-y-3">
          <button type="button" onClick={replay} disabled={!r.before} className="inline-flex items-center gap-2 rounded-full bg-ink py-1.5 pr-4 pl-3.5 font-medium text-bg hover:opacity-85">{clock !== null ? <Square size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}{clock !== null ? 'Stop' : 'Replay the period'}</button>
          {clock !== null ? <span className="num text-lg">{date(clock * 1000)}</span> : on.length > 0 && <Button className="py-1.5!" onClick={copy}><ClipboardList size={16} />{copied ? 'Copied' : 'Copy as to-do list'}</Button>}
          <label className="ml-auto flex flex-wrap items-center gap-2.5 text-soft max-lg:ml-0">Your PRTG waits<select className="field py-1.5 text-ink" value={r.delay} onChange={(e) => change({ delay: +e.target.value })}>{[...new Set([...WAITS, r.delay])].sort((a, b) => a - b).map((s) => <option key={s} value={s}>{s ? wait(s) : 'not at all'}</option>)}</select>before it sends</label>
        </div>
        {r.before > 0 && <Piles r={r} theme={theme} clock={clock} toggle={toggle} off={off} open={(y) => open(y.key)} />}
        {r.before > 0 && <>
          <section className="mt-12"><div className="mb-3 flex flex-wrap items-baseline gap-x-6 gap-y-1"><h2 className="wide text-xl">{perWeek(r) ? 'Emails per week' : 'Emails per day'}</h2><p className="flex gap-5 text-sm text-soft"><span><i className="mr-2 inline-block h-3 w-1 bg-down align-[-1px]" />Still sent</span><span><i className="mr-2 inline-block h-3 w-1 bg-mute align-[-1px]" />Stopped</span></p></div><Days r={r} clock={clock} /></section>
          <div className="mt-14 grid grid-cols-2 gap-x-14 gap-y-12 max-lg:grid-cols-1">
            <section><h2 className="wide text-xl">What if PRTG waits longer?</h2><p className="mt-1 mb-4 max-w-[60ch] text-soft">Waiting stops short failures, but you also hear about real ones later. Grey is without fixes, red is with the chosen ones. Move the slider to try it.</p><Waiting steps={WAITS} now={r.delay} {...curve} onPick={(delay) => change({ delay })} /></section>
            <section><h2 className="wide text-xl">Loudest sensors</h2><p className="mt-1 mb-2 text-soft">How many of their emails would still arrive.</p><Loudest r={r} /></section>
          </div>
          <details className="mt-14 border-t border-line pt-4"><summary className="cursor-pointer font-medium marker:text-soft">How this is counted</summary>
            <ul className="mt-4 max-w-[90ch] list-disc space-y-1.5 pl-5 text-soft">
              <li>This app cannot see your notification settings, so it counts one email for every time a sensor was down for at least the waiting time. Your real number is different if your triggers send more, fewer or no emails.</li>
              <li>An email only counts as stopped if the sensor it would depend on was down at the same time and sent its own email. If a sensor stayed down more than 5 minutes longer, its email still counts.</li>
              <li>Devices fail together when they go down within 5 minutes of each other, at least 3 times and in at least 80 % of the cases.</li>
              <li>A sensor flaps when it has 5 short failures within 24 hours.</li>
              <li>{plural(r.tooShort, 'shorter failure')} sent nothing and {r.tooShort === 1 ? 'is' : 'are'} not counted.</li>
              {r.noPing > 0 && <li>{plural(r.noPing, 'device')} without a Ping sensor cannot get a suggestion for dependencies.</li>}
            </ul></details></>}
      <Drawer open={!!x} onClose={() => open()} label={x ? words(r, x).title : ''}>{x && <Detail r={r} x={x} on={!off.includes(x.key)} toggle={() => toggle(x.key)} swap={(d) => { change({ first: [d, ...(c.first ?? []).filter((y) => y !== d && y !== x.master)] }); open('dep' + d); }} />}</Drawer>
    </>
  );
}
