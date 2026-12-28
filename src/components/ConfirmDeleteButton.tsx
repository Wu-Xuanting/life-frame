import React, { useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';

interface ConfirmDeleteButtonProps {
  onConfirm: () => void;
  ariaLabel?: string;
  size?: 'sm' | 'md' | 'lg';
  subtle?: boolean;
}

/**
 * Reusable mobile-friendly 2-tap inline confirmation button.
 * First tap arms it for 3 seconds ("确认删除"); second tap runs `onConfirm`.
 */
export function ConfirmDeleteButton({
  onConfirm,
  ariaLabel = '删除',
  size = 'sm',
  subtle = false,
}: ConfirmDeleteButtonProps) {
  const [armed, setArmed] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (armed) {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      setArmed(false);
      onConfirm();
    } else {
      setArmed(true);
      timerRef.current = window.setTimeout(() => {
        setArmed(false);
        timerRef.current = null;
      }, 3000);
    }
  };

  if (armed) {
    const pad = size === 'lg' ? 'px-3.5 py-3 text-xs' : 'px-2.5 py-1 text-[11px]';
    return (
      <button
        type="button"
        onClick={handleClick}
        className={`btn-press anim-pop rounded-2xl bg-[#E11D48] text-white font-semibold whitespace-nowrap shrink-0 ${pad}`}
        aria-label={`确认${ariaLabel}`}
      >
        确认删除
      </button>
    );
  }

  const iconSize = size === 'lg' ? 'w-4 h-4' : size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  const boxClass =
    size === 'lg'
      ? 'p-3 rounded-2xl bg-[#FFF1F2] text-[#E11D48]'
      : subtle
        ? 'p-1.5 rounded-full text-[#D1D5DB] hover:text-[#E11D48] hover:bg-[#FFF1F2]'
        : 'p-1.5 rounded-full bg-[#FFF1F2] text-[#E11D48]';

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`btn-press shrink-0 ${boxClass}`}
      aria-label={ariaLabel}
    >
      <Trash2 className={iconSize} />
    </button>
  );
}
