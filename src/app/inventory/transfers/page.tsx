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
  ChevronRight,
  Folder,
  FolderOpen,
  ChevronUp,
  Clock,
  User,
  FileText,
  Layers,
  Sparkles,
  Download,
  ArrowDownLeft,
  ArrowUpRight,
  ShieldCheck,
} from 'lucide-react';
import { useSiteContext } from '@/context/SiteContext';
import { useUserContext } from '@/context/UserContext';
import { isOtherSiteContext } from '@/lib/site-helpers';
import SearchableItemSelect, { SearchableItemOption } from '@/components/SearchableItemSelect';

interface TransferLine {
  id?: string;
  item_id: string;
  item_code?: string | null;
  item_name?: string | null;
  unit?: string | null;
  stage: string;
  qty: number;
  fulfilled_qty?: number;
  remaining_qty?: number;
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
  org_role?: string;
  orgRole?: string;
  siteId?: string;
  site_id?: string;
  site?: {
    id: string;
    name: string;
    code: string;
    site_type?: string;
    siteType?: string;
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
  const { activeSiteId, activeSite, activeWarehouses } = useSiteContext();
  const { currentUser } = useUserContext();
  const isSubSiteOnly = isOtherSiteContext(activeSiteId, activeSite);

  // Data states
  const [transfers, setTransfers] = useState<StockTransfer[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [sites, setSites] = useState<SiteOption[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [srcInventoryRows, setSrcInventoryRows] = useState<any[]>([]);
  const [liveInventory, setLiveInventory] = useState<Record<string, number>>({});
  const [destLiveInventory, setDestLiveInventory] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [linkingSiteId, setLinkingSiteId] = useState<string | null>(null);
  const [pendingInwards, setPendingInwards] = useState<any[]>([]);
  const [inwardingTransferId, setInwardingTransferId] = useState<string | null>(null);
  const [cancellingTransferId, setCancellingTransferId] = useState<string | null>(null);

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
  const [personRequested, setPersonRequested] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [lines, setLines] = useState<FormLine[]>([{ itemId: '', stage: 'RM', qty: '' }]);

  const showNotification = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 5000);
  };

  // Fetch pending Central-to-Site inward GRNs so site users can inward dispatched requisitions directly
  const fetchPendingInwards = useCallback(async () => {
    try {
      const siteQuery = activeSiteId && activeSiteId !== 'ALL' ? `&site_id=${encodeURIComponent(activeSiteId)}` : '';
      const res = await fetch(`/api/v1/transactions?direction=INWARD&status=PENDING${siteQuery}`);
      if (res.ok) {
        const json = await res.json();
        const rows = (json.data || []).filter((t: any) => t.mrn_type === 'CENTRAL_TRANSFER');
        setPendingInwards(rows);
      }
    } catch (err) {
      console.error('Error fetching pending inward transfers:', err);
    }
  }, [activeSiteId]);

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

  // Fetch Warehouses, Items, Sites & Employees
  const fetchMetadata = async () => {
    try {
      const [whRes, itemRes, siteRes, empRes] = await Promise.all([
        fetch('/api/v1/warehouses'),
        fetch('/api/v1/items?page_size=5000'),
        fetch('/api/v1/sites?page_size=100'),
        fetch('/api/v1/employees?page_size=200'),
      ]);
      if (whRes.ok) {
        const json = await whRes.json();
        const whList: Warehouse[] = json.data || [];
        setWarehouses(whList);

        // Pre-select default warehouses if empty
        if (whList.length >= 2) {
          const central =
            whList.find(
              (w) =>
                w.org_role === 'CENTRAL' ||
                w.orgRole === 'CENTRAL' ||
                w.site?.site_type === 'CENTRAL' ||
                w.site?.siteType === 'CENTRAL' ||
                w.type === 'MAIN' ||
                w.name.toLowerCase().includes('central')
            ) || whList[0];
          const site = whList.find((w) => w.id !== central.id) || whList[1];
          setSrcWarehouseId((prev) => prev || central.id);
          setDestWarehouseId((prev) => prev || site.id);
        } else if (whList.length === 1) {
          setSrcWarehouseId((prev) => prev || whList[0].id);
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
      if (empRes.ok) {
        const json = await empRes.json();
        setEmployeesList(json.data || []);
      }
    } catch (err) {
      console.error('Error fetching metadata:', err);
    }
  };

  // Fetch live inventory for source warehouse to show available balance and item list
  const fetchSourceInventory = useCallback(async (whId: string) => {
    if (!whId) {
      setSrcInventoryRows([]);
      setLiveInventory({});
      return;
    }
    try {
      const res = await fetch(`/api/v1/live-inventory?warehouse_id=${whId}`);
      if (res.ok) {
        const json = await res.json();
        const rows = json.data || [];
        setSrcInventoryRows(rows);
        const map: Record<string, number> = {};
        rows.forEach((row: any) => {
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

  // Fetch live inventory for requesting (destination) warehouse to show its current on-hand count
  const fetchDestInventory = useCallback(async (whId: string) => {
    if (!whId) {
      setDestLiveInventory({});
      return;
    }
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
        setDestLiveInventory(map);
      }
    } catch (err) {
      console.error('Error fetching live inventory for requesting warehouse:', err);
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      await Promise.all([fetchTransfers(), fetchMetadata(), fetchPendingInwards()]);
      setLoading(false);
    };
    init();
  }, [fetchTransfers, fetchPendingInwards]);

  // When source warehouse changes, refresh available inventory
  useEffect(() => {
    if (srcWarehouseId) {
      fetchSourceInventory(srcWarehouseId);
    }
  }, [srcWarehouseId, fetchSourceInventory]);

  // When requesting (destination) warehouse changes, refresh its on-hand inventory
  useEffect(() => {
    if (destWarehouseId) {
      fetchDestInventory(destWarehouseId);
    } else {
      setDestLiveInventory({});
    }
  }, [destWarehouseId, fetchDestInventory]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchTransfers(), fetchMetadata(), fetchPendingInwards()]);
    if (srcWarehouseId) await fetchSourceInventory(srcWarehouseId);
    if (destWarehouseId) await fetchDestInventory(destWarehouseId);
    setRefreshing(false);
  };

  const getMatchingPendingInwardsForTransfer = (t: StockTransfer) => {
    const lineItemIds = new Set(t.lines.map((l) => l.item_id));
    return pendingInwards.filter(
      (tx) =>
        tx.src_warehouse_id === t.src_warehouse_id &&
        tx.dest_warehouse_id === t.dest_warehouse_id &&
        (!tx.item_id || lineItemIds.has(tx.item_id))
    );
  };

  const handleInwardForTransfer = async (t: StockTransfer) => {
    const matching = getMatchingPendingInwardsForTransfer(t);
    if (matching.length === 0) return;

    setInwardingTransferId(t.id);
    let okCount = 0;
    let lastError = '';
    try {
      for (const tx of matching) {
        const res = await fetch(`/api/v1/transactions/${tx.id}/approve`, { method: 'POST' });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          lastError = json.error?.message || `Failed to inward ${tx.grn_no}`;
        } else {
          okCount += 1;
        }
      }
      if (okCount === matching.length) {
        showNotification(`Inwarded ${okCount} item(s) for ${t.transfer_no} into site stock!`);
      } else if (okCount > 0) {
        showNotification(`Inwarded ${okCount}/${matching.length} item(s). ${lastError}`, 'error');
      } else {
        showNotification(lastError || 'Could not inward dispatched items', 'error');
      }
      await Promise.all([fetchTransfers(), fetchPendingInwards()]);
      if (destWarehouseId) await fetchDestInventory(destWarehouseId);
    } catch (err: any) {
      showNotification(err.message || 'Error inwarding dispatched stock', 'error');
    } finally {
      setInwardingTransferId(null);
    }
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

  // Compute available stock for a given line at the supplying warehouse
  const getLineAvailableStock = (line: FormLine): number | null => {
    if (!line.itemId || !line.stage) return null;
    const key = `${line.itemId}_${line.stage}`;
    return liveInventory[key] !== undefined ? liveInventory[key] : 0;
  };

  // Compute on-hand stock for a given line at the requesting warehouse
  const getLineRequestingStock = (line: FormLine): number | null => {
    if (!line.itemId || !line.stage) return null;
    const key = `${line.itemId}_${line.stage}`;
    return destLiveInventory[key] !== undefined ? destLiveInventory[key] : 0;
  };

  const activeSiteWarehouses = useMemo(() => {
    if (!activeSiteId || activeSiteId === 'ALL') return warehouses;
    return warehouses.filter((w) => w.siteId === activeSiteId || w.site_id === activeSiteId || w.site?.id === activeSiteId);
  }, [warehouses, activeSiteId]);

  const centralWarehouses = useMemo(() => {
    const matches = warehouses.filter(
      (w) =>
        w.org_role === 'CENTRAL' ||
        w.orgRole === 'CENTRAL' ||
        w.site?.site_type === 'CENTRAL' ||
        w.site?.siteType === 'CENTRAL' ||
        w.type === 'MAIN' ||
        w.name.toLowerCase().includes('central')
    );
    return matches.length > 0 ? matches : warehouses;
  }, [warehouses]);

  const activeLoggedInSiteWarehouse = useMemo(() => {
    if (!isSubSiteOnly) return null;
    const fromActiveSelection = activeWarehouses.find(
      (w) => w.siteId === activeSiteId || w.site_id === activeSiteId
    );
    if (fromActiveSelection) {
      return warehouses.find((w) => w.id === fromActiveSelection.id) || activeSiteWarehouses[0] || null;
    }
    return activeSiteWarehouses[0] || null;
  }, [isSubSiteOnly, activeWarehouses, activeSiteId, warehouses, activeSiteWarehouses]);

  // Keep site-specific requesting warehouse and Central supplying warehouse synced for non-Central/non-HQ sites
  useEffect(() => {
    if (!isSubSiteOnly) {
      setSelectedWarehouseFilter('ALL');
      return;
    }
    if (activeLoggedInSiteWarehouse) {
      setDestWarehouseId(activeLoggedInSiteWarehouse.id);
      setSelectedWarehouseFilter(activeLoggedInSiteWarehouse.id);
    } else {
      setDestWarehouseId('');
    }
    const defaultCentral = centralWarehouses.find((w) => w.id !== activeLoggedInSiteWarehouse?.id) || centralWarehouses[0];
    if (defaultCentral && (!srcWarehouseId || srcWarehouseId === activeLoggedInSiteWarehouse?.id)) {
      setSrcWarehouseId(defaultCentral.id);
    }
  }, [isSubSiteOnly, activeLoggedInSiteWarehouse, centralWarehouses, srcWarehouseId]);

  // Employees scoped to active site/warehouse for Person Requested
  const siteRequestingStaff = useMemo(() => {
    const assigned = destWarehouseId
      ? employeesList.filter((e) => e.warehouses?.some((w: any) => w.id === destWarehouseId))
      : [];
    const onSite = activeSiteId && activeSiteId !== 'ALL'
      ? employeesList.filter(
          (e) =>
            !assigned.some((a) => a.id === e.id) &&
            e.sites?.some((s: any) => s.id === activeSiteId)
        )
      : [];
    return { assigned, onSite, all: employeesList };
  }, [employeesList, destWarehouseId, activeSiteId]);

  useEffect(() => {
    if (!isSubSiteOnly) return;
    if (personRequested) return;
    const matchedCurrent = currentUser?.name
      ? employeesList.find((e) => e.name?.toLowerCase() === currentUser.name?.toLowerCase())?.name
      : '';
    const defaultPerson =
      matchedCurrent ||
      currentUser?.name ||
      siteRequestingStaff.assigned[0]?.name ||
      siteRequestingStaff.onSite[0]?.name ||
      '';
    if (defaultPerson) setPersonRequested(defaultPerson);
  }, [isSubSiteOnly, personRequested, currentUser, employeesList, siteRequestingStaff]);

  // Central Warehouse inventory options for the searchable item dropdown
  const sourceInventoryItemOptions = useMemo<SearchableItemOption[]>(() => {
    if (srcInventoryRows.length > 0) {
      const byItem = new Map<string, SearchableItemOption>();
      for (const row of srcInventoryRows) {
        if (row.stage === 'REJECTED') continue;
        const itemId = row.item_id || row.itemId;
        if (!itemId) continue;
        const avail = Number(row.on_hand ?? row.current_stock ?? row.currentStock ?? 0);
        const existing = byItem.get(itemId);
        if (!existing || avail > existing.available_stock) {
          byItem.set(itemId, {
            id: itemId,
            item_code: row.item_code || '',
            name: row.item_name || 'Item',
            unit: row.unit || 'EA',
            available_stock: avail,
            stage: row.stage || 'RM',
            warehouse_id: row.warehouse_id,
            warehouse_name: row.warehouse_name,
          });
        }
      }
      return Array.from(byItem.values()).sort((a, b) => {
        const aHas = a.available_stock > 0 ? 0 : 1;
        const bHas = b.available_stock > 0 ? 0 : 1;
        if (aHas !== bHas) return aHas - bHas;
        return (a.item_code || '').localeCompare(b.item_code || '');
      });
    }

    if (isSubSiteOnly) return [];

    return items.map((it) => ({
      id: it.id,
      item_code: it.itemCode,
      name: it.name,
      unit: it.unit,
      available_stock: liveInventory[`${it.id}_RM`] ?? 0,
      stage: 'RM',
    }));
  }, [srcInventoryRows, isSubSiteOnly, items, liveInventory]);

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
  const handleCancelTransfer = async (t: StockTransfer) => {
    const isPartial = t.status === 'PARTIALLY_APPROVED';
    const confirmMsg = isPartial
      ? `Cancel the remaining unfulfilled items of ${t.transfer_no}? Already dispatched items will remain valid.`
      : `Cancel material requisition ${t.transfer_no}?`;
    if (!window.confirm(confirmMsg)) return;

    setCancellingTransferId(t.id);
    try {
      const res = await fetch(`/api/v1/stock/transfers/${t.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error?.message || 'Failed to cancel requisition');
      }
      showNotification(
        isPartial
          ? `Remaining items of ${t.transfer_no} cancelled.`
          : `Requisition ${t.transfer_no} cancelled.`,
        'success'
      );
      await fetchTransfers();
    } catch (err: any) {
      showNotification(err.message || 'Error cancelling requisition', 'error');
    } finally {
      setCancellingTransferId(null);
    }
  };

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
    if (isSubSiteOnly && !personRequested.trim()) {
      setErrorBanner('Please select Person Requested.');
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
          person_requested: isSubSiteOnly ? personRequested.trim() : undefined,
          notes: notes.trim() || undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        const msg = json.error?.message || 'Failed to process material transfer.';
        setErrorBanner(msg);
        return;
      }

      showNotification(`Material Requisition ${json.data?.transfer_no || ''} sent to Central Warehouse!`, 'success');
      setIsModalOpen(false);
      setNotes('');
      setLines([{ itemId: '', stage: 'RM', qty: '' }]);
      await fetchTransfers();
      if (srcWarehouseId) await fetchSourceInventory(srcWarehouseId);
      if (destWarehouseId) await fetchDestInventory(destWarehouseId);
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
          {/* Warehouse Selector (locked to site warehouse on non-Central/non-HQ sites) */}
          {!isSubSiteOnly && (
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
          )}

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

          {/* New Requisition Button (Sites only — excluding Central & HQ) */}
          {isSubSiteOnly ? (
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
          ) : (
            <span
              title="Material requisition requests can only be created by site warehouses (excluding Central and HQ)"
              className="h-8 px-3 bg-slate-100 text-slate-600 border border-slate-200 font-semibold rounded flex items-center gap-1.5"
            >
              <Building2 className="w-3.5 h-3.5 text-slate-500" />
              <span>Site Requisitions Only</span>
            </span>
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

      {/* Main Content Area */}
      <div className="p-6 space-y-5">
        {/* Workflow Explainer Banner */}
        <div className="p-3.5 rounded-lg bg-blue-50/70 border border-blue-200/80 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
          <div className="flex items-center space-x-2.5">
            <div className="w-7 h-7 rounded-md bg-blue-600 text-white flex items-center justify-center flex-shrink-0">
              <Sparkles className="w-3.5 h-3.5" />
            </div>
            <div>
              <span className="font-bold text-slate-900">Inter-Warehouse Requisition Flow: </span>
              <span className="text-slate-600">
                1. Site raises Material Requisition ➔ 2. Central receives notification in Outward Dispatches ➔ 3. Central completes Outward Request &amp; approves ➔ 4. Site receives approval notification &amp; inward GRN.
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
                  : isSubSiteOnly
                  ? 'No material requisitions have been raised yet. Create your first requisition to request items from Central Warehouse.'
                  : 'No material requisitions from sites yet. Material requisition requests can only be created when switched to a site warehouse.'}
              </p>
              {isSubSiteOnly && (
                <button
                  onClick={() => {
                    setErrorBanner(null);
                    setIsModalOpen(true);
                  }}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded text-xs shadow-sm transition-colors"
                >
                  + Create Requisition Now
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-600 font-bold tracking-wider">
                    <th className="py-3 px-4">Transfer # ({filteredTransfers.length})</th>
                    <th className="py-3 px-4">Supplying (Source)</th>
                    <th className="py-3 px-4 text-center">Route</th>
                    <th className="py-3 px-4">Requesting (Site)</th>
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
                        <tr
                          onClick={() => toggleRowExpand(t.id)}
                          className={`cursor-pointer transition-colors ${isExpanded ? 'bg-blue-50/60 hover:bg-blue-50' : 'hover:bg-slate-50/80'}`}
                        >
                          <td className="py-3 px-4 font-mono font-bold text-blue-700 text-xs">
                            <div className="flex items-center gap-2">
                              {isExpanded ? (
                                <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                              ) : (
                                <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                              )}
                              {isExpanded ? (
                                <FolderOpen className="w-4 h-4 text-amber-600 shrink-0" />
                              ) : (
                                <Folder className="w-4 h-4 text-amber-600 shrink-0" />
                              )}
                              <span>{t.transfer_no}</span>
                              <span className="ml-1 inline-flex items-center px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-sans font-bold text-[10px]">
                                {t.lines.length} {t.lines.length === 1 ? 'Item' : 'Items'} ({totalItems})
                              </span>
                            </div>
                            {t.notes && (
                              <p className="font-sans text-[11px] font-normal text-slate-500 line-clamp-1 mt-0.5 pl-12">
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

                          <td className="py-3 px-4">
                            {t.status === 'PENDING' || t.status === 'PARTIALLY_APPROVED' ? (
                              <div className="flex items-center flex-wrap gap-1.5">
                                {t.status === 'PARTIALLY_APPROVED' ? (
                                  <>
                                    <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                      <Truck className="w-3 h-3" />
                                      <span>PARTIAL APPROVED</span>
                                    </span>
                                    <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                      <Clock className="w-3 h-3" />
                                      <span>REST PENDING</span>
                                    </span>
                                  </>
                                ) : (
                                  <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                    <Clock className="w-3 h-3" />
                                    <span>PENDING CENTRAL</span>
                                  </span>
                                )}
                                {!isSubSiteOnly && (
                                  <>
                                    <Link
                                      href={`/inventory/transactions?direction=OUTWARD&requisition_id=${encodeURIComponent(t.id)}`}
                                      title="Open in Central Outward Dispatches (MRN) to view and approve"
                                      className="inline-flex items-center space-x-1 px-2 py-0.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-300 rounded text-[11px] font-semibold transition-colors"
                                    >
                                      <span>Outward (MRN)</span>
                                      <ArrowUpRight className="w-3 h-3" />
                                    </Link>
                                    <button
                                      type="button"
                                      onClick={() => handleCancelTransfer(t)}
                                      disabled={cancellingTransferId === t.id}
                                      title={
                                        t.status === 'PARTIALLY_APPROVED'
                                          ? 'Cancel remaining unfulfilled items'
                                          : 'Cancel this requisition'
                                      }
                                      className="inline-flex items-center space-x-1 px-2 py-0.5 bg-rose-50 hover:bg-rose-100 disabled:opacity-50 text-rose-700 border border-rose-300 rounded text-[11px] font-semibold transition-colors"
                                    >
                                      <X className="w-3 h-3" />
                                      <span>
                                        {cancellingTransferId === t.id
                                          ? 'Cancelling...'
                                          : t.status === 'PARTIALLY_APPROVED'
                                          ? 'Cancel Rest'
                                          : 'Cancel'}
                                      </span>
                                    </button>
                                  </>
                                )}
                              </div>
                            ) : t.status === 'APPROVED' ? (
                              <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                <Truck className="w-3 h-3" />
                                <span>APPROVED / DISPATCHED</span>
                              </span>
                            ) : t.status === 'CLOSED' ? (
                              <div className="flex items-center flex-wrap gap-1.5">
                                <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                  <Truck className="w-3 h-3" />
                                  <span>PARTIAL APPROVED</span>
                                </span>
                                <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                  <X className="w-3 h-3" />
                                  <span>REST CANCELLED</span>
                                </span>
                              </div>
                            ) : t.status === 'CANCELLED' ? (
                              <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                <X className="w-3 h-3" />
                                <span>CANCELLED</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>{t.status || 'COMPLETED'}</span>
                              </span>
                            )}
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
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {(t.status === 'APPROVED' || t.status === 'PARTIALLY_APPROVED' || t.status === 'CLOSED') && (() => {
                                const matchingInwards = getMatchingPendingInwardsForTransfer(t);
                                return matchingInwards.length > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => handleInwardForTransfer(t)}
                                    disabled={inwardingTransferId === t.id}
                                    title="Accept dispatched material and add to site Live Inventory"
                                    className="inline-flex items-center space-x-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded text-xs font-bold transition-colors shadow-2xs"
                                  >
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                    <span>
                                      {inwardingTransferId === t.id
                                        ? 'Inwarding...'
                                        : `Inward Stock (${matchingInwards.length})`}
                                    </span>
                                  </button>
                                ) : t.status === 'APPROVED' ? (
                                  <Link
                                    href="/inventory/transactions?direction=INWARD"
                                    title="Open Inward Receipts (GRN) to complete receipt"
                                    className="inline-flex items-center space-x-1 px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-300 rounded text-xs font-semibold transition-colors"
                                  >
                                    <ArrowDownLeft className="w-3.5 h-3.5" />
                                    <span>Open Inward GRN</span>
                                  </Link>
                                ) : null;
                              })()}

                            </div>
                          </td>
                        </tr>

                        {/* Expandable Line Items Drawer */}
                        {isExpanded && (
                          <tr className="bg-blue-50/40">
                            <td colSpan={7} className="p-3 border-b-2 border-blue-200">
                              <div className="rounded-xl bg-white border-2 border-blue-200 p-3.5 shadow-sm">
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
                                          <th className="py-1.5 px-3 text-right">Requested</th>
                                          <th className="py-1.5 px-3 text-right">Approved</th>
                                          <th className="py-1.5 px-3 text-right">Pending</th>
                                          <th className="py-1.5 px-3 text-right">Cancelled</th>
                                          <th className="py-1.5 px-3">Unit</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100">
                                        {t.lines.map((l, lIdx) => {
                                          const reqQty = Number(l.qty) || 0;
                                          const isRestCancelled = t.status === 'CLOSED' || t.status === 'CANCELLED';
                                          const fulQty =
                                            t.status === 'APPROVED' || t.status === 'COMPLETED'
                                              ? reqQty
                                              : Number(l.fulfilled_qty ?? 0) || 0;
                                          const remQty =
                                            t.status === 'APPROVED' || t.status === 'COMPLETED'
                                              ? 0
                                              : l.remaining_qty !== undefined
                                              ? Number(l.remaining_qty)
                                              : Math.max(0, reqQty - fulQty);
                                          const pendingQty = isRestCancelled ? 0 : remQty;
                                          const cancelledQty = isRestCancelled ? remQty : 0;
                                          return (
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
                                                {reqQty.toLocaleString()}
                                              </td>
                                              <td className="py-1.5 px-3 text-right font-mono font-semibold text-emerald-700">
                                                {fulQty.toLocaleString()}
                                              </td>
                                              <td className="py-1.5 px-3 text-right font-mono font-semibold text-amber-700">
                                                {pendingQty.toLocaleString()}
                                              </td>
                                              <td className="py-1.5 px-3 text-right font-mono font-semibold text-rose-700">
                                                {cancelledQty.toLocaleString()}
                                              </td>
                                              <td className="py-1.5 px-3 text-slate-500">{l.unit || 'EA'}</td>
                                            </tr>
                                          );
                                        })}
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

      {/* ─── MODAL: New Material Requisition (Sites only) ─── */}
      {isModalOpen && isSubSiteOnly && (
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
              {isSubSiteOnly ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-lg bg-slate-50 border border-slate-200">
                  {/* Supplying / Supplier Warehouse (Central) */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-blue-600" />
                      <span>Supplier Warehouse *</span>
                    </label>
                    <select
                      value={srcWarehouseId}
                      onChange={(e) => {
                        setSrcWarehouseId(e.target.value);
                        setLines([{ itemId: '', stage: 'RM', qty: '' }]);
                      }}
                      required
                      className="w-full h-9 bg-white border border-slate-300 rounded px-3 text-xs text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 shadow-2xs font-medium"
                    >
                      <option value="" disabled>Select Supplier Warehouse</option>
                      {centralWarehouses.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name} [{w.code || 'WH'}]
                        </option>
                      ))}
                    </select>
                    <p className="text-[10px] text-slate-500">
                      Central supplying warehouse inventory is loaded below.
                    </p>
                  </div>

                  {/* Requesting Warehouse (Logged-in Site Warehouse) */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-purple-600" />
                      <span>Requesting Warehouse</span>
                    </label>
                    {activeSiteWarehouses.length > 1 ? (
                      <select
                        value={destWarehouseId}
                        onChange={(e) => setDestWarehouseId(e.target.value)}
                        required
                        className="w-full h-9 bg-white border border-slate-300 rounded px-3 text-xs text-slate-900 focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 shadow-2xs font-medium"
                      >
                        {activeSiteWarehouses.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name} [{w.code || 'WH'}]
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="h-9 px-3 bg-purple-50/70 border border-purple-200 rounded flex items-center justify-between text-xs font-semibold text-purple-950">
                        <span className="truncate">
                          {activeLoggedInSiteWarehouse
                            ? `${activeLoggedInSiteWarehouse.name} [${activeLoggedInSiteWarehouse.code || 'WH'}]`
                            : 'No warehouse linked to this site'}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 font-bold shrink-0">
                          {activeSite?.name}
                        </span>
                      </div>
                    )}
                    <p className="text-[10px] text-slate-500">
                      Auto-selected from the active logged-in site.
                    </p>
                  </div>

                  {/* Person Requested */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Person Requested *</span>
                    </label>
                    <select
                      value={personRequested}
                      onChange={(e) => setPersonRequested(e.target.value)}
                      required
                      data-searchable="true"
                      data-search-placeholder="Search person requested..."
                      className="w-full h-9 bg-white border border-slate-300 rounded px-3 text-xs text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 shadow-2xs font-medium"
                    >
                      <option value="">Select Person Requested</option>
                      {siteRequestingStaff.assigned.length > 0 && (
                        <optgroup label="Warehouse Staff">
                          {siteRequestingStaff.assigned.map((emp) => (
                            <option key={emp.id} value={emp.name}>
                              {emp.name} {emp.emp_code ? `(${emp.emp_code})` : ''}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {siteRequestingStaff.onSite.length > 0 && (
                        <optgroup label="Site Staff">
                          {siteRequestingStaff.onSite.map((emp) => (
                            <option key={emp.id} value={emp.name}>
                              {emp.name} {emp.emp_code ? `(${emp.emp_code})` : ''}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {siteRequestingStaff.assigned.length === 0 &&
                        siteRequestingStaff.onSite.length === 0 && (
                          <optgroup label="All Staff">
                            {employeesList.map((emp) => (
                              <option key={emp.id} value={emp.name}>
                                {emp.name} {emp.emp_code ? `(${emp.emp_code})` : ''}
                              </option>
                            ))}
                          </optgroup>
                        )}
                    </select>
                    <p className="text-[10px] text-slate-500">
                      Staff member raising this site requisition.
                    </p>
                  </div>
                </div>
              ) : (
                <>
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
                </>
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
                    const srcAvail = getLineAvailableStock(line);
                    const reqOnHand = getLineRequestingStock(line);
                    const displayOnHand = isSubSiteOnly ? reqOnHand : srcAvail;
                    const qtyNum = parseFloat(line.qty) || 0;
                    const isExceeding = srcAvail !== null && srcAvail > 0 && qtyNum > srcAvail;
                    const isZeroStock = srcAvail !== null && srcAvail <= 0 && Boolean(line.itemId);

                    return (
                      <div
                        key={idx}
                        className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-col md:flex-row md:items-center gap-2.5"
                      >
                        {/* Line number */}
                        <div className="w-5 text-center text-xs font-mono font-bold text-slate-500">
                          #{idx + 1}
                        </div>

                        {/* Item Selector (Central Warehouse live inventory) */}
                        <div className="flex-1 min-w-[240px]">
                          <label className="block text-[10px] text-slate-600 uppercase font-bold mb-0.5">
                            Item SKU / Part
                          </label>
                          <SearchableItemSelect
                            items={sourceInventoryItemOptions}
                            value={line.itemId}
                            placeholder="Search / Select Central Inventory Item"
                            emptyLabel="(No items found in Central Warehouse inventory)"
                            showStock={false}
                            onChange={(found) => {
                              setLines((prev) => {
                                const updated = [...prev];
                                if (found) {
                                  updated[idx] = {
                                    ...updated[idx],
                                    itemId: found.id,
                                    stage: found.stage || updated[idx].stage || 'RM',
                                  };
                                } else {
                                  updated[idx] = { ...updated[idx], itemId: '' };
                                }
                                return updated;
                              });
                            }}
                          />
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

                        {/* On-Hand Indicator (Requesting warehouse for sub-sites, supplying warehouse for Central/HQ) */}
                        <div className="w-32">
                          <label className="block text-[10px] text-slate-600 uppercase font-bold mb-0.5">
                            Source On-Hand
                          </label>
                          <div
                            title={
                              isSubSiteOnly
                                ? 'Current on-hand stock in your requesting warehouse'
                                : 'Available stock in the supplying warehouse'
                            }
                            className={`px-2.5 py-1.5 rounded text-xs font-mono font-bold border text-center ${
                              displayOnHand === null || !line.itemId
                                ? 'bg-slate-100 border-slate-200 text-slate-500'
                                : displayOnHand > 0
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                : 'bg-slate-100 border-slate-300 text-slate-600'
                            }`}
                          >
                            {line.itemId
                              ? displayOnHand !== null
                                ? `${displayOnHand.toLocaleString()} ${isSubSiteOnly ? 'on hand' : 'avail'}`
                                : `0 ${isSubSiteOnly ? 'on hand' : 'avail'}`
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
                      <span>Submitting Requisition...</span>
                    </>
                  ) : (
                    <>
                      <Truck className="w-3.5 h-3.5" />
                      <span>Submit Material Requisition</span>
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
