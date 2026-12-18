'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import {
  Building2,
  Warehouse,
  ChevronDown,
  Check,
  Search,
  Globe,
  ExternalLink,
  X,
} from 'lucide-react';
import { useSiteContext } from '@/context/SiteContext';
import { useCurrentUser } from '@/context/UserContext';

export default function SiteSelector() {
  const { isSuperAdmin } = useCurrentUser();
  const {
    sites,
    loading,
    selectedSiteId,
    selectedSite,
    selectedWarehouse,
    selectedWarehouseIds,
    activeWarehouseIds,
    setSelectedSiteId,
    setSelectedWarehouseId,
  } = useSiteContext();

  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredSites = sites.filter((s) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.code.toLowerCase().includes(q) ||
      (s.city && s.city.toLowerCase().includes(q))
    );
  });

  const totalWarehousesCount = sites.reduce((acc, s) => acc + (s.warehouses?.length || 0), 0);

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Site Selector Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 bg-white/10 hover:bg-white/15 border border-white/20 hover:border-white/30 text-white px-2.5 py-1 rounded-[4px] text-xs font-medium transition-all shadow-sm group"
        title="Choose active Plant Site and Warehouse"
      >
        {/* Site Icon with Active Pulse Indicator */}
        <div className="relative flex items-center justify-center">
          <Building2 className="w-4 h-4 text-blue-300 group-hover:text-white transition-colors" />
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 absolute -top-0.5 -right-0.5 ring-1 ring-[#2E3A87]" />
        </div>

        {/* Site Label & Active Name */}
        <div className="flex items-center gap-1.5 max-w-[170px] truncate text-left">
          <span className="text-blue-200 text-[11px] uppercase font-bold tracking-wider">Site:</span>
          <span className="font-semibold truncate">
            {selectedSite ? selectedSite.name : (isSuperAdmin ? 'All Sites' : (loading ? 'Loading...' : 'No Dedicated Site'))}
          </span>
        </div>

        {/* Connected Warehouse Badge */}
        <div className="hidden lg:flex items-center gap-1 bg-blue-950/60 px-1.5 py-0.5 rounded text-[10px] text-blue-200 border border-blue-400/20 font-mono">
          <Warehouse className="w-3 h-3 text-amber-300" />
          <span>
            {selectedWarehouse
              ? selectedWarehouse.name
              : selectedWarehouseIds.includes('ALL')
              ? `${totalWarehousesCount} WH (All Active)`
              : activeWarehouseIds.length > 0
              ? `${activeWarehouseIds.length} Active WH`
              : '0 Active WH'}
          </span>
        </div>

        {/* Chevron Arrow */}
        <ChevronDown
          className={`w-3.5 h-3.5 text-blue-200 transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute right-0 mt-1.5 w-80 md:w-96 bg-white border border-slate-200 rounded-lg shadow-2xl py-2 z-50 text-slate-800 text-xs animate-in fade-in-50 duration-150">
          {/* Dropdown Header */}
          <div className="px-3.5 pb-2.5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <div className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-[#1E63C4]" />
                <span>Choose Plant Site</span>
              </div>
              <p className="text-[11px] text-slate-500">
                Select active site scope or navigate warehouses
              </p>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              className="text-slate-400 hover:text-slate-600 p-1 rounded hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Quick Search */}
          <div className="px-3 pt-2 pb-1">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                placeholder="Search sites by name, code or city..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-8 pl-8 pr-2.5 text-xs bg-slate-50 border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-800 placeholder-slate-400"
                autoFocus
              />
            </div>
          </div>

          {/* Site Options List - All sites visible, no scrollbar needed */}
          <div className="px-2.5 py-1.5 space-y-1">
            {/* Option: All Sites */}
            <div
              onClick={() => {
                setSelectedSiteId('ALL');
                setSelectedWarehouseId('ALL');
                setIsOpen(false);
              }}
              className={`px-3 py-2 rounded-lg flex items-center justify-between cursor-pointer transition-all border ${
                selectedSiteId === 'ALL'
                  ? 'bg-blue-50 border-blue-300 text-blue-900 font-semibold shadow-2xs'
                  : 'bg-white border-transparent hover:border-slate-200 hover:bg-slate-50 text-slate-800'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`p-1.5 rounded-md flex-shrink-0 ${
                    selectedSiteId === 'ALL'
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  <Globe className="w-4 h-4" />
                </div>
                <div className="truncate">
                  <div className="font-bold text-xs text-slate-900">All Sites</div>
                  <div className="text-[10px] text-slate-400 font-normal">Global View</div>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-mono font-medium border border-slate-200">
                  {totalWarehousesCount} WH
                </span>
                {selectedSiteId === 'ALL' ? (
                  <Check className="w-4 h-4 text-blue-600" />
                ) : (
                  <div className="w-4" />
                )}
              </div>
            </div>

            <div className="pt-2 pb-1 px-1 flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              <span>Plant Sites ({filteredSites.length})</span>
            </div>

            {filteredSites.length === 0 ? (
              <div className="py-4 text-center text-slate-400 text-xs">
                No sites found matching "{searchQuery}"
              </div>
            ) : (
              filteredSites.map((site) => {
                const isSelected = selectedSiteId === site.id;
                const whCount = site.warehouses?.length || 0;

                return (
                  <div
                    key={site.id}
                    onClick={() => {
                      setSelectedSiteId(site.id);
                      setSelectedWarehouseId('ALL');
                      setIsOpen(false);
                    }}
                    className={`px-3 py-2 rounded-lg flex items-center justify-between cursor-pointer transition-all border ${
                      isSelected
                        ? 'bg-blue-50/90 border-blue-300 text-blue-950 font-semibold shadow-2xs'
                        : 'bg-white border-slate-200/80 hover:border-slate-300 hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    {/* Left: Site Code badge + Plant Site Name */}
                    <div className="flex items-center gap-2 min-w-0 pr-2">
                      <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 flex-shrink-0">
                        {site.code}
                      </span>
                      {Boolean(site.is_global || site.isGlobal) && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-100 text-amber-800 border border-amber-300 flex-shrink-0 flex items-center gap-0.5">
                          <span>ðŸ‘‘</span>
                          <span>GLOBAL</span>
                        </span>
                      )}
                      <span className="font-semibold text-xs text-slate-900 truncate">
                        {site.name}
                      </span>
                    </div>

                    {/* Right: Warehouse Quantity badge & Checkmark */}
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className="text-[10px] px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-mono font-medium border border-blue-200">
                        {whCount} WH
                      </span>
                      {isSelected ? (
                        <Check className="w-4 h-4 text-blue-600" />
                      ) : (
                        <div className="w-4" />
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Dropdown Footer: Shortcut to Sites & Warehouses Master */}
          <div className="px-3 pt-2 mt-1 border-t border-slate-100 flex items-center justify-between">
            <Link
              href="/masters/sites"
              onClick={() => setIsOpen(false)}
              className="text-blue-600 hover:text-blue-800 font-semibold text-[11px] flex items-center gap-1.5 hover:underline"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Manage Sites &amp; Warehouses Master</span>
            </Link>
            <span className="text-[10px] text-slate-400 font-mono">
              ERP Site Switcher
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
