import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build, DAY, HOUR, MIN } from '../src/analysis.ts';
import { measure } from '../src/measure.ts';
import { sample } from '../src/sample.ts';
import { count, shares, slots } from '../src/trend.ts';
import { frame, number, panels, readValues, shower, stepFor, usual } from '../src/values.ts';

const now = +new Date(2026, 5, 30, 12), m = build(sample(now)), sensor = (dev: string, name: string) => +Object.keys(m.d.sensors).find((id) => m.d.sensors[id][1] === dev && m.d.sensors[id][0] === name)!;

test('numbers are read in English and in German', () => {
  assert.equal(number('1,234.5 kbit/s'), 1234.5); assert.equal(number('1.234,5 kbit/s'), 1234.5); assert.equal(number('0,125 s'), 0.125); assert.equal(number('12,345'), 12345); assert.equal(number('24 %'), 24); assert.ok(Number.isNaN(number('OK')));
});
test('a PRTG answer becomes lines with units', () => {
  const v = readValues({ histdata: [{ datetime: 'x', datetime_raw: 46000, 'Ping Time': 4, Minimum: 3, Maximum: 9, 'Packet Loss': 0, Downtime: 0, coverage: '100 %' }, { datetime: 'x', datetime_raw: 46000 + 1 / 24, 'Ping Time': '', Minimum: '', Maximum: '', 'Packet Loss': '', coverage: '0 %' }] }, 0, HOUR, '4 msec');
  assert.equal(v.t[1] - v.t[0], HOUR); assert.deepEqual(v.channels.map((c) => c.name + ' ' + c.unit), ['Ping Time ms', 'Minimum ms', 'Maximum ms', 'Packet Loss %']); assert.equal(v.channels[0].values[1], null);
  const p = panels(v); assert.equal(p.length, 1); assert.equal(p[0].low!.name, 'Minimum');
  const w = readValues({ histdata: [{ 'Traffic In (speed)': 125000, 'Traffic In (volume)': 5e8, 'Traffic Out (speed)': 1000 }] }, 1000, HOUR, '1 Mbit/s'); assert.deepEqual(w.channels.map((c) => c.unit), ['speed', 'speed']); assert.deepEqual(w.t, [1000]); assert.equal(shower('speed')(125000), '1 Mbit/s');
  const disk = panels(readValues({ histdata: [{ 'Free Bytes C:': 5e9, 'Free Space C:': '41 %' }] }, 0, HOUR, '41 %')); assert.deepEqual(disk.map((x) => x.unit), ['%']);
  assert.deepEqual(readValues({}, 0, HOUR), { t: [], channels: [] });
});
test('the same minute does not ask PRTG twice', () => {
  assert.deepEqual(frame(now - 7 * DAY, now + 60000), frame(now - 7 * DAY + 60000, now + 120000)); for (const d of [1, 7, 30, 91, 365]) { const f = frame(now - d * DAY, now); assert.ok((f.to - f.from) / f.step <= 2000); assert.equal(f.step, stepFor(d * DAY)); }
});
test('the usual range follows the hour of the day', () => {
  const t = Array.from({ length: 21 * 24 }, (_, i) => +new Date(2026, 5, 1, i)), v = t.map((x) => (new Date(x).getHours() === 12 ? 80 : 10 + (x / HOUR) % 5)), u = usual(t, v)!, noon = t.findIndex((x) => new Date(x).getHours() === 12);
  assert.ok(u.low[noon]! > 60); assert.ok(u.high[noon + 1]! < 30); assert.equal(usual(t, t.map((_, i) => (i % 40 ? 0 : 9))), null); assert.equal(usual(t.slice(0, 48), v.slice(0, 48)), null);
});
test('sample measurements fit the sample failures', () => {
  const id = sensor('scanner-wifi', 'Ping'), long = m.failures.find((f) => f.id === id && f.len > HOUR)!, v = measure(m, id, long.t - 3 * HOUR, long.t + long.len + 3 * HOUR, 5 * MIN), at = (t: number) => v.channels[0].values[v.t.findLastIndex((x) => x <= t)];
  assert.equal(at(long.t + long.len / 2), null); assert.ok(at(long.t - 2.9 * HOUR)! > 0); assert.ok(at(long.t - 10 * MIN)! > at(long.t - 2.9 * HOUR)!);
  const cpu = m.failures.find((f) => f.sensor === 'CPU Load' && f.len > 30 * MIN)!, c = measure(m, cpu.id, cpu.t + 5 * MIN, cpu.t + 20 * MIN, 5 * MIN); assert.ok(c.channels[0].values[0]! > 95);
  assert.deepEqual(measure(m, id, now - DAY, now, HOUR), measure(m, id, now - DAY, now, HOUR));
});
test('bars begin at round times and lose nothing', () => {
  for (const d of [0.1, 1, 7, 30, 365]) { const from = now - d * DAY, s = slots(from, now, 80), inside = m.failures.filter((f) => f.t >= from && f.t < now); assert.ok(s.at.length <= 82); assert.ok(s.at[0] <= from); assert.equal(count(s, inside.map((f) => f.t)).reduce((a, b) => a + b, 0), inside.length); }
  const s = slots(now - 30 * DAY, now, 80); assert.equal(new Date(s.at[3]).getHours() % 12, 0); assert.equal(Math.round(shares(s, [[now - 5 * DAY, now - 3 * DAY]]).reduce((a, b) => a + b, 0)), 2 * DAY);
});
