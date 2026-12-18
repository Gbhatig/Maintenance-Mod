'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface SearchableItemOption {
  id: string;
  item_code: string;
  name: string;
  unit?: string | null;
  available_stock: number;
  warehouse_id?: string;
  warehouse_name?: string;
  issueId?: string;
  stage?: string;
}

interface SearchableItemSelectProps {
  items: SearchableItemOption[];
  value: string;
  onChange: (item: SearchableItemOption | null) => void;
  placeholder?: string;
  emptyLabel?: string;
  disabled?: boolean;
  showStock?: boolean;
}

const MAX_RENDERED_OPTIONS = 120;

export default function SearchableItemSelect({
  items,
  value,
  onChange,
  placeholder = 'Search / Select Item',
  emptyLabel = '(No live stock available)',
  disabled = false,
  showStock = true,
}: SearchableItemSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [coords, setCoords] = useState<{
    left: number;
    top?: number;
    bottom?: number;
    width: number;
    maxListHeight: number;
  } | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedItem = useMemo(
    () => items.find((it) => it.id === value) || null,
    [items, value]
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    const terms = q.split(/\s+/).filter(Boolean);
    return items.filter((it) => {
      const haystack = `${it.item_code || ''} ${it.name || ''} ${it.warehouse_name || ''}`.toLowerCase();
      return terms.every((term) => haystack.includes(term));
    });
  }, [items, query]);

  const visibleItems = useMemo(
    () => filteredItems.slice(0, MAX_RENDERED_OPTIONS),
    [filteredItems]
  );

  const updatePosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const viewportH = window.innerHeight;
    const viewportW = window.innerWidth;
    const width = Math.min(Math.max(rect.width, 360), viewportW - 24);
    const left = Math.min(Math.max(12, rect.left), viewportW - width - 12);
    const spaceBelow = viewportH - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openAbove = spaceBelow < 260 && spaceAbove > spaceBelow;
    const maxListHeight = Math.min(280, Math.max(150, (openAbove ? spaceAbove : spaceBelow) - 82));

    setCoords(
      openAbove
        ? { left, bottom: viewportH - rect.top + 4, width, maxListHeight }
        : { left, top: rect.bottom + 4, width, maxListHeight }
    );
  };

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();
    const timer = setTimeout(() => searchInputRef.current?.focus(), 0);

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };

    const handleReposition = () => updatePosition();
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen]);

  const handleSelect = (item: SearchableItemOption) => {
    onChange(item);
    setIsOpen(false);
    setQuery('');
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setQuery('');
          setHighlightIdx(0);
          setIsOpen((prev) => !prev);
        }}
        className={`w-full h-8 px-2.5 border rounded text-xs text-left flex items-center justify-between gap-2 transition-colors ${
          disabled
            ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
            : isOpen
            ? 'bg-white border-blue-600 ring-1 ring-blue-600 text-slate-800'
            : 'bg-white border-slate-300 hover:border-slate-400 text-slate-800'
        }`}
      >
        <span className="truncate flex items-center gap-1.5 min-w-0">
          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          {selectedItem ? (
            <span className="truncate">
              <span className="font-semibold">{selectedItem.item_code}</span> - {selectedItem.name}
              {showStock && (
                <>
                  {' '}
                  <span className="text-slate-500">
                    (Stock: {selectedItem.available_stock} {selectedItem.unit || ''})
                  </span>
                </>
              )}
            </span>
          ) : (
            <span className="text-slate-500 truncate">
              {items.length === 0 ? emptyLabel : placeholder}
            </span>
          )}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      </button>

      {isOpen &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            style={{
              left: coords.left,
              top: coords.top,
              bottom: coords.bottom,
              width: coords.width,
            }}
            className="fixed z-[130] bg-white border border-slate-300 rounded-lg shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Search Input */}
            <div className="p-2 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
              <Search className="w-3.5 h-3.5 text-blue-600 shrink-0" />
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
                    setHighlightIdx((i) => Math.min(visibleItems.length - 1, i + 1));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setHighlightIdx((i) => Math.max(0, i - 1));
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    const chosen = visibleItems[highlightIdx];
                    if (chosen) handleSelect(chosen);
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setIsOpen(false);
                  }
                }}
                placeholder={`Search ${items.length} items by code or name...`}
                className="w-full text-xs text-slate-800 bg-transparent focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setHighlightIdx(0);
                    searchInputRef.current?.focus();
                  }}
                  className="text-slate-400 hover:text-slate-600 p-0.5"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Items List */}
            <div style={{ maxHeight: coords.maxListHeight }} className="overflow-y-auto divide-y divide-slate-100">
              {selectedItem && (
                <button
                  type="button"
                  onClick={() => {
                    onChange(null);
                    setIsOpen(false);
                    setQuery('');
                  }}
                  className="w-full text-left px-3 py-1.5 text-[11px] text-rose-600 hover:bg-rose-50 font-medium"
                >
                  Clear selection
                </button>
              )}

              {visibleItems.length === 0 ? (
                <div className="px-3 py-5 text-center text-xs text-slate-400">
                  {items.length === 0
                    ? emptyLabel
                    : `No items matching "${query}"`}
                </div>
              ) : (
                visibleItems.map((it, idx) => {
                  const isSelected = it.id === value;
                  const isHighlighted = idx === highlightIdx;
                  const hasStock = Number(it.available_stock || 0) > 0;

                  return (
                    <button
                      key={`${it.id}-${it.warehouse_id || 'wh'}`}
                      type="button"
                      onMouseEnter={() => setHighlightIdx(idx)}
                      onClick={() => handleSelect(it)}
                      className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 transition-colors ${
                        isSelected
                          ? 'bg-blue-50 text-blue-800'
                          : isHighlighted
                          ? 'bg-slate-100 text-slate-900'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate">
                          <span className="font-mono font-bold text-slate-900">{it.item_code}</span>{' '}
                          <span className="text-slate-700">- {it.name}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {showStock && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold ${
                              hasStock
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-500 border border-slate-200'
                            }`}
                          >
                            {it.available_stock} {it.unit || ''}
                          </span>
                        )}
                        {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="px-3 py-1.5 border-t border-slate-100 bg-slate-50 text-[10px] text-slate-500 flex items-center justify-between">
              <span>
                {filteredItems.length > MAX_RENDERED_OPTIONS
                  ? `Showing ${MAX_RENDERED_OPTIONS} of ${filteredItems.length} matches — type to filter`
                  : `Showing ${filteredItems.length} of ${items.length} items`}
              </span>
              <span>ESC to close</span>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
