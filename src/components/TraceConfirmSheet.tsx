import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { BottomSheet } from '@/components/BottomSheet';
import {
  inferTraceTag,
  THICKNESS_TYPES,
  TRACE_DAILY_META,
  type RealTask,
  type ThicknessTypeId,
} from '@shared/framework';

interface TraceConfirmSheetProps {
  task: RealTask | null;
  onClose: () => void;
  onConfirm: (
    task: RealTask,
    override: { tag: ThicknessTypeId | 'daily'; title: string; summary: string },
  ) => void;
}

export function TraceConfirmSheet({ task, onClose, onConfirm }: TraceConfirmSheetProps) {
  const [traceTag, setTraceTag] = useState<ThicknessTypeId | 'daily'>('daily');
  const [traceTitle, setTraceTitle] = useState('');
  const [traceSummary, setTraceSummary] = useState('');

  useEffect(() => {
    if (!task) return;
    setTraceTag(inferTraceTag(task));
    setTraceTitle(task.title);
    setTraceSummary('');
  }, [task]);

  useEffect(() => {
    if (!task) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [task, onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!task || !traceTitle.trim()) return;
    onConfirm(task, {
      tag: traceTag,
      title: traceTitle.trim(),
      summary: traceSummary.trim(),
    });
    onClose();
  };

  return (
    <BottomSheet open={Boolean(task)} onClose={onClose}>
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-[#111827]">确认厚度标签</h3>
          <button
            type="button"
            onClick={onClose}
            className="btn-press p-1.5 rounded-full bg-[#F3F4F6] text-[#6B7280]"
            aria-label="关闭"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-[#6B7280]">
              已按当前分类推荐标签，可随时改选
            </div>
            <div className="flex flex-wrap gap-1.5">
              {THICKNESS_TYPES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTraceTag(t.id)}
                  style={
                    traceTag === t.id
                      ? { backgroundColor: t.color, color: '#FFFFFF' }
                      : { backgroundColor: t.softBg, color: t.color }
                  }
                  className="btn-press px-3 py-1.5 rounded-full text-xs font-semibold"
                >
                  {t.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setTraceTag('daily')}
                style={
                  traceTag === 'daily'
                    ? { backgroundColor: TRACE_DAILY_META.color, color: '#FFFFFF' }
                    : {
                        backgroundColor: TRACE_DAILY_META.softBg,
                        color: TRACE_DAILY_META.color,
                      }
                }
                className="btn-press px-3 py-1.5 rounded-full text-xs font-semibold"
              >
                {TRACE_DAILY_META.label}
              </button>
            </div>
          </div>

          <input
            type="text"
            value={traceTitle}
            onChange={(e) => setTraceTitle(e.target.value)}
            placeholder="标题"
            className="w-full rounded-2xl bg-[#F4F5F7] px-4 py-3 text-[15px] outline-none focus:ring-2 focus:ring-[#2563EB]/30"
            required
          />

          <textarea
            rows={2}
            value={traceSummary}
            onChange={(e) => setTraceSummary(e.target.value)}
            placeholder="补一句感受或文案（可选）"
            className="w-full rounded-2xl bg-[#F4F5F7] px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]/30 resize-none"
          />

          <button
            type="submit"
            className="btn-press w-full py-3 rounded-2xl bg-[#111827] text-white text-sm font-semibold"
          >
            确认留下来
          </button>
        </form>
    </BottomSheet>
  );
}
