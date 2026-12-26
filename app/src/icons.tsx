// One icon for each topic, used everywhere the topic appears, and the logo.
import { ChartGantt, ChartLine, Crosshair, EyeOff, FileChartColumn, Gauge, HardDrive, LayoutDashboard, Logs, MailWarning, Network, type LucideIcon } from 'lucide-react';
import type { View } from './ui.tsx';

export const SCREEN: Record<View, LucideIcon> = { overview: LayoutDashboard, graphs: ChartLine, timeline: ChartGantt, map: Network, causes: Crosshair, log: Logs, emails: MailWarning, forecast: HardDrive, gaps: EyeOff, services: Gauge, report: FileChartColumn };
/** Many alarms, one cause. */
export const Mark = ({ size = 24 }: { size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" className="flex-none" aria-hidden><path d="M2 4.500C9 4.500 8.500 12 15 12M2 12H15M2 19.500C9 19.500 8.500 12 15 12" fill="none" stroke="var(--color-ink)" strokeWidth="2.300" strokeLinecap="round" /><circle cx="18" cy="12" r="4.300" fill="var(--color-down)" /></svg>;
export const Logo = () => <span className="wide flex items-center gap-2.5 text-[17px] whitespace-nowrap"><Mark /><span className="lab">Insights <span className="font-normal text-soft">for PRTG</span></span></span>;
