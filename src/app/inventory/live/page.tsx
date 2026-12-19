'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Package,
  Search,
  Filter,
  Download,
  Upload,
  Plus,
  RefreshCw,
  AlertTriangle,
  Building2,
  ChevronDown,
  Edit,
  Trash2,
  CheckCircle2,
  AlertCircle,
  X,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { useSiteContext } from '@/context/SiteContext';
import { useCurrentUser } from '@/context/UserContext';
import { parseCsvText } from '@/lib/csv-parser';
import { canClearLiveInventory } from '@/lib/site-helpers';

interface LiveInventoryItem {
  id: string;
  item_id: string;
  item_code: string;
  item_name: string;
  item_group: string;
  warehouse_id: string;
  warehouse_name: string;
  site_id: string;
  site_name: string;
  stage: string; // RM | WIP | FG | REJECTED
  current_stock: number;
  booked: number;
  on_hand: number;
  subcon_qty: number;
  reorder_level: number;
  max_level: number;
  unit: string;
  is_reorder: boolean;
  rejection_reason?: string | null;
  rejection_reasons?: Array<{
    reason: string;
    qty?: number;
    unit?: string;
    grn_no?: string | null;
    remarks?: string | null;
    inspected_by?: string | null;
    date?: string;
  }>;
  updated_at: string;
}

export default function LiveInventoryPage() {
  const { activeSiteId, sites, activeWarehouseId, setActiveWarehouseId } = useSiteContext();
  const activeSiteObj = sites.find((s: any) => s.id === activeSiteId);
  const isHqView = (activeSiteObj as any)?.site_type === 'HQ' || (activeSiteObj as any)?.siteType === 'HQ';
  const { hasPermission } = useCurrentUser();
  const canPostStock = hasPermission('INVENTORY_LIVE', 'canPostStockMovement');
  const canReorder = hasPermission('INVENTORY_LIVE', 'canWrite');

  const [stageTab, setStageTab] = useState<'RM' | 'REJECTED'>('RM');
  const [stageCounts, setStageCounts] = useState<{ RM: number; REJECTED: number }>({ RM: 0, REJECTED: 0 });
  const [inventory, setInventory] = useState<LiveInventoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedWarehouse, setSelectedWarehouse] = useState<string>(activeWarehouseId || 'ALL');

  // Sync with global warehouse selection
  useEffect(() => {
    if (activeWarehouseId) {
      setSelectedWarehouse(activeWarehouseId);
    }
  }, [activeWarehouseId]);

  // Adjust / Add Stock Modal State
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [adjustFormData, setAdjustFormData] = useState({
    item_id: '',
    warehouse_id: '',
    stage: '',
    current_stock: '' as any,
    booked: '' as any,
    subcon_qty: '' as any,
    reorder_level: '' as any,
    max_level: '' as any,
    reason: '',
  });
  const [itemsCatalog, setItemsCatalog] = useState<any[]>([]);
  const [itemModalSearch, setItemModalSearch] = useState('');
  const [isItemDropdownOpen, setIsItemDropdownOpen] = useState(false);
  const [selectedAdjustItems, setSelectedAdjustItems] = useState<Array<{ item_id: string; item_code: string; name: string; current_stock: string }>>([]);
  const [warehousesList, setWarehousesList] = useState<any[]>([]);
  const canClearData = canClearLiveInventory(activeSiteId, activeSiteObj, selectedWarehouse, warehousesList);
  const [submittingAdjust, setSubmittingAdjust] = useState(false);
  const [adjustTab, setAdjustTab] = useState<'single' | 'csv'>('single');
  const [csvWarehouseId, setCsvWarehouseId] = useState('');
  const [csvStage, setCsvStage] = useState('RM');
  const [csvRows, setCsvRows] = useState<Array<{ item_code: string; item_details: string; item_group: string; current_stock: number | string; valid: boolean; note?: string }>>([]);
  const [csvFileName, setCsvFileName] = useState('');
  const [submittingCsv, setSubmittingCsv] = useState(false);

  // Phase 2 Reorder Preview & Indent Generator Modal
  const [isReorderModalOpen, setIsReorderModalOpen] = useState(false);
  const [reorderLoading, setReorderLoading] = useState(false);
  const [reorderGenerating, setReorderGenerating] = useState(false);
  const [reorderSuggestions, setReorderSuggestions] = useState<any[]>([]);
  const [showReorderOnly, setShowReorderOnly] = useState(false);
  type QuantitySortKey = 'current_stock' | 'booked' | 'on_hand' | 'reorder_level' | 'max_level';
  const [qtySort, setQtySort] = useState<{ key: QuantitySortKey | null; dir: 'asc' | 'desc' }>({
    key: null,
    dir: 'asc',
  });
  const toggleQtySort = (key: QuantitySortKey) => {
    setQtySort((prev) => {
      if (prev.key !== key) return { key, dir: 'asc' };
      if (prev.dir === 'asc') return { key, dir: 'desc' };
      return { key: null, dir: 'asc' };
    });
  };
  const tableContainerRef = React.useRef<HTMLDivElement>(null);

  // Notification
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const showNotification = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  const fetchInventory = async () => {
    setLoading(true);
    try {
      const baseParams = new URLSearchParams();
      if (selectedWarehouse && selectedWarehouse !== 'ALL') {
        baseParams.append('warehouse_id', selectedWarehouse);
      } else if (activeSiteId && activeSiteId !== 'ALL') {
        baseParams.append('site_id', activeSiteId);
      }
      if (searchQuery.trim()) {
        baseParams.append('q', searchQuery.trim());
      }

      const rmParams = new URLSearchParams(baseParams);
      rmParams.append('stage', 'RM');
      const rejParams = new URLSearchParams(baseParams);
      rejParams.append('stage', 'REJECTED');

      const [rmRes, rejRes] = await Promise.all([
        fetch(`/api/v1/live-inventory?${rmParams.toString()}`),
        fetch(`/api/v1/live-inventory?${rejParams.toString()}`),
      ]);

      const rmRows = rmRes.ok ? (await rmRes.json()).data || [] : [];
      const rejRows = rejRes.ok ? (await rejRes.json()).data || [] : [];

      setStageCounts({ RM: rmRows.length, REJECTED: rejRows.length });
      setInventory(stageTab === 'RM' ? rmRows : rejRows);
    } catch (err) {
      console.error('Error fetching live inventory:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchPrerequisites = async () => {
    try {
      const siteQuery = activeSiteId && activeSiteId !== 'ALL' ? `site_id=${activeSiteId}` : '';
      const [itRes, whRes] = await Promise.all([
        fetch(`/api/v1/items?page_size=5000${isHqView ? '&all_sites=true&compact=true' : siteQuery ? `&${siteQuery}` : ''}`),
        fetch(`/api/v1/warehouses${siteQuery ? `?${siteQuery}` : ''}`),
      ]);
      if (itRes.ok) setItemsCatalog((await itRes.json()).data || []);
      if (whRes.ok) setWarehousesList((await whRes.json()).data || []);
    } catch (err) {
      console.error('Error fetching prerequisites:', err);
    }
  };

  const fetchReorderSuggestions = async () => {
    try {
      const q = activeSiteId && activeSiteId !== 'ALL' ? `?site_id=${activeSiteId}` : '';
      const res = await fetch(`/api/v1/stock/reorder${q}`);
      if (res.ok) {
        const json = await res.json();
        setReorderSuggestions(json.data || []);
      }
    } catch (err) {
      console.error('Error fetching reorder suggestions:', err);
    }
  };

  useEffect(() => {
    fetchPrerequisites();
    fetchReorderSuggestions();
  }, [activeSiteId]);

  useEffect(() => {
    fetchInventory();
  }, [stageTab, selectedWarehouse, activeSiteId, searchQuery]);

  const handleExportCSV = () => {
    if (inventory.length === 0) {
      showNotification('No inventory data to export for selected site', 'error');
      return;
    }

    const headers = [
      'Item Code',
      'Item Name',
      'Item Group',
      'Warehouse',
      'Stage',
      'Current Stock',
      'Booked',
      'On Hand',
      'Reorder Level',
      'Max Level',
      'Unit',
      ...(stageTab === 'REJECTED' ? ['Rejection Reason'] : []),
      'Alert',
    ];

    const rows = inventory.map((r) => [
      `"${r.item_code}"`,
      `"${r.item_name}"`,
      `"${r.item_group}"`,
      `"${r.warehouse_name}"`,
      `"${r.stage}"`,
      r.current_stock,
      r.booked,
      r.on_hand,
      r.reorder_level,
      r.max_level,
      `"${r.unit}"`,
      ...(stageTab === 'REJECTED' ? [`"${(r.rejection_reason || '').replace(/"/g, '""')}"`] : []),
      r.stage === 'REJECTED' ? '"REJECTED"' : r.is_reorder ? '"LOW STOCK"' : '"NORMAL"',
    ]);

    const timestamp = new Date().toISOString().split('T')[0];
    const siteSuffix = activeSiteId && activeSiteId !== 'ALL' ? `_${activeSiteId}` : '';
    const csvContent = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Live_Inventory_${stageTab}${siteSuffix}_${timestamp}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showNotification('CSV exported successfully!');
  };

  const handleSaveStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustFormData.warehouse_id) {
      showNotification('Please select a target warehouse', 'error');
      return;
    }
    if (!adjustFormData.stage) {
      showNotification('Please select a stage', 'error');
      return;
    }
    if (selectedAdjustItems.length === 0) {
      showNotification('Please select at least one item', 'error');
      return;
    }
    for (const row of selectedAdjustItems) {
      if (row.current_stock === '' || isNaN(parseFloat(row.current_stock))) {
        showNotification(`Please enter a valid stock quantity for ${row.item_code}`, 'error');
        return;
      }
    }

    setSubmittingAdjust(true);
    try {
      const results = await Promise.all(
        selectedAdjustItems.map(async (row) => {
          const res = await fetch('/api/v1/live-inventory', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              item_id: row.item_id,
              warehouse_id: adjustFormData.warehouse_id,
              stage: adjustFormData.stage,
              current_stock: parseFloat(row.current_stock) || 0,
              reason: adjustFormData.reason || '',
            }),
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error?.message || `Failed to save ${row.item_code}`);
          }
          return res;
        })
      );

      showNotification(`Inventory stock updated for ${results.length} item(s)!`);
      setIsAdjustModalOpen(false);
      setSelectedAdjustItems([]);
      fetchInventory();
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setSubmittingAdjust(false);
    }
  };

  const handleClearInventory = async (clearAll = false) => {
    if (!canClearData) return;
    const promptMsg = clearAll
      ? 'Are you sure you want to remove all live inventory records across all stages and warehouses?'
      : `Are you sure you want to remove live inventory for stage "${stageTab}"?`;
    if (!confirm(promptMsg)) return;

    try {
      const params = new URLSearchParams();
      if (!clearAll) {
        params.append('stage', stageTab);
        if (activeSiteId && activeSiteId !== 'ALL') params.append('site_id', activeSiteId);
        if (selectedWarehouse !== 'ALL') params.append('warehouse_id', selectedWarehouse);
      } else {
        // The API refuses an unfiltered delete unless it is explicitly confirmed
        // (the user already confirmed in the dialog above).
        params.append('confirm', 'DELETE_ALL');
      }
      const res = await fetch(`/api/v1/live-inventory?${params.toString()}`, { method: 'DELETE' });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        showNotification(json.message || 'Inventory records removed');
        fetchInventory();
      } else {
        showNotification(json.error?.message || 'Could not remove inventory records', 'error');
      }
    } catch (err: any) {
      showNotification(err.message, 'error');
    }
  };

  const openReorderModal = async () => {
    setIsReorderModalOpen(true);
    setReorderLoading(true);
    try {
      const q = activeSiteId && activeSiteId !== 'ALL' ? `?site_id=${activeSiteId}` : '';
      const res = await fetch(`/api/v1/stock/reorder${q}`);
      if (res.ok) {
        const json = await res.json();
        setReorderSuggestions(json.data || []);
      } else {
        showNotification('Failed to load reorder suggestions', 'error');
      }
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setReorderLoading(false);
    }
  };

  const handleGenerateReorderIndents = async () => {
    setReorderGenerating(true);
    try {
      const res = await fetch('/api/v1/stock/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          site_id: activeSiteId && activeSiteId !== 'ALL' ? activeSiteId : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Failed to generate reorder indents');
      const count = json.createdCount ?? (json.data?.length || 0);
      showNotification(
        count > 0
          ? `Generated ${count} draft Purchase Indent(s) for low stock`
          : 'All low-stock items already have open indents'
      );
      setIsReorderModalOpen(false);
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setReorderGenerating(false);
    }
  };

  const lowStockCount = inventory.filter((i) => i.is_reorder).length;
  const reorderCount = reorderSuggestions.length;
  const baseDisplayed = showReorderOnly ? inventory.filter((i) => i.is_reorder) : inventory;
  const displayedInventory =
    !qtySort.key
      ? baseDisplayed
      : [...baseDisplayed].sort((a, b) => {
          const k = qtySort.key!;
          const av = Number((a as any)[k] || 0);
          const bv = Number((b as any)[k] || 0);
          return qtySort.dir === 'asc' ? av - bv : bv - av;
        });

  return (
    <div className="flex flex-col min-h-screen bg-[#F8FAFC]">
      {/* Toast Notification */}
      {notification && (
        <div
          className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg border text-sm font-medium transition-all ${
            notification.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
              : 'bg-rose-50 border-rose-300 text-rose-800'
          }`}
        >
          {notification.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0" />
          )}
          <span>{notification.message}</span>
        </div>
      )}

      {/* Top Header / Breadcrumbs */}
      <div className="bg-white border-b border-slate-200 px-6 py-3 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="text-sm font-semibold text-slate-500">Inventory</span>
          <span className="text-sm font-bold text-slate-300">|</span>
          <span className="text-base font-bold text-slate-900">Live Inventory</span>
          {isHqView && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
              Central Warehouse (HQ View)
            </span>
          )}
          <button
            onClick={fetchInventory}
            disabled={loading}
            title="Reload Inventory"
            className="p-1.5 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-full transition-colors ml-1"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Toolbar Controls */}
        <div className="flex items-center flex-wrap gap-3 text-xs">
          {/* Warehouse Selector */}
          <div className="relative">
            <select
              value={selectedWarehouse}
              onChange={(e) => {
                setSelectedWarehouse(e.target.value);
                setActiveWarehouseId(e.target.value === 'ALL' ? null : e.target.value);
              }}
              className="h-8 pl-7 pr-7 text-xs font-semibold bg-white border border-slate-300 rounded text-slate-700 hover:border-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer appearance-none shadow-2xs"
            >
              <option value="ALL">All Warehouses</option>
              {warehousesList.map((wh) => (
                <option key={wh.id} value={wh.id}>
                  {wh.name}
                </option>
              ))}
            </select>
            <Building2 className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2.5 pointer-events-none" />
            <ChevronDown className="w-3 h-3 text-slate-400 absolute right-2 top-2.5 pointer-events-none" />
          </div>

          {/* Search Input */}
          <div className="relative w-48 lg:w-56">
            <input
              type="text"
              placeholder="Search items..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-8 pl-7 pr-7 text-xs bg-white border border-slate-300 rounded text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 shadow-2xs"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2.5 pointer-events-none" />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} className="absolute right-2 top-2 text-slate-400 hover:text-slate-600">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* + Add / Adjust Stock Button */}
          <button
            disabled={!canPostStock}
            title={canPostStock ? 'Adjust live stock' : 'Requires [canPostStockMovement] responsibility'}
            onClick={() => {
              const defaultWh =
                selectedWarehouse && selectedWarehouse !== 'ALL' && !selectedWarehouse.includes(',')
                  ? selectedWarehouse
                  : warehousesList[0]?.id || '';
              setAdjustFormData({
                item_id: '',
                warehouse_id: defaultWh,
                stage: 'RM',
                current_stock: '' as any,
                booked: '' as any,
                subcon_qty: '' as any,
                reorder_level: '' as any,
                max_level: '' as any,
                reason: '',
              });
              setSelectedAdjustItems([]);
              setItemModalSearch('');
              setIsItemDropdownOpen(false);
              setIsAdjustModalOpen(true);
            }}
            className="h-8 px-3.5 bg-[#1E293B] hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold rounded flex items-center gap-1.5 shadow-2xs transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Adjust Stock</span>
          </button>

          {/* Phase 2 Reorder Suggestions Trigger */}
          <button
            type="button"
            disabled={!canReorder}
            title={canReorder ? 'Check low-stock reorder suggestions' : 'Requires [canWrite] responsibility'}
            onClick={openReorderModal}
            className="h-8 px-3 bg-amber-50 hover:bg-amber-100 disabled:opacity-40 disabled:cursor-not-allowed border border-amber-300 text-amber-800 font-semibold rounded flex items-center gap-1.5 shadow-2xs transition-colors"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
            <span>Reorder Check</span>
            {reorderCount > 0 && (
              <span className="px-1.5 py-0.2 bg-amber-600 text-white rounded-full text-[10px]">
                {reorderCount}
              </span>
            )}
          </button>



          {/* Clear / Reset Inventory Button — only available for Central and HQ */}
          {canClearData && (
            <button
              onClick={() => handleClearInventory(false)}
              title="Remove records for this stage"
              className="h-8 px-2.5 bg-white hover:bg-rose-50 border border-slate-300 hover:border-rose-300 text-slate-600 hover:text-rose-600 font-semibold rounded flex items-center gap-1 shadow-2xs transition-colors text-xs"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-500" />
              <span className="hidden sm:inline">Clear Data</span>
            </button>
          )}

          {/* Export CSV Button */}
          <button
            onClick={handleExportCSV}
            title="Download CSV"
            className="w-8 h-8 flex items-center justify-center text-slate-600 hover:text-blue-600 hover:bg-slate-100 rounded border border-slate-300 bg-white transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Stage Tabs (RM | Rejected) */}
      <div className="bg-white border-b border-slate-200 px-6 flex items-center justify-between">
        <div className="flex items-center space-x-1">
          {[
            { id: 'RM' as const, label: 'Raw Material (RM)', count: stageCounts.RM },
            { id: 'REJECTED' as const, label: 'Rejected / Quarantine', count: stageCounts.REJECTED },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStageTab(tab.id)}
              className={`py-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 transition-colors cursor-pointer ${
                stageTab === tab.id
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  tab.id === 'REJECTED' && tab.count > 0
                    ? 'bg-rose-100 text-rose-700'
                    : stageTab === tab.id
                    ? 'bg-blue-100 text-blue-700'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Low Stock Beacon indicator (clickable filter to low-stock items) */}
        {lowStockCount > 0 && (
          <button
            type="button"
            onClick={() => {
              setShowReorderOnly((prev) => !prev);
              tableContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            title={
              showReorderOnly
                ? 'Click to show all inventory items'
                : 'Click to filter to items at or below reorder level'
            }
            className={`flex items-center gap-1.5 text-xs px-3 py-1 rounded-full border font-medium transition-colors cursor-pointer ${
              showReorderOnly
                ? 'bg-amber-600 text-white border-amber-700 hover:bg-amber-700'
                : 'text-amber-700 bg-amber-50 border-amber-200 hover:bg-amber-100'
            }`}
          >
            <AlertTriangle className={`w-3.5 h-3.5 ${showReorderOnly ? 'text-white' : 'text-amber-500'}`} />
            <span>
              {showReorderOnly
                ? `Showing ${lowStockCount} reorder items · Clear ×`
                : `${lowStockCount} items at or below reorder level`}
            </span>
          </button>
        )}
      </div>

      {/* Data Table */}
      <div className="p-6" ref={tableContainerRef}>
        <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Item Code</th>
                  <th className="py-3 px-4">Item Details</th>
                  <th className="py-3 px-4">Item Group</th>
                  <th className="py-3 px-4">Warehouse</th>
                  {(
                    [
                      { key: 'current_stock', label: 'Current Stock' },
                      { key: 'booked', label: 'Booked' },
                      { key: 'on_hand', label: 'On Hand' },
                      { key: 'reorder_level', label: 'Reorder Level' },
                      { key: 'max_level', label: 'Max Level' },
                    ] as const
                  ).map(({ key, label }) => (
                    <th key={key} className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => toggleQtySort(key)}
                        title={`Sort by ${label} quantity (Ascending / Descending)`}
                        className="inline-flex items-center justify-end gap-1 hover:text-blue-700 cursor-pointer ml-auto"
                      >
                        <span>{label}</span>
                        {qtySort.key === key ? (
                          qtySort.dir === 'asc' ? (
                            <ArrowUp className="w-3.5 h-3.5 text-blue-600" />
                          ) : (
                            <ArrowDown className="w-3.5 h-3.5 text-blue-600" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                        )}
                      </button>
                    </th>
                  ))}
                  {stageTab === 'REJECTED' && (
                    <th className="py-3 px-4 min-w-[240px]">Rejection Reason</th>
                  )}
                  <th className="py-3 px-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={stageTab === 'REJECTED' ? 11 : 10} className="py-12 text-center text-slate-400">
                      Loading inventory records...
                    </td>
                  </tr>
                ) : displayedInventory.length === 0 ? (
                  <tr>
                    <td colSpan={stageTab === 'REJECTED' ? 11 : 10} className="py-16 text-center">
                      <Package className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <div className="text-slate-500 font-semibold">No inventory records found</div>
                      <p className="text-slate-400 text-[11px] mt-0.5">
                        Adjust stock or record an Inward GRN transaction to populate inventory.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setAdjustFormData({
                            item_id: '',
                            warehouse_id: '',
                            stage: '',
                            current_stock: '' as any,
                            booked: '' as any,
                            subcon_qty: '' as any,
                            reorder_level: '' as any,
                            max_level: '' as any,
                            reason: '',
                          });
                          setIsAdjustModalOpen(true);
                        }}
                        className="mt-3 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Stock for {stageTab}</span>
                      </button>
                    </td>
                  </tr>
                ) : (
                  displayedInventory.map((row) => (
                    <tr
                      key={row.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        row.is_reorder && row.stage !== 'REJECTED' ? 'bg-amber-50/40' : ''
                      }`}
                    >
                      <td className="py-3 px-4 font-mono font-bold text-blue-700">{row.item_code}</td>
                      <td className="py-3 px-4 font-medium text-slate-900">{row.item_name}</td>
                      <td className="py-3 px-4 text-slate-600">
                        <span className="px-2 py-0.5 rounded bg-slate-100 font-medium text-[11px]">
                          {row.item_group}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        <div className="font-medium">{row.warehouse_name}</div>
                        <div className="text-[10px] text-slate-400">{row.site_name}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                        {row.current_stock} <span className="text-[10px] font-normal text-slate-400">{row.unit}</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-600">{row.booked}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700">{row.on_hand}</td>
                      <td className="py-3 px-4 text-right font-mono text-slate-500">{row.reorder_level}</td>
                      <td className="py-3 px-4 text-right font-mono text-slate-500">{row.max_level}</td>
                      {stageTab === 'REJECTED' && (
                        <td className="py-3 px-4 align-top">
                          {row.rejection_reasons && row.rejection_reasons.length > 0 ? (
                            <div className="space-y-1">
                              {row.rejection_reasons.map((rej, rIdx) => (
                                <div
                                  key={rIdx}
                                  className="inline-flex flex-wrap items-center gap-1.5 px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-[11px] text-rose-900 mr-1"
                                >
                                  <span className="font-semibold">{rej.reason}</span>
                                  {typeof rej.qty === 'number' && rej.qty > 0 && (
                                    <span className="font-mono text-[10px] text-rose-700">
                                      ({rej.qty} {rej.unit || row.unit})
                                    </span>
                                  )}
                                  {rej.grn_no && (
                                    <span className="font-mono text-[10px] px-1 rounded bg-white/80 border border-rose-200 text-rose-700">
                                      {rej.grn_no}
                                    </span>
                                  )}
                                  {rej.remarks && (
                                    <span className="text-[10px] text-slate-600 italic">
                                      — {rej.remarks}
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          ) : row.rejection_reason ? (
                            <span className="inline-block px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-[11px] font-medium text-rose-800">
                              {row.rejection_reason}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">No reason recorded</span>
                          )}
                        </td>
                      )}
                      <td className="py-3 px-4 text-center">
                        {row.stage === 'REJECTED' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                            <span>REJECTED</span>
                          </span>
                        ) : row.is_reorder ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                            <AlertTriangle className="w-3 h-3 text-amber-600" />
                            <span>REORDER</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                            <span>OPTIMAL</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Footer stats */}
          <div className="bg-slate-50 px-6 py-2.5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 font-medium">
            <span>Total Listed Records: {inventory.length}</span>
            <span>
              Total On Hand:{' '}
              <strong className="font-mono text-slate-900">
                {inventory.reduce((sum, r) => sum + r.on_hand, 0)}
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* Add / Adjust Stock Modal */}
      {isAdjustModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <div className="flex items-center gap-3">
                <h3 className="text-base font-bold text-slate-900">Add / Adjust Inventory Stock</h3>
                <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setAdjustTab('single')}
                    className={`px-2.5 py-1 rounded transition-colors ${
                      adjustTab === 'single' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Single Item
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAdjustTab('csv');
                      if (!csvWarehouseId) {
                        setCsvWarehouseId(
                          selectedWarehouse && selectedWarehouse !== 'ALL'
                            ? selectedWarehouse
                            : warehousesList[0]?.id || ''
                        );
                      }
                      setCsvStage(stageTab || 'RM');
                    }}
                    className={`px-2.5 py-1 rounded transition-colors flex items-center gap-1 ${
                      adjustTab === 'csv' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Upload className="w-3 h-3" />
                    <span>Upload CSV</span>
                  </button>
                </div>
              </div>
              <button onClick={() => setIsAdjustModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {adjustTab === 'csv' ? (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Target Warehouse *</label>
                    <select
                      value={csvWarehouseId}
                      onChange={(e) => setCsvWarehouseId(e.target.value)}
                      className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                    >
                      <option value="">Select Warehouse</option>
                      {warehousesList.map((wh) => (
                        <option key={wh.id} value={wh.id}>
                          {wh.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Stage *</label>
                    <select
                      value={csvStage}
                      onChange={(e) => setCsvStage(e.target.value)}
                      className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 font-semibold"
                    >
                      <option value="RM">Raw Material (RM)</option>
                      <option value="REJECTED">Rejected / Quarantine</option>
                    </select>
                  </div>
                </div>

                <div className="border-2 border-dashed border-slate-300 rounded-lg p-4 bg-slate-50 text-center space-y-2">
                  <Upload className="w-6 h-6 text-blue-600 mx-auto" />
                  <div className="font-semibold text-slate-700">
                    {csvFileName ? `Loaded: ${csvFileName}` : 'Upload Stock Adjustment CSV'}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Required columns: <span className="font-mono font-semibold">Item Code, Item Details, Item Group, Current Stock</span>
                  </p>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <label className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded font-semibold cursor-pointer">
                      <span>Choose CSV File</span>
                      <input
                        type="file"
                        accept=".csv"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setCsvFileName(file.name);
                          const text = await file.text();
                          const { rows } = parseCsvText(text);
                          const catalogCodes = new Set(
                            itemsCatalog.map((i) => String(i.item_code || '').trim().toLowerCase())
                          );
                          const parsed = rows.map((r) => {
                            const code = String(r['Item Code'] || r['item_code'] || '').trim();
                            const details = String(r['Item Details'] || r['item_details'] || r['Item Name'] || '').trim();
                            const grp = String(r['Item Group'] || r['item_group'] || '').trim();
                            const rawQty = String(r['Current Stock'] ?? r['current_stock'] ?? '').trim();
                            const qty = Number(rawQty);
                            const matched = code !== '' && catalogCodes.has(code.toLowerCase());
                            const validQty = rawQty !== '' && Number.isFinite(qty) && qty >= 0;
                            return {
                              item_code: code,
                              item_details: details,
                              item_group: grp,
                              current_stock: validQty ? qty : rawQty,
                              valid: matched && validQty,
                              note: !matched ? 'Item code not found' : !validQty ? 'Invalid quantity' : 'Ready',
                            };
                          });
                          setCsvRows(parsed);
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const sample = 'Item Code,Item Details,Item Group,Current Stock\nITM-0001,Sample Item,Raw Material,100\n';
                        const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'live_inventory_adjust_sample.csv';
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        setTimeout(() => URL.revokeObjectURL(url), 1000);
                      }}
                      className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 rounded font-semibold inline-flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Sample CSV</span>
                    </button>
                  </div>
                </div>

                {csvRows.length > 0 && (
                  <div className="border border-slate-200 rounded max-h-48 overflow-y-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-slate-100 text-slate-700 font-semibold sticky top-0">
                        <tr>
                          <th className="p-2">Item Code</th>
                          <th className="p-2">Item Details</th>
                          <th className="p-2">Item Group</th>
                          <th className="p-2 text-right">Current Stock</th>
                          <th className="p-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {csvRows.map((r, i) => (
                          <tr key={i} className={r.valid ? 'bg-white' : 'bg-rose-50/60'}>
                            <td className="p-2 font-mono font-semibold">{r.item_code || '-'}</td>
                            <td className="p-2">{r.item_details || '-'}</td>
                            <td className="p-2">{r.item_group || '-'}</td>
                            <td className="p-2 text-right font-mono">{r.current_stock}</td>
                            <td className={`p-2 font-semibold ${r.valid ? 'text-emerald-700' : 'text-rose-600'}`}>
                              {r.note}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setIsAdjustModalOpen(false)}
                    className="px-4 py-2 border border-slate-300 text-slate-700 font-semibold rounded hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={submittingCsv || !csvWarehouseId || csvRows.filter((r) => r.valid).length === 0}
                    onClick={async () => {
                      setSubmittingCsv(true);
                      try {
                        const validRows = csvRows
                          .filter((r) => r.valid)
                          .map((r) => ({ item_code: r.item_code, current_stock: Number(r.current_stock) }));
                        const res = await fetch('/api/v1/live-inventory/bulk-adjust', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            warehouse_id: csvWarehouseId,
                            stage: csvStage,
                            rows: validRows,
                          }),
                        });
                        const data = await res.json();
                        if (!res.ok) throw new Error(data.error?.message || 'Bulk CSV adjustment failed');
                        showNotification(data.message || 'Bulk stock adjustment applied!');
                        setIsAdjustModalOpen(false);
                        setCsvRows([]);
                        setCsvFileName('');
                        fetchInventory();
                      } catch (err: any) {
                        showNotification(err.message, 'error');
                      } finally {
                        setSubmittingCsv(false);
                      }
                    }}
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold rounded shadow-2xs"
                  >
                    {submittingCsv ? 'Applying...' : `Apply CSV (${csvRows.filter((r) => r.valid).length})`}
                  </button>
                </div>
              </div>
            ) : (
            <form onSubmit={handleSaveStock} className="space-y-4 text-xs">
              {/* 1. Target Warehouse & Stage first */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Target Warehouse *</label>
                  <select
                    required
                    value={adjustFormData.warehouse_id}
                    onChange={(e) => setAdjustFormData({ ...adjustFormData, warehouse_id: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="">Select Warehouse</option>
                    {warehousesList.map((wh) => (
                      <option key={wh.id} value={wh.id}>
                        {wh.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Stage *</label>
                  <select
                    required
                    value={adjustFormData.stage}
                    onChange={(e) => setAdjustFormData({ ...adjustFormData, stage: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 font-semibold"
                  >
                    <option value="RM">Raw Material (RM)</option>
                    <option value="WIP">Work In Progress (WIP)</option>
                    <option value="FG">Finished Goods (FG)</option>
                    <option value="REJECTED">Rejected / Quarantine</option>
                  </select>
                </div>
              </div>

              {/* 2. Merged Searchable Multi-Select Item Dropdown */}
              <div className="relative">
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-semibold text-slate-700">
                    Select Items <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-[11px] text-slate-400">
                    {selectedAdjustItems.length} selected ({itemsCatalog.length} total)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsItemDropdownOpen((prev) => !prev)}
                  className="w-full h-9 px-3 border border-slate-300 rounded bg-white text-left flex items-center justify-between hover:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <span className="truncate text-slate-700">
                    {selectedAdjustItems.length === 0
                      ? 'Click to search & select multiple items...'
                      : `${selectedAdjustItems.length} item(s) selected`}
                  </span>
                  <span className="text-[10px] text-slate-400 ml-2">▼</span>
                </button>

                {isItemDropdownOpen && (
                  <div className="mt-1 border border-slate-200 rounded-lg shadow-lg bg-white overflow-hidden z-20">
                    <div className="p-2 border-b border-slate-100 bg-slate-50 relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-4 top-4.5" />
                      <input
                        type="text"
                        placeholder="Search items by code or name..."
                        value={itemModalSearch}
                        onChange={(e) => setItemModalSearch(e.target.value)}
                        className="w-full h-8 pl-7 pr-3 border border-slate-300 rounded bg-white focus:ring-1 focus:ring-blue-500 text-xs"
                        autoFocus
                      />
                    </div>
                    <div className="max-h-44 overflow-y-auto divide-y divide-slate-100">
                      {itemsCatalog
                        .filter((i) => {
                          const q = itemModalSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            (i.item_code || '').toLowerCase().includes(q) ||
                            (i.name || '').toLowerCase().includes(q)
                          );
                        })
                        .slice(0, 100)
                        .map((i) => {
                          const isChecked = selectedAdjustItems.some((s) => s.item_id === i.id);
                          return (
                            <label
                              key={i.id}
                              className={`flex items-center gap-2.5 px-3 py-2 cursor-pointer hover:bg-blue-50/70 ${
                                isChecked ? 'bg-blue-50' : ''
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => {
                                  setSelectedAdjustItems((prev) =>
                                    isChecked
                                      ? prev.filter((s) => s.item_id !== i.id)
                                      : [...prev, { item_id: i.id, item_code: i.item_code || '', name: i.name || '', current_stock: '' }]
                                  );
                                }}
                                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                              />
                              <span className="font-mono font-semibold text-[11px] text-blue-700 flex-shrink-0">
                                {i.item_code}
                              </span>
                              <span className="text-slate-700 truncate">{i.name}</span>
                            </label>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>

              {/* 3. Separate Current Stock Quantity Input per Selected Item */}
              {selectedAdjustItems.length > 0 && (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="bg-slate-50 px-3 py-1.5 border-b border-slate-200 text-[11px] font-bold text-slate-600 flex justify-between">
                    <span>Selected Items &amp; Current Stock Quantity</span>
                    <span>{selectedAdjustItems.length} item(s)</span>
                  </div>
                  <div className="max-h-48 overflow-y-auto divide-y divide-slate-100">
                    {selectedAdjustItems.map((row) => (
                      <div key={row.item_id} className="px-3 py-2 flex items-center justify-between gap-2 bg-white">
                        <div className="min-w-0 flex-1">
                          <div className="font-mono font-semibold text-[11px] text-blue-700">{row.item_code}</div>
                          <div className="text-[11px] text-slate-600 truncate">{row.name}</div>
                        </div>
                        <input
                          type="number"
                          step="any"
                          required
                          placeholder="Qty *"
                          value={row.current_stock}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSelectedAdjustItems((prev) =>
                              prev.map((item) =>
                                item.item_id === row.item_id ? { ...item, current_stock: val } : item
                              )
                            );
                          }}
                          className="w-28 h-8 px-2.5 border border-slate-300 rounded font-mono text-xs focus:ring-1 focus:ring-blue-500"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedAdjustItems((prev) => prev.filter((item) => item.item_id !== row.item_id))
                          }
                          className="p-1 text-slate-400 hover:text-rose-600"
                          title="Remove item"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {adjustFormData.stage === 'REJECTED' && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Rejection Reason
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Damaged on arrival, Wrong specification..."
                    value={adjustFormData.reason || ''}
                    onChange={(e) =>
                      setAdjustFormData({ ...adjustFormData, reason: e.target.value })
                    }
                    className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsAdjustModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 font-semibold rounded hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingAdjust}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded shadow-2xs"
                >
                  {submittingAdjust ? 'Saving...' : 'Save Stock Record'}
                </button>
              </div>
            </form>
            )}
          </div>
        </div>
      )}

      {/* Low-Stock Reorder Preview & Indent Generator Modal */}
      {isReorderModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Low-Stock Reorder Preview
                </h3>
                <p className="text-xs text-slate-500">
                  Purchasable items at or below reorder level after subtracting open Purchase Indents.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsReorderModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {reorderLoading ? (
              <div className="py-10 text-center text-xs text-slate-500">
                <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
                <span>Calculating reorder suggestions...</span>
              </div>
            ) : reorderSuggestions.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                All purchasable raw-material stock levels are healthy or covered by open indents.
              </div>
            ) : (
              <div className="border border-slate-200 rounded-lg overflow-x-auto max-h-72 mb-4 text-xs">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="p-2.5">Item</th>
                      <th className="p-2.5 text-right">Available</th>
                      <th className="p-2.5 text-right">Reorder</th>
                      <th className="p-2.5 text-right">Open Indent</th>
                      <th className="p-2.5 text-right">Suggested Qty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reorderSuggestions.map((s: any, idx: number) => (
                      <tr key={`${s.site_id}-${s.item_id}-${idx}`}>
                        <td className="p-2.5 font-medium text-slate-900">
                          {s.item_code} - {s.item_name}
                        </td>
                        <td className="p-2.5 text-right font-mono">{s.available_stock}</td>
                        <td className="p-2.5 text-right font-mono">{s.reorder_level}</td>
                        <td className="p-2.5 text-right font-mono text-slate-500">{s.open_indent_qty}</td>
                        <td className="p-2.5 text-right font-mono font-bold text-amber-700">
                          {s.suggested_qty} {s.unit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setIsReorderModalOpen(false)}
                className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded"
              >
                Close
              </button>
              <button
                type="button"
                disabled={reorderGenerating || reorderSuggestions.length === 0}
                onClick={handleGenerateReorderIndents}
                className="px-5 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-semibold rounded"
              >
                {reorderGenerating ? 'Generating...' : 'Generate Draft Purchase Indents'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
