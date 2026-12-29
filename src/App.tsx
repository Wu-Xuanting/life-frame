import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, ListTodo, Sparkles } from 'lucide-react';
import type {
  AppStatePayload,
  LongTermAnchor,
  RealTask,
  ThicknessWish,
  TraceEntry,
} from '@shared/framework';
import {
  api,
  clearPendingOps,
  enqueuePendingOp,
  flushPendingOps,
  loadCachedState,
  saveCachedState,
} from '@/lib/api';
import {
  isCloudConfigured,
  loadCloudConfig,
  markLocalModified,
  smartAutoSync,
} from '@/lib/cloudSync';
import {
  anchorLogKey,
  recordDelete,
  recordUpsert,
  recordUpsertMany,
} from '@/lib/mergeSync';
import { todayKey, uid } from '@/lib/dates';
import { TodayView } from '@/components/TodayView';
import { ThicknessView } from '@/components/ThicknessView';
import { TraceView } from '@/components/TraceView';

type TabId = 'today' | 'thickness' | 'trace';

const NAV_ITEMS: Array<{ id: TabId; label: string; icon: typeof CheckCircle2 }> = [
  { id: 'today', label: '今天', icon: CheckCircle2 },
  { id: 'thickness', label: '待办', icon: ListTodo },
  { id: 'trace', label: '厚度', icon: Sparkles },
];

const EMPTY_STATE: AppStatePayload = {
  settings: {
    focusDims: ['health', 'ability', 'finance'],
    userName: '我',
    updatedAt: new Date().toISOString(),
  },
  tasks: [],
  anchors: [],
  anchorLogs: [],
  wishes: [],
  traces: [],
  serverTime: new Date().toISOString(),
};

interface ToastState {
  msg: string;
  undoLabel?: string;
  onUndo?: () => void;
}

export function App() {
  const [tab, setTab] = useState<TabId>('today');
  const [today, setToday] = useState<string>(() => todayKey());
  const [state, setState] = useState<AppStatePayload>(() => loadCachedState() ?? EMPTY_STATE);
  const [syncStatus, setSyncStatus] = useState<'synced' | 'syncing' | 'offline'>('syncing');
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const stateRef = useRef<AppStatePayload>(state);
  stateRef.current = state;
  const autoSyncTimerRef = useRef<number | null>(null);
  const autoSyncInFlightRef = useRef(false);

  const runCloudAutoSync = useCallback(async () => {
    const cfg = loadCloudConfig();
    if (!isCloudConfigured(cfg) || autoSyncInFlightRef.current) return;
    autoSyncInFlightRef.current = true;
    setSyncStatus('syncing');
    try {
      const res = await smartAutoSync(stateRef.current, cfg);
      if (res.changedLocal) {
        const merged = await api.importState(res.state);
        clearPendingOps();
        setState(merged);
        saveCachedState(merged);
      }
      setSyncStatus('synced');
    } catch {
      setSyncStatus('offline');
    } finally {
      autoSyncInFlightRef.current = false;
    }
  }, []);

  const scheduleCloudAutoSync = useCallback(() => {
    if (!isCloudConfigured(loadCloudConfig())) return;
    if (autoSyncTimerRef.current !== null) {
      window.clearTimeout(autoSyncTimerRef.current);
    }
    autoSyncTimerRef.current = window.setTimeout(() => {
      autoSyncTimerRef.current = null;
      void runCloudAutoSync();
    }, 2500);
  }, [runCloudAutoSync]);

  useEffect(() => {
    const checkDate = () => {
      const next = todayKey();
      setToday((prev) => (prev === next ? prev : next));
    };
    const timer = window.setInterval(checkDate, 60_000);
    window.addEventListener('visibilitychange', checkDate);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('visibilitychange', checkDate);
    };
  }, []);

  const showToast = useCallback((msg: string, undo?: { label: string; action: () => void }) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ msg, undoLabel: undo?.label, onUndo: undo?.action });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, undo ? 4000 : 2000);
  }, []);

  const updateLocal = useCallback((updater: (prev: AppStatePayload) => AppStatePayload) => {
    setState((prev) => {
      const next = updater(prev);
      saveCachedState(next);
      return next;
    });
    markLocalModified();
  }, []);

  const syncFromServer = useCallback(async () => {
    setSyncStatus('syncing');
    try {
      const flushed = await flushPendingOps();
      if (!flushed) {
        setSyncStatus('offline');
        return;
      }
      const remote = await api.fetchState();
      setState(remote);
      saveCachedState(remote);
      setSyncStatus('synced');
    } catch {
      setSyncStatus('offline');
    }
  }, []);

  useEffect(() => {
    void syncFromServer().then(() => void runCloudAutoSync());
    const onOnline = () => void syncFromServer().then(() => void runCloudAutoSync());
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        void runCloudAutoSync();
      }
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [syncFromServer, runCloudAutoSync]);

  const mutateWithQueue = useCallback(
    async (
      op: { method: 'POST' | 'PUT' | 'DELETE'; url: string; body?: unknown },
      fn: () => Promise<unknown>,
    ) => {
      try {
        await fn();
        setSyncStatus('synced');
      } catch {
        enqueuePendingOp(op);
        setSyncStatus('offline');
      }
    },
    [],
  );

  const handleAddTask = async (task: RealTask) => {
    recordUpsert('task', task.id);
    updateLocal((prev) => ({ ...prev, tasks: [task, ...prev.tasks] }));
    showToast(task.bucket === 'play' ? '已加入今天（玩）' : '已加入今天');
    scheduleCloudAutoSync();
    await mutateWithQueue({ method: 'POST', url: '/api/tasks', body: task }, () =>
      api.createTask(task),
    );
  };

  const handleUpdateTask = async (id: string, patch: Partial<RealTask>) => {
    recordUpsert('task', id);
    updateLocal((prev) => {
      const nextTasks = prev.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t));
      if (patch.date !== undefined) {
        nextTasks.sort((a, b) => {
          if (a.date !== b.date) return b.date.localeCompare(a.date);
          return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
        });
      }
      return { ...prev, tasks: nextTasks };
    });
    scheduleCloudAutoSync();
    await mutateWithQueue({ method: 'PUT', url: `/api/tasks/${id}`, body: patch }, () =>
      api.updateTask(id, patch),
    );
  };

  const handleDeleteTask = async (id: string) => {
    recordDelete('task', id);
    updateLocal((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== id) }));
    scheduleCloudAutoSync();
    await mutateWithQueue({ method: 'DELETE', url: `/api/tasks/${id}` }, () =>
      api.deleteTask(id),
    );
  };

  const handleToggleAnchor = async (date: string, anchorId: string, done: boolean) => {
    recordUpsert('log', anchorLogKey(date, anchorId));
    updateLocal((prev) => {
      const rest = prev.anchorLogs.filter((l) => !(l.date === date && l.anchorId === anchorId));
      return { ...prev, anchorLogs: [...rest, { date, anchorId, done }] };
    });
    scheduleCloudAutoSync();
    const log = { date, anchorId, done };
    await mutateWithQueue({ method: 'PUT', url: '/api/anchor-logs', body: log }, () =>
      api.toggleAnchorLog(log),
    );
  };

  const handleSaveAnchor = async (anchor: LongTermAnchor, isEdit: boolean) => {
    recordUpsert('anchor', anchor.id);
    updateLocal((prev) => ({
      ...prev,
      anchors: isEdit
        ? prev.anchors.map((a) => (a.id === anchor.id ? anchor : a))
        : [...prev.anchors, anchor],
    }));
    showToast(isEdit ? '已更新底座' : '已加入底座');
    scheduleCloudAutoSync();
    await mutateWithQueue(
      isEdit
        ? { method: 'PUT', url: `/api/anchors/${anchor.id}`, body: anchor }
        : { method: 'POST', url: '/api/anchors', body: anchor },
      () => (isEdit ? api.updateAnchor(anchor.id, anchor) : api.createAnchor(anchor)),
    );
  };

  const handleRestoreAnchor = useCallback(
    async (id: string) => {
      recordUpsert('anchor', id);
      updateLocal((prev) => ({
        ...prev,
        anchors: prev.anchors.map((a) => (a.id === id ? { ...a, active: true } : a)),
      }));
      showToast('已恢复到底座');
      scheduleCloudAutoSync();
      await mutateWithQueue(
        { method: 'PUT', url: `/api/anchors/${id}`, body: { active: true } },
        () => api.updateAnchor(id, { active: true }),
      );
    },
    [mutateWithQueue, scheduleCloudAutoSync, showToast, updateLocal],
  );

  const handleArchiveAnchor = async (id: string) => {
    recordUpsert('anchor', id);
    updateLocal((prev) => ({
      ...prev,
      anchors: prev.anchors.map((a) => (a.id === id ? { ...a, active: false } : a)),
    }));
    showToast('已移出底座（历史已保留）', {
      label: '撤销',
      action: () => void handleRestoreAnchor(id),
    });
    scheduleCloudAutoSync();
    await mutateWithQueue({ method: 'DELETE', url: `/api/anchors/${id}` }, () =>
      api.deleteAnchor(id, false),
    );
  };

  const handleHardDeleteAnchor = async (id: string) => {
    recordDelete('anchor', id);
    updateLocal((prev) => ({
      ...prev,
      anchors: prev.anchors.filter((a) => a.id !== id),
      anchorLogs: prev.anchorLogs.filter((l) => l.anchorId !== id),
    }));
    showToast('已彻底删除');
    scheduleCloudAutoSync();
    await mutateWithQueue({ method: 'DELETE', url: `/api/anchors/${id}?hard=1` }, () =>
      api.deleteAnchor(id, true),
    );
  };

  const handleSaveTaskToTrace = async (
    task: RealTask,
    override?: { tag: TraceEntry['tag']; title: string; summary: string },
  ) => {
    const tag: TraceEntry['tag'] = override?.tag ?? 'daily';
    const trace: TraceEntry = {
      id: uid('tr'),
      date: task.date,
      source: 'real',
      tag,
      title: (override?.title ?? task.title).trim() || task.title,
      summary: (override?.summary ?? '').trim(),
      link: '',
      createdAt: new Date().toISOString(),
    };
    recordUpsert('trace', trace.id);
    updateLocal((prev) => ({ ...prev, traces: [trace, ...prev.traces] }));
    showToast(tag === 'daily' ? '已记入日常' : '已记入厚度');
    scheduleCloudAutoSync();
    await mutateWithQueue({ method: 'POST', url: '/api/traces', body: trace }, () =>
      api.createTrace(trace),
    );
  };

  const handleSaveWish = async (wish: ThicknessWish, isEdit: boolean) => {
    recordUpsert('wish', wish.id);
    updateLocal((prev) => ({
      ...prev,
      wishes: isEdit ? prev.wishes.map((w) => (w.id === wish.id ? wish : w)) : [wish, ...prev.wishes],
    }));
    showToast(isEdit ? '已保存' : '已加入待办');
    scheduleCloudAutoSync();
    await mutateWithQueue(
      isEdit
        ? { method: 'PUT', url: `/api/wishes/${wish.id}`, body: wish }
        : { method: 'POST', url: '/api/wishes', body: wish },
      () => (isEdit ? api.updateWish(wish.id, wish) : api.createWish(wish)),
    );
  };

  const handleMoveWishToToday = async (wish: ThicknessWish) => {
    const task: RealTask = {
      id: uid('tk'),
      date: today,
      title: wish.title,
      bucket: wish.bucket ?? 'real',
      subcategory: wish.subcategory ?? (wish.bucket === 'play' ? 'play_interest' : 'work_meaning'),
      proof: 'cross_off',
      done: false,
      artifactNote: wish.note ?? '',
      steps: wish.steps ?? [],
      createdAt: new Date().toISOString(),
    };
    recordUpsert('task', task.id);
    recordDelete('wish', wish.id);
    updateLocal((prev) => ({
      ...prev,
      tasks: [task, ...prev.tasks],
      wishes: prev.wishes.filter((w) => w.id !== wish.id),
    }));
    showToast('已加入今日安排', {
      label: '撤销',
      action: () => {
        recordDelete('task', task.id);
        recordUpsert('wish', wish.id);
        updateLocal((prev) => ({
          ...prev,
          tasks: prev.tasks.filter((t) => t.id !== task.id),
          wishes: [wish, ...prev.wishes],
        }));
        scheduleCloudAutoSync();
        void Promise.all([
          mutateWithQueue({ method: 'DELETE', url: `/api/tasks/${task.id}` }, () =>
            api.deleteTask(task.id),
          ),
          mutateWithQueue({ method: 'POST', url: '/api/wishes', body: wish }, () =>
            api.createWish(wish),
          ),
        ]);
      },
    });
    await Promise.all([
      mutateWithQueue({ method: 'POST', url: '/api/tasks', body: task }, () =>
        api.createTask(task),
      ),
      mutateWithQueue({ method: 'DELETE', url: `/api/wishes/${wish.id}` }, () =>
        api.deleteWish(wish.id),
      ),
    ]);
  };

  const handleAchieveWish = async (wish: ThicknessWish) => {
    const updated: ThicknessWish = { ...wish, status: 'achieved', achievedDate: today };
    const trace: TraceEntry = {
      id: uid('tr'),
      date: today,
      source: 'thickness',
      tag: wish.type,
      title: wish.title,
      summary: wish.note,
      link: '',
      createdAt: new Date().toISOString(),
    };

    recordUpsert('wish', wish.id);
    recordUpsert('trace', trace.id);
    updateLocal((prev) => ({
      ...prev,
      wishes: prev.wishes.map((w) => (w.id === wish.id ? updated : w)),
      traces: [trace, ...prev.traces],
    }));

    showToast('实现了，已记入厚度', {
      label: '撤销',
      action: () => {
        recordUpsert('wish', wish.id);
        recordDelete('trace', trace.id);
        updateLocal((prev) => ({
          ...prev,
          wishes: prev.wishes.map((w) =>
            w.id === wish.id ? { ...w, status: 'wish', achievedDate: '' } : w,
          ),
          traces: prev.traces.filter((t) => t.id !== trace.id),
        }));
        scheduleCloudAutoSync();
        void Promise.all([
          mutateWithQueue(
            { method: 'PUT', url: `/api/wishes/${wish.id}`, body: { status: 'wish', achievedDate: '' } },
            () => api.updateWish(wish.id, { status: 'wish', achievedDate: '' }),
          ),
          mutateWithQueue({ method: 'DELETE', url: `/api/traces/${trace.id}` }, () =>
            api.deleteTrace(trace.id),
          ),
        ]);
      },
    });

    await Promise.all([
      mutateWithQueue(
        {
          method: 'PUT',
          url: `/api/wishes/${wish.id}`,
          body: { status: 'achieved', achievedDate: today },
        },
        () => api.updateWish(wish.id, { status: 'achieved', achievedDate: today }),
      ),
      mutateWithQueue({ method: 'POST', url: '/api/traces', body: trace }, () =>
        api.createTrace(trace),
      ),
    ]);
  };

  const handleDeleteWish = async (id: string) => {
    recordDelete('wish', id);
    updateLocal((prev) => ({ ...prev, wishes: prev.wishes.filter((w) => w.id !== id) }));
    showToast('已删除');
    scheduleCloudAutoSync();
    await mutateWithQueue({ method: 'DELETE', url: `/api/wishes/${id}` }, () =>
      api.deleteWish(id),
    );
  };

  const handleSaveTrace = async (trace: TraceEntry, isEdit: boolean) => {
    recordUpsert('trace', trace.id);
    updateLocal((prev) => ({
      ...prev,
      traces: isEdit
        ? prev.traces.map((t) => (t.id === trace.id ? trace : t))
        : [trace, ...prev.traces],
    }));
    showToast(isEdit ? '已保存' : '已留痕');
    scheduleCloudAutoSync();
    await mutateWithQueue(
      isEdit
        ? { method: 'PUT', url: `/api/traces/${trace.id}`, body: trace }
        : { method: 'POST', url: '/api/traces', body: trace },
      () => (isEdit ? api.updateTrace(trace.id, trace) : api.createTrace(trace)),
    );
  };

  const handleDeleteTrace = async (id: string) => {
    recordDelete('trace', id);
    updateLocal((prev) => ({ ...prev, traces: prev.traces.filter((t) => t.id !== id) }));
    showToast('已删除');
    scheduleCloudAutoSync();
    await mutateWithQueue({ method: 'DELETE', url: `/api/traces/${id}` }, () =>
      api.deleteTrace(id),
    );
  };

  const handleReorder = useCallback(
    async (table: 'anchors' | 'tasks' | 'wishes' | 'traces', ids: string[]) => {
      const kindMap = {
        anchors: 'anchor',
        tasks: 'task',
        wishes: 'wish',
        traces: 'trace',
      } as const;
      recordUpsertMany(ids.map((id) => ({ kind: kindMap[table], id })));
      const orderMap = new Map(ids.map((id, idx) => [id, idx]));
      updateLocal((prev) => {
        const sortArr = <T extends { id: string; sortOrder?: number }>(arr: T[]) =>
          arr.map((item) =>
            orderMap.has(item.id) ? { ...item, sortOrder: orderMap.get(item.id)! } : item,
          );
        if (table === 'anchors') {
          return {
            ...prev,
            anchors: sortArr(prev.anchors).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
          };
        }
        if (table === 'tasks') {
          return {
            ...prev,
            tasks: sortArr(prev.tasks).sort((a, b) => {
              if (a.date !== b.date) return b.date.localeCompare(a.date);
              return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
            }),
          };
        }
        if (table === 'wishes') {
          return {
            ...prev,
            wishes: sortArr(prev.wishes).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
          };
        }
        return {
          ...prev,
          traces: sortArr(prev.traces).sort((a, b) => {
            if (a.date !== b.date) return b.date.localeCompare(a.date);
            return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
          }),
        };
      });
      scheduleCloudAutoSync();
      await mutateWithQueue(
        { method: 'POST', url: '/api/reorder', body: { table, ids } },
        () => api.reorder(table, ids),
      );
    },
    [mutateWithQueue, scheduleCloudAutoSync, updateLocal],
  );

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `life-frame-backup-${today}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('已导出');
  };

  const handleImportJson = async (payload: Partial<AppStatePayload>) => {
    try {
      const merged = await api.importState(payload);
      clearPendingOps();
      setState(merged);
      saveCachedState(merged);
      setSyncStatus('synced');
      showToast('已恢复并同步');
    } catch {
      setSyncStatus('offline');
      showToast('导入失败，请确认服务已启动');
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F5F7] text-[#111827]">
      <main className="w-full max-w-md mx-auto px-4 pt-4 pb-28">
        <div key={tab} className="anim-page">
          {tab === 'today' && (
          <TodayView
            today={today}
            tasks={state.tasks}
            anchors={state.anchors}
            anchorLogs={state.anchorLogs}
            onAddTask={handleAddTask}
            onUpdateTask={handleUpdateTask}
            onDeleteTask={handleDeleteTask}
            onToggleAnchor={handleToggleAnchor}
            onSaveAnchor={handleSaveAnchor}
            onArchiveAnchor={handleArchiveAnchor}
            onSaveTaskToTrace={handleSaveTaskToTrace}
            onNotify={showToast}
            onReorderAnchors={(ids) => void handleReorder('anchors', ids)}
            onReorderTasks={(ids) => void handleReorder('tasks', ids)}
          />
        )}

        {tab === 'thickness' && (
          <ThicknessView
            today={today}
            wishes={state.wishes}
            onSaveWish={handleSaveWish}
            onAchieveWish={handleAchieveWish}
            onMoveToToday={handleMoveWishToToday}
            onDeleteWish={handleDeleteWish}
            onReorderWishes={(ids) => void handleReorder('wishes', ids)}
          />
        )}

        {tab === 'trace' && (
          <TraceView
            today={today}
            tasks={state.tasks}
            anchors={state.anchors}
            anchorLogs={state.anchorLogs}
            traces={state.traces}
            syncStatus={syncStatus}
            onAddTask={(task) => void handleAddTask(task)}
            onUpdateTask={(id, patch) => {
              void handleUpdateTask(id, patch);
              showToast('已保存');
            }}
            onToggleTask={(task) => void handleUpdateTask(task.id, { done: !task.done })}
            onDeleteTask={(id) => void handleDeleteTask(id)}
            onToggleAnchor={handleToggleAnchor}
            onRestoreAnchor={handleRestoreAnchor}
            onHardDeleteAnchor={handleHardDeleteAnchor}
            onSaveTrace={handleSaveTrace}
            onDeleteTrace={handleDeleteTrace}
            onSaveTaskToTrace={handleSaveTaskToTrace}
            onReorderAnchors={(ids) => void handleReorder('anchors', ids)}
            onReorderTasks={(ids) => void handleReorder('tasks', ids)}
            onReorderTraces={(ids) => void handleReorder('traces', ids)}
            onSyncNow={() => void syncFromServer()}
            onExportJson={handleExportJson}
            onImportJson={handleImportJson}
            fullState={state}
            onToast={showToast}
          />
        )}
        </div>
      </main>

      <div className="fixed bottom-4 inset-x-0 z-40 flex justify-center px-4 pointer-events-none safe-bottom">
        <nav className="pointer-events-auto relative w-full max-w-[320px] bg-white/95 backdrop-blur-md rounded-full shadow-[0_8px_28px_rgba(17,24,39,0.12)] p-1.5">
          <div className="relative grid grid-cols-3">
            {/* Sliding active pill indicator */}
            <span
              aria-hidden="true"
              className="anim-pill-track absolute inset-y-0 left-0 w-1/3 rounded-full bg-[#111827] shadow-sm"
              style={{
                transform: `translateX(${NAV_ITEMS.findIndex((i) => i.id === tab) * 100}%)`,
              }}
            />
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`relative z-10 flex flex-col items-center justify-center py-2 rounded-full transition-colors duration-200 ${
                    active ? 'text-white' : 'text-[#6B7280] hover:text-[#111827]'
                  }`}
                >
                  <Icon className="w-4 h-4" strokeWidth={active ? 2.4 : 2} />
                  <span className="text-[11px] font-semibold mt-0.5 leading-none">{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {toast && (
        <div className="anim-toast fixed bottom-24 left-1/2 z-50 w-max max-w-[calc(100vw-2rem)] px-4 py-2.5 rounded-full bg-[#111827] text-white text-xs font-semibold shadow-lg flex items-center gap-3 whitespace-nowrap">
          <span className="truncate">{toast.msg}</span>
          {toast.onUndo && toast.undoLabel && (
            <button
              type="button"
              onClick={() => {
                toast.onUndo?.();
                setToast(null);
              }}
              className="text-[#93C5FD] hover:underline shrink-0 whitespace-nowrap"
            >
              {toast.undoLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
export default App;
