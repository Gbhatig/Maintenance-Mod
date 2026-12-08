'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
  Truck,
  ArrowRight,
  Plus,
  RefreshCw,
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  Building2,
  Package,
  Boxes,
  Trash2,
  X,
  ChevronDown,
  ChevronUp,
  Clock,
  User,
  FileText,
  Layers,
  Sparkles,
  Download,
} from 'lucide-react';
import { useSiteContext } from '@/context/SiteContext';

interface TransferLine {
  id?: string;
  item_id: string;
  item_code?: string | null;
  item_name?: string | null;
  unit?: string | null;
  stage: string;
  qty: number;
}

interface StockTransfer {
  id: string;
  transfer_no: string;
  status: string;
  src_warehouse_id: string;
  src_warehouse_name: string | null;
  dest_warehouse_id: string;
  dest_warehouse_name: string | null;
  notes?: string | null;
  actor?: string | null;
  created_at: string;
  lines: TransferLine[];
}

interface Warehouse {
  id: string;
  name: string;
  code?: string | null;
  type: string;
  siteId?: string;
  site?: {
    id: string;
    name: string;
    code: string;
  } | null;
}

interface SiteOption {
  id: string;
  name: string;
  code: string;
  isGlobal?: boolean;
}

interface Item {
  id: string;
  itemCode: string;
  name: string;
  unit: string;
  itemType?: string;
}

interface FormLine {
  itemId: string;
  stage: string;
  qty: string;
}

export default function MaterialTransfersPage() {
  const { activeSiteId } = useSiteContext();

  // Data states
  const [transfers, setTransfers] = useState<StockTransfer[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [sites, setSites] = useState<SiteOption[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [liveInventory, setLiveInventory] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [linkingSiteId, setLinkingSiteId] = useState<string | null>(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedWarehouseFilter, setSelectedWarehouseFilter] = useState<string>('ALL');
  const [expandedTransferIds, setExpandedTransferIds] = useState<Set<string>>(new Set());

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Requisition Form
  const [srcWarehouseId, setSrcWarehouseId] = useState<string>('');
  const [destWarehouseId, setDestWarehouseId] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [lines, setLines] = useState<FormLine[]>([{ itemId: '', stage: 'RM', qty: '' }]);

  const showNotification = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 5000);
  };

  // Fetch Transfers
  const fetchTransfers = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (selectedWarehouseFilter !== 'ALL') {
        params.append('warehouse_id', selectedWarehouseFilter);
      }
      params.append('page_size', '100');
      const res = await fetch(`/api/v1/stock/transfers?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setTransfers(json.data || []);
      }
    } catch (err) {
      console.error('Error fetching stock transfers:', err);
    }
  }, [selectedWarehouseFilter]);

  // Fetch Warehouses, Items & Sites
  const fetchMetadata = async () => {
    try {
      const [whRes, itemRes, siteRes] = await Promise.all([
        fetch('/api/v1/warehouses'),
        fetch('/api/v1/items?page_size=500'),
        fetch('/api/v1/sites?page_size=100'),
      ]);
      if (whRes.ok) {
        const json = await whRes.json();
        const whList: Warehouse[] = json.data || [];
        setWarehouses(whList);

        // Pre-select default warehouses if empty
        if (whList.length >= 2) {
          const central = whList.find((w) => w.type === 'MAIN' || w.name.toLowerCase().includes('central')) || whList[0];
          const site = whList.find((w) => w.id !== central.id) || whList[1];
          setSrcWarehouseId(central.id);
          setDestWarehouseId(site.id);
        } else if (whList.length === 1) {
          setSrcWarehouseId(whList[0].id);
        }
      }
      if (itemRes.ok) {
        const json = await itemRes.json();
        const itList = (json.data || []).map((it: any) => ({
          id: it.id,
          itemCode: it.item_code || it.itemCode,
          name: it.name,
          unit: it.unit || 'EA',
          itemType: it.item_type || it.itemType || 'RAW_MATERIAL',
        }));
        setItems(itList);
      }
      if (siteRes.ok) {
        const json = await siteRes.json();
        setSites(json.data || []);
      }
    } catch (err) {
      console.error('Error fetching metadata:', err);
    }
  };

  // Fetch live inventory for source warehouse to show available balance
  const fetchSourceInventory = useCallback(async (whId: string) => {
    if (!whId) return;
    try {
      const res = await fetch(`/api/v1/live-inventory?warehouse_id=${whId}`);
      if (res.ok) {
        const json = await res.json();
        const map: Record<string, number> = {};
        (json.data || []).forEach((row: any) => {
          const key = `${row.item_id || row.itemId}_${row.stage}`;
          const avail = Number(row.on_hand ?? row.current_stock ?? row.currentStock ?? 0);
          map[key] = avail;
        });
        setLiveInventory(map);
      }
    } catch (err) {
      console.error('Error fetching live inventory for warehouse:', err);
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      await Promise.all([fetchTransfers(), fetchMetadata()]);
      setLoading(false);
    };
    init();
  }, [fetchTransfers]);

  // When source warehouse changes, refresh available inventory
  useEffect(() => {
    if (srcWarehouseId) {
      fetchSourceInventory(srcWarehouseId);
    }
  }, [srcWarehouseId, fetchSourceInventory]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchTransfers(), fetchMetadata()]);
    if (srcWarehouseId) await fetchSourceInventory(srcWarehouseId);
    setRefreshing(false);
  };

  // Toggle detail view for transfer row
  const toggleRowExpand = (id: string) => {
    setExpandedTransferIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Line item manipulation
  const addLine = () => {
    setLines((prev) => [...prev, { itemId: '', stage: 'RM', qty: '' }]);
  };

  const removeLine = (index: number) => {
    if (lines.length === 1) return;
    setLines((prev) => prev.filter((_, idx) => idx !== index));
  };

  const updateLine = (index: number, field: keyof FormLine, val: string) => {
    setLines((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: val };
      return updated;
    });
  };

  // Compute available stock for a given line
  const getLineAvailableStock = (line: FormLine): number | null => {
    if (!line.itemId || !line.stage) return null;
    const key = `${line.itemId}_${line.stage}`;
    return liveInventory[key] !== undefined ? liveInventory[key] : 0;
  };

  // Group all warehouses by site for structured routing
  const destinationWarehousesGrouped = useMemo(() => {
    const groups: { [siteName: string]: Warehouse[] } = {};

    warehouses.forEach((wh) => {
      const siteName = wh.site?.name || 'Main / General Site';
      if (!groups[siteName]) {
        groups[siteName] = [];
      }
      groups[siteName].push(wh);
    });

    return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b));
  }, [warehouses]);

  // Find sites that do not yet have a warehouse linked
  const unlinkedSites = useMemo(() => {
    return sites.filter((s) => !warehouses.some((w) => w.siteId === s.id || w.site?.id === s.id));
  }, [sites, warehouses]);

  // One-click helper to link a new warehouse for an unlinked site
  const handleLinkSiteWarehouse = async (siteToLink: SiteOption) => {
    setLinkingSiteId(siteToLink.id);
    try {
      const code = (siteToLink.code || 'STE-0000').replace('STE-', 'WH-') + '-01';
      const type = siteToLink.isGlobal ? 'MAIN' : 'OTHER';
      const name = siteToLink.isGlobal ? `${siteToLink.name} Central Depot` : `${siteToLink.name} Site Warehouse`;

      const res = await fetch('/api/v1/warehouses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          site_id: siteToLink.id,
          name,
          code,
          type,
        }),
      });

      if (res.ok) {
        const newWh = await res.json();
        showNotification(`Linked warehouse "${name}" for ${siteToLink.name}`, 'success');
        await fetchMetadata();
        setDestWarehouseId(newWh.id);
      } else {
        const errJson = await res.json();
        showNotification(errJson.error?.message || 'Failed to create warehouse for site', 'error');
      }
    } catch (err: any) {
      showNotification(err.message || 'Error linking warehouse', 'error');
    } finally {
      setLinkingSiteId(null);
    }
  };

  // Export Transfers to CSV
  const handleExportCSV = () => {
    if (transfers.length === 0) {
      showNotification('No transfer records to export', 'error');
      return;
    }

    const headers = ['Transfer #', 'Date', 'Source Warehouse', 'Destination Warehouse', 'Status', 'Operator', 'Item Code', 'Item Name', 'Stage', 'Quantity', 'Notes'];
    const csvRows: string[][] = [headers];

    transfers.forEach((t) => {
      t.lines.forEach((l) => {
        csvRows.push([
          t.transfer_no,
          new Date(t.created_at).toISOString(),
          t.src_warehouse_name || '',
          t.dest_warehouse_name || '',
          t.status,
          t.actor || '',
          l.item_code || l.item_id,
          l.item_name || '',
          l.stage,
          String(l.qty),
          t.notes || '',
        ]);
      });
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + csvRows.map((e) => e.map((val) => `"${(val || '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `material_transfers_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showNotification('CSV exported successfully!');
  };

  // Submit Material Requisition & Transfer
  const handleSubmitTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);

    // Validation
    if (!srcWarehouseId) {
      setErrorBanner('Please select a Supplying / Central Warehouse.');
      return;
    }
    if (!destWarehouseId) {
      setErrorBanner('Please select a Requesting Site Warehouse.');
      return;
    }
    if (srcWarehouseId === destWarehouseId) {
      setErrorBanner('Source and Destination warehouse cannot be the same. Please choose different facilities.');
      return;
    }
    if (lines.length === 0) {
      setErrorBanner('Please add at least one line item to the transfer.');
      return;
    }

    const payloadItems = [];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (!l.itemId) {
        setErrorBanner(`Line #${i + 1}: Please select an item.`);
        return;
      }
      const qtyNum = parseFloat(l.qty);
      if (isNaN(qtyNum) || qtyNum <= 0) {
        setErrorBanner(`Line #${i + 1}: Quantity must be greater than 0.`);
        return;
      }
      payloadItems.push({
        item_id: l.itemId,
        stage: l.stage,
        qty: qtyNum,
      });
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/v1/stock/transfers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          src_warehouse_id: srcWarehouseId,
          dest_warehouse_id: destWarehouseId,
          items: payloadItems,
          notes: notes.trim() || undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        const msg = json.error?.message || 'Failed to process material transfer.';
        setErrorBanner(msg);
        return;
      }

      showNotification(`Requisition & Transfer ${json.data?.transfer_no || ''} completed successfully!`, 'success');
      setIsModalOpen(false);
      setNotes('');
      setLines([{ itemId: '', stage: 'RM', qty: '' }]);
      await fetchTransfers();
      if (srcWarehouseId) await fetchSourceInventory(srcWarehouseId);
    } catch (err: any) {
      console.error('Error submitting transfer:', err);
      setErrorBanner(err.message || 'Network error occurred while posting transfer.');
    } finally {
      setSubmitting(false);
    }
  };

  // Quick Inward Sample Helper (for fresh instances when warehouse has 0 stock)
  const [seedingStock, setSeedingStock] = useState(false);
  const handleSeedCentralStock = async () => {
    if (!srcWarehouseId) {
      showNotification('Please select Central Warehouse first.', 'error');
      return;
    }
    setSeedingStock(true);
    try {
      let targetItemId = items[0]?.id;
      if (!targetItemId) {
        const itemRes = await fetch('/api/v1/items', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: 'Hydraulic Piston Seal Kit',
            item_code: 'SEAL-HYD-793',
            item_type: 'RAW_MATERIAL',
            unit: 'SET',
          }),
        });
        if (itemRes.ok) {
          const itemJson = await itemRes.json();
          targetItemId = itemJson.id;
          await fetchMetadata();
        }
      }

      if (!targetItemId) {
        showNotification('Unable to initialize sample item.', 'error');
        return;
      }

      const adjRes = await fetch('/api/v1/live-inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          item_id: targetItemId,
          warehouse_id: srcWarehouseId,
          stage: 'RM',
          current_stock: 100,
          reason: 'Initial Inward / Replenishment to Central Warehouse',
        }),
      });

      if (adjRes.ok) {
        showNotification('Central Warehouse stock initialized (100 SET)! You can now transfer items.', 'success');
        await fetchSourceInventory(srcWarehouseId);
        await fetchMetadata();
      } else {
        const errJson = await adjRes.json();
        showNotification(errJson.error?.message || 'Failed to initialize stock.', 'error');
      }
    } catch (err: any) {
      showNotification(err.message || 'Error initializing sample stock.', 'error');
    } finally {
      setSeedingStock(false);
    }
  };

  // Filtered transfers list
  const filteredTransfers = useMemo(() => {
    return transfers.filter((t) => {
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        t.transfer_no.toLowerCase().includes(q) ||
        (t.src_warehouse_name && t.src_warehouse_name.toLowerCase().includes(q)) ||
        (t.dest_warehouse_name && t.dest_warehouse_name.toLowerCase().includes(q)) ||
        (t.notes && t.notes.toLowerCase().includes(q)) ||
        (t.actor && t.actor.toLowerCase().includes(q)) ||
        t.lines.some(
          (l) =>
            (l.item_code && l.item_code.toLowerCase().includes(q)) ||
            (l.item_name && l.item_name.toLowerCase().includes(q))
        );
      return matchSearch;
    });
  }, [transfers, searchQuery]);

  // Aggregate Metrics
  const metrics = useMemo(() => {
    const totalTransfers = transfers.length;
    let totalQty = 0;
    transfers.forEach((t) => {
      t.lines.forEach((l) => {
        totalQty += Number(l.qty) || 0;
      });
    });
    const uniqueSupplying = new Set(transfers.map((t) => t.src_warehouse_id)).size;
    const uniqueSites = new Set(transfers.map((t) => t.dest_warehouse_id)).size;
    return {
      totalTransfers,
      totalQty,
      uniqueSupplying,
      uniqueSites,
    };
  }, [transfers]);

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

      {/* Top Header / Breadcrumbs (Exact ERP standard layout) */}
      <div className="bg-white border-b border-slate-200 px-6 py-3 flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Left: Breadcrumbs & Reload */}
        <div className="flex items-center gap-2.5">
          <span className="text-sm font-semibold text-slate-500">Inventory</span>
          <span className="text-sm font-bold text-slate-300">|</span>
          <span className="text-base font-bold text-slate-900">Material Transfers &amp; Requisitions</span>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            title="Reload Transfers"
            className="p-1.5 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-full transition-colors ml-1"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Right: Toolbar Controls */}
        <div className="flex items-center flex-wrap gap-3 text-xs">
          {/* Warehouse Selector */}
          <div className="relative">
            <select
              value={selectedWarehouseFilter}
              onChange={(e) => setSelectedWarehouseFilter(e.target.value)}
              className="h-8 pl-7 pr-7 text-xs font-semibold bg-white border border-slate-300 rounded text-slate-700 hover:border-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer appearance-none shadow-2xs"
            >
              <option value="ALL">All Warehouses ({warehouses.length})</option>
              {destinationWarehousesGrouped.map(([siteName, whs]) => (
                <optgroup key={siteName} label={`📍 Site: ${siteName}`}>
                  {whs.map((wh) => (
                    <option key={wh.id} value={wh.id}>
                      {wh.name} ({wh.code || 'WH'})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <Building2 className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2.5 pointer-events-none" />
            <ChevronDown className="w-3 h-3 text-slate-400 absolute right-2 top-2.5 pointer-events-none" />
          </div>

          {/* Search Input */}
          <div className="relative w-48 lg:w-56">
            <input
              type="text"
              placeholder="Search transfers..."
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

          {/* New Requisition Button */}
          <button
            onClick={() => {
              setErrorBanner(null);
              setIsModalOpen(true);
            }}
            className="h-8 px-3.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded flex items-center gap-1.5 shadow-2xs transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ New Requisition</span>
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

      {/* Main Content Area */}
      <div className="p-6 space-y-5">
        {/* KPI Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Total Transfers</p>
                <h3 className="text-2xl font-extrabold text-slate-900 mt-0.5 font-mono">{metrics.totalTransfers}</h3>
                <p className="text-[10px] text-blue-600 font-medium mt-0.5">Processed orders</p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
                <Truck className="w-5 h-5" />
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Units Moved</p>
                <h3 className="text-2xl font-extrabold text-emerald-600 mt-0.5 font-mono">{metrics.totalQty.toLocaleString()}</h3>
                <p className="text-[10px] text-slate-500 mt-0.5">Parts delivered</p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
                <Boxes className="w-5 h-5" />
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Supplying Hubs</p>
                <h3 className="text-2xl font-extrabold text-indigo-600 mt-0.5 font-mono">
                  {warehouses.filter((w) => w.type === 'MAIN').length || 1}
                </h3>
                <p className="text-[10px] text-slate-500 mt-0.5">Central warehouses</p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
                <Building2 className="w-5 h-5" />
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Site Warehouses</p>
                <h3 className="text-2xl font-extrabold text-purple-600 mt-0.5 font-mono">
                  {warehouses.filter((w) => w.type !== 'MAIN').length || warehouses.length}
                </h3>
                <p className="text-[10px] text-slate-500 mt-0.5">Field receiving yards</p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-600">
                <Layers className="w-5 h-5" />
              </div>
            </div>
          </div>
        </div>

        {/* Workflow Explainer Banner */}
        <div className="p-3.5 rounded-lg bg-blue-50/70 border border-blue-200/80 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
          <div className="flex items-center space-x-2.5">
            <div className="w-7 h-7 rounded-md bg-blue-600 text-white flex items-center justify-center flex-shrink-0">
              <Sparkles className="w-3.5 h-3.5" />
            </div>
            <div>
              <span className="font-bold text-slate-900">Inter-Warehouse Movement Flow: </span>
              <span className="text-slate-600">
                1. Site issues STR ➔ 2. Live stock at Central Warehouse validated ➔ 3. Atomic transfer executed (-Qty at Central, +Qty at Site).
              </span>
            </div>
          </div>
          <div className="flex items-center space-x-3 text-xs font-semibold">
            <Link href="/inventory/live" className="text-blue-600 hover:text-blue-800 underline">
              View Live Stock &rarr;
            </Link>
            <span className="text-slate-300">|</span>
            <Link href="/inventory/transactions" className="text-amber-700 hover:text-amber-900 underline">
              View Stock Ledger &rarr;
            </Link>
          </div>
        </div>

        {/* Main Transfers Table */}
        <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-slate-500 flex flex-col items-center justify-center">
              <RefreshCw className="w-7 h-7 animate-spin text-blue-600 mb-2.5" />
              <p className="text-xs font-medium">Loading transfer records...</p>
            </div>
          ) : filteredTransfers.length === 0 ? (
            <div className="p-12 text-center text-slate-500 flex flex-col items-center justify-center">
              <div className="w-14 h-14 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 mb-3">
                <Truck className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-slate-800 mb-1">No Material Transfers Found</h3>
              <p className="text-xs text-slate-500 max-w-md mb-5">
                {searchQuery
                  ? 'No transfer records matched your search query.'
                  : 'No inter-warehouse transfers have been dispatched yet. Create your first material requisition to transfer parts from Central Warehouse to a Site Warehouse.'}
              </p>
              <button
                onClick={() => {
                  setErrorBanner(null);
                  setIsModalOpen(true);
                }}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded text-xs shadow-sm transition-colors"
              >
                + Create Requisition Now
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-600 font-bold tracking-wider">
                    <th className="py-3 px-4">Transfer #</th>
                    <th className="py-3 px-4">Supplying (Source)</th>
                    <th className="py-3 px-4 text-center">Route</th>
                    <th className="py-3 px-4">Requesting (Site)</th>
                    <th className="py-3 px-4 text-center">Lines</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Operator / Date</th>
                    <th className="py-3 px-4 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTransfers.map((t) => {
                    const isExpanded = expandedTransferIds.has(t.id);
                    const totalItems = t.lines.reduce((acc, l) => acc + (Number(l.qty) || 0), 0);

                    return (
                      <React.Fragment key={t.id}>
                        <tr className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4 font-mono font-bold text-blue-600 text-xs">
                            {t.transfer_no}
                            {t.notes && (
                              <p className="font-sans text-[11px] font-normal text-slate-500 line-clamp-1 mt-0.5">
                                {t.notes}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center space-x-1.5">
                              <Building2 className="w-3.5 h-3.5 text-blue-500 flex-shrink-0" />
                              <span className="font-semibold text-slate-800">
                                {t.src_warehouse_name || 'Central Warehouse'}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-blue-50 text-blue-600 border border-blue-200">
                              <ArrowRight className="w-3.5 h-3.5" />
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center space-x-1.5">
                              <Layers className="w-3.5 h-3.5 text-purple-500 flex-shrink-0" />
                              <span className="font-semibold text-slate-800">
                                {t.dest_warehouse_name || 'Site Warehouse'}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[11px] font-bold">
                              {t.lines.length} {t.lines.length === 1 ? 'line' : 'lines'} ({totalItems})
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>COMPLETED</span>
                            </span>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            <div className="flex items-center space-x-1 text-slate-700 font-medium">
                              <User className="w-3 h-3 text-slate-400" />
                              <span>{t.actor || 'Storekeeper'}</span>
                            </div>
                            <div className="flex items-center space-x-1 text-slate-400 text-[10px] mt-0.5">
                              <Clock className="w-3 h-3" />
                              <span>{new Date(t.created_at).toLocaleString()}</span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              onClick={() => toggleRowExpand(t.id)}
                              className="inline-flex items-center space-x-1 px-2.5 py-1 bg-white hover:bg-slate-100 rounded text-xs font-semibold text-slate-700 border border-slate-300 transition-colors shadow-2xs"
                            >
                              <span>{isExpanded ? 'Hide' : 'Lines'}</span>
                              {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                            </button>
                          </td>
                        </tr>

                        {/* Expandable Line Items Drawer */}
                        {isExpanded && (
                          <tr className="bg-slate-50/70">
                            <td colSpan={8} className="p-3 border-t border-b border-slate-200">
                              <div className="rounded-lg bg-white border border-slate-200 p-3.5 shadow-2xs">
                                <div className="flex items-center justify-between mb-2">
                                  <h4 className="text-[11px] uppercase font-bold tracking-wider text-blue-700 flex items-center gap-1.5">
                                    <Package className="w-3.5 h-3.5" />
                                    <span>Transferred Line Items ({t.lines.length})</span>
                                  </h4>
                                  <span className="text-[10px] text-slate-500 font-mono">Ref: {t.transfer_no}</span>
                                </div>
                                <div className="overflow-x-auto">
                                  <table className="w-full text-left text-xs">
                                    <thead>
                                      <tr className="border-b border-slate-200 text-slate-500 font-bold bg-slate-50 text-[10px] uppercase">
                                        <th className="py-1.5 px-3">Item Code</th>
                                        <th className="py-1.5 px-3">Item Description</th>
                                        <th className="py-1.5 px-3 text-center">Stage</th>
                                        <th className="py-1.5 px-3 text-right">Transferred Quantity</th>
                                        <th className="py-1.5 px-3">Unit</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                      {t.lines.map((l, lIdx) => (
                                        <tr key={l.id || lIdx} className="hover:bg-slate-50/80">
                                          <td className="py-1.5 px-3 font-mono text-blue-600 font-bold">
                                            {l.item_code || l.item_id}
                                          </td>
                                          <td className="py-1.5 px-3 text-slate-800 font-medium">
                                            {l.item_name || 'Standard Spare Part'}
                                          </td>
                                          <td className="py-1.5 px-3 text-center">
                                            <span
                                              className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                                l.stage === 'RM'
                                                  ? 'bg-blue-100 text-blue-800'
                                                  : l.stage === 'WIP'
                                                  ? 'bg-amber-100 text-amber-800'
                                                  : l.stage === 'FG'
                                                  ? 'bg-emerald-100 text-emerald-800'
                                                  : 'bg-rose-100 text-rose-800'
                                              }`}
                                            >
                                              {l.stage}
                                            </span>
                                          </td>
                                          <td className="py-1.5 px-3 text-right font-mono font-bold text-slate-900">
                                            {Number(l.qty).toLocaleString()}
                                          </td>
                                          <td className="py-1.5 px-3 text-slate-500">{l.unit || 'EA'}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* ─── MODAL: New Material Requisition & Transfer ─── */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center space-x-2">
                <Truck className="w-4 h-4 text-blue-600" />
                <h3 className="text-base font-bold text-slate-900">Inter-Warehouse Material Requisition</h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded hover:bg-slate-200/60 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Error Banner */}
            {errorBanner && (
              <div className="mx-6 mt-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start space-x-2">
                <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="font-bold">Requisition Blocked</p>
                  <p className="text-[11px] text-rose-700 mt-0.5">{errorBanner}</p>
                </div>
              </div>
            )}

            {/* Modal Body / Form */}
            <form onSubmit={handleSubmitTransfer} className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Route Configuration */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-lg bg-slate-50 border border-slate-200">
                {/* Supplying Hub */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-blue-600" />
                      <span>Supplying Warehouse (Source)</span>
                    </label>
                    <span className="text-[10px] font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                      {warehouses.length} available
                    </span>
                  </div>
                  <select
                    value={srcWarehouseId}
                    onChange={(e) => setSrcWarehouseId(e.target.value)}
                    required
                    className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 shadow-2xs font-medium"
                  >
                    <option value="" disabled>Select Source / Supplying Hub</option>
                    {destinationWarehousesGrouped.map(([siteName, whs]) => (
                      <optgroup key={siteName} label={`📍 Site: ${siteName}`}>
                        {whs.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name} [{w.code || 'WH'}] {w.type === 'MAIN' ? '★ Central Hub' : '• Site Store'}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <p className="text-[10px] text-slate-500">
                    Stock balance will be checked and deducted from this hub.
                  </p>
                </div>

                {/* Requesting Warehouse (Destination) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-purple-600" />
                      <span>Requesting Warehouse (Destination)</span>
                    </label>
                    <span className="text-[10px] font-semibold text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200">
                      {warehouses.length} Warehouses Linked
                    </span>
                  </div>
                  <select
                    value={destWarehouseId}
                    onChange={(e) => setDestWarehouseId(e.target.value)}
                    required
                    className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 shadow-2xs font-medium"
                  >
                    <option value="" disabled>Select Destination / Site Warehouse</option>
                    {destinationWarehousesGrouped.map(([siteName, whs]) => (
                      <optgroup key={siteName} label={`📍 Site: ${siteName}`}>
                        {whs.map((w) => (
                          <option key={w.id} value={w.id} disabled={w.id === srcWarehouseId}>
                            {w.name} [{w.code || 'WH'}] {w.type === 'MAIN' ? '★ Central Hub' : '• Site Store'} {w.id === srcWarehouseId ? '— (Same as Source)' : ''}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <p className="text-[10px] text-slate-500">
                    Stock will be received into this site warehouse.
                  </p>
                </div>
              </div>

              {/* Linked Destination Warehouses Section */}
              <div className="p-3 bg-white border border-slate-200 rounded-lg shadow-2xs space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-purple-600" />
                    <span>Linked Destination Warehouses Across All Sites ({warehouses.length})</span>
                  </span>
                  <span className="text-[11px] text-slate-500">Click any warehouse card to set as Destination</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2">
                  {warehouses.map((w) => {
                    const isSelected = w.id === destWarehouseId;
                    const isSource = w.id === srcWarehouseId;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        disabled={isSource}
                        onClick={() => setDestWarehouseId(w.id)}
                        className={`text-left p-2.5 rounded-lg border transition-all text-xs flex flex-col justify-between ${
                          isSelected
                            ? 'bg-purple-50 border-purple-300 ring-2 ring-purple-500/20 shadow-xs'
                            : isSource
                            ? 'bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed'
                            : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/80 cursor-pointer shadow-2xs'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 mb-1">
                          <span className={`text-[10px] font-bold font-mono px-1.5 py-0.5 rounded ${
                            w.type === 'MAIN' ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' : 'bg-slate-100 text-slate-700'
                          }`}>
                            {w.code || 'WH'}
                          </span>
                          {isSource ? (
                            <span className="text-[9px] font-bold text-blue-700 bg-blue-50 px-1 rounded">SOURCE</span>
                          ) : isSelected ? (
                            <span className="text-[9px] font-bold text-purple-700 bg-purple-100 px-1.5 rounded flex items-center gap-0.5">
                              <CheckCircle2 className="w-2.5 h-2.5" /> DEST
                            </span>
                          ) : null}
                        </div>
                        <p className={`font-semibold text-xs leading-tight truncate ${isSelected ? 'text-purple-950 font-bold' : 'text-slate-800'}`}>
                          {w.name}
                        </p>
                        <p className="text-[10px] text-slate-500 mt-1 truncate">
                          📍 {w.site?.name || 'General Site'}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Notice for unlinked sites if any */}
                {unlinkedSites.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-amber-800 font-medium">
                      ⚠️ {unlinkedSites.length} site(s) not yet linked to a warehouse:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {unlinkedSites.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          disabled={linkingSiteId === s.id}
                          onClick={() => handleLinkSiteWarehouse(s)}
                          className="px-2 py-0.5 bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold rounded text-[10px] border border-amber-300 flex items-center gap-1 shadow-2xs"
                        >
                          <Plus className="w-3 h-3 text-amber-600" />
                          <span>Link {s.name}</span>
                          {linkingSiteId === s.id && <RefreshCw className="w-2.5 h-2.5 animate-spin" />}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Live stock helper pill */}
              {srcWarehouseId && (
                <div className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-blue-50 border border-blue-200">
                  <div className="flex items-center space-x-1.5 text-blue-800 font-medium text-[11px]">
                    <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                    <span>Live stock verification active for Supplying Hub.</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSeedCentralStock}
                    disabled={seedingStock}
                    className="text-[11px] text-blue-700 hover:text-blue-900 underline font-bold"
                    title="Initialize sample stock for testing"
                  >
                    {seedingStock ? 'Initializing...' : '+ Add Sample Central Stock (Demo)'}
                  </button>
                </div>
              )}

              {/* Multi-line Requisition Table */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <Boxes className="w-3.5 h-3.5 text-blue-600" />
                    <span>Requested Items &amp; Quantities</span>
                  </label>
                  <button
                    type="button"
                    onClick={addLine}
                    className="flex items-center space-x-1 px-2.5 py-1 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded text-xs font-bold text-blue-700 transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Item Line</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {lines.map((line, idx) => {
                    const avail = getLineAvailableStock(line);
                    const qtyNum = parseFloat(line.qty) || 0;
                    const isExceeding = avail !== null && avail > 0 && qtyNum > avail;
                    const isZeroStock = avail !== null && avail <= 0 && Boolean(line.itemId);

                    return (
                      <div
                        key={idx}
                        className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-col md:flex-row md:items-center gap-2.5"
                      >
                        {/* Line number */}
                        <div className="w-5 text-center text-xs font-mono font-bold text-slate-500">
                          #{idx + 1}
                        </div>

                        {/* Item Selector */}
                        <div className="flex-1 min-w-[200px]">
                          <label className="block text-[10px] text-slate-600 uppercase font-bold mb-0.5">
                            Item SKU / Part
                          </label>
                          <select
                            value={line.itemId}
                            onChange={(e) => updateLine(idx, 'itemId', e.target.value)}
                            required
                            className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                          >
                            <option value="">Select Item from Catalog</option>
                            {items.map((it) => (
                              <option key={it.id} value={it.id}>
                                {it.itemCode} - {it.name} ({it.unit})
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Stage Selector */}
                        <div className="w-28">
                          <label className="block text-[10px] text-slate-600 uppercase font-bold mb-0.5">
                            Stage
                          </label>
                          <select
                            value={line.stage}
                            onChange={(e) => updateLine(idx, 'stage', e.target.value)}
                            className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                          >
                            <option value="RM">RM (Raw)</option>
                            <option value="WIP">WIP</option>
                            <option value="FG">FG (Spares)</option>
                            <option value="REJECTED">Rejected</option>
                          </select>
                        </div>

                        {/* Live Stock at Source Indicator */}
                        <div className="w-28">
                          <label className="block text-[10px] text-slate-600 uppercase font-bold mb-0.5">
                            Source On-Hand
                          </label>
                          <div
                            className={`px-2.5 py-1.5 rounded text-xs font-mono font-bold border text-center ${
                              avail === null || !line.itemId
                                ? 'bg-slate-100 border-slate-200 text-slate-500'
                                : avail > 0
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                : 'bg-rose-50 border-rose-200 text-rose-700'
                            }`}
                          >
                            {line.itemId
                              ? avail !== null
                                ? `${avail.toLocaleString()} avail`
                                : '0 avail'
                              : 'Select Item'}
                          </div>
                        </div>

                        {/* Quantity */}
                        <div className="w-24">
                          <label className="block text-[10px] text-slate-600 uppercase font-bold mb-0.5">
                            Request Qty
                          </label>
                          <input
                            type="number"
                            step="any"
                            min="0.0001"
                            placeholder="Qty"
                            value={line.qty}
                            onChange={(e) => updateLine(idx, 'qty', e.target.value)}
                            required
                            className={`w-full bg-white border rounded px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none ${
                              isExceeding
                                ? 'border-amber-500 text-amber-700'
                                : isZeroStock
                                ? 'border-rose-500 text-rose-700'
                                : 'border-slate-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500'
                            }`}
                          />
                        </div>

                        {/* Delete Line */}
                        <div className="pt-4 md:pt-3">
                          <button
                            type="button"
                            onClick={() => removeLine(idx)}
                            disabled={lines.length === 1}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-slate-200/50 disabled:opacity-30 disabled:hover:text-slate-400 transition-colors"
                            title="Remove line"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Requisition Notes & Machine / Job Card association */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-blue-600" />
                  <span>Requisition Purpose &amp; Maintenance Notes</span>
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Urgent breakdown maintenance for CAT Excavator EX-02, or weekly safety replenishment..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
                />
              </div>

              {/* Footer Actions */}
              <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 bg-white hover:bg-slate-100 border border-slate-300 rounded text-xs font-semibold text-slate-700 transition-colors"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex items-center space-x-1.5 px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold rounded text-xs shadow-sm transition-all"
                >
                  {submitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-white" />
                      <span>Executing Transfer...</span>
                    </>
                  ) : (
                    <>
                      <Truck className="w-3.5 h-3.5" />
                      <span>Fulfill &amp; Dispatch Requisition</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
