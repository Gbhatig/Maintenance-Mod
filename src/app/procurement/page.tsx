'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Layers,
  ArrowLeftRight,
  TrendingUp,
  Download,
  Printer,
  ChevronRight,
  HelpCircle,
  FileSpreadsheet,
  Plus,
  Boxes,
  Truck,
  Activity,
  CheckCircle2,
} from 'lucide-react';
import MultiVendorComparison from './components/MultiVendorComparison';
import BackorderTracker from './components/BackorderTracker';
import PoLifecycleDashboard from './components/PoLifecycleDashboard';
import { INITIAL_BACKORDER_LINES, SAMPLE_PO_HEALTH_RECORDS } from './mockData';

type ViewType = 'MULTI_VENDOR' | 'BACKORDERS' | 'LIFECYCLE';

export default function ProcurementPage() {
  const [activeView, setActiveView] = useState<ViewType>('MULTI_VENDOR');
  const [exportNotice, setExportNotice] = useState(false);

  const backorderCount = INITIAL_BACKORDER_LINES.length;
  const overdueCount = INITIAL_BACKORDER_LINES.filter((l) => l.isOverdue).length;
  const poCount = SAMPLE_PO_HEALTH_RECORDS.length;

  const handleExportCsv = () => {
    setExportNotice(true);
    setTimeout(() => setExportNotice(false), 3000);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="w-full px-4 lg:px-6 py-5 max-w-[1720px] mx-auto space-y-4">
      {/* ─── BREADCRUMBS & TOP UTILITY BAR ─────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
            <Link href="/" className="hover:text-indigo-600 transition-colors">
              Home
            </Link>
            <ChevronRight className="w-3 h-3 text-slate-400" />
            <Link href="/purchase-orders" className="hover:text-indigo-600 transition-colors">
              Order Tracking
            </Link>
            <ChevronRight className="w-3 h-3 text-slate-400" />
            <span className="text-slate-900 font-bold">Procurement Suite</span>
          </div>

          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight mt-1">
            Machine Parts Procurement &amp; Vendor Decision Suite
          </h1>
        </div>

        {/* Action Triggers */}
        <div className="flex items-center gap-2">
          {exportNotice && (
            <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> CSV Exported
            </span>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            Export CSV
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
          >
            <Printer className="w-3.5 h-3.5 text-slate-500" />
            Print Report
          </button>

          <Link
            href="/purchase-orders"
            className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Purchase Order
          </Link>
        </div>
      </div>

      {/* ─── HIGH-DENSITY VIEW SWITCHER TABS ───────────────────────────────── */}
      <div className="bg-[#1E293B] p-1.5 rounded-xl shadow-xs flex flex-wrap items-center gap-1.5 text-xs font-semibold">
        {/* Tab 1: Multi-Vendor Comparison */}
        <button
          type="button"
          onClick={() => setActiveView('MULTI_VENDOR')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg transition-all cursor-pointer ${
            activeView === 'MULTI_VENDOR'
              ? 'bg-[#2E3A87] text-white shadow-sm font-bold'
              : 'text-slate-300 hover:text-white hover:bg-white/5'
          }`}
        >
          <ArrowLeftRight className="w-4 h-4 text-cyan-300" />
          <span>1. Multi-Vendor Comparison View</span>
          <span className="px-1.5 py-0.2 bg-cyan-400/20 text-cyan-200 rounded text-[10px] font-mono">
            Matrix
          </span>
        </button>

        {/* Tab 2: Partial Order & Backorder Tracking */}
        <button
          type="button"
          onClick={() => setActiveView('BACKORDERS')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg transition-all cursor-pointer ${
            activeView === 'BACKORDERS'
              ? 'bg-[#2E3A87] text-white shadow-sm font-bold'
              : 'text-slate-300 hover:text-white hover:bg-white/5'
          }`}
        >
          <Truck className="w-4 h-4 text-amber-300" />
          <span>2. Partial Order &amp; Backorder Tracking</span>
          <span
            className={`px-1.5 py-0.2 rounded text-[10px] font-mono font-bold ${
              overdueCount > 0 ? 'bg-rose-500/30 text-rose-200' : 'bg-slate-700 text-slate-300'
            }`}
          >
            {backorderCount} Open ({overdueCount} Late)
          </span>
        </button>

        {/* Tab 3: PO Health & Lifecycle Dashboard */}
        <button
          type="button"
          onClick={() => setActiveView('LIFECYCLE')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg transition-all cursor-pointer ${
            activeView === 'LIFECYCLE'
              ? 'bg-[#2E3A87] text-white shadow-sm font-bold'
              : 'text-slate-300 hover:text-white hover:bg-white/5'
          }`}
        >
          <Activity className="w-4 h-4 text-emerald-300" />
          <span>3. PO Health &amp; Lifecycle Dashboard</span>
          <span className="px-1.5 py-0.2 bg-emerald-400/20 text-emerald-200 rounded text-[10px] font-mono">
            {poCount} POs
          </span>
        </button>
      </div>

      {/* ─── ACTIVE VIEW CONTAINER ─────────────────────────────────────────── */}
      <div className="pt-1">
        {activeView === 'MULTI_VENDOR' && <MultiVendorComparison />}
        {activeView === 'BACKORDERS' && <BackorderTracker />}
        {activeView === 'LIFECYCLE' && <PoLifecycleDashboard />}
      </div>
    </div>
  );
}
