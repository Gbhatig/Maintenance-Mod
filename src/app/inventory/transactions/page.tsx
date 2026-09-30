'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Search,
  Plus,
  RefreshCw,
  Download,
  CheckCircle2,
  AlertCircle,
  Clock,
  Building2,
  ChevronDown,
  X,
  FileText,
  Truck,
  ShieldCheck,
} from 'lucide-react';
import { useSiteContext } from '@/context/SiteContext';

interface Transaction {
  id: string;
  direction: 'INWARD' | 'OUTWARD';
  grn_no: string;
  mrn_type: string;
  partner_name?: string | null;
  po_id?: string | null;
  po_number?: string | null;
  sales_order?: string | null;
  dest_warehouse_id?: string | null;
  dest_warehouse_name?: string | null;
  src_warehouse_id?: string | null;
  src_warehouse_name?: string | null;
  item_id?: string | null;
  item_code?: string | null;
  item_name?: string | null;
  qty: number;
  unit: string;
  inspected_by?: string | null;
  truck_number?: string | null;
  invoice_number?: string | null;
  status: string; // PENDING | IQC_PENDING | APPROVED | WITHDRAWN
  txn_date: string;
  created_at: string;
}

export default function TransactionsPage() {
  const { activeSiteId } = useSiteContext();

  const [directionTab, setDirectionTab] = useState<'INWARD' | 'OUTWARD'>('INWARD');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [isInwardModalOpen, setIsInwardModalOpen] = useState(false);
  const [isOutwardModalOpen, setIsOutwardModalOpen] = useState(false);
  const [itemsCatalog, setItemsCatalog] = useState<any[]>([]);
  const [warehousesList, setWarehousesList] = useState<any[]>([]);
  const [vendorsList, setVendorsList] = useState<any[]>([]);
  const [purchaseOrdersList, setPurchaseOrdersList] = useState<any[]>([]);

  // Inward Form Data
  const [inwardForm, setInwardForm] = useState({
    partner_name: '',
    po_id: '',
    sales_order: '',
    dest_warehouse_id: '',
    item_id: '',
    qty: 100,
    unit: 'Kg',
    inspected_by: 'Quality In-charge',
    truck_number: '',
    invoice_number: '',
    mrn_type: 'STANDARD',
  });

  // Outward Form Data
  const [outwardForm, setOutwardForm] = useState({
    partner_name: 'Shopfloor Line 1',
    sales_order: '',
    src_warehouse_id: '',
    item_id: '',
    qty: 50,
    unit: 'Kg',
    inspected_by: 'Shift Supervisor',
    truck_number: 'INTERNAL-FL-01',
    invoice_number: '',
    mrn_type: 'PRODUCTION_ISSUE',
  });

  const [submittingForm, setSubmittingForm] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const showNotification = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  const approvedPurchaseOrders = purchaseOrdersList.filter(
    (po) => po.status === 'ISSUED' || po.status === 'APPROVED' || po.status === 'PARTIALLY_RECEIVED'
  );

  const handleOpenInwardForPo = (po: any) => {
    const firstItem = po.items?.[0];
    const warehouseMatch = po.site_id
      ? warehousesList.find((w) => w.site_id === po.site_id)
      : warehousesList[0];

    const matchedVendor = vendorsList.find((v) => v.id === po.vendor_id || v.name === po.vendor?.name);

    setInwardForm({
      partner_name: matchedVendor?.name || po.vendor?.name || vendorsList[0]?.name || '',
      po_id: po.id,
      sales_order: '',
      dest_warehouse_id: warehouseMatch?.id || warehousesList[0]?.id || '',
      item_id: firstItem?.itemId || firstItem?.item_id || itemsCatalog[0]?.id || '',
      qty: firstItem ? (firstItem.orderedQuantity || firstItem.ordered_quantity || 100) : 100,
      unit: firstItem?.unit || itemsCatalog[0]?.unit || 'Kg',
      inspected_by: 'Quality In-charge',
      truck_number: '',
      invoice_number: `INV-${po.po_number || '001'}`,
      mrn_type: 'STANDARD',
    });
    setIsInwardModalOpen(true);
  };

  const handlePoChangeInward = (poId: string) => {
    const selectedPo = purchaseOrdersList.find((p) => p.id === poId);
    if (selectedPo) {
      const firstItem = selectedPo.items?.[0];
      const warehouseMatch = selectedPo.site_id
        ? warehousesList.find((w) => w.site_id === selectedPo.site_id)
        : null;

      setInwardForm((prev) => ({
        ...prev,
        po_id: poId,
        partner_name: selectedPo.vendor?.name || prev.partner_name,
        dest_warehouse_id: warehouseMatch?.id || prev.dest_warehouse_id,
        item_id: firstItem?.itemId || firstItem?.item_id || prev.item_id,
        qty: firstItem ? (firstItem.orderedQuantity || firstItem.ordered_quantity || prev.qty) : prev.qty,
        unit: firstItem?.unit || prev.unit,
        invoice_number: prev.invoice_number || `INV-${selectedPo.po_number}`,
      }));
    } else {
      setInwardForm((prev) => ({
        ...prev,
        po_id: '',
      }));
    }
  };

  const fetchTransactions = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.append('direction', directionTab);
      if (statusFilter !== 'ALL') {
        params.append('status', statusFilter);
      }
      if (activeSiteId) {
        params.append('site_id', activeSiteId);
      }
      if (searchQuery.trim()) {
        params.append('q', searchQuery.trim());
      }

      const res = await fetch(`/api/v1/transactions?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setTransactions(json.data || []);
      }
    } catch (err) {
      console.error('Error fetching transactions:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchPrerequisites = async () => {
    try {
      const [itRes, whRes, vnRes, poRes] = await Promise.all([
        fetch('/api/v1/items?page_size=100'),
        fetch('/api/v1/warehouses'),
        fetch('/api/v1/vendors'),
        fetch('/api/v1/purchase-orders?page_size=100'),
      ]);
      if (itRes.ok) setItemsCatalog((await itRes.json()).data || []);
      if (whRes.ok) setWarehousesList((await whRes.json()).data || []);
      if (vnRes.ok) setVendorsList((await vnRes.json()).data || []);
      if (poRes.ok) setPurchaseOrdersList((await poRes.json()).data || []);
    } catch (err) {
      console.error('Error fetching prerequisites:', err);
    }
  };

  useEffect(() => {
    fetchPrerequisites();
  }, []);

  useEffect(() => {
    fetchTransactions();
  }, [directionTab, statusFilter, activeSiteId, searchQuery]);

  // Handle Approve Transaction
  const handleApproveTransaction = async (id: string) => {
    setApprovingId(id);
    try {
      const res = await fetch(`/api/v1/transactions/${id}/approve`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || 'Failed to approve transaction');
      }
      showNotification(data.message || 'Transaction approved and stock synced!');
      fetchTransactions();
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setApprovingId(null);
    }
  };

  // Submit Inward Request
  const handleSaveInward = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingForm(true);
    try {
      const res = await fetch('/api/v1/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...inwardForm,
          direction: 'INWARD',
          status: 'PENDING',
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error?.message || 'Failed to create inward request');
      }

      showNotification('Inward GRN request created successfully!');
      setIsInwardModalOpen(false);
      fetchTransactions();
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setSubmittingForm(false);
    }
  };

  // Submit Outward Request
  const handleSaveOutward = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingForm(true);
    try {
      const res = await fetch('/api/v1/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...outwardForm,
          direction: 'OUTWARD',
          status: 'PENDING',
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error?.message || 'Failed to create outward request');
      }

      showNotification('Outward dispatch request created successfully!');
      setIsOutwardModalOpen(false);
      fetchTransactions();
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setSubmittingForm(false);
    }
  };

  const handleExportCSV = () => {
    if (transactions.length === 0) {
      showNotification('No transactions to export', 'error');
      return;
    }

    const headers = [
      'GRN/MRN No',
      'Direction',
      'Partner Name',
      'PO Number',
      'Sales Order',
      'Item Code',
      'Item Name',
      'Quantity',
      'Unit',
      'Warehouse',
      'Inspected By',
      'Truck No',
      'Invoice No',
      'Status',
      'Date',
    ];

    const rows = transactions.map((t) => [
      `"${t.grn_no}"`,
      `"${t.direction}"`,
      `"${t.partner_name || ''}"`,
      `"${t.po_number || ''}"`,
      `"${t.sales_order || ''}"`,
      `"${t.item_code || ''}"`,
      `"${t.item_name || ''}"`,
      t.qty,
      `"${t.unit}"`,
      `"${t.direction === 'INWARD' ? t.dest_warehouse_name || '' : t.src_warehouse_name || ''}"`,
      `"${t.inspected_by || ''}"`,
      `"${t.truck_number || ''}"`,
      `"${t.invoice_number || ''}"`,
      `"${t.status}"`,
      `"${new Date(t.txn_date).toLocaleDateString()}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Transactions_${directionTab}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showNotification('CSV exported successfully!');
  };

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
          <span className="text-base font-bold text-slate-900">Transactions & Requests</span>
          <button
            onClick={fetchTransactions}
            disabled={loading}
            title="Reload Transactions"
            className="p-1.5 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-full transition-colors ml-1"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Toolbar Controls */}
        <div className="flex items-center flex-wrap gap-3 text-xs">
          {/* Search Input */}
          <div className="relative w-48 lg:w-56">
            <input
              type="text"
              placeholder="Search GRN, partner, truck..."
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

          {/* Action Buttons */}
          <button
            onClick={() => {
              setInwardForm({
                partner_name: vendorsList[0]?.name || '',
                po_id: purchaseOrdersList[0]?.id || '',
                sales_order: '',
                dest_warehouse_id: warehousesList[0]?.id || '',
                item_id: itemsCatalog[0]?.id || '',
                qty: 100,
                unit: itemsCatalog[0]?.unit || 'Kg',
                inspected_by: 'Quality In-charge',
                truck_number: '',
                invoice_number: '',
                mrn_type: 'STANDARD',
              });
              setIsInwardModalOpen(true);
            }}
            className="h-8 px-3 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded flex items-center gap-1.5 shadow-2xs transition-colors"
          >
            <ArrowDownLeft className="w-3.5 h-3.5" />
            <span>+ Inward Request</span>
          </button>

          <button
            onClick={() => {
              setOutwardForm({
                partner_name: 'Shopfloor Line 1',
                sales_order: '',
                src_warehouse_id: warehousesList[0]?.id || '',
                item_id: itemsCatalog[0]?.id || '',
                qty: 50,
                unit: itemsCatalog[0]?.unit || 'Kg',
                inspected_by: 'Shift Supervisor',
                truck_number: 'INTERNAL-FL-01',
                invoice_number: '',
                mrn_type: 'PRODUCTION_ISSUE',
              });
              setIsOutwardModalOpen(true);
            }}
            className="h-8 px-3 bg-[#1E293B] hover:bg-slate-800 text-white font-semibold rounded flex items-center gap-1.5 shadow-2xs transition-colors"
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>+ Outward Request</span>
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

      {/* Direction Tabs (Inward | Outward) */}
      <div className="bg-white border-b border-slate-200 px-6 flex items-center justify-between">
        <div className="flex items-center space-x-1">
          <button
            onClick={() => setDirectionTab('INWARD')}
            className={`py-3 px-5 text-xs font-bold border-b-2 flex items-center gap-2 transition-colors cursor-pointer ${
              directionTab === 'INWARD'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <ArrowDownLeft className="w-4 h-4" />
            <span>Inward Receipts (GRN)</span>
          </button>

          <button
            onClick={() => setDirectionTab('OUTWARD')}
            className={`py-3 px-5 text-xs font-bold border-b-2 flex items-center gap-2 transition-colors cursor-pointer ${
              directionTab === 'OUTWARD'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <ArrowUpRight className="w-4 h-4" />
            <span>Outward Dispatches (MRN)</span>
          </button>
        </div>

        {/* Status Filter Tabs */}
        <div className="flex items-center gap-1.5 text-xs">
          {['ALL', 'PENDING', 'IQC_PENDING', 'APPROVED', 'WITHDRAWN'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-slate-800 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Approved Purchase Orders Awaiting Inward (GRN) Banner */}
      {directionTab === 'INWARD' && approvedPurchaseOrders.length > 0 && (
        <div className="mx-6 mt-4 p-3.5 bg-gradient-to-r from-emerald-50 via-teal-50 to-blue-50 border border-emerald-200 rounded-lg shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                {approvedPurchaseOrders.length}
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Approved Purchase Orders Ready for Inward (GRN)
                </h4>
                <p className="text-[11px] text-slate-500">
                  These purchase orders are approved. Click "+ Inward GRN" to receive stock into warehouse.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto">
              {approvedPurchaseOrders.slice(0, 4).map((po) => (
                <button
                  key={po.id}
                  type="button"
                  onClick={() => handleOpenInwardForPo(po)}
                  className="px-2.5 py-1 bg-white border border-emerald-300 hover:border-emerald-600 text-emerald-800 hover:bg-emerald-50 text-xs font-semibold rounded shadow-2xs flex items-center gap-1.5 transition-all flex-shrink-0"
                >
                  <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="font-mono">{po.po_number}</span>
                  <span className="text-[10px] text-slate-500">({po.vendor?.name || 'Vendor'})</span>
                  <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1 py-0.5 rounded font-bold">
                    + Inward GRN
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Data Table */}
      <div className="p-6">
        <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">GRN / Ref No</th>
                  <th className="py-3 px-4">Partner / Destination</th>
                  <th className="py-3 px-4">PO / Sales Order</th>
                  <th className="py-3 px-4">Item Details</th>
                  <th className="py-3 px-4 text-right">Quantity</th>
                  <th className="py-3 px-4">Warehouse</th>
                  <th className="py-3 px-4">Vehicle & Invoice</th>
                  <th className="py-3 px-4">Inspected By</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-center w-28">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-400">
                      Loading transactions...
                    </td>
                  </tr>
                ) : transactions.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-16 text-center">
                      <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <div className="text-slate-500 font-semibold">No transactions found</div>
                      <p className="text-slate-400 text-[11px] mt-0.5">
                        Raise a new Inward or Outward request to initiate stock movement.
                      </p>
                    </td>
                  </tr>
                ) : (
                  transactions.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-blue-700">{t.grn_no}</div>
                        <div className="text-[10px] text-slate-400">{new Date(t.txn_date).toLocaleDateString()}</div>
                      </td>

                      <td className="py-3 px-4 font-medium text-slate-900">
                        {t.partner_name || '-'}
                        <div className="text-[10px] text-slate-400 font-normal">{t.mrn_type}</div>
                      </td>

                      <td className="py-3 px-4 font-mono text-slate-700">
                        <div>{t.po_number || '-'}</div>
                        {t.sales_order && <div className="text-[10px] text-slate-400">SO: {t.sales_order}</div>}
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{t.item_code || '-'}</div>
                        <div className="text-[11px] text-slate-500 max-w-[180px] truncate">{t.item_name}</div>
                      </td>

                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                        {t.qty} <span className="text-[10px] font-normal text-slate-400">{t.unit}</span>
                      </td>

                      <td className="py-3 px-4 text-slate-700 font-medium">
                        {t.direction === 'INWARD' ? t.dest_warehouse_name || '-' : t.src_warehouse_name || '-'}
                      </td>

                      <td className="py-3 px-4 text-slate-600 text-[11px]">
                        {t.truck_number && (
                          <div className="flex items-center gap-1">
                            <Truck className="w-3 h-3 text-slate-400" />
                            <span>{t.truck_number}</span>
                          </div>
                        )}
                        {t.invoice_number && <div className="text-[10px] text-slate-400">Inv: {t.invoice_number}</div>}
                      </td>

                      <td className="py-3 px-4 text-slate-600">{t.inspected_by || '-'}</td>

                      <td className="py-3 px-4 text-center">
                        {t.status === 'APPROVED' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                            <span>APPROVED</span>
                          </span>
                        ) : t.status === 'IQC_PENDING' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                            <span>IQC PENDING</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                            <span>PENDING</span>
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-center">
                        {t.status !== 'APPROVED' ? (
                          <button
                            onClick={() => handleApproveTransaction(t.id)}
                            disabled={approvingId === t.id}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] rounded shadow-2xs flex items-center gap-1 mx-auto transition-colors disabled:opacity-50"
                            title="Approve transaction and increment Live Inventory stock"
                          >
                            <ShieldCheck className="w-3 h-3" />
                            <span>{approvingId === t.id ? 'Syncing...' : 'Approve'}</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-emerald-600 font-semibold flex items-center justify-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Stock Synced
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="bg-slate-50 px-6 py-2.5 border-t border-slate-200 text-xs text-slate-600 font-medium">
            Showing {transactions.length} {directionTab.toLowerCase()} transactions
          </div>
        </div>
      </div>

      {/* New Inward Request Modal */}
      {isInwardModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-xl w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <h3 className="text-base font-bold text-slate-900">New Inward Goods Receipt (GRN)</h3>
              <button onClick={() => setIsInwardModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveInward} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Supplier / Vendor *</label>
                  <select
                    required
                    value={inwardForm.partner_name}
                    onChange={(e) => setInwardForm({ ...inwardForm, partner_name: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  >
                    {vendorsList.map((v) => (
                      <option key={v.id} value={v.name}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Linked Purchase Order (Approved POs)
                  </label>
                  <select
                    value={inwardForm.po_id}
                    onChange={(e) => handlePoChangeInward(e.target.value)}
                    className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 font-mono text-xs"
                  >
                    <option value="">None / Direct Inward</option>
                    {approvedPurchaseOrders.map((p) => (
                      <option key={p.id} value={p.id}>
                        ✓ [APPROVED] {p.po_number} - {p.vendor?.name || 'Vendor'} (₹{Number(p.po_total || 0).toLocaleString('en-IN')})
                      </option>
                    ))}
                    {purchaseOrdersList
                      .filter((p) => !approvedPurchaseOrders.some((a) => a.id === p.id))
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          [{p.status}] {p.po_number} - {p.vendor?.name || 'Vendor'}
                        </option>
                      ))}
                  </select>
                  {inwardForm.po_id && (() => {
                    const selPo = purchaseOrdersList.find((p) => p.id === inwardForm.po_id);
                    if (!selPo) return null;
                    return (
                      <div className="mt-1.5 p-2 bg-emerald-50 border border-emerald-200 rounded text-[11px] text-emerald-800">
                        <div className="flex items-center justify-between font-semibold">
                          <span>✓ Approved PO: {selPo.po_number}</span>
                          <span className="font-mono text-emerald-700">₹{Number(selPo.po_total || 0).toLocaleString('en-IN')}</span>
                        </div>
                        <div className="text-slate-600 text-[10px] mt-0.5">
                          Supplier: {selPo.vendor?.name || 'Standard Vendor'} • Status: {selPo.status}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Item to Receive *</label>
                  <select
                    required
                    value={inwardForm.item_id}
                    onChange={(e) => setInwardForm({ ...inwardForm, item_id: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  >
                    {itemsCatalog.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.item_code} - {i.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Destination Warehouse *</label>
                  <select
                    required
                    value={inwardForm.dest_warehouse_id}
                    onChange={(e) => setInwardForm({ ...inwardForm, dest_warehouse_id: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  >
                    {warehousesList.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Inward Quantity *</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={inwardForm.qty}
                    onChange={(e) => setInwardForm({ ...inwardForm, qty: parseFloat(e.target.value) || 0 })}
                    className="w-full h-9 px-3 border border-slate-300 rounded font-mono focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Truck / Vehicle No</label>
                  <input
                    type="text"
                    placeholder="e.g. UP16-BT-4421"
                    value={inwardForm.truck_number}
                    onChange={(e) => setInwardForm({ ...inwardForm, truck_number: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Supplier Invoice No</label>
                  <input
                    type="text"
                    placeholder="e.g. INV-2026-90"
                    value={inwardForm.invoice_number}
                    onChange={(e) => setInwardForm({ ...inwardForm, invoice_number: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Inspected By</label>
                  <input
                    type="text"
                    value={inwardForm.inspected_by}
                    onChange={(e) => setInwardForm({ ...inwardForm, inspected_by: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsInwardModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 font-semibold rounded hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingForm}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded shadow-2xs"
                >
                  {submittingForm ? 'Creating...' : 'Create Inward Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Outward Request Modal */}
      {isOutwardModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-xl w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <h3 className="text-base font-bold text-slate-900">New Outward Material Dispatch (MRN)</h3>
              <button onClick={() => setIsOutwardModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveOutward} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Destination Work-Center / Shop *</label>
                  <input
                    type="text"
                    required
                    value={outwardForm.partner_name}
                    onChange={(e) => setOutwardForm({ ...outwardForm, partner_name: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Source Warehouse *</label>
                  <select
                    required
                    value={outwardForm.src_warehouse_id}
                    onChange={(e) => setOutwardForm({ ...outwardForm, src_warehouse_id: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  >
                    {warehousesList.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Item to Issue *</label>
                  <select
                    required
                    value={outwardForm.item_id}
                    onChange={(e) => setOutwardForm({ ...outwardForm, item_id: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  >
                    {itemsCatalog.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.item_code} - {i.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Issue Quantity *</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={outwardForm.qty}
                    onChange={(e) => setOutwardForm({ ...outwardForm, qty: parseFloat(e.target.value) || 0 })}
                    className="w-full h-9 px-3 border border-slate-300 rounded font-mono focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Sales Order / Job Reference</label>
                  <input
                    type="text"
                    placeholder="e.g. SO-9821"
                    value={outwardForm.sales_order}
                    onChange={(e) => setOutwardForm({ ...outwardForm, sales_order: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Supervisor / Issuer</label>
                  <input
                    type="text"
                    value={outwardForm.inspected_by}
                    onChange={(e) => setOutwardForm({ ...outwardForm, inspected_by: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsOutwardModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 font-semibold rounded hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingForm}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded shadow-2xs"
                >
                  {submittingForm ? 'Creating...' : 'Create Outward Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
