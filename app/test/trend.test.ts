import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answer, build, DAY } from '../src/analysis.ts';
import { sample, SAMPLE_SETTINGS as S } from '../src/sample.ts';
import { buckets, change, devicesHit, lostTime, pack, tally, versus } from '../src/trend.ts';

const now = +new Date(2026, 5, 30, 12), m = build(sample(now)), year = answer(m, 365, S), month = answer(m, 30, S);
test('a month is compared with the month before, a full year with its own halves', () => {
  const v = versus(m, month, 30, S)!; assert.equal(v.half, false); assert.equal(v.length, '30 days');
  assert.equal(v.before.failures.length, m.failures.filter((f) => f.t >= now - 60 * DAY && f.t < now - 30 * DAY).length);
  const y = versus(m, year, 365, S)!; assert.equal(y.half, true); assert.equal(y.length, '6 months'); assert.equal(y.now.failures.length + y.before.failures.length, year.failures.length);
  const week = build({ ...m.d, rows: m.d.rows.filter((r) => r[1] > now - 4 * DAY) }); assert.equal(versus(week, answer(week, 7, S), 7, S), null);
});
test('the parts of a trend line add up to the whole', () => {
  const b = buckets(year), sum = (l: number[]) => l.reduce((x, y) => x + y, 0);
  assert.equal(sum(tally(b, year.failures.map((f) => f.t))), year.failures.length); assert.ok(Math.abs(sum(lostTime(b, year)) - year.lost) < 1000); assert.ok(Math.max(...devicesHit(b, year)) <= m.devices.size);
});
test('changes are said in words that fit the numbers', () => {
  assert.deepEqual(change(80, 100), { dir: -1, text: '20\u00a0% less' }); assert.deepEqual(change(3, 2), { dir: 1, text: '2 before' }); assert.deepEqual(change(101, 100), { dir: 0, text: 'about the same' }); assert.equal(change(0, 0), null); assert.equal(change(50, 0)!.text, 'none before'); assert.equal(change(500, 100)!.text, '5.0 times as much');
});
test('every order of widgets fills its rows', () => {
  const sizes = [3, 3, 3, 3, 5, 4, 3, 12]; assert.deepEqual(pack(sizes), sizes);
  for (let k = 0; k < 200; k++) { const l = sizes.slice().sort(() => Math.sin(k * 7 + l0++) ).slice(0, 1 + (k % 8)), p = pack(l); let row = 0; p.forEach((x, i) => { assert.ok(x >= l[i]); row += x; assert.ok(row <= 12); if (row === 12) row = 0; }); assert.equal(row, 0); }
});
let l0 = 0;
