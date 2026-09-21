'use client';

import React, { useState, useEffect } from 'react';
import {
  RefreshCw,
  Plus,
  Upload,
  Download,
  LayoutGrid,
  MoreVertical,
  Search,
  ArrowUpDown,
  Edit,
  Trash2,
  CheckCircle2,
  Layers,
  Tag,
  Package,
} from 'lucide-react';

interface ItemGroup {
  id: string;
  code: string;
  name: string;
  description?: string;
  items_count?: number;
}

interface Item {
  id: string;
  item_code: string;
  name: string;
  description?: string;
  item_group_id: string;
  item_group: ItemGroup;
  site_id?: string;
  site?: { id: string; name: string; code: string };
  attributes: Record<string, string>;
  unit: string;
  item_type: string;
  purchase_category?: string;
  sale_category?: string;
  created_at: string;
}

export default function ItemsMasterPage() {
  const [activeTab, setActiveTab] = useState<'SITE' | 'ALL'>('SITE');
  const [items, setItems] = useState<Item[]>([]);
  const [itemGroups, setItemGroups] = useState<ItemGroup[]>([]);
  const [sites, setSites] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedGroupFilter, setSelectedGroupFilter] = useState('');
  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([]);

  // Per-column search terms
  const [colSearch, setColSearch] = useState({
    details: '',
    group: '',
    type: '',
    unit: '',
  });

  // Modal State for Add / Edit Item
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemFormData, setItemFormData] = useState({
    item_code: '',
    name: '',
    description: '',
    item_group_id: '',
    site_id: '',
    unit: 'Pcs',
    item_type: 'RAW_MATERIAL',
    purchase_category: '',
    sale_category: '',
    attributesList: [{ key: '', value: '' }],
  });
  const [itemFormErrors, setItemFormErrors] = useState<Record<string, string>>({});
  const [submittingItem, setSubmittingItem] = useState(false);

  // Modal State for Add Item Group
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
  const [groupFormData, setGroupFormData] = useState({ code: '', name: '', description: '' });
  const [groupFormErrors, setGroupFormErrors] = useState<Record<string, string>>({});
  const [submittingGroup, setSubmittingGroup] = useState(false);

  const fetchItemGroups = async () => {
    try {
      const res = await fetch('/api/v1/item-groups');
      if (res.ok) {
        const json = await res.json();
        setItemGroups(json.data || []);
      }
    } catch (err) {
      console.error('Fetch item groups error:', err);
    }
  };

  const fetchSites = async () => {
    try {
      const res = await fetch('/api/v1/sites');
      if (res.ok) {
        const json = await res.json();
        setSites(json.data || []);
      }
    } catch (err) {
      console.error('Fetch sites error:', err);
    }
  };

  const fetchItems = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (activeTab === 'SITE') {
        const transmissionSite = sites.find(
          (s) => s.code === 'STE-0001' || s.name.toLowerCase().includes('transmission')
        );
        if (transmissionSite) {
          params.append('site_id', transmissionSite.id);
        }
      }
      if (selectedGroupFilter) {
        params.append('item_group_id', selectedGroupFilter);
      }
      if (colSearch.details) params.append('q_details', colSearch.details);
      if (colSearch.group) params.append('q_group', colSearch.group);
      if (colSearch.type) params.append('q_type', colSearch.type);
      if (colSearch.unit) params.append('q_unit', colSearch.unit);

      const res = await fetch(`/api/v1/items?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setItems(json.data || []);
      }
    } catch (err) {
      console.error('Fetch items error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItemGroups();
    fetchSites();
  }, []);

  useEffect(() => {
    fetchItems();
  }, [activeTab, selectedGroupFilter, sites]);

  const handleSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    fetchItems();
  };

  const handleOpenCreateItem = () => {
    setEditingItemId(null);
    setItemFormData({
      item_code: '',
      name: '',
      description: '',
      item_group_id: itemGroups[0]?.id || '',
      site_id: sites[0]?.id || '',
      unit: 'Pcs',
      item_type: 'RAW_MATERIAL',
      purchase_category: 'Standard Purchase',
      sale_category: 'Direct Sale',
      attributesList: [
        { key: 'Grade', value: 'IS 2062' },
        { key: 'Dimension', value: '50x50x6 mm' },
      ],
    });
    setItemFormErrors({});
    setIsItemModalOpen(true);
  };

  const handleOpenEditItem = (item: Item) => {
    setEditingItemId(item.id);
    const attrEntries = Object.entries(item.attributes || {}).map(([k, v]) => ({
      key: k,
      value: String(v),
    }));
    setItemFormData({
      item_code: item.item_code,
      name: item.name,
      description: item.description || '',
      item_group_id: item.item_group_id,
      site_id: item.site_id || '',
      unit: item.unit,
      item_type: item.item_type,
      purchase_category: item.purchase_category || '',
      sale_category: item.sale_category || '',
      attributesList: attrEntries.length > 0 ? attrEntries : [{ key: '', value: '' }],
    });
    setItemFormErrors({});
    setIsItemModalOpen(true);
  };

  const handleSaveItemSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setItemFormErrors({});
    setSubmittingItem(true);

    const attributesObj: Record<string, string> = {};
    itemFormData.attributesList.forEach((attr) => {
      if (attr.key.trim() && attr.value.trim()) {
        attributesObj[attr.key.trim()] = attr.value.trim();
      }
    });

    const payload = {
      item_code: itemFormData.item_code,
      name: itemFormData.name,
      description: itemFormData.description,
      item_group_id: itemFormData.item_group_id,
      site_id: itemFormData.site_id || null,
      unit: itemFormData.unit,
      item_type: itemFormData.item_type,
      purchase_category: itemFormData.purchase_category,
      sale_category: itemFormData.sale_category,
      attributes: attributesObj,
    };

    try {
      const isEdit = !!editingItemId;
      const url = isEdit ? `/api/v1/items/${editingItemId}` : '/api/v1/items';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const result = await res.json();

      if (!res.ok) {
        if (result.error?.fields) {
          setItemFormErrors(result.error.fields);
        } else if (result.error?.message) {
          setItemFormErrors({ general: result.error.message });
        }
        return;
      }

      setIsItemModalOpen(false);
      fetchItems();
    } catch (err: any) {
      setItemFormErrors({ general: err.message });
    } finally {
      setSubmittingItem(false);
    }
  };

  const handleDeleteItem = async (item: Item) => {
    if (!confirm(`Are you sure you want to delete item "${item.name}" (${item.item_code})?`)) return;
    try {
      await fetch(`/api/v1/items/${item.id}`, { method: 'DELETE' });
      fetchItems();
    } catch (err) {
      console.error('Delete item error:', err);
    }
  };

  const handleSaveGroupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGroupFormErrors({});
    setSubmittingGroup(true);

    try {
      const res = await fetch('/api/v1/item-groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(groupFormData),
      });

      const result = await res.json();

      if (!res.ok) {
        if (result.error?.fields) {
          setGroupFormErrors(result.error.fields);
        } else if (result.error?.message) {
          setGroupFormErrors({ general: result.error.message });
        }
        return;
      }

      setIsGroupModalOpen(false);
      setGroupFormData({ code: '', name: '', description: '' });
      fetchItemGroups();
    } catch (err: any) {
      setGroupFormErrors({ general: err.message });
    } finally {
      setSubmittingGroup(false);
    }
  };

  const handleSelectAllRows = (checked: boolean) => {
    if (checked) {
      setSelectedRowIds(items.map((i) => i.id));
    } else {
      setSelectedRowIds([]);
    }
  };

  const handleToggleRow = (id: string) => {
    if (selectedRowIds.includes(id)) {
      setSelectedRowIds(selectedRowIds.filter((rowId) => rowId !== id));
    } else {
      setSelectedRowIds([...selectedRowIds, id]);
    }
  };

  return (
    <div className="bg-white min-h-screen">
      {/* Top Header matching reference screen */}
      <div className="border-b border-[#E0E3E8] bg-white px-6 py-3">
        <div className="flex items-center justify-between">
          {/* Title with reload */}
          <div className="flex items-center space-x-2">
            <span className="text-xl font-bold text-slate-500">Item Group</span>
            <span className="text-xl font-light text-slate-400">|</span>
            <span className="text-xl font-bold text-slate-800">Items</span>
            <button
              onClick={fetchItems}
              className="p-1 text-[#1E63C4] hover:bg-blue-50 rounded-full transition-colors ml-1"
              title="Refresh Items"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Action Toolbar */}
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setIsGroupModalOpen(true)}
              className="px-3 py-1.5 border border-[#E0E3E8] hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-[4px] flex items-center space-x-1.5 transition-colors"
            >
              <Layers className="w-3.5 h-3.5 text-[#1E63C4]" />
              <span>+ Item Group</span>
            </button>

            <button
              onClick={handleOpenCreateItem}
              className="px-4 py-1.5 bg-[#2E3A87] hover:bg-[#232d69] text-white text-xs font-bold rounded-[4px] flex items-center space-x-1.5 shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>+ NEW</span>
            </button>

            <div className="h-4 w-[1px] bg-slate-300 mx-1" />

            <button className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-[4px]" title="Export">
              <Download className="w-4 h-4" />
            </button>
            <button className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-[4px]" title="Import">
              <Upload className="w-4 h-4" />
            </button>
            <button className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-[4px]" title="Grid settings">
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-[4px]" title="More actions">
              <MoreVertical className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sub-bar: Tabs & Filter matching reference screen */}
        <div className="flex items-center justify-between mt-3 pt-2">
          {/* Tabs */}
          <div className="flex items-center space-x-6 text-sm">
            <button
              onClick={() => setActiveTab('SITE')}
              className={`pb-2 font-semibold transition-colors relative ${
                activeTab === 'SITE'
                  ? 'text-[#1E63C4] border-b-2 border-[#1E63C4]'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Transmission Tower Items
            </button>

            <button
              onClick={() => setActiveTab('ALL')}
              className={`pb-2 font-semibold transition-colors relative ${
                activeTab === 'ALL'
                  ? 'text-[#1E63C4] border-b-2 border-[#1E63C4]'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              All Items
            </button>
          </div>

          {/* Right: Search item group dropdown & parameter badge */}
          <div className="flex items-center space-x-3 text-xs">
            <select
              value={selectedGroupFilter}
              onChange={(e) => setSelectedGroupFilter(e.target.value)}
              className="px-3 py-1.5 bg-white border border-[#E0E3E8] rounded-[4px] text-slate-700 text-xs focus:outline-none focus:border-[#1E63C4] w-52"
            >
              <option value="">Search item group...</option>
              {itemGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.code})
                </option>
              ))}
            </select>

            <div className="inline-flex items-center space-x-1.5 px-3 py-1 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-full font-semibold text-xs">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>All Parameters are set</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Table Container matching reference screen */}
      <div className="p-6">
        <div className="border border-[#E0E3E8] rounded-[6px] overflow-hidden bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs text-left">
              <thead>
                {/* Header Row */}
                <tr className="bg-[#F8FAFC] border-b border-[#E0E3E8] text-slate-700 font-bold">
                  <th className="px-3 py-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={items.length > 0 && selectedRowIds.length === items.length}
                      onChange={(e) => handleSelectAllRows(e.target.checked)}
                      className="rounded border-slate-300 text-[#1E63C4] focus:ring-0 cursor-pointer"
                    />
                  </th>
                  <th className="px-4 py-3 border-r border-[#E0E3E8]">
                    <div className="flex items-center justify-between">
                      <span>Item Details</span>
                      <div className="flex items-center space-x-1 text-slate-400">
                        <ArrowUpDown className="w-3.5 h-3.5" />
                        <Search className="w-3 h-3" />
                      </div>
                    </div>
                  </th>
                  <th className="px-4 py-3 border-r border-[#E0E3E8]">
                    <div className="flex items-center justify-between">
                      <span>Item Group</span>
                      <div className="flex items-center space-x-1 text-slate-400">
                        <ArrowUpDown className="w-3.5 h-3.5" />
                        <Search className="w-3 h-3" />
                      </div>
                    </div>
                  </th>
                  <th className="px-4 py-3 border-r border-[#E0E3E8]">
                    <div className="flex items-center justify-between">
                      <span>Attributes</span>
                      <div className="flex items-center space-x-1 text-slate-400">
                        <ArrowUpDown className="w-3.5 h-3.5" />
                        <Search className="w-3 h-3" />
                      </div>
                    </div>
                  </th>
                  <th className="px-4 py-3 border-r border-[#E0E3E8]">
                    <div className="flex items-center justify-between">
                      <span>Units</span>
                      <div className="flex items-center space-x-1 text-slate-400">
                        <ArrowUpDown className="w-3.5 h-3.5" />
                        <Search className="w-3 h-3" />
                      </div>
                    </div>
                  </th>
                  <th className="px-4 py-3 border-r border-[#E0E3E8]">
                    <div className="flex items-center justify-between">
                      <span>Item Type</span>
                      <div className="flex items-center space-x-1 text-slate-400">
                        <ArrowUpDown className="w-3.5 h-3.5" />
                        <Search className="w-3 h-3" />
                      </div>
                    </div>
                  </th>
                  <th className="px-4 py-3 border-r border-[#E0E3E8]">
                    <div className="flex items-center justify-between">
                      <span>Purchase Category</span>
                      <Search className="w-3 h-3 text-slate-400" />
                    </div>
                  </th>
                  <th className="px-4 py-3 border-r border-[#E0E3E8]">Sale Category</th>
                  <th className="px-4 py-3 text-center whitespace-nowrap">Actions</th>
                </tr>

                {/* Per-Column Search Inputs Row */}
                <tr className="bg-[#F5F7FB] border-b border-[#E0E3E8]">
                  <td className="p-2"></td>
                  <td className="p-2 border-r border-[#E0E3E8]">
                    <input
                      type="text"
                      placeholder="Filter Item Details..."
                      value={colSearch.details}
                      onChange={(e) => setColSearch({ ...colSearch, details: e.target.value })}
                      onKeyDown={(e) => e.key === 'Enter' && handleSearchSubmit()}
                      className="w-full px-2 py-1 bg-white border border-[#E0E3E8] rounded-[4px] text-xs"
                    />
                  </td>
                  <td className="p-2 border-r border-[#E0E3E8]">
                    <input
                      type="text"
                      placeholder="Filter Item Group..."
                      value={colSearch.group}
                      onChange={(e) => setColSearch({ ...colSearch, group: e.target.value })}
                      onKeyDown={(e) => e.key === 'Enter' && handleSearchSubmit()}
                      className="w-full px-2 py-1 bg-white border border-[#E0E3E8] rounded-[4px] text-xs"
                    />
                  </td>
                  <td className="p-2 border-r border-[#E0E3E8]"></td>
                  <td className="p-2 border-r border-[#E0E3E8]">
                    <input
                      type="text"
                      placeholder="Filter Unit..."
                      value={colSearch.unit}
                      onChange={(e) => setColSearch({ ...colSearch, unit: e.target.value })}
                      onKeyDown={(e) => e.key === 'Enter' && handleSearchSubmit()}
                      className="w-full px-2 py-1 bg-white border border-[#E0E3E8] rounded-[4px] text-xs"
                    />
                  </td>
                  <td className="p-2 border-r border-[#E0E3E8]">
                    <input
                      type="text"
                      placeholder="Filter Type..."
                      value={colSearch.type}
                      onChange={(e) => setColSearch({ ...colSearch, type: e.target.value })}
                      onKeyDown={(e) => e.key === 'Enter' && handleSearchSubmit()}
                      className="w-full px-2 py-1 bg-white border border-[#E0E3E8] rounded-[4px] text-xs"
                    />
                  </td>
                  <td className="p-2 border-r border-[#E0E3E8]"></td>
                  <td className="p-2 border-r border-[#E0E3E8]"></td>
                  <td className="p-2 text-center">
                    <button
                      onClick={() => handleSearchSubmit()}
                      className="px-2 py-1 bg-[#1E63C4] text-white rounded-[4px] text-[11px] font-semibold"
                    >
                      Filter
                    </button>
                  </td>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#E0E3E8]">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="py-16 text-center text-slate-400 italic">
                      Loading Items data...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-20 text-center">
                      <div className="flex flex-col items-center justify-center space-y-3">
                        <div className="w-16 h-16 rounded-full bg-slate-50 flex items-center justify-center border border-slate-200 text-slate-300">
                          <Package className="w-8 h-8" />
                        </div>
                        <p className="text-slate-500 font-semibold text-sm">No items found in this view</p>
                        <p className="text-slate-400 text-xs max-w-sm">
                          Click &quot;+ NEW&quot; to add your first manufactured part, assembly, or raw material item.
                        </p>
                        <button
                          onClick={handleOpenCreateItem}
                          className="px-4 py-2 bg-[#2E3A87] hover:bg-[#232d69] text-white font-bold rounded-[4px] text-xs transition-colors"
                        >
                          + Add First Item
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  items.map((item, idx) => {
                    const isSelected = selectedRowIds.includes(item.id);
                    return (
                      <tr
                        key={item.id}
                        className={`hover:bg-blue-50/40 transition-colors ${
                          isSelected ? 'bg-blue-50/70' : idx % 2 === 1 ? 'bg-[#F9FBFC]' : 'bg-white'
                        }`}
                      >
                        <td className="px-3 py-3 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleRow(item.id)}
                            className="rounded border-slate-300 text-[#1E63C4] focus:ring-0 cursor-pointer"
                          />
                        </td>
                        {/* Item Details */}
                        <td className="px-4 py-3 border-r border-[#E0E3E8]/60">
                          <div className="space-y-0.5">
                            <span className="font-bold text-[#2E3A87]">{item.name}</span>
                            <div className="text-[11px] font-mono text-slate-500">Code: {item.item_code}</div>
                            {item.description && (
                              <div className="text-[11px] text-slate-400 truncate max-w-xs">
                                {item.description}
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Item Group */}
                        <td className="px-4 py-3 border-r border-[#E0E3E8]/60">
                          <span className="font-semibold text-slate-800">{item.item_group?.name}</span>
                          <span className="text-[10px] text-slate-400 block font-mono">
                            {item.item_group?.code}
                          </span>
                        </td>

                        {/* Attributes */}
                        <td className="px-4 py-3 border-r border-[#E0E3E8]/60">
                          <div className="flex flex-wrap gap-1">
                            {Object.entries(item.attributes || {}).map(([key, val]) => (
                              <span
                                key={key}
                                className="px-1.5 py-0.5 bg-slate-100 border border-slate-200 text-slate-700 text-[10px] rounded font-medium"
                              >
                                {key}: <strong>{val}</strong>
                              </span>
                            ))}
                          </div>
                        </td>

                        {/* Units */}
                        <td className="px-4 py-3 border-r border-[#E0E3E8]/60 font-semibold text-slate-700">
                          {item.unit}
                        </td>

                        {/* Item Type */}
                        <td className="px-4 py-3 border-r border-[#E0E3E8]/60">
                          <span className="px-2 py-0.5 bg-blue-50 border border-blue-200 text-[#1E63C4] text-[10px] font-bold rounded">
                            {item.item_type}
                          </span>
                        </td>

                        {/* Purchase Category */}
                        <td className="px-4 py-3 border-r border-[#E0E3E8]/60 text-slate-600">
                          {item.purchase_category || '—'}
                        </td>

                        {/* Sale Category */}
                        <td className="px-4 py-3 border-r border-[#E0E3E8]/60 text-slate-600">
                          {item.sale_category || '—'}
                        </td>

                        {/* Actions */}
                        <td className="px-4 py-3 text-center whitespace-nowrap">
                          <button
                            onClick={() => handleOpenEditItem(item)}
                            className="p-1 text-[#1E63C4] hover:bg-blue-100 rounded transition-colors mr-1.5"
                            title="Edit Item"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteItem(item)}
                            className="p-1 text-[#D93025] hover:bg-red-100 rounded transition-colors"
                            title="Delete Item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Footer Bar */}
          <div className="flex items-center justify-between px-4 py-2.5 bg-[#F5F7FB] border-t border-[#E0E3E8] text-xs text-slate-500 font-medium">
            <div>
              Total Items: <span className="font-bold text-slate-800">{items.length}</span>
              {selectedRowIds.length > 0 && (
                <span className="ml-3 text-[#1E63C4] font-semibold">
                  ({selectedRowIds.length} selected)
                </span>
              )}
            </div>
            <div className="flex items-center space-x-2">
              <span>Scope:</span>
              <strong className="text-slate-700">
                {activeTab === 'SITE' ? 'Transmission Tower Plant' : 'All Enterprise Plants'}
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* Add / Edit Item Modal */}
      {isItemModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white border border-[#E0E3E8] rounded-[6px] w-full max-w-2xl shadow-2xl p-6 space-y-4 my-8 animate-in fade-in duration-200">
            <div className="flex items-center justify-between border-b border-[#E0E3E8] pb-3">
              <h3 className="text-base font-bold text-[#2E3A87]">
                {editingItemId ? 'Edit Item' : 'Add New Item'}
              </h3>
              <button onClick={() => setIsItemModalOpen(false)} className="text-slate-400 hover:text-slate-600 font-bold">
                ✕
              </button>
            </div>

            {itemFormErrors.general && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-[4px]">
                {itemFormErrors.general}
              </div>
            )}

            <form onSubmit={handleSaveItemSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Item Name <span className="text-[#D93025]">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Structural Angle 50x50x5"
                    value={itemFormData.name}
                    onChange={(e) => setItemFormData({ ...itemFormData, name: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] focus:outline-none focus:border-[#1E63C4]"
                  />
                  {itemFormErrors.name && (
                    <p className="text-[#D93025] text-[11px] mt-0.5">{itemFormErrors.name}</p>
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Item Code <span className="text-slate-400 text-[10px]">(Auto-generated if empty)</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. ITM-ANG-001"
                    value={itemFormData.item_code}
                    onChange={(e) => setItemFormData({ ...itemFormData, item_code: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] uppercase font-mono focus:outline-none focus:border-[#1E63C4]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Item Group <span className="text-[#D93025]">*</span>
                  </label>
                  <select
                    value={itemFormData.item_group_id}
                    onChange={(e) => setItemFormData({ ...itemFormData, item_group_id: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] focus:outline-none focus:border-[#1E63C4]"
                  >
                    <option value="">Select Item Group...</option>
                    {itemGroups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} ({g.code})
                      </option>
                    ))}
                  </select>
                  {itemFormErrors.item_group_id && (
                    <p className="text-[#D93025] text-[11px] mt-0.5">{itemFormErrors.item_group_id}</p>
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Target Plant Site</label>
                  <select
                    value={itemFormData.site_id}
                    onChange={(e) => setItemFormData({ ...itemFormData, site_id: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] focus:outline-none focus:border-[#1E63C4]"
                  >
                    <option value="">All Enterprise Sites (Global)</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Unit of Measurement (UOM) <span className="text-[#D93025]">*</span>
                  </label>
                  <select
                    value={itemFormData.unit}
                    onChange={(e) => setItemFormData({ ...itemFormData, unit: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] focus:outline-none focus:border-[#1E63C4]"
                  >
                    <option value="Pcs">Pcs (Pieces)</option>
                    <option value="Kg">Kg (Kilograms)</option>
                    <option value="Ton">Ton (Metric Tons)</option>
                    <option value="Meter">Meter (M)</option>
                    <option value="Set">Set</option>
                    <option value="Litre">Litre</option>
                    <option value="Box">Box</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Item Type <span className="text-[#D93025]">*</span>
                  </label>
                  <select
                    value={itemFormData.item_type}
                    onChange={(e) => setItemFormData({ ...itemFormData, item_type: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] focus:outline-none focus:border-[#1E63C4]"
                  >
                    <option value="RAW_MATERIAL">RAW_MATERIAL</option>
                    <option value="MANUFACTURED">MANUFACTURED</option>
                    <option value="TRADING">TRADING</option>
                    <option value="SERVICE">SERVICE</option>
                    <option value="CONSUMABLE">CONSUMABLE</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Purchase Category</label>
                  <input
                    type="text"
                    placeholder="e.g. Raw Steel"
                    value={itemFormData.purchase_category}
                    onChange={(e) => setItemFormData({ ...itemFormData, purchase_category: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] focus:outline-none focus:border-[#1E63C4]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Sale Category</label>
                <input
                  type="text"
                  placeholder="e.g. Finished Tower Structural Part"
                  value={itemFormData.sale_category}
                  onChange={(e) => setItemFormData({ ...itemFormData, sale_category: e.target.value })}
                  className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] focus:outline-none focus:border-[#1E63C4]"
                />
              </div>

              {/* Attributes (Key-Value pairs) */}
              <div className="p-3 bg-[#F5F7FB] border border-[#E0E3E8] rounded-[6px] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#2E3A87] flex items-center space-x-1">
                    <Tag className="w-3.5 h-3.5 text-[#1E63C4]" />
                    <span>Item Attributes & Specifications</span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setItemFormData({
                        ...itemFormData,
                        attributesList: [...itemFormData.attributesList, { key: '', value: '' }],
                      })
                    }
                    className="text-xs text-[#1E63C4] font-semibold hover:underline"
                  >
                    + Add Attribute
                  </button>
                </div>

                {itemFormData.attributesList.map((attr, idx) => (
                  <div key={idx} className="flex items-center space-x-2">
                    <input
                      type="text"
                      placeholder="Attribute Name (e.g. Grade)"
                      value={attr.key}
                      onChange={(e) => {
                        const updated = [...itemFormData.attributesList];
                        updated[idx].key = e.target.value;
                        setItemFormData({ ...itemFormData, attributesList: updated });
                      }}
                      className="flex-1 px-3 py-1.5 bg-white border border-[#E0E3E8] rounded-[4px] text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Value (e.g. IS 2062)"
                      value={attr.value}
                      onChange={(e) => {
                        const updated = [...itemFormData.attributesList];
                        updated[idx].value = e.target.value;
                        setItemFormData({ ...itemFormData, attributesList: updated });
                      }}
                      className="flex-1 px-3 py-1.5 bg-white border border-[#E0E3E8] rounded-[4px] text-xs"
                    />
                    {itemFormData.attributesList.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const updated = itemFormData.attributesList.filter((_, i) => i !== idx);
                          setItemFormData({ ...itemFormData, attributesList: updated });
                        }}
                        className="p-1.5 text-red-500 hover:bg-red-50 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Item Description / Technical Notes</label>
                <textarea
                  rows={2}
                  placeholder="Detailed item description, engineering specs, or usage..."
                  value={itemFormData.description}
                  onChange={(e) => setItemFormData({ ...itemFormData, description: e.target.value })}
                  className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] focus:outline-none focus:border-[#1E63C4]"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-[#E0E3E8]">
                <button
                  type="button"
                  onClick={() => setIsItemModalOpen(false)}
                  className="px-4 py-2 border border-[#E0E3E8] text-slate-600 hover:bg-slate-100 rounded-[4px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingItem}
                  className="px-5 py-2 bg-[#2E3A87] hover:bg-[#232d69] text-white font-bold rounded-[4px]"
                >
                  {submittingItem ? 'Saving...' : editingItemId ? 'Update Item' : 'Save Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Item Group Modal */}
      {isGroupModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white border border-[#E0E3E8] rounded-[6px] w-full max-w-md shadow-2xl p-6 space-y-4 animate-in fade-in duration-200">
            <div className="flex items-center justify-between border-b border-[#E0E3E8] pb-3">
              <h3 className="text-base font-bold text-[#2E3A87]">Add New Item Group</h3>
              <button onClick={() => setIsGroupModalOpen(false)} className="text-slate-400 hover:text-slate-600 font-bold">
                ✕
              </button>
            </div>

            {groupFormErrors.general && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-[4px]">
                {groupFormErrors.general}
              </div>
            )}

            <form onSubmit={handleSaveGroupSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Item Group Name <span className="text-[#D93025]">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Steel Angles & Sections"
                  value={groupFormData.name}
                  onChange={(e) => setGroupFormData({ ...groupFormData, name: e.target.value })}
                  className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] focus:outline-none focus:border-[#1E63C4]"
                />
                {groupFormErrors.name && (
                  <p className="text-[#D93025] text-[11px] mt-0.5">{groupFormErrors.name}</p>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Group Code (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. GRP-ANG"
                  value={groupFormData.code}
                  onChange={(e) => setGroupFormData({ ...groupFormData, code: e.target.value })}
                  className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] uppercase font-mono focus:outline-none focus:border-[#1E63C4]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  placeholder="Description of items classified in this group..."
                  value={groupFormData.description}
                  onChange={(e) => setGroupFormData({ ...groupFormData, description: e.target.value })}
                  className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] focus:outline-none focus:border-[#1E63C4]"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-[#E0E3E8]">
                <button
                  type="button"
                  onClick={() => setIsGroupModalOpen(false)}
                  className="px-4 py-2 border border-[#E0E3E8] text-slate-600 hover:bg-slate-100 rounded-[4px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingGroup}
                  className="px-5 py-2 bg-[#2E3A87] hover:bg-[#232d69] text-white font-bold rounded-[4px]"
                >
                  {submittingGroup ? 'Saving...' : 'Save Group'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
