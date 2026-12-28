import type {
  AnchorLog,
  AppSettings,
  AppStatePayload,
  LongTermAnchor,
  RealTask,
  ThicknessWish,
  TraceEntry,
} from '@shared/framework';
import { IS_STANDALONE, localStore } from '@/lib/localStore';

const CACHE_KEY = 'life_frame_cache_v3';
const QUEUE_KEY = 'life_frame_pending_ops_v3';

export interface PendingOp {
  id: string;
  method: 'POST' | 'PUT' | 'DELETE';
  url: string;
  body?: unknown;
  createdAt: string;
}

export function loadCachedState(): AppStatePayload | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as AppStatePayload) : null;
  } catch {
    return null;
  }
}

export function saveCachedState(state: AppStatePayload) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota
  }
}

export function loadPendingOps(): PendingOp[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as PendingOp[]) : [];
  } catch {
    return [];
  }
}

function savePendingOps(ops: PendingOp[]) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(ops));
  } catch {
    // ignore quota
  }
}

export function clearPendingOps() {
  savePendingOps([]);
}

export function enqueuePendingOp(op: Omit<PendingOp, 'id' | 'createdAt'>) {
  const list = loadPendingOps();
  list.push({
    ...op,
    id: `op_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
  });
  savePendingOps(list);
}

export async function flushPendingOps(): Promise<boolean> {
  if (IS_STANDALONE) return true;
  const ops = loadPendingOps();
  if (ops.length === 0) return true;
  const remaining: PendingOp[] = [];
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    try {
      const res = await fetch(op.url, {
        method: op.method,
        headers: { 'Content-Type': 'application/json' },
        body: op.body !== undefined ? JSON.stringify(op.body) : undefined,
      });
      if (!res.ok && res.status >= 500) {
        remaining.push(...ops.slice(i));
        break;
      }
    } catch {
      remaining.push(...ops.slice(i));
      break;
    }
  }
  savePendingOps(remaining);
  return remaining.length === 0;
}

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`API ${res.status}: ${url}`);
  return (await res.json()) as T;
}

export const api = IS_STANDALONE
  ? localStore
  : {
      fetchState: () => req<AppStatePayload>('/api/state'),
      updateSettings: (settings: Partial<AppSettings>) =>
        req<AppSettings>('/api/settings', { method: 'PUT', body: JSON.stringify(settings) }),
      createTask: (task: RealTask) =>
        req<RealTask>('/api/tasks', { method: 'POST', body: JSON.stringify(task) }),
      updateTask: (id: string, patch: Partial<RealTask>) =>
        req(`/api/tasks/${id}`, { method: 'PUT', body: JSON.stringify(patch) }),
      deleteTask: (id: string) => req(`/api/tasks/${id}`, { method: 'DELETE' }),
      createAnchor: (anchor: LongTermAnchor) =>
        req<LongTermAnchor>('/api/anchors', { method: 'POST', body: JSON.stringify(anchor) }),
      updateAnchor: (id: string, patch: Partial<LongTermAnchor>) =>
        req(`/api/anchors/${id}`, { method: 'PUT', body: JSON.stringify(patch) }),
      deleteAnchor: (id: string, hard = false) =>
        req(`/api/anchors/${id}${hard ? '?hard=1' : ''}`, { method: 'DELETE' }),
      toggleAnchorLog: (log: AnchorLog) =>
        req<AnchorLog>('/api/anchor-logs', { method: 'PUT', body: JSON.stringify(log) }),
      createWish: (wish: ThicknessWish) =>
        req<ThicknessWish>('/api/wishes', { method: 'POST', body: JSON.stringify(wish) }),
      updateWish: (id: string, patch: Partial<ThicknessWish>) =>
        req(`/api/wishes/${id}`, { method: 'PUT', body: JSON.stringify(patch) }),
      deleteWish: (id: string) => req(`/api/wishes/${id}`, { method: 'DELETE' }),
      createTrace: (trace: TraceEntry) =>
        req<TraceEntry>('/api/traces', { method: 'POST', body: JSON.stringify(trace) }),
      updateTrace: (id: string, patch: Partial<TraceEntry>) =>
        req(`/api/traces/${id}`, { method: 'PUT', body: JSON.stringify(patch) }),
      deleteTrace: (id: string) => req(`/api/traces/${id}`, { method: 'DELETE' }),
      reorder: (table: 'anchors' | 'tasks' | 'wishes' | 'traces', ids: string[]) =>
        req('/api/reorder', { method: 'POST', body: JSON.stringify({ table, ids }) }),
      importState: (payload: Partial<AppStatePayload>) =>
        req<AppStatePayload>('/api/import', { method: 'POST', body: JSON.stringify(payload) }),
    };
