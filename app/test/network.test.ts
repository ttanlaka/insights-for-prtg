import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answer, build, DAY } from '../src/analysis.ts';
import { circular, dependencies, explain, layout, moments } from '../src/network.ts';
import { analyse } from '../src/noise.ts';
import { sample, SAMPLE_SETTINGS as S } from '../src/sample.ts';

const now = +new Date(2026, 5, 30, 12), m = build(sample(now)), a = answer(m, 365, S), id = (n: string) => [...m.devices.values()].find((v) => v.name === n)!.id, links = dependencies(m, S);
test('dependencies come from the history, and the user has the last word', () => {
  assert.equal(links.get(id('camera-1'))!.parent, id('router-wh')); assert.equal(links.get(id('camera-1'))!.kind, 'seen'); assert.ok(links.get(id('camera-1'))!.hits >= 14);
  const mine = dependencies(m, { ...S, parents: { [id('camera-1')]: 0, [id('printer-hr')]: id('core-switch'), [id('core-switch')]: id('firewall-1'), [id('firewall-1')]: id('printer-hr') } });
  assert.equal(mine.get(id('camera-1')), undefined); assert.equal(['printer-hr', 'core-switch', 'firewall-1'].filter((n) => mine.has(id(n))).length, 2);   // the circle is cut
  const one = dependencies(m, { ...S, parents: { [id('printer-hr')]: id('core-switch') } }); assert.equal(one.get(id('printer-hr'))!.kind, 'set'); assert.equal(one.get(id('printer-hr'))!.parent, id('core-switch'));
  assert.ok(circular(one, id('core-switch'), id('printer-hr'))); assert.ok(!circular(one, id('core-switch'), id('firewall-1')));
});
test('the tree shows every device once, also with groups folded', () => {
  const t = layout(m, links, new Set()); assert.equal(t.nodes.filter((n) => n.kind === 'dev').length, m.devices.size); assert.equal(new Set(t.nodes.map((n) => n.key)).size, t.nodes.length);
  const f = layout(m, links, new Set(['Warehouse'])); assert.equal(f.nodes.find((n) => n.name === 'Warehouse')!.hidden, 5); assert.equal(f.nodes.filter((n) => n.kind === 'dev').length, m.devices.size - 5);
});
test('the root of a big failure is found with reasons, and a single event stays careful', () => {
  const w = explain(m, a.causes.find((c) => c.key === 'wide|Warehouse')!, links); assert.equal(w.root!.name, 'router-wh'); assert.equal(w.level, 'strong'); assert.ok(w.other);
  for (const c of a.causes) { const x = explain(m, c, links); assert.ok(x.reasons.length > 1); if (c.incidents.length < 3) assert.ok(x.reasons.some((r) => !r.ok)); }
});
test('a replay starts with the first alarm, and everything that recovers was down before', () => {
  for (const x of a.incidents.filter((i) => i.devs.size > 1)) { const l = moments(x), down = new Set<number>(); assert.equal(l[0].t, x.t); for (const e of l) { if (e.down) down.add(e.dev); else assert.ok(down.has(e.dev)); } assert.equal(down.size, x.devs.size); }
});
test('a dependency set by hand changes the estimate, and removing one gives emails back', () => {
  const run = (parents: Record<number, number>) => analyse(m, now - 365 * DAY, now, { parents }).after, base = run({});
  assert.ok(run({ [id('camera-1')]: 0 }) > base); assert.equal(run({ [id('camera-1')]: id('router-wh') }), base);
});
