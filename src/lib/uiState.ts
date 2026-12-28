// Lightweight persistent UI prefs (collapse states & filters) so switching tabs or reloading never resets them.
const UI_PREFS_KEY = 'life_frame_ui_prefs_v1';

export type TimeRangeFilter = '7d' | '30d' | 'all';

export interface UiPrefs {
  showAchievedWishes: boolean;
  showMonthlyBaseArchive: boolean;
  showArchivedAnchors: boolean;
  expandedBaseMonth: string | null;
  collapsedRecordMonths: string[];
  expandedTaskMonths: string[];
  recordRange: TimeRangeFilter;
  taskRange: TimeRangeFilter;
  baseRange: 7 | 30;
  traceSubTab: 'records' | 'tasks' | 'base';
}

const DEFAULT_PREFS: UiPrefs = {
  showAchievedWishes: false,
  showMonthlyBaseArchive: false,
  showArchivedAnchors: false,
  expandedBaseMonth: null,
  collapsedRecordMonths: [],
  expandedTaskMonths: [],
  recordRange: '7d',
  taskRange: '7d',
  baseRange: 7,
  traceSubTab: 'records',
};

export function loadUiPrefs(): UiPrefs {
  try {
    const raw = localStorage.getItem(UI_PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    return { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<UiPrefs>) };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveUiPrefs(patch: Partial<UiPrefs>) {
  try {
    const next = { ...loadUiPrefs(), ...patch };
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}
