// Pictures for devices. PRTG does not say what a device is, so the kind is guessed from its name.
import type { ReactNode } from 'react';
import { ART3D } from './art3d.ts';

const KINDS: [string, RegExp][] = [
  ['scanner', /scan|barcode/], ['mail', /mail|exchange|smtp|imap/], ['storage', /\bnas|nas\b|backup|storage|\bsan\b|synology|qnap/], ['printer', /print|drucker|kyocera|laserjet/], ['camera', /cam(era)?\b|cam-|kamera|cctv|\bnvr/],
  ['firewall', /fire.?wall|\bfw|fortigate|sophos|pfsense|opnsense/], ['balancer', /load.?balanc|\blb\b|\blb-|haproxy|netscaler/], ['wifi', /wi-?fi|wlan|access.?point|\bap\b|\bap-|unifi/], ['switch', /switch|\bsw\b|\bsw-/], ['router', /router|gateway|\bgw|vpn|fritz|modem/],
  ['phone', /phone|voip|\bpbx|telefon|\bsip|ipad|tablet|android/], ['database', /\bdb|database|sql|oracle|mongo|postgres/], ['host', /\bvm|esx|hyper-?v|proxmox|\bhost|docker|kube/], ['web', /\bweb|www|\bapi|http|site|shop|cdn|cloud|internet|\.(com|de|net|org|io)\b/], ['power', /\bups\b|\busv\b|power|battery/],
  ['pc', /\bpc|desktop|laptop|notebook|workstation|client|computer|win(10|11)/], ['server', /server|\bsrv|\bdc\d*\b|dns|dhcp|probe|core|\bad\b/],
];
export const kindOf = (name: string) => { const n = name.toLowerCase(); return KINDS.find(([, r]) => r.test(n))?.[0] ?? 'device'; };

// Two tones: the shape takes the text colour, the details take --cut.
const c = 'var(--cut)', dot = (x: number, y: number, r = 1) => <circle key={`${x} ${y}`} cx={x} cy={y} r={r} fill={c} />, bar = (x: number, y: number, w: number, h = 1.4) => <rect key={`${x} ${y}`} x={x} y={y} width={w} height={h} rx={0.5} fill={c} />, line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const }, cut = { fill: 'none', stroke: c, strokeWidth: 1.3 };
const ART: Record<string, ReactNode> = {
  server: <>{[2.5, 9.2, 15.9].map((y) => <g key={y}><rect x={3} y={y} width={18} height={5.6} rx={1.3} />{dot(6.2, y + 2.8)}{dot(9.2, y + 2.8)}{bar(13, y + 2.1, 5.5)}</g>)}</>,
  pc: <><rect x={1.5} y={3} width={21} height={14} rx={1.8} /><rect x={3.6} y={5} width={16.8} height={10} rx={0.6} fill={c} /><path d="M9.5 17h5l.7 2.6h2.3V21.500H6.500V19.600H8.800z" /><path d="M6 12.500l3-3 2.500 2 4.500-4" fill="none" stroke="currentColor" strokeWidth={1.4} /></>,
  router: <><path d="M5.500 13 4.200 4M18.500 13l1.300-9" {...line} /><path d="M9 8.800a4.500 4.500 0 0 1 6 0" {...line} strokeWidth={1.6} /><rect x={1.5} y={12.5} width={21} height={8} rx={2} />{dot(5.5, 16.5)}{dot(8.7, 16.5)}{dot(11.9, 16.5)}{bar(15.5, 15.8, 4)}</>,
  switch: <><rect x={1} y={6.5} width={22} height={11} rx={1.6} />{[3.4, 7, 10.600, 14.200, 17.800].map((x) => <g key={x}>{bar(x, 9, 2.500, 2.200)}{bar(x, 12.800, 2.500, 2.200)}</g>)}</>,
  firewall: <><rect x={2.5} y={3.5} width={19} height={17} rx={1.400} /><path d="M2.500 9.200h19M2.500 14.800h19M9 3.500v5.700M15.500 3.500v5.700M6 9.200v5.600M12 9.200v5.600M18 9.200v5.600M9 14.800v5.700M15.500 14.800v5.700" {...cut} /></>,
  printer: <><rect x={6} y={2} width={12} height={6} rx={0.800} /><rect x={1.800} y={7.500} width={20.400} height={9.500} rx={1.800} /><rect x={5.500} y={12.800} width={13} height={9.200} rx={0.800} stroke={c} strokeWidth={1.300} />{bar(8.200, 15.600, 7.600)}{bar(8.200, 18.400, 5)}{dot(18.600, 10.200)}</>,
  camera: <><path d="M3 6.500 16.500 3.200a1.500 1.500 0 0 1 1.800 1.100l1.500 6a1.500 1.500 0 0 1-1.100 1.800L6.500 15z" /><path d="M8 14.500 9 19H3.500M3 16v6" {...line} />{dot(15.700, 7.700, 2.100)}<path d="m20.500 5.500 1.500 6" {...line} strokeWidth={1.600} /></>,
  wifi: <><path d="M3 9.800a13 13 0 0 1 18 0M6.300 13.300a8.200 8.200 0 0 1 11.400 0" {...line} strokeWidth={2.300} /><circle cx={12} cy={18} r={2.800} /></>,
  storage: <><rect x={4} y={1.500} width={16} height={21} rx={1.800} />{[4.200, 9.200, 14.200].map((y) => <g key={y}><rect x={6.300} y={y} width={11.400} height={3.600} rx={0.700} fill={c} /><circle cx={15.700} cy={y + 1.800} r={0.800} /></g>)}{dot(12, 20.100, 0.800)}</>,
  database: <><path d="M3.500 5.500C3.500 3.300 7.300 2 12 2s8.500 1.300 8.500 3.500v13c0 2.200-3.800 3.500-8.500 3.500s-8.500-1.300-8.500-3.500z" /><path d="M3.500 6c0 2 3.800 3.200 8.500 3.200S20.500 8 20.500 6M3.500 11.800c0 2 3.800 3.200 8.500 3.200s8.500-1.200 8.500-3.200" {...cut} strokeWidth={1.500} /></>,
  host: <><rect x={2} y={2.500} width={9} height={9} rx={1.300} /><rect x={13} y={2.500} width={9} height={9} rx={1.300} /><rect x={2} y={13.500} width={20} height={8} rx={1.300} />{dot(5.500, 17.500)}{dot(8.700, 17.500)}{bar(13, 16.800, 6)}</>,
  web: <><circle cx={12} cy={12} r={10} /><path d="M2 12h20M12 2c-6 6-6 14 0 20M12 2c6 6 6 14 0 20M4 7h16M4 17h16" {...cut} /></>,
  balancer: <><rect x={8} y={2} width={8} height={6.500} rx={1.300} /><path d="M12 8v4M4.500 16v-4h15v4M12 12v4" {...line} strokeWidth={1.700} /><rect x={1.500} y={15.500} width={6} height={6} rx={1.200} /><rect x={9} y={15.500} width={6} height={6} rx={1.200} /><rect x={16.500} y={15.500} width={6} height={6} rx={1.200} />{dot(12, 5.200, 1.200)}</>,
  mail: <><rect x={1.500} y={4} width={21} height={16} rx={1.800} /><path d="m3.500 7 8.500 6.500L20.500 7" {...cut} strokeWidth={1.900} /></>,
  phone: <><rect x={5.500} y={1.500} width={13} height={21} rx={2.200} /><rect x={7.600} y={4.200} width={8.800} height={6.200} rx={0.600} fill={c} />{[13.300, 16.200, 19.100].flatMap((y) => [8.800, 12, 15.200].map((x) => dot(x, y, 0.850)))}</>,
  scanner: <><rect x={1.500} y={4} width={21} height={16} rx={1.800} />{[[4.500, 1.200], [7, 2.200], [10.500, 1], [12.800, 1.600], [15.700, 1], [18, 1.600]].map(([x, w]) => bar(x, 7, w, 10))}</>,
  power: <><rect x={5} y={3.500} width={14} height={19} rx={1.800} /><rect x={9} y={1.500} width={6} height={3} rx={0.800} /><path d="m13 7-4.500 6.500h3L11 18.500l4.500-6.500h-3z" fill={c} /></>,
  device: <><rect x={3} y={5} width={18} height={14} rx={2} />{bar(6, 8.500, 7)}{dot(17, 9.200)}{bar(6, 13.500, 12)}</>,
};
/** Put this once on the page. Everything else points at it, also the map, which is not drawn by React. */
export const DeviceArt = () => <svg width={0} height={0} aria-hidden className="absolute">{Object.entries(ART).map(([k, v]) => <symbol key={k} id={'dev-' + k} viewBox="0 0 24 24" fill="currentColor">{v}</symbol>)}{Object.entries(ART3D).map(([k, [src]]) => <symbol key={k} id={'art-' + k} viewBox="0 0 184 184"><image href={'data:image/webp;base64,' + src} width={184} height={184} /></symbol>)}</svg>;
/** The 3D picture of a device with its blinking lights. From about 36 pixels on. */
export const Picture = ({ name, size, state = 'up', className = '' }: { name: string; size: number; state?: 'up' | 'down' | 'warn' | 'dark'; className?: string }) => { const k = kindOf(name); return <svg width={size} height={size} viewBox="0.17 0.08 0.66 0.8" aria-hidden className={`inline-block flex-none ${className}`}><use href={'#art-' + k} width={1} height={1} opacity={state === 'dark' ? 0.4 : 1} />{state !== 'dark' && ART3D[k][1].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={0.017} fill={`var(--color-${state})`} className={state === 'down' ? 'lit lit-fast' : 'lit'} style={{ animationDelay: `${-i * 0.7}s` }} />)}</svg>; };
export const Device = ({ name, size = 18, className = '', cutout = 'var(--color-bg)' }: { name: string; size?: number; className?: string; cutout?: string }) => <svg width={size} height={size} aria-hidden className={`inline-block flex-none ${className}`} style={{ ['--cut' as string]: cutout }}><use href={'#dev-' + kindOf(name)} /></svg>;
