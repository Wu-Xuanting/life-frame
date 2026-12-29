import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Cloud,
  Download,
  Upload,
  Plus,
  ExternalLink,
  X,
  BookmarkPlus,
  ChevronDown,
  RotateCcw,
  GripVertical,
} from 'lucide-react';
import {
  getTraceTagMeta,
  LONG_TERM_DIMS,
  QUICK_TAG_MAP,
  QUICK_TAGS,
  THICKNESS_TYPES,
  TRACE_DAILY_META,
  type AnchorLog,
  type AppStatePayload,
  type BucketId,
  type LongTermAnchor,
  type RealTask,
  type SubcategoryId,
  type ThicknessTypeId,
  type TraceEntry,
} from '@shared/framework';
import {
  formatChineseDate,
  formatShortDate,
  formatWeekdayShort,
  getLastNDays,
  getWeekDates,
  shiftDateKey,
  uid,
} from '@/lib/dates';
import { DateChipPicker } from '@/components/DateChipPicker';
import { ConfirmDeleteButton } from '@/components/ConfirmDeleteButton';
import { TraceConfirmSheet } from '@/components/TraceConfirmSheet';
import { CloudSyncSheet } from '@/components/CloudSyncSheet';
import { Accordion } from '@/components/Accordion';
import { BottomSheet } from '@/components/BottomSheet';
import { loadUiPrefs, saveUiPrefs, type TimeRangeFilter } from '@/lib/uiState';
import { useDragReorder } from '@/hooks/useDragReorder';

type SubTabId = 'records' | 'tasks' | 'base';

interface TraceViewProps {
  today: string;
  tasks: RealTask[];
  anchors: LongTermAnchor[];
  anchorLogs: AnchorLog[];
  traces: TraceEntry[];
  syncStatus: 'synced' | 'syncing' | 'offline';
  onAddTask: (task: RealTask) => void;
  onUpdateTask: (id: string, patch: Partial<RealTask>) => void;
  onToggleTask: (task: RealTask) => void;
  onDeleteTask: (id: string) => void;
  onToggleAnchor: (date: string, anchorId: string, done: boolean) => void;
  onRestoreAnchor: (id: string) => void;
  onHardDeleteAnchor: (id: string) => void;
  onSaveTrace: (trace: TraceEntry, isEdit: boolean) => void;
  onDeleteTrace: (id: string) => void;
  onSaveTaskToTrace: (
    task: RealTask,
    override: { tag: ThicknessTypeId | 'daily'; title: string; summary: string },
  ) => void;
  onReorderAnchors: (ids: string[]) => void;
  onReorderTasks: (ids: string[]) => void;
  onReorderTraces: (ids: string[]) => void;
  onSyncNow: () => void;
  onExportJson: () => void;
  onImportJson: (payload: Partial<AppStatePayload>) => void;
  fullState: AppStatePayload;
  onToast: (msg: string) => void;
}

export function TraceView({
  today,
  tasks,
  anchors,
  anchorLogs,
  traces,
  syncStatus,
  onAddTask,
  onUpdateTask,
  onToggleTask,
  onDeleteTask,
  onToggleAnchor,
  onRestoreAnchor,
  onHardDeleteAnchor,
  onSaveTrace,
  onDeleteTrace,
  onSaveTaskToTrace,
  onReorderAnchors,
  onReorderTasks,
  onReorderTraces,
  onExportJson,
  onImportJson,
  fullState,
  onToast,
}: TraceViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const currentMonth = today.slice(0, 7);
  const initialPrefs = useMemo(() => loadUiPrefs(), []);

  const [subTab, setSubTab] = useState<SubTabId>(initialPrefs.traceSubTab);
  const [traceFilter, setTraceFilter] = useState<'all' | 'daily' | ThicknessTypeId>('all');
  const [taskFilter, setTaskFilter] = useState<'all' | 'real' | 'play'>('all');
  const [recordRange, setRecordRange] = useState<TimeRangeFilter>(initialPrefs.recordRange);
  const [taskRange, setTaskRange] = useState<TimeRangeFilter>(initialPrefs.taskRange);
  const [baseRange, setBaseRange] = useState<7 | 30>(initialPrefs.baseRange);

  const [collapsedRecordMonths, setCollapsedRecordMonths] = useState<Set<string>>(
    () => new Set(initialPrefs.collapsedRecordMonths),
  );
  const [expandedTaskMonths, setExpandedTaskMonths] = useState<Set<string>>(
    () => new Set(initialPrefs.expandedTaskMonths),
  );
  const [showMonthlyBaseArchive, setShowMonthlyBaseArchive] = useState(
    initialPrefs.showMonthlyBaseArchive,
  );
  const [expandedBaseMonth, setExpandedBaseMonth] = useState<string | null>(
    initialPrefs.expandedBaseMonth,
  );
  const [showArchivedAnchors, setShowArchivedAnchors] = useState(initialPrefs.showArchivedAnchors);

  // Trace sheet
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<TraceEntry | null>(null);
  const [tag, setTag] = useState<ThicknessTypeId | 'daily'>('work');
  const [traceDate, setTraceDate] = useState(today);
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [link, setLink] = useState('');

  // Backfill / Edit task/play sheet
  const [taskSheetOpen, setTaskSheetOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<RealTask | null>(null);
  const [bfBucket, setBfBucket] = useState<BucketId>('real');
  const [bfSub, setBfSub] = useState<SubcategoryId>('work_money');
  const [bfDate, setBfDate] = useState(() => shiftDateKey(today, -1));
  const [bfTitle, setBfTitle] = useState('');
  const [traceTask, setTraceTask] = useState<RealTask | null>(null);
  const [cloudSheetOpen, setCloudSheetOpen] = useState(false);

  const activeAnchors = useMemo(() => anchors.filter((a) => a.active), [anchors]);
  const archivedAnchors = useMemo(() => anchors.filter((a) => !a.active), [anchors]);

  const baseReorder = useDragReorder(
    'trace-base-anchors',
    activeAnchors.map((a) => a.id),
    onReorderAnchors,
  );

  const weekDays = useMemo(() => getLastNDays(today, 7), [today]);
  const weekSet = useMemo(() => new Set(weekDays), [weekDays]);
  const monthSet = useMemo(() => new Set(getLastNDays(today, 30)), [today]);
  const isoWeekSet = useMemo(() => new Set(getWeekDates(today)), [today]);
  const rangeDays = useMemo(() => getLastNDays(today, baseRange), [today, baseRange]);

  // Last 6 natural weeks (Mon–Sun) for weekly anchors — consistent with `每周` semantics!
  const recentWeeks = useMemo(() => {
    const curWeekStart = getWeekDates(today)[0];
    return Array.from({ length: 6 }, (_, idx) => {
      const offset = (idx - 5) * 7;
      const start = shiftDateKey(curWeekStart, offset);
      const dates = getWeekDates(start);
      const label =
        idx === 5 ? '本周' : idx === 4 ? '上周' : formatShortDate(dates[0]);
      return { start, dates, label };
    });
  }, [today]);

  const weekDoneTasks = useMemo(
    () => tasks.filter((t) => t.done && t.bucket === 'real' && isoWeekSet.has(t.date)),
    [tasks, isoWeekSet],
  );
  const weekTraces = useMemo(
    () => traces.filter((tr) => isoWeekSet.has(tr.date)),
    [traces, isoWeekSet],
  );

  const anchorLogMap = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const l of anchorLogs) map.set(`${l.date}:${l.anchorId}`, l.done);
    return map;
  }, [anchorLogs]);

  const weekBaseDone = anchorLogs.filter((l) => l.done && isoWeekSet.has(l.date)).length;

  const filteredTraces = useMemo(
    () =>
      traces.filter((tr) => {
        if (traceFilter !== 'all' && tr.tag !== traceFilter) return false;
        if (recordRange === '7d' && !weekSet.has(tr.date)) return false;
        if (recordRange === '30d' && !monthSet.has(tr.date)) return false;
        return true;
      }),
    [traces, traceFilter, recordRange, weekSet, monthSet],
  );

  const traceReorder = useDragReorder(
    'trace-records',
    filteredTraces.map((tr) => tr.id),
    onReorderTraces,
  );
  const taskAllReorder = useDragReorder(
    'trace-tasks',
    tasks.map((t) => t.id),
    onReorderTasks,
  );

  const groupedTraces = useMemo(() => {
    const map = new Map<string, TraceEntry[]>();
    for (const tr of filteredTraces) {
      const month = tr.date.slice(0, 7);
      const list = map.get(month) ?? [];
      list.push(tr);
      map.set(month, list);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filteredTraces]);

  const { recentTaskGroups, olderTaskMonths } = useMemo(() => {
    const filtered = tasks.filter((t) => {
      if (taskFilter !== 'all' && t.bucket !== taskFilter) return false;
      if (taskRange === '7d' && !weekSet.has(t.date)) return false;
      if (taskRange === '30d' && !monthSet.has(t.date)) return false;
      return true;
    });
    const recentMap = new Map<string, RealTask[]>();
    const monthMap = new Map<string, RealTask[]>();
    for (const t of filtered) {
      if (weekSet.has(t.date) || taskRange === '30d') {
        const list = recentMap.get(t.date) ?? [];
        list.push(t);
        recentMap.set(t.date, list);
      } else {
        const m = t.date.slice(0, 7);
        const list = monthMap.get(m) ?? [];
        list.push(t);
        monthMap.set(m, list);
      }
    }
    return {
      recentTaskGroups: Array.from(recentMap.entries()).sort((a, b) => b[0].localeCompare(a[0])),
      olderTaskMonths: Array.from(monthMap.entries()).sort((a, b) => b[0].localeCompare(a[0])),
    };
  }, [tasks, weekSet, monthSet, taskFilter, taskRange]);

  const monthlyBaseArchive = useMemo(() => {
    const anchorById = new Map(anchors.map((a) => [a.id, a]));
    const map = new Map<
      string,
      {
        total: number;
        byDim: Map<string, number>;
        byAnchor: Map<string, { anchor: LongTermAnchor; count: number }>;
      }
    >();
    for (const l of anchorLogs) {
      if (!l.done) continue;
      const anchor = anchorById.get(l.anchorId);
      if (!anchor) continue;
      const m = l.date.slice(0, 7);
      const bucket = map.get(m) ?? { total: 0, byDim: new Map(), byAnchor: new Map() };
      bucket.total += 1;
      bucket.byDim.set(anchor.dim, (bucket.byDim.get(anchor.dim) ?? 0) + 1);
      const cur = bucket.byAnchor.get(anchor.id) ?? { anchor, count: 0 };
      cur.count += 1;
      bucket.byAnchor.set(anchor.id, cur);
      map.set(m, bucket);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [anchorLogs, anchors]);

  const openEditTaskSheet = (t: RealTask) => {
    setEditingTask(t);
    setBfBucket(t.bucket);
    setBfSub(t.subcategory);
    setBfDate(t.date);
    setBfTitle(t.title);
    setTaskSheetOpen(true);
  };

  const handleBackfillTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bfTitle.trim()) return;
    if (editingTask) {
      onUpdateTask(editingTask.id, {
        title: bfTitle.trim(),
        bucket: bfBucket,
        subcategory: bfSub,
        date: bfDate || today,
      });
    } else {
      onAddTask({
        id: uid('tk'),
        date: bfDate || today,
        title: bfTitle.trim(),
        bucket: bfBucket,
        subcategory: bfSub,
        proof: 'cross_off',
        done: true,
        artifactNote: '',
        createdAt: new Date().toISOString(),
      });
    }
    setBfTitle('');
    setEditingTask(null);
    setTaskSheetOpen(false);
  };

  const toggleMonth = (month: string) => {
    setCollapsedRecordMonths((prev) => {
      const next = new Set(prev);
      if (next.has(month)) next.delete(month);
      else next.add(month);
      saveUiPrefs({ collapsedRecordMonths: Array.from(next) });
      return next;
    });
  };

  const toggleTaskMonth = (month: string) => {
    setExpandedTaskMonths((prev) => {
      const next = new Set(prev);
      if (next.has(month)) next.delete(month);
      else next.add(month);
      saveUiPrefs({ expandedTaskMonths: Array.from(next) });
      return next;
    });
  };

  const changeSubTab = (next: SubTabId) => {
    setSubTab(next);
    saveUiPrefs({ traceSubTab: next });
  };

  const changeRecordRange = (next: TimeRangeFilter) => {
    setRecordRange(next);
    saveUiPrefs({ recordRange: next });
  };

  const changeTaskRange = (next: TimeRangeFilter) => {
    setTaskRange(next);
    saveUiPrefs({ taskRange: next });
  };

  const changeBaseRange = (next: 7 | 30) => {
    setBaseRange(next);
    saveUiPrefs({ baseRange: next });
  };

  const toggleMonthlyBaseArchive = () => {
    setShowMonthlyBaseArchive((prev) => {
      const next = !prev;
      saveUiPrefs({ showMonthlyBaseArchive: next });
      return next;
    });
  };

  const toggleArchivedAnchors = () => {
    setShowArchivedAnchors((prev) => {
      const next = !prev;
      saveUiPrefs({ showArchivedAnchors: next });
      return next;
    });
  };

  const toggleExpandedBaseMonth = (month: string) => {
    setExpandedBaseMonth((prev) => {
      const next = prev === month ? null : month;
      saveUiPrefs({ expandedBaseMonth: next });
      return next;
    });
  };

  const openCreate = () => {
    setEditing(null);
    setTag('work');
    setTraceDate(today);
    setTitle('');
    setSummary('');
    setLink('');
    setSheetOpen(true);
  };

  const openEdit = (tr: TraceEntry) => {
    setEditing(tr);
    setTag(tr.tag);
    setTraceDate(tr.date);
    setTitle(tr.title);
    setSummary(tr.summary);
    setLink(tr.link);
    setSheetOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onSaveTrace(
      {
        id: editing?.id ?? uid('tr'),
        date: traceDate || today,
        source: editing?.source ?? 'manual',
        tag,
        title: title.trim(),
        summary: summary.trim(),
        link: link.trim(),
        createdAt: editing?.createdAt ?? new Date().toISOString(),
      },
      Boolean(editing),
    );
    setSheetOpen(false);
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        onImportJson(JSON.parse(String(reader.result)) as Partial<AppStatePayload>);
      } catch {
        // ignore invalid json
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-5">
      <header className="flex items-end justify-between px-1 pt-2">
        <div>
          <p className="text-xs font-medium text-[#6B7280]">已经沉淀下来的生活</p>
          <h1 className="mt-0.5 text-[28px] font-bold tracking-tight text-[#111827] leading-tight">
            厚度
          </h1>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-[#111827] text-white text-xs font-medium whitespace-nowrap active:scale-[0.97]"
        >
          <Plus className="w-3.5 h-3.5" />
          记一条
        </button>
      </header>

      {/* Aligned 1:1 with the 3 sub-tabs below */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="widget-card p-3 text-center">
          <div className="text-xl font-bold tabular-nums text-[#2563EB]">{weekTraces.length}</div>
          <div className="mt-0.5 text-[11px] font-medium text-[#6B7280]">本周厚度</div>
        </div>
        <div className="widget-card p-3 text-center">
          <div className="text-xl font-bold tabular-nums text-[#111827]">
            {weekDoneTasks.length}
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-[#6B7280]">本周实事</div>
        </div>
        <div className="widget-card p-3 text-center">
          <div className="text-xl font-bold tabular-nums text-[#059669]">{weekBaseDone}</div>
          <div className="mt-0.5 text-[11px] font-medium text-[#6B7280]">底座打卡</div>
        </div>
      </div>

      {/* Sub-tabs with sliding pill indicator */}
      <div className="bg-white rounded-2xl p-1 shadow-[0_1px_6px_rgba(17,24,39,0.04)]">
        <div className="relative grid grid-cols-3">
          <span
            aria-hidden="true"
            className="anim-pill-track absolute inset-y-0 left-0 w-1/3 rounded-xl bg-[#111827]"
            style={{
              transform: `translateX(${
                (['records', 'tasks', 'base'] as SubTabId[]).indexOf(subTab) * 100
              }%)`,
            }}
          />
          {(
            [
              { id: 'records', label: `厚度 (${traces.length})` },
              { id: 'tasks', label: `日常 (${tasks.length})` },
              { id: 'base', label: '底座总览' },
            ] as Array<{ id: SubTabId; label: string }>
          ).map((item) => {
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => changeSubTab(item.id)}
                className={`relative z-10 py-2 rounded-xl text-xs font-semibold transition-colors duration-200 whitespace-nowrap ${
                  active ? 'text-white' : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* SUB-TAB 1: 记录 */}
      {subTab === 'records' && (
        <section className="anim-page space-y-3">
          {/* Unified sliding time-range filter */}
          <div className="flex items-center justify-between px-1">
            <span className="text-xs text-[#6B7280]">时间范围</span>
            <div className="bg-white rounded-full p-0.5 shadow-[0_1px_4px_rgba(17,24,39,0.04)]">
              <div className="relative grid grid-cols-3">
                <span
                  aria-hidden="true"
                  className="anim-pill-track absolute inset-y-0 left-0 w-1/3 rounded-full bg-[#111827]"
                  style={{
                    transform: `translateX(${
                      (['7d', '30d', 'all'] as TimeRangeFilter[]).indexOf(recordRange) * 100
                    }%)`,
                  }}
                />
                {(
                  [
                    { id: '7d', label: '近7天' },
                    { id: '30d', label: '近30天' },
                    { id: 'all', label: '全部' },
                  ] as const
                ).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => changeRecordRange(r.id)}
                    className={`relative z-10 px-3 py-1 rounded-full text-[11px] font-semibold transition-colors duration-200 whitespace-nowrap ${
                      recordRange === r.id ? 'text-white' : 'text-[#6B7280]'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
            <button
              type="button"
              onClick={() => setTraceFilter('all')}
              className={`btn-press px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap shrink-0 ${
                traceFilter === 'all' ? 'bg-[#111827] text-white' : 'bg-white text-[#4B5563]'
              }`}
            >
              全部
            </button>
            {THICKNESS_TYPES.map((t) => {
              const active = traceFilter === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTraceFilter(t.id)}
                  style={
                    active
                      ? { backgroundColor: t.color, color: '#FFFFFF' }
                      : { backgroundColor: '#FFFFFF', color: '#4B5563' }
                  }
                  className="btn-press px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap shrink-0"
                >
                  {t.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setTraceFilter('daily')}
              style={
                traceFilter === 'daily'
                  ? { backgroundColor: TRACE_DAILY_META.color, color: '#FFFFFF' }
                  : { backgroundColor: '#FFFFFF', color: '#4B5563' }
              }
              className="btn-press px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap shrink-0"
            >
              {TRACE_DAILY_META.label}
            </button>
          </div>

          {filteredTraces.length === 0 ? (
            <div key={`${traceFilter}-${recordRange}`} className="anim-page widget-card py-10 px-6 text-center text-xs text-[#6B7280]">
              还没有匹配的记录。
            </div>
          ) : recordRange !== 'all' ? (
            <div key={`${traceFilter}-${recordRange}`} className="anim-page space-y-2.5">
              {filteredTraces.map((tr) => {
                const meta = getTraceTagMeta(tr.tag);
                const srcLabel =
                  tr.source === 'thickness'
                    ? '来自待办'
                    : tr.source === 'real'
                      ? '来自实事'
                      : '随手记';
                return (
                  <article
                    key={tr.id}
                    {...traceReorder.itemDataAttr(tr.id)}
                    style={traceReorder.getItemStyle(tr.id)}
                    onClick={() => openEdit(tr)}
                    className={`widget-card p-4 space-y-1.5 cursor-pointer active:scale-[0.99] transition-all ${
                      traceReorder.draggingId === tr.id ? 'drag-item-active' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5">
                        <span
                          {...traceReorder.startHandleProps(tr.id)}
                          onClick={(e) => e.stopPropagation()}
                          className="-ml-1 text-[#D1D5DB] hover:text-[#6B7280] shrink-0"
                          aria-label="拖动排序"
                        >
                          <GripVertical className="w-3.5 h-3.5" />
                        </span>
                        <span
                          className="px-2 py-0.5 rounded-full font-semibold"
                          style={{ backgroundColor: meta.softBg, color: meta.color }}
                        >
                          {meta.label}
                        </span>
                        <span className="text-[#9CA3AF]">{srcLabel}</span>
                      </div>
                      <span className="tabular-nums text-[#9CA3AF]">
                        {formatShortDate(tr.date)}
                      </span>
                    </div>
                    <h3 className="text-[15px] font-semibold text-[#111827] leading-snug">
                      {tr.title}
                    </h3>
                    {tr.summary && (
                      <p className="text-xs text-[#6B7280] leading-relaxed">{tr.summary}</p>
                    )}
                    {tr.link && (
                      <a
                        href={tr.link}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] pt-0.5"
                      >
                        查看 <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            groupedTraces.map(([month, items]) => {
              const expanded = !collapsedRecordMonths.has(month);
              return (
                <div key={month} className="space-y-2">
                  <button
                    type="button"
                    onClick={() => toggleMonth(month)}
                    className="btn-press w-full flex items-center justify-between px-1 py-1 text-xs font-semibold text-[#6B7280]"
                  >
                    <span className="tabular-nums">
                      {month === currentMonth
                        ? `本月 · ${month.replace('-', '年')}月（${items.length}）`
                        : `${month.replace('-', '年')}月（${items.length}）`}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
                    />
                  </button>

                  <Accordion open={expanded}>
                    <div className="space-y-2.5">
                    {items.map((tr) => {
                      const meta = getTraceTagMeta(tr.tag);
                      const srcLabel =
                        tr.source === 'thickness'
                          ? '来自待办'
                          : tr.source === 'real'
                            ? '来自实事'
                            : '随手记';
                      return (
                        <article
                          key={tr.id}
                          {...traceReorder.itemDataAttr(tr.id)}
                          style={traceReorder.getItemStyle(tr.id)}
                          onClick={() => openEdit(tr)}
                          className={`widget-card p-4 space-y-1.5 cursor-pointer active:scale-[0.99] transition-all ${
                            traceReorder.draggingId === tr.id ? 'drag-item-active' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <div className="flex items-center gap-1.5">
                              <span
                                {...traceReorder.startHandleProps(tr.id)}
                                onClick={(e) => e.stopPropagation()}
                                className="-ml-1 text-[#D1D5DB] hover:text-[#6B7280] shrink-0"
                                aria-label="拖动排序"
                              >
                                <GripVertical className="w-3.5 h-3.5" />
                              </span>
                              <span
                                className="px-2 py-0.5 rounded-full font-semibold"
                                style={{ backgroundColor: meta.softBg, color: meta.color }}
                              >
                                {meta.label}
                              </span>
                              <span className="text-[#9CA3AF]">{srcLabel}</span>
                            </div>
                            <span className="tabular-nums text-[#9CA3AF]">
                              {formatShortDate(tr.date)}
                            </span>
                          </div>
                          <h3 className="text-[15px] font-semibold text-[#111827] leading-snug">
                            {tr.title}
                          </h3>
                          {tr.summary && (
                            <p className="text-xs text-[#6B7280] leading-relaxed">{tr.summary}</p>
                          )}
                          {tr.link && (
                            <a
                              href={tr.link}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] pt-0.5"
                            >
                              查看 <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </article>
                      );
                    })}
                    </div>
                  </Accordion>
                </div>
              );
            })
          )}
        </section>
      )}

      {/* SUB-TAB 2: 日常（实事 | 玩 筛选 + 统一时间范围 + 补记） */}
      {subTab === 'tasks' && (
        <section className="anim-page space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs text-[#6B7280]">时间范围</span>
            <div className="bg-white rounded-full p-0.5 shadow-[0_1px_4px_rgba(17,24,39,0.04)]">
              <div className="relative grid grid-cols-3">
                <span
                  aria-hidden="true"
                  className="anim-pill-track absolute inset-y-0 left-0 w-1/3 rounded-full bg-[#111827]"
                  style={{
                    transform: `translateX(${
                      (['7d', '30d', 'all'] as TimeRangeFilter[]).indexOf(taskRange) * 100
                    }%)`,
                  }}
                />
                {(
                  [
                    { id: '7d', label: '近7天' },
                    { id: '30d', label: '近30天' },
                    { id: 'all', label: '全部' },
                  ] as const
                ).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => changeTaskRange(r.id)}
                    className={`relative z-10 px-3 py-1 rounded-full text-[11px] font-semibold transition-colors duration-200 whitespace-nowrap ${
                      taskRange === r.id ? 'text-white' : 'text-[#6B7280]'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'all', label: '全部' },
                  { id: 'real', label: '实事' },
                  { id: 'play', label: '玩' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTaskFilter(f.id)}
                  className={`btn-press px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap ${
                    taskFilter === f.id
                      ? f.id === 'play'
                        ? 'bg-[#E5B428] text-white'
                        : 'bg-[#111827] text-white'
                      : 'bg-white text-[#4B5563]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingTask(null);
                setBfBucket(taskFilter === 'play' ? 'play' : 'real');
                setBfSub(taskFilter === 'play' ? 'play_interest' : 'work_money');
                setBfDate(shiftDateKey(today, -1));
                setBfTitle('');
                setTaskSheetOpen(true);
              }}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white text-xs font-semibold text-[#111827] shadow-[0_1px_4px_rgba(17,24,39,0.05)] whitespace-nowrap"
            >
              <Plus className="w-3 h-3" />
              补一条
            </button>
          </div>

          {recentTaskGroups.length === 0 && olderTaskMonths.length === 0 ? (
            <div key={`${taskFilter}-${taskRange}`} className="anim-page widget-card py-10 px-6 text-center text-xs text-[#6B7280]">
              还没有实事记录。
            </div>
          ) : (
            <div key={`${taskFilter}-${taskRange}`} className="anim-page space-y-3">
              {recentTaskGroups.map(([date, list]) => (
                <div key={date} className="space-y-2">
                  <div className="px-1 text-xs font-semibold text-[#6B7280]">
                    {formatChineseDate(date)}
                  </div>
                  <div className="widget-card divide-y divide-[#F3F4F6] overflow-hidden">
                    {list.map((t) => {
                      const tg = QUICK_TAG_MAP[t.subcategory];
                      return (
                        <div
                          key={t.id}
                          {...taskAllReorder.itemDataAttr(t.id)}
                          style={taskAllReorder.getItemStyle(t.id)}
                          className={`px-4 py-3 flex items-center gap-2.5 transition-all ${
                            taskAllReorder.draggingId === t.id
                              ? 'drag-item-active bg-white rounded-xl'
                              : ''
                          }`}
                        >
                          <span
                            {...taskAllReorder.startHandleProps(t.id)}
                            className="-ml-1 text-[#D1D5DB] hover:text-[#6B7280] shrink-0"
                            aria-label="拖动排序"
                          >
                            <GripVertical className="w-3.5 h-3.5" />
                          </span>
                          <button
                            type="button"
                            onClick={() => onToggleTask(t)}
                            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-all active:scale-90 ${
                              t.done
                                ? t.bucket === 'play'
                                  ? 'bg-[#E5B428] text-white'
                                  : 'bg-[#10B981] text-white'
                                : 'border-2 border-[#D1D5DB]'
                            }`}
                            aria-label={t.done ? '取消完成' : '补勾完成'}
                          >
                            {t.done && <Check className="w-3 h-3" strokeWidth={3} />}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditTaskSheet(t)}
                            className={`flex-1 text-left text-sm min-w-0 truncate hover:opacity-80 ${
                              t.done ? 'text-[#111827]' : 'text-[#6B7280]'
                            }`}
                          >
                            {t.title}
                          </button>
                          {tg && (
                            <span
                              className="px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0"
                              style={{ backgroundColor: tg.softBg, color: tg.color }}
                            >
                              {tg.label}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => setTraceTask(t)}
                            className="btn-press p-1.5 rounded-full text-[#CBD5E1] hover:text-[#2563EB] hover:bg-[#EFF6FF] shrink-0"
                            aria-label="记入厚度"
                            title="记入厚度"
                          >
                            <BookmarkPlus className="w-3.5 h-3.5" />
                          </button>
                          <ConfirmDeleteButton
                            onConfirm={() => onDeleteTask(t.id)}
                            size="sm"
                            subtle
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}

              {olderTaskMonths.map(([month, list]) => {
                const expanded = expandedTaskMonths.has(month);
                const doneCnt = list.filter((t) => t.done).length;
                return (
                  <div key={month} className="space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={() => toggleTaskMonth(month)}
                      className="btn-press w-full flex items-center justify-between px-1 py-1 text-xs font-semibold text-[#6B7280]"
                    >
                      <span className="tabular-nums">
                        {month.replace('-', '年')}月归档（完成 {doneCnt}/{list.length}）
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
                      />
                    </button>
                    <Accordion open={expanded}>
                      <div className="widget-card divide-y divide-[#F3F4F6] overflow-hidden">
                        {list.map((t) => {
                          const tg = QUICK_TAG_MAP[t.subcategory];
                          return (
                            <div key={t.id} className="px-4 py-2.5 flex items-center gap-2.5 text-sm">
                              <button
                                type="button"
                                onClick={() => onToggleTask(t)}
                                className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                                  t.done
                                    ? t.bucket === 'play'
                                      ? 'bg-[#E5B428] text-white'
                                      : 'bg-[#10B981] text-white'
                                    : 'border-2 border-[#D1D5DB]'
                                }`}
                                aria-label={t.done ? '取消完成' : '补勾完成'}
                              >
                                {t.done && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
                              </button>
                              <span className="text-[11px] tabular-nums text-[#9CA3AF] w-10 shrink-0">
                                {formatShortDate(t.date)}
                              </span>
                              <button
                                type="button"
                                onClick={() => openEditTaskSheet(t)}
                                className={`flex-1 text-left truncate hover:opacity-80 ${
                                  t.done ? 'text-[#111827]' : 'text-[#9CA3AF]'
                                }`}
                              >
                                {t.title}
                              </button>
                              {tg && (
                                <span
                                  className="px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0"
                                  style={{ backgroundColor: tg.softBg, color: tg.color }}
                                >
                                  {tg.label}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => setTraceTask(t)}
                                className="btn-press p-1 rounded-full text-[#CBD5E1] hover:text-[#2563EB] hover:bg-[#EFF6FF] shrink-0"
                                aria-label="记入厚度"
                                title="记入厚度"
                              >
                                <BookmarkPlus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </Accordion>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SUB-TAB 3: 统一底座总览 */}
      {subTab === 'base' && (
        <section className="anim-page space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs text-[#6B7280]">点击任意格可补签或取消</span>
            <div className="bg-white rounded-full p-0.5 shadow-[0_1px_4px_rgba(17,24,39,0.04)]">
              <div className="relative grid grid-cols-2">
                <span
                  aria-hidden="true"
                  className="anim-pill-track absolute inset-y-0 left-0 w-1/2 rounded-full bg-[#111827]"
                  style={{ transform: `translateX(${baseRange === 30 ? 100 : 0}%)` }}
                />
                {([7, 30] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => changeBaseRange(r)}
                    className={`relative z-10 px-3 py-1 rounded-full text-[11px] font-semibold transition-colors duration-200 whitespace-nowrap ${
                      baseRange === r ? 'text-white' : 'text-[#6B7280]'
                    }`}
                  >
                    近{r}天
                  </button>
                ))}
              </div>
            </div>
          </div>

          {activeAnchors.length === 0 ? (
            <div className="widget-card py-10 px-6 text-center text-xs text-[#6B7280]">
              当前没有启用的底座项，可在「今天」页点「+ 添加」。
            </div>
          ) : (
            <div className="space-y-2.5">
              {activeAnchors.map((a) => {
                const totalCount = anchorLogs.filter((l) => l.anchorId === a.id && l.done).length;

                if (a.cadence === 'weekly') {
                  const doneWeeksCount = recentWeeks.filter((w) =>
                    w.dates.some((d) => anchorLogMap.get(`${d}:${a.id}`)),
                  ).length;
                  return (
                    <div
                      key={a.id}
                      {...baseReorder.itemDataAttr(a.id)}
                      style={baseReorder.getItemStyle(a.id)}
                      className={`widget-card p-4 space-y-2.5 transition-all ${
                        baseReorder.draggingId === a.id ? 'drag-item-active' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            {...baseReorder.startHandleProps(a.id)}
                            className="-ml-1 text-[#D1D5DB] hover:text-[#6B7280] shrink-0"
                            aria-label="拖动排序"
                          >
                            <GripVertical className="w-4 h-4" />
                          </span>
                          <span className="text-sm font-semibold text-[#111827] truncate">
                            {a.title}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#F3F4F6] text-[#6B7280] shrink-0">
                            每周
                          </span>
                        </div>
                        <span className="text-xs text-[#6B7280] tabular-nums shrink-0">
                          近6周 {doneWeeksCount} · 累计 {totalCount}
                        </span>
                      </div>

                      <div className="grid grid-cols-6 gap-1.5">
                        {recentWeeks.map((w) => {
                          const doneDates = w.dates.filter((d) => anchorLogMap.get(`${d}:${a.id}`));
                          const checked = doneDates.length > 0;
                          return (
                            <button
                              key={w.start}
                              type="button"
                              onClick={() => {
                                if (checked) {
                                  for (const d of doneDates) onToggleAnchor(d, a.id, false);
                                } else {
                                  const targetDate = w.dates.includes(today) ? today : w.dates[3];
                                  onToggleAnchor(targetDate, a.id, true);
                                }
                              }}
                              title={`${w.label} ${checked ? '取消本周打卡' : '补签本周'}`}
                              style={
                                checked
                                  ? { backgroundColor: a.color, color: '#FFFFFF' }
                                  : { backgroundColor: '#F3F4F6', color: '#9CA3AF' }
                              }
                              className="h-9 rounded-xl text-[11px] font-semibold flex items-center justify-center active:scale-90 transition-transform"
                            >
                              {w.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                }

                const rangeCount = rangeDays.filter((d) =>
                  anchorLogMap.get(`${d}:${a.id}`),
                ).length;

                return (
                  <div
                    key={a.id}
                    {...baseReorder.itemDataAttr(a.id)}
                    style={baseReorder.getItemStyle(a.id)}
                    className={`widget-card p-4 space-y-2.5 transition-all ${
                      baseReorder.draggingId === a.id ? 'drag-item-active' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          {...baseReorder.startHandleProps(a.id)}
                          className="-ml-1 text-[#D1D5DB] hover:text-[#6B7280] shrink-0"
                          aria-label="拖动排序"
                        >
                          <GripVertical className="w-4 h-4" />
                        </span>
                        <span className="text-sm font-semibold text-[#111827] truncate">
                          {a.title}
                        </span>
                      </div>
                      <span className="text-xs text-[#6B7280] tabular-nums shrink-0">
                        近{baseRange}天 {rangeCount} · 累计 {totalCount}
                      </span>
                    </div>

                    {baseRange === 7 ? (
                      <div className="grid grid-cols-7 gap-1.5">
                        {rangeDays.map((d) => {
                          const checked = Boolean(anchorLogMap.get(`${d}:${a.id}`));
                          return (
                            <button
                              key={d}
                              type="button"
                              onClick={() => onToggleAnchor(d, a.id, !checked)}
                              title={`${d} ${checked ? '取消' : '补签'}`}
                              style={
                                checked
                                  ? { backgroundColor: a.color, color: '#FFFFFF' }
                                  : { backgroundColor: '#F3F4F6', color: '#9CA3AF' }
                              }
                              className="h-9 rounded-xl text-[11px] font-semibold flex items-center justify-center active:scale-90 transition-transform"
                            >
                              {d === today ? '今' : formatWeekdayShort(d)}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="grid grid-cols-10 gap-1">
                        {rangeDays.map((d) => {
                          const checked = Boolean(anchorLogMap.get(`${d}:${a.id}`));
                          return (
                            <button
                              key={d}
                              type="button"
                              onClick={() => onToggleAnchor(d, a.id, !checked)}
                              title={`${d} ${checked ? '取消' : '补签'}`}
                              style={{ backgroundColor: checked ? a.color : '#F3F4F6' }}
                              className="h-5 rounded-[5px] active:scale-90 transition-transform"
                              aria-label={`${d} ${a.title}`}
                            />
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Monthly historical archive */}
          {monthlyBaseArchive.length > 0 && (
            <div className="pt-2 space-y-2">
              <button
                type="button"
                onClick={toggleMonthlyBaseArchive}
                className="btn-press w-full flex items-center justify-between px-1 text-xs font-semibold text-[#6B7280]"
              >
                <span>历史按月汇总（{monthlyBaseArchive.length}）</span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform duration-200 ${showMonthlyBaseArchive ? 'rotate-180' : ''}`}
                />
              </button>
              <Accordion open={showMonthlyBaseArchive}>
                <div className="widget-card divide-y divide-[#F3F4F6] overflow-hidden">
                  {monthlyBaseArchive.map(([month, data]) => {
                    const isOpen = expandedBaseMonth === month;
                    const dimSummary = LONG_TERM_DIMS.map((d) => ({
                      label: d.label,
                      count: data.byDim.get(d.id) ?? 0,
                    })).filter((d) => d.count > 0);
                    const items = Array.from(data.byAnchor.values()).sort(
                      (a, b) => b.count - a.count,
                    );
                    return (
                      <div key={month} className="px-4 py-3 space-y-2">
                        <button
                          type="button"
                          onClick={() => toggleExpandedBaseMonth(month)}
                          className="w-full flex items-center justify-between gap-2 text-left"
                        >
                          <span className="text-xs font-semibold text-[#111827] tabular-nums shrink-0">
                            {month.replace('-', '年')}月
                          </span>
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[11px] text-[#6B7280] tabular-nums truncate">
                              {dimSummary.map((d) => `${d.label} ${d.count}`).join(' · ')}
                            </span>
                            <span className="text-[11px] font-semibold text-[#111827] tabular-nums shrink-0">
                              共{data.total}
                            </span>
                          </div>
                        </button>
                        <Accordion open={isOpen}>
                          <div className="pt-1 space-y-1.5 border-t border-[#F3F4F6]">
                            {items.map(({ anchor, count }) => (
                              <div
                                key={anchor.id}
                                className="flex items-center justify-between text-xs"
                              >
                                <span className="flex items-center gap-2 min-w-0 text-[#374151]">
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: anchor.color }}
                                  />
                                  <span className="truncate">
                                    {anchor.title}
                                    {!anchor.active && (
                                      <span className="ml-1 text-[10px] text-[#9CA3AF]">
                                        (已归档)
                                      </span>
                                    )}
                                  </span>
                                </span>
                                <span className="tabular-nums text-[#6B7280] shrink-0">
                                  {count} 次
                                </span>
                              </div>
                            ))}
                          </div>
                        </Accordion>
                      </div>
                    );
                  })}
                </div>
              </Accordion>
            </div>
          )}

          {/* Soft-archived anchors */}
          {archivedAnchors.length > 0 && (
            <div className="pt-1 space-y-2">
              <button
                type="button"
                onClick={toggleArchivedAnchors}
                className="btn-press w-full flex items-center justify-between px-1 text-xs font-semibold text-[#9CA3AF]"
              >
                <span>已归档底座 · 历史已保留（{archivedAnchors.length}）</span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform duration-200 ${showArchivedAnchors ? 'rotate-180' : ''}`}
                />
              </button>
              <Accordion open={showArchivedAnchors}>
                <div className="widget-card divide-y divide-[#F3F4F6] overflow-hidden">
                  {archivedAnchors.map((a) => {
                    const totalCount = anchorLogs.filter(
                      (l) => l.anchorId === a.id && l.done,
                    ).length;
                    return (
                      <div key={a.id} className="px-4 py-3 flex items-center gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium text-[#6B7280] truncate">
                            {a.title}
                          </div>
                          <div className="text-[11px] text-[#9CA3AF] tabular-nums">
                            保留累计 {totalCount} 次
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRestoreAnchor(a.id)}
                          className="p-1.5 rounded-full bg-[#F3F4F6] text-[#374151]"
                          aria-label="恢复到底座"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                        <ConfirmDeleteButton
                          onConfirm={() => onHardDeleteAnchor(a.id)}
                          ariaLabel="彻底删除"
                          size="sm"
                        />
                      </div>
                    );
                  })}
                </div>
              </Accordion>
            </div>
          )}
        </section>
      )}

      {/* Sync & backup */}
      <div className="flex items-center gap-2 pt-2">
        <button
          type="button"
          onClick={() => setCloudSheetOpen(true)}
          className="widget-card btn-press flex-1 py-2.5 flex items-center justify-center gap-1.5 text-xs font-semibold text-[#374151]"
        >
          <Cloud
            className={`w-3.5 h-3.5 ${
              syncStatus === 'syncing'
                ? 'text-[#2563EB] animate-pulse'
                : syncStatus === 'offline'
                  ? 'text-[#9CA3AF]'
                  : 'text-[#2563EB]'
            }`}
          />
          {syncStatus === 'syncing' ? '同步中' : '云同步'}
        </button>
        <button
          type="button"
          onClick={onExportJson}
          className="widget-card btn-press flex-1 py-2.5 flex items-center justify-center gap-1.5 text-xs font-semibold text-[#374151]"
        >
          <Download className="w-3.5 h-3.5" />
          导出
        </button>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="widget-card btn-press flex-1 py-2.5 flex items-center justify-center gap-1.5 text-xs font-semibold text-[#374151]"
        >
          <Upload className="w-3.5 h-3.5" />
          导入
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json"
          onChange={handleFileImport}
          className="hidden"
        />
      </div>

      {/* Bottom Sheet */}
      <BottomSheet open={sheetOpen} onClose={() => setSheetOpen(false)}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#111827]">
                {editing ? '编辑记录' : '记一条厚度'}
              </h3>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="p-1.5 rounded-full bg-[#F3F4F6] text-[#6B7280]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="flex flex-wrap gap-1.5">
                {THICKNESS_TYPES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTag(t.id)}
                    style={
                      tag === t.id
                        ? { backgroundColor: t.color, color: '#FFFFFF' }
                        : { backgroundColor: t.softBg, color: t.color }
                    }
                    className="btn-press px-3 py-1.5 rounded-full text-xs font-semibold"
                  >
                    {t.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setTag('daily')}
                  style={
                    tag === 'daily'
                      ? { backgroundColor: TRACE_DAILY_META.color, color: '#FFFFFF' }
                      : { backgroundColor: TRACE_DAILY_META.softBg, color: TRACE_DAILY_META.color }
                  }
                  className="btn-press px-3 py-1.5 rounded-full text-xs font-semibold"
                >
                  {TRACE_DAILY_META.label}
                </button>
              </div>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="留下了什么作品 / 画面 / 文字"
                className="w-full rounded-2xl bg-[#F4F5F7] px-4 py-3 text-[15px] outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                required
              />
              <textarea
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="一句自我确认或可对外发的文案（可选）"
                className="w-full rounded-2xl bg-[#F4F5F7] px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]/30 resize-none"
              />
              <DateChipPicker value={traceDate} today={today} onChange={setTraceDate} />
              <input
                type="url"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="链接（可选）"
                className="w-full rounded-2xl bg-[#F4F5F7] px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]/30"
              />
              <div className="flex items-center gap-2">
                {editing && (
                  <ConfirmDeleteButton
                    size="lg"
                    onConfirm={() => {
                      onDeleteTrace(editing.id);
                      setSheetOpen(false);
                    }}
                  />
                )}
                <button
                  type="submit"
                  className="flex-1 py-3 rounded-2xl bg-[#111827] text-white text-sm font-semibold"
                >
                  {editing ? '保存' : '留下来'}
                </button>
              </div>
            </form>
      </BottomSheet>
      {/* Bottom Sheet: Backfill Task / Play */}
      <BottomSheet
        open={taskSheetOpen}
        onClose={() => setTaskSheetOpen(false)}
        className="max-h-[90vh] overflow-y-auto"
      >
            <div className="flex items-center justify-between">
              <div className="bg-[#F3F4F6] rounded-full p-0.5">
                <div className="relative grid grid-cols-2">
                  <span
                    aria-hidden="true"
                    className="anim-pill-track absolute inset-y-0 left-0 w-1/2 rounded-full"
                    style={{
                      transform: `translateX(${bfBucket === 'play' ? 100 : 0}%)`,
                      backgroundColor: bfBucket === 'play' ? '#E5B428' : '#111827',
                    }}
                  />
                  {(['real', 'play'] as const).map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => {
                        setBfBucket(b);
                        setBfSub(b === 'play' ? 'play_interest' : 'work_money');
                      }}
                      className={`relative z-10 px-4 py-1.5 rounded-full text-xs font-semibold transition-colors duration-200 ${
                        bfBucket === b ? 'text-white' : 'text-[#6B7280]'
                      }`}
                    >
                      {editingTask
                        ? b === 'real'
                          ? '实事'
                          : '玩'
                        : b === 'real'
                          ? '补实事'
                          : '补玩'}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTaskSheetOpen(false)}
                className="p-1.5 rounded-full bg-[#F3F4F6] text-[#6B7280]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleBackfillTaskSubmit} className="space-y-4">
              <input
                type="text"
                value={bfTitle}
                onChange={(e) => setBfTitle(e.target.value)}
                placeholder="写点什么"
                className="w-full rounded-2xl bg-[#F4F5F7] px-4 py-3 text-[15px] outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                required
              />
              <div className="flex flex-wrap gap-1.5">
                {QUICK_TAGS.filter((tg) => tg.bucket === bfBucket).map((tg) => (
                  <button
                    key={tg.subcategory}
                    type="button"
                    onClick={() => setBfSub(tg.subcategory)}
                    style={
                      bfSub === tg.subcategory
                        ? { backgroundColor: tg.color, color: '#FFFFFF' }
                        : { backgroundColor: tg.softBg, color: tg.color }
                    }
                    className="btn-press px-3 py-1.5 rounded-full text-xs font-semibold"
                  >
                    {tg.label}
                  </button>
                ))}
              </div>
              <DateChipPicker value={bfDate} today={today} onChange={setBfDate} />
              <div className="flex items-center gap-2">
                {editingTask && (
                  <ConfirmDeleteButton
                    size="lg"
                    onConfirm={() => {
                      onDeleteTask(editingTask.id);
                      setEditingTask(null);
                      setTaskSheetOpen(false);
                    }}
                  />
                )}
                <button
                  type="submit"
                  style={{ backgroundColor: bfBucket === 'play' ? '#E5B428' : '#111827' }}
                  className="btn-press flex-1 py-3 rounded-2xl text-white text-sm font-semibold"
                >
                  {editingTask ? '保存' : '补记为已完成'}
                </button>
              </div>
            </form>
      </BottomSheet>
      <TraceConfirmSheet
        task={traceTask}
        onClose={() => setTraceTask(null)}
        onConfirm={onSaveTaskToTrace}
      />
      <CloudSyncSheet
        open={cloudSheetOpen}
        onClose={() => setCloudSheetOpen(false)}
        state={fullState}
        onApplyRemote={async (remoteState) => {
          onImportJson(remoteState);
        }}
        onToast={onToast}
      />
    </div>
  );
}
