'use client';

import React, { useState, useEffect } from 'react';
import { X, Upload, Link as LinkIcon, Trash2, Plus, RefreshCw, ChevronLeft } from 'lucide-react';

interface AddItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (createdItems: any[]) => void;
  siteId?: string | null;
}

const COMMON_UNITS = [
  'Pcs',
  'Nos',
  'Kg',
  'Ton',
  'Meter',
  'Ltr',
  'Box',
  'Bundle',
  'Pack',
  'Set',
  'Roll',
  'Pair',
  'Dozen',
  'Gram',
  'Sq.Ft',
  'Sq.M',
  'Cu.M',
  'Drum',
  'Bag',
  'Sheet',
  'Length',
];

export default function AddItemModal({ isOpen, onClose, onSuccess, siteId }: AddItemModalProps) {
  const [mode, setMode] = useState<'single' | 'bulk'>('single');
  const [itemGroups, setItemGroups] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Single Item State (Image 2)
  const [singleForm, setSingleForm] = useState({
    item_code: '',
    name: '',
    short_name: '',
    item_group_id: '',
    item_type: 'RM',
    unit: 'Pcs',
    sku_group_tag: '',
    image_url: '',
  });

  // Bulk Add State (Image 3)
  const [bulkCommon, setBulkCommon] = useState({
    item_group_id: '',
    item_type: 'RM',
    sku_group_tag: '',
  });

  const [bulkRows, setBulkRows] = useState<
    Array<{
      id: string;
      item_code: string;
      name: string;
      short_name: string;
      unit: string;
    }>
  >([
    { id: '1', item_code: '', name: '', short_name: '', unit: 'Pcs' },
    { id: '2', item_code: '', name: '', short_name: '', unit: 'Pcs' },
    { id: '3', item_code: '', name: '', short_name: '', unit: 'Pcs' },
    { id: '4', item_code: '', name: '', short_name: '', unit: 'Pcs' },
  ]);

  const [applyNameToAll, setApplyNameToAll] = useState(false);
  const [applyShortNameToAll, setApplyShortNameToAll] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      fetchItemGroups();
    }
  }, [isOpen, siteId]);

  const fetchItemGroups = async () => {
    try {
      const res = await fetch('/api/v1/item-groups');
      if (res.ok) {
        const json = await res.json();
        const groups = json.data || [];
        setItemGroups(groups);
        if (groups.length > 0) {
          if (!singleForm.item_group_id) {
            setSingleForm((prev) => ({
              ...prev,
              item_group_id: groups[0].id,
              item_type: groups[0].item_type || 'RM',
              unit: groups[0].unit || 'Pcs',
            }));
          }
          if (!bulkCommon.item_group_id) {
            setBulkCommon((prev) => ({
              ...prev,
              item_group_id: groups[0].id,
              item_type: groups[0].item_type || 'RM',
            }));
          }
        }
      }
    } catch (err) {
      console.error('Error fetching item groups:', err);
    }
  };

  if (!isOpen) return null;

  // Single Item Submit
  const handleSingleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleForm.item_code.trim()) {
      setError('Item Code is required');
      return;
    }
    if (!singleForm.name.trim()) {
      setError('Item Name is required');
      return;
    }
    if (!singleForm.item_group_id) {
      setError('Item Group is required');
      return;
    }
    if (!singleForm.unit.trim()) {
      setError('Unit is required');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        item_code: singleForm.item_code.trim(),
        name: singleForm.name.trim(),
        short_name: singleForm.short_name.trim() || null,
        item_group_id: singleForm.item_group_id,
        item_type: singleForm.item_type || 'RM',
        unit: singleForm.unit,
        site_id: siteId || null,
        attributes: singleForm.sku_group_tag ? { sku_group: singleForm.sku_group_tag } : {},
      };

      const res = await fetch('/api/v1/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error?.message || 'Failed to create item');
      }

      onSuccess([json.data]);
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Bulk Submit
  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkCommon.item_group_id) {
      setError('Item Group is required for all items');
      return;
    }

    const validRows = bulkRows.filter((r) => r.item_code.trim() && r.name.trim());
    if (validRows.length === 0) {
      setError('Please fill in at least one item row (Item Code and Item Name)');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const createdItems: any[] = [];
      for (const row of validRows) {
        const payload = {
          item_code: row.item_code.trim(),
          name: row.name.trim(),
          short_name: row.short_name.trim() || null,
          item_group_id: bulkCommon.item_group_id,
          item_type: bulkCommon.item_type || 'RM',
          unit: row.unit || 'Pcs',
          site_id: siteId || null,
          attributes: bulkCommon.sku_group_tag ? { sku_group: bulkCommon.sku_group_tag } : {},
        };

        const res = await fetch('/api/v1/items', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error?.message || `Failed to create item ${row.item_code}`);
        }
        createdItems.push(json.data);
      }

      onSuccess(createdItems);
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Apply to all sync
  const handleBulkNameChange = (val: string, index: number) => {
    setBulkRows((prev) => {
      if (applyNameToAll) {
        return prev.map((r) => ({ ...r, name: val }));
      }
      return prev.map((r, i) => (i === index ? { ...r, name: val } : r));
    });
  };

  const handleBulkShortNameChange = (val: string, index: number) => {
    setBulkRows((prev) => {
      if (applyShortNameToAll) {
        return prev.map((r) => ({ ...r, short_name: val }));
      }
      return prev.map((r, i) => (i === index ? { ...r, short_name: val } : r));
    });
  };

  const handleAddBulkRow = () => {
    setBulkRows((prev) => [
      ...prev,
      {
        id: String(Date.now()),
        item_code: '',
        name: applyNameToAll && prev[0]?.name ? prev[0].name : '',
        short_name: applyShortNameToAll && prev[0]?.short_name ? prev[0].short_name : '',
        unit: 'Pcs',
      },
    ]);
  };

  const handleDeleteBulkRow = (rowId: string) => {
    if (bulkRows.length <= 1) {
      setBulkRows([{ id: '1', item_code: '', name: '', short_name: '', unit: 'Pcs' }]);
      return;
    }
    setBulkRows((prev) => prev.filter((r) => r.id !== rowId));
  };

  return (
    <div className="fixed inset-0 z-[70] overflow-y-auto bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        className={`bg-white rounded-xl shadow-2xl w-full border border-slate-200 overflow-hidden transition-all duration-200 ${
          mode === 'bulk' ? 'max-w-5xl' : 'max-w-3xl'
        }`}
      >
        {/* ========================================================================= */}
        {/* VIEW 1: SINGLE ITEM FORM (Image 2)                                       */}
        {/* ========================================================================= */}
        {mode === 'single' ? (
          <div>
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <h3 className="text-base font-bold text-slate-900">Add New Items</h3>
                <button
                  type="button"
                  onClick={() => setMode('bulk')}
                  className="px-3 py-1 bg-[#0A389C] hover:bg-[#072B7A] text-white rounded text-xs font-semibold shadow-xs transition-colors"
                >
                  Bulk Add
                </button>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-7 h-7 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div className="mx-6 mt-4 p-3 bg-rose-50 border border-rose-200 rounded text-xs text-rose-700">
                {error}
              </div>
            )}

            {/* Form Body */}
            <form onSubmit={handleSingleSubmit} className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                {/* Left Columns (Fields) */}
                <div className="md:col-span-8 space-y-4 text-xs">
                  {/* Item Code * */}
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Item Code *</label>
                    <input
                      type="text"
                      required
                      placeholder=""
                      value={singleForm.item_code}
                      onChange={(e) => setSingleForm({ ...singleForm, item_code: e.target.value })}
                      className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 font-mono"
                    />
                    <span className="text-[11px] text-rose-500 font-medium mt-0.5 block">Required</span>
                  </div>

                  {/* Item Name */}
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Item Name</label>
                    <input
                      type="text"
                      required
                      placeholder=""
                      value={singleForm.name}
                      onChange={(e) => setSingleForm({ ...singleForm, name: e.target.value })}
                      className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                    />
                  </div>

                  {/* Item Short Name */}
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Item Short Name</label>
                    <input
                      type="text"
                      placeholder=""
                      value={singleForm.short_name}
                      onChange={(e) => setSingleForm({ ...singleForm, short_name: e.target.value })}
                      className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                    />
                  </div>

                  {/* Item Group *, Item Type, Unit * */}
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Item Group *</label>
                      <select
                        required
                        value={singleForm.item_group_id}
                        onChange={(e) => {
                          const grp = itemGroups.find((g) => g.id === e.target.value);
                          setSingleForm({
                            ...singleForm,
                            item_group_id: e.target.value,
                            item_type: grp?.item_type || singleForm.item_type,
                            unit: grp?.unit || singleForm.unit,
                          });
                        }}
                        className="w-full h-9 px-2 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 text-xs"
                      >
                        <option value="">Select Group</option>
                        {itemGroups.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                      <span className="text-[11px] text-rose-500 font-medium mt-0.5 block">Required</span>
                    </div>

                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Item Type</label>
                      <input
                        type="text"
                        value={singleForm.item_type}
                        onChange={(e) => setSingleForm({ ...singleForm, item_type: e.target.value })}
                        className="w-full h-9 px-2 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 text-xs bg-slate-50"
                      />
                    </div>

                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Unit *</label>
                      <select
                        required
                        value={singleForm.unit}
                        onChange={(e) => setSingleForm({ ...singleForm, unit: e.target.value })}
                        className="w-full h-9 px-2 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 text-xs"
                      >
                        <option value="">Select Unit</option>
                        {COMMON_UNITS.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                      <span className="text-[11px] text-rose-500 font-medium mt-0.5 block">Required</span>
                    </div>
                  </div>

                  {/* Sku Group Tags */}
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Sku Group Tags</label>
                    <select
                      value={singleForm.sku_group_tag}
                      onChange={(e) => setSingleForm({ ...singleForm, sku_group_tag: e.target.value })}
                      className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 text-xs"
                    >
                      <option value="">Select tag or group</option>
                      <option value="TOWER_PARTS">Tower Parts</option>
                      <option value="FASTENERS">Fasteners</option>
                      <option value="ELECTRICAL">Electrical</option>
                      <option value="STRUCTURAL">Structural</option>
                      <option value="CONSUMABLES">Consumables</option>
                    </select>
                  </div>
                </div>

                {/* Right Column: Upload Box (Image 2) */}
                <div className="md:col-span-4 flex flex-col items-center justify-start pt-2">
                  <div className="w-32 h-28 border-2 border-dashed border-slate-300 rounded-lg flex flex-col items-center justify-center text-slate-400 hover:border-blue-400 hover:text-blue-500 transition-colors cursor-pointer bg-slate-50/50">
                    <Plus className="w-5 h-5 mb-1" />
                    <span className="text-xs font-semibold">Upload</span>
                  </div>

                  <span className="text-xs text-slate-400 font-medium my-3">OR</span>

                  <input
                    type="text"
                    placeholder="Image Url"
                    value={singleForm.image_url}
                    onChange={(e) => setSingleForm({ ...singleForm, image_url: e.target.value })}
                    className="w-36 h-8 px-2.5 border border-slate-300 rounded text-xs text-slate-700 focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Submit Button */}
              <div className="mt-8 border-t border-slate-200 pt-4">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2 bg-[#0A389C] hover:bg-[#072B7A] text-white rounded text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Submit</span>
                </button>
              </div>
            </form>
          </div>
        ) : (
          /* ========================================================================= */
          /* VIEW 2: BULK ADD ITEMS MATRIX (Image 3)                                  */
          /* ========================================================================= */
          <div>
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setMode('single')}
                className="flex items-center gap-1.5 text-base font-bold text-slate-900 hover:text-blue-700 transition-colors"
              >
                <ChevronLeft className="w-5 h-5 stroke-[2.5]" />
                <span>Add New Items</span>
              </button>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMode('single')}
                  className="px-3.5 py-1.5 bg-[#0A389C] hover:bg-[#072B7A] text-white rounded text-xs font-semibold shadow-xs transition-colors"
                >
                  Exit Bulk Action
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-7 h-7 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {error && (
              <div className="mx-6 mt-4 p-3 bg-rose-50 border border-rose-200 rounded text-xs text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleBulkSubmit} className="p-6 space-y-6">
              {/* Common Details Box */}
              <div className="p-4 bg-white border border-slate-200 rounded-lg space-y-3">
                <div>
                  <h4 className="text-xs font-bold text-slate-800">
                    Common Details{' '}
                    <span className="text-slate-400 font-normal">(applied to all items)</span>
                  </h4>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Item Group *</label>
                    <select
                      required
                      value={bulkCommon.item_group_id}
                      onChange={(e) => {
                        const grp = itemGroups.find((g) => g.id === e.target.value);
                        setBulkCommon({
                          ...bulkCommon,
                          item_group_id: e.target.value,
                          item_type: grp?.item_type || bulkCommon.item_type,
                        });
                      }}
                      className="w-full h-8 px-2 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                    >
                      <option value="">Select Group</option>
                      {itemGroups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Item Type</label>
                    <input
                      type="text"
                      value={bulkCommon.item_type}
                      onChange={(e) => setBulkCommon({ ...bulkCommon, item_type: e.target.value })}
                      className="w-full h-8 px-2 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 bg-slate-50"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Actions</label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        className="h-8 px-3 border border-slate-300 rounded hover:bg-slate-50 text-slate-600 font-medium flex items-center gap-1 text-[11px]"
                      >
                        <Upload className="w-3 h-3" />
                        <span>Upload</span>
                      </button>
                      <button
                        type="button"
                        className="h-8 px-3 border border-slate-300 rounded hover:bg-slate-50 text-slate-600 font-medium flex items-center gap-1 text-[11px]"
                      >
                        <LinkIcon className="w-3 h-3" />
                        <span>Link</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Sku Group Tags
                  </label>
                  <select
                    value={bulkCommon.sku_group_tag}
                    onChange={(e) => setBulkCommon({ ...bulkCommon, sku_group_tag: e.target.value })}
                    className="w-full h-8 px-2 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 text-xs"
                  >
                    <option value="">Select tag or group</option>
                    <option value="TOWER_PARTS">Tower Parts</option>
                    <option value="FASTENERS">Fasteners</option>
                    <option value="ELECTRICAL">Electrical</option>
                    <option value="STRUCTURAL">Structural</option>
                    <option value="CONSUMABLES">Consumables</option>
                  </select>
                </div>

                <p className="text-[11px] text-slate-400">
                  Add multiple items by specifying common details above and unique attributes below.
                </p>
              </div>

              {/* Items Table */}
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold select-none">
                      <th className="py-2.5 px-3 w-48">Item Code *</th>
                      <th className="py-2.5 px-3 w-64">
                        <div className="flex items-center justify-between">
                          <span>Item Name</span>
                          <label className="flex items-center gap-1 text-[11px] font-normal text-slate-500 cursor-pointer">
                            <span>Apply to All</span>
                            <input
                              type="checkbox"
                              checked={applyNameToAll}
                              onChange={(e) => setApplyNameToAll(e.target.checked)}
                              className="rounded text-blue-600 focus:ring-blue-500"
                            />
                          </label>
                        </div>
                      </th>
                      <th className="py-2.5 px-3 w-64">
                        <div className="flex items-center justify-between">
                          <span>Item Short Name</span>
                          <label className="flex items-center gap-1 text-[11px] font-normal text-slate-500 cursor-pointer">
                            <span>Apply to All</span>
                            <input
                              type="checkbox"
                              checked={applyShortNameToAll}
                              onChange={(e) => setApplyShortNameToAll(e.target.checked)}
                              className="rounded text-blue-600 focus:ring-blue-500"
                            />
                          </label>
                        </div>
                      </th>
                      <th className="py-2.5 px-3 w-36">Unit</th>
                      <th className="py-2.5 px-3 w-16 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {bulkRows.map((row, idx) => (
                      <tr key={row.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            placeholder=""
                            value={row.item_code}
                            onChange={(e) => {
                              const updated = [...bulkRows];
                              updated[idx].item_code = e.target.value;
                              setBulkRows(updated);
                            }}
                            className="w-full h-8 px-2 border border-slate-300 rounded font-mono focus:ring-1 focus:ring-blue-500 text-xs"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            placeholder=""
                            value={row.name}
                            onChange={(e) => handleBulkNameChange(e.target.value, idx)}
                            className="w-full h-8 px-2 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 text-xs"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            placeholder=""
                            value={row.short_name}
                            onChange={(e) => handleBulkShortNameChange(e.target.value, idx)}
                            className="w-full h-8 px-2 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 text-xs"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <select
                            value={row.unit}
                            onChange={(e) => {
                              const updated = [...bulkRows];
                              updated[idx].unit = e.target.value;
                              setBulkRows(updated);
                            }}
                            className="w-full h-8 px-2 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 text-xs"
                          >
                            {COMMON_UNITS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleDeleteBulkRow(row.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Table Buttons */}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleAddBulkRow}
                  className="px-4 py-2 bg-[#0A389C] hover:bg-[#072B7A] text-white rounded text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Add Row</span>
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2 bg-[#0A389C] hover:bg-[#072B7A] text-white rounded text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Submit</span>
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}