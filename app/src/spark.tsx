// Small trend lines, and the words next to them.
import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react';
import { useState } from 'react';
import type { Change } from './trend.ts';
import { tip, useWidth } from './ui.tsx';

/** One quiet line that starts at zero. Move over it to read each part. */
export function Spark({ values, say, label, height = 38 }: { values: number[]; say: (i: number) => string; label: string; height?: number }) {
  const [ref, w] = useWidth<HTMLDivElement>(), [on, set] = useState<number | null>(null), n = values.length, max = Math.max(...values, 1e-9), X = (i: number) => 4 + i / Math.max(1, n - 1) * (w - 8), Y = (v: number) => height - 3 - v / max * (height - 8), at = on ?? n - 1;
  return (
    <div ref={ref} style={{ height }} onPointerMove={(e) => { const i = Math.max(0, Math.min(n - 1, Math.round((e.clientX - e.currentTarget.getBoundingClientRect().left - 4) / (w - 8) * (n - 1)))); set(i); tip(e, say(i)); }} onPointerLeave={() => { set(null); tip(); }}>
      {w > 0 && n > 1 && <svg width={w} height={height} role="img" aria-label={label} className="block">
        <line x1={0} x2={w} y1={height - 2.5} y2={height - 2.5} stroke="var(--color-line)" />
        <path d={'M' + values.map((v, i) => `${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('L')} fill="none" stroke="var(--color-soft)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {on !== null && <line x1={X(at)} x2={X(at)} y1={0} y2={height} stroke="var(--color-edge)" />}<circle cx={X(at)} cy={Y(values[at])} r={4} fill="var(--color-ink)" stroke="var(--color-surface)" strokeWidth={2} />
      </svg>}
    </div>
  );
}
/** Less is good news for everything this app counts. The arrow says it without colour. */
export function Delta({ c, after = '' }: { c: Change | null; after?: string }) {
  if (!c) return null;
  const I = c.dir < 0 ? ArrowDownRight : c.dir > 0 ? ArrowUpRight : ArrowRight;
  return <span className="inline-flex items-start gap-1 text-sm leading-snug text-soft"><I size={16} className={`mt-px flex-none ${c.dir < 0 ? 'text-up' : c.dir > 0 ? 'text-down' : ''}`} /><span>{c.text}{after}</span></span>;
}
