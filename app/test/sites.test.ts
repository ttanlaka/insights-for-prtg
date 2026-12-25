import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answer, build, DAY, HOUR, siteOf, SLOT, type Settings } from '../src/analysis.ts';
import { dependencies, layout } from '../src/network.ts';
import { analyse } from '../src/noise.ts';
import { sample, SAMPLE_SETTINGS as S } from '../src/sample.ts';
import { joinSettings, merge, sampleParts, splitSettings, type Part } from '../src/sites.ts';
import { versus } from '../src/trend.ts';

const now = +new Date(2026, 5, 30, 12), d = sample(now), one = answer(build(d), 365, S), two = sampleParts(d);
const twins: Part[] = ['Berlin', 'Hamburg'].map((name) => ({ id: name, name, url: `https://${name}`, data: { ...d, sample: false } }));

test('one server stays exactly as it is', () => { assert.equal(merge([two[0]]), two[0].data); });
test('the sample as two servers gives the same sums as one', () => {
  const sets = { main: S, branches: S }, m = build(merge(two)), a = answer(m, 365, joinSettings(two, sets));
  assert.equal(a.failures.length, one.failures.length); assert.equal(m.devices.size, 30); assert.ok(Math.abs(a.lost - one.lost) < 1000); assert.ok(Math.abs(a.cost! - one.cost!) < 1); assert.ok(Math.abs(a.seen - one.seen) < 1e-3);   // the branches have a shorter log
  const b = answer(build(merge(two, 'branches')), 365, joinSettings(two, sets)); assert.deepEqual(new Set(b.services.map((s) => s.name)), new Set(['Branch North', 'Branch South']));
});
test('two servers with the same numbers and names never mix', () => {
  const m = build(merge(twins)), a = answer(m, 365, { currency: 'EUR', services: {} });
  assert.equal(a.failures.length, 2 * one.failures.length); assert.equal(m.devices.size, 60); assert.equal(a.services.length, 10); assert.ok(m.devices.get(SLOT + [...build(d).devices.keys()][0])!.group.endsWith('(Hamburg)'));
  for (const x of m.incidents) assert.equal(new Set([...x.devs].map(siteOf)).size, 1);
  for (const [dev, l] of dependencies(m, S)) assert.equal(siteOf(dev), siteOf(l.parent));   // PRTG cannot set a dependency between two servers
  const r = analyse(m, now - 365 * DAY, now), alone = analyse(build(d), now - 365 * DAY, now); assert.equal(r.before, 2 * alone.before); assert.equal(r.after, 2 * alone.after);
  assert.deepEqual(layout(m, dependencies(m, S), new Set()).nodes.filter((n) => n.kind === 'root').map((n) => n.name), ['Berlin', 'Hamburg']);
});
test('settings go back to the server they belong to', () => {
  const dev = [...build(d).devices.keys()], own: Settings = { currency: 'CHF', services: { Warehouse: { cost: 5, skip: [dev[1]] }, 'Deleted group': { cost: 9 } }, parents: { [dev[0]]: dev[1], [dev[2]]: 0 }, mail: { delay: 120, off: ['own', 'dep' + dev[1]], first: [dev[3]] } };
  const sets = { Berlin: own, Hamburg: { ...own, services: { Warehouse: { cost: 7 } }, parents: {}, mail: { delay: 120, off: ['own'], first: [] } } }, all = joinSettings(twins, sets);
  assert.equal(all.services['Warehouse (Berlin)'].cost, 5); assert.equal(all.services['Warehouse (Hamburg)'].cost, 7); assert.deepEqual(splitSettings(twins, sets, all), sets);
  const next = splitSettings(twins, sets, { ...all, parents: { ...all.parents, [SLOT + dev[4]]: SLOT + dev[5] }, services: { ...all.services, 'Warehouse (Hamburg)': { cost: 8 } } });
  assert.deepEqual(next.Berlin, sets.Berlin); assert.deepEqual(next.Hamburg.parents, { [dev[4]]: dev[5] }); assert.equal(next.Hamburg.services.Warehouse.cost, 8);
});
test('a server with a short log does not count as up before that', () => {
  const late = { ...twins[1], data: { ...twins[1].data, rows: d.rows.filter((r) => r[1] > now - 30 * DAY) } }, m = build(merge([twins[0], late])), a = answer(m, 365, { currency: 'EUR', services: {} }), of = (n: string) => a.services.find((s) => s.name === n)!;
  assert.ok(of('Warehouse (Berlin)').window > 360 * DAY); assert.ok(of('Warehouse (Hamburg)').window <= 30 * DAY); assert.equal(m.since.size, 2);
  const v = versus(m, a, 365, S)!; assert.ok(v.half && v.before.from >= now - 31 * DAY);
});
test('a server that cannot be reached is unknown, not fine', () => {
  const gone = { ...twins[1], error: 'no answer', data: { ...twins[1].data, now: now - 20 * DAY, rows: d.rows.filter((r) => r[1] < now - 20 * DAY) } }, m = build(merge([twins[0], gone])), a = answer(m, 30, { currency: 'EUR', services: {} });
  assert.equal(a.services.find((s) => s.name === 'Warehouse (Hamburg)')!.known, false); assert.equal(a.services.find((s) => s.name === 'Warehouse (Berlin)')!.known, true);
  assert.ok(m.failures.filter((f) => siteOf(f.id) === 1).every((f) => f.end !== null && f.end <= now - 20 * DAY + HOUR));
});
