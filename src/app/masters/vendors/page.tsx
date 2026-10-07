'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Building2,
  Plus,
  Search,
  RefreshCw,
  Phone,
  Mail,
  MapPin,
  FileText,
  CreditCard,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertCircle,
  X,
  ExternalLink,
  ChevronRight,
  ShieldCheck,
  Building,
} from 'lucide-react';

import { useSiteContext } from '@/context/SiteContext';

const INDIAN_STATES = [
  { code: '27', name: 'Maharashtra' },
  { code: '24', name: 'Gujarat' },
  { code: '07', name: 'Delhi' },
  { code: '29', name: 'Karnataka' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '06', name: 'Haryana' },
  { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '21', name: 'Odisha' },
  { code: '19', name: 'West Bengal' },
  { code: '37', name: 'Andhra Pradesh' },
  { code: '36', name: 'Telangana' },
  { code: '03', name: 'Punjab' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '20', name: 'Jharkhand' },
  { code: '05', name: 'Uttarakhand' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '10', name: 'Bihar' },
  { code: '32', name: 'Kerala' },
  { code: '18', name: 'Assam' },
  { code: '30', name: 'Goa' },
  { code: '01', name: 'Jammu & Kashmir' },
  { code: '04', name: 'Chandigarh' },
];

interface Vendor {
  id: string;
  code: string;
  name: string;
  contactPerson?: string | null;
  email?: string | null;
  phone?: string | null;
  gstin?: string | null;
  pan?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  paymentTerms?: string | null;
  currency: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  _count?: {
    purchaseOrders?: number;
  };
}

export default function VendorsMasterPage() {
  const { activeSiteId } = useSiteContext();
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedState, setSelectedState] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Form inputs
  const [formData, setFormData] = useState({
    code: '',
    name: '',
    contact_person: '',
    email: '',
    phone: '',
    gstin: '',
    pan: '',
    address: '',
    city: '',
    state: '',
    payment_terms: '',
    currency: '',
    status: '',
  });

  // Notifications
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showNotification = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  const fetchVendors = async () => {
    setLoading(true);
    try {
      const url = activeSiteId && activeSiteId !== 'ALL' ? `/api/v1/vendors?site_id=${activeSiteId}` : '/api/v1/vendors';
      const res = await fetch(url);
      if (res.ok) {
        const d = await res.json();
        setVendors(d.data || []);
      }
    } catch (err) {
      console.error('Failed to load vendors', err);
      showNotification('Failed to fetch vendor records', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVendors();
  }, [activeSiteId]);

  const openAddModal = () => {
    setEditingVendor(null);
    setFormData({
      code: '',
      name: '',
      contact_person: '',
      email: '',
      phone: '',
      gstin: '',
      pan: '',
      address: '',
      city: '',
      state: '',
      payment_terms: '',
      currency: '',
      status: '',
    });
    setIsModalOpen(true);
  };

  const openEditModal = (vendor: Vendor) => {
    setEditingVendor(vendor);
    setFormData({
      code: vendor.code,
      name: vendor.name,
      contact_person: vendor.contactPerson || '',
      email: vendor.email || '',
      phone: vendor.phone || '',
      gstin: vendor.gstin || '',
      pan: vendor.pan || '',
      address: vendor.address || '',
      city: vendor.city || '',
      state: vendor.state || 'Maharashtra',
      payment_terms: vendor.paymentTerms || 'Net 30 Days',
      currency: vendor.currency || 'INR',
      status: vendor.status || 'ACTIVE',
    });
    setIsModalOpen(true);
  };

  // Auto-extract PAN from GSTIN if 15 chars (chars 3 to 12)
  const handleGstinChange = (val: string) => {
    const upper = val.toUpperCase().trim();
    let newPan = formData.pan;
    if (upper.length >= 12 && !formData.pan) {
      const panPart = upper.substring(2, 10);
      if (/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(upper.substring(2, 12))) {
        newPan = upper.substring(2, 12);
      }
    }
    setFormData((prev) => ({
      ...prev,
      gstin: upper,
      pan: newPan || prev.pan,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      showNotification('Vendor legal name is required', 'error');
      return;
    }
    if (!formData.state?.trim()) {
      showNotification('State is required for Indian tax compliance', 'error');
      return;
    }
    const targetSite = activeSiteId && activeSiteId !== 'ALL' ? activeSiteId : null;
    if (!targetSite) {
      showNotification('Please select a Site from the top ribbon', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const url = editingVendor ? `/api/v1/vendors/${editingVendor.id}` : '/api/v1/vendors';
      const method = editingVendor ? 'PUT' : 'POST';

      const payload = {
        ...formData,
        site_id: targetSite,
      };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error?.message || 'Operation failed');
      }

      showNotification(
        editingVendor ? 'Vendor updated successfully' : 'Indian Vendor created successfully',
        'success'
      );
      setIsModalOpen(false);
      fetchVendors();
    } catch (err: any) {
      showNotification(err.message || 'Error saving vendor', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`Are you sure you want to deactivate vendor "${name}"?`)) return;

    try {
      const res = await fetch(`/api/v1/vendors/${id}`, { method: 'DELETE' });
      if (res.ok) {
        showNotification(`Vendor "${name}" deactivated`, 'success');
        fetchVendors();
      } else {
        const err = await res.json();
        showNotification(err.error?.message || 'Failed to delete vendor', 'error');
      }
    } catch {
      showNotification('Error contacting server', 'error');
    }
  };

  // Filtered list
  const filteredVendors = vendors.filter((v) => {
    if (selectedState !== 'ALL' && v.state !== selectedState) return false;
    if (selectedStatus !== 'ALL' && v.status !== selectedStatus) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = v.name.toLowerCase().includes(q);
      const matchCode = v.code.toLowerCase().includes(q);
      const matchGstin = v.gstin?.toLowerCase().includes(q);
      const matchPan = v.pan?.toLowerCase().includes(q);
      const matchCity = v.city?.toLowerCase().includes(q);
      if (!matchName && !matchCode && !matchGstin && !matchPan && !matchCity) return false;
    }
    return true;
  });

  return (
    <div className="w-full px-6 py-6 space-y-6">
      {/* Toast Notification */}
      {notification && (
        <div
          className={`fixed top-16 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-lg shadow-xl text-xs font-semibold text-white animate-in slide-in-from-top-2 ${
            notification.type === 'success' ? 'bg-emerald-600' : 'bg-rose-600'
          }`}
        >
          {notification.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4" />
          ) : (
            <AlertCircle className="w-4 h-4" />
          )}
          <span>{notification.message}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 mb-1">
            <Link href="/purchase-orders" className="hover:text-blue-600">
              Procurement & PO
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-800 font-semibold">Vendor Master Registry</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Building className="w-6 h-6 text-blue-600" />
            <span>Approved Vendors & Suppliers (Indian Master)</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Maintain statutory GSTIN, PAN, Registered State, Billing Terms, and Contacts for Purchase Orders.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/purchase-orders"
            className="px-3.5 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 transition-colors"
          >
            <FileText className="w-4 h-4 text-blue-600" />
            <span>Open Purchase Orders</span>
          </Link>
          <button
            onClick={fetchVendors}
            title="Refresh Vendors"
            className="p-2 border border-slate-300 rounded-lg text-slate-600 hover:bg-slate-50 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-blue-600' : ''}`} />
          </button>
          <button
            onClick={openAddModal}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>+ Add Indian Vendor</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Total Registered Vendors</div>
          <div className="text-2xl font-bold text-slate-800 mt-1">{vendors.length}</div>
          <div className="text-[11px] text-emerald-600 mt-0.5">Across Indian Industrial Hubs</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-xs font-medium text-slate-500">GSTIN Registered</div>
          <div className="text-2xl font-bold text-blue-600 mt-1">
            {vendors.filter((v) => v.gstin && v.gstin.trim().length > 0).length}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">15-Digit GST Compliant</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Active Suppliers</div>
          <div className="text-2xl font-bold text-emerald-600 mt-1">
            {vendors.filter((v) => v.status === 'ACTIVE').length}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Available for New POs</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Currency Default</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">INR (₹)</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Indian Statutory Compliance</div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 flex-1 min-w-[280px]">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search vendor name, code, GSTIN, PAN, city..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedState}
            onChange={(e) => setSelectedState(e.target.value)}
            className="h-9 px-3 border border-slate-300 rounded-lg text-xs bg-white text-slate-700 focus:ring-1 focus:ring-blue-500"
          >
            <option value="ALL">All States (India)</option>
            {INDIAN_STATES.map((s) => (
              <option key={s.code} value={s.name}>
                {s.name} ({s.code})
              </option>
            ))}
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="h-9 px-3 border border-slate-300 rounded-lg text-xs bg-white text-slate-700 focus:ring-1 focus:ring-blue-500"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        </div>
      </div>

      {/* Vendors Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="px-4 py-3 border-r border-slate-200">Vendor Code</th>
                <th className="px-4 py-3 border-r border-slate-200">Legal Company Name</th>
                <th className="px-4 py-3 border-r border-slate-200">GSTIN / PAN</th>
                <th className="px-4 py-3 border-r border-slate-200">Location (State / City)</th>
                <th className="px-4 py-3 border-r border-slate-200">Contact Person</th>
                <th className="px-4 py-3 border-r border-slate-200">Payment Terms</th>
                <th className="px-4 py-3 border-r border-slate-200 text-center">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-600" />
                    <span>Loading vendor master directory...</span>
                  </td>
                </tr>
              ) : filteredVendors.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-slate-400">
                    <Building2 className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                    <p className="font-semibold text-slate-600">No vendors found</p>
                    <p className="text-[11px] mt-1">
                      {searchQuery
                        ? 'Try modifying your search or state filter.'
                        : 'Click "+ Add Indian Vendor" to register a supplier for purchase orders.'}
                    </p>
                    <button
                      onClick={openAddModal}
                      className="mt-3 px-4 py-1.5 bg-blue-600 text-white rounded text-xs font-semibold hover:bg-blue-700"
                    >
                      + Register First Vendor
                    </button>
                  </td>
                </tr>
              ) : (
                filteredVendors.map((vendor) => (
                  <tr key={vendor.id} className="hover:bg-blue-50/30 transition-colors">
                    <td className="px-4 py-3 border-r border-slate-100 font-mono font-bold text-blue-600">
                      {vendor.code}
                    </td>
                    <td className="px-4 py-3 border-r border-slate-100">
                      <div className="font-semibold text-slate-900">{vendor.name}</div>
                      {vendor.address && (
                        <div className="text-[11px] text-slate-400 truncate max-w-xs">{vendor.address}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 border-r border-slate-100 font-mono text-[11px]">
                      {vendor.gstin ? (
                        <div className="text-slate-800 font-medium flex items-center gap-1">
                          <span className="text-[9px] px-1 py-0.5 bg-emerald-100 text-emerald-800 rounded font-sans font-bold">
                            GST
                          </span>
                          <span>{vendor.gstin}</span>
                        </div>
                      ) : (
                        <span className="text-slate-400 italic">No GSTIN</span>
                      )}
                      {vendor.pan && (
                        <div className="text-slate-500 text-[10px] mt-0.5">
                          PAN: {vendor.pan}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 border-r border-slate-100">
                      <div className="font-medium text-slate-800">{vendor.state || 'India'}</div>
                      <div className="text-[11px] text-slate-400">{vendor.city || '-'}</div>
                    </td>
                    <td className="px-4 py-3 border-r border-slate-100">
                      <div className="font-medium text-slate-800">{vendor.contactPerson || '-'}</div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                        {vendor.phone && (
                          <span className="flex items-center gap-0.5">
                            <Phone className="w-3 h-3 text-slate-400" /> {vendor.phone}
                          </span>
                        )}
                        {vendor.email && (
                          <span className="flex items-center gap-0.5">
                            <Mail className="w-3 h-3 text-slate-400" /> {vendor.email}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 border-r border-slate-100 font-medium">
                      <span className="px-2 py-0.5 bg-slate-100 border border-slate-200 rounded text-slate-700">
                        {vendor.paymentTerms || 'Net 30 Days'}
                      </span>
                    </td>
                    <td className="px-4 py-3 border-r border-slate-100 text-center">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          vendor.status === 'ACTIVE'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {vendor.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => openEditModal(vendor)}
                          title="Edit Vendor"
                          className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(vendor.id, vendor.name)}
                          title="Deactivate Vendor"
                          className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* ADD / EDIT INDIAN VENDOR MODAL                                            */}
      {/* ========================================================================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-gradient-to-r from-[#2E3A87] to-[#1E63C4] text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-amber-300" />
                  <span>{editingVendor ? 'Edit Vendor Details' : 'Add Indian Vendor / Supplier'}</span>
                </h3>
                <p className="text-xs text-blue-100 mt-0.5">
                  Register supplier with GSTIN, PAN, and Indian statutory compliance for Purchase Orders.
                </p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-white/80 hover:text-white p-1 rounded hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
              {/* Row 1: Legal Name & Code */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="md:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Legal Business / Company Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Tata Steel BSL Ltd, Jindal Steel & Power"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full h-8 px-2.5 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Vendor Code</label>
                  <input
                    type="text"
                    placeholder="Auto (e.g. VND-0001)"
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                    className="w-full h-8 px-2.5 border border-slate-300 rounded font-mono uppercase focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Row 2: Indian Statutory Details (GSTIN, PAN, State) */}
              <div className="bg-amber-50/50 border border-amber-200 rounded-lg p-3 space-y-3">
                <div className="font-bold text-amber-900 flex items-center gap-1.5">
                  <span>🇮🇳</span>
                  <span>Indian Statutory & Tax Compliance</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      GSTIN (15-digit GST)
                    </label>
                    <input
                      type="text"
                      maxLength={15}
                      placeholder="e.g. 27AABCT3518Q1ZV"
                      value={formData.gstin}
                      onChange={(e) => handleGstinChange(e.target.value)}
                      className="w-full h-8 px-2.5 border border-slate-300 rounded font-mono uppercase focus:ring-1 focus:ring-blue-500"
                    />
                    <span className="text-[10px] text-slate-400">2-digit State + 10-char PAN</span>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      PAN (10-character PAN)
                    </label>
                    <input
                      type="text"
                      maxLength={10}
                      placeholder="e.g. AABCT3518Q"
                      value={formData.pan}
                      onChange={(e) => setFormData({ ...formData, pan: e.target.value.toUpperCase() })}
                      className="w-full h-8 px-2.5 border border-slate-300 rounded font-mono uppercase focus:ring-1 focus:ring-blue-500"
                    />
                    <span className="text-[10px] text-slate-400">Permanent Account Number</span>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Registered State <span className="text-rose-500">*</span>
                    </label>
                    <select
                      required
                      value={formData.state}
                      onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                      className="w-full h-8 px-2 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                    >
                      <option value="">Select State *</option>
                      {INDIAN_STATES.map((s) => (
                        <option key={s.code} value={s.name}>
                          {s.name} ({s.code})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Row 3: Address & City */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="md:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">Registered Address / Plant</label>
                  <input
                    type="text"
                    placeholder="Plot No., Industrial Area, MIDC, GIDC, etc."
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    className="w-full h-8 px-2.5 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">City / District</label>
                  <input
                    type="text"
                    placeholder="e.g. Pune, Jamshedpur"
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    className="w-full h-8 px-2.5 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Row 4: Contact Person, Phone, Email */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Primary Contact Person</label>
                  <input
                    type="text"
                    placeholder="e.g. Rajesh Sharma"
                    value={formData.contact_person}
                    onChange={(e) => setFormData({ ...formData, contact_person: e.target.value })}
                    className="w-full h-8 px-2.5 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Phone / Mobile</label>
                  <input
                    type="text"
                    placeholder="e.g. +91 98230 12345"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full h-8 px-2.5 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Email Address</label>
                  <input
                    type="email"
                    placeholder="sales@tatasteel.com"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full h-8 px-2.5 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Row 5: Payment Terms, Currency, Status */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Standard Payment Terms</label>
                  <select
                    value={formData.payment_terms}
                    onChange={(e) => setFormData({ ...formData, payment_terms: e.target.value })}
                    className="w-full h-8 px-2 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="">Select Payment Terms</option>
                    <option value="Net 30 Days">Net 30 Days</option>
                    <option value="Net 15 Days">Net 15 Days</option>
                    <option value="Net 45 Days">Net 45 Days</option>
                    <option value="Net 60 Days">Net 60 Days</option>
                    <option value="Immediate / COD">Immediate / COD</option>
                    <option value="100% Advance">100% Advance</option>
                    <option value="Against Delivery">Against Delivery</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Currency</label>
                  <input
                    type="text"
                    placeholder="e.g. INR"
                    value={formData.currency}
                    onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
                    className="w-full h-8 px-2.5 border border-slate-300 rounded font-medium focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    className="w-full h-8 px-2 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="">Select Status</option>
                    <option value="ACTIVE">Active (Available in PO)</option>
                    <option value="INACTIVE">Inactive (Hidden)</option>
                  </select>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded text-slate-700 hover:bg-slate-50 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded font-semibold shadow flex items-center gap-1.5"
                >
                  {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingVendor ? 'Save Changes' : 'Register Indian Vendor'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
