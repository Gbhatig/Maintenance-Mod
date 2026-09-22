'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import {
  Building2,
  Warehouse,
  ChevronDown,
  Check,
  Search,
  Plus,
  Globe,
  ExternalLink,
  X,
} from 'lucide-react';
import { useSiteContext } from '@/context/SiteContext';

export default function SiteSelector() {
  const {
    sites,
    selectedSiteId,
    selectedSite,
    selectedWarehouseId,
    selectedWarehouse,
    setSelectedSiteId,
    setSelectedWarehouseId,
    createWarehouse,
  } = useSiteContext();

  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [newWhSiteId, setNewWhSiteId] = useState<string | null>(null);
  const [newWhName, setNewWhName] = useState('');
  const [newWhType, setNewWhType] = useState('FABRICATION');
  const [savingWh, setSavingWh] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setNewWhSiteId(null);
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

  const handleAddWarehouse = async (e: React.FormEvent, siteId: string) => {
    e.preventDefault();
    if (!newWhName.trim()) return;
    setSavingWh(true);
    const ok = await createWarehouse(siteId, newWhName.trim(), newWhType);
    setSavingWh(false);
    if (ok) {
      setNewWhSiteId(null);
      setNewWhName('');
    }
  };

  const totalWarehousesCount = sites.reduce((acc, s) => acc + (s.warehouses?.length || 0), 0);

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Site Selector Trigger Button (Placed next to Saurav Khari) */}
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
            {selectedSite ? selectedSite.name : 'All Sites'}
          </span>
        </div>

        {/* Connected Warehouse Badge */}
        <div className="hidden lg:flex items-center gap-1 bg-blue-950/60 px-1.5 py-0.5 rounded text-[10px] text-blue-200 border border-blue-400/20 font-mono">
          <Warehouse className="w-3 h-3 text-amber-300" />
          <span>
            {selectedWarehouse
              ? selectedWarehouse.name
              : selectedSite
              ? `${selectedSite.warehouses?.length || 0} WH`
              : `${totalWarehousesCount} WH`}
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

          {/* Site Options List */}
          <div className="max-h-72 overflow-y-auto px-2 py-1 space-y-1">
            {/* Option: All Sites (Global View) */}
            <div
              onClick={() => {
                setSelectedSiteId('ALL');
                setIsOpen(false);
              }}
              className={`p-2 rounded-md flex items-center justify-between cursor-pointer transition-colors ${
                selectedSiteId === 'ALL'
                  ? 'bg-blue-50 border border-blue-200 text-blue-900 font-semibold'
                  : 'hover:bg-slate-50 text-slate-700'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded bg-slate-100 text-slate-600">
                  <Globe className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold">All Sites (Global View)</div>
                  <div className="text-[11px] text-slate-500 font-normal">
                    Aggregate view across all plant locations
                  </div>
                </div>
              </div>
              {selectedSiteId === 'ALL' && <Check className="w-4 h-4 text-blue-600" />}
            </div>

            <div className="border-t border-slate-100 my-1 px-1 pt-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Plant Sites &amp; Linked Warehouses ({filteredSites.length})
            </div>

            {filteredSites.length === 0 ? (
              <div className="p-4 text-center text-slate-400 text-xs">
                No sites found matching "{searchQuery}"
              </div>
            ) : (
              filteredSites.map((site) => {
                const isSelected = selectedSiteId === site.id;
                const warehouses = site.warehouses || [];

                return (
                  <div
                    key={site.id}
                    className={`rounded-md border p-2 transition-colors ${
                      isSelected
                        ? 'bg-blue-50/70 border-blue-300'
                        : 'bg-white border-slate-150 hover:bg-slate-50'
                    }`}
                  >
                    {/* Site Header Row */}
                    <div
                      onClick={() => {
                        setSelectedSiteId(site.id);
                        setIsOpen(false);
                      }}
                      className="flex items-center justify-between cursor-pointer group"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                          {site.code}
                        </span>
                        <div>
                          <div className="font-bold text-slate-900 group-hover:text-blue-600 transition-colors">
                            {site.name}
                          </div>
                          <div className="text-[10px] text-slate-500 font-normal">
                            {site.city ? `${site.city}, ` : ''}{site.state || site.country}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono">
                          {warehouses.length} WH
                        </span>
                        {isSelected && <Check className="w-4 h-4 text-blue-600" />}
                      </div>
                    </div>

                    {/* Linked Warehouses Section under each Site */}
                    <div className="mt-2 pt-2 border-t border-slate-100 pl-3 space-y-1">
                      <div className="flex items-center justify-between text-[10px] text-slate-400 font-semibold">
                        <span className="flex items-center gap-1">
                          <Warehouse className="w-3 h-3 text-amber-500" />
                          <span>Warehouses:</span>
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setNewWhSiteId(newWhSiteId === site.id ? null : site.id);
                          }}
                          className="text-blue-600 hover:underline flex items-center gap-0.5 text-[10px] font-bold"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add WH</span>
                        </button>
                      </div>

                      {/* Warehouses list */}
                      {warehouses.length === 0 ? (
                        <div className="text-[10px] text-slate-400 italic">
                          No warehouses assigned to this site
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {warehouses.map((wh) => {
                            const isWhSelected = isSelected && selectedWarehouseId === wh.id;
                            return (
                              <button
                                key={wh.id}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedSiteId(site.id);
                                  setSelectedWarehouseId(wh.id);
                                  setIsOpen(false);
                                }}
                                className={`px-2 py-0.5 rounded text-[10px] font-medium border flex items-center gap-1 transition-colors ${
                                  isWhSelected
                                    ? 'bg-amber-100 border-amber-400 text-amber-900 font-bold'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                <Warehouse className="w-2.5 h-2.5 text-amber-600" />
                                <span>{wh.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* Inline Add Warehouse Form */}
                      {newWhSiteId === site.id && (
                        <form
                          onSubmit={(e) => handleAddWarehouse(e, site.id)}
                          className="mt-1.5 p-1.5 bg-slate-50 rounded border border-blue-200 flex items-center gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="text"
                            placeholder="Warehouse name..."
                            value={newWhName}
                            onChange={(e) => setNewWhName(e.target.value)}
                            className="h-6 px-1.5 text-[11px] border border-slate-300 rounded flex-1 focus:outline-none focus:ring-1 focus:ring-blue-500"
                            autoFocus
                          />
                          <select
                            value={newWhType}
                            onChange={(e) => setNewWhType(e.target.value)}
                            className="h-6 px-1 text-[10px] border border-slate-300 rounded bg-white"
                          >
                            <option value="FABRICATION">Fabrication</option>
                            <option value="GALVANIZING">Galvanizing</option>
                            <option value="FG_YARD">FG Yard</option>
                            <option value="RAW_MATERIAL">Raw Material</option>
                            <option value="OTHER">Other</option>
                          </select>
                          <button
                            type="submit"
                            disabled={savingWh || !newWhName.trim()}
                            className="h-6 px-2 bg-blue-600 text-white rounded text-[10px] font-bold hover:bg-blue-700 disabled:opacity-50"
                          >
                            {savingWh ? '...' : 'Save'}
                          </button>
                        </form>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Dropdown Footer: Shortcut to Sites & Warehouses Master */}
          <div className="px-3 pt-2 border-t border-slate-100 flex items-center justify-between">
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
