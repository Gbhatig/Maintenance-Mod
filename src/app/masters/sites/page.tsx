'use client';

import React, { useState, useEffect } from 'react';
import DataGrid, { Column } from '@/components/DataGrid';
import {
  Plus,
  Building2,
  AlertTriangle,
  RefreshCw,
  Warehouse as WarehouseIcon,
  CheckCircle2,
  Check,
  Trash2,
  X,
  Layers,
  MapPin,
  ExternalLink,
  Mail,
} from 'lucide-react';
import { useSiteContext } from '@/context/SiteContext';

interface Warehouse {
  id: string;
  name: string;
  type: string;
  createdAt?: string;
}

interface Site {
  id: string;
  code: string;
  name: string;
  address?: string;
  invoice_address?: string;
  delivery_address?: string;
  city?: string;
  state?: string;
  country: string;
  gst_no?: string;
  email_id?: string;
  status: string;
  warehouses?: Warehouse[];
  warehouses_count?: number;
  employees_count?: number;
  machines_count?: number;
}

export default function SitesMasterPage() {
  const {
    selectedSiteId,
    selectedSite,
    selectedWarehouseId,
    setSelectedSiteId,
    setSelectedWarehouseId,
    refetchSites: refetchGlobalSites,
    createWarehouse: createGlobalWarehouse,
  } = useSiteContext();

  const [sites, setSites] = useState<Site[]>([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [loading, setLoading] = useState(false);

  // Form Modal State (Create or Edit Site)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSiteId, setEditingSiteId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    code: '',
    name: '',
    email_id: '',
    address: '',
    invoice_address: '',
    delivery_address: '',
    city: '',
    state: '',
    country: 'IN',
    gst_no: '',
    status: 'ACTIVE',
  });
  const [sameAsInvoice, setSameAsInvoice] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  // Warehouse Management Modal State
  const [isWhModalOpen, setIsWhModalOpen] = useState(false);
  const [activeWhSite, setActiveWhSite] = useState<Site | null>(null);
  const [newWhName, setNewWhName] = useState('');
  const [newWhType, setNewWhType] = useState('FABRICATION');
  const [submittingWh, setSubmittingWh] = useState(false);

  // Delete Error Alert
  const [deleteConflict, setDeleteConflict] = useState<any | null>(null);

  const fetchSites = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/sites?page=${page}&page_size=${pageSize}`);
      const result = await res.json();
      if (res.ok) {
        setSites(result.data || []);
        setTotalRecords(result.meta?.total || 0);
      }
    } catch (err) {
      console.error('Fetch sites error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSites();
  }, [page]);

  const handleOpenCreate = () => {
    setEditingSiteId(null);
    setFormData({
      code: '',
      name: '',
      email_id: '',
      address: '',
      invoice_address: '',
      delivery_address: '',
      city: '',
      state: '',
      country: 'IN',
      gst_no: '',
      status: 'ACTIVE',
    });
    setSameAsInvoice(false);
    setFormErrors({});
    setIsModalOpen(true);
  };

  const handleOpenEdit = (site: Site) => {
    setEditingSiteId(site.id);
    const inv = site.invoice_address || '';
    const del = site.delivery_address || site.address || '';
    setFormData({
      code: site.code,
      name: site.name,
      email_id: site.email_id || '',
      address: site.address || '',
      invoice_address: inv,
      delivery_address: del,
      city: site.city || '',
      state: site.state || '',
      country: site.country || 'IN',
      gst_no: site.gst_no || '',
      status: site.status || 'ACTIVE',
    });
    setSameAsInvoice(inv !== '' && inv === del);
    setFormErrors({});
    setIsModalOpen(true);
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErrors({});
    setSubmitting(true);

    try {
      const isEdit = !!editingSiteId;
      const url = isEdit ? `/api/v1/sites/${editingSiteId}` : '/api/v1/sites';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      const result = await res.json();

      if (!res.ok) {
        if (result.error?.fields) {
          setFormErrors(result.error.fields);
        } else if (result.error?.message) {
          setFormErrors({ general: result.error.message });
        }
        return;
      }

      setIsModalOpen(false);
      await fetchSites();
      await refetchGlobalSites();
    } catch (err: any) {
      setFormErrors({ general: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (site: Site) => {
    setDeleteConflict(null);
    if (!confirm(`Are you sure you want to delete site "${site.name}"?`)) return;

    try {
      const res = await fetch(`/api/v1/sites/${site.id}`, {
        method: 'DELETE',
      });

      if (res.status === 409) {
        const result = await res.json();
        setDeleteConflict({
          siteName: site.name,
          message: result.error?.message,
          dependents: result.error?.dependents,
        });
        return;
      }

      await fetchSites();
      await refetchGlobalSites();
      if (selectedSiteId === site.id) {
        setSelectedSiteId('ALL');
      }
    } catch (err) {
      console.error('Delete site error:', err);
    }
  };

  // Open Warehouse Management Modal for a Site
  const handleOpenWarehouseModal = (site: Site) => {
    setActiveWhSite(site);
    setNewWhName('');
    setNewWhType('FABRICATION');
    setIsWhModalOpen(true);
  };

  // Create Warehouse inside modal
  const handleCreateWarehouseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWhSite || !newWhName.trim()) return;
    setSubmittingWh(true);
    const ok = await createGlobalWarehouse(activeWhSite.id, newWhName.trim(), newWhType);
    setSubmittingWh(false);
    if (ok) {
      setNewWhName('');
      await fetchSites();
      // Update local activeWhSite warehouses
      const updatedSiteRes = await fetch(`/api/v1/sites?page_size=100`);
      if (updatedSiteRes.ok) {
        const d = await updatedSiteRes.json();
        const refreshed = d.data.find((s: any) => s.id === activeWhSite.id);
        if (refreshed) setActiveWhSite(refreshed);
      }
    }
  };

  // Delete Warehouse
  const handleDeleteWarehouse = async (warehouseId: string) => {
    if (!confirm('Are you sure you want to delete this warehouse?')) return;
    try {
      const res = await fetch(`/api/v1/warehouses/${warehouseId}`, { method: 'DELETE' });
      if (res.ok) {
        await fetchSites();
        await refetchGlobalSites();
        if (activeWhSite) {
          setActiveWhSite({
            ...activeWhSite,
            warehouses: activeWhSite.warehouses?.filter((w) => w.id !== warehouseId) || [],
            warehouses_count: Math.max(0, (activeWhSite.warehouses_count || 1) - 1),
          });
        }
      }
    } catch (err) {
      console.error('Delete warehouse error:', err);
    }
  };

  const columns: Column<Site>[] = [
    {
      key: 'code',
      header: 'Site Code',
      render: (r) => <span className="font-bold font-mono text-[#2E3A87]">{r.code}</span>,
    },
    {
      key: 'name',
      header: 'Site Name',
      render: (r) => {
        const isGlobalActive = selectedSiteId === r.id;
        return (
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-900">{r.name}</span>
              {isGlobalActive && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-300">
                  <CheckCircle2 className="w-3 h-3 text-blue-600" />
                  <span>Active Global Site</span>
                </span>
              )}
            </div>
            {r.city && (
              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                <span>{r.city}, {r.state || r.country}</span>
              </div>
            )}
            {r.email_id && (
              <div className="text-[11px] text-blue-600 flex items-center gap-1 font-mono">
                <Mail className="w-3 h-3 text-blue-500 shrink-0" />
                <span>{r.email_id}</span>
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: 'addresses',
      header: 'Addresses',
      render: (r) => (
        <div className="space-y-1 max-w-xs text-[11px]">
          {r.invoice_address ? (
            <div className="text-slate-600 truncate" title={`Invoice: ${r.invoice_address}`}>
              <span className="font-semibold text-slate-700">Inv:</span> {r.invoice_address}
            </div>
          ) : null}
          {r.delivery_address ? (
            <div className="text-slate-600 truncate" title={`Delivery: ${r.delivery_address}`}>
              <span className="font-semibold text-slate-700">Deliv:</span> {r.delivery_address}
            </div>
          ) : null}
          {!r.invoice_address && !r.delivery_address && r.address && (
            <div className="text-slate-500 truncate" title={r.address}>
              {r.address}
            </div>
          )}
          {!r.invoice_address && !r.delivery_address && !r.address && (
            <span className="text-slate-400 italic">No address specified</span>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <span
          className={`px-2 py-0.5 rounded-[4px] text-[10px] font-bold ${
            r.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
          }`}
        >
          {r.status}
        </span>
      ),
    },
    {
      key: 'warehouses',
      header: 'Warehouses',
      render: (r) => {
        const whList = r.warehouses || [];
        return (
          <button
            type="button"
            onClick={() => handleOpenWarehouseModal(r)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-semibold transition-colors group"
            title="Click to manage warehouses for this site"
          >
            <WarehouseIcon className="w-3.5 h-3.5 text-amber-600 group-hover:scale-110 transition-transform" />
            <span>{whList.length} Warehouses</span>
            <ExternalLink className="w-3 h-3 text-amber-500 opacity-60 group-hover:opacity-100" />
          </button>
        );
      },
    },
    {
      key: 'actions_site',
      header: 'Site Switcher',
      render: (r) => {
        const isGlobalActive = selectedSiteId === r.id;
        return (
          <button
            type="button"
            onClick={() => setSelectedSiteId(isGlobalActive ? 'ALL' : r.id)}
            className={`px-2.5 py-1 rounded text-[11px] font-bold border transition-colors flex items-center gap-1 ${
              isGlobalActive
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
            }`}
          >
            {isGlobalActive ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Selected</span>
              </>
            ) : (
              <span>Choose Site</span>
            )}
          </button>
        );
      },
    },
  ];

  return (
    <div className="p-6 space-y-5 max-w-7xl mx-auto">
      {/* Active Site Scope Banner */}
      <div className="bg-gradient-to-r from-[#2E3A87] to-[#1E63C4] text-white p-4 rounded-lg shadow flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center space-x-3">
          <div className="p-2 bg-white/10 rounded-md">
            <Building2 className="w-5 h-5 text-blue-200" />
          </div>
          <div>
            <div className="text-xs text-blue-200 uppercase tracking-wider font-bold">
              Active Global Site Context:
            </div>
            <div className="text-base font-extrabold flex items-center gap-2">
              <span>{selectedSite ? `${selectedSite.name} (${selectedSite.code})` : 'All Sites (Global View)'}</span>
              {selectedSite && (
                <span className="text-xs font-semibold px-2 py-0.5 bg-emerald-500/30 border border-emerald-400/40 rounded text-emerald-200">
                  {selectedSite.city || 'Active'}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          {selectedSiteId !== 'ALL' && (
            <button
              onClick={() => setSelectedSiteId('ALL')}
              className="px-3 py-1.5 bg-white/10 hover:bg-white/20 border border-white/20 rounded font-semibold text-white transition-colors"
            >
              Reset to All Sites
            </button>
          )}
          <span className="text-[11px] text-blue-100 hidden md:inline">
            Switch site anytime via the top <strong>Site icon</strong> next to Saurav Khari.
          </span>
        </div>
      </div>

      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-[6px] border border-[#E0E3E8] shadow-sm">
        <div className="flex items-center space-x-3">
          <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-[6px] text-[#1E63C4]">
            <Building2 className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#2E3A87]">Sites &amp; Warehouses Master Registry</h1>
            <p className="text-xs text-slate-500">
              Manage plant sites, addresses, location codes, and linked warehouse storage yards
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={() => {
              fetchSites();
              refetchGlobalSites();
            }}
            className="px-3.5 py-2 border border-[#E0E3E8] bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-[4px] flex items-center space-x-1.5 transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Refresh</span>
          </button>
          <button
            onClick={handleOpenCreate}
            className="px-4 py-2 bg-[#2E3A87] hover:bg-[#232d69] text-white text-xs font-bold rounded-[4px] shadow-sm flex items-center space-x-1.5 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>+ NEW SITE</span>
          </button>
        </div>
      </div>

      {deleteConflict && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-[6px] text-red-800 text-xs flex items-start space-x-3 shadow-md">
          <AlertTriangle className="w-5 h-5 text-[#D93025] shrink-0 mt-0.5" />
          <div className="flex-1 space-y-1">
            <h4 className="font-bold text-sm text-[#D93025]">Cannot Delete Site &quot;{deleteConflict.siteName}&quot; (409 Conflict)</h4>
            <p>{deleteConflict.message}</p>
          </div>
          <button onClick={() => setDeleteConflict(null)} className="text-slate-400 hover:text-slate-600 font-bold">✕</button>
        </div>
      )}

      {/* Sites DataGrid */}
      <DataGrid
        columns={columns}
        data={sites}
        totalRecords={totalRecords}
        page={page}
        pageSize={pageSize}
        onPageChange={(p) => setPage(p)}
        onEdit={handleOpenEdit}
        onDelete={handleDelete}
        loading={loading}
      />

      {/* Add / Edit Site Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white border border-[#E0E3E8] rounded-[6px] w-full max-w-xl max-h-[92vh] flex flex-col shadow-2xl p-6 animate-in fade-in duration-200">
            <div className="flex items-center justify-between border-b border-[#E0E3E8] pb-3 shrink-0">
              <h3 className="text-base font-bold text-[#2E3A87]">
                {editingSiteId ? 'Edit Plant Site' : 'Add New Plant Site'}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600 font-bold">✕</button>
            </div>

            {formErrors.general && (
              <div className="p-3 my-2 bg-red-50 border border-red-200 text-red-700 text-xs rounded-[4px] shrink-0">
                {formErrors.general}
              </div>
            )}

            <form onSubmit={handleSaveSubmit} className="space-y-3.5 text-xs overflow-y-auto pr-1 pt-3 flex-1">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Site Name <span className="text-[#D93025]">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Transmission Tower Plant"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] focus:outline-none focus:border-[#1E63C4]"
                />
                {formErrors.name && <p className="text-[#D93025] text-[11px] mt-0.5">{formErrors.name}</p>}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    City <span className="text-[#D93025]">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Adampur"
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] focus:outline-none focus:border-[#1E63C4]"
                  />
                  {formErrors.city && <p className="text-[#D93025] text-[11px] mt-0.5">{formErrors.city}</p>}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    State <span className="text-[#D93025]">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Punjab"
                    value={formData.state}
                    onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] focus:outline-none focus:border-[#1E63C4]"
                  />
                  {formErrors.state && <p className="text-[#D93025] text-[11px] mt-0.5">{formErrors.state}</p>}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email ID</label>
                  <input
                    type="email"
                    placeholder="e.g. plant.site@example.com"
                    value={formData.email_id}
                    onChange={(e) => setFormData({ ...formData, email_id: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] focus:outline-none focus:border-[#1E63C4]"
                  />
                  {formErrors.email_id && <p className="text-[#D93025] text-[11px] mt-0.5">{formErrors.email_id}</p>}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">GST / Tax Number</label>
                  <input
                    type="text"
                    placeholder="e.g. 03ABCDE1234F1Z5"
                    value={formData.gst_no}
                    onChange={(e) => setFormData({ ...formData, gst_no: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] focus:outline-none focus:border-[#1E63C4]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Country Code (ISO-3166)</label>
                  <input
                    type="text"
                    maxLength={2}
                    placeholder="IN"
                    value={formData.country}
                    onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] uppercase font-mono focus:outline-none focus:border-[#1E63C4]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] bg-white focus:outline-none focus:border-[#1E63C4]"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                </div>
              </div>

              {/* Invoice Address */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1 flex items-center justify-between">
                  <span>Invoice Address (Billing Address)</span>
                  <span className="text-[11px] text-slate-400 font-normal">Used on purchase orders &amp; tax invoices</span>
                </label>
                <textarea
                  rows={2}
                  placeholder="Complete billing address with street, unit, PIN code..."
                  value={formData.invoice_address}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFormData((prev) => ({
                      ...prev,
                      invoice_address: val,
                      delivery_address: sameAsInvoice ? val : prev.delivery_address,
                    }));
                  }}
                  className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] focus:outline-none focus:border-[#1E63C4]"
                />
              </div>

              {/* Same as invoice address checkbox */}
              <div className="flex items-center space-x-2 pt-0.5">
                <input
                  type="checkbox"
                  id="sameAsInvoice"
                  checked={sameAsInvoice}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setSameAsInvoice(checked);
                    if (checked) {
                      setFormData((prev) => ({ ...prev, delivery_address: prev.invoice_address }));
                    }
                  }}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <label htmlFor="sameAsInvoice" className="text-xs text-slate-600 cursor-pointer select-none">
                  Delivery address is same as invoice address
                </label>
              </div>

              {/* Delivery Address */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1 flex items-center justify-between">
                  <span>Delivery Address (Shipping / Plant Site Address)</span>
                  <span className="text-[11px] text-slate-400 font-normal">Physical delivery location for incoming goods</span>
                </label>
                <textarea
                  rows={2}
                  placeholder="Physical delivery location, yard / gate no, PIN code..."
                  value={formData.delivery_address}
                  onChange={(e) => {
                    setFormData({ ...formData, delivery_address: e.target.value });
                    if (sameAsInvoice && e.target.value !== formData.invoice_address) {
                      setSameAsInvoice(false);
                    }
                  }}
                  className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] focus:outline-none focus:border-[#1E63C4]"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-[#E0E3E8] shrink-0">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-[#E0E3E8] text-slate-600 hover:bg-slate-100 rounded-[4px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-[#2E3A87] hover:bg-[#232d69] text-white font-bold rounded-[4px]"
                >
                  {submitting ? 'Saving...' : editingSiteId ? 'Update Site' : 'Save Site'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* WAREHOUSE MANAGEMENT MODAL FOR SELECTED SITE                              */}
      {/* ========================================================================= */}
      {isWhModalOpen && activeWhSite && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white border border-[#E0E3E8] rounded-xl w-full max-w-xl shadow-2xl p-6 space-y-4 animate-in fade-in duration-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded bg-amber-50 text-amber-600 border border-amber-200">
                  <WarehouseIcon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Warehouses: {activeWhSite.name}
                  </h3>
                  <p className="text-xs text-slate-500 font-mono">
                    Site Code: {activeWhSite.code} | {activeWhSite.city}, {activeWhSite.state || activeWhSite.country}
                  </p>
                </div>
              </div>
              <button onClick={() => setIsWhModalOpen(false)} className="text-slate-400 hover:text-slate-600 font-bold">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Existing Warehouses List */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center justify-between">
                <span>Existing Warehouses ({(activeWhSite.warehouses || []).length})</span>
                <span className="text-[11px] font-normal text-slate-400">Click to set active warehouse</span>
              </div>

              {(activeWhSite.warehouses || []).length === 0 ? (
                <div className="p-6 text-center border-2 border-dashed border-slate-200 rounded-lg text-slate-400 text-xs">
                  No warehouses created for this site yet. Add your first storage yard or section below.
                </div>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {activeWhSite.warehouses?.map((wh) => {
                    const isSelectedWh = selectedWarehouseId === wh.id;
                    return (
                      <div
                        key={wh.id}
                        className={`p-3 rounded-lg border flex items-center justify-between transition-colors ${
                          isSelectedWh
                            ? 'bg-amber-50/70 border-amber-300 shadow-xs'
                            : 'bg-slate-50 border-slate-200 hover:bg-slate-100/70'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <WarehouseIcon className="w-4 h-4 text-amber-600" />
                          <div>
                            <div className="font-bold text-slate-800 text-xs flex items-center gap-2">
                              <span>{wh.name}</span>
                              <span className="px-1.5 py-0.2 rounded text-[10px] bg-slate-200 text-slate-700 font-mono">
                                {wh.type}
                              </span>
                              {isSelectedWh && (
                                <span className="px-1.5 py-0.2 rounded text-[10px] bg-emerald-100 text-emerald-800 font-bold">
                                  Active WH
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSiteId(activeWhSite.id);
                              setSelectedWarehouseId(isSelectedWh ? 'ALL' : wh.id);
                            }}
                            className={`px-2 py-1 rounded text-[10px] font-bold border transition-colors ${
                              isSelectedWh
                                ? 'bg-amber-600 text-white border-amber-600'
                                : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                            }`}
                          >
                            {isSelectedWh ? 'Active' : 'Set Active'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteWarehouse(wh.id)}
                            className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            title="Delete warehouse"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Add New Warehouse Form */}
            <form onSubmit={handleCreateWarehouseSubmit} className="pt-3 border-t border-slate-200 space-y-3">
              <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 text-blue-600" />
                <span>Add Warehouse to this Site</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <input
                    type="text"
                    required
                    placeholder="Warehouse name (e.g. Galvanizing Yard 1)"
                    value={newWhName}
                    onChange={(e) => setNewWhName(e.target.value)}
                    className="w-full h-8 px-2.5 text-xs border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <select
                    value={newWhType}
                    onChange={(e) => setNewWhType(e.target.value)}
                    className="w-full h-8 px-2 text-xs border border-slate-300 rounded bg-white"
                  >
                    <option value="FABRICATION">Fabrication</option>
                    <option value="GALVANIZING">Galvanizing</option>
                    <option value="FG_YARD">FG Yard</option>
                    <option value="RAW_MATERIAL">Raw Material</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsWhModalOpen(false)}
                  className="px-3.5 py-1.5 border border-slate-300 rounded text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={submittingWh || !newWhName.trim()}
                  className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-bold shadow flex items-center gap-1 disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{submittingWh ? 'Adding...' : 'Add Warehouse'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
