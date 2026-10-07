'use client';

import { useEffect, useState } from 'react';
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

// ─── Fallback data so charts render even with empty DB ───────────────────────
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

function Card({ title, sub, children, span = '' }: {
  title: string; sub?: string; children: React.ReactNode; span?: string;
}) {
  return (
    <div className={`bg-white rounded-xl border border-slate-200 shadow-sm p-5 ${span}`}>
      <div className="mb-3">
        <h3 className="text-sm font-bold text-slate-800">{title}</h3>
        {sub && <p className="text-[11px] text-slate-400 mt-0.5">{sub}</p>}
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
  DRAFT:              <Clock       className="w-3.5 h-3.5 text-slate-400" />,
  ISSUED:             <TrendingUp  className="w-3.5 h-3.5 text-blue-500" />,
  APPROVED:           <CheckCircle2 className="w-3.5 h-3.5 text-cyan-500" />,
  PARTIALLY_RECEIVED: <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />,
  RECEIVED:           <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />,
  CANCELLED:          <XCircle     className="w-3.5 h-3.5 text-red-500" />,
};

const PO_BADGE: Record<string,string> = {
  RECEIVED:'bg-emerald-50 text-emerald-700', ISSUED:'bg-blue-50 text-blue-700',
  APPROVED:'bg-cyan-50 text-cyan-700', CANCELLED:'bg-red-50 text-red-700',
  PARTIALLY_RECEIVED:'bg-amber-50 text-amber-700', DRAFT:'bg-slate-100 text-slate-600',
};

// ─── PAGE ─────────────────────────────────────────────────────────────────────
export default function DashboardPage() {
  const { activeSiteId } = useSiteContext();
  const [data, setData] = useState<DashboardData>(FALLBACK);
  const [loading, setLoading] = useState(true);
  const [ts, setTs] = useState<Date | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const siteQuery = activeSiteId && activeSiteId !== 'ALL' ? `?site_id=${activeSiteId}` : '';
      const r = await fetch(`/api/v1/dashboard${siteQuery}`);
      if (r.ok) setData(await r.json());
    } catch {}
    finally { setLoading(false); setTs(new Date()); }
  };

  useEffect(() => { load(); }, [activeSiteId]);

  const { kpis, poStatus, poTrend, txTypes, txStatus,
          inventoryBySite, inventoryByStage, vendorByState,
          machineStatus, empByDept, indentStatus, recentActivity } = data;

  const totalPOs = poStatus.reduce((s, r) => s + r.value, 0);

  return (
    <div className="min-h-screen bg-[#F0F4FA]">

      {/* ── Header ─────────────────────────────────────────────── */}
      <div className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between sticky top-0 z-10 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-[#2E3A87] rounded-lg">
            <Activity className="w-4 h-4 text-white" />
          </div>
          <div>
            <h1 className="text-base font-extrabold text-slate-900">ERP Dashboard</h1>
            <p className="text-[10px] text-slate-400">
              Live overview{ts ? ` • Refreshed at ${ts.toLocaleTimeString('en-IN')}` : ''}
            </p>
          </div>
        </div>
        <button
          onClick={load} disabled={loading}
          className="flex items-center gap-2 px-4 py-2 bg-[#2E3A87] hover:bg-[#1a2356] text-white text-xs font-bold rounded-lg transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="w-full px-6 py-6 space-y-6">

        {/* ── Row 0: KPI Cards ────────────────────────────────── */}
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-4">
          <KpiCard icon={<Building2 className="w-5 h-5 text-blue-600" />}    label="Sites"           value={kpis.totalSites}            sub="Active plant sites"      bg="bg-blue-50" />
          <KpiCard icon={<Users     className="w-5 h-5 text-emerald-600" />} label="Employees"       value={kpis.totalEmployees}        sub="Registered staff"        bg="bg-emerald-50" />
          <KpiCard icon={<Cpu       className="w-5 h-5 text-purple-600" />}  label="Machines"        value={kpis.totalMachines}         sub="In master registry"      bg="bg-purple-50" />
          <KpiCard icon={<Package   className="w-5 h-5 text-amber-600" />}   label="Items Catalog"   value={kpis.totalItems}            sub="SKUs / materials"        bg="bg-amber-50" />
          <KpiCard icon={<Building2 className="w-5 h-5 text-rose-600" />}    label="Vendors"         value={kpis.totalVendors}          sub="Indian suppliers"        bg="bg-rose-50" />
          <KpiCard icon={<Boxes     className="w-5 h-5 text-cyan-600" />}    label="Inventory Lines" value={kpis.totalInventoryRecords}  sub="Live stock entries"      bg="bg-cyan-50" />
        </div>

        {/* ── Row 1: PO Trend + PO Status ─────────────────────── */}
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

        {/* ── Row 2: Inventory by Stage + Warehouse + Indent Status ── */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Inventory by stage — grouped bar */}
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

          {/* Inventory by warehouse */}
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

          {/* Indent / Requisition status */}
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

        {/* ── Row 3: Transactions + Machine Status + Emp by Dept ── */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Transaction direction */}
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

          {/* Machine status radial */}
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

          {/* Employee by department */}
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

        {/* ── Row 4: Vendor by State + Recent PO Activity ─────── */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* Vendor geographic distribution */}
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

          {/* Recent PO activity feed */}
          <Card title="Recent Purchase Orders" sub="Latest 6 procurement activities">
            {recentActivity.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-44 text-slate-300">
                <ShoppingCart className="w-10 h-10 mb-2" />
                <p className="text-sm font-medium">No purchase orders yet</p>
                <p className="text-xs mt-1">Create your first PO via Order Tracking</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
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

        {/* ── Transaction status row ───────────────────────────── */}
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

        <p className="text-center text-[11px] text-slate-300 pb-4">
          TGS Invent • All data sourced live from database via Prisma ORM
        </p>
      </div>
    </div>
  );
}
