'use client';

import React, { useState, useMemo } from 'react';
import { X, Search, ChevronLeft, ChevronRight, Layers } from 'lucide-react';

export interface CatalogItem {
  id: string;
  item_code: string;
  name: string;
  short_name?: string | null;
  item_type?: string | null;
  unit?: string | null;
  item_group?: {
    id: string;
    name: string;
  } | null;
  item_group_id?: string | null;
  available_stock?: number;
  warehouse_id?: string;
  warehouse_name?: string;
}

interface SelectItemsModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: CatalogItem[];
  itemGroups?: Array<{ id: string; name: string }>;
  onSelectItems: (selected: CatalogItem[]) => void;
  alreadySelectedIds?: string[];
}

export default function SelectItemsModal({
  isOpen,
  onClose,
  items = [],
  itemGroups = [],
  onSelectItems,
  alreadySelectedIds = [],
}: SelectItemsModalProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set(alreadySelectedIds));
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Group pills
  const groupsList = useMemo(() => {
    const list: Array<{ id: string; name: string }> = [{ id: 'ALL', name: 'All Items' }];
    const seen = new Set<string>();

    // From passed itemGroups
    itemGroups.forEach((g) => {
      if (g.name && !seen.has(g.name)) {
        seen.add(g.name);
        list.push({ id: g.id || g.name, name: g.name });
      }
    });

    // Fallback extract from items
    items.forEach((it) => {
      const gName = it.item_group?.name;
      if (gName && !seen.has(gName)) {
        seen.add(gName);
        list.push({ id: it.item_group?.id || gName, name: gName });
      }
    });

    return list;
  }, [itemGroups, items]);

  // Filtered items
  const filteredItems = useMemo(() => {
    return items.filter((it) => {
      // Group filter
      if (selectedGroup !== 'ALL') {
        const itGroupId = it.item_group_id || it.item_group?.id;
        const itGroupName = it.item_group?.name;
        if (itGroupId !== selectedGroup && itGroupName !== selectedGroup) {
          return false;
        }
      }

      // Search term
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase().trim();
        const code = (it.item_code || '').toLowerCase();
        const name = (it.name || '').toLowerCase();
        const sName = (it.short_name || '').toLowerCase();
        const gName = (it.item_group?.name || '').toLowerCase();
        if (!code.includes(q) && !name.includes(q) && !sName.includes(q) && !gName.includes(q)) {
          return false;
        }
      }

      return true;
    });
  }, [items, selectedGroup, searchTerm]);

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredItems.slice(start, start + pageSize);
  }, [filteredItems, currentPage, pageSize]);

  if (!isOpen) return null;

  const handleToggleItem = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedIds(next);
  };

  const handleToggleSelectAll = () => {
    const next = new Set(selectedIds);
    const allOnCurrentPageSelected = paginatedItems.every((it) => next.has(it.id));

    if (allOnCurrentPageSelected) {
      paginatedItems.forEach((it) => next.delete(it.id));
    } else {
      paginatedItems.forEach((it) => next.add(it.id));
    }
    setSelectedIds(next);
  };

  const handleConfirm = () => {
    const selectedList = items.filter((it) => selectedIds.has(it.id));
    onSelectItems(selectedList);
    onClose();
  };

  const isAllCurrentSelected =
    paginatedItems.length > 0 && paginatedItems.every((it) => selectedIds.has(it.id));

  return (
    <div className="fixed inset-0 z-[70] overflow-y-auto bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-white">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold text-slate-900">Select Items</h2>
            <span className="text-xs text-slate-500 font-medium bg-slate-100 px-2 py-0.5 rounded-full">
              {filteredItems.length} items
            </span>
          </div>

          <div className="flex items-center gap-3">
            {/* Search Box */}
            <div className="relative w-64">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search All Items"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full h-9 pl-9 pr-3 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 bg-slate-50/50"
              />
            </div>

            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-700 p-1 rounded-md transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Item Group Pills */}
        <div className="px-6 py-3 border-b border-slate-100 bg-[#FAFBFD] overflow-x-auto">
          <div className="flex items-center gap-2">
            {groupsList.map((g) => {
              const isActive = selectedGroup === g.id || (selectedGroup === 'ALL' && g.id === 'ALL');
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    setSelectedGroup(g.id);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                    isActive
                      ? 'bg-[#0C38A8] text-white shadow-xs'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {g.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Items Table */}
        <div className="flex-1 overflow-y-auto px-6 py-2">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                <th className="py-3 px-2 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={isAllCurrentSelected}
                    onChange={handleToggleSelectAll}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                </th>
                <th className="py-3 px-3">Item Details</th>
                <th className="py-3 px-3 w-28">Type</th>
                <th className="py-3 px-3 w-28 text-right">Qty</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-12 text-center text-slate-400">
                    <Layers className="w-8 h-8 mx-auto mb-2 opacity-40 text-slate-400" />
                    No items found matching your filter or search.
                  </td>
                </tr>
              ) : (
                paginatedItems.map((it) => {
                  const isChecked = selectedIds.has(it.id);
                  return (
                    <tr
                      key={it.id}
                      onClick={() => handleToggleItem(it.id)}
                      className={`cursor-pointer transition-colors ${
                        isChecked ? 'bg-blue-50/50' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="py-3 px-2 text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleItem(it.id)}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-[#0C38A8] font-mono text-xs">
                          {it.item_code}
                        </div>
                        <div className="text-slate-700 text-xs mt-0.5 line-clamp-1">{it.name}</div>
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-600">
                        {it.item_type || 'FG'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-700">
                        {it.available_stock !== undefined ? it.available_stock : 0}{' '}
                        <span className="text-slate-400 font-sans text-[11px]">
                          {it.unit || 'pcs'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer with Pagination and Confirm Action */}
        <div className="px-6 py-3 border-t border-slate-200 bg-[#FAFBFD] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-600 font-medium">
              Selected: <strong className="text-blue-900">{selectedIds.size}</strong> items
            </span>
          </div>

          <div className="flex items-center gap-4">
            {/* Pagination Controls */}
            <div className="flex items-center gap-1.5 text-xs">
              <button
                type="button"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="p-1.5 border border-slate-200 rounded text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              {Array.from({ length: Math.min(5, totalPages) }, (_, idx) => {
                const pageNum = idx + 1;
                return (
                  <button
                    key={pageNum}
                    type="button"
                    onClick={() => setCurrentPage(pageNum)}
                    className={`px-2.5 py-1 rounded text-xs font-semibold ${
                      currentPage === pageNum
                        ? 'bg-blue-600 text-white'
                        : 'border border-slate-200 hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}

              {totalPages > 5 && (
                <>
                  <span className="text-slate-400 px-1">...</span>
                  <button
                    type="button"
                    onClick={() => setCurrentPage(totalPages)}
                    className={`px-2.5 py-1 rounded text-xs font-semibold ${
                      currentPage === totalPages
                        ? 'bg-blue-600 text-white'
                        : 'border border-slate-200 hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    {totalPages}
                  </button>
                </>
              )}

              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 border border-slate-200 rounded text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              {/* Page size picker */}
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="ml-2 h-7 px-2 border border-slate-300 rounded text-xs bg-white text-slate-700"
              >
                <option value={10}>10 / page</option>
                <option value={20}>20 / page</option>
                <option value={50}>50 / page</option>
              </select>
            </div>

            {/* Select Button matching Image 2 */}
            <button
              type="button"
              onClick={handleConfirm}
              className="px-5 py-2 bg-[#0C38A8] hover:bg-blue-800 text-white font-bold rounded-md text-xs shadow-xs transition-colors"
            >
              Select ({selectedIds.size})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}