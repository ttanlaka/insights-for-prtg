// A pretend PRTG server with the sample data, for testing without a real one: node test/fake-prtg.ts [port] [first letters of the groups]
import http from 'node:http';
import { DAY } from '../src/analysis.ts';
import { sample } from '../src/sample.ts';

const KEY = 'good+key/1=', d = sample(), only = process.argv[3] ?? '', port = +(process.argv[2] ?? 8793), mine = (id: number | string) => d.sensors[id][2].startsWith(only), ole = (t: number) => t / 86400000 + 25569;
const sensors = Object.entries(d.sensors).filter(([id]) => mine(id)).map(([id, [name, device, group, dev]]) => { const l = d.live![id], tr = d.trends!.find((t) => t.id === +id); return { objid: +id, name, device, group, parentid: dev, status_raw: l.status, message: `<div class="status">${l.message}<div class="moreicon"></div></div>`, message_raw: l.message, lastvalue: tr ? `${tr.points.at(-1)} %` : l.value, tags: '', lastdown_raw: '' }; });
const messages = d.rows.filter((r) => mine(r[0])).map(([id, t, code, text]) => ({ objid: id, datetime_raw: ole(t), status_raw: code, message: `<div class="logmessage">${text ?? 'OK'}</div>`, message_raw: text ?? 'OK' })).reverse();
http.createServer((q, r) => {
  const u = new URL(q.url!, 'http://x'), p = u.searchParams, send = (c: number, o: unknown) => { r.writeHead(c, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(o)); };
  if (p.get('apitoken') !== KEY) return send(401, {});
  if (u.pathname === '/api/historicdata.json') { const t = d.trends!.find((x) => x.id === +p.get('id')!); return send(200, { histdata: (t?.points ?? []).map((v) => ({ datetime: 'x', 'Free Bytes C:': 123456, 'Free Space C:': v, coverage: '100 %' })) }); }
  const start = Math.max(0, +(p.get('start') ?? 0) - 1), count = +(p.get('count') ?? 500);   // PRTG gives the same first row for start 0 and 1
  if (p.get('content') === 'sensors') return send(200, { 'prtg-version': '26.3', sensors: sensors.slice(start, start + count) });
  const from = d.now - ({ today: 1, '7days': 7 }[p.get('filter_drel')!] ?? 370) * DAY, ok = new Set(p.getAll('filter_status').map(Number));
  send(200, { messages: messages.filter((m) => ok.has(m.status_raw) && (m.datetime_raw - 25569) * 86400000 > from).slice(start, start + count) });
}).listen(port, '127.0.0.1');
setTimeout(() => process.exit(), 15 * 60000);
