// Talks to the small local server, which passes read-only questions on to PRTG.
import { DAY, HOUR, type Data, type Live, type Settings, type Trend } from './analysis.ts';

const secret = location.hash.slice(1);
const KEEP = new Set([601, 603, 604, 605, 606, 607, 608, 609, 610, 615]);

export async function api<T = any>(path: string, body?: unknown): Promise<T> {
  let r: Response;
  try { r = await fetch('/api/' + path, { method: body === undefined ? 'GET' : 'POST', headers: { 'X-Secret': secret }, body: body === undefined ? undefined : JSON.stringify(body) }); }
  catch { throw new Error('The app is not running any more. Start it again with "Start Dashboard".'); }
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}
const plain = (html: string) => (new DOMParser().parseFromString(html || '', 'text/html').body.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 300);
const time = (raw: unknown) => { const n = parseFloat(String(raw)); return n > 40000 ? Math.round((n - 25569) * 86400) * 1000 : 0; };   // PRTG counts days since 1899-12-30, in UTC

async function table(query: string, name: string, each: (x: any) => void, progress?: (n: number) => void) {
  for (let start = 0; start <= 400000; start += 2500) {
    const rows: any[] = (await api(`table?content=${name}&start=${start}${query}`))[name] || [];
    rows.forEach(each); progress?.(start + rows.length);
    if (rows.length < 2500) return;
  }
}
export async function load(server: string, old: Data | null, today: boolean, progress?: (text: string) => void): Promise<Data> {
  const now = Date.now(), prev: Data | null = old ?? await api('history'), sensors: Data['sensors'] = { ...prev?.sensors }, live: Record<string, Live> = {}, rows = new Map<string, Data['rows'][0]>();
  prev?.rows.forEach((r) => rows.set(`${r[0]}|${r[1]}|${r[2]}`, r));
  await table('', 'sensors', (x) => { sensors[x.objid] = [x.name, x.device, x.group || 'No group', x.parentid]; live[x.objid] = { status: +x.status_raw, message: plain(x.message_raw ?? x.message), value: plain(x.lastvalue), tags: x.tags || '', lastDown: time(x.lastdown_raw) }; });
  const span = prev && prev.now > now - 6 * DAY ? (today && new Date(prev.now).getDate() === new Date(now).getDate() ? 'today' : '7days') : '12months';
  await table('&span=' + span, 'messages', (x) => {
    const code = +x.status_raw, t = time(x.datetime_raw);
    if (KEEP.has(code) && sensors[x.objid]) rows.set(`${x.objid}|${t}|${code}`, code === 608 ? [+x.objid, t, code, plain(x.message_raw ?? x.message)] : [+x.objid, t, code]);
  }, (n) => progress?.(`Reading the PRTG log, ${n.toLocaleString('en')} entries so far`));
  // Sensors that were deleted in PRTG do not count any more.
  for (const id in sensors) if (!live[id]) delete sensors[id];
  const d: Data = { v: 1, server, now, sensors, rows: [...rows.values()].filter((r) => r[1] > now - 370 * DAY && sensors[r[0]]).sort((a, b) => a[1] - b[1]), live, trends: prev?.trends };
  await api('history', d);
  return d;
}

/** The free-space channels of one answer from PRTG, in percent. */
export function readTrend(id: number, answer: any): Trend[] {
  const out = new Map<string, number[]>();
  for (const row of answer?.histdata ?? []) for (const key in row) {
    if (!/free|frei|verfügbar|available/i.test(key) || /byte|_raw$/i.test(key)) continue;
    const v = typeof row[key] === 'number' ? row[key] : /%/.test(String(row[key])) ? parseFloat(String(row[key]).replace(',', '.')) : NaN;
    if (Number.isFinite(v)) { if (!out.has(key)) out.set(key, []); out.get(key)!.push(v); }
  }
  return [...out].filter(([, p]) => p.length > 1 && p.every((v) => v >= 0 && v <= 100)).map(([channel, points]) => ({ id, channel, points }));
}
let trendsRunning = false;
/** PRTG allows about five of these questions a minute, so they run slowly in the background, at most once a day. */
export async function loadTrends(d: Data, step: (done: number, of: number, trends: Trend[]) => void): Promise<void> {
  if (trendsRunning) return;
  const ids = Object.keys(d.sensors).filter((id) => /disk|volume|festplatte|speicherplatz/i.test(d.sensors[id][0] + ' ' + d.live?.[id]?.tags) && /%/.test(d.live?.[id]?.value ?? '')).sort((a, b) => parseFloat(d.live![a].value) - parseFloat(d.live![b].value)).slice(0, 12);
  const key = 'trends|' + d.server, last = +(localStorage.getItem(key) ?? 0);
  if (!ids.length || (d.trends?.length && Date.now() - last < 20 * HOUR)) return;
  trendsRunning = true; const all: Trend[] = [];
  try {
    for (let i = 0; i < ids.length; i++) {
      if (i > 3) await new Promise((r) => setTimeout(r, 13000));
      try { all.push(...readTrend(+ids[i], await api('trend?id=' + ids[i]))); } catch { /* this sensor has no history */ }
      step(i + 1, ids.length, [...all]);
    }
    localStorage.setItem(key, String(Date.now()));
  } finally { trendsRunning = false; }
}
export const NO_SETTINGS: Settings = { currency: 'EUR', services: {} };
export function saveFile(name: string, type: string, text: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
