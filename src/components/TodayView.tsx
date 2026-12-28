import React, { useMemo, useState } from 'react';
import {
  Check,
  Plus,
  X,
  BookmarkPlus,
  SlidersHorizontal,
  Pencil,
  GripVertical,
} from 'lucide-react';
import {
  ANCHOR_COLORS,
  getAnchorSoftBg,
  inferTraceTag,
  LONG_TERM_DIMS,
  QUICK_TAG_MAP,
  QUICK_TAGS,
  THICKNESS_TYPES,
  TRACE_DAILY_META,
  type AnchorCadence,
  type AnchorLog,
  type BucketId,
  type LongTermAnchor,
  type LongTermDimId,
  type RealTask,
  type SubcategoryId,
  type ThicknessTypeId,
} from '@shared/framework';
import { formatChineseDate, getWeekDates, uid } from '@/lib/dates';
import { StepChecklist } from '@/components/StepChecklist';
import { ConfirmDeleteButton } from '@/components/ConfirmDeleteButton';
import { Accordion } from '@/components/Accordion';
import { BottomSheet } from '@/components/BottomSheet';
import { useDragReorder } from '@/hooks/useDragReorder';

interface TodayViewProps {
  today: string;
  tasks: RealTask[];
  anchors: LongTermAnchor[];
  anchorLogs: AnchorLog[];
  onAddTask: (task: RealTask) => void;
  onUpdateTask: (id: string, patch: Partial<RealTask>) => void;
  onDeleteTask: (id: string) => void;
  onToggleAnchor: (date: string, anchorId: string, done: boolean) => void;
  onSaveAnchor: (anchor: LongTermAnchor, isEdit: boolean) => void;
  onArchiveAnchor: (id: string) => void;
  onSaveTaskToTrace: (
    task: RealTask,
    override: { tag: ThicknessTypeId | 'daily'; title: string; summary: string },
  ) => void;
  onReorderAnchors: (ids: string[]) => void;
  onReorderTasks: (ids: string[]) => void;
}

export function TodayView({
  today,
  tasks,
  anchors,
  anchorLogs,
  onAddTask,
  onUpdateTask,
  onDeleteTask,
  onToggleAnchor,
  onSaveAnchor,
  onArchiveAnchor,
  onSaveTaskToTrace,
  onReorderAnchors,
  onReorderTasks,
}: TodayViewProps) {
  const [taskSheetOpen, setTaskSheetOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<RealTask | null>(null);
  const [anchorSheetOpen, setAnchorSheetOpen] = useState(false);
  const [editingAnchor, setEditingAnchor] = useState<LongTermAnchor | null>(null);
  const [managingBase, setManagingBase] = useState(false);

  // Task creation state
  const [bucket, setBucket] = useState<BucketId>('real');
  const [subcategory, setSubcategory] = useState<SubcategoryId>('work_meaning');
  const [title, setTitle] = useState('');

  // Anchor creation/edit state (ALL anchors share the exact same model!)
  const [anchorTitle, setAnchorTitle] = useState('');
  const [anchorDim, setAnchorDim] = useState<LongTermDimId>('health');
  const [anchorCadence, setAnchorCadence] = useState<AnchorCadence>('daily');
  const [anchorColor, setAnchorColor] = useState<string>('#2563EB');

  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);

  // Trace confirmation sheet (so user always sees & confirms the tag before saving)
  const [traceTask, setTraceTask] = useState<RealTask | null>(null);
  const [traceTag, setTraceTag] = useState<ThicknessTypeId | 'daily'>('daily');
  const [traceTitle, setTraceTitle] = useState('');
  const [traceSummary, setTraceSummary] = useState('');

  const todayTasks = useMemo(() => tasks.filter((t) => t.date === today), [tasks, today]);
  const doneTaskCount = todayTasks.filter((t) => t.done).length;

  const weekDatesSet = useMemo(() => new Set(getWeekDates(today)), [today]);
  const activeAnchors = useMemo(() => anchors.filter((a) => a.active), [anchors]);
  const dailyAnchors = useMemo(
    () => activeAnchors.filter((a) => a.cadence === 'daily'),
    [activeAnchors],
  );
  const weeklyAnchors = useMemo(
    () => activeAnchors.filter((a) => a.cadence === 'weekly'),
    [activeAnchors],
  );

  const todayAnchorMap = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const l of anchorLogs) {
      if (l.date === today) map.set(l.anchorId, l.done);
    }
    return map;
  }, [anchorLogs, today]);

  const weeklyAnchorDoneDate = useMemo(() => {
    const map = new Map<string, string>();
    for (const l of anchorLogs) {
      if (l.done && weekDatesSet.has(l.date) && !map.has(l.anchorId)) {
        map.set(l.anchorId, l.date);
      }
    }
    return map;
  }, [anchorLogs, weekDatesSet]);

  const dailyDoneCount = dailyAnchors.filter((a) => todayAnchorMap.get(a.id)).length;
  const weeklyDoneCount = weeklyAnchors.filter((a) => weeklyAnchorDoneDate.has(a.id)).length;

  const dailyAnchorReorder = useDragReorder(
    'today-daily-anchors',
    dailyAnchors.map((a) => a.id),
    (nextDailyIds) => onReorderAnchors([...nextDailyIds, ...weeklyAnchors.map((w) => w.id)]),
  );
  const weeklyAnchorReorder = useDragReorder(
    'today-weekly-anchors',
    weeklyAnchors.map((a) => a.id),
    (nextWeeklyIds) => onReorderAnchors([...dailyAnchors.map((d) => d.id), ...nextWeeklyIds]),
  );
  const taskReorder = useDragReorder(
    'today-tasks',
    todayTasks.map((t) => t.id),
    onReorderTasks,
  );

  const openTraceSheet = (task: RealTask) => {
    setTraceTask(task);
    setTraceTag(inferTraceTag(task));
    setTraceTitle(task.title);
    setTraceSummary('');
  };

  const handleConfirmTrace = (e: React.FormEvent) => {
    e.preventDefault();
    if (!traceTask || !traceTitle.trim()) return;
    onSaveTaskToTrace(traceTask, {
      tag: traceTag,
      title: traceTitle.trim(),
      summary: traceSummary.trim(),
    });
    setTraceTask(null);
  };

  const openTaskSheet = (presetBucket: BucketId = 'real') => {
    setEditingTask(null);
    setBucket(presetBucket);
    setSubcategory(presetBucket === 'play' ? 'play_interest' : 'work_meaning');
    setTitle('');
    setTaskSheetOpen(true);
  };

  const openEditTaskSheet = (task: RealTask) => {
    setEditingTask(task);
    setBucket(task.bucket);
    setSubcategory(task.subcategory);
    setTitle(task.title);
    setTaskSheetOpen(true);
  };

  const openNewAnchorSheet = () => {
    setEditingAnchor(null);
    setAnchorTitle('');
    setAnchorDim('health');
    setAnchorCadence('daily');
    setAnchorColor('#2563EB');
    setAnchorSheetOpen(true);
  };

  const openEditAnchorSheet = (a: LongTermAnchor) => {
    setEditingAnchor(a);
    setAnchorTitle(a.title);
    setAnchorDim(a.dim);
    setAnchorCadence(a.cadence);
    setAnchorColor(a.color);
    setAnchorSheetOpen(true);
  };

  const toggleAnchorCheck = (a: LongTermAnchor) => {
    if (a.cadence === 'weekly') {
      const doneDatesThisWeek = anchorLogs
        .filter((l) => l.anchorId === a.id && l.done && weekDatesSet.has(l.date))
        .map((l) => l.date);
      if (doneDatesThisWeek.length > 0) {
        for (const d of doneDatesThisWeek) {
          onToggleAnchor(d, a.id, false);
        }
      } else {
        onToggleAnchor(today, a.id, true);
      }
    } else {
      const done = Boolean(todayAnchorMap.get(a.id));
      onToggleAnchor(today, a.id, !done);
    }
  };

  const handleAddTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (editingTask) {
      onUpdateTask(editingTask.id, {
        title: title.trim(),
        bucket,
        subcategory,
      });
    } else {
      onAddTask({
        id: uid('tk'),
        date: today,
        title: title.trim(),
        bucket,
        subcategory,
        proof: 'cross_off',
        done: false,
        artifactNote: '',
        createdAt: new Date().toISOString(),
      });
    }
    setTitle('');
    setEditingTask(null);
    setTaskSheetOpen(false);
  };

  const handleSaveAnchorSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!anchorTitle.trim()) return;
    onSaveAnchor(
      {
        id: editingAnchor?.id ?? uid('an'),
        title: anchorTitle.trim(),
        dim: anchorDim,
        cadence: anchorCadence,
        color: anchorColor,
        active: editingAnchor?.active ?? true,
        createdAt: editingAnchor?.createdAt ?? new Date().toISOString(),
      },
      Boolean(editingAnchor),
    );
    setAnchorSheetOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Compact Header */}
      <header className="flex items-end justify-between px-1 pt-2">
        <div>
          <p className="text-xs font-medium text-[#6B7280]">{formatChineseDate(today)}</p>
          <h1 className="mt-0.5 text-[28px] font-bold tracking-tight text-[#111827] leading-tight">
            今天
          </h1>
        </div>
        <span className="text-xs font-medium text-[#6B7280] bg-white px-3 py-1.5 rounded-full shadow-[0_1px_4px_rgba(17,24,39,0.05)] tabular-nums">
          今日 {dailyDoneCount}/{dailyAnchors.length}
        </span>
      </header>

      {/* Unified Long-Term Base (ALL anchors are 100% equal!) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-semibold text-[#111827]">长期底座</h2>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setManagingBase((v) => !v)}
              className="text-xs font-medium text-[#6B7280] hover:text-[#111827]"
            >
              {managingBase ? '完成' : '调整'}
            </button>
            <button
              type="button"
              onClick={openNewAnchorSheet}
              className="text-xs font-medium text-[#2563EB] hover:opacity-80"
            >
              + 添加
            </button>
          </div>
        </div>

        {dailyAnchors.length === 0 && weeklyAnchors.length === 0 ? (
          <button
            type="button"
            onClick={openNewAnchorSheet}
            className="widget-card w-full py-8 px-6 text-center"
          >
            <div className="text-sm font-semibold text-[#111827]">还没有底座项</div>
            <div className="mt-1 text-xs text-[#6B7280]">点这里添加每天或每周固定推进的事</div>
          </button>
        ) : (
          dailyAnchors.length > 0 && (
            <div className="widget-card divide-y divide-[#F3F4F6] overflow-hidden">
              {dailyAnchors.map((a) => {
                const done = Boolean(todayAnchorMap.get(a.id));
                const softBg = getAnchorSoftBg(a.color);
                return (
                  <div
                    key={a.id}
                    {...dailyAnchorReorder.itemDataAttr(a.id)}
                    style={dailyAnchorReorder.getItemStyle(a.id)}
                    className={`px-4 py-3.5 flex items-center gap-3 active:bg-[#F9FAFB] transition-all ${
                      dailyAnchorReorder.draggingId === a.id
                        ? 'drag-item-active bg-white rounded-2xl'
                        : ''
                    }`}
                  >
                    {managingBase && (
                      <span
                        {...dailyAnchorReorder.startHandleProps(a.id)}
                        className="p-0.5 -ml-1 text-[#9CA3AF] shrink-0"
                        aria-label="拖动排序"
                      >
                        <GripVertical className="w-4 h-4" />
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleAnchorCheck(a)}
                      style={
                        done
                          ? { backgroundColor: a.color, borderColor: a.color, color: '#FFFFFF' }
                          : { backgroundColor: softBg, borderColor: `${a.color}55`, color: a.color }
                      }
                      className={`w-6 h-6 rounded-full border-[1.5px] flex items-center justify-center shrink-0 transition-all active:scale-90 ${
                        done ? 'anim-pop' : ''
                      }`}
                      aria-label={a.title}
                    >
                      {done ? (
                        <Check className="w-3.5 h-3.5" strokeWidth={3} />
                      ) : (
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: a.color }}
                        />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleAnchorCheck(a)}
                      className={`flex-1 text-left text-[15px] font-medium truncate transition-colors ${
                        done ? 'text-[#9CA3AF] line-through' : 'text-[#111827]'
                      }`}
                    >
                      {a.title}
                    </button>

                    {managingBase && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditAnchorSheet(a)}
                          className="p-1.5 rounded-full bg-[#F3F4F6] text-[#4B5563]"
                          aria-label={`编辑 ${a.title}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onArchiveAnchor(a.id)}
                          className="p-1.5 rounded-full bg-[#FFF1F2] text-[#E11D48]"
                          aria-label={`移出 ${a.title}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )
        )}

        {/* Weekly Base Anchors */}
        {weeklyAnchors.length > 0 && (
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between px-1 text-[11px] font-semibold text-[#6B7280]">
              <span>每周</span>
              <span className="tabular-nums">
                {weeklyDoneCount}/{weeklyAnchors.length}
              </span>
            </div>
            <div className="widget-card divide-y divide-[#F3F4F6] overflow-hidden">
              {weeklyAnchors.map((a) => {
                const done = weeklyAnchorDoneDate.has(a.id);
                const softBg = getAnchorSoftBg(a.color);
                return (
                  <div
                    key={a.id}
                    {...weeklyAnchorReorder.itemDataAttr(a.id)}
                    style={weeklyAnchorReorder.getItemStyle(a.id)}
                    className={`px-4 py-3.5 flex items-center gap-3 transition-all ${
                      weeklyAnchorReorder.draggingId === a.id
                        ? 'drag-item-active bg-white rounded-2xl'
                        : ''
                    }`}
                  >
                    {managingBase && (
                      <span
                        {...weeklyAnchorReorder.startHandleProps(a.id)}
                        className="p-0.5 -ml-1 text-[#9CA3AF] shrink-0"
                        aria-label="拖动排序"
                      >
                        <GripVertical className="w-4 h-4" />
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleAnchorCheck(a)}
                      style={
                        done
                          ? { backgroundColor: a.color, borderColor: a.color, color: '#FFFFFF' }
                          : { backgroundColor: softBg, borderColor: `${a.color}55`, color: a.color }
                      }
                      className={`w-6 h-6 rounded-full border-[1.5px] flex items-center justify-center shrink-0 transition-all active:scale-90 ${
                        done ? 'anim-pop' : ''
                      }`}
                      aria-label={a.title}
                    >
                      {done ? (
                        <Check className="w-3.5 h-3.5" strokeWidth={3} />
                      ) : (
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: a.color }}
                        />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleAnchorCheck(a)}
                      className={`flex-1 text-left text-[15px] font-medium truncate ${
                        done ? 'line-through text-[#9CA3AF]' : 'text-[#111827]'
                      }`}
                    >
                      {a.title}
                    </button>
                    {managingBase && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditAnchorSheet(a)}
                          className="p-1.5 rounded-full bg-[#F3F4F6] text-[#4B5563]"
                          aria-label={`编辑 ${a.title}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onArchiveAnchor(a.id)}
                          className="p-1.5 rounded-full bg-[#FFF1F2] text-[#E11D48]"
                          aria-label="移出底座"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Today's Ad-hoc Items: 实事 & 玩 side-by-side */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-baseline gap-2">
            <h2 className="text-sm font-semibold text-[#111827]">今日安排</h2>
            <span className="text-xs text-[#9CA3AF] tabular-nums">
              {doneTaskCount}/{todayTasks.length}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => openTaskSheet('play')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#FFF7ED] text-[#EA580C] text-xs font-semibold active:scale-[0.97]"
            >
              + 玩
            </button>
            <button
              type="button"
              onClick={() => openTaskSheet('real')}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#111827] text-white text-xs font-medium active:scale-[0.97]"
            >
              <Plus className="w-3.5 h-3.5" />
              实事
            </button>
          </div>
        </div>

        {todayTasks.length === 0 ? (
          <div className="widget-card py-8 px-6 text-center space-y-1">
            <div className="text-sm font-semibold text-[#111827]">认真干点实事，也认真玩点开心的</div>
            <div className="text-xs text-[#6B7280]">点右上角「+ 实事」或「+ 玩」记一笔</div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {todayTasks.map((task) => {
              const tag = QUICK_TAG_MAP[task.subcategory];
              const isPlay = task.bucket === 'play';
              const isExpanded = expandedTaskId === task.id;
              const steps = task.steps ?? [];
              const stepsDone = steps.filter((s) => s.done).length;

              return (
                <div
                  key={task.id}
                  {...taskReorder.itemDataAttr(task.id)}
                  style={taskReorder.getItemStyle(task.id)}
                  className={`widget-card p-4 transition-shadow ${
                    taskReorder.draggingId === task.id ? 'drag-item-active' : ''
                  }`}
                >
                  <div
                    onClick={() => openEditTaskSheet(task)}
                    className="flex items-start gap-2.5 cursor-pointer"
                  >
                    <span
                      {...taskReorder.startHandleProps(task.id)}
                      onClick={(e) => e.stopPropagation()}
                      className="mt-1 -ml-1 text-[#D1D5DB] hover:text-[#6B7280] shrink-0"
                      aria-label="拖动排序"
                    >
                      <GripVertical className="w-4 h-4" />
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const nextDone = !task.done;
                        onUpdateTask(task.id, { done: nextDone });
                        if (nextDone) setExpandedTaskId(task.id);
                      }}
                      className={`mt-0.5 w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-all active:scale-90 ${
                        task.done
                          ? isPlay
                            ? 'bg-[#F97316] text-white'
                            : 'bg-[#10B981] text-white'
                          : isPlay
                            ? 'border-2 border-[#FDBA74] bg-white'
                            : 'border-2 border-[#D1D5DB] bg-white'
                      }`}
                      aria-label={task.done ? '取消完成' : '标记完成'}
                    >
                      {task.done && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                    </button>

                    <div className="flex-1 min-w-0">
                      <div
                        className={`text-[15px] font-medium leading-snug ${
                          task.done ? 'line-through text-[#9CA3AF]' : 'text-[#111827]'
                        }`}
                      >
                        {task.title}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span
                          className="px-2 py-0.5 rounded-full text-[11px] font-semibold"
                          style={{
                            backgroundColor: tag?.softBg ?? (isPlay ? '#FFF7ED' : '#F3F4F6'),
                            color: tag?.color ?? (isPlay ? '#EA580C' : '#4B5563'),
                          }}
                        >
                          {isPlay ? '玩' : '实事'}
                          {tag ? ` · ${tag.label}` : ''}
                        </span>
                        {steps.length > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedTaskId(isExpanded ? null : task.id);
                            }}
                            className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#F3F4F6] text-[#4B5563] tabular-nums"
                          >
                            {stepsDone}/{steps.length}
                          </button>
                        )}
                      </div>
                    </div>

                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center gap-0.5 shrink-0"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedTaskId(isExpanded ? null : task.id)}
                        className={`p-1.5 rounded-full transition-colors ${
                          isExpanded
                            ? 'bg-[#EEF2FF] text-[#2563EB]'
                            : 'text-[#CBD5E1] hover:text-[#4B5563]'
                        }`}
                        aria-label="归类或留痕"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                      </button>
                      <ConfirmDeleteButton
                        onConfirm={() => onDeleteTask(task.id)}
                        size="md"
                        subtle
                      />
                    </div>
                  </div>

                  <Accordion open={isExpanded}>
                      <div className="mt-3.5 pt-3 border-t border-[#F3F4F6] space-y-3">
                        <StepChecklist
                          steps={steps}
                          accentColor={isPlay ? '#F97316' : '#10B981'}
                          onChange={(nextSteps) => onUpdateTask(task.id, { steps: nextSteps })}
                        />
                        <div className="pt-2 border-t border-[#F3F4F6] space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-medium text-[#6B7280]">调整归类</span>
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => openTraceSheet(task)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB]"
                              >
                                <BookmarkPlus className="w-3.5 h-3.5" />
                                记入厚度
                              </button>
                              <button
                                type="button"
                                onClick={() => setExpandedTaskId(null)}
                                className="text-[11px] text-[#9CA3AF]"
                              >
                                收起
                              </button>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {QUICK_TAGS.map((tg) => {
                              const active = task.subcategory === tg.subcategory;
                              return (
                                <button
                                  key={tg.subcategory}
                                  type="button"
                                  onClick={() =>
                                    onUpdateTask(task.id, {
                                      bucket: tg.bucket,
                                      subcategory: tg.subcategory,
                                    })
                                  }
                                  style={
                                    active
                                      ? { backgroundColor: tg.color, color: '#FFFFFF' }
                                      : { backgroundColor: tg.softBg, color: tg.color }
                                  }
                                  className="px-2.5 py-1 rounded-full text-xs font-medium active:scale-95"
                                >
                                  {tg.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                  </Accordion>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Bottom Sheet: Add Ad-hoc Item (实事 | 玩) */}
      <BottomSheet open={taskSheetOpen} onClose={() => setTaskSheetOpen(false)}>
            <div className="flex items-center justify-between">
              <div className="bg-[#F3F4F6] rounded-full p-0.5">
                <div className="relative grid grid-cols-2">
                  <span
                    aria-hidden="true"
                    className="anim-pill-track absolute inset-y-0 left-0 w-1/2 rounded-full"
                    style={{
                      transform: `translateX(${bucket === 'play' ? 100 : 0}%)`,
                      backgroundColor: bucket === 'play' ? '#F97316' : '#111827',
                    }}
                  />
                  {(['real', 'play'] as const).map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => {
                        setBucket(b);
                        setSubcategory(b === 'play' ? 'play_interest' : 'work_meaning');
                      }}
                      className={`relative z-10 px-4 py-1.5 rounded-full text-xs font-semibold transition-colors duration-200 ${
                        bucket === b ? 'text-white' : 'text-[#6B7280]'
                      }`}
                    >
                      {b === 'real' ? '实事' : '玩'}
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
            <form onSubmit={handleAddTaskSubmit} className="space-y-4">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="写点什么"
                className="w-full rounded-2xl bg-[#F4F5F7] px-4 py-3 text-[15px] outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                required
              />
              <div className="flex flex-wrap gap-1.5">
                {QUICK_TAGS.filter((tg) => tg.bucket === bucket).map((tg) => (
                  <button
                    key={tg.subcategory}
                    type="button"
                    onClick={() => setSubcategory(tg.subcategory)}
                    style={
                      subcategory === tg.subcategory
                        ? { backgroundColor: tg.color, color: '#FFFFFF' }
                        : { backgroundColor: tg.softBg, color: tg.color }
                    }
                    className="btn-press px-3 py-1.5 rounded-full text-xs font-semibold"
                  >
                    {tg.label}
                  </button>
                ))}
              </div>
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
                  style={{ backgroundColor: bucket === 'play' ? '#F97316' : '#111827' }}
                  className="btn-press flex-1 py-3 rounded-2xl text-white text-sm font-semibold"
                >
                  {editingTask ? '保存' : bucket === 'play' ? '认真去玩' : '加入今天'}
                </button>
              </div>
            </form>
      </BottomSheet>

      {/* Bottom Sheet: Add / Edit Unified Anchor (with cadence daily/weekly + dim + color) */}
      <BottomSheet open={anchorSheetOpen} onClose={() => setAnchorSheetOpen(false)}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#111827]">
                {editingAnchor ? '编辑底座' : '添加长期底座'}
              </h3>
              <button
                type="button"
                onClick={() => setAnchorSheetOpen(false)}
                className="p-1.5 rounded-full bg-[#F3F4F6] text-[#6B7280]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveAnchorSubmit} className="space-y-4">
              <input
                type="text"
                value={anchorTitle}
                onChange={(e) => setAnchorTitle(e.target.value)}
                placeholder="例如：早睡 / 运动 / 财务复盘 / 联系老友"
                className="w-full rounded-2xl bg-[#F4F5F7] px-4 py-3 text-[15px] outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                required
              />

              {/* Cadence: 每天 / 每周 */}
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-[#6B7280]">频率</div>
                <div className="bg-[#F3F4F6] rounded-full p-0.5 w-fit">
                  <div className="relative grid grid-cols-2">
                    <span
                      aria-hidden="true"
                      className="anim-pill-track absolute inset-y-0 left-0 w-1/2 rounded-full bg-[#111827]"
                      style={{ transform: `translateX(${anchorCadence === 'weekly' ? 100 : 0}%)` }}
                    />
                    {(
                      [
                        { id: 'daily', label: '每天' },
                        { id: 'weekly', label: '每周' },
                      ] as const
                    ).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setAnchorCadence(c.id)}
                        className={`relative z-10 px-4 py-1.5 rounded-full text-xs font-semibold transition-colors duration-200 ${
                          anchorCadence === c.id ? 'text-white' : 'text-[#6B7280]'
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Dimension */}
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-[#6B7280]">维度</div>
                <div className="flex flex-wrap gap-1.5">
                  {LONG_TERM_DIMS.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setAnchorDim(d.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold ${
                        anchorDim === d.id ? 'bg-[#111827] text-white' : 'bg-[#F3F4F6] text-[#4B5563]'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Color */}
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-[#6B7280]">颜色</div>
                <div className="flex items-center gap-2.5">
                  {ANCHOR_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setAnchorColor(c.hex)}
                      style={{ backgroundColor: c.hex }}
                      className={`w-7 h-7 rounded-full transition-transform ${
                        anchorColor === c.hex ? 'ring-2 ring-offset-2 ring-[#111827] scale-110' : ''
                      }`}
                      aria-label={c.id}
                    />
                  ))}
                </div>
              </div>

              <button
                type="submit"
                style={{ backgroundColor: anchorColor }}
                className="w-full py-3 rounded-2xl text-white text-sm font-semibold"
              >
                {editingAnchor ? '保存' : '加入底座'}
              </button>
            </form>
      </BottomSheet>
      {/* Bottom Sheet: Confirm Trace Tag before saving */}
      <BottomSheet open={Boolean(traceTask)} onClose={() => setTraceTask(null)}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#111827]">确认厚度标签</h3>
              <button
                type="button"
                onClick={() => setTraceTask(null)}
                className="p-1.5 rounded-full bg-[#F3F4F6] text-[#6B7280]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmTrace} className="space-y-4">
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-[#6B7280]">
                  已按当前分类推荐标签，可随时改选
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {THICKNESS_TYPES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTraceTag(t.id)}
                      style={
                        traceTag === t.id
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
                    onClick={() => setTraceTag('daily')}
                    style={
                      traceTag === 'daily'
                        ? { backgroundColor: TRACE_DAILY_META.color, color: '#FFFFFF' }
                        : {
                            backgroundColor: TRACE_DAILY_META.softBg,
                            color: TRACE_DAILY_META.color,
                          }
                    }
                    className="btn-press px-3 py-1.5 rounded-full text-xs font-semibold"
                  >
                    {TRACE_DAILY_META.label}
                  </button>
                </div>
              </div>

              <input
                type="text"
                value={traceTitle}
                onChange={(e) => setTraceTitle(e.target.value)}
                placeholder="标题"
                className="w-full rounded-2xl bg-[#F4F5F7] px-4 py-3 text-[15px] outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                required
              />

              <textarea
                rows={2}
                value={traceSummary}
                onChange={(e) => setTraceSummary(e.target.value)}
                placeholder="补一句感受或文案（可选）"
                className="w-full rounded-2xl bg-[#F4F5F7] px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]/30 resize-none"
              />

              <button
                type="submit"
                className="w-full py-3 rounded-2xl bg-[#111827] text-white text-sm font-semibold"
              >
                确认留下来
              </button>
            </form>
      </BottomSheet>
    </div>
  );
}
