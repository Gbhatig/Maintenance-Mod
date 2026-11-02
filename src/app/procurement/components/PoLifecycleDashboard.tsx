'use client';

import React, { useState } from 'react';
import {
  DollarSign,
  AlertTriangle,
  Clock,
  RotateCcw,
  CheckCircle2,
  Calendar,
  Building2,
  Filter,
  Search,
  ChevronRight,
  TrendingUp,
  ShieldAlert,
  ArrowUpRight,
  X,
  FileText,
  Boxes,
} from 'lucide-react';
import { PoHealthRecord, PoStage, Criticality } from '../types';
import { SAMPLE_PO_HEALTH_RECORDS } from '../mockData';

const STAGES: { stage: PoStage; label: string; stepNumber: number }[] = [
  { stage: 'DRAFT', label: 'Draft', stepNumber: 1 },
  { stage: 'APPROVED', label: 'Approved', stepNumber: 2 },
  { stage: 'ISSUED', label: 'Issued', stepNumber: 3 },
  { stage: 'PARTIALLY_RECEIVED', label: 'Partially Received', stepNumber: 4 },
  { stage: 'COMPLETE', label: 'Complete', stepNumber: 5 },
  { stage: 'CLOSED', label: 'Closed', stepNumber: 6 },
];

export default function PoLifecycleDashboard() {
  const [records] = useState<PoHealthRecord[]>(SAMPLE_PO_HEALTH_RECORDS);
  const [selectedStage, setSelectedStage] = useState<PoStage | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedVendor, setSelectedVendor] = useState('ALL');
  const [selectedCriticality, setSelectedCriticality] = useState<Criticality | 'ALL'>('ALL');
  const [selectedLocation, setSelectedLocation] = useState('ALL');
  const [dateRangeFilter, setDateRangeFilter] = useState('LAST_30');

  // Detail Modal
  const [detailRecord, setDetailRecord] = useState<PoHealthRecord | null>(null);

  // Extract unique vendors and locations
  const vendors = Array.from(new Set(records.map((r) => r.vendorName)));
  const locations = Array.from(new Set(records.map((r) => r.warehouseLocation)));

  // Filter records
  const filteredRecords = records.filter((r) => {
    const matchesStage = selectedStage === 'ALL' || r.status === selectedStage;
    const matchesSearch =
      r.poNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.vendorName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.notes.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesVendor = selectedVendor === 'ALL' || r.vendorName === selectedVendor;
    const matchesCriticality = selectedCriticality === 'ALL' || r.criticality === selectedCriticality;
    const matchesLocation = selectedLocation === 'ALL' || r.warehouseLocation === selectedLocation;

    return matchesStage && matchesSearch && matchesVendor && matchesCriticality && matchesLocation;
  });

  // KPI Calculations
  const openCommitments = records
    .filter((r) => ['APPROVED', 'ISSUED', 'PARTIALLY_RECEIVED'].includes(r.status))
    .reduce((sum, r) => sum + r.totalValue, 0);

  const overduePoLines = records.filter((r) => r.riskScore === 'CRITICAL_DELAY').length;

  const validLeadVariances = records.filter((r) => r.leadTimeVarianceDays !== 0);
  const avgLeadVariance =
    validLeadVariances.length > 0
      ? validLeadVariances.reduce((sum, r) => sum + r.leadTimeVarianceDays, 0) / validLeadVariances.length
      : 0;

  const pendingVendorCredits = 12450.0; // Settled from return notes/RMAs

  // Compute metrics per stage for the interactive pipeline
  const stageMetrics = STAGES.map(({ stage, label, stepNumber }) => {
    const stageRecords = records.filter((r) => r.status === stage);
    const count = stageRecords.length;
    const totalVal = stageRecords.reduce((sum, r) => sum + r.totalValue, 0);
    return {
      stage,
      label,
      stepNumber,
      count,
      totalVal,
    };
  });

  return (
    <div className="space-y-5">
      {/* ─── TOP KPI SUMMARY CARDS ─────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* KPI 1: Total Open Commitments */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex items-start justify-between">
          <div className="space-y-1">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Total Open Commitments
            </span>
            <div className="text-2xl font-extrabold text-slate-900 font-mono">
              ${openCommitments.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="flex items-center gap-1 text-[11px] text-emerald-700 font-semibold">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>4 Active POs Pending Inward</span>
            </div>
          </div>
          <div className="p-2.5 bg-indigo-50 text-indigo-700 rounded-lg">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>

        {/* KPI 2: Overdue PO Lines */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex items-start justify-between">
          <div className="space-y-1">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Overdue PO Lines
            </span>
            <div className="text-2xl font-extrabold text-rose-600 font-mono">{overduePoLines} Lines</div>
            <div className="flex items-center gap-1 text-[11px] text-rose-600 font-semibold">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>2 Vital Machine Components</span>
            </div>
          </div>
          <div className="p-2.5 bg-rose-50 text-rose-700 rounded-lg">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>

        {/* KPI 3: Average Lead Time Variance */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex items-start justify-between">
          <div className="space-y-1">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Avg Lead Time Variance
            </span>
            <div className="text-2xl font-extrabold text-amber-600 font-mono">
              +{avgLeadVariance.toFixed(1)} Days
            </div>
            <div className="text-[11px] text-slate-500">
              Drift vs. Quoted Supplier SLA
            </div>
          </div>
          <div className="p-2.5 bg-amber-50 text-amber-700 rounded-lg">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        {/* KPI 4: Pending Vendor Credits */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex items-start justify-between">
          <div className="space-y-1">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Pending Vendor Credits
            </span>
            <div className="text-2xl font-extrabold text-emerald-700 font-mono">
              ${pendingVendorCredits.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="text-[11px] text-slate-500">
              3 Debit Notes Pending Settlement
            </div>
          </div>
          <div className="p-2.5 bg-emerald-50 text-emerald-700 rounded-lg">
            <RotateCcw className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* ─── INTERACTIVE LIFECYCLE STATUS PIPELINE ──────────────────────────── */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Purchase Order Lifecycle Pipeline
            </h3>
            <p className="text-[11px] text-slate-500">
              Click any stage below to filter the registry table instantly.
            </p>
          </div>

          {selectedStage !== 'ALL' && (
            <button
              type="button"
              onClick={() => setSelectedStage('ALL')}
              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold cursor-pointer transition-colors"
            >
              Reset Filter (Show All)
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
          {stageMetrics.map((sm) => {
            const isSelected = selectedStage === sm.stage;
            return (
              <button
                key={sm.stage}
                type="button"
                onClick={() => setSelectedStage(isSelected ? 'ALL' : sm.stage)}
                className={`p-3 rounded-lg border text-left transition-all cursor-pointer relative overflow-hidden ${
                  isSelected
                    ? 'bg-indigo-900 text-white border-indigo-900 shadow-md ring-2 ring-indigo-500/30'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-mono mb-1">
                  <span
                    className={`px-1.5 py-0.2 rounded font-bold ${
                      isSelected ? 'bg-indigo-800 text-indigo-200' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    STEP {sm.stepNumber}
                  </span>
                  <span className={`font-bold ${isSelected ? 'text-indigo-200' : 'text-slate-500'}`}>
                    {sm.count} POs
                  </span>
                </div>

                <div className="font-extrabold text-xs truncate">{sm.label}</div>

                <div
                  className={`text-[11px] font-mono font-bold mt-1 ${
                    isSelected ? 'text-indigo-300' : 'text-slate-600'
                  }`}
                >
                  ${sm.totalVal.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </div>

                {isSelected && (
                  <div className="absolute top-0 right-0 w-2 h-full bg-indigo-500" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ─── MULTI-PARAMETER FILTER BAR ────────────────────────────────────── */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
        {/* Search */}
        <div className="relative min-w-[220px] flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search PO #, vendor, notes..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 outline-none"
          />
        </div>

        {/* Vendor Filter */}
        <div className="flex items-center gap-1.5">
          <span className="text-slate-500 font-semibold">Vendor:</span>
          <select
            value={selectedVendor}
            onChange={(e) => setSelectedVendor(e.target.value)}
            className="px-2 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 outline-none focus:bg-white"
          >
            <option value="ALL">All Qualified Vendors</option>
            {vendors.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>

        {/* Criticality Filter */}
        <div className="flex items-center gap-1.5">
          <span className="text-slate-500 font-semibold">Criticality:</span>
          {(['ALL', 'VITAL', 'ESSENTIAL', 'DESIRABLE'] as const).map((crit) => (
            <button
              key={crit}
              type="button"
              onClick={() => setSelectedCriticality(crit)}
              className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer transition-colors ${
                selectedCriticality === crit
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {crit}
            </button>
          ))}
        </div>

        {/* Location Filter */}
        <div className="flex items-center gap-1.5">
          <span className="text-slate-500 font-semibold">Location:</span>
          <select
            value={selectedLocation}
            onChange={(e) => setSelectedLocation(e.target.value)}
            className="px-2 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 outline-none focus:bg-white"
          >
            <option value="ALL">All Warehouses &amp; Yards</option>
            {locations.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>
        </div>

        {/* Date Range Selector */}
        <div className="flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5 text-slate-400" />
          <select
            value={dateRangeFilter}
            onChange={(e) => setDateRangeFilter(e.target.value)}
            className="px-2 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 outline-none focus:bg-white"
          >
            <option value="LAST_7">Last 7 Days</option>
            <option value="LAST_30">Last 30 Days</option>
            <option value="THIS_QTR">This Quarter</option>
            <option value="YTD">Year to Date (YTD)</option>
          </select>
        </div>
      </div>

      {/* ─── PO HEALTH & LIFECYCLE DATA TABLE ───────────────────────────────── */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#1E293B] text-slate-200 text-[11px] uppercase tracking-wider font-semibold select-none">
              <tr>
                <th className="py-2.5 px-3">PO Number</th>
                <th className="py-2.5 px-3">Vendor</th>
                <th className="py-2.5 px-2 text-center">Criticality</th>
                <th className="py-2.5 px-3 text-right">Commitment Value</th>
                <th className="py-2.5 px-2 text-center">Lines</th>
                <th className="py-2.5 px-3">Expected ETA</th>
                <th className="py-2.5 px-2 text-center">Lead Variance</th>
                <th className="py-2.5 px-3">Lifecycle Stage</th>
                <th className="py-2.5 px-3">Health Status</th>
                <th className="py-2.5 px-3 text-right">Details</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-slate-400">
                    No purchase orders match the specified filter combination.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((po) => {
                  return (
                    <tr key={po.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* PO Number */}
                      <td className="py-2.5 px-3 font-mono font-bold text-indigo-700 whitespace-nowrap">
                        {po.poNumber}
                        <div className="text-[10px] text-slate-400 font-sans">Issued: {po.issueDate}</div>
                      </td>

                      {/* Vendor */}
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900 truncate max-w-[170px]" title={po.vendorName}>
                          {po.vendorName}
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono">{po.warehouseLocation}</div>
                      </td>

                      {/* Criticality */}
                      <td className="py-2.5 px-2 text-center">
                        <span
                          className={`text-[9px] px-1.5 py-0.2 rounded font-extrabold uppercase ${
                            po.criticality === 'VITAL'
                              ? 'bg-rose-100 text-rose-800'
                              : po.criticality === 'ESSENTIAL'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {po.criticality}
                        </span>
                      </td>

                      {/* Total Value */}
                      <td className="py-2.5 px-3 text-right font-mono font-extrabold text-slate-900">
                        ${po.totalValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>

                      {/* Lines */}
                      <td className="py-2.5 px-2 text-center font-mono text-slate-600">
                        {po.lineItemsCount}
                      </td>

                      {/* Expected ETA */}
                      <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                        {po.expectedDate}
                      </td>

                      {/* Lead Variance */}
                      <td className="py-2.5 px-2 text-center">
                        <span
                          className={`inline-block px-1.5 py-0.2 rounded font-mono font-bold text-[10px] ${
                            po.leadTimeVarianceDays > 3
                              ? 'bg-rose-100 text-rose-700'
                              : po.leadTimeVarianceDays > 0
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {po.leadTimeVarianceDays > 0 ? `+${po.leadTimeVarianceDays}d` : `${po.leadTimeVarianceDays}d`}
                        </span>
                      </td>

                      {/* Lifecycle Stage */}
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wide bg-slate-100 text-slate-700 border border-slate-200">
                          {po.status.replace('_', ' ')}
                        </span>
                      </td>

                      {/* Health Status */}
                      <td className="py-2.5 px-3">
                        {po.riskScore === 'CRITICAL_DELAY' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-rose-100 text-rose-800 rounded font-bold text-[10px] border border-rose-200">
                            <AlertTriangle className="w-3 h-3 text-rose-600" /> Critical Delay
                          </span>
                        ) : po.riskScore === 'MODERATE_RISK' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-100 text-amber-800 rounded font-bold text-[10px] border border-amber-200">
                            <Clock className="w-3 h-3 text-amber-600" /> Minor Drift
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded font-bold text-[10px] border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" /> On Track
                          </span>
                        )}
                      </td>

                      {/* Detail CTA */}
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => setDetailRecord(po)}
                          className="px-2 py-1 bg-slate-100 hover:bg-indigo-100 hover:text-indigo-800 text-slate-700 rounded font-semibold text-[11px] transition-colors cursor-pointer"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ─── PO AUDIT & INSPECTION MODAL ───────────────────────────────────── */}
      {detailRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white border border-slate-300 rounded-xl shadow-2xl max-w-lg w-full p-5 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100">
              <div className="flex items-center gap-2 text-indigo-900 font-extrabold text-sm">
                <FileText className="w-4 h-4 text-indigo-600" />
                <span>PO Lifecycle Inspector: {detailRecord.poNumber}</span>
              </div>
              <button
                type="button"
                onClick={() => setDetailRecord(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200 font-mono">
                <div>
                  <span className="text-[10px] uppercase text-slate-400 font-sans block">Supplier</span>
                  <span className="font-bold text-slate-900">{detailRecord.vendorName}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-slate-400 font-sans block">Net Value</span>
                  <span className="font-extrabold text-indigo-700">${detailRecord.totalValue.toFixed(2)}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-slate-400 font-sans block">Contract Delivery</span>
                  <span className="text-slate-800">{detailRecord.expectedDate}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-slate-400 font-sans block">Promised / Actual</span>
                  <span className="text-slate-800">{detailRecord.actualOrPromisedDate}</span>
                </div>
              </div>

              <div>
                <span className="text-[10px] uppercase text-slate-500 font-bold block mb-1">
                  Procurement Notes &amp; Status Logs
                </span>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 italic">
                  "{detailRecord.notes}"
                </div>
              </div>

              <div className="flex justify-between items-center pt-2 border-t border-slate-100 text-[11px]">
                <span className="text-slate-500">
                  Storage Yard: <strong>{detailRecord.warehouseLocation}</strong>
                </span>
                <span className="text-slate-500">
                  Criticality: <strong>{detailRecord.criticality}</strong>
                </span>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDetailRecord(null)}
                className="px-4 py-1.5 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-lg cursor-pointer"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
