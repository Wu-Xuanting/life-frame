import React, { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatDateKey, formatShortDate, shiftDateKey } from '@/lib/dates';
import { Accordion } from '@/components/Accordion';

interface DateChipPickerProps {
  value: string; // YYYY-MM-DD
  today: string; // YYYY-MM-DD
  onChange: (nextDate: string) => void;
}

const WEEK_HEADERS = ['一', '二', '三', '四', '五', '六', '日'];

export function DateChipPicker({ value, today, onChange }: DateChipPickerProps) {
  const yesterday = useMemo(() => shiftDateKey(today, -1), [today]);
  const [calendarOpen, setCalendarOpen] = useState(false);

  const initialYm = value.slice(0, 7);
  const [viewYear, setViewYear] = useState(() => Number(initialYm.slice(0, 4)));
  const [viewMonth, setViewMonth] = useState(() => Number(initialYm.slice(5, 7))); // 1..12

  const isCustomDate = value !== today && value !== yesterday;

  const calendarCells = useMemo(() => {
    const first = new Date(viewYear, viewMonth - 1, 1);
    const startWeekday = first.getDay(); // 0=Sun..6=Sat
    const leadingBlanks = startWeekday === 0 ? 6 : startWeekday - 1;
    const daysInMonth = new Date(viewYear, viewMonth, 0).getDate();

    const cells: Array<{ key: string; day: number | null; dateStr: string }> = [];
    for (let i = 0; i < leadingBlanks; i++) {
      cells.push({ key: `blank_${i}`, day: null, dateStr: '' });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(viewYear, viewMonth - 1, d);
      const dateStr = formatDateKey(dt);
      cells.push({ key: dateStr, day: d, dateStr });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const shiftMonth = (delta: number) => {
    const dt = new Date(viewYear, viewMonth - 1 + delta, 1);
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth() + 1);
  };

  const openCalendar = () => {
    const base = value || today;
    setViewYear(Number(base.slice(0, 4)));
    setViewMonth(Number(base.slice(5, 7)));
    setCalendarOpen((v) => !v);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            onChange(today);
            setCalendarOpen(false);
          }}
          className={`btn-press px-3.5 py-1.5 rounded-full text-xs font-semibold ${
            value === today ? 'bg-[#111827] text-white' : 'bg-[#F3F4F6] text-[#4B5563]'
          }`}
        >
          今天
        </button>

        <button
          type="button"
          onClick={() => {
            onChange(yesterday);
            setCalendarOpen(false);
          }}
          className={`btn-press px-3.5 py-1.5 rounded-full text-xs font-semibold ${
            value === yesterday ? 'bg-[#111827] text-white' : 'bg-[#F3F4F6] text-[#4B5563]'
          }`}
        >
          昨天
        </button>

        <button
          type="button"
          onClick={openCalendar}
          className={`btn-press inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold ${
            isCustomDate || calendarOpen
              ? 'bg-[#2563EB] text-white'
              : 'bg-[#F3F4F6] text-[#4B5563]'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5" />
          <span className="tabular-nums">{isCustomDate ? formatShortDate(value) : '选日期'}</span>
        </button>
      </div>

      <Accordion open={calendarOpen}>
        <div className="rounded-2xl bg-[#F4F5F7] p-3 space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="btn-press w-7 h-7 rounded-full bg-white flex items-center justify-center text-[#374151]"
              aria-label="上个月"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-semibold text-[#111827] tabular-nums">
              {viewYear}年{viewMonth}月
            </span>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="btn-press w-7 h-7 rounded-full bg-white flex items-center justify-center text-[#374151]"
              aria-label="下个月"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium text-[#9CA3AF]">
            {WEEK_HEADERS.map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>

          <div key={`${viewYear}-${viewMonth}`} className="anim-page grid grid-cols-7 gap-1">
            {calendarCells.map((cell) => {
              if (!cell.day) {
                return <span key={cell.key} className="h-8" />;
              }
              const selected = cell.dateStr === value;
              const isToday = cell.dateStr === today;
              const isFuture = cell.dateStr > today;
              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => {
                    onChange(cell.dateStr);
                    setCalendarOpen(false);
                  }}
                  className={`h-8 rounded-xl text-xs font-semibold tabular-nums transition-all active:scale-90 ${
                    selected
                      ? 'bg-[#111827] text-white'
                      : isToday
                        ? 'bg-[#EFF6FF] text-[#2563EB]'
                        : isFuture
                          ? 'text-[#D1D5DB]'
                          : 'text-[#374151] hover:bg-white'
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>
        </div>
      </Accordion>
    </div>
  );
}
