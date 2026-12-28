import React, { useMemo, useState } from 'react';
import {
  Plus,
  X,
  Check,
  ChevronDown,
  Sparkles,
  Heart,
  Compass,
  Utensils,
  Gamepad2,
  ListChecks,
  GripVertical,
  Target,
  CheckSquare,
} from 'lucide-react';
import {
  THICKNESS_MAP,
  THICKNESS_TYPES,
  TODO_KIND_MAP,
  TODO_KINDS,
  type ThicknessTypeId,
  type ThicknessWish,
  type TodoKind,
} from '@shared/framework';
import { formatShortDate, uid } from '@/lib/dates';
import { loadUiPrefs, saveUiPrefs } from '@/lib/uiState';
import { StepChecklist } from '@/components/StepChecklist';
import { ConfirmDeleteButton } from '@/components/ConfirmDeleteButton';
import { Accordion } from '@/components/Accordion';
import { BottomSheet } from '@/components/BottomSheet';
import { useDragReorder } from '@/hooks/useDragReorder';

interface ThicknessViewProps {
  today: string;
  wishes: ThicknessWish[];
  onSaveWish: (wish: ThicknessWish, isEdit: boolean) => void;
  onAchieveWish: (wish: ThicknessWish) => void;
  onDeleteWish: (id: string) => void;
  onReorderWishes: (ids: string[]) => void;
}

const TYPE_ICONS: Record<ThicknessTypeId, typeof Sparkles> = {
  work: Sparkles,
  relation: Heart,
  span: Compass,
  explore: Utensils,
  immerse: Gamepad2,
};

export function ThicknessView({
  wishes,
  onSaveWish,
  onAchieveWish,
  onDeleteWish,
  onReorderWishes,
}: ThicknessViewProps) {
  const [filter, setFilter] = useState<'all' | TodoKind>('all');
  const [showAchieved, setShowAchieved] = useState(() => loadUiPrefs().showAchievedWishes);
  const [expandedWishId, setExpandedWishId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<ThicknessWish | null>(null);
  const [kind, setKind] = useState<TodoKind>('wish');
  const [type, setType] = useState<ThicknessTypeId>('explore');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');

  const toggleShowAchieved = () => {
    setShowAchieved((prev) => {
      const next = !prev;
      saveUiPrefs({ showAchievedWishes: next });
      return next;
    });
  };

  const activeWishes = useMemo(
    () =>
      wishes.filter(
        (w) => w.status === 'wish' && (filter === 'all' || (w.kind ?? 'wish') === filter),
      ),
    [wishes, filter],
  );

  const achievedWishes = useMemo(
    () =>
      wishes.filter(
        (w) => w.status === 'achieved' && (filter === 'all' || (w.kind ?? 'wish') === filter),
      ),
    [wishes, filter],
  );

  const wishReorder = useDragReorder(
    'thickness-wishes',
    activeWishes.map((w) => w.id),
    onReorderWishes,
  );

  const openCreate = (presetKind: TodoKind = 'wish') => {
    setEditing(null);
    setKind(presetKind);
    setType('explore');
    setTitle('');
    setNote('');
    setSheetOpen(true);
  };

  const openEdit = (w: ThicknessWish) => {
    setEditing(w);
    setKind(w.kind ?? 'wish');
    setType(w.type);
    setTitle(w.title);
    setNote(w.note);
    setSheetOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onSaveWish(
      {
        id: editing?.id ?? uid('ws'),
        kind,
        type,
        title: title.trim(),
        note: note.trim(),
        status: editing?.status ?? 'wish',
        achievedDate: editing?.achievedDate ?? '',
        steps: editing?.steps ?? [],
        sortOrder: editing?.sortOrder ?? 0,
        createdAt: editing?.createdAt ?? new Date().toISOString(),
      },
      Boolean(editing),
    );
    setSheetOpen(false);
  };

  return (
    <div className="space-y-5">
      <header className="flex items-end justify-between px-1 pt-2">
        <div>
          <p className="text-xs font-medium text-[#6B7280]">还没发生、等待去做的事</p>
          <h1 className="mt-0.5 text-[28px] font-bold tracking-tight text-[#111827] leading-tight">
            待办
          </h1>
        </div>
        <button
          type="button"
          onClick={() => openCreate(filter === 'all' ? 'wish' : filter)}
          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-[#111827] text-white text-xs font-medium whitespace-nowrap active:scale-[0.97]"
        >
          <Plus className="w-3.5 h-3.5" />
          加一条
        </button>
      </header>

      <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`btn-press px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 ${
            filter === 'all'
              ? 'bg-[#111827] text-white'
              : 'bg-white text-[#4B5563] shadow-[0_1px_4px_rgba(17,24,39,0.04)]'
          }`}
        >
          全部
        </button>
        {TODO_KINDS.map((k) => {
          const active = filter === k.id;
          return (
            <button
              key={k.id}
              type="button"
              onClick={() => setFilter(k.id)}
              style={
                active
                  ? { backgroundColor: k.color, color: '#FFFFFF' }
                  : { backgroundColor: '#FFFFFF', color: '#4B5563' }
              }
              className="btn-press px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 shadow-[0_1px_4px_rgba(17,24,39,0.04)]"
            >
              {k.label}
            </button>
          );
        })}
      </div>

      <section key={filter} className="anim-page space-y-2.5">
        {activeWishes.length === 0 ? (
          <button
            type="button"
            onClick={() => openCreate(filter === 'all' ? 'wish' : filter)}
            className="widget-card w-full py-10 px-6 text-center"
          >
            <div className="text-sm font-semibold text-[#111827]">
              {filter === 'all' ? '写一件等待去做的事' : TODO_KIND_MAP[filter].placeholder}
            </div>
            <div className="mt-1 text-xs text-[#6B7280]">期盼、正事、琐事，统一放在这里</div>
          </button>
        ) : (
          activeWishes.map((w) => {
            const itemKind: TodoKind = w.kind ?? 'wish';
            const kindMeta = TODO_KIND_MAP[itemKind];
            const meta = itemKind === 'wish' ? THICKNESS_MAP[w.type] : kindMeta;
            const Icon =
              itemKind === 'wish'
                ? TYPE_ICONS[w.type]
                : itemKind === 'project'
                  ? Target
                  : CheckSquare;
            const badgeText =
              itemKind === 'wish' ? `期盼 · ${THICKNESS_MAP[w.type].label}` : kindMeta.label;
            const steps = w.steps ?? [];
            const stepsDone = steps.filter((s) => s.done).length;
            const isExpanded = expandedWishId === w.id;

            return (
                <div
                  key={w.id}
                  {...wishReorder.itemDataAttr(w.id)}
                  style={wishReorder.getItemStyle(w.id)}
                  className={`widget-card p-4 space-y-3 transition-shadow ${
                    wishReorder.draggingId === w.id ? 'drag-item-active' : ''
                  }`}
                >
                <div className="flex items-center gap-2.5">
                  <span
                    {...wishReorder.startHandleProps(w.id)}
                    className="-ml-1 text-[#D1D5DB] hover:text-[#6B7280] shrink-0"
                    aria-label="拖动排序"
                  >
                    <GripVertical className="w-4 h-4" />
                  </span>
                  <button
                    type="button"
                    onClick={() => openEdit(w)}
                    className="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0"
                    style={{ backgroundColor: meta.softBg, color: meta.color }}
                  >
                    <Icon className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => openEdit(w)}
                    className="flex-1 min-w-0 text-left"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold" style={{ color: meta.color }}>
                        {badgeText}
                      </span>
                      {steps.length > 0 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#F3F4F6] text-[#4B5563] font-semibold tabular-nums">
                          {stepsDone}/{steps.length}
                        </span>
                      )}
                    </div>
                    <div className="text-[15px] font-semibold text-[#111827] leading-snug truncate">
                      {w.title}
                    </div>
                    {w.note && <div className="mt-0.5 text-xs text-[#6B7280] truncate">{w.note}</div>}
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setExpandedWishId(isExpanded ? null : w.id)}
                      className={`p-2 rounded-full transition-colors ${
                        isExpanded
                          ? 'bg-[#EEF2FF] text-[#2563EB]'
                          : 'bg-[#F3F4F6] text-[#4B5563]'
                      }`}
                      aria-label="拆解步骤"
                    >
                      <ListChecks className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onAchieveWish(w)}
                      style={{ backgroundColor: meta.softBg, color: meta.color }}
                      className="px-3 py-1.5 rounded-full text-xs font-semibold active:scale-90 transition-transform"
                    >
                      {kindMeta.doneAction}
                    </button>
                  </div>
                </div>

                <Accordion open={isExpanded}>
                  <div className="pt-2.5 border-t border-[#F3F4F6]">
                    <StepChecklist
                      steps={steps}
                      accentColor={meta.color}
                      onChange={(nextSteps) => onSaveWish({ ...w, steps: nextSteps }, true)}
                    />
                  </div>
                </Accordion>
              </div>
            );
          })
        )}
      </section>

      {achievedWishes.length > 0 && (
        <section className="space-y-2.5 pt-2">
          <button
            type="button"
            onClick={toggleShowAchieved}
            className="w-full flex items-center justify-between px-1 text-xs font-semibold text-[#6B7280] hover:text-[#111827] btn-press"
          >
            <span>已完成（{achievedWishes.length}）</span>
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-200 ${showAchieved ? 'rotate-180' : ''}`}
            />
          </button>
          <Accordion open={showAchieved}>
            <div className="space-y-2">
              {achievedWishes.map((w) => (
                <div
                  key={w.id}
                  onClick={() => openEdit(w)}
                  className="widget-card px-4 py-3 flex items-center gap-3 opacity-80 cursor-pointer btn-press"
                >
                  <span className="w-5 h-5 rounded-full bg-[#10B981] text-white flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3" strokeWidth={3} />
                  </span>
                  <span className="flex-1 text-sm line-through text-[#6B7280] truncate">{w.title}</span>
                  <span className="text-[11px] tabular-nums text-[#9CA3AF] shrink-0">
                    {w.achievedDate ? formatShortDate(w.achievedDate) : ''}
                  </span>
                </div>
              ))}
            </div>
          </Accordion>
        </section>
      )}

      <BottomSheet open={sheetOpen} onClose={() => setSheetOpen(false)}>
            <div className="flex items-center justify-between">
              <div className="bg-[#F3F4F6] rounded-full p-0.5">
                <div className="relative grid grid-cols-3">
                  <span
                    aria-hidden="true"
                    className="anim-pill-track absolute inset-y-0 left-0 w-1/3 rounded-full"
                    style={{
                      transform: `translateX(${TODO_KINDS.findIndex((k) => k.id === kind) * 100}%)`,
                      backgroundColor: TODO_KIND_MAP[kind].color,
                    }}
                  />
                  {TODO_KINDS.map((k) => (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() => setKind(k.id)}
                      className={`relative z-10 px-4 py-1.5 rounded-full text-xs font-semibold transition-colors duration-200 whitespace-nowrap ${
                        kind === k.id ? 'text-white' : 'text-[#6B7280]'
                      }`}
                    >
                      {k.label}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="p-1.5 rounded-full bg-[#F3F4F6] text-[#6B7280]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              {kind === 'wish' && (
                <div className="flex flex-wrap gap-1.5">
                  {THICKNESS_TYPES.map((t) => {
                    const active = type === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setType(t.id)}
                        style={
                          active
                            ? { backgroundColor: t.color, color: '#FFFFFF' }
                            : { backgroundColor: t.softBg, color: t.color }
                        }
                        className="btn-press px-3 py-1.5 rounded-full text-xs font-semibold"
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              )}
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  kind === 'wish'
                    ? THICKNESS_MAP[type].wishPlaceholder
                    : TODO_KIND_MAP[kind].placeholder
                }
                className="w-full rounded-2xl bg-[#F4F5F7] px-4 py-3 text-[15px] outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                required
              />
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="补一句备注或想法（可选）"
                className="w-full rounded-2xl bg-[#F4F5F7] px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]/30"
              />
              <div className="flex items-center gap-2">
                {editing && (
                  <ConfirmDeleteButton
                    size="lg"
                    onConfirm={() => {
                      onDeleteWish(editing.id);
                      setSheetOpen(false);
                    }}
                  />
                )}
                <button
                  type="submit"
                  style={{ backgroundColor: TODO_KIND_MAP[kind].color }}
                  className="btn-press flex-1 py-3 rounded-2xl text-white text-sm font-semibold"
                >
                  {editing ? '保存' : '加入待办'}
                </button>
              </div>
            </form>
      </BottomSheet>
    </div>
  );
}
