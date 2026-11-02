'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ChevronLeft,
  Calendar,
  ChevronDown,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Package,
} from 'lucide-react';
import { useSiteContext } from '@/context/SiteContext';
import { useUserContext } from '@/context/UserContext';
import SelectItemsModal from '@/components/SelectItemsModal';

interface ItemOption {
  id: string;
  item_code: string;
  name: string;
  unit: string;
  alt_uom?: string | null;
  uom_conversion?: number | null;
  current_stock?: number;
  total_stock?: number;
  site?: { id: string; name: string; code: string } | null;
  site_id?: string | null;
}

interface IndentRow {
  id: string;
  item_id: string;
  item_code: string;
  item_name: string;
  current_stock: number;
  total_stock?: number;
  unit_stock: string;
  qty_alt: string;
  unit_alt: string;
  qty_primary: string;
  unit_primary: string;
  remarks: string;
}

const COMMON_UNITS = [
  'Kg',
  'Pcs',
  'Nos',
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

const getUnitOptions = (currentVal?: string) => {
  if (currentVal && !COMMON_UNITS.includes(currentVal)) {
    return [currentVal, ...COMMON_UNITS];
  }
  return COMMON_UNITS;
};

export default function CreateIndentPage() {
  const router = useRouter();
  const { activeSiteId } = useSiteContext();
  const { currentUser } = useUserContext();

  const [departments, setDepartments] = useState<any[]>([]);
  const [itemsCatalog, setItemsCatalog] = useState<ItemOption[]>([]);
  const [loading, setLoading] = useState(false);

  // Form Fields
  const [indentType, setIndentType] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [department, setDepartment] = useState('');
  const [remarks, setRemarks] = useState('');

  // Rows state
  const [rows, setRows] = useState<IndentRow[]>([
    {
      id: '1',
      item_id: '',
      item_code: '',
      item_name: '',
      current_stock: 0,
      unit_stock: 'Pcs',
      qty_alt: '',
      unit_alt: 'Pcs',
      qty_primary: '',
      unit_primary: 'Pcs',
      remarks: '',
    },
  ]);

  const [addRowsCount, setAddRowsCount] = useState<number>(1);
  const [submitting, setSubmitting] = useState(false);
  const [isSelectModalOpen, setIsSelectModalOpen] = useState(false);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showNotification = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  useEffect(() => {
    async function loadData() {
      try {
        const stockParam = activeSiteId && activeSiteId !== 'ALL' ? `&stock_site_id=${activeSiteId}` : '';
        const [deptRes, itemRes] = await Promise.all([
          fetch('/api/v1/departments'),
          fetch(`/api/v1/items?page_size=1000&all_sites=true&sort_by=item_code&sort_dir=asc${stockParam}`),
        ]);

        if (deptRes.ok) {
          const d = await deptRes.json();
          const deptList = d.data || [];
          setDepartments(deptList);
        }

        if (itemRes.ok) {
          const it = await itemRes.json();
          setItemsCatalog(it.data || []);
        }
      } catch (err) {
        console.error('Error loading indent prerequisites:', err);
      }
    }
    loadData();
  }, [activeSiteId]);

  // Keep existing rows' stock metrics in sync if active site or items catalog updates
  useEffect(() => {
    if (itemsCatalog.length > 0) {
      setRows((prev) =>
        prev.map((r) => {
          if (!r.item_code) return r;
          const matched = itemsCatalog.find((i) => i.item_code === r.item_code);
          if (matched) {
            return {
              ...r,
              current_stock: matched.current_stock ?? 0,
              total_stock: matched.total_stock ?? 0,
            };
          }
          return r;
        })
      );
    }
  }, [itemsCatalog]);

  const handleItemSelect = (rowId: string, itemCode: string) => {
    const selected = itemsCatalog.find((i) => i.item_code === itemCode);
    setRows((prev) =>
      prev.map((r) => {
        if (r.id === rowId) {
          return {
            ...r,
            item_code: itemCode,
            item_id: selected?.id || '',
            item_name: selected ? selected.name : '-',
            current_stock: selected?.current_stock ?? 0,
            total_stock: selected?.total_stock ?? 0,
            unit_stock: selected?.unit || 'Pcs',
            unit_primary: selected?.unit || r.unit_primary || 'Pcs',
            unit_alt: selected?.alt_uom || selected?.unit || r.unit_alt || 'Pcs',
          };
        }
        return r;
      })
    );
  };

  const handleModalSelectItems = (selectedItems: any[]) => {
    if (!selectedItems || selectedItems.length === 0) return;

    setRows((prev) => {
      const filledRows = prev.filter((r) => r.item_code.trim() !== '');
      const existingCodes = new Set(filledRows.map((r) => r.item_code));
      const newlySelected = selectedItems.filter((it) => !existingCodes.has(it.item_code));

      const convertedRows: IndentRow[] = newlySelected.map((it, idx) => ({
        id: `${Date.now()}_${idx}`,
        item_id: it.id,
        item_code: it.item_code,
        item_name: it.name || '-',
        current_stock: it.current_stock ?? it.available_stock ?? 0,
        total_stock: it.total_stock ?? 0,
        unit_stock: it.unit || 'Pcs',
        qty_alt: '',
        unit_alt: it.alt_uom || it.unit || 'Pcs',
        qty_primary: '',
        unit_primary: it.unit || 'Pcs',
        remarks: '',
      }));

      if (filledRows.length === 0) {
        return convertedRows.length > 0 ? convertedRows : prev;
      }
      return [...filledRows, ...convertedRows];
    });
  };

  const handleRowChange = (rowId: string, field: keyof IndentRow, val: string) => {
    setRows((prev) =>
      prev.map((r) => (r.id === rowId ? { ...r, [field]: val } : r))
    );
  };

  const handleDeleteRow = (rowId: string) => {
    if (rows.length === 1) {
      // Reset if last row
      setRows([
        {
          id: '1',
          item_id: '',
          item_code: '',
          item_name: '-',
          current_stock: 0,
          total_stock: 0,
          unit_stock: 'Pcs',
          qty_alt: '',
          unit_alt: 'Pcs',
          qty_primary: '',
          unit_primary: 'Pcs',
          remarks: '',
        },
      ]);
      return;
    }
    setRows((prev) => prev.filter((r) => r.id !== rowId));
  };

  const handleAddNewRows = () => {
    const count = Math.max(1, addRowsCount);
    const newRows: IndentRow[] = Array.from({ length: count }, (_, idx) => ({
      id: `${Date.now()}_${idx}`,
      item_id: '',
      item_code: '',
      item_name: '-',
      current_stock: 0,
      total_stock: 0,
      unit_stock: 'Pcs',
      qty_alt: '',
      unit_alt: 'Pcs',
      qty_primary: '',
      unit_primary: 'Pcs',
      remarks: '',
    }));
    setRows((prev) => [...prev, ...newRows]);
  };

  // Calculations
  const validItemsCount = rows.filter((r) => r.item_code && r.qty_primary).length;
  const totalQtyPrimary = rows.reduce((sum, r) => sum + (Number(r.qty_primary) || 0), 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const targetSite = (activeSiteId && activeSiteId !== 'ALL') ? activeSiteId : null;
    if (!targetSite) {
      showNotification('Please select a Site from the top ribbon', 'error');
      return;
    }

    if (!indentType) {
      showNotification('Please select an Indent Type', 'error');
      return;
    }

    if (!department) {
      showNotification('Please select a Department', 'error');
      return;
    }

    if (!startDate) {
      showNotification('Please select a Start Date', 'error');
      return;
    }

    if (!endDate) {
      showNotification('Please select an Expected Delivery Date', 'error');
      return;
    }

    if (new Date(endDate) < new Date(startDate)) {
      showNotification('Expected Delivery Date cannot be earlier than Start Date', 'error');
      return;
    }

    const filledItems = rows.filter((r) => r.item_code.trim() !== '');
    if (filledItems.length === 0) {
      showNotification('Please select at least one item row', 'error');
      return;
    }

    for (const r of filledItems) {
      const qPrim = Number(r.qty_primary) || 0;
      if (qPrim <= 0) {
        showNotification(`Please enter a valid positive Primary Quantity for item ${r.item_code}`, 'error');
        return;
      }
    }

    setSubmitting(true);
    try {
      const payload = {
        site_id: targetSite,
        indent_type: indentType,
        start_date: startDate,
        end_date: endDate,
        expected_delivery_date: endDate,
        department,
        remarks,
        requested_by: currentUser?.name || 'Admin',
        approved_by: currentUser?.name || 'Admin',
        items: filledItems.map((r) => ({
          item_id: r.item_id || null,
          item_code: r.item_code,
          item_name: r.item_name !== '-' ? r.item_name : 'Standard Item',
          qty_alt: Number(r.qty_alt) || 0,
          qty_primary: Number(r.qty_primary) || 0,
          unit_alt: r.unit_alt || null,
          unit_primary: r.unit_primary || null,
          remarks: r.remarks,
        })),
      };

      const res = await fetch('/api/v1/purchase-indents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error?.message || 'Failed to create indent');
      }

      showNotification('Indent created successfully!');
      setTimeout(() => {
        router.push('/purchase-orders?tab=indents');
      }, 1000);
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-white text-slate-800">
      {/* Toast Notification */}
      {notification && (
        <div
          className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg border text-sm font-medium transition-all ${
            notification.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
              : 'bg-rose-50 border-rose-300 text-rose-800'
          }`}
        >
          {notification.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0" />
          )}
          <span>{notification.message}</span>
        </div>
      )}

      {/* Main Container */}
      <div className="w-full px-6 py-6 space-y-6">
        {/* Back Link & Title (Exact match: < Create Indent) */}
        <div className="flex items-center gap-1.5 text-slate-900">
          <Link
            href="/purchase-orders?tab=indents"
            className="flex items-center text-lg font-bold text-slate-900 hover:text-blue-700 transition-colors"
          >
            <ChevronLeft className="w-6 h-6 stroke-[2.5]" />
            <span className="ml-1">Create Indent</span>
          </Link>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Header Form Row (Exact match to screenshot) */}
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            {/* Type * */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Type <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <select
                  required
                  value={indentType}
                  onChange={(e) => setIndentType(e.target.value)}
                  className="w-full h-10 px-3 pr-8 bg-white border border-slate-300 rounded-[6px] text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer appearance-none shadow-2xs"
                >
                  <option value="">Select Type</option>
                  <option value="Make to Stock">Make to Stock</option>
                  <option value="Job Order">Job Order</option>
                  <option value="Consumables">Consumables</option>
                  <option value="Maintenance / Spares">Maintenance / Spares</option>
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-3 pointer-events-none" />
              </div>
            </div>

            {/* Start Date * */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Start Date <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full h-10 px-3 border border-slate-300 rounded-[6px] text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 shadow-2xs"
                />
              </div>
            </div>

            {/* Expected Delivery Date * */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Expected Delivery Date <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  placeholder="Select expected delivery date"
                  className="w-full h-10 px-3 border border-slate-300 rounded-[6px] text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 shadow-2xs"
                />
              </div>
            </div>

            {/* Department * */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Department <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <select
                  required
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full h-10 px-3 pr-8 bg-white border border-slate-300 rounded-[6px] text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer appearance-none shadow-2xs"
                >
                  <option value="">Select Department</option>
                  {departments.length > 0 ? (
                    departments.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.name}
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="Production">Production</option>
                      <option value="Quality">Quality</option>
                      <option value="Maintenance">Maintenance</option>
                    </>
                  )}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-3 pointer-events-none" />
              </div>
            </div>

            {/* Remarks */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Remarks</label>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder=""
                className="w-full h-10 px-3 border border-slate-300 rounded-[6px] text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 shadow-2xs"
              />
            </div>
          </div>

          {/* Line Items Table (Exact match to screenshot) */}
          <div className="border border-slate-200 rounded-lg overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-white text-slate-700 font-semibold">
                    <th className="py-3 px-4 w-72">
                      <div className="flex items-center justify-between">
                        <span>Item Code</span>
                        <button
                          type="button"
                          onClick={() => setIsSelectModalOpen(true)}
                          className="text-blue-600 hover:text-blue-800 font-medium text-[11px] flex items-center gap-1 cursor-pointer hover:underline"
                        >
                          <span>◆</span> Select
                        </button>
                      </div>
                    </th>
                    <th className="py-3 px-4 w-72">Item Name</th>
                    <th className="py-3 px-4 w-40 min-w-[130px]">Current Stock</th>
                    <th className="py-3 px-4 w-56 min-w-[200px]">Quantity (Primary)</th>
                    <th className="py-3 px-4">Remarks</th>
                    <th className="py-3 px-4 text-center w-20">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {rows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Item Code (Dropdown with Chevron) */}
                      <td className="py-2.5 px-4">
                        <div className="relative">
                          <select
                            value={row.item_code}
                            onChange={(e) => handleItemSelect(row.id, e.target.value)}
                            className="w-full h-9 pl-3 pr-8 bg-slate-50 border border-slate-200 rounded-[6px] text-xs font-medium text-slate-800 hover:border-slate-300 focus:outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 appearance-none cursor-pointer"
                          >
                            <option value="">Select Item Code...</option>
                            {itemsCatalog.map((it) => (
                              <option key={it.id} value={it.item_code}>
                                {it.item_code} - {it.name}{it.site?.name ? ` (${it.site.name})` : ''}
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
                        </div>
                      </td>

                      {/* Item Name (Auto-populated, defaults to '-') */}
                      <td className="py-2.5 px-4">
                        <input
                          type="text"
                          readOnly
                          value={row.item_name}
                          className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-[6px] text-xs text-slate-600 font-medium cursor-default focus:outline-none"
                        />
                      </td>

                      {/* Current Stock */}
                      <td className="py-2.5 px-4">
                        {row.item_code ? (
                          <div
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border text-xs font-mono font-bold ${
                              row.current_stock > 0
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                            title={`Site Stock: ${row.current_stock} ${row.unit_stock || 'Pcs'}${
                              row.total_stock !== undefined && row.total_stock !== row.current_stock
                                ? ` | Total across all sites: ${row.total_stock}`
                                : ''
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full ${
                                row.current_stock > 0 ? 'bg-emerald-500' : 'bg-rose-500'
                              }`}
                            />
                            <span>
                              {row.current_stock} {row.unit_stock || 'Pcs'}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 font-mono text-xs">-</span>
                        )}
                      </td>

                      {/* Quantity (Primary) */}
                      <td className="py-2.5 px-4">
                        <div className="bg-slate-50 border border-slate-200 rounded-[6px] focus-within:bg-white focus-within:ring-1 focus-within:ring-blue-500 focus-within:border-blue-500 transition-all overflow-hidden">
                          <input
                            type="number"
                            step="any"
                            min="0"
                            required
                            onKeyDown={(e) => ['e', 'E', '+', '-'].includes(e.key) && e.preventDefault()}
                            value={row.qty_primary}
                            onChange={(e) => handleRowChange(row.id, 'qty_primary', e.target.value)}
                            placeholder=""
                            className="w-full h-9 px-3 bg-transparent text-xs text-slate-800 focus:outline-none font-mono"
                          />
                        </div>
                      </td>

                      {/* Remarks */}
                      <td className="py-2.5 px-4">
                        <input
                          type="text"
                          value={row.remarks}
                          onChange={(e) => handleRowChange(row.id, 'remarks', e.target.value)}
                          placeholder=""
                          className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-[6px] text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                      </td>

                      {/* Actions: Trash Bin */}
                      <td className="py-2.5 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(row.id)}
                          className="p-1.5 text-blue-600 hover:text-rose-600 hover:bg-slate-100 rounded transition-colors"
                          title="Delete Row"
                        >
                          <Trash2 className="w-4 h-4 stroke-[1.75]" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Table Footer: Total Items, Add New Rows, Totals */}
            <div className="bg-white border-t border-slate-200 px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-3">
                <span className="font-semibold text-slate-800">
                  Total Items : {validItemsCount}
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={addRowsCount}
                    onChange={(e) => setAddRowsCount(parseInt(e.target.value) || 1)}
                    className="w-14 h-8 px-2 text-center border border-slate-300 rounded font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddNewRows}
                    className="text-blue-600 hover:text-blue-800 font-semibold cursor-pointer hover:underline"
                  >
                    Add New Rows
                  </button>
                </div>
              </div>

              {/* Column Summary Totals */}
              <div className="flex items-center gap-12 pr-28 text-slate-600 font-semibold">
                <div className="text-right">
                  <span className="text-[10px] block text-slate-400 font-normal uppercase">Primary Total</span>
                  <span>{totalQtyPrimary > 0 ? totalQtyPrimary : '-'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Submit Button (Deep Blue #003399 / #002277 styling) */}
          <div>
            <button
              type="submit"
              disabled={submitting}
              className="px-8 py-2.5 bg-[#0C38A8] hover:bg-[#092B82] text-white font-bold text-xs rounded-[4px] shadow-sm transition-all cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit'}
            </button>
          </div>
        </form>

        {/* Select Items Catalog Modal */}
        <SelectItemsModal
          isOpen={isSelectModalOpen}
          onClose={() => setIsSelectModalOpen(false)}
          items={itemsCatalog.map((it) => ({
            id: it.id,
            item_code: it.item_code,
            name: it.name,
            unit: it.unit,
            available_stock: it.current_stock,
            site_id: it.site_id,
          }))}
          alreadySelectedIds={rows.map((r) => r.item_id).filter(Boolean)}
          onSelectItems={handleModalSelectItems}
        />
      </div>
    </div>
  );
}
