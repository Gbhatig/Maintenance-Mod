'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Package,
  Search,
  Filter,
  Download,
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
} from 'lucide-react';
import { useSiteContext } from '@/context/SiteContext';
import { useCurrentUser } from '@/context/UserContext';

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
  updated_at: string;
}

export default function LiveInventoryPage() {
  const { activeSiteId, sites, activeWarehouseId, setActiveWarehouseId } = useSiteContext();
  const { hasPermission } = useCurrentUser();
  const canPostStock = hasPermission('INVENTORY_LIVE', 'canPostStockMovement');
  const canReorder = hasPermission('INVENTORY_LIVE', 'canWrite');

  const [stageTab, setStageTab] = useState<'RM' | 'WIP' | 'FG' | 'REJECTED'>('RM');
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
  });
  const [itemsCatalog, setItemsCatalog] = useState<any[]>([]);
  const [warehousesList, setWarehousesList] = useState<any[]>([]);
  const [submittingAdjust, setSubmittingAdjust] = useState(false);

  // Phase 2 Reorder Preview & Indent Generator Modal
  const [isReorderModalOpen, setIsReorderModalOpen] = useState(false);
  const [reorderLoading, setReorderLoading] = useState(false);
  const [reorderGenerating, setReorderGenerating] = useState(false);
  const [reorderSuggestions, setReorderSuggestions] = useState<any[]>([]);

  // Notification
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const showNotification = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  const fetchInventory = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.append('stage', stageTab);
      if (selectedWarehouse && selectedWarehouse !== 'ALL') {
        params.append('warehouse_id', selectedWarehouse);
      } else if (activeSiteId && activeSiteId !== 'ALL') {
        params.append('site_id', activeSiteId);
      }
      if (searchQuery.trim()) {
        params.append('q', searchQuery.trim());
      }

      const res = await fetch(`/api/v1/live-inventory?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setInventory(json.data || []);
      }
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
        fetch(`/api/v1/items?page_size=100${siteQuery ? `&${siteQuery}` : ''}`),
        fetch(`/api/v1/warehouses${siteQuery ? `?${siteQuery}` : ''}`),
      ]);
      if (itRes.ok) setItemsCatalog((await itRes.json()).data || []);
      if (whRes.ok) setWarehousesList((await whRes.json()).data || []);
    } catch (err) {
      console.error('Error fetching prerequisites:', err);
    }
  };

  useEffect(() => {
    fetchPrerequisites();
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
      'Subcon Qty',
      'Reorder Level',
      'Max Level',
      'Unit',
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
      r.subcon_qty,
      r.reorder_level,
      r.max_level,
      `"${r.unit}"`,
      r.is_reorder ? '"LOW STOCK"' : '"NORMAL"',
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
    if (!adjustFormData.item_id) {
      showNotification('Please select an item', 'error');
      return;
    }
    if (!adjustFormData.warehouse_id) {
      showNotification('Please select a target warehouse', 'error');
      return;
    }
    if (!adjustFormData.stage) {
      showNotification('Please select a stage', 'error');
      return;
    }
    if (adjustFormData.current_stock === '' || isNaN(parseFloat(adjustFormData.current_stock as any))) {
      showNotification('Please enter a valid stock quantity', 'error');
      return;
    }

    setSubmittingAdjust(true);
    try {
      const payload = {
        ...adjustFormData,
        current_stock: parseFloat(adjustFormData.current_stock as any) || 0,
        booked: parseFloat(adjustFormData.booked as any) || 0,
        subcon_qty: parseFloat(adjustFormData.subcon_qty as any) || 0,
        reorder_level: parseFloat(adjustFormData.reorder_level as any) || 0,
        max_level: parseFloat(adjustFormData.max_level as any) || 0,
      };

      const res = await fetch('/api/v1/live-inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error?.message || 'Failed to save inventory');
      }

      showNotification('Inventory stock updated successfully!');
      setIsAdjustModalOpen(false);
      fetchInventory();
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setSubmittingAdjust(false);
    }
  };

  const handleClearInventory = async (clearAll = false) => {
    const promptMsg = clearAll
      ? 'Are you sure you want to remove all live inventory records across all stages and warehouses?'
      : `Are you sure you want to remove live inventory for stage "${stageTab}"?`;
    if (!confirm(promptMsg)) return;

    try {
      const params = new URLSearchParams();
      if (!clearAll) {
        params.append('stage', stageTab);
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
              setAdjustFormData({
                item_id: '',
                warehouse_id: '',
                stage: '',
                current_stock: '' as any,
                booked: '' as any,
                subcon_qty: '' as any,
                reorder_level: '' as any,
                max_level: '' as any,
              });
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
            {lowStockCount > 0 && (
              <span className="px-1.5 py-0.2 bg-amber-600 text-white rounded-full text-[10px]">
                {lowStockCount}
              </span>
            )}
          </button>

          <Link
            href="/inventory/cutting-plans"
            className="h-8 px-3 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-semibold rounded flex items-center gap-1.5 shadow-2xs transition-colors"
          >
            <span>Cutting &amp; Returns</span>
          </Link>

          {/* Clear / Reset Inventory Button */}
          <button
            onClick={() => handleClearInventory(false)}
            title="Remove records for this stage"
            className="h-8 px-2.5 bg-white hover:bg-rose-50 border border-slate-300 hover:border-rose-300 text-slate-600 hover:text-rose-600 font-semibold rounded flex items-center gap-1 shadow-2xs transition-colors text-xs"
          >
            <Trash2 className="w-3.5 h-3.5 text-rose-500" />
            <span className="hidden sm:inline">Clear Data</span>
          </button>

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

      {/* Stage Tabs (RM | WIP | FG | Rejected) */}
      <div className="bg-white border-b border-slate-200 px-6 flex items-center justify-between">
        <div className="flex items-center space-x-1">
          {[
            { id: 'RM', label: 'Raw Material (RM)', countBadge: 'RM' },
            { id: 'WIP', label: 'Work In Progress (WIP)', countBadge: 'WIP' },
            { id: 'FG', label: 'Finished Goods (FG)', countBadge: 'FG' },
            { id: 'REJECTED', label: 'Rejected / Quarantine', countBadge: 'REJ' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStageTab(tab.id as any)}
              className={`py-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 transition-colors cursor-pointer ${
                stageTab === tab.id
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
              }`}
            >
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Low Stock Beacon indicator */}
        {lowStockCount > 0 && (
          <div className="flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200 font-medium">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
            <span>{lowStockCount} items at or below reorder level</span>
          </div>
        )}
      </div>

      {/* Data Table */}
      <div className="p-6">
        <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Item Code</th>
                  <th className="py-3 px-4">Item Details</th>
                  <th className="py-3 px-4">Item Group</th>
                  <th className="py-3 px-4">Warehouse</th>
                  <th className="py-3 px-4 text-right">Current Stock</th>
                  <th className="py-3 px-4 text-right">Booked</th>
                  <th className="py-3 px-4 text-right">On Hand</th>
                  <th className="py-3 px-4 text-right">Subcon Qty</th>
                  <th className="py-3 px-4 text-right">Reorder Level</th>
                  <th className="py-3 px-4 text-right">Max Level</th>
                  <th className="py-3 px-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={11} className="py-12 text-center text-slate-400">
                      Loading inventory records...
                    </td>
                  </tr>
                ) : inventory.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-16 text-center">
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
                  inventory.map((row) => (
                    <tr
                      key={row.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        row.is_reorder ? 'bg-amber-50/40' : ''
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
                      <td className="py-3 px-4 text-right font-mono text-slate-600">{row.subcon_qty}</td>
                      <td className="py-3 px-4 text-right font-mono text-slate-500">{row.reorder_level}</td>
                      <td className="py-3 px-4 text-right font-mono text-slate-500">{row.max_level}</td>
                      <td className="py-3 px-4 text-center">
                        {row.is_reorder ? (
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
              <h3 className="text-base font-bold text-slate-900">Add / Adjust Inventory Stock</h3>
              <button onClick={() => setIsAdjustModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveStock} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Select Item *</label>
                <select
                  required
                  value={adjustFormData.item_id}
                  onChange={(e) => setAdjustFormData({ ...adjustFormData, item_id: e.target.value })}
                  className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                >
                  <option value="">Select Item...</option>
                  {itemsCatalog.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.item_code} - {i.name}
                    </option>
                  ))}
                </select>
              </div>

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
                    <option value="">Select Stage</option>
                    <option value="RM">Raw Material (RM)</option>
                    <option value="WIP">Work In Progress (WIP)</option>
                    <option value="FG">Finished Goods (FG)</option>
                    <option value="REJECTED">Rejected / Quarantine</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Current Stock Quantity <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={adjustFormData.current_stock ?? ''}
                    onChange={(e) =>
                      setAdjustFormData({ ...adjustFormData, current_stock: e.target.value === '' ? ('' as any) : parseFloat(e.target.value) })
                    }
                    className="w-full h-9 px-3 border border-slate-300 rounded font-mono focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Booked Quantity</label>
                  <input
                    type="number"
                    step="any"
                    value={adjustFormData.booked ?? ''}
                    onChange={(e) =>
                      setAdjustFormData({ ...adjustFormData, booked: e.target.value === '' ? ('' as any) : parseFloat(e.target.value) })
                    }
                    className="w-full h-9 px-3 border border-slate-300 rounded font-mono focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Reorder Level Threshold</label>
                  <input
                    type="number"
                    step="any"
                    value={adjustFormData.reorder_level ?? ''}
                    onChange={(e) =>
                      setAdjustFormData({ ...adjustFormData, reorder_level: e.target.value === '' ? ('' as any) : parseFloat(e.target.value) })
                    }
                    className="w-full h-9 px-3 border border-slate-300 rounded font-mono focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Maximum Capacity</label>
                  <input
                    type="number"
                    step="any"
                    value={adjustFormData.max_level ?? ''}
                    onChange={(e) =>
                      setAdjustFormData({ ...adjustFormData, max_level: e.target.value === '' ? ('' as any) : parseFloat(e.target.value) })
                    }
                    className="w-full h-9 px-3 border border-slate-300 rounded font-mono focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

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
