'use client';

import React, { useEffect, useState } from 'react';
import { Maximize2, RotateCcw } from 'lucide-react';

type PresetKey = 'S' | 'M' | 'L' | 'XL' | 'FULL';

const PRESETS: Array<{ key: PresetKey; maxWidth: string; width?: string; height?: string; maxHeight: string }> = [
  { key: 'S', maxWidth: '42rem', maxHeight: '85vh' },
  { key: 'M', maxWidth: '56rem', maxHeight: '90vh' },
  { key: 'L', maxWidth: '72rem', maxHeight: '92vh' },
  { key: 'XL', maxWidth: '94vw', width: '94vw', maxHeight: '92vh' },
  { key: 'FULL', maxWidth: '98vw', width: '98vw', height: '95vh', maxHeight: '95vh' },
];

function findActiveUnmanagedModal(): HTMLElement | null {
  const overlays = Array.from(document.querySelectorAll<HTMLElement>('div.fixed.inset-0'));
  for (let i = overlays.length - 1; i >= 0; i--) {
    const overlay = overlays[i];
    if (overlay.getAttribute('data-modal-size-managed') === 'true') continue;
    // Skip full-screen non-dialog backdrops
    if (overlay.classList.contains('bg-slate-50') && overlay.classList.contains('flex-col')) continue;
    const style = window.getComputedStyle(overlay);
    if (style.display === 'none' || style.visibility === 'hidden') continue;

    const panel = Array.from(overlay.children).find((child): child is HTMLElement => {
      if (!(child instanceof HTMLElement)) return false;
      const cls = child.className || '';
      return cls.includes('bg-white') && (cls.includes('rounded') || cls.includes('shadow') || cls.includes('max-w-'));
    });

    if (panel) {
      return panel;
    }
  }
  return null;
}

export default function GlobalModalResizer() {
  const [hasModal, setHasModal] = useState(false);
  const [activePreset, setActivePreset] = useState<PresetKey | null>(null);

  useEffect(() => {
    const check = () => {
      const panel = findActiveUnmanagedModal();
      setHasModal(Boolean(panel));
      if (!panel) setActivePreset(null);
    };

    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true, attributes: false });
    return () => observer.disconnect();
  }, []);

  if (!hasModal) return null;

  const applyPreset = (presetKey: PresetKey) => {
    const panel = findActiveUnmanagedModal();
    if (!panel) return;
    const preset = PRESETS.find((p) => p.key === presetKey);
    if (!preset) return;
    panel.style.maxWidth = preset.maxWidth;
    panel.style.width = preset.width || '100%';
    panel.style.maxHeight = preset.maxHeight;
    if (preset.height) {
      panel.style.height = preset.height;
    } else {
      panel.style.height = '';
    }
    setActivePreset(presetKey);
  };

  const resetSize = () => {
    const panel = findActiveUnmanagedModal();
    if (!panel) return;
    panel.style.maxWidth = '';
    panel.style.width = '';
    panel.style.maxHeight = '';
    panel.style.height = '';
    setActivePreset(null);
  };

  return (
    <div
      className="fixed bottom-4 right-4 z-[90] flex items-center gap-1 bg-slate-900/95 text-white px-2.5 py-1.5 rounded-lg shadow-xl border border-slate-700 text-[11px] backdrop-blur-xs"
      title="Adjust open input page size"
    >
      <Maximize2 className="w-3.5 h-3.5 text-blue-400 mr-1" />
      <span className="text-slate-300 font-semibold mr-1">Page Size:</span>
      {PRESETS.map((p) => (
        <button
          key={p.key}
          type="button"
          onClick={() => applyPreset(p.key)}
          className={`px-2 py-0.5 rounded font-bold transition-colors cursor-pointer ${
            activePreset === p.key
              ? 'bg-blue-600 text-white'
              : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
          }`}
        >
          {p.key}
        </button>
      ))}
      {activePreset && (
        <button
          type="button"
          onClick={resetSize}
          title="Reset to default size"
          className="ml-0.5 p-1 rounded text-slate-300 hover:text-white hover:bg-slate-700 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}
