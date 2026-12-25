import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answer, build, cross, forecast, HOUR, DAY, MIN, total, union, workHours, type Data, type Settings } from '../src/analysis.ts';
import { reasonOf } from '../src/reasons.ts';
import { sample, SAMPLE_SETTINGS } from '../src/sample.ts';

const now = +new Date(2026, 5, 30, 12), none: Settings = { currency: 'EUR', services: {} };
const make = (rows: Data['rows'], more: Partial<Data> = {}): Data => ({ v: 1, server: 'x', now, rows: rows.sort((a, b) => a[1] - b[1]), sensors: { 1: ['Ping', 'router', 'Shop', 100], 2: ['HTTP', 'router', 'Shop', 100], 3: ['Ping', 'till', 'Shop', 200], 4: ['Disk Free', 'till', 'Shop', 200], 5: ['HTTP', 'site', 'Web', 300] }, ...more });
const at = (h: number) => now - h * HOUR, TIMEOUT = 'Request timed out', LIMIT = '5 % (Free) is below the error limit of 10 %';

test('time ranges', () => {
  assert.deepEqual(union([[5, 8], [1, 3], [2, 4], [6, 6]]), [[1, 4], [5, 8]]);
  assert.deepEqual(cross([[1, 5], [7, 9]], [[3, 8]]), [[3, 5], [7, 8]]);
  assert.equal(total(workHours(+new Date(2026, 5, 22), +new Date(2026, 5, 29))), 50 * HOUR);   // one week
});
test('service time: overlaps count once, limits do not count, cost and target follow', () => {
  const m = build(make([[5, at(1000), 607], [1, at(100), 608, TIMEOUT], [1, at(98), 607], [3, at(99), 608, TIMEOUT], [3, at(97), 607], [4, at(50), 608, LIMIT], [4, at(10), 607]]));
  const s = answer(m, 30, { currency: 'EUR', services: { Shop: { cost: 100, target: 99.5 } } }).services.find((x) => x.name === 'Shop')!;
  assert.equal(s.lost, 3 * HOUR); assert.equal(s.cost, 300); assert.equal(Math.round(s.allowed / MIN), 216); assert.equal(s.ok, true);
  const t = answer(m, 30, { currency: 'EUR', services: { Shop: { target: 99.9, skip: [200] } } }).services.find((x) => x.name === 'Shop')!;
  assert.equal(t.lost, 2 * HOUR); assert.equal(t.ok, false); assert.equal(t.cost, null);
});
test('working hours: a night outage costs nothing', () => {
  const night = +new Date(2026, 5, 24, 1), m = build(make([[5, at(1000), 607], [1, night, 608, TIMEOUT], [1, night + 8 * HOUR, 607]]));
  assert.equal(answer(m, 30, { currency: 'EUR', services: { Shop: { hours: 'work' } } }).services.find((x) => x.name === 'Shop')!.lost, HOUR);   // only 8:00 to 9:00
});
test('without Ping all sensors must be down', () => {
  const m = build(make([[5, at(5), 608, TIMEOUT], [5, at(4), 607], [2, at(3), 608, TIMEOUT], [2, at(2), 607]]));
  assert.equal(total(m.devices.get(300)!.down), HOUR); assert.equal(total(m.devices.get(100)!.down), 0);
});
test('blind time is not a failure, and it lowers what was seen', () => {
  const m = build(make([[1, at(100), 607], [1, at(50), 601], [1, at(40), 607], [2, at(50), 601], [2, at(40), 607]])), a = answer(m, 30, none);
  assert.equal(a.failures.length, 0); assert.equal(a.dark.length, 1); assert.equal(a.dark[0].sensors, 2); assert.equal(a.seen.toFixed(3), '0.960');   // 20 of 500 sensor hours
});
test('a warning before the failure is measured', () => {
  const m = build(make([[4, at(10), 609], [4, at(7), 608, LIMIT], [4, at(6), 607], [4, at(5), 608, LIMIT]]));
  assert.deepEqual(m.failures.map((f) => f.warned), [3 * HOUR, 0]); assert.equal(m.failures[1].end, null);
});
test('forecast finds the day, and stays silent without a trend', () => {
  const p = Array.from({ length: 30 }, (_, i) => 40 - i); p[12] = 90;
  assert.equal(Math.round(forecast(p, 1).days!), 10);
  assert.equal(forecast(Array.from({ length: 30 }, (_, i) => 50 + (i % 3)), 10).days, null);
  assert.equal(forecast([50, 40, 30], 10).days, null);
});
test('real PRTG messages get the right explanation', () => {
  const t: [string, string][] = [['Probe disconnected (Disconnected)', 'probe'], ['99 % (System CPU Load) is above the error limit of 98 % in System CPU Load.', 'limit'], ['Data storage is less than 5,0 GByte.. To resolve this issue, see (code: PE123)', 'limit'], ["Error caused by lookup value 'No' in channel 'Records Resolved' — 0 # (Record Count) is below the error limit of 1 # in Record Count. No records of the requested type found", 'dns'], ['Timeout Error: The sensor failed to communicate with the target system. Please check that the SNMP Port, Context Name are correct.', 'snmp'], ['Error # occurred: Timeout while contacting DNS servers.', 'dns'], ['Connection timed out (socket error # 10060)', 'timeout'], ['Connection could not be established (WinRM cannot complete the operation.', 'windows'], ['Connection could not be established (The client cannot connect to the destination specified in the request. Verify that the service', 'windows'], ['No route to host Socket Error # 10065 No route to host.', 'route'], ['Host not found. Socket Error # 11001 Host not found.', 'dns'], ['No response (check: firewalls, routing, SNMP settings, passwords, etc) (SNMP error # -2003)', 'snmp'], ['Zeitüberschreitung der Anforderung', 'timeout'], ['HTTP/1.1 401 Unauthorized', 'login'], ['HTTP/1.1 503 Service Unavailable', 'web'], ['5 % unterschreitet die Fehlergrenze von 10 %', 'limit'], ['Access is denied (80070005)', 'login'], ['Socket error # 10061 Connection refused.', 'refused'], ['', 'none']];
  for (const [text, id] of t) assert.equal(reasonOf(text).id, id, text);
});
test('the hidden problems in the sample data are found, and the sums agree', () => {
  const m = build(sample(now)), a = answer(m, 365, SAMPLE_SETTINGS), sum = (l: number[]) => l.reduce((x, y) => x + y, 0);
  assert.equal(sum(a.causes.map((c) => c.list.length)), a.failures.length);
  assert.equal(a.causes[0].key, 'wide|Warehouse');
  assert.ok(a.dependencies.some((d) => d.group === 'Warehouse' && d.master?.name === 'router-wh'));
  assert.ok(a.causes.some((c) => c.title.includes('backup-nas') && c.note.includes('2:00')));
  assert.ok(a.dark.length === 9 && a.dark.every((d) => d.groups.join() === 'Branch South'));
  assert.equal(a.watch.length, 3); assert.ok(a.watch.every((w) => w.since));
  assert.ok(a.forecasts.find((f) => f.device === 'db-main')!.days! < 25 && a.forecasts.find((f) => f.device === 'web-1')!.days === null);
  assert.ok(a.services.every((s) => s.lost <= s.window && s.share >= 0 && s.share <= 1));
  assert.ok(answer(m, 7, SAMPLE_SETTINGS).failures.every((f) => f.t >= now - 7 * DAY));
});
test('a restart of PRTG does not make a second failure, and forgotten devices are left out', () => {
  const m = build(make([[5, at(900), 607], [1, at(400), 608, TIMEOUT], [1, at(200), 601], [1, at(199.9), 608, TIMEOUT]])), a = answer(m, 30, none), s = a.services.find((x) => x.name === 'Shop')!;
  assert.equal(m.failures.length, 1); assert.equal(m.failures[0].len, 400 * HOUR);
  assert.deepEqual(a.forgotten.map((v) => v.name), ['router']); assert.equal(s.lost, 0); assert.ok(s.parked.has(100));
  assert.equal(answer(m, 30, { currency: 'EUR', services: { Shop: { skip: [] } } }).services.find((x) => x.name === 'Shop')!.lost, 400 * HOUR);
});
test('PRTG knows it is up again although the log does not', () => {
  const live = { 1: { status: 3, message: 'OK', value: '', tags: '', lastDown: at(8) } }, m = build(make([[1, at(10), 608, TIMEOUT]], { live }));
  assert.equal(m.failures[0].len, 2 * HOUR);
});
test('a service nobody watched is unknown, not on target, and equal names can be told apart', () => {
  const d = make([[1, at(700), 607], [5, at(600), 601]], { sensors: { 1: ['Ping', 'Probe Device', 'Shop', 100], 5: ['Ping', 'Probe Device', 'Web', 300] } }), a = answer(build(d), 30, none), s = (n: string) => a.services.find((x) => x.name === n)!;
  assert.deepEqual([s('Shop').known, s('Shop').ok, s('Web').known, s('Web').ok], [true, true, false, false]);
  assert.deepEqual([...build(d).devices.values()].map((v) => v.name), ['Probe Device (Shop)', 'Probe Device (Web)']);
});
