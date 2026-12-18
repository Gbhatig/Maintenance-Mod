'use client';

import { useEffect, useState, useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
  AreaChart, Area,
  RadialBarChart, RadialBar,
} from 'recharts';
import {
  Building2, Users, Cpu, Package, Boxes,
  ShoppingCart, TrendingUp, Activity, RefreshCw,
  AlertTriangle, CheckCircle2, Clock, XCircle,
  IndianRupee, FileText, Search, ShieldAlert,
  ArrowDownRight, ArrowUpRight, Filter, Layers, Calendar,
} from 'lucide-react';
import { useSiteContext } from '@/context/SiteContext';

// ─── Types ────────────────────────────────────────────────────────────────────
interface DashboardData {
  kpis: {
    totalSites: number; totalEmployees: number; totalMachines: number;
    totalItems: number; totalVendors: number; totalInventoryRecords: number;
  };
  poStatus: { name: string; value: number }[];
  poTrend: { month: string; orders: number; value: number }[];
  txTypes: { name: string; count: number }[];
  txStatus: { name: string; count: number }[];
  inventoryBySite: { site: string; items: number; qty: number }[];
  inventoryByStage: { stage: string; items: number; qty: number }[];
  vendorByState: { state: string; count: number }[];
  machineStatus: { name: string; value: number }[];
  empByDept: { dept: string; count: number }[];
  indentStatus: { name: string; value: number }[];
  recentActivity: {
    poNumber: string; status: string; poTotal: number;
    createdAt: string; vendor: { name: string } | null;
  }[];
}

interface AgeingData {
  summary: { totalPendingLines: number; totalPendingAmount: number };
  brackets: {
    '0-30': { lineCount: number; totalAmount: number };
    '31-60': { lineCount: number; totalAmount: number };
    '61-90': { lineCount: number; totalAmount: number };
    '90+': { lineCount: number; totalAmount: number };
  };
  vendorBreakdown: {
    vendorId: string; vendorName: string; pendingLines: number; pendingAmount: number;
    brackets: { '0-30': number; '31-60': number; '61-90': number; '90+': number };
  }[];
  details: {
    poId: string; poNumber: string; poDate: string;
    vendorId: string; vendorName: string;
    itemId: string; itemCode: string; itemName: string;
    orderedQty: number; receivedQty: number; pendingQty: number;
    unitPrice: number; pendingAmount: number; daysOpen: number;
    bracket: '0-30' | '31-60' | '61-90' | '90+';
  }[];
}

interface DeadstockData {
  summary: {
    thresholdDays: number;
    dormantItemCount: number;
    totalDormantStock: number;
    totalTrappedValuation: number;
  };
  items: {
    itemId: string; itemCode: string; itemName: string;
    uom: string; category: string; unitCost: number;
    totalStock: number; trappedValuation: number;
    lastMovementDate: string | null; daysInactive: number;
    warehouses: { warehouseId: string; warehouseName: string; warehouseCode: string; stock: number }[];
  }[];
}

interface VendorComparisonData {
  summary: { totalComparedItems: number };
  items: {
    itemId: string; itemCode: string; itemName: string;
    uom: string; category: string; vendorCount: number;
    lowestPrice: number; highestPrice: number;
    priceVariancePercent: number; potentialSavingsPercent: number;
    quotes: {
      vendorId: string; vendorName: string; poNumber: string; poDate: string;
      unitPrice: number; taxRate: number; effectiveUnitPrice: number;
      currency: string; isLowest: boolean;
    }[];
  }[];
}

interface MonthlyBillsData {
  summary: {
    year: number; totalPOs: number; totalBaseAmount: number;
    totalTaxAmount: number; totalBilledAmount: number;
  };
  monthlyBreakdown: {
    month: string; monthNumber: number; poCount: number;
    baseAmount: number; taxAmount: number; totalAmount: number;
  }[];
  vendorBreakdown: {
    vendorId: string; vendorName: string; poCount: number;
    baseAmount: number; taxAmount: number; totalAmount: number;
  }[];
}

// ─── Colours ──────────────────────────────────────────────────────────────────
const COLORS = ['#3B82F6','#10B981','#F59E0B','#EF4444','#8B5CF6','#EC4899','#06B6D4','#84CC16'];
const PO_STATUS_COLOR: Record<string,string> = {
  DRAFT:'#94A3B8', ISSUED:'#3B82F6', APPROVED:'#06B6D4',
  PARTIALLY_RECEIVED:'#F59E0B', RECEIVED:'#10B981', CANCELLED:'#EF4444', CLOSED:'#6B7280',
};
const MACHINE_COLOR: Record<string,string> = {
  ACTIVE:'#10B981', IDLE:'#F59E0B', MAINTENANCE:'#EF4444', INACTIVE:'#94A3B8',
};
const STAGE_COLOR: Record<string,string> = {
  RM:'#3B82F6', WIP:'#F59E0B', FG:'#10B981', REJECTED:'#EF4444',
};

// ─── Fallback data ─────────────────────────────────────────────────────────────
const FALLBACK: DashboardData = {
  kpis: { totalSites:0, totalEmployees:0, totalMachines:0, totalItems:0, totalVendors:0, totalInventoryRecords:0 },
  poStatus: [{ name:'DRAFT', value:0 }],
  poTrend: ['Apr','May','Jun','Jul','Aug','Sep'].map(m=>({ month:m, orders:0, value:0 })),
  txTypes: [{ name:'INWARD', count:0 }, { name:'OUTWARD', count:0 }],
  txStatus: [{ name:'PENDING', count:0 }, { name:'APPROVED', count:0 }],
  inventoryBySite: [{ site:'—', items:0, qty:0 }],
  inventoryByStage: [{ stage:'RM', items:0, qty:0 }, { stage:'WIP', items:0, qty:0 }, { stage:'FG', items:0, qty:0 }],
  vendorByState: [{ state:'—', count:0 }],
  machineStatus: [{ name:'ACTIVE', value:0 }],
  empByDept: [{ dept:'—', count:0 }],
  indentStatus: [{ name:'PENDING', value:0 }],
  recentActivity: [],
};

// ─── Sub-components ───────────────────────────────────────────────────────────
function KpiCard({ icon, label, value, sub, bg }: {
  icon: React.ReactNode; label: string; value: number | string; sub: string; bg: string;
}) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 flex items-start gap-3">
      <div className={`p-2.5 rounded-lg ${bg} flex-shrink-0`}>{icon}</div>
      <div className="min-w-0">
        <p className="text-[11px] text-slate-500 font-semibold uppercase tracking-wide truncate">{label}</p>
        <p className="text-2xl font-extrabold text-slate-900 leading-tight">{value}</p>
        <p className="text-[10px] text-slate-400 mt-0.5">{sub}</p>
      </div>
    </div>
  );
}

function Card({ title, sub, children, span = '', action }: {
  title: string; sub?: string; children: React.ReactNode; span?: string; action?: React.ReactNode;
}) {
  return (
    <div className={`bg-white rounded-xl border border-slate-200 shadow-sm p-5 ${span}`}>
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-slate-800">{title}</h3>
          {sub && <p className="text-[11px] text-slate-400 mt-0.5">{sub}</p>}
        </div>
        {action && <div>{action}</div>}
      </div>
      {children}
    </div>
  );
}

const Tip = ({ active, payload, label }: {
  active?: boolean; payload?: { name: string; value: number; color?: string }[]; label?: string;
}) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow-xl p-3 text-xs space-y-1">
      {label && <p className="font-bold text-slate-600 mb-1">{label}</p>}
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.color ?? '#3B82F6' }}>
          {p.name}: <span className="font-bold">{Number(p.value).toLocaleString('en-IN')}</span>
        </p>
      ))}
    </div>
  );
};

const STATUS_ICON: Record<string, React.ReactNode> = {
  DRAFT:              <Clock        className="w-3.5 h-3.5 text-slate-400" />,
  ISSUED:             <TrendingUp   className="w-3.5 h-3.5 text-blue-500" />,
  APPROVED:           <CheckCircle2 className="w-3.5 h-3.5 text-cyan-500" />,
  PARTIALLY_RECEIVED: <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />,
  RECEIVED:           <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />,
  CANCELLED:          <XCircle      className="w-3.5 h-3.5 text-red-500" />,
};

const PO_BADGE: Record<string,string> = {
  RECEIVED:'bg-emerald-50 text-emerald-700', ISSUED:'bg-blue-50 text-blue-700',
  APPROVED:'bg-cyan-50 text-cyan-700', CANCELLED:'bg-red-50 text-red-700',
  PARTIALLY_RECEIVED:'bg-amber-50 text-amber-700', DRAFT:'bg-slate-100 text-slate-600',
};

type TabType = 'overview' | 'ageing' | 'deadstock' | 'comparison' | 'billing';

// ─── MAIN PAGE COMPONENT ──────────────────────────────────────────────────────
export default function DashboardPage() {
  const { activeSiteId, loading: siteLoading } = useSiteContext();
  const [activeTab, setActiveTab] = useState<TabType>('overview');

  // Executive Overview State
  const [data, setData] = useState<DashboardData>(FALLBACK);
  const [loading, setLoading] = useState(true);
  const [ts, setTs] = useState<Date | null>(null);

  // Ageing Report State
  const [ageingData, setAgeingData] = useState<AgeingData | null>(null);
  const [loadingAgeing, setLoadingAgeing] = useState(false);
  const [ageingFilter, setAgeingFilter] = useState('');

  // Deadstock Report State
  const [deadstockData, setDeadstockData] = useState<DeadstockData | null>(null);
  const [loadingDeadstock, setLoadingDeadstock] = useState(false);
  const [deadstockDays, setDeadstockDays] = useState(90);
  const [deadstockSearch, setDeadstockSearch] = useState('');

  // Price Comparison Report State
  const [comparisonData, setComparisonData] = useState<VendorComparisonData | null>(null);
  const [loadingComparison, setLoadingComparison] = useState(false);
  const [comparisonSearch, setComparisonSearch] = useState('');

  // Monthly Bills Report State
  const [billingData, setBillingData] = useState<MonthlyBillsData | null>(null);
  const [loadingBilling, setLoadingBilling] = useState(false);
  const [billingYear, setBillingYear] = useState(new Date().getFullYear());

  // ── Fetch Overview ──
  const loadOverview = async () => {
    setLoading(true);
    try {
      const siteQuery = activeSiteId && activeSiteId !== 'ALL' ? `?site_id=${activeSiteId}` : '';
      const r = await fetch(`/api/v1/dashboard${siteQuery}`);
      if (r.ok) setData(await r.json());
    } catch (e) {
      console.error('Failed to load overview data', e);
    } finally {
      setLoading(false);
      setTs(new Date());
    }
  };

  // ── Fetch Ageing ──
  const loadAgeing = async () => {
    setLoadingAgeing(true);
    try {
      const r = await fetch('/api/v1/reports/po-ageing');
      if (r.ok) setAgeingData(await r.json());
    } catch (e) {
      console.error('Failed to load ageing report', e);
    } finally {
      setLoadingAgeing(false);
    }
  };

  // ── Fetch Deadstock ──
  const loadDeadstock = async (days = deadstockDays) => {
    setLoadingDeadstock(true);
    try {
      const r = await fetch(`/api/v1/reports/deadstock?days=${days}`);
      if (r.ok) setDeadstockData(await r.json());
    } catch (e) {
      console.error('Failed to load deadstock report', e);
    } finally {
      setLoadingDeadstock(false);
    }
  };

  // ── Fetch Comparison ──
  const loadComparison = async () => {
    setLoadingComparison(true);
    try {
      const r = await fetch('/api/v1/reports/vendor-price-comparison');
      if (r.ok) setComparisonData(await r.json());
    } catch (e) {
      console.error('Failed to load price comparison report', e);
    } finally {
      setLoadingComparison(false);
    }
  };

  // ── Fetch Billing ──
  const loadBilling = async (yr = billingYear) => {
    setLoadingBilling(true);
    try {
      const r = await fetch(`/api/v1/reports/monthly-bills?year=${yr}`);
      if (r.ok) setBillingData(await r.json());
    } catch (e) {
      console.error('Failed to load monthly bills report', e);
    } finally {
      setLoadingBilling(false);
    }
  };

  // Refresh current active tab
  const handleRefresh = () => {
    if (activeTab === 'overview') loadOverview();
    else if (activeTab === 'ageing') loadAgeing();
    else if (activeTab === 'deadstock') loadDeadstock();
    else if (activeTab === 'comparison') loadComparison();
    else if (activeTab === 'billing') loadBilling();
  };

  useEffect(() => {
    if (!siteLoading) loadOverview();
  }, [activeSiteId, siteLoading]);

  useEffect(() => {
    if (activeTab === 'ageing' && !ageingData) loadAgeing();
    if (activeTab === 'deadstock' && !deadstockData) loadDeadstock();
    if (activeTab === 'comparison' && !comparisonData) loadComparison();
    if (activeTab === 'billing' && !billingData) loadBilling();
  }, [activeTab]);

  const { kpis, poStatus, poTrend, txTypes, txStatus,
          inventoryBySite, inventoryByStage, vendorByState,
          machineStatus, empByDept, indentStatus, recentActivity } = data;

  const totalPOs = poStatus.reduce((s, r) => s + r.value, 0);

  // Ageing filtered lines
  const filteredAgeingDetails = useMemo(() => {
    if (!ageingData?.details) return [];
    if (!ageingFilter.trim()) return ageingData.details;
    const q = ageingFilter.toLowerCase();
    return ageingData.details.filter(d =>
      d.poNumber.toLowerCase().includes(q) ||
      d.vendorName.toLowerCase().includes(q) ||
      d.itemCode.toLowerCase().includes(q) ||
      d.itemName.toLowerCase().includes(q)
    );
  }, [ageingData, ageingFilter]);

  // Deadstock filtered items
  const filteredDeadstockItems = useMemo(() => {
    if (!deadstockData?.items) return [];
    if (!deadstockSearch.trim()) return deadstockData.items;
    const q = deadstockSearch.toLowerCase();
    return deadstockData.items.filter(item =>
      item.itemCode.toLowerCase().includes(q) ||
      item.itemName.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
  }, [deadstockData, deadstockSearch]);

  // Price comparison filtered items
  const filteredComparisonItems = useMemo(() => {
    if (!comparisonData?.items) return [];
    if (!comparisonSearch.trim()) return comparisonData.items;
    const q = comparisonSearch.toLowerCase();
    return comparisonData.items.filter(item =>
      item.itemCode.toLowerCase().includes(q) ||
      item.itemName.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
  }, [comparisonData, comparisonSearch]);

  const isCurrentLoading =
    activeTab === 'overview' ? loading :
    activeTab === 'ageing' ? loadingAgeing :
    activeTab === 'deadstock' ? loadingDeadstock :
    activeTab === 'comparison' ? loadingComparison : loadingBilling;

  return (
    <div className="min-h-screen bg-[#F0F4FA]">

      {/* ── Top Header & Tab Switcher ───────────────────────────── */}
      <div className="bg-white border-b border-slate-200 px-6 py-3.5 sticky top-0 z-10 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#2E3A87] rounded-lg">
              <Activity className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-slate-900 tracking-tight">WMS Analytics Suite</h1>
              <p className="text-[11px] text-slate-400">
                Central & Subwarehouse ERP Intelligence{ts ? ` • Refreshed at ${ts.toLocaleTimeString('en-IN')}` : ''}
              </p>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
            <button
              onClick={() => setActiveTab('overview')}
              className={`flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                activeTab === 'overview'
                  ? 'bg-[#2E3A87] text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              Overview
            </button>
            <button
              onClick={() => setActiveTab('ageing')}
              className={`flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                activeTab === 'ageing'
                  ? 'bg-[#2E3A87] text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              PO Ageing & Pending
            </button>
            <button
              onClick={() => setActiveTab('deadstock')}
              className={`flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                activeTab === 'deadstock'
                  ? 'bg-[#2E3A87] text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              Deadstock Analytics
            </button>
            <button
              onClick={() => setActiveTab('comparison')}
              className={`flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                activeTab === 'comparison'
                  ? 'bg-[#2E3A87] text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              Vendor Price Comparison
            </button>
            <button
              onClick={() => setActiveTab('billing')}
              className={`flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                activeTab === 'billing'
                  ? 'bg-[#2E3A87] text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Monthly Bills & Invoices
            </button>

            <button
              onClick={handleRefresh}
              disabled={isCurrentLoading}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-lg shadow-2xs transition-colors disabled:opacity-50 ml-1"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isCurrentLoading ? 'animate-spin text-blue-600' : ''}`} />
              Sync
            </button>
          </div>
        </div>
      </div>

      <div className="w-full px-6 py-6 space-y-6">

        {/* ══════════════════════════════════════════════════════════
            TAB 1: EXECUTIVE OVERVIEW (DEFAULT)
        ══════════════════════════════════════════════════════════ */}
        {activeTab === 'overview' && (
          <>
            {/* KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-4">
              <KpiCard icon={<Building2 className="w-5 h-5 text-blue-600" />}    label="Sites"           value={kpis.totalSites}            sub="Active plant sites"      bg="bg-blue-50" />
              <KpiCard icon={<Users     className="w-5 h-5 text-emerald-600" />} label="Employees"       value={kpis.totalEmployees}        sub="Registered staff"        bg="bg-emerald-50" />
              <KpiCard icon={<Cpu       className="w-5 h-5 text-purple-600" />}  label="Machines"        value={kpis.totalMachines}         sub="In master registry"      bg="bg-purple-50" />
              <KpiCard icon={<Package   className="w-5 h-5 text-amber-600" />}   label="Items Catalog"   value={kpis.totalItems}            sub="SKUs / materials"        bg="bg-amber-50" />
              <KpiCard icon={<Building2 className="w-5 h-5 text-rose-600" />}    label="Vendors"         value={kpis.totalVendors}          sub="Indian suppliers"        bg="bg-rose-50" />
              <KpiCard icon={<Boxes     className="w-5 h-5 text-cyan-600" />}    label="Inventory Lines" value={kpis.totalInventoryRecords}  sub="Live stock entries"      bg="bg-cyan-50" />
            </div>

            {/* PO Trend + Status */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
              <Card title="Purchase Order Trend" sub="Orders raised in the last 6 months" span="xl:col-span-2">
                <ResponsiveContainer width="100%" height={230}>
                  <AreaChart data={poTrend} margin={{ top:4, right:16, left:0, bottom:0 }}>
                    <defs>
                      <linearGradient id="gO" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%"  stopColor="#3B82F6" stopOpacity={0.18} />
                        <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="gV" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%"  stopColor="#10B981" stopOpacity={0.18} />
                        <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                    <XAxis dataKey="month" tick={{ fontSize:11, fill:'#94A3B8' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize:11, fill:'#94A3B8' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<Tip />} />
                    <Legend wrapperStyle={{ fontSize:11 }} />
                    <Area type="monotone" dataKey="orders" name="Orders"     stroke="#3B82F6" strokeWidth={2} fill="url(#gO)" dot={{ r:3, fill:'#3B82F6' }} />
                    <Area type="monotone" dataKey="value"  name="Value (₹K)" stroke="#10B981" strokeWidth={2} fill="url(#gV)" dot={{ r:3, fill:'#10B981' }} />
                  </AreaChart>
                </ResponsiveContainer>
              </Card>

              <Card title="PO Status Breakdown" sub={`${totalPOs} total purchase orders`}>
                <ResponsiveContainer width="100%" height={230}>
                  <PieChart>
                    <Pie data={poStatus} cx="50%" cy="42%" innerRadius={50} outerRadius={82} paddingAngle={3} dataKey="value">
                      {poStatus.map((e, i) => <Cell key={i} fill={PO_STATUS_COLOR[e.name] ?? COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v: any) => [v ?? 0, 'Orders']} />
                    <Legend wrapperStyle={{ fontSize:10 }} />
                  </PieChart>
                </ResponsiveContainer>
              </Card>
            </div>

            {/* Stage + Warehouse + Indent */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <Card title="Inventory by Stage" sub="Item lines and stock by material stage">
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={inventoryByStage} margin={{ top:4, right:8, left:0, bottom:0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                    <XAxis dataKey="stage" tick={{ fontSize:10, fill:'#94A3B8' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize:10, fill:'#94A3B8' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<Tip />} />
                    <Legend wrapperStyle={{ fontSize:10 }} />
                    <Bar dataKey="items" name="Item Lines" radius={[4,4,0,0]}>
                      {inventoryByStage.map((r, i) => <Cell key={i} fill={STAGE_COLOR[r.stage] ?? COLORS[i]} />)}
                    </Bar>
                    <Bar dataKey="qty" name="Total Stock" fill="#94A3B8" radius={[4,4,0,0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Card>

              <Card title="Stock by Warehouse" sub="Line items and quantity per warehouse">
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={inventoryBySite} layout="vertical" margin={{ left:4, right:16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize:10, fill:'#94A3B8' }} axisLine={false} tickLine={false} />
                    <YAxis dataKey="site" type="category" tick={{ fontSize:9, fill:'#64748B' }} axisLine={false} tickLine={false} width={80} />
                    <Tooltip content={<Tip />} />
                    <Bar dataKey="items" name="Lines" radius={[0,4,4,0]}>
                      {inventoryBySite.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </Card>

              <Card title="Indent Status" sub="Open vs approved vs rejected requisitions">
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart>
                    <Pie data={indentStatus} cx="50%" cy="42%" innerRadius={42} outerRadius={70} paddingAngle={3} dataKey="value">
                      {indentStatus.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v: any) => [v ?? 0, 'Indents']} />
                    <Legend wrapperStyle={{ fontSize:10 }} />
                  </PieChart>
                </ResponsiveContainer>
              </Card>
            </div>

            {/* Transactions + Machine + Dept */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <Card title="Transaction Volume" sub="Inward vs Outward movements">
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={txTypes} margin={{ top:4, right:8, left:0, bottom:0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                    <XAxis dataKey="name" tick={{ fontSize:10, fill:'#94A3B8' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize:10, fill:'#94A3B8' }} axisLine={false} tickLine={false} allowDecimals={false} />
                    <Tooltip content={<Tip />} />
                    <Bar dataKey="count" name="Transactions" radius={[4,4,0,0]}>
                      {txTypes.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </Card>

              <Card title="Machine Fleet Status" sub="Active · Idle · Maintenance distribution">
                <ResponsiveContainer width="100%" height={200}>
                  <RadialBarChart
                    cx="50%" cy="50%" innerRadius={20} outerRadius={85}
                    data={machineStatus.map((m, i) => ({ ...m, fill: MACHINE_COLOR[m.name] ?? COLORS[i] }))}
                    startAngle={90} endAngle={-270}
                  >
                    <RadialBar dataKey="value" label={{ position:'insideStart', fill:'#fff', fontSize:9 }} />
                    <Legend iconType="circle" wrapperStyle={{ fontSize:10 }} />
                    <Tooltip formatter={(v: any) => [v ?? 0, 'Machines']} />
                  </RadialBarChart>
                </ResponsiveContainer>
              </Card>

              <Card title="Headcount by Department" sub="Staff distribution across functions">
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={empByDept} margin={{ top:4, right:8, left:0, bottom:24 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                    <XAxis dataKey="dept" tick={{ fontSize:8, fill:'#94A3B8' }} axisLine={false} tickLine={false} angle={-30} textAnchor="end" />
                    <YAxis tick={{ fontSize:10, fill:'#94A3B8' }} axisLine={false} tickLine={false} allowDecimals={false} />
                    <Tooltip content={<Tip />} />
                    <Bar dataKey="count" name="Employees" radius={[4,4,0,0]}>
                      {empByDept.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </Card>
            </div>

            {/* Vendor by State + Recent Activity */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <Card title="Vendors by State" sub="Supplier geographic spread across India">
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={vendorByState} layout="vertical" margin={{ left:0, right:20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize:10, fill:'#94A3B8' }} axisLine={false} tickLine={false} allowDecimals={false} />
                    <YAxis dataKey="state" type="category" tick={{ fontSize:10, fill:'#64748B' }} axisLine={false} tickLine={false} width={110} />
                    <Tooltip content={<Tip />} />
                    <Bar dataKey="count" name="Vendors" radius={[0,4,4,0]}>
                      {vendorByState.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </Card>

              <Card title="Recent Purchase Orders" sub="Latest procurement activities">
                {recentActivity.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-44 text-slate-300">
                    <ShoppingCart className="w-10 h-10 mb-2" />
                    <p className="text-sm font-medium">No purchase orders yet</p>
                    <p className="text-xs mt-1">Create your first PO via Order Tracking</p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                    {recentActivity.map((po, i) => (
                      <div key={i} className="flex items-center justify-between py-2.5 gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="flex-shrink-0">
                            {STATUS_ICON[po.status] ?? <Clock className="w-3.5 h-3.5 text-slate-300" />}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-800 truncate">{po.poNumber}</p>
                            <p className="text-[11px] text-slate-400 truncate">{po.vendor?.name ?? '—'}</p>
                          </div>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <p className="text-xs font-bold text-slate-700">
                            ₹{Number(po.poTotal ?? 0).toLocaleString('en-IN')}
                          </p>
                          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${PO_BADGE[po.status] ?? 'bg-slate-100 text-slate-600'}`}>
                            {po.status.replace(/_/g,' ')}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          </>
        )}

        {/* ══════════════════════════════════════════════════════════
            TAB 2: PO AGEING & PENDING VENDOR COMMITMENTS
        ══════════════════════════════════════════════════════════ */}
        {activeTab === 'ageing' && (
          <div className="space-y-6">
            {/* Ageing KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <KpiCard
                icon={<Clock className="w-5 h-5 text-blue-600" />}
                label="0 - 30 Days (Current)"
                value={`₹${((ageingData?.brackets['0-30'].totalAmount ?? 0) / 1000).toFixed(1)}k`}
                sub={`${ageingData?.brackets['0-30'].lineCount ?? 0} open lines`}
                bg="bg-blue-50"
              />
              <KpiCard
                icon={<Clock className="w-5 h-5 text-amber-600" />}
                label="31 - 60 Days (Aging)"
                value={`₹${((ageingData?.brackets['31-60'].totalAmount ?? 0) / 1000).toFixed(1)}k`}
                sub={`${ageingData?.brackets['31-60'].lineCount ?? 0} open lines`}
                bg="bg-amber-50"
              />
              <KpiCard
                icon={<AlertTriangle className="w-5 h-5 text-orange-600" />}
                label="61 - 90 Days (Overdue)"
                value={`₹${((ageingData?.brackets['61-90'].totalAmount ?? 0) / 1000).toFixed(1)}k`}
                sub={`${ageingData?.brackets['61-90'].lineCount ?? 0} open lines`}
                bg="bg-orange-50"
              />
              <KpiCard
                icon={<ShieldAlert className="w-5 h-5 text-red-600" />}
                label="90+ Days (Critical)"
                value={`₹${((ageingData?.brackets['90+'].totalAmount ?? 0) / 1000).toFixed(1)}k`}
                sub={`${ageingData?.brackets['90+'].lineCount ?? 0} open lines`}
                bg="bg-red-50"
              />
            </div>

            {/* Total summary banner */}
            <div className="bg-gradient-to-r from-[#2E3A87] to-indigo-900 rounded-xl p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
              <div>
                <p className="text-xs uppercase font-semibold text-indigo-200 tracking-wider">Total Pending Vendor Exposure</p>
                <p className="text-3xl font-extrabold mt-1">₹{(ageingData?.summary.totalPendingAmount ?? 0).toLocaleString('en-IN')}</p>
                <p className="text-xs text-indigo-200 mt-0.5">Across {ageingData?.summary.totalPendingLines ?? 0} active purchase order lines pending receipt</p>
              </div>
              <div className="flex items-center gap-3 bg-white/10 p-3 rounded-lg backdrop-blur-xs">
                <FileText className="w-8 h-8 text-indigo-200" />
                <div className="text-xs">
                  <p className="font-bold">Automated Ageing Matrix</p>
                  <p className="text-indigo-200">Calculated strictly against original PO dates</p>
                </div>
              </div>
            </div>

            {/* Chart + Vendor Breakdown */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
              <Card title="Ageing Bracket Value Distribution" sub="Total pending exposure across aging tiers" span="xl:col-span-1">
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart
                    data={[
                      { name: '0-30d', amount: ageingData?.brackets['0-30'].totalAmount ?? 0, lines: ageingData?.brackets['0-30'].lineCount ?? 0 },
                      { name: '31-60d', amount: ageingData?.brackets['31-60'].totalAmount ?? 0, lines: ageingData?.brackets['31-60'].lineCount ?? 0 },
                      { name: '61-90d', amount: ageingData?.brackets['61-90'].totalAmount ?? 0, lines: ageingData?.brackets['61-90'].lineCount ?? 0 },
                      { name: '90+d', amount: ageingData?.brackets['90+'].totalAmount ?? 0, lines: ageingData?.brackets['90+'].lineCount ?? 0 },
                    ]}
                    margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis tick={{ fontSize: 10, fill: '#94A3B8' }} />
                    <Tooltip formatter={(v: any) => [`₹${Number(v).toLocaleString('en-IN')}`, 'Amount']} />
                    <Bar dataKey="amount" fill="#3B82F6" radius={[4, 4, 0, 0]}>
                      <Cell fill="#10B981" />
                      <Cell fill="#F59E0B" />
                      <Cell fill="#F97316" />
                      <Cell fill="#EF4444" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </Card>

              <Card title="Pending Exposure by Vendor" sub="Overdue commitments grouped by supplier" span="xl:col-span-2">
                <div className="overflow-x-auto max-h-64">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3">Vendor</th>
                        <th className="py-2.5 px-3 text-center">Open Lines</th>
                        <th className="py-2.5 px-3 text-right">0-30d</th>
                        <th className="py-2.5 px-3 text-right">31-60d</th>
                        <th className="py-2.5 px-3 text-right">61-90d</th>
                        <th className="py-2.5 px-3 text-right">90+d</th>
                        <th className="py-2.5 px-3 text-right">Total Pending</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(ageingData?.vendorBreakdown ?? []).map((v, i) => (
                        <tr key={i} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 font-semibold text-slate-800">{v.vendorName}</td>
                          <td className="py-2.5 px-3 text-center">{v.pendingLines}</td>
                          <td className="py-2.5 px-3 text-right text-emerald-600 font-mono">₹{v.brackets['0-30'].toLocaleString('en-IN')}</td>
                          <td className="py-2.5 px-3 text-right text-amber-600 font-mono">₹{v.brackets['31-60'].toLocaleString('en-IN')}</td>
                          <td className="py-2.5 px-3 text-right text-orange-600 font-mono">₹{v.brackets['61-90'].toLocaleString('en-IN')}</td>
                          <td className="py-2.5 px-3 text-right text-red-600 font-mono">₹{v.brackets['90+'].toLocaleString('en-IN')}</td>
                          <td className="py-2.5 px-3 text-right font-bold text-slate-900 font-mono">₹{v.pendingAmount.toLocaleString('en-IN')}</td>
                        </tr>
                      ))}
                      {(!ageingData?.vendorBreakdown || ageingData.vendorBreakdown.length === 0) && (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-slate-400">No open purchase orders pending receipt</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>

            {/* Line items detail table */}
            <Card
              title="Open Purchase Order Lines"
              sub="Item-level pending delivery lines and aging days"
              action={
                <div className="relative w-64">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search PO, vendor, SKU..."
                    value={ageingFilter}
                    onChange={e => setAgeingFilter(e.target.value)}
                    className="w-full text-xs pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              }
            >
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">PO Number</th>
                      <th className="py-2.5 px-3">Vendor</th>
                      <th className="py-2.5 px-3">SKU & Item Name</th>
                      <th className="py-2.5 px-3 text-center">Ordered</th>
                      <th className="py-2.5 px-3 text-center">Received</th>
                      <th className="py-2.5 px-3 text-center">Pending Qty</th>
                      <th className="py-2.5 px-3 text-right">Unit Price</th>
                      <th className="py-2.5 px-3 text-right">Pending Amount</th>
                      <th className="py-2.5 px-3 text-center">Age</th>
                      <th className="py-2.5 px-3 text-center">Bracket</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAgeingDetails.map((line, i) => (
                      <tr key={i} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-bold text-blue-600">{line.poNumber}</td>
                        <td className="py-2.5 px-3 text-slate-700">{line.vendorName}</td>
                        <td className="py-2.5 px-3">
                          <p className="font-semibold text-slate-800">{line.itemCode}</p>
                          <p className="text-[10px] text-slate-400 truncate max-w-xs">{line.itemName}</p>
                        </td>
                        <td className="py-2.5 px-3 text-center">{line.orderedQty}</td>
                        <td className="py-2.5 px-3 text-center text-slate-500">{line.receivedQty}</td>
                        <td className="py-2.5 px-3 text-center font-bold text-slate-800">{line.pendingQty}</td>
                        <td className="py-2.5 px-3 text-right font-mono">₹{line.unitPrice.toFixed(2)}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-slate-900 font-mono">₹{line.pendingAmount.toLocaleString('en-IN')}</td>
                        <td className="py-2.5 px-3 text-center font-semibold text-slate-700">{line.daysOpen}d</td>
                        <td className="py-2.5 px-3 text-center">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            line.bracket === '0-30' ? 'bg-emerald-50 text-emerald-700' :
                            line.bracket === '31-60' ? 'bg-amber-50 text-amber-700' :
                            line.bracket === '61-90' ? 'bg-orange-50 text-orange-700' :
                            'bg-red-50 text-red-700'
                          }`}>
                            {line.bracket}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {filteredAgeingDetails.length === 0 && (
                      <tr>
                        <td colSpan={10} className="py-8 text-center text-slate-400">No matching purchase order lines found</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            TAB 3: DEADSTOCK ANALYTICS
        ══════════════════════════════════════════════════════════ */}
        {activeTab === 'deadstock' && (
          <div className="space-y-6">
            {/* Filter buttons */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-700">Inactivity Threshold:</span>
                {[30, 60, 90, 180].map(d => (
                  <button
                    key={d}
                    onClick={() => { setDeadstockDays(d); loadDeadstock(d); }}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                      deadstockDays === d
                        ? 'bg-[#2E3A87] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {d} Days
                  </button>
                ))}
              </div>

              <div className="relative w-72">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search dormant SKU, category..."
                  value={deadstockSearch}
                  onChange={e => setDeadstockSearch(e.target.value)}
                  className="w-full text-xs pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Deadstock KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <KpiCard
                icon={<Clock className="w-5 h-5 text-blue-600" />}
                label="Threshold"
                value={`${deadstockData?.summary.thresholdDays ?? deadstockDays} Days`}
                sub="Zero movements in ledger"
                bg="bg-blue-50"
              />
              <KpiCard
                icon={<Package className="w-5 h-5 text-amber-600" />}
                label="Dormant SKUs"
                value={deadstockData?.summary.dormantItemCount ?? 0}
                sub="Zero stock turnover items"
                bg="bg-amber-50"
              />
              <KpiCard
                icon={<Boxes className="w-5 h-5 text-purple-600" />}
                label="Trapped Units"
                value={(deadstockData?.summary.totalDormantStock ?? 0).toLocaleString('en-IN')}
                sub="Units sitting on warehouse shelves"
                bg="bg-purple-50"
              />
              <KpiCard
                icon={<IndianRupee className="w-5 h-5 text-rose-600" />}
                label="Trapped Valuation"
                value={`₹${((deadstockData?.summary.totalTrappedValuation ?? 0) / 1000).toFixed(1)}k`}
                sub="Idle capital inventory value"
                bg="bg-rose-50"
              />
            </div>

            {/* Deadstock Items Table */}
            <Card
              title={`Dormant Materials (No Movement > ${deadstockDays} Days)`}
              sub={`Showing ${filteredDeadstockItems.length} dormant inventory lines`}
            >
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">SKU Code</th>
                      <th className="py-2.5 px-3">Material Description</th>
                      <th className="py-2.5 px-3">Category</th>
                      <th className="py-2.5 px-3 text-center">UoM</th>
                      <th className="py-2.5 px-3 text-right">Standard Cost</th>
                      <th className="py-2.5 px-3 text-center">On-Hand Stock</th>
                      <th className="py-2.5 px-3 text-right">Trapped Value</th>
                      <th className="py-2.5 px-3 text-center">Days Inactive</th>
                      <th className="py-2.5 px-3">Warehouse Locations</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDeadstockItems.map((item, i) => (
                      <tr key={i} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-bold text-slate-900">{item.itemCode}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-800">{item.itemName}</td>
                        <td className="py-2.5 px-3 text-slate-600">{item.category}</td>
                        <td className="py-2.5 px-3 text-center">{item.uom}</td>
                        <td className="py-2.5 px-3 text-right font-mono">₹{item.unitCost.toFixed(2)}</td>
                        <td className="py-2.5 px-3 text-center font-bold text-slate-900">{item.totalStock}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-rose-600 font-mono">
                          ₹{item.trappedValuation.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700">
                            {item.daysInactive} days
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap gap-1">
                            {item.warehouses.map((w, wi) => (
                              <span key={wi} className="px-1.5 py-0.5 rounded text-[10px] bg-slate-100 text-slate-700">
                                {w.warehouseCode}: <b>{w.stock}</b>
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredDeadstockItems.length === 0 && (
                      <tr>
                        <td colSpan={9} className="py-8 text-center text-slate-400">
                          No deadstock items found exceeding {deadstockDays} days of dormancy.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            TAB 4: VENDOR PRICE COMPARISON
        ══════════════════════════════════════════════════════════ */}
        {activeTab === 'comparison' && (
          <div className="space-y-6">
            {/* Top search & KPI */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-emerald-50 rounded-lg">
                  <TrendingUp className="w-5 h-5 text-emerald-600" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Multi-Vendor Price Comparison Matrix</h3>
                  <p className="text-[11px] text-slate-400">
                    Comparing historical and active PO quotations across approved suppliers
                  </p>
                </div>
              </div>

              <div className="relative w-72">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search SKU or item name..."
                  value={comparisonSearch}
                  onChange={e => setComparisonSearch(e.target.value)}
                  className="w-full text-xs pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Comparison Cards */}
            <div className="grid grid-cols-1 gap-6">
              {filteredComparisonItems.map((item, i) => (
                <div key={i} className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-sm text-slate-900">{item.itemCode}</span>
                        <span className="text-xs text-slate-500">• {item.itemName}</span>
                        <span className="px-2 py-0.5 rounded text-[10px] bg-slate-100 font-semibold text-slate-600">
                          {item.category}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">Unit of Measurement: {item.uom}</p>
                    </div>

                    <div className="flex items-center gap-3 text-right">
                      <div>
                        <p className="text-[10px] text-slate-400 uppercase font-bold">Lowest Quote</p>
                        <p className="text-base font-extrabold text-emerald-600 font-mono">₹{item.lowestPrice.toFixed(2)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400 uppercase font-bold">Highest Quote</p>
                        <p className="text-base font-extrabold text-slate-600 font-mono">₹{item.highestPrice.toFixed(2)}</p>
                      </div>
                      {item.vendorCount > 1 && (
                        <div className="bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-lg">
                          <p className="text-[10px] text-emerald-700 font-bold uppercase">Potential Savings</p>
                          <p className="text-sm font-extrabold text-emerald-700">{item.potentialSavingsPercent}%</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Vendor quotes side-by-side table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                        <tr>
                          <th className="py-2 px-3">Vendor / Supplier</th>
                          <th className="py-2 px-3">Reference PO</th>
                          <th className="py-2 px-3">PO Date</th>
                          <th className="py-2 px-3 text-right">Quoted Price</th>
                          <th className="py-2 px-3 text-center">GST Rate</th>
                          <th className="py-2 px-3 text-right">Effective Landed Price</th>
                          <th className="py-2 px-3 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {item.quotes.map((q, qi) => (
                          <tr key={qi} className={`hover:bg-slate-50 ${q.isLowest ? 'bg-emerald-50/40' : ''}`}>
                            <td className="py-2.5 px-3 font-bold text-slate-800">{q.vendorName}</td>
                            <td className="py-2.5 px-3 font-semibold text-blue-600">{q.poNumber}</td>
                            <td className="py-2.5 px-3 text-slate-500">{new Date(q.poDate).toLocaleDateString('en-IN')}</td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">₹{q.unitPrice.toFixed(2)}</td>
                            <td className="py-2.5 px-3 text-center text-slate-500">{q.taxRate}%</td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">₹{q.effectiveUnitPrice.toFixed(2)}</td>
                            <td className="py-2.5 px-3 text-center">
                              {q.isLowest ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800">
                                  <CheckCircle2 className="w-3 h-3" /> Best Value
                                </span>
                              ) : (
                                <span className="text-[10px] text-slate-400">+{((q.unitPrice - item.lowestPrice) / item.lowestPrice * 100).toFixed(1)}%</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}

              {filteredComparisonItems.length === 0 && (
                <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-400">
                  <TrendingUp className="w-10 h-10 mx-auto mb-2 text-slate-300" />
                  <p className="text-sm font-semibold text-slate-600">No comparative items found</p>
                  <p className="text-xs mt-1">Multi-vendor quotations will appear once purchase orders are issued across suppliers.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            TAB 5: MONTHLY BILLING & INVOICE REPORTS
        ══════════════════════════════════════════════════════════ */}
        {activeTab === 'billing' && (
          <div className="space-y-6">
            {/* Year selector & summary */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-700">Financial Year:</span>
                {[2024, 2025, 2026, 2027].map(yr => (
                  <button
                    key={yr}
                    onClick={() => { setBillingYear(yr); loadBilling(yr); }}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                      billingYear === yr
                        ? 'bg-[#2E3A87] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    FY {yr}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Calendar className="w-4 h-4 text-slate-400" />
                <span>Showing January – December {billingYear}</span>
              </div>
            </div>

            {/* Billing KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <KpiCard
                icon={<ShoppingCart className="w-5 h-5 text-blue-600" />}
                label="Billed Purchase Orders"
                value={billingData?.summary.totalPOs ?? 0}
                sub={`Orders committed in FY ${billingYear}`}
                bg="bg-blue-50"
              />
              <KpiCard
                icon={<IndianRupee className="w-5 h-5 text-emerald-600" />}
                label="Base Taxable Value"
                value={`₹${((billingData?.summary.totalBaseAmount ?? 0) / 1000).toFixed(1)}k`}
                sub="Pre-tax vendor commitments"
                bg="bg-emerald-50"
              />
              <KpiCard
                icon={<FileText className="w-5 h-5 text-amber-600" />}
                label="GST & Tax Output"
                value={`₹${((billingData?.summary.totalTaxAmount ?? 0) / 1000).toFixed(1)}k`}
                sub="Statutory tax liability"
                bg="bg-amber-50"
              />
              <KpiCard
                icon={<IndianRupee className="w-5 h-5 text-indigo-600" />}
                label="Net Billed Amount"
                value={`₹${((billingData?.summary.totalBilledAmount ?? 0) / 1000).toFixed(1)}k`}
                sub="Gross accounts payable"
                bg="bg-indigo-50"
              />
            </div>

            {/* Monthly Bar Chart */}
            <Card title={`Monthly Procurement Spend Trend (FY ${billingYear})`} sub="Base taxable value vs tax component">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={billingData?.monthlyBreakdown ?? []} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 10, fill: '#94A3B8' }} />
                  <Tooltip formatter={(v: any) => [`₹${Number(v).toLocaleString('en-IN')}`, 'Amount']} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="baseAmount" name="Base Taxable (₹)" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="taxAmount" name="GST Tax (₹)" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </Card>

            {/* Monthly and Vendor Tables */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              {/* Monthly breakdown table */}
              <Card title="Monthly Commitment Schedule" sub="Breakdown of purchase commitments by calendar month">
                <div className="overflow-x-auto max-h-72">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3">Month</th>
                        <th className="py-2.5 px-3 text-center">POs Raised</th>
                        <th className="py-2.5 px-3 text-right">Base Amount</th>
                        <th className="py-2.5 px-3 text-right">Tax (GST)</th>
                        <th className="py-2.5 px-3 text-right">Gross Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(billingData?.monthlyBreakdown ?? []).map((m, i) => (
                        <tr key={i} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 font-semibold text-slate-800">{m.month}</td>
                          <td className="py-2.5 px-3 text-center">{m.poCount}</td>
                          <td className="py-2.5 px-3 text-right font-mono text-slate-700">₹{m.baseAmount.toLocaleString('en-IN')}</td>
                          <td className="py-2.5 px-3 text-right font-mono text-amber-600">₹{m.taxAmount.toLocaleString('en-IN')}</td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">₹{m.totalAmount.toLocaleString('en-IN')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              {/* Vendor spend breakdown */}
              <Card title="Supplier Spend Distribution" sub="Total commitments per vendor in selected FY">
                <div className="overflow-x-auto max-h-72">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3">Vendor</th>
                        <th className="py-2.5 px-3 text-center">POs</th>
                        <th className="py-2.5 px-3 text-right">Base Spend</th>
                        <th className="py-2.5 px-3 text-right">GST</th>
                        <th className="py-2.5 px-3 text-right">Gross Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(billingData?.vendorBreakdown ?? []).map((v, i) => (
                        <tr key={i} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 font-semibold text-slate-800">{v.vendorName}</td>
                          <td className="py-2.5 px-3 text-center">{v.poCount}</td>
                          <td className="py-2.5 px-3 text-right font-mono text-slate-700">₹{v.baseAmount.toLocaleString('en-IN')}</td>
                          <td className="py-2.5 px-3 text-right font-mono text-amber-600">₹{v.taxAmount.toLocaleString('en-IN')}</td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">₹{v.totalAmount.toLocaleString('en-IN')}</td>
                        </tr>
                      ))}
                      {(!billingData?.vendorBreakdown || billingData.vendorBreakdown.length === 0) && (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-slate-400">No vendor bill commitments recorded in FY {billingYear}</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          </div>
        )}

        {/* ── Transaction status row (Overview only) ───────────── */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 gap-6">
            <Card title="Transaction Status Distribution" sub="Pending · IQC Pending · Approved · Withdrawn breakdown">
              <ResponsiveContainer width="100%" height={160}>
                <BarChart data={txStatus} margin={{ top:4, right:16, left:0, bottom:0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                  <XAxis dataKey="name" tick={{ fontSize:10, fill:'#94A3B8' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize:10, fill:'#94A3B8' }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip content={<Tip />} />
                  <Bar dataKey="count" name="Transactions" radius={[4,4,0,0]}>
                    {txStatus.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </Card>
          </div>
        )}

        <p className="text-center text-[11px] text-slate-400 pb-4">
          TGS Invent WMS • Sourced live from MySQL via Prisma ORM • Real-time ERP Telemetry
        </p>
      </div>
    </div>
  );
}
