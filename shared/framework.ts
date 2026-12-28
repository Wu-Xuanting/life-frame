// 留白（Life Frame）领域真源 — 前后端共用

export type BucketId = 'real' | 'play' | 'sleep';

export type SubcategoryId =
  | 'work_meaning'
  | 'work_money'
  | 'work_anxiety'
  | 'life_health'
  | 'life_growth'
  | 'life_daily'
  | 'life_social'
  | 'play_interest'
  | 'play_love'
  | 'sleep';

export type ThicknessTypeId = 'work' | 'relation' | 'span' | 'explore' | 'immerse';

export type TodoKind = 'task' | 'wish';

export const TODO_KINDS: Array<{
  id: TodoKind;
  label: string;
  placeholder: string;
  color: string;
  softBg: string;
}> = [
  {
    id: 'wish',
    label: '想做的',
    placeholder: '写一件期待发生的事',
    color: '#C86485',
    softBg: '#FCF2F5',
  },
  {
    id: 'task',
    label: '事项',
    placeholder: '写一件以后要放进「今天」的事',
    color: '#2563EB',
    softBg: '#EFF6FF',
  },
];

export const TODO_KIND_MAP: Record<TodoKind, (typeof TODO_KINDS)[number]> = Object.fromEntries(
  TODO_KINDS.map((k) => [k.id, k]),
) as Record<TodoKind, (typeof TODO_KINDS)[number]>;

export type LongTermDimId = 'health' | 'ability' | 'finance' | 'relation' | 'record';

export type AnchorCadence = 'daily' | 'weekly';

export type RealWorkProofId = 'cross_off' | 'file' | 'image' | 'text' | 'booking';

export interface BucketMeta {
  id: BucketId;
  label: string;
  desc: string;
  color: string;
  softBg: string;
}

export const BUCKETS: Record<BucketId, BucketMeta> = {
  real: { id: 'real', label: '实事', desc: '工作、生活', color: '#2563EB', softBg: '#EFF6FF' },
  play: { id: 'play', label: '玩', desc: '兴趣、恋爱', color: '#E5B428', softBg: '#FFFBE6' },
  sleep: { id: 'sleep', label: '睡觉', desc: '守住休息底线', color: '#4F46E5', softBg: '#EEF2FF' },
};

export interface QuickTagMeta {
  bucket: BucketId;
  subcategory: SubcategoryId;
  label: string;
  color: string;
  softBg: string;
}

export const QUICK_TAGS: QuickTagMeta[] = [
  { bucket: 'real', subcategory: 'work_money', label: '赚钱', color: '#2563EB', softBg: '#EFF6FF' },
  { bucket: 'real', subcategory: 'life_growth', label: '成长', color: '#059669', softBg: '#ECFDF5' },
  { bucket: 'real', subcategory: 'life_health', label: '健康', color: '#0D9488', softBg: '#F0FDFA' },
  { bucket: 'real', subcategory: 'life_daily', label: '日常', color: '#64748B', softBg: '#F1F5F9' },
  { bucket: 'real', subcategory: 'work_meaning', label: '意义', color: '#0284C7', softBg: '#F0F9FF' },
  { bucket: 'play', subcategory: 'play_interest', label: '兴趣', color: '#E06D53', softBg: '#FDF1EE' },
  { bucket: 'play', subcategory: 'play_love', label: '恋爱', color: '#E11D48', softBg: '#FFF1F2' },
  { bucket: 'play', subcategory: 'life_social', label: '社交', color: '#7C3AED', softBg: '#F5F3FF' },
];

export const QUICK_TAG_MAP: Record<string, QuickTagMeta> = {
  ...Object.fromEntries(QUICK_TAGS.map((t) => [t.subcategory, t])),
  // Legacy fallback so older tasks tagged work_anxiety still display cleanly
  work_anxiety: {
    bucket: 'real',
    subcategory: 'life_daily',
    label: '日常',
    color: '#64748B',
    softBg: '#F1F5F9',
  },
};

export const REAL_WORK_PROOFS: Array<{ id: RealWorkProofId; label: string }> = [
  { id: 'cross_off', label: '能划掉' },
  { id: 'file', label: '出文件' },
  { id: 'image', label: '出图' },
  { id: 'text', label: '出字' },
  { id: 'booking', label: '有预约' },
];

export const PRIORITY_PRESETS: Array<{
  title: string;
  bucket: BucketId;
  proof: RealWorkProofId;
  subcategory: SubcategoryId;
}> = [
  { title: '学习（备战春招）', bucket: 'real', proof: 'text', subcategory: 'life_growth' },
  { title: '推进商业项目', bucket: 'real', proof: 'file', subcategory: 'work_money' },
  { title: '做兴趣项目', bucket: 'real', proof: 'file', subcategory: 'work_meaning' },
  { title: '真玩沉浸', bucket: 'play', proof: 'cross_off', subcategory: 'play_interest' },
  { title: '约会聊天 / 拍展示面', bucket: 'play', proof: 'image', subcategory: 'play_love' },
];

export const THICKNESS_TYPES: Array<{
  id: ThicknessTypeId;
  label: string;
  wishPlaceholder: string;
  color: string;
  softBg: string;
}> = [
  {
    id: 'work',
    label: '作品',
    wishPlaceholder: '想剪一支游戏集锦 / 做一个小工具',
    color: '#2563EB',
    softBg: '#EFF6FF',
  },
  {
    id: 'relation',
    label: '关系',
    wishPlaceholder: '想约朋友深聊 / 安排一次好约会',
    color: '#E11D48',
    softBg: '#FFF1F2',
  },
  {
    id: 'span',
    label: '跨度',
    wishPlaceholder: '想去一个没去过的城市 / 参加一场活动',
    color: '#7C3AED',
    softBg: '#F5F3FF',
  },
  {
    id: 'explore',
    label: '探索',
    wishPlaceholder: '想探一家评分很怪的小店 / 试试新东西',
    color: '#E07B39',
    softBg: '#FDF3EC',
  },
  {
    id: 'immerse',
    label: '沉浸',
    wishPlaceholder: '想一口气通关一部游戏 / 看完一本小说',
    color: '#059669',
    softBg: '#ECFDF5',
  },
];

export const THICKNESS_MAP = Object.fromEntries(THICKNESS_TYPES.map((t) => [t.id, t])) as Record<
  ThicknessTypeId,
  (typeof THICKNESS_TYPES)[number]
>;

export const TRACE_DAILY_META = {
  id: 'daily' as const,
  label: '日常实事',
  color: '#475569',
  softBg: '#F1F5F9',
};

export function getTraceTagMeta(tag: ThicknessTypeId | 'daily') {
  return tag === 'daily' ? TRACE_DAILY_META : THICKNESS_MAP[tag];
}

export function inferTraceTag(task: {
  bucket: BucketId;
  subcategory: SubcategoryId;
  proof?: RealWorkProofId;
}): ThicknessTypeId | 'daily' {
  if (task.subcategory === 'life_social' || task.subcategory === 'play_love') {
    return 'relation';
  }
  if (task.bucket === 'play') return 'explore';
  if (task.subcategory === 'work_meaning' || task.subcategory === 'work_money') {
    return 'work';
  }
  return 'daily';
}

export const LONG_TERM_DIMS: Array<{ id: LongTermDimId; label: string }> = [
  { id: 'health', label: '健康' },
  { id: 'ability', label: '能力' },
  { id: 'finance', label: '财务' },
  { id: 'relation', label: '关系' },
  { id: 'record', label: '记录' },
];

export const ANCHOR_COLORS: Array<{ id: string; hex: string; softBg: string }> = [
  { id: 'indigo', hex: '#6366F1', softBg: '#EEF2FF' },
  { id: 'teal', hex: '#14B8A6', softBg: '#F0FDFA' },
  { id: 'orange', hex: '#E5B428', softBg: '#FFFBE6' },
  { id: 'blue', hex: '#2563EB', softBg: '#EFF6FF' },
  { id: 'emerald', hex: '#059669', softBg: '#ECFDF5' },
  { id: 'rose', hex: '#E11D48', softBg: '#FFF1F2' },
  { id: 'violet', hex: '#7C3AED', softBg: '#F5F3FF' },
];

export function getAnchorSoftBg(color: string): string {
  return ANCHOR_COLORS.find((c) => c.hex.toLowerCase() === color.toLowerCase())?.softBg ?? '#F3F4F6';
}

export interface StepItem {
  id: string;
  title: string;
  done: boolean;
}

export interface RealTask {
  id: string;
  date: string;
  title: string;
  bucket: BucketId;
  subcategory: SubcategoryId;
  proof: RealWorkProofId;
  done: boolean;
  artifactNote: string;
  steps?: StepItem[];
  sortOrder?: number;
  createdAt: string;
}

export interface LongTermAnchor {
  id: string;
  title: string;
  dim: LongTermDimId;
  cadence: AnchorCadence;
  color: string;
  active: boolean;
  sortOrder?: number;
  createdAt: string;
}

export interface AnchorLog {
  date: string;
  anchorId: string;
  done: boolean;
}

export interface ThicknessWish {
  id: string;
  kind?: TodoKind;
  bucket?: BucketId;
  subcategory?: SubcategoryId;
  type: ThicknessTypeId;
  title: string;
  note: string;
  status: 'wish' | 'achieved';
  achievedDate: string;
  steps?: StepItem[];
  sortOrder?: number;
  createdAt: string;
}

export interface TraceEntry {
  id: string;
  date: string;
  source: 'real' | 'thickness' | 'manual';
  tag: ThicknessTypeId | 'daily';
  title: string;
  summary: string;
  link: string;
  sortOrder?: number;
  createdAt: string;
}

export interface AppSettings {
  focusDims: LongTermDimId[];
  userName: string;
  updatedAt: string;
}

export interface AppStatePayload {
  settings: AppSettings;
  tasks: RealTask[];
  anchors: LongTermAnchor[];
  anchorLogs: AnchorLog[];
  wishes: ThicknessWish[];
  traces: TraceEntry[];
  serverTime: string;
}
