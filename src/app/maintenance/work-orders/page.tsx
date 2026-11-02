'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useSite } from '@/context/SiteContext';
import {
  Wrench,
  Plus,
  Clock,
  CheckCircle,
  AlertTriangle,
  ChevronRight,
  Filter,
  Search,
  RefreshCw,
} from 'lucide-react';
import WorkOrderDetailDrawer from '@/components/WorkOrderDetailDrawer';

export default function WorkOrdersPage() {
  const { activeSite, selectedSite } = useSite();
  const siteId = activeSite?.id || selectedSite?.id || 'ALL';

  const [workOrders, setWorkOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedWo, setSelectedWo] = useState<any | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [parts, setParts] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  // New Work Order Modal
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newWoType, setNewWoType] = useState('CORRECTIVE');
  const [newPriority, setNewPriority] = useState('MEDIUM');
  const [newEstHours, setNewEstHours] = useState('2');
  const [machines, setMachines] = useState<any[]>([]);
  const [selectedMachineId, setSelectedMachineId] = useState('');

  const fetchWorkOrders = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (siteId && siteId !== 'ALL') q.set('site_id', siteId);
      if (statusFilter && statusFilter !== 'ALL') q.set('status', statusFilter);

      const res = await fetch(`/api/v1/work-orders?${q.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setWorkOrders(json.data || []);
      }
    } catch (err) {
      console.error('Failed to fetch work orders:', err);
    } finally {
      setLoading(false);
    }
  }, [siteId, statusFilter]);

  const fetchPartsAndMachines = useCallback(async () => {
    try {
      const [itemsRes, machinesRes] = await Promise.all([
        fetch('/api/v1/items?page_size=100'),
        fetch('/api/v1/machines'),
      ]);
      if (itemsRes.ok) {
        const itemsJson = await itemsRes.json();
        const rawItems = itemsJson.data || [];
        setParts(
          rawItems.map((it: any) => ({
            id: it.id,
            partNumber: it.itemCode,
            name: it.name,
            unitCost: 50,
            quantityOnHand: 100,
          }))
        );
      }
      if (machinesRes.ok) {
        const mJson = await machinesRes.json();
        const rawMachines = mJson.data || mJson.machines || [];
        setMachines(rawMachines);
        if (rawMachines.length > 0 && !selectedMachineId) {
          setSelectedMachineId(rawMachines[0].id);
        }
      }
    } catch (err) {
      console.error('Failed to fetch metadata:', err);
    }
  }, [selectedMachineId]);

  useEffect(() => {
    fetchWorkOrders();
  }, [fetchWorkOrders]);

  useEffect(() => {
    fetchPartsAndMachines();
  }, [fetchPartsAndMachines]);

  const handleOpenDrawer = async (wo: any) => {
    try {
      const res = await fetch(`/api/v1/work-orders/${wo.id}`);
      if (res.ok) {
        const json = await res.json();
        setSelectedWo(json.data);
      } else {
        setSelectedWo(wo);
      }
    } catch {
      setSelectedWo(wo);
    }
    setIsDrawerOpen(true);
  };

  const handleCreateWo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/work-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          site_id: siteId !== 'ALL' ? siteId : undefined,
          machine_id: selectedMachineId || undefined,
          title: newTitle,
          description: newDescription,
          wo_type: newWoType,
          priority: newPriority,
          estimated_hrs: parseFloat(newEstHours || '1'),
        }),
      });
      if (res.ok) {
        setIsNewModalOpen(false);
        setNewTitle('');
        setNewDescription('');
        fetchWorkOrders();
      }
    } catch (err) {
      console.error('Failed to create work order:', err);
    }
  };

  const filteredOrders = workOrders.filter((wo) => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      wo.woNumber.toLowerCase().includes(term) ||
      wo.title.toLowerCase().includes(term) ||
      (wo.machine?.name && wo.machine.name.toLowerCase().includes(term))
    );
  });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-blue-500/10 border border-blue-500/20 rounded-xl text-blue-400">
              <Wrench className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">Plant Work Orders Registry</h1>
              <p className="text-xs text-slate-400">
                Corrective breakdowns, scheduled PM routines, and spare parts allocation
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={fetchWorkOrders}
            className="p-2 bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-400 hover:text-white rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition-colors"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          <button
            onClick={() => setIsNewModalOpen(true)}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center space-x-2 shadow-lg shadow-blue-600/20 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Raise Work Order</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 bg-slate-900/60 border border-slate-800/80 p-3 rounded-2xl">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by WO#, title, or asset..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex items-center space-x-2">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-xs text-slate-400 font-semibold">Status:</span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">All Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="OPEN">Open</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="COMPLETED">Completed</option>
            <option value="CLOSED">Closed</option>
          </select>
        </div>
      </div>

      {/* Work Orders Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/40 text-slate-400 uppercase text-[10px] tracking-wider">
                <th className="py-3 px-4">WO Number</th>
                <th className="py-3 px-4">Title &amp; Asset</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Priority</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Est / Actual Hrs</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-slate-500">
                    Loading Work Orders...
                  </td>
                </tr>
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-slate-500">
                    No work orders found. Raise a new work order above.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((wo) => (
                  <tr
                    key={wo.id}
                    onClick={() => handleOpenDrawer(wo)}
                    className="hover:bg-slate-800/40 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4 font-bold text-blue-400">{wo.woNumber}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-200">{wo.title}</div>
                      <div className="text-[11px] text-slate-500">
                        Asset: {wo.machine?.name || 'General Facility'}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          wo.woType === 'BREAKDOWN'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                            : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                        }`}
                      >
                        {wo.woType}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          wo.priority === 'CRITICAL'
                            ? 'bg-rose-500/20 text-rose-400'
                            : wo.priority === 'HIGH'
                            ? 'bg-amber-500/20 text-amber-400'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {wo.priority}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          wo.status === 'CLOSED'
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                            : wo.status === 'IN_PROGRESS'
                            ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {wo.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-300">
                      {wo.estimatedHrs ?? 0}h / {wo.actualHrs ?? 0}h
                    </td>
                    <td className="py-3 px-4 text-right">
                      <span className="inline-flex items-center text-blue-400 hover:text-blue-300 font-semibold">
                        Details <ChevronRight className="w-3.5 h-3.5 ml-1" />
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Work Order Detail Drawer Component */}
      <WorkOrderDetailDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        workOrder={selectedWo}
        siteId={siteId}
        parts={parts}
        onWorkOrderUpdated={() => {
          fetchWorkOrders();
          if (selectedWo) {
            handleOpenDrawer(selectedWo);
          }
        }}
      />

      {/* Create Work Order Modal */}
      {isNewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg shadow-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-100 flex items-center space-x-2">
              <Wrench className="w-5 h-5 text-blue-400" />
              <span>Raise New Work Order</span>
            </h3>

            <form onSubmit={handleCreateWo} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Work Order Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Hydraulic Pump Valve Seal Leakage"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Target Machine Asset</label>
                <select
                  value={selectedMachineId}
                  onChange={(e) => setSelectedMachineId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-blue-500"
                >
                  {machines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.path || m.name})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Type</label>
                  <select
                    value={newWoType}
                    onChange={(e) => setNewWoType(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-blue-500"
                  >
                    <option value="CORRECTIVE">Corrective Maintenance</option>
                    <option value="PREVENTIVE">Preventive Maintenance</option>
                    <option value="BREAKDOWN">Breakdown Repair</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Priority</label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-blue-500"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="CRITICAL">Critical</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Estimated Hours</label>
                <input
                  type="number"
                  min="0.5"
                  step="0.5"
                  value={newEstHours}
                  onChange={(e) => setNewEstHours(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Description / Symptoms</label>
                <textarea
                  rows={3}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Observed noise, vibration, overheating..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsNewModalOpen(false)}
                  className="px-4 py-2 border border-slate-800 hover:bg-slate-800 text-slate-400 rounded-xl font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl shadow-lg"
                >
                  Create Work Order
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
