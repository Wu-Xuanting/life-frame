import React, { useEffect, useState } from 'react';
import { Cloud, ArrowUpCircle, ArrowDownCircle, RefreshCw, X, Check } from 'lucide-react';
import type { AppStatePayload } from '@shared/framework';
import { BottomSheet } from '@/components/BottomSheet';
import {
  isCloudConfigured,
  loadCloudConfig,
  pullFromCloud,
  pushToCloud,
  saveCloudConfig,
  type CloudSyncConfig,
  type CloudSyncMode,
} from '@/lib/cloudSync';

interface CloudSyncSheetProps {
  open: boolean;
  onClose: () => void;
  state: AppStatePayload;
  onApplyRemote: (remoteState: AppStatePayload, remoteUpdatedAt: string) => Promise<void>;
  onToast: (msg: string) => void;
}

function formatSyncTime(iso: string): string {
  if (!iso) return '尚未同步';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '尚未同步';
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}

export function CloudSyncSheet({
  open,
  onClose,
  state,
  onApplyRemote,
  onToast,
}: CloudSyncSheetProps) {
  const [cfg, setCfg] = useState<CloudSyncConfig>(() => loadCloudConfig());
  const [busy, setBusy] = useState<'sync' | 'push' | 'pull' | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setCfg(loadCloudConfig());
      setError('');
    }
  }, [open]);

  const setField = <K extends keyof CloudSyncConfig>(key: K, val: CloudSyncConfig[K]) => {
    setCfg((prev) => ({ ...prev, [key]: val }));
  };

  const handleSave = () => {
    const saved = saveCloudConfig(cfg);
    setCfg(saved);
    return saved;
  };

  const handleSmartSync = async () => {
    const saved = handleSave();
    if (!isCloudConfigured(saved)) {
      setError(saved.mode === 'gist' ? '请先填写 GitHub Token' : '请先填写 WebDAV 地址');
      return;
    }
    setBusy('sync');
    setError('');
    try {
      const { envelope } = await pullFromCloud(saved);
      const localTs = saved.lastModifiedAt ? Date.parse(saved.lastModifiedAt) : 0;
      const remoteTs = envelope?.updatedAt ? Date.parse(envelope.updatedAt) : 0;

      if (!envelope) {
        const res = await pushToCloud(state, saved);
        setCfg(res.config);
        onToast('云端为空，已首次上传');
      } else if (remoteTs > localTs + 1000) {
        await onApplyRemote(envelope.state, envelope.updatedAt);
        const nextCfg = saveCloudConfig({
          ...saved,
          lastSyncedAt: envelope.updatedAt,
          lastModifiedAt: envelope.updatedAt,
        });
        setCfg(nextCfg);
        onToast('已从云端拉取最新数据');
      } else if (localTs > remoteTs + 1000) {
        const res = await pushToCloud(state, saved);
        setCfg(res.config);
        onToast('已将本地改动上传云端');
      } else {
        const nextCfg = saveCloudConfig({ ...saved, lastSyncedAt: new Date().toISOString() });
        setCfg(nextCfg);
        onToast('云端与本地已是最新');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '同步失败');
    } finally {
      setBusy(null);
    }
  };

  const handlePush = async () => {
    const saved = handleSave();
    setBusy('push');
    setError('');
    try {
      const res = await pushToCloud(state, saved);
      setCfg(res.config);
      onToast('已上传到云端');
    } catch (e) {
      setError(e instanceof Error ? e.message : '上传失败');
    } finally {
      setBusy(null);
    }
  };

  const handlePull = async () => {
    const saved = handleSave();
    setBusy('pull');
    setError('');
    try {
      const { envelope } = await pullFromCloud(saved);
      if (!envelope) {
        setError('云端还没有备份文件，请先点击「上传」');
        return;
      }
      await onApplyRemote(envelope.state, envelope.updatedAt);
      const nextCfg = saveCloudConfig({
        ...saved,
        lastSyncedAt: new Date().toISOString(),
        lastModifiedAt: envelope.updatedAt,
      });
      setCfg(nextCfg);
      onToast('已从云端恢复数据');
    } catch (e) {
      setError(e instanceof Error ? e.message : '拉取失败');
    } finally {
      setBusy(null);
    }
  };

  const copyGistId = async () => {
    if (!cfg.gistId.trim()) return;
    try {
      await navigator.clipboard.writeText(cfg.gistId.trim());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <BottomSheet open={open} onClose={onClose} className="max-h-[90vh] overflow-y-auto">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Cloud className="w-4 h-4 text-[#2563EB]" />
          <h3 className="text-base font-semibold text-[#111827]">云同步</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-full bg-[#F3F4F6] text-[#6B7280]"
          aria-label="关闭"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Mode toggle */}
      <div className="bg-[#F3F4F6] rounded-full p-0.5 w-fit">
        <div className="relative grid grid-cols-2">
          <span
            aria-hidden="true"
            className="anim-pill-track absolute inset-y-0 left-0 w-1/2 rounded-full bg-[#111827]"
            style={{ transform: `translateX(${cfg.mode === 'gist' ? 100 : 0}%)` }}
          />
          {(
            [
              { id: 'webdav', label: 'WebDAV' },
              { id: 'gist', label: 'GitHub Gist' },
            ] as Array<{ id: CloudSyncMode; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setField('mode', item.id);
                setError('');
              }}
              className={`relative z-10 px-4 py-1.5 rounded-full text-xs font-semibold transition-colors duration-200 whitespace-nowrap ${
                cfg.mode === item.id ? 'text-white' : 'text-[#6B7280]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {cfg.mode === 'webdav' ? (
        <div className="space-y-3">
          <input
            type="url"
            value={cfg.webdavUrl}
            onChange={(e) => setField('webdavUrl', e.target.value)}
            placeholder="https://dav.jianguoyun.com/dav/Liframe/liframe-backup.json"
            className="w-full rounded-2xl bg-[#F4F5F7] px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]/25"
          />
          <input
            type="text"
            value={cfg.webdavUser}
            onChange={(e) => setField('webdavUser', e.target.value)}
            placeholder="账号（邮箱）"
            className="w-full rounded-2xl bg-[#F4F5F7] px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]/25"
          />
          <input
            type="password"
            value={cfg.webdavPass}
            onChange={(e) => setField('webdavPass', e.target.value)}
            placeholder="应用密码（坚果云请在安全选项生成）"
            className="w-full rounded-2xl bg-[#F4F5F7] px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]/25"
          />
          <p className="text-[11px] text-[#6B7280] leading-relaxed px-1">
            推荐坚果云免费版（国内直连稳定）。先在网盘建好 `Liframe` 文件夹，手机和电脑填同一组配置即可同步。
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <input
            type="password"
            value={cfg.gistToken}
            onChange={(e) => setField('gistToken', e.target.value)}
            placeholder="GitHub Personal Access Token（勾选 gist 权限）"
            className="w-full rounded-2xl bg-[#F4F5F7] px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]/25"
          />
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={cfg.gistId}
              onChange={(e) => setField('gistId', e.target.value)}
              placeholder="Gist ID（首次留空会自动创建私密 Gist）"
              className="flex-1 rounded-2xl bg-[#F4F5F7] px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]/25"
            />
            {cfg.gistId.trim() && (
              <button
                type="button"
                onClick={() => void copyGistId()}
                className="btn-press px-3 py-2.5 rounded-2xl bg-[#F3F4F6] text-xs font-semibold text-[#374151] shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#10B981]" /> : '复制'}
              </button>
            )}
          </div>
          <p className="text-[11px] text-[#6B7280] leading-relaxed px-1">
            首次点「上传」会自动生成一个私密 Gist 并填好 ID，把同一组 Token 和 ID 填到另一台设备即可同步。
          </p>
        </div>
      )}

      <div className="flex items-center justify-between text-[11px] text-[#9CA3AF] px-1">
        <span className="tabular-nums">上次同步：{formatSyncTime(cfg.lastSyncedAt)}</span>
        <span className="tabular-nums">本地改动：{formatSyncTime(cfg.lastModifiedAt)}</span>
      </div>

      {error && (
        <div className="rounded-xl bg-[#FFF1F2] text-[#E11D48] text-xs px-3 py-2 leading-relaxed">
          {error}
        </div>
      )}

      <div className="space-y-2">
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void handleSmartSync()}
          className="btn-press w-full py-3 rounded-2xl bg-[#111827] text-white text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${busy === 'sync' ? 'animate-spin' : ''}`} />
          {busy === 'sync' ? '同步中...' : '保存并同步'}
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handlePush()}
            className="btn-press py-2.5 rounded-2xl bg-[#F3F4F6] text-[#111827] text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60"
          >
            <ArrowUpCircle className="w-3.5 h-3.5 text-[#2563EB]" />
            {busy === 'push' ? '上传中...' : '覆盖上传'}
          </button>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handlePull()}
            className="btn-press py-2.5 rounded-2xl bg-[#F3F4F6] text-[#111827] text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60"
          >
            <ArrowDownCircle className="w-3.5 h-3.5 text-[#059669]" />
            {busy === 'pull' ? '拉取中...' : '覆盖拉取'}
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
