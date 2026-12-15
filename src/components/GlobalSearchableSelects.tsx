'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Check, X } from 'lucide-react';

interface OptionItem {
  value: string;
  label: string;
  group?: string;
  disabled: boolean;
}

interface ActiveDropdown {
  selectEl: HTMLSelectElement;
  rect: DOMRect;
  options: OptionItem[];
  currentValue: string;
  searchPlaceholder?: string;
}

function triggerReactSelectChange(selectEl: HTMLSelectElement, newValue: string) {
  const nativeSetter = Object.getOwnPropertyDescriptor(
    window.HTMLSelectElement.prototype,
    'value'
  )?.set;
  if (nativeSetter) {
    nativeSetter.call(selectEl, newValue);
  } else {
    selectEl.value = newValue;
  }
  selectEl.dispatchEvent(new Event('change', { bubbles: true }));
}

export default function GlobalSearchableSelects() {
  const [active, setActive] = useState<ActiveDropdown | null>(null);
  const [query, setQuery] = useState('');
  const [highlightIdx, setHighlightIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      // If clicking inside our open searchable popover, let it handle normally
      if (containerRef.current && containerRef.current.contains(target)) {
        return;
      }

      const selectEl = target.closest('select') as HTMLSelectElement | null;
      if (!selectEl) {
        setActive(null);
        return;
      }

      if (selectEl.disabled || selectEl.multiple || selectEl.dataset.noSearch === 'true') {
        return;
      }

      const allOptions = Array.from(selectEl.options);
      const nonEmptyCount = allOptions.filter((o) => o.value !== '').length;
      const forceSearchable = selectEl.dataset.searchable === 'true';
      if (nonEmptyCount === 0 || (!forceSearchable && nonEmptyCount <= 20)) {
        setActive(null);
        return;
      }

      // Intercept native OS dropdown for selects with > 20 items
      e.preventDefault();
      selectEl.focus();

      const parsedOptions: OptionItem[] = allOptions.map((opt) => {
        const parent = opt.parentElement;
        const group =
          parent && parent.tagName === 'OPTGROUP'
            ? (parent as HTMLOptGroupElement).label
            : undefined;
        return {
          value: opt.value,
          label: opt.text,
          group,
          disabled: opt.disabled,
        };
      });

      setQuery('');
      setHighlightIdx(0);
      setActive({
        selectEl,
        rect: selectEl.getBoundingClientRect(),
        options: parsedOptions,
        currentValue: selectEl.value,
        searchPlaceholder: selectEl.dataset.searchPlaceholder,
      });
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActive(null);
      }
    };

    document.addEventListener('mousedown', handleMouseDown, true);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown, true);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (active) {
      setTimeout(() => searchInputRef.current?.focus(), 0);
    }
  }, [active]);

  const filteredOptions = useMemo(() => {
    if (!active) return [];
    const q = query.trim().toLowerCase();
    if (!q) return active.options;
    return active.options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.group && opt.group.toLowerCase().includes(q))
    );
  }, [active, query]);

  if (!active) return null;

  const { rect, selectEl, currentValue } = active;
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 800;
  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1200;

  const width = Math.min(Math.max(rect.width, 280), viewportW - 24);
  const left = Math.min(Math.max(12, rect.left), viewportW - width - 12);
  const spaceBelow = viewportH - rect.bottom - 12;
  const spaceAbove = rect.top - 12;
  const openAbove = spaceBelow < 260 && spaceAbove > spaceBelow;
  const maxListHeight = Math.min(300, Math.max(160, (openAbove ? spaceAbove : spaceBelow) - 64));

  const positionStyle: React.CSSProperties = openAbove
    ? { left, bottom: viewportH - rect.top + 4, width }
    : { left, top: rect.bottom + 4, width };

  const selectOption = (opt: OptionItem) => {
    if (opt.disabled) return;
    triggerReactSelectChange(selectEl, opt.value);
    setActive(null);
  };

  return (
    <div
      ref={containerRef}
      style={positionStyle}
      className="fixed z-[120] bg-white border border-slate-300 rounded-lg shadow-2xl overflow-hidden flex flex-col animate-in fade-in duration-100"
    >
      {/* Search Bar */}
      <div className="p-2 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
        <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <input
          ref={searchInputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setHighlightIdx(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setHighlightIdx((i) => Math.min(filteredOptions.length - 1, i + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setHighlightIdx((i) => Math.max(0, i - 1));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              const chosen = filteredOptions[highlightIdx];
              if (chosen) selectOption(chosen);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setActive(null);
            }
          }}
          placeholder={active.searchPlaceholder || `Search ${active.options.length} options...`}
          className="w-full text-xs text-slate-800 bg-transparent focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              searchInputRef.current?.focus();
            }}
            className="text-slate-400 hover:text-slate-600 p-0.5"
            title="Clear search"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Options List */}
      <div style={{ maxHeight: maxListHeight }} className="overflow-y-auto divide-y divide-slate-50">
        {filteredOptions.length === 0 ? (
          <div className="px-3 py-4 text-center text-xs text-slate-400">
            No matching items found
          </div>
        ) : (
          filteredOptions.map((opt, idx) => {
            const isSelected = opt.value === currentValue;
            const isHighlighted = idx === highlightIdx;
            const prevGroup = idx > 0 ? filteredOptions[idx - 1].group : undefined;
            const showGroupHeader = opt.group && opt.group !== prevGroup;

            return (
              <React.Fragment key={`${opt.value}-${idx}`}>
                {showGroupHeader && (
                  <div className="px-3 py-1 bg-slate-100/80 text-[10px] font-bold uppercase tracking-wider text-slate-500 sticky top-0">
                    {opt.group}
                  </div>
                )}
                <button
                  type="button"
                  disabled={opt.disabled}
                  onMouseEnter={() => setHighlightIdx(idx)}
                  onClick={() => selectOption(opt)}
                  className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 transition-colors ${
                    opt.disabled
                      ? 'text-slate-400 cursor-not-allowed bg-slate-50/50'
                      : isSelected
                      ? 'bg-blue-50 text-blue-700 font-semibold'
                      : isHighlighted
                      ? 'bg-slate-100 text-slate-900'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                </button>
              </React.Fragment>
            );
          })
        )}
      </div>

      {/* Footer count */}
      <div className="px-3 py-1 border-t border-slate-100 bg-slate-50 text-[10px] text-slate-400 flex items-center justify-between">
        <span>
          Showing {filteredOptions.length} of {active.options.length}
        </span>
        <span>ESC to close</span>
      </div>
    </div>
  );
}
