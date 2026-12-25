import './index.css';
import { motion, MotionConfig } from 'motion/react';
import { ChartNoAxesColumn, CircleGauge, EyeOff, FileText, HardDrive, Power, RefreshCw, Save, ScrollText, Split } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { answer, build, DAY, type Data, type Settings } from './analysis.ts';
import { api, load, loadTrends, NO_SETTINGS, saveFile } from './data.ts';
import { film, FailureMap, type MapHandle } from './map.tsx';
import { Overview } from './overview.tsx';
import { sample, SAMPLE_SETTINGS } from './sample.ts';
import { AppContext, Button, date, Pills, Tip, tip, type Nav, type View } from './ui.tsx';
import { Causes, Forecasts, Gaps, Log, Report, Services } from './views.tsx';

declare global { interface Window { SAVED?: { data: Data; settings: Settings; days: number } } }
const VIEWS: [View, string, typeof Split][] = [['overview', 'Overview', ChartNoAxesColumn], ['causes', 'Causes', Split], ['services', 'Services', CircleGauge], ['forecast', 'Forecast', HardDrive], ['gaps', 'Blind spots', EyeOff], ['log', 'Error log', ScrollText], ['report', 'Report', FileText]];
const SCREENS: Record<View, () => React.ReactNode> = { overview: () => <Overview />, causes: () => <Causes />, services: () => <Services />, forecast: () => <Forecasts />, gaps: () => <Gaps />, log: () => <Log />, report: () => <Report /> };

function Logo() { return <span className="wide flex items-center gap-2 text-[16.5px] whitespace-nowrap"><svg width="24" height="24" aria-hidden><circle cx="9.5" cy="14.5" r="8" fill="var(--color-down)" /><circle cx="20" cy="6" r="3.8" fill="var(--color-down)" fillOpacity=".55" /></svg>Insights for PRTG</span>; }

function App() {
  const saved = window.SAVED, [data, setData] = useState<Data | null>(saved?.data ?? null), [settings, keepSettings] = useState<Settings>(saved?.settings ?? NO_SETTINGS), [days, setDays] = useState(saved?.days ?? 30), [nav, setNav] = useState<Nav>({ view: 'overview' }), [step, setStep] = useState<[number, number] | null>(null), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [closed, setClosed] = useState(false), latest = useRef(data), main = useRef<HTMLElement>(null);
  latest.current = data;
  const live = !!data && !data.sample && !saved;
  const m = useMemo(() => data && build(data), [data]), a = useMemo(() => m && answer(m, days, settings), [m, days, settings]);
  const go = useCallback((n: Nav) => { tip(); setNav((o) => { if (o.view !== n.view) main.current?.scrollTo(0, 0); return n; }); }, []);
  const refresh = useCallback(async () => {
    const d = latest.current; if (!d) return; setBusy(true);
    // Trends that arrived while PRTG was being read must not get lost.
    try { const n = await load(d.server, d, true); setData((o) => ({ ...n, trends: o?.trends ?? n.trends })); setNote(''); } catch (e) { setNote((e as Error).message); } finally { setBusy(false); }
  }, []);
  useEffect(() => { if (saved) return; const t = setInterval(() => { api('alive', {}).catch(() => {}); }, 60000); return () => clearInterval(t); }, [saved]);
  useEffect(() => {
    if (!live) return;
    const t = setInterval(refresh, 60000);
    loadTrends(latest.current!, (done, of, trends) => { setStep([done, of]); setData((d) => d && { ...d, trends }); }).then(() => { setStep((s) => { if (s) { setTimeout(refresh, 500); } return null; }); });
    return () => clearInterval(t);
  }, [live, refresh]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const setSettings = (s: Settings) => { keepSettings(s); if (live) { clearTimeout(timer.current); timer.current = setTimeout(() => { api('settings', s).catch((e) => setNote(e.message)); }, 500); } };
  const saveReport = async () => { const page = await (await fetch('/')).text(), json = JSON.stringify({ data, settings, days }).replace(/</g, '\\u003c'); saveFile(`prtg-insights-${new Date().toISOString().slice(0, 10)}.html`, 'text/html', page.replace('<head>', () => `<head><script>window.SAVED=${json}</script>`)); };

  if (closed) return <p className="p-16 text-center text-soft">The app is closed. You can close this window.</p>;
  if (!data || !m || !a) return <Start onReady={(d, s, n) => { keepSettings(s); setDays(n); setData(d); }} />;
  const from = data.now - days * DAY, missing = !data.sample && m.oldest > from + 3 * DAY;
  return (
    <AppContext.Provider value={{ m, a, days, settings, setSettings, nav, go, trendStep: step }}>
      <div className="grid h-screen grid-cols-[224px_minmax(0,1fr)] max-lg:h-auto max-lg:grid-cols-1 print:block print:h-auto">
        <aside className="noprint flex flex-col gap-1 border-r border-line bg-surface px-3 py-5 max-lg:border-r-0 max-lg:border-b max-lg:py-3">
          <div className="mb-5 px-3 max-lg:mb-2"><Logo /></div>
          <nav aria-label="Views" className="flex flex-col gap-0.5 max-lg:flex-row max-lg:overflow-x-auto">
            {VIEWS.map(([k, t, Icon]) => (
              <button key={k} type="button" aria-current={nav.view === k ? 'page' : undefined} onClick={() => go({ view: k })} className="relative flex items-center gap-3 rounded-lg px-3 py-2 text-left font-medium whitespace-nowrap text-soft transition-colors hover:text-ink aria-[current=page]:text-ink">
                {nav.view === k && <motion.span layoutId="nav" className="absolute inset-0 rounded-lg bg-raised" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
                <Icon size={18} className="relative" /><span className="relative">{t}</span>
              </button>
            ))}
          </nav>
          <div className="mt-auto space-y-0.5 text-sm max-lg:flex max-lg:flex-wrap max-lg:pt-2">
            {live && <button type="button" disabled={busy} onClick={refresh} className="flex w-full items-center gap-3 rounded-lg px-3 py-1.5 text-soft hover:bg-raised hover:text-ink max-lg:w-auto"><RefreshCw size={16} className={busy ? 'animate-spin' : ''} />Updated {new Date(data.now).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</button>}
            {!saved && <button type="button" onClick={saveReport} className="flex w-full items-center gap-3 rounded-lg px-3 py-1.5 text-soft hover:bg-raised hover:text-ink max-lg:w-auto"><Save size={16} />Save a copy</button>}
            {!saved && <button type="button" onClick={() => { api('quit', {}).catch(() => {}); setClosed(true); }} className="flex w-full items-center gap-3 rounded-lg px-3 py-1.5 text-soft hover:bg-raised hover:text-ink max-lg:w-auto"><Power size={16} />Close app</button>}
          </div>
        </aside>
        <motion.main layoutScroll ref={main} className="min-w-0 overflow-y-auto px-10 pt-5 pb-16 max-lg:overflow-visible max-sm:px-4 print:overflow-visible">
          <div className="noprint mb-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <p className="text-soft">{data.server}, {date(from)} to {date(data.now)}{missing && <span className="block text-warn">PRTG only has records since {date(m.oldest)}. <Why /></span>}{note && <span className="block text-down" role="alert">{note}</span>}</p>
            <Pills label="Period" value={days} onChange={setDays} items={[[7, '7 days'], [30, '30 days'], [91, '3 months'], [182, '6 months'], [365, '1 year']]} />
          </div>
          <motion.div key={nav.view} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>{SCREENS[nav.view]()}</motion.div>
        </motion.main>
      </div>
      <Tip />
    </AppContext.Provider>
  );
}
function Why() {
  const ref = useRef<HTMLDialogElement>(null);
  return <><button type="button" className="underline underline-offset-4" onClick={() => ref.current?.showModal()}>Keep a full year</button>
    <dialog ref={ref} className="m-auto max-w-lg rounded-xl border border-edge bg-surface p-7 text-ink backdrop:bg-black/60"><h2 className="wide text-xl">How to keep a full year</h2><p className="mt-3">PRTG normally deletes its log after 30 days. To change that, open Setup, System Administration, Core Server, Historic Data Purging in PRTG and set the log file records to 365 days.</p><p className="mt-3">Deleted records do not come back. This app also keeps what it reads on this PC, so nothing gets lost if you open it at least once a month.</p><form method="dialog" className="mt-5"><Button type="submit">Close</Button></form></dialog></>;
}

function Start({ onReady }: { onReady: (d: Data, s: Settings, days: number) => void }) {
  const [savedFor, setSaved] = useState<string | null>(null), [text, setText] = useState(''), [busy, setBusy] = useState(false), [icon, setIcon] = useState(false), demo = useMemo(() => { const m = build(sample()); return { m, list: m.failures.filter((f) => f.t > m.d.now - 365 * DAY) }; }, []), stamp = useRef<HTMLDivElement>(null), stop = useRef<() => void>(undefined);
  useEffect(() => { api('status').then((r) => setSaved(r.saved ? r.server : null), (e) => setText(e.message)); return () => stop.current?.(); }, []);
  const connect = async (body: object) => {
    setBusy(true); setText('Connecting to PRTG');
    try { const { server } = await api('connect', body), s = await api<Settings | null>('settings'), d = await load(server, null, false, setText); onReady(d, s ?? NO_SETTINGS, 30); } catch (e) { setText((e as Error).message); setBusy(false); }
  };
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget); connect({ server: f.get('server'), key: f.get('key'), trust: !!f.get('trust'), remember: !!f.get('remember') }); };
  const handle = (h: MapHandle | null) => {
    stop.current?.(); if (!h) return;
    const show = (t: number, n: number) => { if (stamp.current) stamp.current.innerHTML = `<span class="text-down">${n.toLocaleString('en')} failures</span><br><span class="text-soft text-xl">${date(t)}</span>`; }, now = demo.m.d.now;
    show(now, h.at(null)); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) stop.current = film(now - 365 * DAY, now, 18000, (t) => show(t, h.at(t)), () => show(now, h.at(null)));
  };
  return (
    <div className="grid min-h-screen grid-cols-[minmax(400px,500px)_minmax(0,1fr)] max-lg:grid-cols-1">
      <div className="flex flex-col border-r border-line bg-surface px-11 py-9 max-sm:px-5">
        <Logo />
        <h1 className="wide mt-10 text-[42px] leading-[1.04]">What PRTG knows, but does not tell you</h1>
        <p className="mt-4 max-w-[44ch] text-base text-soft">What downtime costs, which few causes create most of it, what fails next, and what nobody is watching.</p>
        {savedFor ? (
          <div className="mt-8"><Button strong disabled={busy} onClick={() => connect({ saved: true })}>Open my PRTG</Button><p className="mt-3 text-sm text-soft">Uses the saved key for {savedFor}. <button type="button" className="underline underline-offset-4 hover:text-ink" onClick={() => api('forget', {}).then(() => setSaved(null))}>Use another key</button></p></div>
        ) : (
          <form onSubmit={submit} className="mt-7 space-y-4">
            <label className="block font-medium">PRTG address<input name="server" className="field mt-1 block w-full font-normal" defaultValue="https://127.0.0.1" autoComplete="off" spellCheck={false} /></label>
            <label className="block font-medium">API key<input name="key" type="password" className="field mt-1 block w-full font-normal" autoComplete="off" /></label>
            <label className="flex gap-3"><input name="remember" type="checkbox" className="mt-1 size-4 accent-ink" /><span>Remember the key on this PC. It is encrypted for your Windows account.</span></label>
            <label className="flex gap-3"><input name="trust" type="checkbox" defaultChecked className="mt-1 size-4 accent-ink" /><span>Accept the server's own certificate. Only for a PRTG on your own network.</span></label>
            <Button strong type="submit" disabled={busy}>Show my insights</Button>
            <details className="text-soft"><summary>Where do I find the API key?</summary><ol className="mt-2 list-decimal space-y-1 pl-5"><li>Log in to PRTG.</li><li>Open Setup, Account Settings, API Keys.</li><li>Hover over the plus button and choose Add API Key.</li><li>Give it a name and keep Read access.</li><li>Copy the key before you click OK. PRTG shows it only once.</li></ol></details>
          </form>
        )}
        <p role="status" className="mt-4 min-h-6 text-warn">{text}</p>
        <div className="mt-auto flex flex-wrap gap-3 pt-4"><Button onClick={() => onReady(sample(), SAMPLE_SETTINGS, 365)}>Look at sample data</Button><Button disabled={icon} onClick={() => api('shortcut', {}).then(() => setIcon(true), (e) => setText(e.message))}>{icon ? 'Icon is on your desktop' : 'Put an icon on my desktop'}</Button></div>
      </div>
      <div className="relative max-lg:hidden"><FailureMap m={demo.m} list={demo.list} handle={handle} className="h-screen" /><div ref={stamp} className="wide pointer-events-none absolute top-7 left-9 text-4xl leading-tight" /><p className="absolute inset-x-0 bottom-6 text-center text-sm text-soft">Sample data, all made up</p></div>
    </div>
  );
}
createRoot(document.getElementById('root')!).render(<MotionConfig reducedMotion="user"><App /></MotionConfig>);
