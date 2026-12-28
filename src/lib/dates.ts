export function todayKey(): string {
  return formatDateKey(new Date());
}

export function formatDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return formatDateKey(dt);
}

export function getLastNDays(endDateKey: string, n: number): string[] {
  const res: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    res.push(shiftDateKey(endDateKey, -i));
  }
  return res;
}

// Return all 7 YYYY-MM-DD strings in the ISO week (Mon–Sun) containing `dateKey`
export function getWeekDates(dateKey: string): string[] {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const day = dt.getDay(); // 0=Sun, 1=Mon, ...
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(y, m - 1, d + diffToMon);
  return Array.from({ length: 7 }, (_, i) => {
    const cur = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i);
    return formatDateKey(cur);
  });
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function formatChineseDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const wd = WEEKDAYS[dt.getDay()];
  const today = todayKey();
  if (dateKey === today) return `${m}月${d}日 今天 ${wd}`;
  if (dateKey === shiftDateKey(today, -1)) return `${m}月${d}日 昨天 ${wd}`;
  return `${m}月${d}日 ${wd}`;
}

export function formatShortDate(dateKey: string): string {
  const [, m, d] = dateKey.split('-').map(Number);
  return `${m}/${d}`;
}

export function formatWeekdayShort(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return WEEKDAYS[dt.getDay()].replace('周', '');
}

export function formatMinutesToClock(minutes: number): string {
  const normalized = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function clockToMinutes(clock: string): number {
  const [h, m] = clock.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 540;
  return Math.max(0, Math.min(1439, h * 60 + m));
}

export function formatDuration(minutes: number): string {
  const mins = Math.max(0, Math.round(minutes));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatDurationHours(minutes: number): string {
  const hrs = minutes / 60;
  return `${hrs % 1 === 0 ? hrs.toFixed(0) : hrs.toFixed(1)}h`;
}

export function formatElapsedClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
}
