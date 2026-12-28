import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  className?: string;
  children: React.ReactNode;
}

const EXIT_MS = 200;

export function BottomSheet({ open, onClose, className = '', children }: BottomSheetProps) {
  const [rendered, setRendered] = useState(open);

  useEffect(() => {
    if (open) {
      setRendered(true);
      return;
    }
    const timer = window.setTimeout(() => setRendered(false), EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!rendered) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className={`${
        open ? 'anim-backdrop' : 'anim-backdrop-out pointer-events-none'
      } fixed inset-0 z-50 flex items-end justify-center bg-[#111827]/35 backdrop-blur-[2px]`}
      onClick={onClose}
    >
      <div
        className={`${
          open ? 'anim-sheet' : 'anim-sheet-out'
        } w-full max-w-md bg-white rounded-t-[28px] p-5 pb-8 space-y-4 shadow-2xl ${className}`}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
