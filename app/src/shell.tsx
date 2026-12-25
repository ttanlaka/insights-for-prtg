// The frame around every screen: the year at a glance with a movable window, and the search box.
import { Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { DAY, plural, type Iv, type Model } from './analysis.ts';
import { Device } from './devices.tsx';
import { timeTicks } from './field.tsx';
import { words as fixWords } from './noise.ts';
import { date, short, tip, useApp, useWidth, when, type Nav } from './ui.tsx';

/** The whole year. The window on it decides what all screens show. */
export function Navigator({ m, from, to, onChange }: { m: Model; from: number; to: number; onChange: (r: Iv) => void }) {
  const [ref, w] = useWidth<HTMLDivElement>(), now = m.d.now, first = now - 365 * DAY, H = 40, X = (t: number) => (t - first) / (now - first) * w, T = (x: number) => first + Math.max(0, Math.min(w, x)) / w * (now - first);
  const drag = useRef<{ kind: 'a' | 'b' | 'move' | 'new'; x: number; from: number; to: number } | null>(null), n = Math.max(1, Math.floor(w / 4));
  const bars = useMemo(() => { const a = new Array(n).fill(0) as number[]; for (const f of m.failures) { const i = Math.floor((f.t - first) / (now - first) * n); if (i >= 0) a[Math.min(n - 1, i)]++; } return a; }, [m, n]), max = Math.max(1, ...bars);   // eslint-disable-line
  const place = (e: PointerEvent) => e.clientX - ref.current!.getBoundingClientRect().left, a = X(Math.max(first, from)), b = X(to);
  const set = (p: number, q: number) => { let [s, t] = p < q ? [p, q] : [q, p]; if (t - s < DAY) t = s + DAY; if (t > now) { s -= t - now; t = now; } onChange([Math.max(first, s), t]); };
  const kind = (x: number) => (Math.abs(x - a) < 7 ? 'a' : Math.abs(x - b) < 7 ? 'b' : x > a && x < b && b - a < w - 12 ? 'move' : 'new');
  const move = (e: PointerEvent) => {
    const x = place(e), d = drag.current; if (!d) { ref.current!.style.cursor = { a: 'ew-resize', b: 'ew-resize', move: 'grab', new: 'crosshair' }[kind(x)]; return; }
    if (d.kind === 'a') set(T(x), d.to); else if (d.kind === 'b') set(d.from, T(x)); else if (d.kind === 'new') { if (Math.abs(x - d.x) > 3) set(T(d.x), T(x)); }
    else { const by = Math.max(first - d.from, Math.min(now - d.to, (x - d.x) / w * (now - first))); onChange([d.from + by, d.to + by]); }
  };
  const key = (e: React.KeyboardEvent) => { const by = { ArrowLeft: -DAY, ArrowRight: DAY }[e.key]; if (by) { e.preventDefault(); if (from + by >= first && to + by <= now + 1000) onChange([from + by, Math.min(now, to + by)]); } };
  return (
    <div ref={ref} tabIndex={0} role="group" aria-label={`Period on screen: ${date(from)} to ${date(to)}. Arrow keys move it by one day.`} onKeyDown={key} className="min-w-0 flex-1 max-sm:basis-full touch-none rounded-sm select-none"
      onPointerDown={(e) => { const x = place(e); drag.current = { kind: kind(x), x, from: Math.max(first, from), to }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={move} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
      {w > 0 && <svg width={w} height={H + 16} className="block" aria-hidden>
        <rect width={w} height={H} fill="var(--color-raised)" fillOpacity={0.5} rx={3} />
        {m.oldest > first + DAY && !m.d.sample && <rect width={X(m.oldest)} height={H} fill="url(#none)" rx={3} />}
        <defs><pattern id="none" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line y2="7" stroke="var(--color-edge)" strokeOpacity=".55" strokeWidth="1.5" /></pattern></defs>
        <rect x={a} width={Math.max(2, b - a)} height={H} fill="var(--color-ink)" fillOpacity={0.1} />
        {bars.map((v, i) => { const x = i * w / n, on = x >= a - 3 && x <= b; return v > 0 && <rect key={i} x={x} y={H - 3 - Math.sqrt(v / max) * (H - 8)} width={Math.max(1.5, w / n - 1)} height={Math.sqrt(v / max) * (H - 8) + 3} fill="var(--color-down)" fillOpacity={on ? 1 : 0.3} />; })}
        {[a, b - 3].map((x, i) => <g key={i}><rect x={Math.max(0, x)} width={3} height={H} fill="var(--color-ink)" rx={1.5} /></g>)}
        {timeTicks(first, now, w / 70).map((t) => X(t.t) < w - 30 && <text key={t.t} x={X(t.t)} y={H + 13} fontSize={11.5} fill="var(--color-soft)">{t.text}</text>)}
      </svg>}
    </div>
  );
}

type Item = { text: string; note: string; device?: boolean; run: () => void };
/** Jump to any device, cause, service or screen. Opens with Ctrl+K. */
export function Finder({ open, close, screens, actions }: { open: boolean; close: () => void; screens: [Nav['view'], string][]; actions: Item[] }) {
  const { m, a, mail, go } = useApp(), [q, setQ] = useState(''), [at, setAt] = useState(0), box = useRef<HTMLDialogElement>(null), list = useRef<HTMLUListElement>(null);
  useEffect(() => { const d = box.current!; if (open && !d.open) { setQ(''); setAt(0); d.showModal(); } else if (!open && d.open) d.close(); }, [open]);
  const items = useMemo<Item[]>(() => {
    if (!open) return [];
    const all: Item[] = [...screens.map(([view, text]) => ({ text, note: 'Screen', run: () => go({ view }) })), ...actions, ...[...m.devices.values()].map((v) => ({ text: v.name, note: `Device in ${v.group}`, device: true, run: () => go({ view: 'log', dev: v.id }) })), ...a.services.map((s) => ({ text: s.name, note: 'Service', run: () => go({ view: 'services', service: s.name }) })), ...a.causes.map((c) => ({ text: c.title, note: `Cause, ${plural(c.list.length, 'alarm')}`, run: () => go({ view: 'causes', cause: c.key }) })), ...mail.rules.map((x) => ({ text: fixWords(mail, x).title, note: `Email fix, ${x.saves} fewer`, run: () => go({ view: 'emails', fix: x.key }) }))];
    const words = q.toLowerCase().split(/\s+/).filter(Boolean); const own = (x: Item) => words.every((k) => x.text.toLowerCase().includes(k)); return all.filter((x) => words.every((k) => `${x.text} ${x.note}`.toLowerCase().includes(k))).sort((x, y) => +own(y) - +own(x)).slice(0, 40);
  }, [open, q, m, a, mail]);   // eslint-disable-line
  const run = (x?: Item) => { if (x) { close(); x.run(); } };
  const key = (e: React.KeyboardEvent) => { const by = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (by) { e.preventDefault(); const n = Math.max(0, Math.min(items.length - 1, at + by)); setAt(n); list.current?.children[n]?.scrollIntoView({ block: 'nearest' }); } else if (e.key === 'Enter') { e.preventDefault(); run(items[at]); } };
  return (
    <dialog ref={box} onClose={close} onClick={(e) => { if (e.target === box.current) close(); }} aria-label="Search" className="mx-auto mt-[14vh] w-[min(600px,92vw)] overflow-hidden rounded-xl border border-edge bg-pop p-0 text-ink shadow-2xl backdrop:bg-black/50">
      <label className="flex items-center gap-3 border-b border-line px-4"><Search size={18} className="text-soft" /><input autoFocus aria-label="Search devices, causes and screens" placeholder="Search devices, causes, services or screens" className="w-full bg-transparent py-3.5 text-base outline-none" value={q} onChange={(e) => { setQ(e.target.value); setAt(0); }} onKeyDown={key} /></label>
      <ul ref={list} className="max-h-[46vh] overflow-y-auto p-1.5">{items.map((x, i) => <li key={x.note + x.text + i}><button type="button" onClick={() => run(x)} onPointerMove={() => setAt(i)} className={`flex w-full items-baseline justify-between gap-6 rounded-lg px-3 py-2 text-left ${i === at ? 'bg-raised' : ''}`}><span className="min-w-0 truncate font-medium">{x.device && <Device name={x.text} size={17} className="mr-2.5 align-[-3px] text-soft" cutout="var(--color-pop)" />}{x.text}</span><span className="text-sm whitespace-nowrap text-soft">{x.note}</span></button></li>)}{!items.length && open && <li className="px-3 py-6 text-center text-soft">Nothing found</li>}</ul>
    </dialog>
  );
}
export const Period = ({ from, to }: { from: number; to: number }): ReactNode => (to - from < 3 * DAY ? `${when(from)} to ${when(to)}` : `${new Date(from).getFullYear() === new Date(to).getFullYear() ? short(from) : date(from)} to ${date(to)}`);
export { tip };
