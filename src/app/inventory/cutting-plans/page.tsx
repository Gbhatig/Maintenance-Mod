'use client';

import React, { useState, useEffect } from 'react';
import {
  Scissors,
  Repeat,
  RotateCcw,
  Search,
  Plus,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  X,
  FileText,
} from 'lucide-react';
import { useSiteContext } from '@/context/SiteContext';
import { useCurrentUser } from '@/context/UserContext';

export default function CuttingPlansAndConversionsPage() {
  const { activeSiteId } = useSiteContext();
  const { hasPermission } = useCurrentUser();
  const canConsumeCutting = hasPermission('CUTTING_PLANS', 'canExecuteCuttingPlan');
  const canConvertMaterial = hasPermission('MATERIAL_CONVERSIONS', 'canRunMaterialConversion');
  const canProcessReturn = hasPermission('VENDOR_RETURNS', 'canProcessVendorReturn');
  const [activeTab, setActiveTab] = useState<'CUTTING' | 'CONVERSION' | 'RETURNS'>('CUTTING');

  const [cuttingPlans, setCuttingPlans] = useState<any[]>([]);
  const [conversions, setConversions] = useState<any[]>([]);
  const [vendorReturns, setVendorReturns] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Modals
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
  const [isConvModalOpen, setIsConvModalOpen] = useState(false);
  const [isReturnModalOpen, setIsReturnModalOpen] = useState(false);

  // Lookups
  const [itemsCatalog, setItemsCatalog] = useState<any[]>([]);
  const [machinesList, setMachinesList] = useState<any[]>([]);
  const [vendorsList, setVendorsList] = useState<any[]>([]);
  const [warehousesList, setWarehousesList] = useState<any[]>([]);

  // Phase 2 Operational Action Modals
  const [consumeTarget, setConsumeTarget] = useState<any | null>(null);
  const [consumeForm, setConsumeForm] = useState({
    warehouse_id: '',
    consumed: '' as any,
    waste: '' as any,
    reusable_offcut: '' as any,
  });

  const [postConvTarget, setPostConvTarget] = useState<any | null>(null);
  const [postConvForm, setPostConvForm] = useState({
    warehouse_id: '',
    from_stage: 'RM',
    to_stage: 'WIP',
    output_item_id: '',
    output_qty: '' as any,
  });
  const [postedConversionIds, setPostedConversionIds] = useState<Record<string, boolean>>({});

  const [approveReturnTarget, setApproveReturnTarget] = useState<any | null>(null);
  const [approveReturnForm, setApproveReturnForm] = useState({
    warehouse_id: '',
    stage: 'REJECTED',
  });
  const [actioningId, setActioningId] = useState<string | null>(null);

  // Forms
  const [planForm, setPlanForm] = useState({
    sales_order: '',
    stock_item_id: '',
    stock_needed: '' as any,
    required: '' as any,
    consumed: '' as any,
    waste: '' as any,
    reusable_offcut: '' as any,
    status: '',
  });

  const [convForm, setConvForm] = useState({
    process: '',
    machine_id: '',
    item_id: '',
    qty: '' as any,
    output_grade: '',
    coat_microns: '',
  });

  const [returnForm, setReturnForm] = useState({
    vendor_name: '',
    item_id: '',
    qty: '' as any,
    inspected_by: '',
    requested_by: '',
    approved_by: '',
    status: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showNotification = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const siteQuery = activeSiteId && activeSiteId !== 'ALL' ? `?site_id=${activeSiteId}` : '';
      if (activeTab === 'CUTTING') {
        const res = await fetch(`/api/v1/cutting-plans${siteQuery}`);
        if (res.ok) setCuttingPlans((await res.json()).data || []);
      } else if (activeTab === 'CONVERSION') {
        const res = await fetch(`/api/v1/material-conversions${siteQuery}`);
        if (res.ok) setConversions((await res.json()).data || []);
      } else {
        const res = await fetch(`/api/v1/vendor-returns${siteQuery}`);
        if (res.ok) setVendorReturns((await res.json()).data || []);
      }
    } catch (err) {
      console.error('Fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchLookups = async () => {
    try {
      const siteQuery = activeSiteId && activeSiteId !== 'ALL' ? `site_id=${activeSiteId}` : '';
      const [itRes, mcRes, vnRes, whRes] = await Promise.all([
        fetch(`/api/v1/items?page_size=100${siteQuery ? `&${siteQuery}` : ''}`),
        fetch(`/api/v1/machines${siteQuery ? `?${siteQuery}` : ''}`),
        fetch(`/api/v1/vendors${siteQuery ? `?${siteQuery}` : ''}`),
        fetch(`/api/v1/warehouses${siteQuery ? `?${siteQuery}` : ''}`),
      ]);
      if (itRes.ok) setItemsCatalog((await itRes.json()).data || []);
      if (mcRes.ok) setMachinesList((await mcRes.json()).data || []);
      if (vnRes.ok) setVendorsList((await vnRes.json()).data || []);
      if (whRes.ok) setWarehousesList((await whRes.json()).data || []);
    } catch (err) {
      console.error('Lookups error:', err);
    }
  };

  useEffect(() => {
    fetchLookups();
  }, [activeSiteId]);

  useEffect(() => {
    fetchData();
  }, [activeTab, activeSiteId]);

  // Submit Cutting Plan
  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planForm.stock_item_id) {
      showNotification('Parent stock item is required', 'error');
      return;
    }
    const needed = parseFloat(planForm.stock_needed as any);
    if (isNaN(needed) || needed <= 0) {
      showNotification('Stock needed must be greater than 0', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...planForm,
        stock_needed: needed,
        required: parseFloat(planForm.required as any) || 0,
        consumed: parseFloat(planForm.consumed as any) || 0,
        waste: parseFloat(planForm.waste as any) || 0,
        reusable_offcut: parseFloat(planForm.reusable_offcut as any) || 0,
        site_id: (activeSiteId && activeSiteId !== 'ALL') ? activeSiteId : null,
      };
      const res = await fetch('/api/v1/cutting-plans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('Failed to create cutting plan');
      showNotification('Cutting plan created successfully!');
      setIsPlanModalOpen(false);
      fetchData();
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // Submit Conversion
  const handleSaveConversion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convForm.process?.trim()) {
      showNotification('Conversion process is required', 'error');
      return;
    }
    if (!convForm.item_id) {
      showNotification('Material item is required', 'error');
      return;
    }
    const convQty = parseFloat(convForm.qty as any);
    if (isNaN(convQty) || convQty <= 0) {
      showNotification('Quantity must be greater than 0', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        process: convForm.process.trim(),
        machine_id: convForm.machine_id || null,
        item_id: convForm.item_id,
        qty: convQty,
        site_id: (activeSiteId && activeSiteId !== 'ALL') ? activeSiteId : null,
        attributes: { OutputGrade: convForm.output_grade, CoatMicrons: convForm.coat_microns },
      };
      const res = await fetch('/api/v1/material-conversions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('Failed to record material conversion');
      showNotification('Material conversion logged successfully!');
      setIsConvModalOpen(false);
      fetchData();
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // Submit Vendor Return
  const handleSaveReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnForm.vendor_name?.trim()) {
      showNotification('Vendor name is required', 'error');
      return;
    }
    if (!returnForm.item_id) {
      showNotification('Item selection is required', 'error');
      return;
    }
    const retQty = parseFloat(returnForm.qty as any);
    if (isNaN(retQty) || retQty <= 0) {
      showNotification('Return quantity must be greater than 0', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...returnForm,
        vendor_name: returnForm.vendor_name.trim(),
        qty: retQty,
        site_id: (activeSiteId && activeSiteId !== 'ALL') ? activeSiteId : null,
      };
      const res = await fetch('/api/v1/vendor-returns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('Failed to create vendor return');
      showNotification('Vendor return note created successfully!');
      setIsReturnModalOpen(false);
      fetchData();
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const openConsumeModal = (cp: any) => {
    setConsumeTarget(cp);
    setConsumeForm({
      warehouse_id: warehousesList[0]?.id || '',
      consumed: cp.consumed > 0 ? cp.consumed : cp.stockNeeded,
      waste: cp.waste || 0,
      reusable_offcut: cp.reusableOffcut || 0,
    });
  };

  const handleConsumePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consumeTarget || !consumeForm.warehouse_id) {
      showNotification('Please select a source warehouse', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`/api/v1/cutting-plans/${consumeTarget.id}/consume`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          warehouse_id: consumeForm.warehouse_id,
          consumed: Number(consumeForm.consumed),
          waste: Number(consumeForm.waste || 0),
          reusable_offcut: Number(consumeForm.reusable_offcut || 0),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Failed to consume cutting plan');
      showNotification(json.message || `Cutting plan ${consumeTarget.planNo} consumed`);
      setConsumeTarget(null);
      fetchData();
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const openPostConversionModal = (cv: any) => {
    setPostConvTarget(cv);
    setPostConvForm({
      warehouse_id: cv.machine?.warehouseId || warehousesList[0]?.id || '',
      from_stage: 'RM',
      to_stage: 'WIP',
      output_item_id: cv.itemId || '',
      output_qty: cv.qty,
    });
  };

  const handlePostConversion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postConvTarget || !postConvForm.warehouse_id) {
      showNotification('Please select a target warehouse', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`/api/v1/material-conversions/${postConvTarget.id}/post`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          warehouse_id: postConvForm.warehouse_id,
          from_stage: postConvForm.from_stage,
          to_stage: postConvForm.to_stage,
          output_item_id: postConvForm.output_item_id || undefined,
          output_qty: Number(postConvForm.output_qty),
        }),
      });
      const json = await res.json();
      if (res.status === 409) {
        setPostedConversionIds((prev) => ({ ...prev, [postConvTarget.id]: true }));
        throw new Error(json.error?.message || 'This conversion has already been posted');
      }
      if (!res.ok) throw new Error(json.error?.message || 'Failed to post conversion');
      setPostedConversionIds((prev) => ({ ...prev, [postConvTarget.id]: true }));
      showNotification(json.message || 'Conversion posted to inventory ledger');
      setPostConvTarget(null);
      fetchData();
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const openApproveReturnModal = (vr: any) => {
    setApproveReturnTarget(vr);
    setApproveReturnForm({
      warehouse_id: warehousesList[0]?.id || '',
      stage: 'REJECTED',
    });
  };

  const handleApproveReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveReturnTarget || !approveReturnForm.warehouse_id) {
      showNotification('Please select a warehouse to deduct returned stock from', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`/api/v1/vendor-returns/${approveReturnTarget.id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(approveReturnForm),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Failed to approve vendor return');
      showNotification(json.message || `Return ${approveReturnTarget.returnNoteNo} approved & stock deducted`);
      setApproveReturnTarget(null);
      fetchData();
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRejectReturn = async (vr: any) => {
    if (!window.confirm(`Reject vendor return "${vr.returnNoteNo}"?`)) return;
    setActioningId(vr.id);
    try {
      const res = await fetch(`/api/v1/vendor-returns/${vr.id}/reject`, { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Failed to reject return');
      showNotification(`Return ${vr.returnNoteNo} rejected`);
      fetchData();
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setActioningId(null);
    }
  };

  const handleMarkReturned = async (vr: any) => {
    setActioningId(vr.id);
    try {
      const res = await fetch(`/api/v1/vendor-returns/${vr.id}/returned`, { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Failed to mark returned');
      showNotification(`Return ${vr.returnNoteNo} marked as RETURNED`);
      fetchData();
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setActioningId(null);
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#F8FAFC]">
      {/* Toast */}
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

      {/* Top Header */}
      <div className="bg-white border-b border-slate-200 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="text-sm font-semibold text-slate-500">Shopfloor Operations</span>
          <span className="text-sm font-bold text-slate-300">|</span>
          <span className="text-base font-bold text-slate-900">Cutting, Conversions & Returns</span>
          <button
            onClick={fetchData}
            disabled={loading}
            title="Reload"
            className="p-1.5 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-full transition-colors ml-1"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div>
          {activeTab === 'CUTTING' && (
            <button
              onClick={() => {
                setPlanForm({
                  sales_order: '',
                  stock_item_id: '',
                  stock_needed: '' as any,
                  required: '' as any,
                  consumed: '' as any,
                  waste: '' as any,
                  reusable_offcut: '' as any,
                  status: '',
                });
                setIsPlanModalOpen(true);
              }}
              className="h-8 px-3.5 bg-[#1E293B] hover:bg-slate-800 text-white font-semibold text-xs rounded flex items-center gap-1.5 shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ New Cutting Plan</span>
            </button>
          )}

          {activeTab === 'CONVERSION' && (
            <button
              onClick={() => {
                setConvForm({
                  process: '',
                  machine_id: '',
                  item_id: '',
                  qty: '' as any,
                  output_grade: '',
                  coat_microns: '',
                });
                setIsConvModalOpen(true);
              }}
              className="h-8 px-3.5 bg-[#1E293B] hover:bg-slate-800 text-white font-semibold text-xs rounded flex items-center gap-1.5 shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ Record Conversion</span>
            </button>
          )}

          {activeTab === 'RETURNS' && (
            <button
              onClick={() => {
                setReturnForm({
                  vendor_name: '',
                  item_id: '',
                  qty: '' as any,
                  inspected_by: '',
                  requested_by: '',
                  approved_by: '',
                  status: '',
                });
                setIsReturnModalOpen(true);
              }}
              className="h-8 px-3.5 bg-[#1E293B] hover:bg-slate-800 text-white font-semibold text-xs rounded flex items-center gap-1.5 shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ New Vendor Return</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs Switcher */}
      <div className="bg-white border-b border-slate-200 px-6 flex items-center space-x-1">
        <button
          onClick={() => setActiveTab('CUTTING')}
          className={`py-3 px-5 text-xs font-bold border-b-2 flex items-center gap-2 transition-colors cursor-pointer ${
            activeTab === 'CUTTING'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <Scissors className="w-4 h-4" />
          <span>Cutting Plans</span>
        </button>

        <button
          onClick={() => setActiveTab('CONVERSION')}
          className={`py-3 px-5 text-xs font-bold border-b-2 flex items-center gap-2 transition-colors cursor-pointer ${
            activeTab === 'CONVERSION'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <Repeat className="w-4 h-4" />
          <span>Material Conversion</span>
        </button>

        <button
          onClick={() => setActiveTab('RETURNS')}
          className={`py-3 px-5 text-xs font-bold border-b-2 flex items-center gap-2 transition-colors cursor-pointer ${
            activeTab === 'RETURNS'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <RotateCcw className="w-4 h-4" />
          <span>Vendor Returns</span>
        </button>
      </div>

      {/* Content Body */}
      <div className="p-6">
        <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
          {/* TAB 1: CUTTING PLANS */}
          {activeTab === 'CUTTING' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4">Plan No</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Sales Order</th>
                    <th className="py-3 px-4">Stock Item</th>
                    <th className="py-3 px-4 text-right">Stock Needed</th>
                    <th className="py-3 px-4 text-right">Required</th>
                    <th className="py-3 px-4 text-right">Consumed</th>
                    <th className="py-3 px-4 text-right">Waste</th>
                    <th className="py-3 px-4 text-right">Reusable Offcut</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cuttingPlans.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-12 text-center text-slate-400">
                        No cutting plans found. Click "+ New Cutting Plan" to schedule stock cutting.
                      </td>
                    </tr>
                  ) : (
                    cuttingPlans.map((cp) => (
                      <tr key={cp.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-blue-700">{cp.planNo}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              cp.status === 'CONSUMED'
                                ? 'bg-blue-100 text-blue-800'
                                : cp.status === 'APPROVED' || cp.status === 'OPEN'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {cp.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-700">{cp.salesOrder || '-'}</td>
                        <td className="py-3 px-4 font-medium text-slate-900">
                          {cp.stockItem?.itemCode} - {cp.stockItem?.name}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-800">{cp.stockNeeded}</td>
                        <td className="py-3 px-4 text-right font-mono text-slate-700">{cp.required}</td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">{cp.consumed}</td>
                        <td className="py-3 px-4 text-right font-mono text-rose-600 font-semibold">{cp.waste}</td>
                        <td className="py-3 px-4 text-right font-mono text-emerald-600 font-semibold">{cp.reusableOffcut}</td>
                        <td className="py-3 px-4 text-slate-500">{new Date(cp.createdAt).toLocaleDateString()}</td>
                        <td className="py-3 px-4 text-right">
                          {cp.status === 'OPEN' || cp.status === 'APPROVED' ? (
                            <button
                              type="button"
                              disabled={!canConsumeCutting}
                              title={canConsumeCutting ? 'Consume cutting plan' : 'Requires [canExecuteCuttingPlan] responsibility'}
                              onClick={() => openConsumeModal(cp)}
                              className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded text-[11px] font-semibold shadow-2xs"
                            >
                              Consume Plan
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400 font-medium">
                              {cp.status === 'CONSUMED' ? 'Posted' : cp.status}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 2: MATERIAL CONVERSION */}
          {activeTab === 'CONVERSION' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4">Process Name</th>
                    <th className="py-3 px-4">Machine / Work-Center</th>
                    <th className="py-3 px-4">Converted Item</th>
                    <th className="py-3 px-4 text-right">Quantity</th>
                    <th className="py-3 px-4">Attributes</th>
                    <th className="py-3 px-4">Converted At</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {conversions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        No material conversions logged. Click "+ Record Conversion" to add a process record.
                      </td>
                    </tr>
                  ) : (
                    conversions.map((cv) => (
                      <tr key={cv.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4 font-semibold text-blue-900">{cv.process}</td>
                        <td className="py-3 px-4 text-slate-700">{cv.machine?.name || 'Shopfloor Machine'}</td>
                        <td className="py-3 px-4 font-medium text-slate-900">
                          {cv.item?.itemCode} - {cv.item?.name}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">{cv.qty}</td>
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-600">
                          {typeof cv.attributes === 'string' ? cv.attributes : JSON.stringify(cv.attributes)}
                        </td>
                        <td className="py-3 px-4 text-slate-500">{new Date(cv.convertedAt).toLocaleString()}</td>
                        <td className="py-3 px-4 text-right">
                          {postedConversionIds[cv.id] ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              Posted
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={!canConvertMaterial}
                              title={canConvertMaterial ? 'Post conversion to stock' : 'Requires [canRunMaterialConversion] responsibility'}
                              onClick={() => openPostConversionModal(cv)}
                              className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded text-[11px] font-semibold shadow-2xs"
                            >
                              Post to Stock
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 3: VENDOR RETURNS */}
          {activeTab === 'RETURNS' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4">Return Note No</th>
                    <th className="py-3 px-4">Vendor Name</th>
                    <th className="py-3 px-4">Returned Item</th>
                    <th className="py-3 px-4 text-right">Quantity</th>
                    <th className="py-3 px-4">Inspected By</th>
                    <th className="py-3 px-4">Requested By</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Return Date</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {vendorReturns.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-400">
                        No vendor returns recorded. Click "+ New Vendor Return" to issue a debit return note.
                      </td>
                    </tr>
                  ) : (
                    vendorReturns.map((vr) => (
                      <tr key={vr.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-rose-700">{vr.returnNoteNo}</td>
                        <td className="py-3 px-4 font-medium text-slate-900">{vr.vendorName}</td>
                        <td className="py-3 px-4 text-slate-700">
                          {vr.item ? `${vr.item.itemCode} - ${vr.item.name}` : '-'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">{vr.qty}</td>
                        <td className="py-3 px-4 text-slate-600">{vr.inspectedBy || '-'}</td>
                        <td className="py-3 px-4 text-slate-600">{vr.requestedBy || '-'}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              vr.status === 'APPROVED'
                                ? 'bg-blue-100 text-blue-800'
                                : vr.status === 'RETURNED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : vr.status === 'REJECTED'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {vr.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-500">{new Date(vr.returnDate).toLocaleDateString()}</td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {vr.status === 'DRAFT' && (
                              <>
                                <button
                                  type="button"
                                  disabled={actioningId === vr.id || !canProcessReturn}
                                  title={canProcessReturn ? 'Approve & deduct returned stock' : 'Requires [canProcessVendorReturn] responsibility'}
                                  onClick={() => openApproveReturnModal(vr)}
                                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded text-[11px] font-semibold"
                                >
                                  Approve &amp; Deduct
                                </button>
                                <button
                                  type="button"
                                  disabled={actioningId === vr.id}
                                  onClick={() => handleRejectReturn(vr)}
                                  className="px-2 py-1 border border-rose-300 text-rose-700 hover:bg-rose-50 rounded text-[11px] font-semibold"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            {vr.status === 'APPROVED' && (
                              <button
                                type="button"
                                disabled={actioningId === vr.id}
                                onClick={() => handleMarkReturned(vr)}
                                className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-[11px] font-semibold"
                              >
                                Mark Returned
                              </button>
                            )}
                            {(vr.status === 'RETURNED' || vr.status === 'REJECTED') && (
                              <span className="text-[11px] text-slate-400 font-medium">Closed</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* New Cutting Plan Modal */}
      {isPlanModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <h3 className="text-base font-bold text-slate-900">New Cutting Plan</h3>
              <button onClick={() => setIsPlanModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSavePlan} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Stock Item *</label>
                <select
                  required
                  value={planForm.stock_item_id}
                  onChange={(e) => setPlanForm({ ...planForm, stock_item_id: e.target.value })}
                  className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                >
                  <option value="">Select Stock Item</option>
                  {itemsCatalog.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.item_code} - {i.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Sales Order Ref</label>
                  <input
                    type="text"
                    placeholder="e.g. SO-9821"
                    value={planForm.sales_order}
                    onChange={(e) => setPlanForm({ ...planForm, sales_order: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Stock Needed (Kg/Mtr)</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={planForm.stock_needed ?? ''}
                    onChange={(e) => setPlanForm({ ...planForm, stock_needed: e.target.value === '' ? ('' as any) : parseFloat(e.target.value) })}
                    className="w-full h-9 px-3 border border-slate-300 rounded font-mono focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Required</label>
                  <input
                    type="number"
                    step="any"
                    value={planForm.required ?? ''}
                    onChange={(e) => setPlanForm({ ...planForm, required: e.target.value === '' ? ('' as any) : parseFloat(e.target.value) })}
                    className="w-full h-9 px-3 border border-slate-300 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Waste</label>
                  <input
                    type="number"
                    step="any"
                    value={planForm.waste ?? ''}
                    onChange={(e) => setPlanForm({ ...planForm, waste: e.target.value === '' ? ('' as any) : parseFloat(e.target.value) })}
                    className="w-full h-9 px-3 border border-slate-300 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Reusable Offcut</label>
                  <input
                    type="number"
                    step="any"
                    value={planForm.reusable_offcut ?? ''}
                    onChange={(e) => setPlanForm({ ...planForm, reusable_offcut: e.target.value === '' ? ('' as any) : parseFloat(e.target.value) })}
                    className="w-full h-9 px-3 border border-slate-300 rounded font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsPlanModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 font-semibold rounded hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded"
                >
                  {submitting ? 'Saving...' : 'Create Cutting Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Conversion Modal */}
      {isConvModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <h3 className="text-base font-bold text-slate-900">Record Material Conversion</h3>
              <button onClick={() => setIsConvModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveConversion} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Process Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Shot Blasting & Priming"
                  value={convForm.process}
                  onChange={(e) => setConvForm({ ...convForm, process: e.target.value })}
                  className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Item to Convert *</label>
                  <select
                    required
                    value={convForm.item_id}
                    onChange={(e) => setConvForm({ ...convForm, item_id: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="">Select Item to Convert</option>
                    {itemsCatalog.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.item_code} - {i.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Converted Qty *</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={convForm.qty ?? ''}
                    onChange={(e) => setConvForm({ ...convForm, qty: e.target.value === '' ? ('' as any) : parseFloat(e.target.value) })}
                    className="w-full h-9 px-3 border border-slate-300 rounded font-mono focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsConvModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 font-semibold rounded hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded"
                >
                  {submitting ? 'Saving...' : 'Save Conversion'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Vendor Return Modal */}
      {isReturnModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <h3 className="text-base font-bold text-slate-900">New Vendor Return Note (Debit Note)</h3>
              <button onClick={() => setIsReturnModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveReturn} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Vendor *</label>
                <select
                  required
                  value={returnForm.vendor_name}
                  onChange={(e) => setReturnForm({ ...returnForm, vendor_name: e.target.value })}
                  className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                >
                  <option value="">Select Vendor</option>
                  {vendorsList.map((v) => (
                    <option key={v.id} value={v.name}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Returned Item *</label>
                  <select
                    required
                    value={returnForm.item_id}
                    onChange={(e) => setReturnForm({ ...returnForm, item_id: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="">Select Returned Item</option>
                    {itemsCatalog.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.item_code} - {i.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Return Qty *</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={returnForm.qty ?? ''}
                    onChange={(e) => setReturnForm({ ...returnForm, qty: e.target.value === '' ? ('' as any) : parseFloat(e.target.value) })}
                    className="w-full h-9 px-3 border border-slate-300 rounded font-mono focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsReturnModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 font-semibold rounded hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded"
                >
                  {submitting ? 'Saving...' : 'Issue Return Note'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Consume Cutting Plan Modal */}
      {consumeTarget && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <h3 className="text-base font-bold text-slate-900">
                Consume Cutting Plan ({consumeTarget.planNo})
              </h3>
              <button onClick={() => setConsumeTarget(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleConsumePlan} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Source Warehouse *</label>
                <select
                  required
                  value={consumeForm.warehouse_id}
                  onChange={(e) => setConsumeForm({ ...consumeForm, warehouse_id: e.target.value })}
                  className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                >
                  <option value="">Select Warehouse</option>
                  {warehousesList.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.type})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Consumed *</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={consumeForm.consumed}
                    onChange={(e) => setConsumeForm({ ...consumeForm, consumed: e.target.value })}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Waste</label>
                  <input
                    type="number"
                    step="any"
                    value={consumeForm.waste}
                    onChange={(e) => setConsumeForm({ ...consumeForm, waste: e.target.value })}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Offcut Return</label>
                  <input
                    type="number"
                    step="any"
                    value={consumeForm.reusable_offcut}
                    onChange={(e) => setConsumeForm({ ...consumeForm, reusable_offcut: e.target.value })}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded font-mono"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                Deducts consumed stock and credits reusable offcut back to inventory atomically.
              </p>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setConsumeTarget(null)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 font-semibold rounded"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded"
                >
                  {submitting ? 'Posting...' : 'Confirm Consume'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Post Material Conversion Modal */}
      {postConvTarget && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <h3 className="text-base font-bold text-slate-900">
                Post Conversion ({postConvTarget.process})
              </h3>
              <button onClick={() => setPostConvTarget(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handlePostConversion} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Warehouse *</label>
                <select
                  required
                  value={postConvForm.warehouse_id}
                  onChange={(e) => setPostConvForm({ ...postConvForm, warehouse_id: e.target.value })}
                  className="w-full h-9 px-3 border border-slate-300 rounded"
                >
                  <option value="">Select Warehouse</option>
                  {warehousesList.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.type})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">From Stage *</label>
                  <select
                    value={postConvForm.from_stage}
                    onChange={(e) => setPostConvForm({ ...postConvForm, from_stage: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded"
                  >
                    {['RM', 'WIP', 'FG', 'REJECTED'].map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">To Stage *</label>
                  <select
                    value={postConvForm.to_stage}
                    onChange={(e) => setPostConvForm({ ...postConvForm, to_stage: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded"
                  >
                    {['WIP', 'FG', 'RM', 'REJECTED'].map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Output Item</label>
                  <select
                    value={postConvForm.output_item_id}
                    onChange={(e) => setPostConvForm({ ...postConvForm, output_item_id: e.target.value })}
                    className="w-full h-9 px-2 border border-slate-300 rounded"
                  >
                    {itemsCatalog.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.item_code} - {i.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Output Qty *</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={postConvForm.output_qty}
                    onChange={(e) => setPostConvForm({ ...postConvForm, output_qty: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setPostConvTarget(null)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 font-semibold rounded"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded"
                >
                  {submitting ? 'Posting...' : 'Post to Stock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Approve Vendor Return Modal */}
      {approveReturnTarget && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <h3 className="text-base font-bold text-slate-900">
                Approve Return ({approveReturnTarget.returnNoteNo})
              </h3>
              <button onClick={() => setApproveReturnTarget(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleApproveReturn} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Source Warehouse *</label>
                <select
                  required
                  value={approveReturnForm.warehouse_id}
                  onChange={(e) => setApproveReturnForm({ ...approveReturnForm, warehouse_id: e.target.value })}
                  className="w-full h-9 px-3 border border-slate-300 rounded"
                >
                  <option value="">Select Warehouse</option>
                  {warehousesList.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.type})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Stock Stage *</label>
                <select
                  value={approveReturnForm.stage}
                  onChange={(e) => setApproveReturnForm({ ...approveReturnForm, stage: e.target.value })}
                  className="w-full h-9 px-3 border border-slate-300 rounded"
                >
                  <option value="REJECTED">REJECTED (Failed Inspection)</option>
                  <option value="RM">RM (Raw Material)</option>
                  <option value="WIP">WIP</option>
                  <option value="FG">FG</option>
                </select>
              </div>
              <p className="text-[11px] text-slate-500">
                Approving deducts {approveReturnTarget.qty} units from the selected warehouse and records a VENDOR_RETURN ledger entry.
              </p>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setApproveReturnTarget(null)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 font-semibold rounded"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded"
                >
                  {submitting ? 'Approving...' : 'Approve & Deduct'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
