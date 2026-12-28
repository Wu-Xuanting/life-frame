import { Database } from 'bun:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type {
  AnchorLog,
  AppSettings,
  AppStatePayload,
  LongTermAnchor,
  RealTask,
  ThicknessWish,
  TraceEntry,
} from '../shared/framework';

const DATA_DIR = path.resolve(process.cwd(), 'data');
mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = process.env.LIFE_FRAME_DB || path.join(DATA_DIR, 'life-frame.sqlite');

export const db = new Database(DB_PATH, { create: true });

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS kv_store (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tasks_v3 (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    title TEXT NOT NULL,
    bucket TEXT NOT NULL DEFAULT 'real',
    subcategory TEXT NOT NULL DEFAULT 'work_meaning',
    proof TEXT NOT NULL DEFAULT 'cross_off',
    done INTEGER NOT NULL DEFAULT 0,
    artifact_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS anchors (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    dim TEXT NOT NULL DEFAULT 'ability',
    cadence TEXT NOT NULL DEFAULT 'daily',
    color TEXT NOT NULL DEFAULT '#2563EB',
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS anchor_logs (
    date TEXT NOT NULL,
    anchor_id TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (date, anchor_id)
  );

  CREATE TABLE IF NOT EXISTS wishes (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'wish',
    achieved_date TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS traces (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'manual',
    tag TEXT NOT NULL DEFAULT 'daily',
    title TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    link TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_tasks_v3_date ON tasks_v3(date);
  CREATE INDEX IF NOT EXISTS idx_traces_date ON traces(date);
`);

// Safe column migrations for existing databases
function ensureColumn(table: string, col: string, defSql: string) {
  const cols = (db.query(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).map(
    (c) => c.name,
  );
  if (!cols.includes(col)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${defSql};`);
  }
}

ensureColumn('anchors', 'cadence', `TEXT NOT NULL DEFAULT 'daily'`);
ensureColumn('anchors', 'color', `TEXT NOT NULL DEFAULT '#2563EB'`);
ensureColumn('anchors', 'sort_order', `INTEGER NOT NULL DEFAULT 0`);
ensureColumn('tasks_v3', 'steps', `TEXT NOT NULL DEFAULT '[]'`);
ensureColumn('tasks_v3', 'sort_order', `INTEGER NOT NULL DEFAULT 0`);
ensureColumn('wishes', 'steps', `TEXT NOT NULL DEFAULT '[]'`);
ensureColumn('wishes', 'kind', `TEXT NOT NULL DEFAULT 'wish'`);
ensureColumn('wishes', 'bucket', `TEXT NOT NULL DEFAULT 'real'`);
ensureColumn('wishes', 'subcategory', `TEXT NOT NULL DEFAULT 'work_meaning'`);
ensureColumn('wishes', 'sort_order', `INTEGER NOT NULL DEFAULT 0`);
ensureColumn('traces', 'sort_order', `INTEGER NOT NULL DEFAULT 0`);

function parseSteps(raw: unknown): RealTask['steps'] {
  if (typeof raw !== 'string' || !raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function reorderTable(table: 'anchors' | 'tasks' | 'wishes' | 'traces', ids: string[]) {
  const realTable = table === 'tasks' ? 'tasks_v3' : table;
  const tx = db.transaction(() => {
    const stmt = db.query(`UPDATE ${realTable} SET sort_order = ? WHERE id = ?`);
    ids.forEach((id, idx) => stmt.run(idx, id));
  });
  tx();
}

function localDateKey(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const DEFAULT_SETTINGS: AppSettings = {
  focusDims: ['health', 'ability', 'finance'],
  userName: '我',
  updatedAt: new Date().toISOString(),
};

export function getSettings(): AppSettings {
  const row = db.query(`SELECT value FROM kv_store WHERE key = 'settings_v3'`).get() as
    | { value: string }
    | null;
  if (!row) return DEFAULT_SETTINGS;
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(row.value) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(next: Partial<AppSettings>): AppSettings {
  const merged: AppSettings = {
    ...getSettings(),
    ...next,
    updatedAt: new Date().toISOString(),
  };
  db.query(
    `INSERT INTO kv_store (key, value, updated_at) VALUES ('settings_v3', ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  ).run(JSON.stringify(merged), merged.updatedAt);
  return merged;
}

export function seedIfEmpty() {
  const v4Flag = db.query(`SELECT value FROM kv_store WHERE key = 'migrated_v4_anchors'`).get();
  if (v4Flag) return;

  const now = new Date().toISOString();
  const today = localDateKey(0);
  const yesterday = localDateKey(-1);
  const d2 = localDateKey(-2);

  // One-time migration: fold legacy habit_logs into unified anchors (早睡 / 饮食 / 运动)
  const insertAnchor = db.query(`
    INSERT OR IGNORE INTO anchors (id, title, dim, cadence, color, active, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const insertAnchorLog = db.query(`
    INSERT OR REPLACE INTO anchor_logs (date, anchor_id, done) VALUES (?, ?, ?)
  `);

  const defaultUnified: Array<Omit<LongTermAnchor, 'createdAt'>> = [
    { id: 'an_sleep', title: '早睡', dim: 'health', cadence: 'daily', color: '#6366F1', active: true },
    { id: 'an_diet', title: '饮食', dim: 'health', cadence: 'daily', color: '#14B8A6', active: true },
    { id: 'an_move', title: '运动', dim: 'health', cadence: 'daily', color: '#F97316', active: true },
    { id: 'an_1', title: '春招学习', dim: 'ability', cadence: 'daily', color: '#2563EB', active: true },
    { id: 'an_2', title: '赚钱项目', dim: 'finance', cadence: 'daily', color: '#059669', active: true },
  ];

  for (const a of defaultUnified) {
    insertAnchor.run(a.id, a.title, a.dim, a.cadence, a.color, a.active ? 1 : 0, now);
  }

  // Update colors for existing an_1 / an_2 if already present
  db.query(`UPDATE anchors SET color = '#2563EB' WHERE id = 'an_1'`).run();
  db.query(`UPDATE anchors SET color = '#059669' WHERE id = 'an_2'`).run();

  // Migrate legacy habit_logs table if it exists
  const hasHabitLogs = db
    .query(`SELECT name FROM sqlite_master WHERE type='table' AND name='habit_logs'`)
    .get();
  if (hasHabitLogs) {
    const oldLogs = db.query(`SELECT date, habit_id, done FROM habit_logs WHERE done = 1`).all() as Array<{
      date: string;
      habit_id: string;
      done: number;
    }>;
    for (const l of oldLogs) {
      if (l.habit_id === 'sleep_early') insertAnchorLog.run(l.date, 'an_sleep', 1);
      else if (l.habit_id === 'diet') insertAnchorLog.run(l.date, 'an_diet', 1);
      else if (l.habit_id === 'run' || l.habit_id === 'workout') {
        insertAnchorLog.run(l.date, 'an_move', 1);
      }
    }
  } else {
    // Fresh DB seed
    insertAnchorLog.run(today, 'an_diet', 1);
    insertAnchorLog.run(yesterday, 'an_sleep', 1);
    insertAnchorLog.run(yesterday, 'an_move', 1);
    insertAnchorLog.run(d2, 'an_move', 1);
    insertAnchorLog.run(today, 'an_1', 1);
  }

  // Ensure starter wishes/tasks/traces exist if completely fresh
  const v3Flag = db.query(`SELECT value FROM kv_store WHERE key = 'seeded_v3'`).get();
  if (!v3Flag) {
    db.query(
      `INSERT OR IGNORE INTO tasks_v3 (id, date, title, bucket, subcategory, proof, done, artifact_note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run('tk3_1', today, '完成商业项目首页联调', 'real', 'work_money', 'file', 0, '', now);
    db.query(
      `INSERT OR IGNORE INTO tasks_v3 (id, date, title, bucket, subcategory, proof, done, artifact_note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run('tk3_2', today, '打两把爽局放松', 'play', 'play_interest', 'cross_off', 0, '', now);

    db.query(
      `INSERT OR IGNORE INTO wishes (id, type, title, note, status, achieved_date, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run('ws_1', 'work', '剪完第一支游戏集锦发 B 站', '不用完美，先有第一支', 'wish', '', now);
    db.query(
      `INSERT OR IGNORE INTO wishes (id, type, title, note, status, achieved_date, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run('ws_2', 'explore', '去城东老巷那家评价很怪的拌面店', '顺便傍晚散步拍照', 'wish', '', now);

    db.query(
      `INSERT OR IGNORE INTO traces (id, date, source, tag, title, summary, link, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run('tr_1', today, 'real', 'work', '把「留白」做成可用 App', '统一底座，轻盈记录。', '', now);

    db.query(`INSERT OR REPLACE INTO kv_store (key, value, updated_at) VALUES ('seeded_v3', '1', ?)`).run(
      now,
    );
  }

  db.query(
    `INSERT OR REPLACE INTO kv_store (key, value, updated_at) VALUES ('migrated_v4_anchors', '1', ?)`,
  ).run(now);
}

export function getFullState(): AppStatePayload {
  const tasks = (
    db
      .query(
        `SELECT id, date, title, bucket, subcategory, proof, done, artifact_note, steps, sort_order, created_at
         FROM tasks_v3 ORDER BY date DESC, sort_order ASC, done ASC, created_at DESC`,
      )
      .all() as Array<Record<string, unknown>>
  ).map((r) => ({
    id: String(r.id),
    date: String(r.date),
    title: String(r.title),
    bucket: String(r.bucket) as RealTask['bucket'],
    subcategory: String(r.subcategory) as RealTask['subcategory'],
    proof: String(r.proof) as RealTask['proof'],
    done: Boolean(r.done),
    artifactNote: String(r.artifact_note ?? ''),
    steps: parseSteps(r.steps),
    sortOrder: Number(r.sort_order ?? 0),
    createdAt: String(r.created_at),
  }));

  const anchors = (
    db
      .query(
        `SELECT id, title, dim, cadence, color, active, sort_order, created_at
         FROM anchors ORDER BY sort_order ASC, created_at ASC, id ASC`,
      )
      .all() as Array<Record<string, unknown>>
  ).map((r) => ({
    id: String(r.id),
    title: String(r.title),
    dim: String(r.dim) as LongTermAnchor['dim'],
    cadence: (String(r.cadence ?? 'daily') === 'weekly' ? 'weekly' : 'daily') as LongTermAnchor['cadence'],
    color: String(r.color ?? '#2563EB'),
    active: Boolean(r.active),
    sortOrder: Number(r.sort_order ?? 0),
    createdAt: String(r.created_at),
  }));

  const anchorLogs: AnchorLog[] = (
    db.query(`SELECT date, anchor_id, done FROM anchor_logs`).all() as Array<Record<string, unknown>>
  ).map((r) => ({
    date: String(r.date),
    anchorId: String(r.anchor_id),
    done: Boolean(r.done),
  }));

  const wishes = (
    db
      .query(
        `SELECT id, kind, bucket, subcategory, type, title, note, status, achieved_date, steps, sort_order, created_at
         FROM wishes ORDER BY status DESC, sort_order ASC, created_at DESC`,
      )
      .all() as Array<Record<string, unknown>>
  ).map((r) => ({
    id: String(r.id),
    kind: (r.kind === 'task' || r.kind === 'project' || r.kind === 'chore'
      ? 'task'
      : 'wish') as ThicknessWish['kind'],
    bucket: (r.bucket === 'play' ? 'play' : 'real') as ThicknessWish['bucket'],
    subcategory: String(r.subcategory ?? 'work_meaning') as ThicknessWish['subcategory'],
    type: String(r.type) as ThicknessWish['type'],
    title: String(r.title),
    note: String(r.note ?? ''),
    status: String(r.status) as ThicknessWish['status'],
    achievedDate: String(r.achieved_date ?? ''),
    steps: parseSteps(r.steps),
    sortOrder: Number(r.sort_order ?? 0),
    createdAt: String(r.created_at),
  }));

  const traces = (
    db
      .query(
        `SELECT id, date, source, tag, title, summary, link, sort_order, created_at
         FROM traces ORDER BY date DESC, sort_order ASC, created_at DESC`,
      )
      .all() as Array<Record<string, unknown>>
  ).map((r) => ({
    id: String(r.id),
    date: String(r.date),
    source: String(r.source) as TraceEntry['source'],
    tag: String(r.tag) as TraceEntry['tag'],
    title: String(r.title),
    summary: String(r.summary ?? ''),
    link: String(r.link ?? ''),
    sortOrder: Number(r.sort_order ?? 0),
    createdAt: String(r.created_at),
  }));

  return {
    settings: getSettings(),
    tasks,
    anchors,
    anchorLogs,
    wishes,
    traces,
    serverTime: new Date().toISOString(),
  };
}

export function importFullState(payload: Partial<AppStatePayload>) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('备份格式无效：需要 JSON 对象');
  }
  const hasKnownKey =
    'settings' in payload ||
    'tasks' in payload ||
    'anchors' in payload ||
    'anchorLogs' in payload ||
    'wishes' in payload ||
    'traces' in payload;
  if (!hasKnownKey) {
    throw new Error('备份格式无效：未找到有效数据字段');
  }
  const tx = db.transaction(() => {
    if (payload.settings && typeof payload.settings === 'object') {
      saveSettings(payload.settings);
    }
    if (Array.isArray(payload.tasks)) {
      const valid = payload.tasks.filter(
        (t) => t && typeof t.id === 'string' && typeof t.date === 'string' && typeof t.title === 'string',
      );
      if (valid.length !== payload.tasks.length) throw new Error('备份格式无效：tasks 存在异常记录');
      db.query(`DELETE FROM tasks_v3`).run();
      const s = db.query(`
        INSERT INTO tasks_v3 (id, date, title, bucket, subcategory, proof, done, artifact_note, steps, sort_order, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const t of valid) {
        s.run(
          t.id,
          t.date,
          t.title,
          t.bucket ?? 'real',
          t.subcategory ?? 'work_meaning',
          t.proof ?? 'cross_off',
          t.done ? 1 : 0,
          t.artifactNote ?? '',
          JSON.stringify(Array.isArray(t.steps) ? t.steps : []),
          Number(t.sortOrder ?? 0),
          t.createdAt ?? new Date().toISOString(),
        );
      }
    }
    if (Array.isArray(payload.anchors)) {
      const valid = payload.anchors.filter(
        (a) => a && typeof a.id === 'string' && typeof a.title === 'string',
      );
      if (valid.length !== payload.anchors.length) throw new Error('备份格式无效：anchors 存在异常记录');
      db.query(`DELETE FROM anchors`).run();
      const s = db.query(
        `INSERT INTO anchors (id, title, dim, cadence, color, active, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const a of valid) {
        s.run(
          a.id,
          a.title,
          a.dim ?? 'health',
          a.cadence ?? 'daily',
          a.color ?? '#2563EB',
          a.active ? 1 : 0,
          Number(a.sortOrder ?? 0),
          a.createdAt ?? new Date().toISOString(),
        );
      }
    }
    if (Array.isArray(payload.anchorLogs)) {
      const valid = payload.anchorLogs.filter(
        (l) => l && typeof l.date === 'string' && typeof l.anchorId === 'string',
      );
      if (valid.length !== payload.anchorLogs.length) {
        throw new Error('备份格式无效：anchorLogs 存在异常记录');
      }
      db.query(`DELETE FROM anchor_logs`).run();
      const s = db.query(
        `INSERT OR REPLACE INTO anchor_logs (date, anchor_id, done) VALUES (?, ?, ?)`,
      );
      for (const l of valid) s.run(l.date, l.anchorId, l.done ? 1 : 0);
    }
    if (Array.isArray(payload.wishes)) {
      const valid = payload.wishes.filter(
        (w) => w && typeof w.id === 'string' && typeof w.title === 'string',
      );
      if (valid.length !== payload.wishes.length) throw new Error('备份格式无效：wishes 存在异常记录');
      db.query(`DELETE FROM wishes`).run();
      const s = db.query(`
        INSERT INTO wishes (id, kind, bucket, subcategory, type, title, note, status, achieved_date, steps, sort_order, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const w of valid) {
        s.run(
          w.id,
          w.kind === 'task' ? 'task' : 'wish',
          w.bucket === 'play' ? 'play' : 'real',
          w.subcategory ?? 'work_meaning',
          w.type ?? 'explore',
          w.title,
          w.note ?? '',
          w.status ?? 'wish',
          w.achievedDate ?? '',
          JSON.stringify(Array.isArray(w.steps) ? w.steps : []),
          Number(w.sortOrder ?? 0),
          w.createdAt ?? new Date().toISOString(),
        );
      }
    }
    if (Array.isArray(payload.traces)) {
      const valid = payload.traces.filter(
        (tr) => tr && typeof tr.id === 'string' && typeof tr.date === 'string' && typeof tr.title === 'string',
      );
      if (valid.length !== payload.traces.length) throw new Error('备份格式无效：traces 存在异常记录');
      db.query(`DELETE FROM traces`).run();
      const s = db.query(`
        INSERT INTO traces (id, date, source, tag, title, summary, link, sort_order, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const tr of valid) {
        s.run(
          tr.id,
          tr.date,
          tr.source ?? 'manual',
          tr.tag ?? 'daily',
          tr.title,
          tr.summary ?? '',
          tr.link ?? '',
          Number(tr.sortOrder ?? 0),
          tr.createdAt ?? new Date().toISOString(),
        );
      }
    }
  });
  tx();
}
