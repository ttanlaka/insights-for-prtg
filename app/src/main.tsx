import './index.css';
import { motion, MotionConfig } from 'motion/react';
import { Download, Moon, PanelLeftClose, PanelLeftOpen, Power, RefreshCw, Save, Search, Server, Sun, X, type LucideIcon } from 'lucide-react';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { answer, build, DAY, rawId, siteOf, type Answers, type Iv, type Settings } from './analysis.ts';
import { api, load, loadTrends, openServer, paced, saveFile, type Listed } from './data.ts';
import { DeviceArt } from './devices.tsx';
import { Field, type FieldHandle } from './field.tsx';
import { Emails } from './emails.tsx';
import { analyse, mailFinding } from './noise.ts';
import { film, FailureMap, type MapHandle } from './map.tsx';
import { Graphs } from './graphs.tsx';
import { Home } from './home.tsx';
import { Logo, SCREEN } from './icons.tsx';
import { NetworkMap } from './network.tsx';
import { Timeline } from './timeline.tsx';
import { sample, SAMPLE_SETTINGS } from './sample.ts';
import { readFields, ServerFields, Servers } from './servers.tsx';
import { Finder, Navigator, Period } from './shell.tsx';
import { joinSettings, merge, sampleParts, shortLogs, splitSettings, type Part, type Sets } from './sites.ts';
import { AppContext, Button, date, Drawer, Pills, Tip, tip, when, type Nav, type Theme, type View } from './ui.tsx';
import { Causes, FailureDetail, Forecasts, Gaps, Log, Report, Services } from './views.tsx';

type Opened = { parts: Part[]; sets: Sets; days: number };
const demo = (): Opened => ({ parts: sampleParts(sample()), sets: { main: SAMPLE_SETTINGS, branches: SAMPLE_SETTINGS }, days: 365 });
declare global { interface Window { SAVED?: Opened; DEMO?: boolean } }
/** A saved copy or the online demo: there is no server behind the page. */
const SAVED = window.SAVED ?? (window.DEMO ? demo() : undefined);
const MENU: [string, [View, string][]][] = [
  ['', [['overview', 'Home'], ['graphs', 'Graphs']]],
  ['What went wrong', [['timeline', 'Timeline'], ['map', 'Network map'], ['causes', 'Causes'], ['log', 'Error log']]],
  ['What to improve', [['emails', 'Alarm emails'], ['forecast', 'Full disks'], ['gaps', 'Blind spots']]],
  ['For your business', [['services', 'Services'], ['report', 'Report']]],
];
const VIEWS = MENU.flatMap(([, l]) => l);
const SCREENS: Record<View, () => React.ReactNode> = { overview: () => <Home />, graphs: () => <Graphs />, timeline: () => <Timeline />, map: () => <NetworkMap />, causes: () => <Causes />, emails: () => <Emails />, services: () => <Services />, forecast: () => <Forecasts />, gaps: () => <Gaps />, log: () => <Log />, report: () => <Report /> };

function useTheme(): [Theme, () => void] {
  const [t, set] = useState<Theme>(() => (document.documentElement.dataset.theme = localStorage.getItem('theme') === 'light' ? 'light' : 'dark'));
  return [t, () => { const n = t === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = n; localStorage.setItem('theme', n); set(n); }];
}
const Tool = ({ label, children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) => <button type="button" title={label} aria-label={label} {...p} className="rounded-full p-2 text-soft hover:bg-raised hover:text-ink">{children}</button>;
const Side = ({ icon: Icon, label, spin, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string; spin?: boolean }) => <button type="button" aria-label={label} title={label} {...p} className="flex items-center gap-3 rounded-lg px-3 py-1.5 text-left text-soft hover:bg-raised hover:text-ink max-lg:p-2"><Icon size={18} className={`flex-none ${spin ? 'animate-spin' : ''}`} /><span className="lab max-lg:hidden">{label}</span></button>;

function App() {
  const saved = SAVED, [parts, setParts] = useState<Part[]>(saved?.parts ?? []), [sets, setSets] = useState<Sets>(saved?.sets ?? {}), [only, choose] = useState<string | null>(null), [manage, setManage] = useState(false), [days, setDays] = useState(saved?.days ?? 30), [nav, setNav] = useState<Nav>({ view: 'overview' }), [step, setStep] = useState<[number, number] | null>(null), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [closed, setClosed] = useState(false), latest = useRef(parts), main = useRef<HTMLElement>(null), [range, setRange] = useState<Iv | null>(null), [theme, flip] = useTheme(), [find, setFind] = useState(false), [slim, setSlim] = useState(() => localStorage.getItem('menu') === 'small'), place = useRef(0), way = useRef(1);
  const fold = () => setSlim((o) => { localStorage.setItem('menu', o ? 'full' : 'small'); return !o; });
  latest.current = parts;
  const data = useMemo(() => (parts.length ? merge(parts, only) : null), [parts, only]), live = !!data && !data.sample && !saved, ids = parts.map((p) => p.id).join();
  // Services keep their identity while other settings change, so the big calculation does not run again for nothing.
  const same = useRef<Settings['services']>({}), settings = useMemo(() => { const s = joinSettings(parts, sets); if (JSON.stringify(s.services) === JSON.stringify(same.current)) return { ...s, services: same.current }; same.current = s.services; return s; }, [parts, sets]);
  const m = useMemo(() => data && build(data), [data]), slow = useDeferredValue(range);
  const base = useMemo(() => m && answer(m, days, settings, slow), [m, days, settings.services, settings.currency, slow]), mail = useMemo(() => m && base && analyse(m, base.from, base.to, { ...settings.mail, parents: settings.parents }), [m, base, settings.mail, settings.parents]);   // eslint-disable-line
  const a = useMemo<Answers | null>(() => { if (!base || !mail) return null; const x = mailFinding(mail, settings.mail?.off ?? []), at = base.findings.findIndex((f) => f.tone === 'amber'); return x ? { ...base, findings: base.findings.toSpliced(at < 0 ? base.findings.length : at, 0, x) } : base; }, [base, mail, settings.mail]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setFind((o) => !o); } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') { e.preventDefault(); fold(); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  const go = useCallback((n: Nav) => { tip(); setNav((o) => { if (o.view !== n.view) { main.current?.scrollTo(0, 0); const at = VIEWS.findIndex(([v]) => v === n.view); way.current = at < place.current ? -1 : 1; place.current = at; } return n; }); }, []);
  const tried = useRef(new Map<string, number>()), reading = useRef(false);
  const refresh = useCallback(async (all = false) => {
    if (reading.current) return; reading.current = true; setBusy(true); const news = new Map<string, Partial<Part>>();
    for (const p of latest.current) {
      // A server that does not answer slows the others down, so it is only tried every five minutes.
      if (!all && p.error && Date.now() - (tried.current.get(p.id) ?? 0) < 300000) continue;
      tried.current.set(p.id, Date.now());
      try { news.set(p.id, { data: await load(p.id, p.url, Object.keys(p.data.sensors).length ? p.data : null, true), error: undefined }); } catch (e) { news.set(p.id, { error: (e as Error).message }); }
    }
    // Trends that arrived while PRTG was being read must not get lost.
    setParts((o) => o.map((p) => { const n = news.get(p.id); return n ? { ...p, ...n, data: n.data ? { ...n.data, trends: p.data.trends ?? n.data.trends } : p.data } : p; }));
    reading.current = false; setBusy(false);
  }, []);
  useEffect(() => { if (saved) return; const t = setInterval(() => { api('alive', {}).catch(() => {}); }, 60000); return () => clearInterval(t); }, [saved]);
  useEffect(() => { if (!live) return; const t = setInterval(() => refresh(), 60000); return () => clearInterval(t); }, [live, refresh]);
  // One server after the other, also when servers are added in between.
  const queue = useRef(Promise.resolve());
  useEffect(() => {
    if (!live) return; let stop = false;
    queue.current = queue.current.then(async () => {
      let any = false;
      for (const p of latest.current) { if (stop) return; if (!p.error) await loadTrends(p.id, p.data, (done, of, trends) => { any = true; setStep([done, of]); setParts((o) => o.map((x) => (x.id === p.id ? { ...x, data: { ...x.data, trends } } : x))); }); }
      setStep(null); if (any) setTimeout(() => refresh(), 500);
    });
    return () => { stop = true; };
  }, [live, ids, refresh]);
  const read = useMemo(() => (live ? (id: number, a: number, b: number, size: number, wanted: () => boolean) => { const server = latest.current[siteOf(id)]?.id; return paced(server, () => api(`values?server=${server}&id=${rawId(id)}&from=${a / 1000}&to=${b / 1000}&avg=${size / 1000}`), true, wanted); } : null), [live]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const setSettings = (s: Settings) => {
    const next = splitSettings(parts, sets, s); setSets(next); if (!live) return;
    clearTimeout(timer.current); timer.current = setTimeout(() => { Object.entries(next).forEach(([id, x]) => api('settings?server=' + id, x).then(() => setNote(''), (e) => setNote(e.message))); }, 500);
  };
  const setOnly = (id: string | null) => { choose(id); setNav((o) => ({ view: o.view })); main.current?.scrollTo(0, 0); };
  const drop = (id: string) => { setParts((o) => o.filter((p) => p.id !== id)); if (only === id) setOnly(null); };
  const saveReport = async () => { const page = await (await fetch('/')).text(), json = JSON.stringify({ parts, sets, days }).replace(/</g, '\\u003c'); saveFile(`prtg-insights-${new Date().toISOString().slice(0, 10)}.html`, 'text/html', page.replace('<head>', () => `<head><script>window.SAVED=${json}</script>`)); };

  if (closed) return <p className="p-16 text-center text-soft">The app is closed. You can close this window.</p>;
  if (!data || !m || !a || !mail) return <Start theme={theme} flip={flip} onReady={(o) => { setSets(o.sets); setDays(o.days); choose(null); setNav({ view: 'overview' }); setParts(o.parts); }} />;
  const from = range?.[0] ?? data.now - days * DAY, to = range?.[1] ?? data.now, missing = !data.sample && !range ? shortLogs(m.since, from) : [], broken = parts.filter((p) => p.error && (!only || p.id === only)), quit = () => { api('quit', {}).catch(() => {}); setClosed(true); };
  return (
    <AppContext.Provider value={{ m, a, mail, days, range, setRange, theme, settings, setSettings, nav, go, only, setOnly, trendStep: step, read }}>
      <div className={`grid h-screen ${slim ? 'grid-cols-[64px_minmax(0,1fr)]' : 'grid-cols-[232px_minmax(0,1fr)]'} max-lg:block max-lg:h-auto print:block print:h-auto`}>
        <aside className={`noprint flex flex-col overflow-x-hidden overflow-y-auto border-r border-line bg-surface ${slim ? 'slim lg:px-2' : ''} px-3 pt-5 pb-3 [scrollbar-width:thin] max-lg:flex-row max-lg:flex-wrap max-lg:items-center max-lg:border-r-0 max-lg:border-b max-lg:pt-3 max-lg:pb-1`}>
          <div className={`flex items-center justify-between gap-2 max-lg:px-1 ${slim ? 'lg:flex-col' : 'pl-3'}`}><Logo /><button type="button" onClick={fold} title="Ctrl B" aria-label={slim ? 'Expand menu' : 'Collapse menu'} className="rounded-lg p-1.5 text-soft hover:bg-raised hover:text-ink max-lg:hidden">{slim ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}</button></div>
          <button type="button" aria-label="Search" onClick={() => setFind(true)} className="mt-5 flex items-center gap-3 rounded-lg border border-edge px-3 py-2 text-soft hover:text-ink max-lg:mt-0 max-lg:ml-auto max-lg:border-0 max-lg:p-2"><Search size={17} /><span className="lab max-lg:hidden">Search</span><kbd className="lab ml-auto font-sans text-xs max-lg:hidden">Ctrl K</kbd></button>
          <nav aria-label="Screens" className="mt-3 max-lg:order-last max-lg:mt-1 max-lg:flex max-lg:w-full max-lg:overflow-x-auto [scrollbar-width:none]">
            {MENU.map(([group, list]) => (
              <div key={group} className="max-lg:flex">
                {group && (slim ? <hr className="mx-2 my-2 border-line max-lg:hidden" /> : <p className="mt-5 mb-1 px-3 text-sm text-soft max-lg:hidden">{group}</p>)}
                {list.map(([k, t]) => { const Icon = SCREEN[k]; return (
                  <button key={k} type="button" aria-label={t} title={slim ? t : undefined} aria-current={nav.view === k ? 'page' : undefined} onClick={() => go({ view: k })} className="relative flex w-full items-center gap-3 rounded-lg px-3 py-2 font-medium whitespace-nowrap text-soft transition-colors hover:text-ink aria-[current=page]:text-ink max-lg:w-auto max-lg:gap-2">
                    {nav.view === k && <motion.span layoutId={slim ? 'nav-small' : 'nav'} className="absolute inset-0 rounded-lg bg-raised" transition={{ type: 'spring', stiffness: 500, damping: 42 }} />}<Icon size={19} className={`relative flex-none ${nav.view === k ? 'nod text-down' : ''}`} /><span className="lab relative">{t}</span>
                  </button>
                ); })}
              </div>
            ))}
          </nav>
          <div className="mt-auto flex flex-col pt-6 text-sm max-lg:mt-0 max-lg:flex-row max-lg:pt-0">
            {live && <Side icon={RefreshCw} spin={busy} label="Read PRTG again" title={'Last read ' + new Date(data.now).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} disabled={busy} onClick={() => refresh(true)} />}
            {live && <Side icon={Server} label="PRTG servers" title="Add, rename or remove servers" onClick={() => setManage(true)} />}
            <Side icon={theme === 'dark' ? Sun : Moon} label={theme === 'dark' ? 'Light colours' : 'Dark colours'} onClick={flip} />
            {window.DEMO && <a href="https://github.com/ttanlaka/insights-for-prtg" aria-label="Get the app" className="flex items-center gap-3 rounded-lg px-3 py-1.5 text-soft hover:bg-raised hover:text-ink max-lg:p-2"><Download size={18} className="flex-none" /><span className="lab max-lg:hidden">Get the app</span></a>}
            {!saved && <Side icon={Save} label="Save a copy" title="One file you can open or send without the app" onClick={saveReport} />}
            {!saved && <Side icon={Power} label="Close app" onClick={quit} />}
          </div>
        </aside>
        <div className="grid min-h-0 grid-rows-[auto_minmax(0,1fr)] max-lg:block print:block">
        <div className="noprint flex items-start gap-x-7 gap-y-2 border-b border-line px-8 pt-4 pb-2.5 max-lg:flex-wrap max-sm:px-4">
          <div className="w-64 max-lg:w-full"><p className="num text-lg leading-tight"><Period from={from} to={to} /></p><p className="truncate text-sm text-soft">{range ? <button type="button" onClick={() => setRange(null)} className="inline-flex items-center gap-1 text-ink underline underline-offset-4"><X size={14} />Back to the last {days} days</button> : data.server}</p></div>
          <Navigator m={m} from={from} to={to} onChange={setRange} />
          {data.sites && <select aria-label="PRTG server" className="field max-w-52 truncate py-1.5" value={only ?? ''} onChange={(e) => setOnly(e.target.value || null)}><option value="">All {data.sites.length} servers</option>{data.sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>}
          <Pills label="Period" value={range ? 0 : days} onChange={(d) => { setRange(null); setDays(d); }} items={[[7, '7 d'], [30, '30 d'], [91, '3 m'], [182, '6 m'], [365, '1 y']]} />
        </div>
        <motion.main layoutScroll ref={main} className="min-w-0 overflow-y-auto px-8 pt-9 pb-20 max-lg:overflow-visible max-sm:px-4 print:overflow-visible">
          <div className="mx-auto max-w-[1680px]">
            {(missing.length > 0 || broken.length > 0 || note) && <p className="noprint mb-6 text-soft">{missing.length > 0 && <span className="text-warn">{missing.map(({ i, t }) => `${data.sites ? data.sites[i].name : 'PRTG'} only has records since ${date(t)}. `)}<Why /></span>}{broken.map((p) => <span key={p.id} className="block text-down" role="alert">{p.name} could not be read. {Object.keys(p.data.sensors).length > 0 && `Its data ends on ${when(p.data.now)}. `}{p.error}</span>)}{note && <span className="block text-down" role="alert">{note}</span>}</p>}
            <motion.div key={nav.view + (only ?? '')} initial={{ opacity: 0, y: way.current * 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}>{SCREENS[nav.view]()}</motion.div>
          </div>
        </motion.main>
        </div>
      </div>
      <Drawer open={!!nav.failure} onClose={() => go({ ...nav, failure: undefined })} label="Failure">{nav.failure && <FailureDetail f={nav.failure} />}</Drawer>
      <Finder open={find} close={() => setFind(false)} screens={VIEWS} actions={[{ text: theme === 'dark' ? 'Light colours' : 'Dark colours', note: 'Action', run: flip }, ...(data.sites ? [{ text: `All ${data.sites.length} servers`, note: 'Show', run: () => setOnly(null) }, ...data.sites.map((s) => ({ text: s.name, note: 'Show only this server', run: () => setOnly(s.id) }))] : []), ...([[7, 'Last 7 days'], [30, 'Last 30 days'], [365, 'Last year']] as [number, string][]).map(([d, text]) => ({ text, note: 'Period', run: () => { setRange(null); setDays(d); } }))]} />
      {live && <Servers open={manage} close={() => setManage(false)} parts={parts} add={(p, s) => { setSets((o) => ({ ...o, [p.id]: s })); setParts((o) => [...o.filter((x) => x.id !== p.id), p]); }} rename={(id, name) => setParts((o) => o.map((p) => (p.id === id ? { ...p, name } : p)))} remove={drop} />}
      <Tip />
    </AppContext.Provider>
  );
}
function Why() {
  const ref = useRef<HTMLDialogElement>(null);
  return <><button type="button" className="underline underline-offset-4" onClick={() => ref.current?.showModal()}>Keep a full year</button>
    <dialog ref={ref} className="m-auto max-w-lg rounded-xl border border-edge bg-surface p-7 text-ink backdrop:bg-black/60"><h2 className="wide text-xl">How to keep a full year</h2><p className="mt-3">In PRTG, open Setup, System Administration, Core Server, Historic Data Purging. Set the log file records to 365 days.</p><p className="mt-3">Or open this app once a month. It keeps what it reads.</p><form method="dialog" className="mt-5"><Button type="submit">Close</Button></form></dialog></>;
}

function Start({ onReady, theme, flip }: { onReady: (o: Opened) => void; theme: Theme; flip: () => void }) {
  const [known, setKnown] = useState<Listed[]>([]), [more, setMore] = useState(false), [text, setText] = useState(''), [busy, setBusy] = useState(false), [icon, setIcon] = useState(false), show = useMemo(() => { const m = build(sample()); return { m, list: m.failures.filter((f) => f.t > m.d.now - 365 * DAY) }; }, []), stamp = useRef<HTMLParagraphElement>(null), stop = useRef<() => void>(undefined), field = useRef<FieldHandle>(null);
  useEffect(() => { api('status').then((r) => setKnown(r.servers), (e) => setText(e.message)); return () => stop.current?.(); }, []);
  const connect = async (body: object | null) => {
    setBusy(true); setText('Connecting to PRTG');
    try {
      if (body) await api('connect', body);
      const list = [], { servers } = await api<{ servers: Listed[] }>('open', {}); for (const s of servers) { setText(`Reading ${s.name}`); list.push(await openServer(s, setText)); }
      if (list.every((x) => !Object.keys(x.part.data.sensors).length)) throw new Error(list[0]?.part.error ?? 'PRTG has no sensors for this key.');
      onReady({ parts: list.map((x) => x.part), sets: Object.fromEntries(list.map((x) => [x.part.id, x.settings])), days: 30 });
    } catch (e) { setText((e as Error).message); setBusy(false); }
  };
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); connect(readFields(e.currentTarget)); };
  const handle = (h: MapHandle | null) => {
    stop.current?.(); if (!h) return;
    const say = (t: number, n: number) => { if (stamp.current) stamp.current.textContent = `${date(t)}, ${n.toLocaleString('en')} failures`; }, now = show.m.d.now;
    say(now, h.at(null)); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) stop.current = film(now - 365 * DAY, now, 18000, (t) => { say(t, h.at(t)); field.current?.at(t); }, () => { say(now, h.at(null)); field.current?.at(null); });
  };
  return (
    <div className="grid min-h-screen grid-cols-[minmax(400px,480px)_minmax(0,1fr)] max-lg:grid-cols-1">
      <div className="flex flex-col border-r border-line bg-surface px-11 py-9 max-sm:px-5">
        <Logo />
        <h1 className="wide mt-10 text-[50px] leading-[0.98]">What PRTG knows, but does not tell you</h1>
        <p className="mt-4 max-w-[44ch] text-base text-soft">What downtime costs, what causes it, and what fails next.</p>
        {known.length > 0 && !more ? (
          <div className="mt-8"><div className="flex flex-wrap gap-3"><Button strong disabled={busy} onClick={() => connect(null)}>{known.length === 1 ? 'Open my PRTG' : `Open my ${known.length} servers`}</Button><Button disabled={busy} onClick={() => setMore(true)}>Add a server</Button></div><p className="mt-3 text-sm text-soft">Uses the saved {known.length === 1 ? 'key' : 'keys'} for {known.map((s) => s.name).join(', ')}. <button type="button" className="underline underline-offset-4 hover:text-ink" onClick={async () => { try { for (const s of known) await api('forget', { id: s.id }); setKnown([]); } catch (e) { setText((e as Error).message); } }}>Forget {known.length === 1 ? 'this key' : 'these keys'}</button></p></div>
        ) : (
          <form onSubmit={submit} className="mt-7 space-y-4">
            <ServerFields named={more} remember={more} />
            <Button strong type="submit" disabled={busy}>Show my insights</Button>
            <details className="text-soft"><summary>Where do I find the API key?</summary><ol className="mt-2 list-decimal space-y-1 pl-5"><li>Log in to PRTG.</li><li>Open Setup, Account Settings, API Keys.</li><li>Hover over the plus button and choose Add API Key.</li><li>Give it a name and keep Read access.</li><li>Copy the key before you click OK. PRTG shows it only once.</li></ol></details>
          </form>
        )}
        <p role="status" className="mt-4 min-h-6 text-warn">{text}</p>
        <div className="mt-auto flex flex-wrap gap-3 pt-4"><Button onClick={() => onReady(demo())}>Look at sample data</Button><Button disabled={icon} onClick={() => api('shortcut', {}).then(() => setIcon(true), (e) => setText(e.message))}>{icon ? 'Icon is on your desktop' : 'Put an icon on my desktop'}</Button></div>
      </div>
      <div className="grid h-screen grid-rows-[auto_minmax(0,1fr)_minmax(150px,34vh)] gap-3 px-9 pt-8 pb-5 max-lg:hidden">
        <div className="flex items-baseline justify-between"><p ref={stamp} className="num text-2xl" /><p className="flex items-center gap-3 text-sm text-soft">Demo environment · Simulated data<Tool label={theme === 'dark' ? 'Light colours' : 'Dark colours'} onClick={flip}>{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</Tool></p></div>
        <FailureMap m={show.m} list={show.list} handle={handle} className="min-h-0" />
        <Field m={show.m} from={show.m.d.now - 365 * DAY} to={show.m.d.now} theme={theme} handle={(h) => { field.current = h; }} className="min-h-0" />
      </div>
    </div>
  );
}
createRoot(document.getElementById('root')!).render(<MotionConfig reducedMotion="user"><DeviceArt /><App /></MotionConfig>);
