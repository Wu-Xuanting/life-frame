import { Capacitor, CapacitorHttp } from '@capacitor/core';
import type { AppStatePayload } from '@shared/framework';
import {
  emptySyncMeta,
  loadSyncMeta,
  mergeStates,
  saveSyncMeta,
  type SyncMeta,
} from '@/lib/mergeSync';

export type CloudSyncMode = 'webdav' | 'gist';

export interface CloudSyncConfig {
  mode: CloudSyncMode;
  // WebDAV
  webdavUrl: string;
  webdavUser: string;
  webdavPass: string;
  // GitHub Gist
  gistToken: string;
  gistId: string;
  // Metadata
  lastSyncedAt: string;
  lastModifiedAt: string;
}

interface CloudEnvelope {
  app: 'liframe';
  version: 2 | 1;
  updatedAt: string;
  meta?: SyncMeta;
  state: AppStatePayload;
}

const CONFIG_KEY = 'life_frame_cloud_sync_v1';
const GIST_FILENAME = 'liframe-backup.json';

const DEFAULT_CONFIG: CloudSyncConfig = {
  mode: 'webdav',
  webdavUrl: '',
  webdavUser: '',
  webdavPass: '',
  gistToken: '',
  gistId: '',
  lastSyncedAt: '',
  lastModifiedAt: '',
};

export function loadCloudConfig(): CloudSyncConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return { ...DEFAULT_CONFIG };
    const parsed = JSON.parse(raw) as Partial<CloudSyncConfig>;
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      mode: parsed.mode === 'gist' ? 'gist' : 'webdav',
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveCloudConfig(patch: Partial<CloudSyncConfig>): CloudSyncConfig {
  const next = { ...loadCloudConfig(), ...patch };
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(next));
  } catch {
    // ignore quota
  }
  return next;
}

export function markLocalModified() {
  saveCloudConfig({ lastModifiedAt: new Date().toISOString() });
}

export function isCloudConfigured(cfg: CloudSyncConfig): boolean {
  if (cfg.mode === 'gist') {
    return Boolean(cfg.gistToken.trim());
  }
  return Boolean(cfg.webdavUrl.trim());
}

function encodeBasic(user: string, pass: string): string {
  const bytes = new TextEncoder().encode(`${user}:${pass}`);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

interface HttpResp {
  status: number;
  text: string;
}

async function httpRequest(
  method: 'GET' | 'PUT' | 'POST' | 'PATCH',
  url: string,
  headers: Record<string, string>,
  body?: string,
): Promise<HttpResp> {
  if (Capacitor.isNativePlatform()) {
    const ct = Object.entries(headers).find(([k]) => k.toLowerCase() === 'content-type')?.[1] ?? '';
    const data =
      body !== undefined && ct.toLowerCase().includes('application/json')
        ? (JSON.parse(body) as unknown)
        : body;
    const res = await CapacitorHttp.request({
      method,
      url,
      headers,
      data,
      responseType: 'text',
      connectTimeout: 15_000,
      readTimeout: 20_000,
    });
    const text =
      typeof res.data === 'string' ? res.data : res.data !== undefined ? JSON.stringify(res.data) : '';
    return { status: res.status, text };
  }

  if (!Capacitor.isNativePlatform() && url.includes('/dav/')) {
    const proxyRes = await fetch('/api/webdav-proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ method, url, headers, data: body }),
    });
    if (proxyRes.ok) {
      return (await proxyRes.json()) as HttpResp;
    }
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(url, {
      method,
      headers,
      body,
      signal: controller.signal,
    });
    return { status: res.status, text: await res.text() };
  } finally {
    window.clearTimeout(timer);
  }
}

function parseEnvelope(raw: string): CloudEnvelope | null {
  try {
    let parsed: unknown = JSON.parse(raw);
    // Unwrap double-encoded JSON strings uploaded by older CapacitorHttp builds
    for (let i = 0; i < 2 && typeof parsed === 'string'; i++) {
      parsed = JSON.parse(parsed);
    }
    const obj = parsed as Partial<CloudEnvelope> & Partial<AppStatePayload>;
    if (obj && obj.state && typeof obj.updatedAt === 'string') {
      return obj as CloudEnvelope;
    }
    // Accept raw AppStatePayload backups as well
    if (obj && Array.isArray(obj.anchors)) {
      return {
        app: 'liframe',
        version: 1,
        updatedAt: obj.serverTime ?? new Date(0).toISOString(),
        state: obj as AppStatePayload,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function normalizeWebDavUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.endsWith('/')) return `${trimmed}${GIST_FILENAME}`;
  return trimmed;
}

export async function pushToCloud(
  state: AppStatePayload,
  cfgInput?: CloudSyncConfig,
  metaInput?: SyncMeta,
): Promise<{ updatedAt: string; config: CloudSyncConfig }> {
  const cfg = cfgInput ?? loadCloudConfig();
  const meta = metaInput ?? loadSyncMeta();
  const updatedAt = new Date().toISOString();
  const payload = JSON.stringify(
    { app: 'liframe', version: 2, updatedAt, meta, state } satisfies CloudEnvelope,
    null,
    2,
  );

  if (cfg.mode === 'gist') {
    const token = cfg.gistToken.trim();
    if (!token) throw new Error('请先填写 GitHub Token（需要 gist 权限）');
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
    };
    const gistId = cfg.gistId.trim();
    const body = JSON.stringify({
      description: 'Liframe cloud backup (auto-managed)',
      public: false,
      files: { [GIST_FILENAME]: { content: payload } },
    });
    const res = gistId
      ? await httpRequest('PATCH', `https://api.github.com/gists/${gistId}`, headers, body)
      : await httpRequest('POST', 'https://api.github.com/gists', headers, body);
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`GitHub Gist 上传失败（HTTP ${res.status}）`);
    }
    let nextGistId = gistId;
    if (!nextGistId) {
      try {
        const created = JSON.parse(res.text) as { id?: string };
        if (created.id) nextGistId = created.id;
      } catch {
        // ignore
      }
    }
    const nextCfg = saveCloudConfig({
      ...cfg,
      gistId: nextGistId,
      lastSyncedAt: updatedAt,
      lastModifiedAt: updatedAt,
    });
    return { updatedAt, config: nextCfg };
  }

  // WebDAV
  const url = normalizeWebDavUrl(cfg.webdavUrl);
  if (!url) throw new Error('请先填写 WebDAV 文件地址');
  const headers: Record<string, string> = { 'Content-Type': 'application/json; charset=utf-8' };
  if (cfg.webdavUser.trim() || cfg.webdavPass) {
    headers.Authorization = `Basic ${encodeBasic(cfg.webdavUser.trim(), cfg.webdavPass)}`;
  }
  const res = await httpRequest('PUT', url, headers, payload);
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`WebDAV 上传失败（HTTP ${res.status}），请确认目录已创建且账号密码正确`);
  }
  const nextCfg = saveCloudConfig({
    ...cfg,
    webdavUrl: url,
    lastSyncedAt: updatedAt,
    lastModifiedAt: updatedAt,
  });
  return { updatedAt, config: nextCfg };
}

export async function pullFromCloud(
  cfgInput?: CloudSyncConfig,
): Promise<{ envelope: CloudEnvelope | null; config: CloudSyncConfig }> {
  const cfg = cfgInput ?? loadCloudConfig();

  if (cfg.mode === 'gist') {
    const token = cfg.gistToken.trim();
    const gistId = cfg.gistId.trim();
    if (!token) throw new Error('请先填写 GitHub Token');
    if (!gistId) return { envelope: null, config: cfg };
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
    };
    const res = await httpRequest('GET', `https://api.github.com/gists/${gistId}`, headers);
    if (res.status === 404) return { envelope: null, config: cfg };
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`GitHub Gist 拉取失败（HTTP ${res.status}）`);
    }
    const parsed = JSON.parse(res.text) as {
      files?: Record<string, { content?: string }>;
    };
    const fileContent = parsed.files?.[GIST_FILENAME]?.content;
    if (!fileContent) return { envelope: null, config: cfg };
    const env = parseEnvelope(fileContent);
    if (!env) {
      const preview = fileContent.trim().slice(0, 120).replace(/\s+/g, ' ');
      throw new Error(`云端备份内容格式无效（Gist，长度 ${fileContent.length}）：${preview || '(空)'}`);
    }
    return { envelope: env, config: cfg };
  }

  const url = normalizeWebDavUrl(cfg.webdavUrl);
  if (!url) throw new Error('请先填写 WebDAV 文件地址');
  const headers: Record<string, string> = {};
  if (cfg.webdavUser.trim() || cfg.webdavPass) {
    headers.Authorization = `Basic ${encodeBasic(cfg.webdavUser.trim(), cfg.webdavPass)}`;
  }
  const res = await httpRequest('GET', url, headers);
  if (res.status === 404) return { envelope: null, config: cfg };
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`WebDAV 拉取失败（HTTP ${res.status}）`);
  }
  const env = parseEnvelope(res.text);
  if (!env) {
    const preview = res.text.trim().slice(0, 120).replace(/\s+/g, ' ');
    throw new Error(`云端备份内容格式无效（HTTP ${res.status}，长度 ${res.text.length}）：${preview || '(空)'}`);
  }
  return { envelope: env, config: cfg };
}

export interface AutoSyncResult {
  state: AppStatePayload;
  changedLocal: boolean;
  pushed: boolean;
  config: CloudSyncConfig;
}

/**
 * Item-level smart bidirectional sync:
 * Pull remote -> merge per item using updatedAt & tombstones -> push if remote lacked anything.
 */
export async function smartAutoSync(
  localState: AppStatePayload,
  cfgInput?: CloudSyncConfig,
): Promise<AutoSyncResult> {
  const cfg = cfgInput ?? loadCloudConfig();
  const { envelope } = await pullFromCloud(cfg);
  const localMeta = loadSyncMeta();

  if (!envelope) {
    const res = await pushToCloud(localState, cfg, localMeta);
    return {
      state: localState,
      changedLocal: false,
      pushed: true,
      config: res.config,
    };
  }

  const remoteMeta = envelope.meta ?? emptySyncMeta();
  const merged = mergeStates(localState, localMeta, envelope.state, remoteMeta);
  const savedMeta = saveSyncMeta(merged.meta);

  // Push if anything changed for remote OR remote was still on legacy envelope v1 (no meta)
  if (merged.changedRemote || !envelope.meta) {
    const res = await pushToCloud(merged.state, cfg, savedMeta);
    return {
      state: merged.state,
      changedLocal: merged.changedLocal,
      pushed: true,
      config: res.config,
    };
  }

  const now = new Date().toISOString();
  const nextCfg = saveCloudConfig({ ...cfg, lastSyncedAt: now });
  return {
    state: merged.state,
    changedLocal: merged.changedLocal,
    pushed: false,
    config: nextCfg,
  };
}
