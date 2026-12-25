// One year of made-up data with a few problems hidden in it, so the app has something to find.
import { DAY, HOUR, MIN, type Data, type Settings, type Trend } from './analysis.ts';

export const SAMPLE_SETTINGS: Settings = { currency: 'EUR', services: { 'Warehouse': { cost: 850, target: 99.5 }, 'Data centre': { cost: 2400, target: 99.9 }, 'Head office': { cost: 300, target: 99, hours: 'work' }, 'Branch North': { cost: 220, target: 99.5 }, 'Branch South': { cost: 180, target: 99.5 } } };

export function sample(now = Date.now()): Data {
  let seed = 11; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)], n = (a: number, b: number) => Math.floor(a + r() * (b - a));
  const sensors: Data['sensors'] = {}, rows: Data['rows'] = [], devs: { name: string; g: string; list: number[] }[] = []; let id = 1000;
  const plan: Record<string, string[]> = { 'Head office': ['firewall-1', 'core-switch', 'wifi-floor-1', 'wifi-floor-2', 'printer-hr', 'print-server', 'phone-system'], 'Data centre': ['load-balancer', 'web-1', 'web-2', 'api-1', 'api-2', 'db-main', 'db-replica', 'backup-nas', 'mail-gateway', 'vm-host-1', 'vm-host-2'], 'Warehouse': ['router-wh', 'scanner-wifi', 'label-printer', 'camera-1', 'camera-2'], 'Branch North': ['router-north', 'switch-north', 'nas-north', 'pc-pool-north'], 'Branch South': ['router-south', 'switch-south', 'pc-pool-south'] };
  const extra = ['CPU Load', 'Disk Free', 'HTTP', 'Traffic', 'Memory', 'SSL Certificate'];
  const say: Record<string, () => string> = {
    'Ping': () => 'Request timed out (ICMP error # 11010)', 'HTTP': () => pick(['503 Service Unavailable', '502 Bad Gateway', 'Socket error # 10061 Connection refused.']),
    'Disk Free': () => `${n(3, 9)} % (Free Space C:) is below the error limit of 10 % in Free Space C:`, 'CPU Load': () => `${n(96, 100)} % (Total) is above the error limit of 95 % in Total`,
    'Traffic': () => 'No response (check: firewalls, routing, SNMP settings, IP addresses, SNMP version, community, passwords, etc) (SNMP error # -2003)', 'Memory': () => pick(['The RPC server is unavailable (code: PE015, 800706BA)', 'Access is denied (80070005)']), 'SSL Certificate': () => 'The certificate has expired',
  };
  for (const g in plan) for (const name of plan[g]) { const dev = ++id, list = ['Ping', ...extra.slice(0, 2 + n(0, 5))].map((x) => { sensors[++id] = [x, name, g, dev]; return id; }); devs.push({ name, g, list }); }
  const sec = (t: number) => Math.round(t / 1000) * 1000;
  const fail = (sid: number, t: number, len: number, text?: string, warn = 0) => { const a = sec(t + r() * 50000), b = sec(a + len); if (a > now) return; if (warn) rows.push([sid, sec(a - warn), 609]); rows.push([sid, a, 608, text ?? say[sensors[sid][0]]()]); if (b < now) rows.push([sid, b, 607]); };
  const outage = (f: (d: typeof devs[0]) => boolean, t: number, len: number) => devs.filter(f).forEach((d, i) => d.list.forEach((x, j) => fail(x, t + i * 5000 + j * 1500, len + r() * 2 * MIN, sensors[x][0] === 'Ping' ? 'Destination host unreachable (ICMP error # 11003)' : 'Socket error # 10060 Connection timed out.')));
  const any = () => { const d = new Date(now - r() * 364 * DAY); d.setHours(Math.floor(6 + (r() + r()) * 8), n(0, 60)); return +d; };
  const find = (name: string) => devs.find((d) => d.name === name)!, sensor = (dev: string, s: string) => find(dev).list.find((x) => sensors[x][0] === s)!;

  for (let i = 0; i < 14; i++) outage((d) => d.g === 'Warehouse', now - (9 + i * 25 + r() * 12) * DAY, 1.6 * HOUR + r() * 4 * HOUR);
  for (let i = 0; i < 6; i++) outage((d) => d.g === 'Branch North', any(), 0.5 * HOUR + r() * 4 * HOUR);
  outage((d) => d.g === 'Data centre', now - 143 * DAY, 2.6 * HOUR);
  for (let i = 0; i < 4; i++) outage((d) => /^(web|api|load)/.test(d.name), any(), 10 * MIN + r() * 50 * MIN);
  for (let i = 0; i < 14; i++) { const d = pick(devs.filter((x) => x.g !== 'Warehouse')); outage((x) => x === d, any(), 10 * MIN + r() * 90 * MIN); }
  for (let i = 0; i < 190; i++) { const d = pick(devs), x = pick(d.list.slice(1)), limit = /CPU|Disk/.test(sensors[x][0]); fail(x, any(), 2 * MIN + r() * r() * 5 * HOUR, undefined, limit && r() < 0.6 ? HOUR + r() * 5 * HOUR : 0); }
  for (let i = 0; i < 75; i++) fail(sensor('scanner-wifi', 'Ping'), any(), 1.2 * MIN + r() * 5 * MIN);
  for (let i = 0; i < 52; i++) { const d = new Date(now - (i * 7 + 1) * DAY); d.setHours(2, n(2, 40), 0, 0); fail(find('backup-nas').list[1], +d, 20 * MIN + r() * 40 * MIN); }
  fail(sensor('nas-north', 'Disk Free'), now - 5 * HOUR, 1e9);
  // The probe in Branch South sometimes goes to sleep, and PRTG sees nothing there.
  for (let i = 0; i < 9; i++) { const t = now - (4 + i * 39) * DAY, len = 10 * HOUR + r() * 50 * HOUR; devs.filter((d) => d.g === 'Branch South').forEach((d) => d.list.forEach((x) => rows.push([x, sec(t + r() * 20000), 601], [x, sec(t + len + r() * 20000), 607]))); }
  const live: Data['live'] = {}; for (const x in sensors) live[x] = { status: 3, message: 'OK', value: '', tags: '' };
  const set = (x: number, status: number, message: string, ago: number, code: number) => { live[x] = { status, message, value: '', tags: '' }; for (let i = rows.length - 1; i >= 0; i--) if (rows[i][0] === x && rows[i][1] > now - ago) rows.splice(i, 1); rows.push([x, sec(now - ago), code]); };
  live[sensor('nas-north', 'Disk Free')] = { status: 5, message: '9 % (Free Space C:) is below the error limit of 10 %', value: '9 %', tags: '' };
  set(sensor('firewall-1', 'CPU Load'), 7, 'Paused by user during the update', 118 * DAY, 604);
  set(sensor('mail-gateway', 'Disk Free'), 7, 'Paused by user', 61 * DAY, 604);
  set(sensor('db-main', 'CPU Load'), 4, '88 % (Total) is above the warning limit of 85 %', 23 * DAY, 609);
  rows.sort((a, b) => a[1] - b[1]);
  const line = (dev: string, last: number, perDay: number, wobble: number): Trend => ({ id: sensor(dev, 'Disk Free'), channel: 'Free Space C:', points: Array.from({ length: 60 }, (_, i) => +(last - perDay * (59 - i) + ((r() - 0.5) + 1.3 * Math.sin(i / 4 + dev.length) * (59 - i) / 59) * wobble).toFixed(1)) });
  return { v: 1, server: 'Demo environment · Simulated data', now, sensors, rows, live, sample: true, trends: [line('db-main', 21.5, -0.62, 1.9), line('nas-north', 9, -0.31, 1), line('vm-host-1', 34, -0.18, 1.5), line('web-1', 58, 0.01, 2), line('print-server', 47, -0.01, 3)] };
}
