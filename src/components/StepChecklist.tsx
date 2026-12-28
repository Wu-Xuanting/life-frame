import React, { useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import type { StepItem } from '@shared/framework';
import { uid } from '@/lib/dates';

interface StepChecklistProps {
  steps: StepItem[];
  accentColor?: string;
  placeholder?: string;
  onChange: (nextSteps: StepItem[]) => void;
}

export function StepChecklist({
  steps,
  accentColor = '#111827',
  placeholder = '拆一小步...',
  onChange,
}: StepChecklistProps) {
  const [draft, setDraft] = useState('');

  const addStep = () => {
    const t = draft.trim();
    if (!t) return;
    onChange([...steps, { id: uid('st'), title: t, done: false }]);
    setDraft('');
  };

  const toggleStep = (id: string) => {
    onChange(steps.map((s) => (s.id === id ? { ...s, done: !s.done } : s)));
  };

  const removeStep = (id: string) => {
    onChange(steps.filter((s) => s.id !== id));
  };

  return (
    <div className="space-y-1.5">
      {steps.map((s) => (
        <div key={s.id} className="flex items-center gap-2 py-0.5">
          <button
            type="button"
            onClick={() => toggleStep(s.id)}
            style={
              s.done
                ? { backgroundColor: accentColor, borderColor: accentColor, color: '#FFFFFF' }
                : undefined
            }
            className={`w-4 h-4 rounded-full border-[1.5px] flex items-center justify-center shrink-0 transition-all active:scale-90 ${
              s.done ? 'anim-pop' : 'border-[#CBD5E1] bg-white'
            }`}
            aria-label={s.done ? '取消完成' : '完成步骤'}
          >
            {s.done && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
          </button>
          <span
            className={`flex-1 text-xs leading-snug ${
              s.done ? 'line-through text-[#9CA3AF]' : 'text-[#374151]'
            }`}
          >
            {s.title}
          </span>
          <button
            type="button"
            onClick={() => removeStep(s.id)}
            className="p-0.5 text-[#D1D5DB] hover:text-[#E11D48] shrink-0"
            aria-label="删除步骤"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      ))}

      <div className="flex items-center gap-1.5 pt-1 pb-0.5 px-0.5">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addStep();
            }
          }}
          placeholder={placeholder}
          className="flex-1 rounded-xl bg-[#F4F5F7] px-2.5 py-1.5 text-xs text-[#111827] placeholder:text-[#9CA3AF] outline-none focus:ring-2 focus:ring-inset focus:ring-[#2563EB]/25"
        />
        <button
          type="button"
          onClick={addStep}
          className="p-1.5 rounded-xl bg-[#F3F4F6] text-[#374151] active:scale-90 shrink-0"
          aria-label="添加步骤"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
