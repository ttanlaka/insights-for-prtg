// The start page: one widget for every question people ask first.
import { ArrowRight, CircleCheck, CircleHelp, CircleX, Eye, HardDrive, Layers, ListChecks, Mail, MonitorCheck, ServerCrash, Target, type LucideIcon } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { countBy, headline, money, percent, plural, span, type Finding } from './analysis.ts';
import { Device } from './devices.tsx';
import { Num, useApp, type Nav } from './ui.tsx';
import { states, Wall } from './wall.tsx';

const Title = ({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) => <h2 className="flex items-center gap-2.5 font-semibold"><Icon size={18} className="flex-none text-soft" />{children}</h2>;
/** A widget. The whole card opens the screen behind it. */
function Card({ icon, title, to, more, children, className = '' }: { icon: LucideIcon; title: string; to: Nav; more: string; children: ReactNode; className?: string }) {
  const { go } = useApp();
  return (
    <section className={`relative flex min-w-0 flex-col rounded-xl border border-line bg-surface p-5 transition-colors hover:border-edge ${className}`}>
      <Title icon={icon}>{title}</Title><div className="mt-3 mb-4 flex-1">{children}</div>
      <button type="button" onClick={() => go(to)} className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-soft after:absolute after:inset-0 after:rounded-xl hover:text-ink">{more}<ArrowRight size={15} /></button>
    </section>
  );
}
const Big = ({ children, tone = '' }: { children: ReactNode; tone?: string }) => <span className={`num block text-[34px] leading-none ${tone}`}>{children}</span>;

/** A small screen with 40 envelopes. The red ones are still needed. */
function Inbox({ share }: { share: number }) {
  const red = Math.max(share > 0 ? 1 : 0, Math.round(share * 40));
  return (
    <svg viewBox="0 0 150 104" className="w-[132px] flex-none" aria-hidden>
      <rect x={1} y={1} width={148} height={84} rx={7} fill="var(--color-raised)" stroke="var(--color-edge)" /><rect x={7} y={7} width={136} height={72} rx={3} fill="var(--color-bg)" /><path d="M64 85h22l4 12H60z" fill="var(--color-raised)" /><rect x={48} y={97} width={54} height={4} rx={2} fill="var(--color-edge)" />
      {Array.from({ length: 40 }, (_, i) => { const x = 13 + (i % 8) * 16, y = 12.5 + Math.floor(i / 8) * 12.8; return <g key={i}><rect x={x} y={y} width={12} height={8.6} rx={1.2} fill={i < red ? 'var(--color-down)' : 'var(--color-mute)'} /><path d={`M${x + 1.5} ${y + 1.8}l4.500 3.400 4.500-3.400`} fill="none" stroke="var(--color-bg)" strokeWidth={1.1} /></g>; })}
    </svg>
  );
}

const ICON: Record<string, LucideIcon> = { open: ServerCrash, forgotten: ServerCrash, full: HardDrive, sla: Target, cause: Layers, dark: Eye, mail: Mail, noise: Mail };
const tone = (f: Finding) => (f.tone === 'red' ? 'text-down' : f.tone === 'amber' ? 'text-warn' : 'text-dark');

export function Home() {
  const { m, a, mail, go, settings } = useApp(), now = useMemo(() => [...states(m)].map(([id, s]) => ({ v: m.devices.get(id)!, s: s.state })), [m]), down = now.filter((x) => x.s === 'down'), look = [...down, ...now.filter((x) => x.s === 'warn')];
  const active = a.services.filter((s) => s.window > 0), known = active.filter((s) => s.known), hit = known.filter((s) => s.ok).length, disk = a.forecasts[0], top = countBy(a.failures, (f) => f.dev).slice(0, 8);
  return (
    <>
      <h1 className="wide max-w-[24ch] text-[clamp(32px,3.2vw,54px)] leading-[1]">{headline(a)}</h1>
      <div className="mt-8 grid grid-cols-4 gap-4 max-xl:grid-cols-2 max-md:grid-cols-1">
        <Card icon={MonitorCheck} title="Right now" to={{ view: 'log', still: true }} more="See the open alarms">
          <Big tone={down.length ? 'text-down' : 'text-up'}>{down.length ? <Num value={down.length} show={(n) => String(Math.round(n))} /> : 'All up'}</Big>
          <p className="mt-1 text-soft">{down.length ? `of ${plural(now.length, 'device')} ${down.length === 1 ? 'has' : 'have'} an alarm` : `${plural(now.length, 'device')} answered`}</p>
          {look.length > 0 && <ul className="mt-3 space-y-2">{look.slice(0, 4).map(({ v, s }) => <li key={v.id} className="flex items-center gap-2.5"><Device name={v.name} size={22} className={s === 'down' ? 'text-down' : 'text-warn'} cutout="var(--color-surface)" /><span className="min-w-0 flex-1 truncate">{v.name}</span><span className="text-sm text-soft">{s === 'down' ? 'alarm' : 'warning'}</span></li>)}</ul>}
        </Card>
        <Card icon={Target} title="Services" to={{ view: 'services' }} more="Set targets and costs">
          <div className="flex items-baseline justify-between gap-3"><Big tone={!known.length ? 'text-dark' : hit < known.length ? 'text-warn' : 'text-up'}>{known.length ? `${hit} of ${known.length}` : 'Unknown'}</Big>{a.cost !== null && <span className="num text-lg"><Num value={a.cost} show={(n) => money(n, settings.currency)} /> <span className="text-sm font-normal text-soft">lost</span></span>}</div>
          <p className="mt-1 text-soft">on target, {span(a.lost)} interrupted{active.length > known.length && <span className="block text-dark">{active.length - known.length} not watched enough to judge</span>}</p>
          <ul className="mt-3 space-y-1">{active.slice(0, 4).map((s) => { const I = !s.known ? CircleHelp : s.ok ? CircleCheck : CircleX; return <li key={s.name} className="flex items-center gap-2"><I size={16} className={`flex-none ${!s.known ? 'text-dark' : s.ok ? 'text-up' : 'text-down'}`} /><span className="min-w-0 flex-1 truncate">{s.name}</span><span className="num">{s.known ? percent(s.share) : 'unknown'}</span></li>; })}</ul>
        </Card>
        <Card icon={Mail} title="Alarm emails" to={{ view: 'emails' }} more="See the fixes">
          <Big tone={mail.after < mail.before ? 'text-warn' : ''}>{mail.before ? <Num value={(mail.before - mail.after) / mail.before * 100} show={(n) => `${Math.round(n)}\u00a0%`} /> : 'None'}</Big>
          <p className="mt-1 text-soft">{mail.before ? 'were not needed' : 'in this period'}</p>
          {mail.before > 0 && <div className="mt-3 flex items-end gap-4"><Inbox share={mail.after / mail.before} /><p className="pb-1 leading-snug"><span className="num block text-lg text-down">{mail.after.toLocaleString('en')}</span><span className="text-sm text-soft">needed of {mail.before.toLocaleString('en')}</span></p></div>}
        </Card>
        <Card icon={HardDrive} title="Next full disk" to={{ view: 'forecast' }} more="See all disks">
          {!disk ? <p className="text-soft">No disk with a history was found yet.</p> : <>
            <Big tone={disk.days === null ? 'text-up' : disk.days < 14 ? 'text-down' : 'text-warn'}>{disk.days === null ? 'None' : disk.days < 1 ? 'Now' : plural(Math.round(disk.days), 'day')}</Big>
            <p className="mt-1 text-soft">{disk.days === null ? 'No disk is filling up' : disk.days < 1 ? 'at its limit' : 'until it reaches its limit'}</p>
            <ul className="mt-3 space-y-3">{a.forecasts.slice(0, 2).map((f) => <li key={f.id + f.channel} className="flex items-center gap-3"><Device name={f.device} size={26} className="text-soft" cutout="var(--color-surface)" /><div className="min-w-0 flex-1"><p className="flex justify-between gap-2"><span className="truncate">{f.device}</span><span className="num whitespace-nowrap">{f.now} % free</span></p><div className="relative mt-1.5 h-2 rounded-full bg-raised"><div className={`h-full rounded-full ${f.now <= f.limit ? 'bg-down' : f.days !== null ? 'bg-warn' : 'bg-up'}`} style={{ width: `${100 - f.now}%` }} /><span className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-ink" style={{ left: `${100 - f.limit}%` }} /></div></div></li>)}</ul></>}
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-[minmax(0,7fr)_minmax(0,5fr)] gap-4 max-xl:grid-cols-1">
        <section className="rounded-xl border border-line bg-surface p-5">
          <Title icon={ListChecks}>Do these first</Title>
          <ul className="mt-2">{a.findings.slice(0, 6).map((f) => { const I = ICON[f.key] ?? CircleHelp; return (
            <li key={f.key} className="border-b border-line last:border-0"><button type="button" onClick={() => go(f.go as Nav)} className="group grid w-full grid-cols-[24px_1fr_auto] gap-x-3.5 py-3.5 text-left">
              <I size={22} className={`mt-0.5 ${tone(f)}`} /><span><span className="font-semibold group-hover:underline group-hover:underline-offset-4">{f.title}</span><span className="mt-0.5 block text-soft">{f.text}</span></span>
              <span className="max-w-28 text-right"><span className={`num block text-xl leading-tight ${tone(f)}`}>{f.impact}</span><span className="text-sm text-soft">{f.unit}</span></span></button></li>); })}</ul>
          {!a.findings.length && <p className="mt-3 text-soft">Nothing needs you in this period.</p>}
        </section>
        <div className="flex flex-col gap-4">
          <section className="flex-1 rounded-xl border border-line bg-surface p-5">
            <Title icon={ServerCrash}>Devices that fail most</Title>
            <ul className="mt-3">{top.map(({ key, list }) => { const v = m.devices.get(key)!; return <li key={key}><button type="button" onClick={() => go({ view: 'log', dev: key })} className="group grid w-full grid-cols-[28px_minmax(0,1fr)_minmax(0,1.2fr)_44px] items-center gap-x-3 py-2 text-left"><Device name={v.name} size={24} cutout="var(--color-surface)" /><span className="truncate group-hover:underline group-hover:underline-offset-4">{v.name}</span><span className="h-2 rounded-full bg-raised"><span className="block h-full rounded-full bg-down" style={{ width: `${list.length / top[0].list.length * 100}%` }} /></span><span className="num text-right">{list.length.toLocaleString('en')}</span></button></li>; })}</ul>
            {!top.length && <p className="text-soft">Nothing failed.</p>}
          </section>
          <Card icon={Eye} title="Seen by PRTG" to={{ view: 'gaps' }} more="See the blind spots"><div className="flex items-center gap-5"><Big tone={a.seen < 0.99 ? 'text-dark' : 'text-up'}><Num value={a.seen} show={percent} /></Big><p className="text-soft">{a.seen < 0.99 ? 'of the time. What failed in the rest is in no report.' : 'of the time. Nearly nothing was missed.'}</p></div></Card>
        </div>
      </div>
      <Wall />
    </>
  );
}
