import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { existsSync, readFileSync, statSync } from 'node:fs';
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
import { db, getFullState, importFullState, reorderTable, saveSettings, seedIfEmpty } from './db';

seedIfEmpty();

const app = new Hono();
app.use('/api/*', cors());

app.get('/api/health', (c) =>
  c.json({ ok: true, service: 'life-frame-v3', serverTime: new Date().toISOString() }),
);

app.get('/api/state', (c) => c.json(getFullState()));

app.put('/api/settings', async (c) => {
  const body = (await c.req.json()) as Partial<AppSettings>;
  return c.json(saveSettings(body));
});

// Tasks (临时实事)
app.post('/api/tasks', async (c) => {
  const t = (await c.req.json()) as RealTask;
  const id = t.id || `tk_${crypto.randomUUID().slice(0, 8)}`;
  const createdAt = t.createdAt || new Date().toISOString();
  db.query(`
    INSERT INTO tasks_v3 (id, date, title, bucket, subcategory, proof, done, artifact_note, steps, sort_order, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    t.date,
    t.title.trim(),
    t.bucket ?? 'real',
    t.subcategory ?? 'work_meaning',
    t.proof ?? 'cross_off',
    t.done ? 1 : 0,
    t.artifactNote ?? '',
    JSON.stringify(t.steps ?? []),
    Number(t.sortOrder ?? 0),
    createdAt,
  );
  return c.json({ ...t, id, createdAt }, 201);
});

app.put('/api/tasks/:id', async (c) => {
  const id = c.req.param('id');
  const t = (await c.req.json()) as Partial<RealTask>;
  db.query(`
    UPDATE tasks_v3
    SET date = COALESCE(?, date),
        title = COALESCE(?, title),
        bucket = COALESCE(?, bucket),
        subcategory = COALESCE(?, subcategory),
        proof = COALESCE(?, proof),
        done = COALESCE(?, done),
        artifact_note = COALESCE(?, artifact_note),
        steps = COALESCE(?, steps),
        sort_order = COALESCE(?, sort_order)
    WHERE id = ?
  `).run(
    t.date ?? null,
    t.title !== undefined ? t.title.trim() : null,
    t.bucket ?? null,
    t.subcategory ?? null,
    t.proof ?? null,
    t.done !== undefined ? (t.done ? 1 : 0) : null,
    t.artifactNote ?? null,
    t.steps !== undefined ? JSON.stringify(t.steps) : null,
    t.sortOrder !== undefined ? Number(t.sortOrder) : null,
    id,
  );
  return c.json({ ok: true, id });
});

app.delete('/api/tasks/:id', (c) => {
  db.query(`DELETE FROM tasks_v3 WHERE id = ?`).run(c.req.param('id'));
  return c.json({ ok: true });
});

// Long-term anchors (统一底座：所有项完全平等，支持 daily / weekly + 自定义颜色与维度)
app.post('/api/anchors', async (c) => {
  const a = (await c.req.json()) as LongTermAnchor;
  const id = a.id || `an_${crypto.randomUUID().slice(0, 8)}`;
  const createdAt = a.createdAt || new Date().toISOString();
  const nextOrder =
    a.sortOrder !== undefined
      ? Number(a.sortOrder)
      : Number(
          (
            db
              .query(`SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order FROM anchors`)
              .get() as { next_order: number }
          ).next_order ?? 0,
        );
  db.query(`
    INSERT INTO anchors (id, title, dim, cadence, color, active, sort_order, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    a.title.trim(),
    a.dim ?? 'ability',
    a.cadence === 'weekly' ? 'weekly' : 'daily',
    a.color ?? '#2563EB',
    a.active === false ? 0 : 1,
    nextOrder,
    createdAt,
  );
  return c.json({ ...a, id, sortOrder: nextOrder, createdAt }, 201);
});

app.put('/api/anchors/:id', async (c) => {
  const id = c.req.param('id');
  const a = (await c.req.json()) as Partial<LongTermAnchor>;
  db.query(`
    UPDATE anchors
    SET title = COALESCE(?, title),
        dim = COALESCE(?, dim),
        cadence = COALESCE(?, cadence),
        color = COALESCE(?, color),
        active = COALESCE(?, active),
        sort_order = COALESCE(?, sort_order)
    WHERE id = ?
  `).run(
    a.title !== undefined ? a.title.trim() : null,
    a.dim ?? null,
    a.cadence ?? null,
    a.color ?? null,
    a.active !== undefined ? (a.active ? 1 : 0) : null,
    a.sortOrder !== undefined ? Number(a.sortOrder) : null,
    id,
  );
  return c.json({ ok: true, id });
});

app.delete('/api/anchors/:id', (c) => {
  const id = c.req.param('id');
  const hard = c.req.query('hard') === '1';
  if (hard) {
    db.query(`DELETE FROM anchors WHERE id = ?`).run(id);
    db.query(`DELETE FROM anchor_logs WHERE anchor_id = ?`).run(id);
  } else {
    // Soft-archive: hide from Today & recent heatmaps, keep all historical logs intact
    db.query(`UPDATE anchors SET active = 0 WHERE id = ?`).run(id);
  }
  return c.json({ ok: true, hard });
});

app.put('/api/anchor-logs', async (c) => {
  const l = (await c.req.json()) as AnchorLog;
  db.query(`
    INSERT INTO anchor_logs (date, anchor_id, done) VALUES (?, ?, ?)
    ON CONFLICT(date, anchor_id) DO UPDATE SET done = excluded.done
  `).run(l.date, l.anchorId, l.done ? 1 : 0);
  return c.json(l);
});

// Thickness Wishes (厚度盼头)
app.post('/api/wishes', async (c) => {
  const w = (await c.req.json()) as ThicknessWish;
  const id = w.id || `ws_${crypto.randomUUID().slice(0, 8)}`;
  const createdAt = w.createdAt || new Date().toISOString();
  db.query(`
    INSERT INTO wishes (id, kind, bucket, subcategory, type, title, note, status, achieved_date, steps, sort_order, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    w.kind === 'task' ? 'task' : 'wish',
    w.bucket === 'play' ? 'play' : 'real',
    w.subcategory ?? 'work_meaning',
    w.type,
    w.title.trim(),
    w.note ?? '',
    w.status ?? 'wish',
    w.achievedDate ?? '',
    JSON.stringify(w.steps ?? []),
    Number(w.sortOrder ?? 0),
    createdAt,
  );
  return c.json({ ...w, id, kind: w.kind === 'task' ? 'task' : 'wish', createdAt }, 201);
});

app.put('/api/wishes/:id', async (c) => {
  const id = c.req.param('id');
  const w = (await c.req.json()) as Partial<ThicknessWish>;
  db.query(`
    UPDATE wishes
    SET kind = COALESCE(?, kind),
        bucket = COALESCE(?, bucket),
        subcategory = COALESCE(?, subcategory),
        type = COALESCE(?, type),
        title = COALESCE(?, title),
        note = COALESCE(?, note),
        status = COALESCE(?, status),
        achieved_date = COALESCE(?, achieved_date),
        steps = COALESCE(?, steps),
        sort_order = COALESCE(?, sort_order)
    WHERE id = ?
  `).run(
    w.kind ?? null,
    w.bucket ?? null,
    w.subcategory ?? null,
    w.type ?? null,
    w.title !== undefined ? w.title.trim() : null,
    w.note ?? null,
    w.status ?? null,
    w.achievedDate ?? null,
    w.steps !== undefined ? JSON.stringify(w.steps) : null,
    w.sortOrder !== undefined ? Number(w.sortOrder) : null,
    id,
  );
  return c.json({ ok: true, id });
});

app.delete('/api/wishes/:id', (c) => {
  db.query(`DELETE FROM wishes WHERE id = ?`).run(c.req.param('id'));
  return c.json({ ok: true });
});

// Traces (留痕 / 记录展示)
app.post('/api/traces', async (c) => {
  const tr = (await c.req.json()) as TraceEntry;
  const id = tr.id || `tr_${crypto.randomUUID().slice(0, 8)}`;
  const createdAt = tr.createdAt || new Date().toISOString();
  db.query(`
    INSERT INTO traces (id, date, source, tag, title, summary, link, sort_order, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    tr.date,
    tr.source ?? 'manual',
    tr.tag ?? 'work',
    tr.title.trim(),
    tr.summary ?? '',
    tr.link ?? '',
    Number(tr.sortOrder ?? 0),
    createdAt,
  );
  return c.json({ ...tr, id, createdAt }, 201);
});

app.put('/api/traces/:id', async (c) => {
  const id = c.req.param('id');
  const tr = (await c.req.json()) as Partial<TraceEntry>;
  db.query(`
    UPDATE traces
    SET date = COALESCE(?, date),
        tag = COALESCE(?, tag),
        title = COALESCE(?, title),
        summary = COALESCE(?, summary),
        link = COALESCE(?, link),
        sort_order = COALESCE(?, sort_order)
    WHERE id = ?
  `).run(
    tr.date ?? null,
    tr.tag ?? null,
    tr.title !== undefined ? tr.title.trim() : null,
    tr.summary ?? null,
    tr.link ?? null,
    tr.sortOrder !== undefined ? Number(tr.sortOrder) : null,
    id,
  );
  return c.json({ ok: true, id });
});

app.delete('/api/traces/:id', (c) => {
  db.query(`DELETE FROM traces WHERE id = ?`).run(c.req.param('id'));
  return c.json({ ok: true });
});

// Generic reorder endpoint (anchors | tasks | wishes | traces)
app.post('/api/webdav-proxy', async (c) => {
  const body = (await c.req.json()) as {
    method: 'GET' | 'PUT';
    url: string;
    headers?: Record<string, string>;
    data?: string;
  };
  if (!body.url || !/^https?:\/\//i.test(body.url)) {
    return c.json({ error: 'Invalid URL' }, 400);
  }
  if (body.method !== 'GET' && body.method !== 'PUT') {
    return c.json({ error: 'Unsupported method' }, 400);
  }
  try {
    const res = await fetch(body.url, {
      method: body.method,
      headers: body.headers,
      body: body.method === 'PUT' ? body.data : undefined,
    });
    const text = await res.text();
    return c.json({ status: res.status, text });
  } catch (err) {
    return c.json({ status: 0, text: err instanceof Error ? err.message : 'Network error' }, 502);
  }
});

app.post('/api/reorder', async (c) => {
  const body = (await c.req.json()) as {
    table: 'anchors' | 'tasks' | 'wishes' | 'traces';
    ids: string[];
  };
  if (
    !['anchors', 'tasks', 'wishes', 'traces'].includes(body.table) ||
    !Array.isArray(body.ids)
  ) {
    return c.json({ error: 'Invalid reorder payload' }, 400);
  }
  reorderTable(body.table, body.ids);
  return c.json({ ok: true });
});

app.post('/api/import', async (c) => {
  try {
    const payload = (await c.req.json()) as Partial<AppStatePayload>;
    importFullState(payload);
    return c.json(getFullState());
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : '导入失败' }, 400);
  }
});

// Static serving for dist/
const DIST_DIR = path.resolve(process.cwd(), 'dist');
const MIME_MAP: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

app.get('*', (c) => {
  if (c.req.path.startsWith('/api/')) return c.json({ error: 'Not found' }, 404);
  if (!existsSync(DIST_DIR)) {
    return c.text('Frontend build not found. Run `bun run build`.', 404);
  }
  const reqPath = c.req.path === '/' ? '/index.html' : c.req.path;
  const safePath = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(DIST_DIR, safePath);
  if (existsSync(fullPath) && statSync(fullPath).isFile()) {
    const ext = path.extname(fullPath);
    return new Response(readFileSync(fullPath), {
      headers: { 'Content-Type': MIME_MAP[ext] || 'application/octet-stream' },
    });
  }
  const indexPath = path.join(DIST_DIR, 'index.html');
  if (existsSync(indexPath)) {
    return new Response(readFileSync(indexPath), {
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
  }
  return c.text('Not found', 404);
});

const PORT = Number(process.env.PORT || 3001);
console.log(`Life Frame v3 listening on http://localhost:${PORT}`);

export default { port: PORT, fetch: app.fetch };
