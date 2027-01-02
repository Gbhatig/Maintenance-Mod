'use client';

import './globals.css';
import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Building2,
  Users,
  Clock,
  Cpu,
  Shield,
  Trash2,
  AlertTriangle,
  Package,
  ShoppingCart,
  Boxes,
  ArrowLeftRight,
  Scissors,
  ChevronDown,
  LayoutGrid,
  ClipboardList,
  LayoutDashboard,
  Gauge,
  Truck,
  ShieldCheck,
} from 'lucide-react';
import { SiteProvider, useSiteContext } from '@/context/SiteContext';
import { isOtherSiteContext } from '@/lib/site-helpers';
import { UserProvider, useCurrentUser } from '@/context/UserContext';
import type { ErpModuleKey } from '@/lib/iam-constants';
import PageGuard from '@/components/PageGuard';
import SiteSelector from '@/components/SiteSelector';
import UserProfile from '@/components/UserProfile';
import NotificationBell from '@/components/NotificationBell';
import GlobalModalResizer from '@/components/GlobalModalResizer';
import GlobalSearchableSelects from '@/components/GlobalSearchableSelects';
import PlantCalendarModal from '@/components/PlantCalendarModal';

/** Shows its children only to people who may view that module. The server checks again. */
function Can({ module, or, children }: { module: ErpModuleKey; or?: ErpModuleKey; children: React.ReactNode }) {
  const { hasPermission } = useCurrentUser();
  return hasPermission(module, 'canRead') || (or && hasPermission(or, 'canRead')) ? <>{children}</> : null;
}

function OrderTrackingNavItem({ onNavigate }: { onNavigate: () => void }) {
  const { activeSiteId, activeSite } = useSiteContext();
  const piOnly = isOtherSiteContext(activeSiteId, activeSite);

  return (
    <Can module="PURCHASE_ORDERS" or="PURCHASE_INDENTS"><Link
      href="/purchase-orders"
      onClick={onNavigate}
      className="flex items-center space-x-3 px-4 py-2.5 text-white hover:bg-white/10 transition-colors group"
    >
      <ShoppingCart className="w-4 h-4 text-blue-300 group-hover:text-blue-200 flex-shrink-0" />
      <span>{piOnly ? 'Purchase Indents (PI)' : 'Indents | PO'}</span>
    </Link></Can>
  );
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [isFormatModalOpen, setIsFormatModalOpen] = useState(false);
  const [formatting, setFormatting] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState<'masters' | 'orderTracking' | 'inventory' | null>(null);
  const mastersRef = useRef<HTMLDivElement>(null);
  const inventoryRef = useRef<HTMLDivElement>(null);
  const orderTrackingRef = useRef<HTMLDivElement>(null);

  // Synchronize helper boolean states for compatibility or use activeDropdown
  const isMastersOpen = activeDropdown === 'masters';
  const isOrderTrackingOpen = activeDropdown === 'orderTracking';
  const isInventoryOpen = activeDropdown === 'inventory';

  const toggleDropdown = (name: 'masters' | 'orderTracking' | 'inventory', e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveDropdown((prev) => (prev === name ? null : name));
  };

  const closeAllDropdowns = () => {
    setActiveDropdown(null);
  };

  // Close all dropdowns when clicking outside
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        mastersRef.current?.contains(target) ||
        inventoryRef.current?.contains(target) ||
        orderTrackingRef.current?.contains(target)
      ) {
        return;
      }
      setActiveDropdown(null);
    };

    document.addEventListener('click', handler);
    return () => document.removeEventListener('click', handler);
  }, []);

  const handleFormatDatabase = async () => {
    setFormatting(true);
    try {
      const res = await fetch('/api/v1/system/format', { method: 'POST' });
      if (res.ok) {
        setIsFormatModalOpen(false);
        window.location.reload();
      }
    } catch (err) {
      console.error('Format database error:', err);
    } finally {
      setFormatting(false);
    }
  };

  if (usePathname() === '/login') {
    return (
      <html lang="en">
        <body className="antialiased font-sans">{children}</body>
      </html>
    );
  }

  return (
    <html lang="en">
      <body className="bg-[#F5F7FB] text-slate-800 antialiased min-h-screen flex flex-col font-sans">
        <UserProvider>
          <SiteProvider>
            {/* TOP BRAND NAV BAR */}
            <header className="bg-[#2E3A87] text-white shadow-md sticky top-0 z-40">
              <div className="w-full px-4 lg:px-6 h-14 flex items-center justify-between">
                {/* Logo */}
                <Link href="/" className="flex items-center space-x-3 hover:opacity-90 transition-opacity">
                  <div className="p-1.5 bg-blue-500/20 border border-blue-400/30 rounded-[4px]">
                    <Boxes className="w-5 h-5 text-cyan-300" />
                  </div>
                  <span className="font-extrabold text-sm tracking-wide">
                    TGS <span className="text-cyan-300 font-semibold">Invent</span>
                    <span className="ml-2 text-[10px] bg-blue-500/30 text-blue-200 px-1.5 py-0.5 rounded font-mono font-medium">DISCRETE ERP</span>
                  </span>
                </Link>

                {/* Header Actions */}
                <div className="flex items-center space-x-2.5 text-xs">
                  {/* Plant Calendar & Scheduling */}
                  <PlantCalendarModal />

                  {/* Site Notifications */}
                  <NotificationBell />

                  {/* Site Selector */}
                  <SiteSelector />

                  {/* Active User Profile */}
                  <UserProfile />
                </div>
              </div>

              {/* SECONDARY NAV BAR */}
              <nav className="bg-[#232d69] border-t border-white/10 relative z-30">
                <div className="w-full px-4 lg:px-6 flex items-center text-xs font-semibold">

                  {/* ─── INVENTORY / ERP DASHBOARD ─── */}
                  <Link
                    href="/"
                    onClick={closeAllDropdowns}
                    className="px-4 py-2.5 text-white bg-white/10 border-b-2 border-[#1E63C4] flex items-center space-x-2 transition-colors flex-shrink-0"
                  >
                    <LayoutDashboard className="w-4 h-4 text-sky-300 pointer-events-none" />
                    <span>Dashboard</span>
                  </Link>

                  {/* ─── MASTERS DROPDOWN ─── */}
                  <div ref={mastersRef} className="relative flex-shrink-0">
                    <button
                      type="button"
                      onClick={(e) => toggleDropdown('masters', e)}
                      className={`px-4 py-2.5 flex items-center space-x-2 border-b-2 transition-colors cursor-pointer ${
                        isMastersOpen
                          ? 'bg-white/10 border-[#1E63C4] text-white'
                          : 'text-white hover:bg-white/10 border-transparent hover:border-[#1E63C4]'
                      }`}
                    >
                      <LayoutGrid className="w-4 h-4 text-indigo-300 pointer-events-none" />
                      <span className="pointer-events-none">Masters</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-slate-300 transition-transform duration-200 pointer-events-none ${
                          isMastersOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {/* Dropdown Panel */}
                    {isMastersOpen && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute top-full left-0 mt-0 w-64 bg-[#1a2356] border border-white/10 rounded-b-lg shadow-2xl z-[9999]"
                      >
                        <div className="px-3 py-1.5 border-b border-white/10 text-[10px] text-slate-400 uppercase tracking-widest font-bold">
                          Master Data
                        </div>
                        <Can module="MASTERS_SITES"><Link
                          href="/masters/sites"
                          onClick={closeAllDropdowns}
                          className="flex items-center space-x-3 px-4 py-2.5 text-white hover:bg-white/10 transition-colors group"
                        >
                          <Building2 className="w-4 h-4 text-blue-300 group-hover:text-blue-200 flex-shrink-0" />
                          <span>Sites &amp; Warehouses</span>
                        </Link></Can>
                        <Can module="MASTERS_EMPLOYEES"><Link
                          href="/masters/employees"
                          onClick={closeAllDropdowns}
                          className="flex items-center space-x-3 px-4 py-2.5 text-white hover:bg-white/10 transition-colors group"
                        >
                          <Users className="w-4 h-4 text-blue-300 group-hover:text-blue-200 flex-shrink-0" />
                          <span>Employees Registry</span>
                        </Link></Can>
                        <Can module="ACCESS_CONTROL"><Link
                          href="/masters/access"
                          onClick={closeAllDropdowns}
                          className="flex items-center space-x-3 px-4 py-2.5 text-white hover:bg-white/10 transition-colors group"
                        >
                          <Shield className="w-4 h-4 text-blue-300 group-hover:text-blue-200 flex-shrink-0" />
                          <span>Access Control</span>
                        </Link></Can>
                        <Can module="SHIFTS_CALENDAR"><Link
                          href="/masters/shifts"
                          onClick={closeAllDropdowns}
                          className="flex items-center space-x-3 px-4 py-2.5 text-white hover:bg-white/10 transition-colors group"
                        >
                          <Clock className="w-4 h-4 text-blue-300 group-hover:text-blue-200 flex-shrink-0" />
                          <span>Plant Shifts</span>
                        </Link></Can>
                        <Can module="MASTERS_ITEMS"><Link
                          href="/masters/items"
                          onClick={closeAllDropdowns}
                          className="flex items-center space-x-3 px-4 py-2.5 text-white hover:bg-white/10 transition-colors group"
                        >
                          <Package className="w-4 h-4 text-blue-300 group-hover:text-blue-200 flex-shrink-0" />
                          <span>Item Group | Items</span>
                        </Link></Can>
                        <div className="border-t border-white/10" />
                        <Can module="MASTERS_VENDORS"><Link
                          href="/masters/vendors"
                          onClick={closeAllDropdowns}
                          className="flex items-center space-x-3 px-4 py-2.5 text-white hover:bg-white/10 transition-colors group"
                        >
                          <Building2 className="w-4 h-4 text-amber-300 group-hover:text-amber-200 flex-shrink-0" />
                          <span>Vendors Master</span>
                        </Link></Can>
                        <Can module="VEHICLE_LIFE"><Link
                          href="/masters/vehicle-life"
                          onClick={closeAllDropdowns}
                          className="flex items-center space-x-3 px-4 py-2.5 text-white hover:bg-white/10 transition-colors group"
                        >
                          <Gauge className="w-4 h-4 text-cyan-300 group-hover:text-cyan-200 flex-shrink-0" />
                          <span>Vehicle Item Life &amp; Failures</span>
                        </Link></Can>
                        <Can module="QUALITY"><Link
                          href="/masters/quality"
                          onClick={closeAllDropdowns}
                          className="flex items-center space-x-3 px-4 py-2.5 text-white hover:bg-white/10 transition-colors group"
                        >
                          <ShieldCheck className="w-4 h-4 text-emerald-300 group-hover:text-emerald-200 flex-shrink-0" />
                          <span>Quality</span>
                        </Link></Can>
                      </div>
                    )}
                  </div>

                  {/* ─── TOP-LEVEL NAV ITEMS ─── */}
                  <div className="flex items-center space-x-1 flex-1 min-w-0">

                    {/* ─── ORDER TRACKING DROPDOWN ─── */}
                    <div ref={orderTrackingRef} className="relative flex-shrink-0">
                      <button
                        type="button"
                        onClick={(e) => toggleDropdown('orderTracking', e)}
                        className={`px-4 py-2.5 flex items-center space-x-2 border-b-2 transition-colors cursor-pointer ${
                          isOrderTrackingOpen
                            ? 'bg-white/10 border-[#1E63C4] text-white'
                            : 'text-white hover:bg-white/10 border-transparent hover:border-[#1E63C4]'
                        }`}
                      >
                        <ClipboardList className="w-4 h-4 text-blue-300 pointer-events-none" />
                        <span className="pointer-events-none">Order Tracking</span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-slate-300 transition-transform duration-200 pointer-events-none ${
                            isOrderTrackingOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {/* Order Tracking Dropdown Panel */}
                      {isOrderTrackingOpen && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute top-full left-0 mt-0 w-52 bg-[#1a2356] border border-white/10 rounded-b-lg shadow-2xl z-[9999]"
                        >
                          <div className="px-3 py-1.5 border-b border-white/10 text-[10px] text-slate-400 uppercase tracking-widest font-bold">
                            Order Tracking
                          </div>
                          <OrderTrackingNavItem onNavigate={closeAllDropdowns} />
                        </div>
                      )}
                    </div>


                    {/* ─── INVENTORY DROPDOWN ─── */}
                    <div ref={inventoryRef} className="relative flex-shrink-0">
                      <button
                        type="button"
                        onClick={(e) => toggleDropdown('inventory', e)}
                        className={`px-4 py-2.5 flex items-center space-x-2 border-b-2 transition-colors cursor-pointer ${
                          isInventoryOpen
                            ? 'bg-white/10 border-[#1E63C4] text-white'
                            : 'text-white hover:bg-white/10 border-transparent hover:border-[#1E63C4]'
                        }`}
                      >
                        <Boxes className="w-4 h-4 text-emerald-300 pointer-events-none" />
                        <span className="pointer-events-none">Inventory</span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-slate-300 transition-transform duration-200 pointer-events-none ${
                            isInventoryOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {/* Inventory Dropdown Panel */}
                      {isInventoryOpen && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute top-full left-0 mt-0 w-56 bg-[#1a2356] border border-white/10 rounded-b-lg shadow-2xl z-[9999]"
                        >
                          <div className="px-3 py-1.5 border-b border-white/10 text-[10px] text-slate-400 uppercase tracking-widest font-bold">
                            Inventory
                          </div>
                          <Can module="INVENTORY_LIVE"><Link
                            href="/inventory/live"
                            onClick={closeAllDropdowns}
                            className="flex items-center space-x-3 px-4 py-2.5 text-white hover:bg-white/10 transition-colors group"
                          >
                            <Boxes className="w-4 h-4 text-emerald-300 group-hover:text-emerald-200 flex-shrink-0" />
                            <span>Live Inventory</span>
                          </Link></Can>
                          <Can module="STOCK_TRANSACTIONS"><Link
                            href="/inventory/transactions"
                            onClick={closeAllDropdowns}
                            className="flex items-center space-x-3 px-4 py-2.5 text-white hover:bg-white/10 transition-colors group"
                          >
                            <ArrowLeftRight className="w-4 h-4 text-amber-300 group-hover:text-amber-200 flex-shrink-0" />
                            <span>Transactions (GRN/MRN)</span>
                          </Link></Can>
                          <Can module="STOCK_TRANSFERS"><Link
                            href="/inventory/transfers"
                            onClick={closeAllDropdowns}
                            className="flex items-center space-x-3 px-4 py-2.5 text-white hover:bg-white/10 transition-colors group"
                          >
                            <Truck className="w-4 h-4 text-cyan-300 group-hover:text-cyan-200 flex-shrink-0" />
                            <span>Material Requisitions (Transfers)</span>
                          </Link></Can>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </nav>
            </header>

            {/* MAIN CONTENT AREA */}
            <main className="flex-1"><PageGuard>{children}</PageGuard></main>

            {/* FORMAT DATABASE CONFIRMATION MODAL */}
            {isFormatModalOpen && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
                <div className="bg-white border border-[#E0E3E8] rounded-[6px] w-full max-w-md shadow-2xl p-6 space-y-4">
                  <div className="flex items-center space-x-3 text-red-600">
                    <AlertTriangle className="w-6 h-6 shrink-0 text-[#D93025]" />
                    <h3 className="text-base font-bold text-slate-900">Format All ERP Data?</h3>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">
                    This action will permanently delete all records across Sites, Warehouses, Employees, Shifts, Machines, and Audit Logs.
                  </p>

                  <div className="flex justify-end space-x-2 pt-3 border-t border-[#E0E3E8]">
                    <button
                      type="button"
                      onClick={() => setIsFormatModalOpen(false)}
                      className="px-4 py-2 border border-[#E0E3E8] text-slate-600 rounded-[4px] text-xs font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleFormatDatabase}
                      disabled={formatting}
                      className="px-5 py-2 bg-[#D93025] hover:bg-red-700 text-white font-bold rounded-[4px] text-xs"
                    >
                      {formatting ? 'Formatting...' : 'Yes, Format Database'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* FOOTER */}
            <footer className="bg-white border-t border-[#E0E3E8] py-3 text-center text-xs text-slate-400">
              Manufacturing Module Masters Foundation v2.0 • Full Editability &amp; Formatting Enabled
            </footer>
            <GlobalModalResizer />
            <GlobalSearchableSelects />
          </SiteProvider>
        </UserProvider>
      </body>
    </html>
  );
}
