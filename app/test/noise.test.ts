// node --test test/noise.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { answer, build, DAY, type Data } from '../src/analysis.ts';
import { analyse as run0, evidence, words, type Options } from '../src/noise.ts';
import { sample as year, SAMPLE_SETTINGS } from '../src/sample.ts';

const read = (f: string) => JSON.parse(readFileSync(new URL('./' + f, import.meta.url), 'utf8').replace(/^\ufeff/, ''));
const planted = read('mail-expected.json'), rows = read('mail-messages.json').messages.map((x: any) => [x.objid, Math.round((x.datetime_raw - 25569) * 86400) * 1000, x.status_raw]).sort((a: number[], b: number[]) => a[1] - b[1]) as Data['rows'];
const sample = build({ v: 1, server: 'x', now: rows.at(-1)![1], sensors: Object.fromEntries(read('mail-sensors.json').sensors.map((s: any) => [s.objid, [s.name, s.device, 'x', s.parentid]])), rows });
const analyse = (m: typeof sample, o: Options, days = 30) => run0(m, m.d.now - days * DAY, m.d.now, o);
const o = { delay: 60 };
const dep = (r: ReturnType<typeof analyse>, name: string) => r.rules.find((x) => x.kind === 'dep' && r.devices.get(x.master!) === name)!;

test('the sample gives the same numbers as the script', () => {
  const r = analyse(sample, o);
  assert.equal(dep(r, 'lb-1').saves, planted.loadBalancer); assert.equal(dep(r, 'branch-router').saves, planted.branchRouter);
  assert.deepEqual(dep(r, 'lb-1').members!.map((d) => r.devices.get(d)), ['api-1', 'api-2', 'web-1', 'web-2']);
  assert.equal(r.rules.filter((x) => x.kind === 'dep').length, 2);
  assert.equal(r.rules.find((x) => x.key === 'own')!.saves, planted.sameDevice); assert.equal(r.rules.find((x) => x.key === 'flap')!.saves, planted.flapping);
  assert.equal(r.after, planted.stillNeeded); assert.equal(r.rules.reduce((s, x) => s + x.saves, 0) + r.after, r.before);
  for (const x of r.rules) assert.equal(x.parts.reduce((s, p) => s + p.n, 0), x.saves);
});
test('switching a fix off gives its emails back, and the sums still agree', () => {
  const on = analyse(sample, o), key = dep(on, 'lb-1').key, r = analyse(sample, { ...o, off: [key] });
  assert.ok(r.after > on.after && r.after < on.before); assert.equal(r.rules.length, on.rules.length);
  assert.equal(r.rules.filter((x) => x.key !== key).reduce((s, x) => s + x.saves, 0) + r.after, r.before);
  assert.equal(r.rules.find((x) => x.key === key)!.saves, planted.loadBalancer);
  const none = analyse(sample, { ...o, off: on.rules.map((x) => x.key) }); assert.equal(none.after, none.before); assert.ok(none.alarms.every((a) => !a.by));
});
test('a longer waiting time never sends more', () => {
  const l = [0, 60, 300, 900, 3600].map((delay) => analyse(sample, { ...o, delay }).before); assert.ok(l.every((n, i) => !i || n <= l[i - 1]));
  assert.ok(!analyse(sample, { ...o, delay: 300 }).rules.some((x) => x.key === 'flap'));
});

// Small cases written by hand. Times are minutes.
const case1: Data['sensors'] = { 1: ['Ping', 'alpha', 'x', 10], 2: ['HTTP', 'alpha', 'x', 10], 3: ['Ping', 'beta', 'x', 20] };
const run = (rows: [number, number, number][], more = {}) => analyse(build({ v: 1, server: 'x', now: 7 * DAY, sensors: case1, rows: rows.map(([id, m, c]) => [id, m * 60000, c] as Data['rows'][0]).sort((a, b) => a[1] - b[1]) }), { delay: 60, ...more }, 7);
const both = [100, 1000, 2000].flatMap((t) => [[1, t, 608], [3, t + 0.3, 608], [1, t + 10, 607], [3, t + 10.3, 607]] as [number, number, number][]);
test('small cases', () => {
  const n = (r: { before: number; after: number }) => [r.before, r.after];
  assert.deepEqual(n(run([])), [0, 0]);
  assert.equal(run([[1, 10, 608], [1, 10.5, 607]]).tooShort, 1);
  assert.equal(run([[1, 10, 608], [1, 12, 608], [1, 20, 607]]).before, 1);
  assert.equal(run([[1, 10, 608], [1, 10, 608], [1, 20, 607]]).before, 1);
  assert.equal(run([[1, 10, 608]]).before, 1);
  assert.deepEqual(n(run([[1, 10, 608], [2, 10.2, 608], [1, 20, 607], [2, 20.2, 607]])), [2, 1]);
  assert.equal(run([[1, 10, 608], [2, 10.2, 608], [1, 20, 607], [2, 40, 607]]).after, 2);
  assert.equal(run([[2, 5, 608], [1, 10, 608], [1, 20, 607], [2, 20.2, 607]]).after, 2);
  assert.deepEqual(n(run([[1, 10, 608], [2, 10, 608], [1, 10.5, 607], [2, 14, 607]])), [1, 1]);
  assert.equal(run(both.slice(0, 8)).rules.length, 0);
});
test('two devices that always fail together: unsure, until the user says which one comes first', () => {
  const r = run(both); assert.equal(r.rules.length, 1); assert.equal(r.rules[0].unsure, true); assert.equal(r.after, 3);
  const e = evidence(r, r.rules[0]); assert.equal(e.length, 3); assert.equal(Math.round(Math.abs(e[0].after[0]!)), 18);
  const s = run(both, { first: [20] }); assert.equal(s.devices.get(s.rules[0].master!), 'beta'); assert.equal(s.rules[0].unsure, false);
  assert.match(words(s, s.rules[0]).title, /Let alpha depend on beta/);
});
test('a period in the middle of the year, and the rest of the app counts the same failures', () => {
  const now = +new Date(2026, 5, 30, 12), m = build(year(now)), a = answer(m, 365, SAMPLE_SETTINGS), r = run0(m, a.from, a.to, { delay: 0 });
  assert.equal(r.before, a.failures.length); assert.equal(r.rules.reduce((s, x) => s + x.saves, 0) + r.after, r.before);
  assert.equal(r.devices.get(r.rules.find((x) => x.kind === 'dep')!.master!), 'router-wh');
  const z = answer(m, 30, SAMPLE_SETTINGS, [now - 200 * DAY, now - 100 * DAY]), q = run0(m, z.from, z.to); assert.equal(q.before + q.tooShort, z.failures.length); assert.ok(q.alarms.every((x) => x.start * 1000 <= z.to));
});
