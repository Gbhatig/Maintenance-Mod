'use client';

import './globals.css';
import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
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
} from 'lucide-react';
import { SiteProvider } from '@/context/SiteContext';
import { UserProvider } from '@/context/UserContext';
import SiteSelector from '@/components/SiteSelector';
import UserProfile from '@/components/UserProfile';
import PlantCalendarModal from '@/components/PlantCalendarModal';

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [isFormatModalOpen, setIsFormatModalOpen] = useState(false);
  const [formatting, setFormatting] = useState(false);
  const [isMastersOpen, setIsMastersOpen] = useState(false);
  const mastersRef = useRef<HTMLDivElement>(null);
  const [isInventoryOpen, setIsInventoryOpen] = useState(false);
  const inventoryRef = useRef<HTMLDivElement>(null);
  const [isOrderTrackingOpen, setIsOrderTrackingOpen] = useState(false);
  const orderTrackingRef = useRef<HTMLDivElement>(null);

  // Close all dropdowns when clicking outside
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (mastersRef.current && !mastersRef.current.contains(e.target as Node)) {
        setIsMastersOpen(false);
      }
      if (inventoryRef.current && !inventoryRef.current.contains(e.target as Node)) {
        setIsInventoryOpen(false);
      }
      if (orderTrackingRef.current && !orderTrackingRef.current.contains(e.target as Node)) {
        setIsOrderTrackingOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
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

  return (
    <html lang="en">
      <body className="bg-[#F5F7FB] text-slate-800 antialiased min-h-screen flex flex-col font-sans">
        <UserProvider>
          <SiteProvider>
            {/* TOP BRAND NAV BAR */}
            <header className="bg-[#2E3A87] text-white shadow-md sticky top-0 z-40">
              <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between">
                {/* Logo */}
                <div className="flex items-center space-x-3">
                  <div className="p-1.5 bg-white/10 rounded-[4px]">
                    <Building2 className="w-5 h-5 text-blue-300" />
                  </div>
                  <span className="font-extrabold text-sm tracking-wide">
                    MANUFACTURING <span className="text-blue-300 font-normal">ERP v2.0</span>
                  </span>
                </div>

                {/* Header Actions */}
                <div className="flex items-center space-x-2.5 text-xs">
                  <button
                    onClick={() => setIsFormatModalOpen(true)}
                    className="px-3 py-1 bg-red-600/30 hover:bg-red-600 text-red-200 hover:text-white border border-red-400/40 rounded-[4px] font-semibold flex items-center space-x-1.5 transition-colors"
                    title="Wipe and format database"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Format Data</span>
                  </button>

                  {/* Plant Calendar & Scheduling */}
                  <PlantCalendarModal />

                  {/* Site Selector */}
                  <SiteSelector />

                  {/* Active User Profile */}
                  <UserProfile />
                </div>
              </div>

              {/* SECONDARY NAV BAR */}
              <nav className="bg-[#232d69] border-t border-white/10">
                <div className="max-w-7xl mx-auto px-4 flex items-center text-xs font-semibold">

                  {/* ─── DASHBOARD (direct link, first item) ─── */}
                  <Link
                    href="/dashboard"
                    className="px-4 py-2.5 text-white hover:bg-white/10 flex items-center space-x-2 border-b-2 border-transparent hover:border-[#1E63C4] transition-colors flex-shrink-0"
                  >
                    <LayoutDashboard className="w-4 h-4 text-sky-300" />
                    <span>Dashboard</span>
                  </Link>

                  {/* ─── MASTERS DROPDOWN (must be outside overflow-x-auto so it can show) ─── */}
                  <div ref={mastersRef} className="relative flex-shrink-0">
                    <button
                      onClick={() => setIsMastersOpen((prev) => !prev)}
                      className={`px-4 py-2.5 flex items-center space-x-2 border-b-2 transition-colors ${
                        isMastersOpen
                          ? 'bg-white/10 border-[#1E63C4] text-white'
                          : 'text-white hover:bg-white/10 border-transparent hover:border-[#1E63C4]'
                      }`}
                    >
                      <LayoutGrid className="w-4 h-4 text-indigo-300" />
                      <span>Masters</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-slate-300 transition-transform duration-200 ${
                          isMastersOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {/* Dropdown Panel */}
                    {isMastersOpen && (
                      <div className="absolute top-full left-0 mt-0 w-60 bg-[#1a2356] border border-white/10 rounded-b-lg shadow-2xl z-[9999]">
                        <div className="px-3 py-1.5 border-b border-white/10 text-[10px] text-slate-400 uppercase tracking-widest font-bold">
                          Master Data
                        </div>
                        <Link
                          href="/masters/sites"
                          onClick={() => setIsMastersOpen(false)}
                          className="flex items-center space-x-3 px-4 py-2.5 text-white hover:bg-white/10 transition-colors group"
                        >
                          <Building2 className="w-4 h-4 text-blue-300 group-hover:text-blue-200 flex-shrink-0" />
                          <span>Sites &amp; Warehouses</span>
                        </Link>
                        <Link
                          href="/masters/employees"
                          onClick={() => setIsMastersOpen(false)}
                          className="flex items-center space-x-3 px-4 py-2.5 text-white hover:bg-white/10 transition-colors group"
                        >
                          <Users className="w-4 h-4 text-blue-300 group-hover:text-blue-200 flex-shrink-0" />
                          <span>Employees Registry</span>
                        </Link>
                        <Link
                          href="/masters/shifts"
                          onClick={() => setIsMastersOpen(false)}
                          className="flex items-center space-x-3 px-4 py-2.5 text-white hover:bg-white/10 transition-colors group"
                        >
                          <Clock className="w-4 h-4 text-blue-300 group-hover:text-blue-200 flex-shrink-0" />
                          <span>Plant Shifts</span>
                        </Link>
                        <Link
                          href="/masters/machines"
                          onClick={() => setIsMastersOpen(false)}
                          className="flex items-center space-x-3 px-4 py-2.5 text-white hover:bg-white/10 transition-colors group"
                        >
                          <Cpu className="w-4 h-4 text-blue-300 group-hover:text-blue-200 flex-shrink-0" />
                          <span>Machines &amp; Parameters</span>
                        </Link>
                        <Link
                          href="/masters/items"
                          onClick={() => setIsMastersOpen(false)}
                          className="flex items-center space-x-3 px-4 py-2.5 text-white hover:bg-white/10 transition-colors group"
                        >
                          <Package className="w-4 h-4 text-blue-300 group-hover:text-blue-200 flex-shrink-0" />
                          <span>Item Group | Items</span>
                        </Link>
                        <div className="border-t border-white/10" />
                        <Link
                          href="/masters/vendors"
                          onClick={() => setIsMastersOpen(false)}
                          className="flex items-center space-x-3 px-4 py-2.5 text-white hover:bg-white/10 transition-colors group"
                        >
                          <Building2 className="w-4 h-4 text-amber-300 group-hover:text-amber-200 flex-shrink-0" />
                          <span>Vendors Master</span>
                        </Link>
                      </div>
                    )}
                  </div>

                  {/* ─── TOP-LEVEL NAV ITEMS ─── */}
                  <div className="flex items-center space-x-1 flex-1 min-w-0">

                    {/* ─── ORDER TRACKING DROPDOWN ─── */}
                    <div ref={orderTrackingRef} className="relative flex-shrink-0">
                      <button
                        onClick={() => setIsOrderTrackingOpen((prev) => !prev)}
                        className={`px-4 py-2.5 flex items-center space-x-2 border-b-2 transition-colors ${
                          isOrderTrackingOpen
                            ? 'bg-white/10 border-[#1E63C4] text-white'
                            : 'text-white hover:bg-white/10 border-transparent hover:border-[#1E63C4]'
                        }`}
                      >
                        <ClipboardList className="w-4 h-4 text-blue-300" />
                        <span>Order Tracking</span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-slate-300 transition-transform duration-200 ${
                            isOrderTrackingOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {/* Order Tracking Dropdown Panel */}
                      {isOrderTrackingOpen && (
                        <div className="absolute top-full left-0 mt-0 w-52 bg-[#1a2356] border border-white/10 rounded-b-lg shadow-2xl z-[9999]">
                          <div className="px-3 py-1.5 border-b border-white/10 text-[10px] text-slate-400 uppercase tracking-widest font-bold">
                            Order Tracking
                          </div>
                          <Link
                            href="/purchase-orders"
                            onClick={() => setIsOrderTrackingOpen(false)}
                            className="flex items-center space-x-3 px-4 py-2.5 text-white hover:bg-white/10 transition-colors group"
                          >
                            <ShoppingCart className="w-4 h-4 text-blue-300 group-hover:text-blue-200 flex-shrink-0" />
                            <span>Indents | PO</span>
                          </Link>
                        </div>
                      )}
                    </div>


                    {/* ─── INVENTORY DROPDOWN ─── */}
                    <div ref={inventoryRef} className="relative flex-shrink-0">
                      <button
                        onClick={() => setIsInventoryOpen((prev) => !prev)}
                        className={`px-4 py-2.5 flex items-center space-x-2 border-b-2 transition-colors ${
                          isInventoryOpen
                            ? 'bg-white/10 border-[#1E63C4] text-white'
                            : 'text-white hover:bg-white/10 border-transparent hover:border-[#1E63C4]'
                        }`}
                      >
                        <Boxes className="w-4 h-4 text-emerald-300" />
                        <span>Inventory</span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-slate-300 transition-transform duration-200 ${
                            isInventoryOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {/* Inventory Dropdown Panel */}
                      {isInventoryOpen && (
                        <div className="absolute top-full left-0 mt-0 w-56 bg-[#1a2356] border border-white/10 rounded-b-lg shadow-2xl z-[9999]">
                          <div className="px-3 py-1.5 border-b border-white/10 text-[10px] text-slate-400 uppercase tracking-widest font-bold">
                            Inventory
                          </div>
                          <Link
                            href="/inventory/live"
                            onClick={() => setIsInventoryOpen(false)}
                            className="flex items-center space-x-3 px-4 py-2.5 text-white hover:bg-white/10 transition-colors group"
                          >
                            <Boxes className="w-4 h-4 text-emerald-300 group-hover:text-emerald-200 flex-shrink-0" />
                            <span>Live Inventory</span>
                          </Link>
                          <Link
                            href="/inventory/transactions"
                            onClick={() => setIsInventoryOpen(false)}
                            className="flex items-center space-x-3 px-4 py-2.5 text-white hover:bg-white/10 transition-colors group"
                          >
                            <ArrowLeftRight className="w-4 h-4 text-amber-300 group-hover:text-amber-200 flex-shrink-0" />
                            <span>Transactions (GRN/MRN)</span>
                          </Link>
                        </div>
                      )}
                    </div>

                    <Link
                      href="/inventory/cutting-plans"
                      className="px-4 py-2.5 text-white hover:bg-white/10 flex items-center space-x-2 border-b-2 border-transparent hover:border-[#1E63C4] transition-colors flex-shrink-0"
                    >
                      <Scissors className="w-4 h-4 text-purple-300" />
                      <span>Shopfloor &amp; Cutting</span>
                    </Link>

                    <div className="ml-auto flex items-center space-x-2 text-slate-400 text-[11px] py-2 px-3 border-l border-white/10 flex-shrink-0">
                      <Shield className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Phase 2: Live Inventory &amp; Production Operations Active</span>
                    </div>
                  </div>

                </div>
              </nav>
            </header>

            {/* MAIN CONTENT AREA */}
            <main className="flex-1">{children}</main>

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
          </SiteProvider>
        </UserProvider>
      </body>
    </html>
  );
}
