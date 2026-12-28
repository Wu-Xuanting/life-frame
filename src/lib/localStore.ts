import type {
  AnchorLog,
  AppSettings,
  AppStatePayload,
  LongTermAnchor,
  RealTask,
  ThicknessWish,
  TraceEntry,
} from '@shared/framework';

const STATE_KEY = 'life_frame_cache_v3';

export const IS_STANDALONE = import.meta.env.VITE_STANDALONE === '1';

function createInitialState(): AppStatePayload {
  const now = new Date().toISOString();
  return {
    settings: {
      focusDims: ['health', 'ability', 'finance'],
      userName: '我',
      updatedAt: now,
    },
    tasks: [],
    anchors: [
      {
        id: 'an_sleep',
        title: '早睡',
        dim: 'health',
        cadence: 'daily',
        color: '#6366F1',
        active: true,
        sortOrder: 0,
        createdAt: now,
      },
      {
        id: 'an_diet',
        title: '饮食',
        dim: 'health',
        cadence: 'daily',
        color: '#10B981',
        active: true,
        sortOrder: 1,
        createdAt: now,
      },
      {
        id: 'an_move',
        title: '运动',
        dim: 'health',
        cadence: 'daily',
        color: '#2563EB',
        active: true,
        sortOrder: 2,
        createdAt: now,
      },
    ],
    anchorLogs: [],
    wishes: [],
    traces: [],
    serverTime: now,
  };
}

function readState(): AppStatePayload {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppStatePayload;
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.anchors)) {
        return {
          ...parsed,
          tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
          anchorLogs: Array.isArray(parsed.anchorLogs) ? parsed.anchorLogs : [],
          wishes: Array.isArray(parsed.wishes) ? parsed.wishes : [],
          traces: Array.isArray(parsed.traces) ? parsed.traces : [],
          serverTime: new Date().toISOString(),
        };
      }
    }
  } catch {
    // fall through to seed
  }
  const initial = createInitialState();
  writeState(initial);
  return initial;
}

function writeState(state: AppStatePayload) {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify({ ...state, serverTime: new Date().toISOString() }));
  } catch {
    // ignore quota
  }
}

export const localStore = {
  fetchState: async (): Promise<AppStatePayload> => readState(),

  updateSettings: async (patch: Partial<AppSettings>): Promise<AppSettings> => {
    const s = readState();
    const next: AppSettings = { ...s.settings, ...patch, updatedAt: new Date().toISOString() };
    writeState({ ...s, settings: next });
    return next;
  },

  createTask: async (task: RealTask): Promise<RealTask> => {
    const s = readState();
    writeState({ ...s, tasks: [task, ...s.tasks.filter((t) => t.id !== task.id)] });
    return task;
  },

  updateTask: async (id: string, patch: Partial<RealTask>) => {
    const s = readState();
    const nextTasks = s.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t));
    if (patch.date !== undefined) {
      nextTasks.sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
      });
    }
    writeState({ ...s, tasks: nextTasks });
    return { ok: true, id };
  },

  deleteTask: async (id: string) => {
    const s = readState();
    writeState({ ...s, tasks: s.tasks.filter((t) => t.id !== id) });
    return { ok: true };
  },

  createAnchor: async (anchor: LongTermAnchor): Promise<LongTermAnchor> => {
    const s = readState();
    const maxOrder = s.anchors.reduce((m, a) => Math.max(m, a.sortOrder ?? 0), -1);
    const next: LongTermAnchor = {
      ...anchor,
      sortOrder: anchor.sortOrder !== undefined ? anchor.sortOrder : maxOrder + 1,
    };
    writeState({ ...s, anchors: [...s.anchors.filter((a) => a.id !== next.id), next] });
    return next;
  },

  updateAnchor: async (id: string, patch: Partial<LongTermAnchor>) => {
    const s = readState();
    writeState({
      ...s,
      anchors: s.anchors.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    });
    return { ok: true, id };
  },

  deleteAnchor: async (id: string, hard = false) => {
    const s = readState();
    if (hard) {
      writeState({
        ...s,
        anchors: s.anchors.filter((a) => a.id !== id),
        anchorLogs: s.anchorLogs.filter((l) => l.anchorId !== id),
      });
    } else {
      writeState({
        ...s,
        anchors: s.anchors.map((a) => (a.id === id ? { ...a, active: false } : a)),
      });
    }
    return { ok: true, hard };
  },

  toggleAnchorLog: async (log: AnchorLog): Promise<AnchorLog> => {
    const s = readState();
    const rest = s.anchorLogs.filter((l) => !(l.date === log.date && l.anchorId === log.anchorId));
    writeState({ ...s, anchorLogs: [...rest, log] });
    return log;
  },

  createWish: async (wish: ThicknessWish): Promise<ThicknessWish> => {
    const s = readState();
    writeState({ ...s, wishes: [wish, ...s.wishes.filter((w) => w.id !== wish.id)] });
    return wish;
  },

  updateWish: async (id: string, patch: Partial<ThicknessWish>) => {
    const s = readState();
    writeState({
      ...s,
      wishes: s.wishes.map((w) => (w.id === id ? { ...w, ...patch } : w)),
    });
    return { ok: true, id };
  },

  deleteWish: async (id: string) => {
    const s = readState();
    writeState({ ...s, wishes: s.wishes.filter((w) => w.id !== id) });
    return { ok: true };
  },

  createTrace: async (trace: TraceEntry): Promise<TraceEntry> => {
    const s = readState();
    writeState({ ...s, traces: [trace, ...s.traces.filter((t) => t.id !== trace.id)] });
    return trace;
  },

  updateTrace: async (id: string, patch: Partial<TraceEntry>) => {
    const s = readState();
    writeState({
      ...s,
      traces: s.traces.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    });
    return { ok: true, id };
  },

  deleteTrace: async (id: string) => {
    const s = readState();
    writeState({ ...s, traces: s.traces.filter((t) => t.id !== id) });
    return { ok: true };
  },

  reorder: async (table: 'anchors' | 'tasks' | 'wishes' | 'traces', ids: string[]) => {
    const s = readState();
    const orderMap = new Map(ids.map((id, idx) => [id, idx]));
    const apply = <T extends { id: string; sortOrder?: number }>(arr: T[]) =>
      arr.map((item) =>
        orderMap.has(item.id) ? { ...item, sortOrder: orderMap.get(item.id)! } : item,
      );
    const next: AppStatePayload = { ...s };
    if (table === 'anchors') {
      next.anchors = apply(s.anchors).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    } else if (table === 'tasks') {
      next.tasks = apply(s.tasks).sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
      });
    } else if (table === 'wishes') {
      next.wishes = apply(s.wishes).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    } else {
      next.traces = apply(s.traces).sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
      });
    }
    writeState(next);
    return { ok: true };
  },

  importState: async (payload: Partial<AppStatePayload>): Promise<AppStatePayload> => {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('备份格式无效');
    }
    const cur = readState();
    const next: AppStatePayload = {
      settings: payload.settings ? { ...cur.settings, ...payload.settings } : cur.settings,
      tasks: Array.isArray(payload.tasks) ? payload.tasks : cur.tasks,
      anchors: Array.isArray(payload.anchors) ? payload.anchors : cur.anchors,
      anchorLogs: Array.isArray(payload.anchorLogs) ? payload.anchorLogs : cur.anchorLogs,
      wishes: Array.isArray(payload.wishes) ? payload.wishes : cur.wishes,
      traces: Array.isArray(payload.traces) ? payload.traces : cur.traces,
      serverTime: new Date().toISOString(),
    };
    writeState(next);
    return next;
  },
};
