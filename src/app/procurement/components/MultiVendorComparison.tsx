'use client';

import React, { useState } from 'react';
import {
  Search,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ShieldCheck,
  TrendingDown,
  Truck,
  Award,
  Zap,
  Tag,
  Building2,
  DollarSign,
  FileText,
  Phone,
  Mail,
  ExternalLink,
  ChevronRight,
  Info,
  Sliders,
  Check,
} from 'lucide-react';
import { PartSku, VendorQuote, BulkTier } from '../types';
import { SAMPLE_SKUS } from '../mockData';

export default function MultiVendorComparison() {
  const [selectedSkuCode, setSelectedSkuCode] = useState<string>(SAMPLE_SKUS[0].sku);
  const [simulateQty, setSimulateQty] = useState<number>(SAMPLE_SKUS[0].defaultSimulateQty);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedVendorForPo, setSelectedVendorForPo] = useState<VendorQuote | null>(null);
  const [poCreatedNotice, setPoCreatedNotice] = useState<string | null>(null);

  const selectedSku = SAMPLE_SKUS.find((s) => s.sku === selectedSkuCode) || SAMPLE_SKUS[0];

  const filteredSkus = SAMPLE_SKUS.filter(
    (s) =>
      s.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.category.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleSelectSku = (sku: PartSku) => {
    setSelectedSkuCode(sku.sku);
    setSimulateQty(sku.defaultSimulateQty);
    setPoCreatedNotice(null);
  };

  // Helper to determine active pricing tier for a vendor given a quantity
  const getActiveTier = (quote: VendorQuote, qty: number): BulkTier => {
    const sorted = [...quote.bulkTiers].sort((a, b) => b.minQty - a.minQty);
    for (const tier of sorted) {
      if (qty >= tier.minQty) {
        return tier;
      }
    }
    return quote.bulkTiers[0];
  };

  // Calculate pricing comparison for simulation
  const getPricingMetrics = (quote: VendorQuote) => {
    const tier = getActiveTier(quote, simulateQty);
    const effectiveUnitPrice = tier.unitPrice;
    const lineTotal = effectiveUnitPrice * simulateQty;
    const baseTotal = quote.baseUnitPrice * simulateQty;
    const savings = baseTotal - lineTotal;
    const meetsMoq = simulateQty >= quote.moq;
    return {
      tier,
      effectiveUnitPrice,
      lineTotal,
      savings,
      meetsMoq,
    };
  };

  const handleCreatePo = (quote: VendorQuote) => {
    setSelectedVendorForPo(quote);
    setPoCreatedNotice(`Draft PO created for ${simulateQty} ${selectedSku.unit} with ${quote.vendorName}`);
    setTimeout(() => setPoCreatedNotice(null), 5000);
  };

  return (
    <div className="space-y-5">
      {/* ─── NOTICE BANNER ─────────────────────────────────────────────────── */}
      {poCreatedNotice && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-300 rounded-lg flex items-center justify-between shadow-xs animate-in fade-in duration-200">
          <div className="flex items-center gap-2.5 text-emerald-800 text-xs font-semibold">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{poCreatedNotice}</span>
          </div>
          <button
            onClick={() => setPoCreatedNotice(null)}
            className="text-xs font-bold text-emerald-700 hover:text-emerald-900 underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ─── SKU SELECTOR & PARAMETER HEADER ───────────────────────────────── */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* SKU Picker Dropdown */}
          <div className="flex-1">
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
              Select Machine Part SKU to Compare Suppliers
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <select
                  value={selectedSkuCode}
                  onChange={(e) => {
                    const found = SAMPLE_SKUS.find((s) => s.sku === e.target.value);
                    if (found) handleSelectSku(found);
                  }}
                  className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 outline-none transition-all cursor-pointer"
                >
                  {filteredSkus.map((s) => (
                    <option key={s.sku} value={s.sku}>
                      {s.sku} — {s.name} ({s.criticality})
                    </option>
                  ))}
                </select>
              </div>

              {/* Quick Filter Search input */}
              <div className="w-56 hidden md:block">
                <input
                  type="text"
                  placeholder="Filter SKU list..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 outline-none"
                />
              </div>
            </div>
          </div>

          {/* Dynamic Quantity Simulator */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 flex items-center gap-3">
            <div>
              <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                <Sliders className="w-3 h-3 text-indigo-600" />
                Simulate Order Qty
              </span>
              <div className="flex items-center gap-1.5 mt-0.5">
                <input
                  type="number"
                  min={1}
                  value={simulateQty}
                  onChange={(e) => setSimulateQty(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-24 px-2 py-1 bg-white border border-slate-300 rounded text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 outline-none text-right"
                />
                <span className="text-xs font-semibold text-slate-500">{selectedSku.unit}</span>
              </div>
            </div>
            <div className="border-l border-slate-300 pl-3 hidden sm:block">
              <span className="block text-[10px] text-slate-400">Monthly Usage</span>
              <span className="text-xs font-bold text-slate-700 font-mono">
                {selectedSku.monthlyConsumption} {selectedSku.unit}/mo
              </span>
            </div>
          </div>
        </div>

        {/* SKU Meta Strip */}
        <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-extrabold text-sm text-slate-900">{selectedSku.name}</span>
            <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded font-mono text-[11px]">
              {selectedSku.category}
            </span>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider ${
                selectedSku.criticality === 'VITAL'
                  ? 'bg-rose-100 text-rose-800 border border-rose-300'
                  : selectedSku.criticality === 'ESSENTIAL'
                  ? 'bg-amber-100 text-amber-800 border border-amber-300'
                  : 'bg-blue-100 text-blue-800 border border-blue-300'
              }`}
            >
              {selectedSku.criticality} CRITICALITY
            </span>
            <span className="text-slate-400">•</span>
            <span className="text-slate-600">
              Assigned Machines: <strong className="text-slate-800">{selectedSku.machineModel}</strong>
            </span>
          </div>

          <div className="flex items-center gap-4 text-[11px] font-mono">
            <div>
              <span className="text-slate-400">On-Hand: </span>
              <strong
                className={selectedSku.currentStock < selectedSku.reorderPoint ? 'text-rose-600' : 'text-slate-800'}
              >
                {selectedSku.currentStock} {selectedSku.unit}
              </strong>
            </div>
            <div>
              <span className="text-slate-400">Reorder Point: </span>
              <strong className="text-slate-700">{selectedSku.reorderPoint}</strong>
            </div>
            <div>
              <span className="text-slate-400">Safety Stock: </span>
              <strong className="text-slate-700">{selectedSku.safetyStock}</strong>
            </div>
            {selectedSku.currentStock < selectedSku.reorderPoint && (
              <span className="px-2 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 rounded font-bold text-[10px] flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 text-rose-500" /> Below Reorder Level
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ─── SIDE-BY-SIDE VENDOR COMPARISON MATRIX ─────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {selectedSku.quotes.map((quote) => {
          const metrics = getPricingMetrics(quote);
          const hasBestValue = quote.tags.includes('Best Value');
          const hasFastestLead = quote.tags.includes('Fastest Lead Time');
          const hasPreferred = quote.tags.includes('Preferred Contracted Vendor');

          return (
            <div
              key={quote.vendorId}
              className={`bg-white border rounded-xl shadow-xs overflow-hidden flex flex-col transition-all hover:shadow-md ${
                hasPreferred
                  ? 'border-indigo-300 ring-1 ring-indigo-200'
                  : hasBestValue
                  ? 'border-emerald-300 ring-1 ring-emerald-200'
                  : 'border-slate-200'
              }`}
            >
              {/* Card Header & Visual Tags */}
              <div
                className={`p-4 border-b flex flex-col gap-2 ${
                  hasPreferred
                    ? 'bg-gradient-to-r from-indigo-50/70 to-slate-50'
                    : hasBestValue
                    ? 'bg-gradient-to-r from-emerald-50/70 to-slate-50'
                    : 'bg-slate-50/50'
                }`}
              >
                {/* Visual Tags Ribbon */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {hasPreferred && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-indigo-600 text-white rounded font-bold text-[10px] tracking-wide uppercase shadow-xs">
                      <Award className="w-3 h-3" /> Preferred Contracted
                    </span>
                  )}
                  {hasBestValue && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-600 text-white rounded font-bold text-[10px] tracking-wide uppercase shadow-xs">
                      <Tag className="w-3 h-3" /> Best Value
                    </span>
                  )}
                  {hasFastestLead && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-purple-600 text-white rounded font-bold text-[10px] tracking-wide uppercase shadow-xs">
                      <Zap className="w-3 h-3" /> Fastest Lead Time
                    </span>
                  )}
                </div>

                {/* Vendor Identity */}
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900 leading-snug">{quote.vendorName}</h3>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                    <span className="font-mono">{quote.vendorCode}</span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-emerald-600" /> Grade {quote.complianceRating}
                    </span>
                  </div>
                </div>
              </div>

              {/* Card Body - Metric Rows */}
              <div className="p-4 space-y-3.5 flex-1 text-xs">
                {/* 1. Pricing Breakdown */}
                <div className="bg-slate-50/80 rounded-lg p-3 border border-slate-100">
                  <div className="flex items-baseline justify-between">
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">
                        Effective Price ({simulateQty} {selectedSku.unit})
                      </span>
                      <div className="text-xl font-extrabold text-slate-900 font-mono leading-tight">
                        ${metrics.effectiveUnitPrice.toFixed(2)}{' '}
                        <span className="text-[11px] font-normal text-slate-500">/ {selectedSku.unit}</span>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">Est. Subtotal</span>
                      <div className="text-base font-extrabold text-indigo-700 font-mono">
                        ${metrics.lineTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                    </div>
                  </div>

                  {metrics.savings > 0 && (
                    <div className="mt-2 pt-2 border-t border-slate-200/60 flex items-center justify-between text-[11px] text-emerald-700 font-semibold">
                      <span className="flex items-center gap-1">
                        <TrendingDown className="w-3 h-3" /> Tier Savings:
                      </span>
                      <span className="font-mono font-bold">
                        -${metrics.savings.toFixed(2)} ({metrics.tier.discountPct}% off)
                      </span>
                    </div>
                  )}

                  {!metrics.meetsMoq && (
                    <div className="mt-2 text-[10px] text-rose-600 font-bold flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" /> Below Vendor MOQ ({quote.moq} {selectedSku.unit})
                    </div>
                  )}
                </div>

                {/* 2. Bulk Tier Discounts Table */}
                <div>
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                    Bulk Volume Tier Discounts
                  </span>
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-slate-100 text-slate-600 font-semibold">
                        <tr>
                          <th className="py-1 px-2.5">Tier Volume</th>
                          <th className="py-1 px-2 text-right">Discount</th>
                          <th className="py-1 px-2.5 text-right">Net Price</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono">
                        {quote.bulkTiers.map((tier, idx) => {
                          const isCurrent = metrics.tier.minQty === tier.minQty;
                          return (
                            <tr key={idx} className={isCurrent ? 'bg-indigo-50/70 font-bold text-indigo-950' : ''}>
                              <td className="py-1 px-2.5">
                                {tier.maxQty ? `${tier.minQty} - ${tier.maxQty} pcs` : `${tier.minQty}+ pcs`}
                                {isCurrent && (
                                  <span className="ml-1 text-[9px] bg-indigo-200 text-indigo-800 px-1 rounded">
                                    Active
                                  </span>
                                )}
                              </td>
                              <td className="py-1 px-2 text-right text-slate-600">
                                {tier.discountPct > 0 ? `-${tier.discountPct}%` : 'Base'}
                              </td>
                              <td className="py-1 px-2.5 text-right font-bold text-slate-900">
                                ${tier.unitPrice.toFixed(2)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 3. Lead Time: Quoted vs Actual */}
                <div className="flex items-center justify-between border-t border-slate-100 pt-2.5">
                  <div className="space-y-0.5">
                    <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider flex items-center gap-1">
                      <Clock className="w-3 h-3 text-slate-400" /> Quoted Lead Time
                    </span>
                    <span className="text-xs font-bold font-mono text-slate-800">{quote.quotedLeadTimeDays} Days</span>
                  </div>
                  <div className="space-y-0.5 text-right">
                    <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">
                      Historical Actual
                    </span>
                    <div className="flex items-center justify-end gap-1.5 font-mono">
                      <span className="text-xs font-bold text-slate-900">{quote.historicalLeadTimeDays}d</span>
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                          quote.leadTimeVarianceDays > 1.5
                            ? 'bg-rose-100 text-rose-700'
                            : quote.leadTimeVarianceDays > 0.5
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {quote.leadTimeVarianceDays > 0 ? `+${quote.leadTimeVarianceDays}d` : `${quote.leadTimeVarianceDays}d`}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 4. OTIF Score & Defect Rate */}
                <div className="border-t border-slate-100 pt-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">
                      OTIF Score (On-Time In-Full)
                    </span>
                    <span
                      className={`font-mono font-extrabold ${
                        quote.otifScorePct >= 97
                          ? 'text-emerald-700'
                          : quote.otifScorePct >= 92
                          ? 'text-amber-700'
                          : 'text-rose-700'
                      }`}
                    >
                      {quote.otifScorePct.toFixed(1)}%
                    </span>
                  </div>
                  {/* Visual Progress Gauge */}
                  <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        quote.otifScorePct >= 97
                          ? 'bg-emerald-500'
                          : quote.otifScorePct >= 92
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                      }`}
                      style={{ width: `${quote.otifScorePct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] pt-1">
                    <span className="text-slate-500">Defect Rate / Quality:</span>
                    <span className="font-mono text-slate-800">
                      <strong>{quote.defectRatePct}%</strong> ({quote.defectPpm} PPM)
                    </span>
                  </div>
                </div>

                {/* 5. MOQ & Warranty */}
                <div className="border-t border-slate-100 pt-2.5 space-y-1 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Min. Order Qty (MOQ):</span>
                    <span className="font-mono font-bold text-slate-800">
                      {quote.moq} {selectedSku.unit}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Warranty Coverage:</span>
                    <span className="font-bold text-slate-800">{quote.warrantyMonths} Months</span>
                  </div>
                  <p className="text-[10px] text-slate-400 italic leading-snug">{quote.warrantyTerms}</p>
                  <div className="flex justify-between pt-1">
                    <span className="text-slate-500">Payment Terms:</span>
                    <span className="font-semibold text-slate-700">{quote.paymentTerms}</span>
                  </div>
                </div>
              </div>

              {/* Card Footer Actions */}
              <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCreatePo(quote)}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    hasPreferred
                      ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                      : hasBestValue
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                      : 'bg-slate-800 hover:bg-slate-900 text-white'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  Draft PO ({simulateQty})
                </button>

                <a
                  href={`mailto:${quote.email}?subject=RFQ: ${selectedSku.sku} - Qty ${simulateQty}&body=Dear ${quote.contactPerson},%0D%0A%0D%0APlease provide your best formal quotation for ${simulateQty} units of ${selectedSku.sku} (${selectedSku.name}).`}
                  className="py-2 px-2.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg text-xs font-semibold flex items-center justify-center transition-colors cursor-pointer"
                  title="Generate RFQ Email"
                >
                  <Mail className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
