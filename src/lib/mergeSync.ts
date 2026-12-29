import type {
  AnchorLog,
  AppStatePayload,
  LongTermAnchor,
  RealTask,
  ThicknessWish,
  TraceEntry,
} from '@shared/framework';

export interface SyncMeta {
  /** ISO timestamp of last upsert per item key */
  updatedAt: Record<string, string>;
  /** ISO timestamp of soft delete (tombstone) per item key */
  deletedAt: Record<string, string>;
}

export type SyncKind = 'task' | 'anchor' | 'log' | 'wish' | 'trace';

const META_KEY = 'life_frame_sync_meta_v1';
const TOMBSTONE_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 days

export function emptySyncMeta(): SyncMeta {
  return { updatedAt: {}, deletedAt: {} };
}

export function itemKey(kind: SyncKind, id: string): string {
  return `${kind}:${id}`;
}

export function anchorLogKey(date: string, anchorId: string): string {
  return `${date}:${anchorId}`;
}

export function loadSyncMeta(): SyncMeta {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return emptySyncMeta();
    const parsed = JSON.parse(raw) as Partial<SyncMeta>;
    return {
      updatedAt:
        parsed && typeof parsed.updatedAt === 'object' && parsed.updatedAt
          ? { ...parsed.updatedAt }
          : {},
      deletedAt:
        parsed && typeof parsed.deletedAt === 'object' && parsed.deletedAt
          ? { ...parsed.deletedAt }
          : {},
    };
  } catch {
    return emptySyncMeta();
  }
}

export function saveSyncMeta(meta: SyncMeta): SyncMeta {
  const cutoff = Date.now() - TOMBSTONE_TTL_MS;
  const prunedDeleted: Record<string, string> = {};
  for (const [k, ts] of Object.entries(meta.deletedAt)) {
    const ms = Date.parse(ts);
    if (Number.isNaN(ms) || ms >= cutoff) {
      prunedDeleted[k] = ts;
    }
  }
  const clean: SyncMeta = {
    updatedAt: meta.updatedAt,
    deletedAt: prunedDeleted,
  };
  try {
    localStorage.setItem(META_KEY, JSON.stringify(clean));
  } catch {
    // ignore quota
  }
  return clean;
}

export function recordUpsert(kind: SyncKind, id: string, at = new Date().toISOString()) {
  const meta = loadSyncMeta();
  const k = itemKey(kind, id);
  meta.updatedAt[k] = at;
  if (meta.deletedAt[k]) delete meta.deletedAt[k];
  saveSyncMeta(meta);
}

export function recordUpsertMany(
  items: Array<{ kind: SyncKind; id: string }>,
  at = new Date().toISOString(),
) {
  if (items.length === 0) return;
  const meta = loadSyncMeta();
  for (const { kind, id } of items) {
    const k = itemKey(kind, id);
    meta.updatedAt[k] = at;
    if (meta.deletedAt[k]) delete meta.deletedAt[k];
  }
  saveSyncMeta(meta);
}

export function recordDelete(kind: SyncKind, id: string, at = new Date().toISOString()) {
  const meta = loadSyncMeta();
  const k = itemKey(kind, id);
  meta.deletedAt[k] = at;
  meta.updatedAt[k] = at;
  saveSyncMeta(meta);
}

function toMs(iso?: string): number {
  if (!iso) return 0;
  const n = Date.parse(iso);
  return Number.isNaN(n) ? 0 : n;
}

function maxIso(a?: string, b?: string): string | undefined {
  if (!a) return b;
  if (!b) return a;
  return toMs(b) > toMs(a) ? b : a;
}

interface MergeCollectionResult<T> {
  items: T[];
  changedLocal: boolean;
  changedRemote: boolean;
}

function mergeCollection<T>(
  kind: SyncKind,
  localItems: T[],
  remoteItems: T[],
  getId: (item: T) => string,
  getFallbackTs: (item: T) => string | undefined,
  localMeta: SyncMeta,
  remoteMeta: SyncMeta,
  mergedMeta: SyncMeta,
): MergeCollectionResult<T> {
  const localMap = new Map<string, T>();
  const remoteMap = new Map<string, T>();
  for (const it of localItems) localMap.set(getId(it), it);
  for (const it of remoteItems) remoteMap.set(getId(it), it);

  const allIds = new Set<string>([...localMap.keys(), ...remoteMap.keys()]);
  const result: T[] = [];
  let changedLocal = false;
  let changedRemote = false;

  for (const id of allIds) {
    const key = itemKey(kind, id);
    const localItem = localMap.get(id);
    const remoteItem = remoteMap.get(id);

    const localUpd = localMeta.updatedAt[key] ?? (localItem ? getFallbackTs(localItem) : undefined);
    const remoteUpd =
      remoteMeta.updatedAt[key] ?? (remoteItem ? getFallbackTs(remoteItem) : undefined);
    const localDel = localMeta.deletedAt[key];
    const remoteDel = remoteMeta.deletedAt[key];

    const maxDel = maxIso(localDel, remoteDel);
    const maxDelMs = toMs(maxDel);
    const localUpdMs = toMs(localUpd);
    const remoteUpdMs = toMs(remoteUpd);
    const maxUpdMs = Math.max(localUpdMs, remoteUpdMs);

    // Tombstone wins when delete is at least as recent as the latest edit
    if (maxDel && maxDelMs >= maxUpdMs) {
      mergedMeta.deletedAt[key] = maxDel;
      const upd = maxIso(localUpd, remoteUpd);
      if (upd) mergedMeta.updatedAt[key] = upd;
      if (localItem) changedLocal = true;
      if (remoteItem) changedRemote = true;
      continue;
    }

    // Clear stale tombstone if resurrected by a newer edit
    if (mergedMeta.deletedAt[key]) delete mergedMeta.deletedAt[key];

    if (localItem && !remoteItem) {
      result.push(localItem);
      const upd = localUpd ?? getFallbackTs(localItem);
      if (upd) mergedMeta.updatedAt[key] = upd;
      changedRemote = true;
    } else if (!localItem && remoteItem) {
      result.push(remoteItem);
      const upd = remoteUpd ?? getFallbackTs(remoteItem);
      if (upd) mergedMeta.updatedAt[key] = upd;
      changedLocal = true;
    } else if (localItem && remoteItem) {
      if (remoteUpdMs > localUpdMs) {
        result.push(remoteItem);
        if (remoteUpd) mergedMeta.updatedAt[key] = remoteUpd;
        if (JSON.stringify(localItem) !== JSON.stringify(remoteItem)) {
          changedLocal = true;
        }
      } else {
        result.push(localItem);
        if (localUpd) mergedMeta.updatedAt[key] = localUpd;
        if (JSON.stringify(localItem) !== JSON.stringify(remoteItem)) {
          changedRemote = true;
        }
      }
    }
  }

  return { items: result, changedLocal, changedRemote };
}

export interface MergeStatesOutput {
  state: AppStatePayload;
  meta: SyncMeta;
  changedLocal: boolean;
  changedRemote: boolean;
}

export function mergeStates(
  localState: AppStatePayload,
  localMeta: SyncMeta,
  remoteState: AppStatePayload,
  remoteMeta: SyncMeta,
): MergeStatesOutput {
  const mergedMeta: SyncMeta = { updatedAt: {}, deletedAt: {} };

  const tasksRes = mergeCollection<RealTask>(
    'task',
    localState.tasks,
    remoteState.tasks,
    (t) => t.id,
    (t) => t.createdAt,
    localMeta,
    remoteMeta,
    mergedMeta,
  );

  const anchorsRes = mergeCollection<LongTermAnchor>(
    'anchor',
    localState.anchors,
    remoteState.anchors,
    (a) => a.id,
    (a) => a.createdAt,
    localMeta,
    remoteMeta,
    mergedMeta,
  );

  const logsRes = mergeCollection<AnchorLog>(
    'log',
    localState.anchorLogs,
    remoteState.anchorLogs,
    (l) => anchorLogKey(l.date, l.anchorId),
    () => undefined,
    localMeta,
    remoteMeta,
    mergedMeta,
  );

  const wishesRes = mergeCollection<ThicknessWish>(
    'wish',
    localState.wishes,
    remoteState.wishes,
    (w) => w.id,
    (w) => w.createdAt,
    localMeta,
    remoteMeta,
    mergedMeta,
  );

  const tracesRes = mergeCollection<TraceEntry>(
    'trace',
    localState.traces,
    remoteState.traces,
    (t) => t.id,
    (t) => t.createdAt,
    localMeta,
    remoteMeta,
    mergedMeta,
  );

  // Also carry forward pure tombstones (items already deleted on BOTH sides)
  for (const [k, ts] of Object.entries({ ...localMeta.deletedAt, ...remoteMeta.deletedAt })) {
    const mergedDel = maxIso(localMeta.deletedAt[k], remoteMeta.deletedAt[k]) ?? ts;
    const mergedUpd = toMs(mergedMeta.updatedAt[k]);
    if (toMs(mergedDel) >= mergedUpd) {
      mergedMeta.deletedAt[k] = mergedDel;
    }
  }

  // Settings: newest updatedAt wins
  const localSettingsMs = toMs(localState.settings?.updatedAt);
  const remoteSettingsMs = toMs(remoteState.settings?.updatedAt);
  const settings = remoteSettingsMs > localSettingsMs ? remoteState.settings : localState.settings;

  const sortedTasks = tasksRes.items.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    const diff = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    if (diff !== 0) return diff;
    return (b.createdAt ?? '').localeCompare(a.createdAt ?? '');
  });

  const sortedAnchors = anchorsRes.items.sort((a, b) => {
    const diff = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    if (diff !== 0) return diff;
    return (a.createdAt ?? '').localeCompare(b.createdAt ?? '');
  });

  const sortedWishes = wishesRes.items.sort((a, b) => {
    if (a.status !== b.status) return b.status.localeCompare(a.status);
    const diff = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    if (diff !== 0) return diff;
    return (b.createdAt ?? '').localeCompare(a.createdAt ?? '');
  });

  const sortedTraces = tracesRes.items.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    const diff = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    if (diff !== 0) return diff;
    return (b.createdAt ?? '').localeCompare(a.createdAt ?? '');
  });

  const changedLocal =
    tasksRes.changedLocal ||
    anchorsRes.changedLocal ||
    logsRes.changedLocal ||
    wishesRes.changedLocal ||
    tracesRes.changedLocal ||
    remoteSettingsMs > localSettingsMs;

  const changedRemote =
    tasksRes.changedRemote ||
    anchorsRes.changedRemote ||
    logsRes.changedRemote ||
    wishesRes.changedRemote ||
    tracesRes.changedRemote ||
    localSettingsMs > remoteSettingsMs;

  return {
    state: {
      settings,
      tasks: sortedTasks,
      anchors: sortedAnchors,
      anchorLogs: logsRes.items,
      wishes: sortedWishes,
      traces: sortedTraces,
      serverTime: new Date().toISOString(),
    },
    meta: mergedMeta,
    changedLocal,
    changedRemote,
  };
}
