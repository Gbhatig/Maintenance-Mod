'use client';

import React, { useState } from 'react';
import {
  Search,
  Filter,
  AlertCircle,
  Clock,
  Truck,
  CheckCircle2,
  XCircle,
  Flag,
  Scissors,
  Layers,
  ChevronDown,
  X,
  Calendar,
  Building2,
  Package,
  Info,
} from 'lucide-react';
import { BackorderLine } from '../types';
import { INITIAL_BACKORDER_LINES } from '../mockData';

export default function BackorderTracker() {
  const [lines, setLines] = useState<BackorderLine[]>(INITIAL_BACKORDER_LINES);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCriticality, setFilterCriticality] = useState<string>('ALL');
  const [showOverdueOnly, setShowOverdueOnly] = useState(false);

  // Active Modals
  const [expediteTarget, setExpediteTarget] = useState<BackorderLine | null>(null);
  const [expediteNote, setExpediteNote] = useState('');
  const [expeditePriority, setExpeditePriority] = useState<'URGENT' | 'HIGH' | 'CRITICAL'>('URGENT');

  const [shortCloseTarget, setShortCloseTarget] = useState<BackorderLine | null>(null);
  const [shortCloseReason, setShortCloseReason] = useState('Vendor Stockout / EOL');

  const [splitShipmentTarget, setSplitShipmentTarget] = useState<BackorderLine | null>(null);
  const [splitQty, setSplitQty] = useState<number>(1);
  const [splitCarrier, setSplitCarrier] = useState('Blue Dart Express');
  const [splitTrackingNo, setSplitTrackingNo] = useState('');
  const [splitEta, setSplitEta] = useState('2026-11-04');

  // Filter lines
  const filteredLines = lines.filter((l) => {
    const matchesSearch =
      l.poNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      l.vendorName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      l.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
      l.partDescription.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesCriticality = filterCriticality === 'ALL' || l.criticality === filterCriticality;
    const matchesOverdue = !showOverdueOnly || l.isOverdue;

    return matchesSearch && matchesCriticality && matchesOverdue;
  });

  // Action 1: Flag for Expedite
  const handleConfirmExpedite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expediteTarget) return;

    setLines((prev) =>
      prev.map((item) =>
        item.id === expediteTarget.id
          ? {
              ...item,
              expedited: true,
              expediteNote: `[${expeditePriority}] ${expediteNote || 'Expedited with supplier key account rep.'}`,
            }
          : item
      )
    );
    setExpediteTarget(null);
    setExpediteNote('');
  };

  // Action 2: Accept Short / Close Line
  const handleConfirmShortClose = (e: React.FormEvent) => {
    e.preventDefault();
    if (!shortCloseTarget) return;

    // Remove or mark fulfilled at current received level
    setLines((prev) =>
      prev.map((item) =>
        item.id === shortCloseTarget.id
          ? {
              ...item,
              remainingQty: 0,
              fulfillmentPct: 100,
              expediteNote: `Short Closed: ${shortCloseReason} (Shortage: ${item.remainingQty} ${item.unit})`,
            }
          : item
      )
    );
    setShortCloseTarget(null);
  };

  // Action 3: Log Split Shipment
  const handleConfirmSplitShipment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!splitShipmentTarget) return;

    setLines((prev) =>
      prev.map((item) =>
        item.id === splitShipmentTarget.id
          ? {
              ...item,
              splitShipments: [
                ...(item.splitShipments || []),
                {
                  consignmentNo: splitTrackingNo || `AWB-${Math.floor(100000 + Math.random() * 900000)}`,
                  carrier: splitCarrier,
                  qty: Number(splitQty),
                  eta: splitEta,
                },
              ],
            }
          : item
      )
    );
    setSplitShipmentTarget(null);
    setSplitTrackingNo('');
  };

  // Aggregated summary metrics for header
  const totalBackorderedValue = filteredLines.reduce(
    (acc, curr) => acc + curr.remainingQty * curr.unitPrice,
    0
  );
  const overdueCount = filteredLines.filter((l) => l.isOverdue).length;

  return (
    <div className="space-y-4">
      {/* ─── CONTROLS & MINI-METRICS HEADER ───────────────────────────────── */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Left: Search & Filter Controls */}
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative min-w-[260px] flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by PO #, Vendor, SKU or Description..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 outline-none transition-all"
            />
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-500 font-semibold">Criticality:</span>
            {(['ALL', 'VITAL', 'ESSENTIAL', 'DESIRABLE'] as const).map((crit) => (
              <button
                key={crit}
                type="button"
                onClick={() => setFilterCriticality(crit)}
                className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer transition-colors ${
                  filterCriticality === crit
                    ? 'bg-slate-800 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {crit}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 ml-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showOverdueOnly}
              onChange={(e) => setShowOverdueOnly(e.target.checked)}
              className="rounded text-rose-600 focus:ring-rose-500 w-3.5 h-3.5"
            />
            <span className="text-rose-600 font-bold">Overdue Only</span>
          </label>
        </div>

        {/* Right: Backorder Summary Badges */}
        <div className="flex items-center gap-3 text-xs font-mono pt-2 md:pt-0 border-t md:border-t-0 border-slate-100">
          <div className="bg-slate-50 border border-slate-200 px-3 py-1 rounded-lg">
            <span className="text-[10px] uppercase text-slate-500 block font-sans font-bold">Open Backorders</span>
            <span className="text-slate-900 font-extrabold">{filteredLines.length} Lines</span>
          </div>

          <div className="bg-rose-50 border border-rose-200 px-3 py-1 rounded-lg">
            <span className="text-[10px] uppercase text-rose-600 block font-sans font-bold">Past Due ETA</span>
            <span className="text-rose-700 font-extrabold">{overdueCount} Critical Lines</span>
          </div>

          <div className="bg-indigo-50 border border-indigo-200 px-3 py-1 rounded-lg">
            <span className="text-[10px] uppercase text-indigo-600 block font-sans font-bold">Backordered Value</span>
            <span className="text-indigo-900 font-extrabold">
              ${totalBackorderedValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        </div>
      </div>

      {/* ─── LIVE FULFILLMENT DATA TABLE ───────────────────────────────────── */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#1E293B] text-slate-200 text-[11px] uppercase tracking-wider font-semibold select-none">
              <tr>
                <th className="py-2.5 px-3">PO Number &amp; Date</th>
                <th className="py-2.5 px-3">Vendor</th>
                <th className="py-2.5 px-3">SKU &amp; Description</th>
                <th className="py-2.5 px-2 text-right">Ordered</th>
                <th className="py-2.5 px-2 text-right">Received</th>
                <th className="py-2.5 px-2 text-right">Remaining</th>
                <th className="py-2.5 px-3 text-center">Days Open</th>
                <th className="py-2.5 px-3">Expected Arrival</th>
                <th className="py-2.5 px-3 min-w-[130px]">Fulfillment %</th>
                <th className="py-2.5 px-3 text-right">Action Triggers</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {filteredLines.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-slate-400">
                    No backordered purchase order lines match the specified filter criteria.
                  </td>
                </tr>
              ) : (
                filteredLines.map((row) => {
                  const isHighAging = row.daysOpen >= 14;
                  const isModerateAging = row.daysOpen >= 8 && row.daysOpen < 14;

                  return (
                    <tr
                      key={row.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        row.isOverdue ? 'bg-rose-50/20' : ''
                      }`}
                    >
                      {/* 1. PO Number & Date */}
                      <td className="py-2.5 px-3 whitespace-nowrap font-mono">
                        <div className="font-extrabold text-indigo-700 flex items-center gap-1">
                          {row.poNumber}
                          {row.expedited && (
                            <span
                              className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"
                              title="Flagged for Expedited Delivery"
                            />
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 font-sans">Issued: {row.poDate}</div>
                      </td>

                      {/* 2. Vendor */}
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900 leading-tight truncate max-w-[170px]" title={row.vendorName}>
                          {row.vendorName}
                        </div>
                        <div className="text-[10px] font-mono text-slate-500">{row.vendorCode}</div>
                      </td>

                      {/* 3. SKU & Description */}
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-slate-800">{row.sku}</span>
                          <span
                            className={`text-[9px] px-1.5 py-0.2 rounded font-extrabold uppercase ${
                              row.criticality === 'VITAL'
                                ? 'bg-rose-100 text-rose-800'
                                : row.criticality === 'ESSENTIAL'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {row.criticality}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[220px]" title={row.partDescription}>
                          {row.partDescription}
                        </div>

                        {/* Split shipment preview tag if logged */}
                        {row.splitShipments && row.splitShipments.length > 0 && (
                          <div className="mt-1 flex items-center gap-1 text-[10px] text-indigo-700 font-semibold">
                            <Truck className="w-3 h-3 text-indigo-600" />
                            <span>
                              {row.splitShipments.length} split consignment in transit ({row.splitShipments[0].qty}{' '}
                              {row.unit} via {row.splitShipments[0].carrier})
                            </span>
                          </div>
                        )}
                      </td>

                      {/* 4. Ordered Qty */}
                      <td className="py-2.5 px-2 text-right font-mono font-semibold text-slate-700">
                        {row.orderedQty} <span className="text-[10px] text-slate-400 font-sans">{row.unit}</span>
                      </td>

                      {/* 5. Received Qty */}
                      <td className="py-2.5 px-2 text-right font-mono font-bold text-emerald-700">
                        {row.receivedQty}
                      </td>

                      {/* 6. Remaining Qty */}
                      <td className="py-2.5 px-2 text-right font-mono font-extrabold text-rose-600">
                        {row.remainingQty}
                      </td>

                      {/* 7. Days Open */}
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded font-mono font-bold text-[11px] ${
                            isHighAging
                              ? 'bg-rose-100 text-rose-800 border border-rose-200'
                              : isModerateAging
                              ? 'bg-amber-100 text-amber-800 border border-amber-200'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {row.daysOpen}d
                        </span>
                      </td>

                      {/* 8. Expected Arrival Date */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div
                          className={`font-mono text-xs font-bold flex items-center gap-1 ${
                            row.isOverdue ? 'text-rose-600' : 'text-slate-800'
                          }`}
                        >
                          {row.expectedArrivalDate}
                          {row.isOverdue && (
                            <span className="text-[10px] uppercase font-sans px-1.5 py-0.2 bg-rose-100 text-rose-700 rounded font-extrabold">
                              Past Due
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400">{row.warehouseLocation}</div>
                      </td>

                      {/* 9. Fulfillment % Progress Bar */}
                      <td className="py-2.5 px-3">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-mono">
                            <span className="font-bold text-slate-800">{row.fulfillmentPct.toFixed(0)}%</span>
                            <span className="text-slate-400">
                              {row.receivedQty}/{row.orderedQty}
                            </span>
                          </div>
                          <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                row.fulfillmentPct >= 75
                                  ? 'bg-emerald-500'
                                  : row.fulfillmentPct >= 40
                                  ? 'bg-amber-500'
                                  : 'bg-rose-500'
                              }`}
                              style={{ width: `${Math.min(100, row.fulfillmentPct)}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* 10. Action Triggers */}
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          {/* Trigger 1: Flag for Expedite */}
                          <button
                            type="button"
                            onClick={() => {
                              setExpediteTarget(row);
                              setExpediteNote(row.expediteNote || '');
                            }}
                            className={`p-1.5 rounded transition-colors cursor-pointer ${
                              row.expedited
                                ? 'bg-rose-100 text-rose-700 hover:bg-rose-200'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                            }`}
                            title="Flag for Expedite"
                          >
                            <Flag className="w-3.5 h-3.5" />
                          </button>

                          {/* Trigger 2: Log Split Shipment */}
                          <button
                            type="button"
                            onClick={() => {
                              setSplitShipmentTarget(row);
                              setSplitQty(row.remainingQty);
                            }}
                            className="p-1.5 bg-slate-100 hover:bg-indigo-100 hover:text-indigo-700 text-slate-700 rounded transition-colors cursor-pointer"
                            title="Log Split Shipment"
                          >
                            <Truck className="w-3.5 h-3.5" />
                          </button>

                          {/* Trigger 3: Accept Short / Close Line */}
                          <button
                            type="button"
                            onClick={() => setShortCloseTarget(row)}
                            className="p-1.5 bg-slate-100 hover:bg-rose-100 hover:text-rose-700 text-slate-700 rounded transition-colors cursor-pointer"
                            title="Accept Short / Close Line"
                          >
                            <Scissors className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ─── MODAL 1: FLAG FOR EXPEDITE ────────────────────────────────────── */}
      {expediteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white border border-slate-300 rounded-xl shadow-2xl max-w-md w-full p-5 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100">
              <div className="flex items-center gap-2 text-rose-700 font-extrabold text-sm">
                <Flag className="w-4 h-4 text-rose-600" />
                <span>Flag for Expedite: {expediteTarget.poNumber}</span>
              </div>
              <button
                type="button"
                onClick={() => setExpediteTarget(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmExpedite} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Item Details
                </label>
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg font-mono">
                  <div className="font-bold text-slate-900">{expediteTarget.sku}</div>
                  <div className="text-slate-500 text-[11px]">{expediteTarget.partDescription}</div>
                  <div className="mt-1 text-slate-700">
                    Pending Qty: <strong className="text-rose-600">{expediteTarget.remainingQty} {expediteTarget.unit}</strong> | Supplier: {expediteTarget.vendorName}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Expedite Priority
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['URGENT', 'HIGH', 'CRITICAL'] as const).map((p) => (
                    <button
                      type="button"
                      key={p}
                      onClick={() => setExpeditePriority(p)}
                      className={`py-1.5 text-center font-bold rounded-lg border text-xs cursor-pointer ${
                        expeditePriority === p
                          ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Action Note / Instructions for Supplier
                </label>
                <textarea
                  rows={3}
                  value={expediteNote}
                  onChange={(e) => setExpediteNote(e.target.value)}
                  placeholder="e.g. Production line stopped on CNC-01. Request airfreight / overnight courier dispatch immediately."
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-xs outline-none focus:bg-white focus:ring-2 focus:ring-rose-500/20 focus:border-rose-600"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setExpediteTarget(null)}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-slate-600 font-semibold hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" />
                  Save Expedite Flag
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL 2: ACCEPT SHORT / CLOSE LINE ─────────────────────────────── */}
      {shortCloseTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white border border-slate-300 rounded-xl shadow-2xl max-w-md w-full p-5 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100">
              <div className="flex items-center gap-2 text-slate-900 font-extrabold text-sm">
                <Scissors className="w-4 h-4 text-slate-700" />
                <span>Accept Short &amp; Close Line</span>
              </div>
              <button
                type="button"
                onClick={() => setShortCloseTarget(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmShortClose} className="space-y-3.5 text-xs">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 space-y-1">
                <div className="font-bold flex items-center gap-1 text-[11px]">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                  Shortage Reconciliation Notice
                </div>
                <p className="text-[11px] leading-relaxed">
                  Closing this line will permanently cancel the remaining{' '}
                  <strong>
                    {shortCloseTarget.remainingQty} {shortCloseTarget.unit}
                  </strong>{' '}
                  on {shortCloseTarget.poNumber}. Total order line will be locked at received quantity (
                  {shortCloseTarget.receivedQty} {shortCloseTarget.unit}).
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Reason for Short Closing
                </label>
                <select
                  value={shortCloseReason}
                  onChange={(e) => setShortCloseReason(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
                >
                  <option value="Vendor Stockout / EOL">Vendor Stockout / End of Life</option>
                  <option value="Alternative Sourced Locally">Alternative Sourced Locally / Secondary Vendor</option>
                  <option value="Inward Tolerance Absorbed">Inward Tolerance Absorbed (Sufficient for Run)</option>
                  <option value="Machine Schedule / Order Modification">
                    Machine Schedule / Order Modification
                  </option>
                  <option value="Defective Batch Rejection Settlement">
                    Defective Batch Rejection Settlement
                  </option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShortCloseTarget(null)}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-slate-600 font-semibold hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Scissors className="w-3.5 h-3.5" />
                  Confirm Short Close
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL 3: LOG SPLIT SHIPMENT ───────────────────────────────────── */}
      {splitShipmentTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white border border-slate-300 rounded-xl shadow-2xl max-w-md w-full p-5 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100">
              <div className="flex items-center gap-2 text-indigo-900 font-extrabold text-sm">
                <Truck className="w-4 h-4 text-indigo-600" />
                <span>Log Split Consignment: {splitShipmentTarget.poNumber}</span>
              </div>
              <button
                type="button"
                onClick={() => setSplitShipmentTarget(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmSplitShipment} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Split Qty in Transit
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={splitShipmentTarget.remainingQty}
                    value={splitQty}
                    onChange={(e) => setSplitQty(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    Max: {splitShipmentTarget.remainingQty} {splitShipmentTarget.unit}
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Expected Arrival ETA
                  </label>
                  <input
                    type="date"
                    value={splitEta}
                    onChange={(e) => setSplitEta(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg font-mono text-xs outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Logistics Carrier / Transporter
                </label>
                <input
                  type="text"
                  value={splitCarrier}
                  onChange={(e) => setSplitCarrier(e.target.value)}
                  placeholder="e.g. Blue Dart, DHL Express, V-Trans"
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Consignment Note / AWB Tracking #
                </label>
                <input
                  type="text"
                  value={splitTrackingNo}
                  onChange={(e) => setSplitTrackingNo(e.target.value)}
                  placeholder="e.g. AWB-982140283"
                  className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg font-mono text-xs outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSplitShipmentTarget(null)}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-slate-600 font-semibold hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Truck className="w-3.5 h-3.5" />
                  Record Split Shipment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
