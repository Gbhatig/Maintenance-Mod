'use client';

import React from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl' | 'full';

export const MODAL_SIZE_CLASSES: Record<ModalSize, string> = {
  sm: 'max-w-2xl max-h-[85vh]',
  md: 'max-w-4xl max-h-[90vh]',
  lg: 'max-w-6xl max-h-[92vh]',
  xl: 'max-w-[94vw] max-h-[92vh]',
  full: 'max-w-[98vw] w-[98vw] h-[95vh] max-h-[95vh]',
};

const SIZE_OPTIONS: Array<{ key: ModalSize; label: string; title: string }> = [
  { key: 'sm', label: 'S', title: 'Compact width' },
  { key: 'md', label: 'M', title: 'Medium width' },
  { key: 'lg', label: 'L', title: 'Wide width' },
  { key: 'xl', label: 'XL', title: 'Extra wide (94%)' },
  { key: 'full', label: 'Full', title: 'Full screen' },
];

interface ModalSizeControlsProps {
  size: ModalSize;
  onChange: (size: ModalSize) => void;
  variant?: 'dark' | 'light';
}

export function ModalSizeControls({
  size,
  onChange,
  variant = 'dark',
}: ModalSizeControlsProps) {
  const isDark = variant === 'dark';

  return (
    <div
      className={`inline-flex items-center gap-0.5 rounded-md p-0.5 border ${
        isDark
          ? 'bg-white/10 border-white/20 text-white'
          : 'bg-slate-100 border-slate-200 text-slate-700'
      }`}
      title="Adjust page / modal size"
    >
      {SIZE_OPTIONS.map((opt) => {
        const active = size === opt.key;
        return (
          <button
            key={opt.key}
            type="button"
            onClick={() => onChange(opt.key)}
            title={opt.title}
            className={`px-1.5 py-0.5 text-[10px] font-bold rounded transition-colors cursor-pointer ${
              active
                ? isDark
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'bg-blue-600 text-white shadow-2xs'
                : isDark
                ? 'text-white/80 hover:bg-white/15 hover:text-white'
                : 'text-slate-600 hover:bg-slate-200 hover:text-slate-900'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
      <button
        type="button"
        onClick={() => onChange(size === 'full' ? 'lg' : 'full')}
        title={size === 'full' ? 'Restore size' : 'Maximize'}
        className={`p-1 rounded transition-colors cursor-pointer ${
          isDark ? 'text-white/80 hover:bg-white/15 hover:text-white' : 'text-slate-600 hover:bg-slate-200'
        }`}
      >
        {size === 'full' ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
      </button>
    </div>
  );
}
