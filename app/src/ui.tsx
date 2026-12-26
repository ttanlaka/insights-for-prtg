import { animate, AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CircleHelp, X } from 'lucide-react';
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import type { Answers, Failure, Iv, Model, Settings } from './analysis.ts';
import type { Result } from './noise.ts';

export type View = 'overview' | 'graphs' | 'timeline' | 'map' | 'causes' | 'emails' | 'services' | 'forecast' | 'gaps' | 'log' | 'report';
export type Nav = { view: View; cause?: string; fix?: string; incident?: string; service?: string; dev?: number; still?: boolean; why?: string; q?: string; failure?: Failure };
export type Theme = 'dark' | 'light';
export type Ctx = { m: Model; a: Answers; mail: Result; days: number; range: Iv | null; setRange: (r: Iv | null) => void; theme: Theme; settings: Settings; setSettings: (s: Settings) => void; nav: Nav; go: (n: Nav) => void; only: string | null; setOnly: (id: string | null) => void; trendStep: [number, number] | null;
  /** Asks PRTG for the measurements of one sensor. Null when there is no PRTG behind the page. */
  read: ((id: number, from: number, to: number, step: number, wanted: () => boolean) => Promise<any>) | null };
export const AppContext = createContext<Ctx>(null!);
export const useApp = () => useContext(AppContext);

const say = (o: Intl.DateTimeFormatOptions) => (t: number) => new Date(t).toLocaleString('en-GB', o);
export const date = say({ day: 'numeric', month: 'short', year: 'numeric' }), short = say({ day: 'numeric', month: 'short' }), when = say({ day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), full = say({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }), month = say({ month: 'short' });

/* One tooltip for the whole app. */
let tipNode: HTMLDivElement | null = null;
export function tip(e?: { clientX: number; clientY: number }, text?: string) {
  const t = tipNode; if (!t) return;
  if (!e || !text) { t.style.opacity = '0'; return; }
  t.textContent = text; t.style.opacity = '1';
  t.style.left = Math.max(4, Math.min(e.clientX + 14, innerWidth - t.offsetWidth - 8)) + 'px'; t.style.top = Math.min(e.clientY + 16, innerHeight - t.offsetHeight - 8) + 'px';
}
export const Tip = () => <div ref={(n) => { tipNode = n; }} className="noprint pointer-events-none fixed z-50 max-w-72 rounded-md border border-edge bg-pop px-2.5 shadow-lg shadow-black/20 py-1.5 text-sm whitespace-pre-line opacity-0 transition-opacity duration-100" />;
export const hover = (text: string) => ({ onPointerMove: (e: PointerEvent) => tip(e, text), onPointerLeave: () => tip() });

export function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null), [w, set] = useState(0);
  useLayoutEffect(() => { const n = ref.current!; set(n.clientWidth); const o = new ResizeObserver(() => set(n.clientWidth)); o.observe(n); return () => o.disconnect(); }, []);
  return [ref, w];
}
/** A number that runs to its new value. */
export function Num({ value, show }: { value: number; show: (n: number) => string }) {
  const still = useReducedMotion(), [v, set] = useState(still ? value : 0), last = useRef(still ? value : 0);
  useEffect(() => {
    if (still || document.hidden) { set(value); last.current = value; return; }
    const c = animate(last.current, value, { duration: 0.8, ease: [0.2, 0.8, 0.2, 1], onUpdate: (x) => { last.current = x; set(x); }, onComplete: () => set(value) });
    return () => c.stop();
  }, [value, still]);
  return <>{show(v)}</>;
}
export function Pills<T extends string | number>({ items, value, onChange, label }: { items: [T, string][]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex w-fit max-w-full flex-wrap rounded-full bg-raised p-0.5">
      {items.map(([k, t]) => (
        <button key={k} type="button" aria-pressed={k === value} onClick={() => onChange(k)} className="relative rounded-full px-3 py-1 text-sm font-medium whitespace-nowrap text-soft transition-colors hover:text-ink aria-pressed:text-bg">
          {k === value && <motion.span layoutId={'pill-' + label} className="absolute inset-0 rounded-full bg-ink" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
          <span className="relative">{t}</span>
        </button>
      ))}
    </div>
  );
}
export const Button = ({ children, strong, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { strong?: boolean }) =>
  <button type="button" {...p} className={`inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 font-medium transition-colors ${strong ? 'bg-ink text-bg hover:opacity-85' : 'bg-raised hover:bg-line'} ${p.className ?? ''}`}>{children}</button>;

/** Explanations wait behind a small question mark, so the screen shows results and not instructions. */
export function Info({ text }: { text: string }) {
  const show = (e: { currentTarget: HTMLElement }) => { const b = e.currentTarget.getBoundingClientRect(); tip({ clientX: b.left, clientY: b.bottom - 8 }, text); };
  return <button type="button" aria-label={text} className="ml-2 inline-flex rounded-full p-1 align-middle text-mute transition-colors hover:text-ink" {...hover(text)} onClick={show} onFocus={show} onBlur={() => tip()}><CircleHelp size={17} /></button>;
}
export const Head = ({ title, info }: { title: string; info?: string }) => <div className="mb-8 max-w-4xl"><h1 className="wide text-[clamp(28px,2.5vw,42px)] leading-[1.06]">{title}{info && <Info text={info} />}</h1></div>;
export const Section = ({ title, note, children, className = '' }: { title: string; note?: string; children: ReactNode; className?: string }) => (
  <section className={className}><h2 className="wide text-xl leading-tight">{title}{note && <Info text={note} />}</h2><div className="mt-3">{children}</div></section>
);
export const Empty = ({ children }: { children: ReactNode }) => <p className="rounded-xl bg-surface px-5 py-8 text-center text-soft">{children}</p>;

export function Drawer({ open, onClose, children, label }: { open: boolean; onClose: () => void; children: ReactNode; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; const back = document.activeElement as HTMLElement | null; box.current?.focus(); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; addEventListener('keydown', k); return () => { removeEventListener('keydown', k); back?.focus?.(); }; }, [open]);   // eslint-disable-line
  return (
    <AnimatePresence>
      {open && (
        <div className="noprint fixed inset-0 z-40">
          <motion.div className="absolute inset-0 bg-black/55" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} />
          <motion.div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={label} className="absolute inset-y-0 right-0 w-full max-w-[560px] overflow-y-auto border-l border-line bg-surface px-7 pt-6 pb-12 outline-none max-sm:px-5" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 40 }}>
            <button type="button" aria-label="Close" onClick={onClose} className="float-right -mt-1 -mr-2 rounded-lg p-2 text-soft hover:bg-raised hover:text-ink"><X size={20} /></button>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
/** Small strip that shows when something happened in the period. */
export function Ticks({ items, from, to, height = 22, tone = 'down' }: { items: { t: number; end: number; text: string; on?: boolean }[]; from: number; to: number; height?: number; tone?: 'down' | 'dark' }) {
  const [ref, w] = useWidth<HTMLDivElement>(), X = (t: number) => (Math.max(t, from) - from) / (to - from) * w;
  return (
    <div ref={ref} className="w-full overflow-hidden rounded-[4px] bg-raised" style={{ height }}>
      {w > 0 && <svg width={w} height={height} role="img" aria-label={`${items.length} times in this period`}>{items.map((x, i) => <rect key={i} x={Math.min(w - 2, X(x.t))} width={Math.max(2.5, X(x.end) - X(x.t))} height={height} fill={x.on ? 'var(--color-ink)' : `var(--color-${tone})`} {...hover(x.text)} />)}</svg>}
    </div>
  );
}
