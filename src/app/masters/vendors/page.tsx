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
  Upload,
  Download,
  FileSpreadsheet,
  AlertTriangle,
} from 'lucide-react';

import { useSiteContext } from '@/context/SiteContext';
import { useCurrentUser } from '@/context/UserContext';
import {
  INDIAN_STATES,
  PAYMENT_TERMS_OPTIONS,
  VENDOR_FORM_SCHEMA,
  VENDOR_STATUS_OPTIONS,
  buildAdjustedVendorCsv,
  buildVendorTemplateCsv,
  validateVendorMatrix,
  type ColumnMappingTarget,
  type VendorCsvValidationResult,
  type VendorFormField,
} from '@/lib/vendor-csv';
import {
  parseVendorSpreadsheetBytes,
  type ParsedSpreadsheetFile,
} from '@/lib/vendor-excel';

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
  const { activeSiteId, sites } = useSiteContext();
  const { hasPermission } = useCurrentUser();
  const canBulkCsv = hasPermission('MASTERS_VENDORS', 'canBulkCsvImportExport');
  const canWriteVendor = hasPermission('MASTERS_VENDORS', 'canWrite');
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedState, setSelectedState] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // CSV / Excel Upload & Format Adjustment Modal states
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [parsedSpreadsheet, setParsedSpreadsheet] = useState<ParsedSpreadsheetFile | null>(null);
  const [selectedSheetIndex, setSelectedSheetIndex] = useState<number>(0);
  const [columnMappingOverrides, setColumnMappingOverrides] = useState<
    Record<number, ColumnMappingTarget>
  >({});
  const [rowFieldOverrides, setRowFieldOverrides] = useState<
    Record<number, Partial<Record<VendorFormField, string>>>
  >({});
  const [editingPreviewRow, setEditingPreviewRow] = useState<number | null>(null);
  const [csvValidation, setCsvValidation] = useState<VendorCsvValidationResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSiteId, setImportSiteId] = useState<string>('');
  const [importing, setImporting] = useState(false);
  const [isDraggingCsv, setIsDraggingCsv] = useState(false);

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

  // CSV / Excel Upload, Auto-Adjustment & Format Validation handlers
  const openImportModal = () => {
    setImportFile(null);
    setParsedSpreadsheet(null);
    setSelectedSheetIndex(0);
    setColumnMappingOverrides({});
    setRowFieldOverrides({});
    setEditingPreviewRow(null);
    setCsvValidation(null);
    setImportError(null);
    setImportSiteId(activeSiteId && activeSiteId !== 'ALL' ? activeSiteId : '');
    setIsImportModalOpen(true);
  };

  const closeImportModal = () => {
    setIsImportModalOpen(false);
    setImportFile(null);
    setParsedSpreadsheet(null);
    setSelectedSheetIndex(0);
    setColumnMappingOverrides({});
    setRowFieldOverrides({});
    setEditingPreviewRow(null);
    setCsvValidation(null);
    setImportError(null);
    setIsDraggingCsv(false);
  };

  const recomputeSpreadsheetValidation = (
    parsed: ParsedSpreadsheetFile,
    sheetIdx: number,
    colOverrides: Record<number, ColumnMappingTarget>,
    rowOverrides: Record<number, Partial<Record<VendorFormField, string>>>
  ) => {
    if (parsed.error || parsed.sheets.length === 0) {
      setCsvValidation({
        isFormatValid: false,
        fileError: parsed.error || 'No readable sheet data found.',
        headers: [],
        columnMappings: [],
        matchedColumns: [],
        missingRequiredColumns: VENDOR_FORM_SCHEMA.filter((s) => s.required).map((s) => ({
          field: s.field,
          label: s.label,
        })),
        unknownColumns: [],
        duplicateColumns: [],
        structureAdjustments: parsed.adjustments,
        totalAdjustmentsCount: parsed.adjustments.length,
        rows: [],
        validRowCount: 0,
        invalidRowCount: 0,
      });
      return;
    }

    const activeSheet = parsed.sheets[sheetIdx] || parsed.sheets[0];
    const result = validateVendorMatrix(activeSheet.rows, {
      columnMappingOverrides: colOverrides,
      rowFieldOverrides: rowOverrides,
      initialAdjustments: parsed.adjustments,
    });
    setCsvValidation(result);
  };

  const processSelectedCsvFile = async (file: File) => {
    setImportFile(file);
    setImportError(null);
    setCsvValidation(null);
    setParsedSpreadsheet(null);
    setColumnMappingOverrides({});
    setRowFieldOverrides({});
    setEditingPreviewRow(null);

    const lowerName = file.name.toLowerCase();
    const supportedExt =
      lowerName.endsWith('.csv') ||
      lowerName.endsWith('.xlsx') ||
      lowerName.endsWith('.xls') ||
      lowerName.endsWith('.tsv');
    if (
      !supportedExt &&
      file.type &&
      !file.type.includes('csv') &&
      !file.type.includes('spreadsheet') &&
      !file.type.includes('excel') &&
      !file.type.includes('text')
    ) {
      setCsvValidation({
        isFormatValid: false,
        fileError: `Unsupported file "${file.name}". Please upload an Excel (.xlsx, .xls) or CSV (.csv) file.`,
        headers: [],
        columnMappings: [],
        matchedColumns: [],
        missingRequiredColumns: [],
        unknownColumns: [],
        duplicateColumns: [],
        structureAdjustments: [],
        totalAdjustmentsCount: 0,
        rows: [],
        validRowCount: 0,
        invalidRowCount: 0,
      });
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const parsed = await parseVendorSpreadsheetBytes(buffer, file.name);
      setParsedSpreadsheet(parsed);
      setSelectedSheetIndex(parsed.recommendedSheetIndex);
      recomputeSpreadsheetValidation(parsed, parsed.recommendedSheetIndex, {}, {});
    } catch (err: any) {
      setImportError(err?.message || 'Failed to read the selected Excel/CSV file.');
    }
  };

  const handleSheetSelectionChange = (newSheetIdx: number) => {
    if (!parsedSpreadsheet) return;
    setSelectedSheetIndex(newSheetIdx);
    setColumnMappingOverrides({});
    setRowFieldOverrides({});
    setEditingPreviewRow(null);
    recomputeSpreadsheetValidation(parsedSpreadsheet, newSheetIdx, {}, {});
  };

  const handleColumnMappingChange = (colIdx: number, target: ColumnMappingTarget) => {
    if (!parsedSpreadsheet) return;
    const nextOverrides = { ...columnMappingOverrides, [colIdx]: target };
    setColumnMappingOverrides(nextOverrides);
    recomputeSpreadsheetValidation(
      parsedSpreadsheet,
      selectedSheetIndex,
      nextOverrides,
      rowFieldOverrides
    );
  };

  const handleRowCellAdjust = (
    rowNumber: number,
    field: VendorFormField,
    value: string
  ) => {
    if (!parsedSpreadsheet) return;
    const nextRowOverrides = {
      ...rowFieldOverrides,
      [rowNumber]: {
        ...(rowFieldOverrides[rowNumber] || {}),
        [field]: value,
      },
    };
    setRowFieldOverrides(nextRowOverrides);
    recomputeSpreadsheetValidation(
      parsedSpreadsheet,
      selectedSheetIndex,
      columnMappingOverrides,
      nextRowOverrides
    );
  };

  const handleCsvFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void processSelectedCsvFile(file);
    e.target.value = '';
  };

  const triggerCsvDownload = (csvText: string, filename: string) => {
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadVendorTemplate = () => {
    triggerCsvDownload(buildVendorTemplateCsv(), 'vendor_master_template.csv');
    showNotification('Vendor CSV template downloaded');
  };

  const handleDownloadAdjustedCsv = () => {
    if (!csvValidation || csvValidation.rows.length === 0) return;
    const adjustedCsv = buildAdjustedVendorCsv(csvValidation.rows);
    const baseName = importFile ? importFile.name.replace(/\.[^.]+$/, '') : 'vendors';
    triggerCsvDownload(adjustedCsv, `${baseName}_vendor_form_adjusted.csv`);
    showNotification('Adjusted Vendor Form CSV downloaded');
  };

  const allCsvRowsHaveSite =
    Boolean(csvValidation?.rows.length) &&
    csvValidation!.rows.every((r) => Boolean(r.normalized.site));

  const effectiveImportSiteId =
    importSiteId || (activeSiteId && activeSiteId !== 'ALL' ? activeSiteId : '');

  const handleConfirmVendorImport = async () => {
    if (!csvValidation || !csvValidation.isFormatValid) {
      setImportError('Please upload a CSV whose format fits the Vendor Form before importing.');
      return;
    }

    if (!effectiveImportSiteId && !allCsvRowsHaveSite) {
      setImportError('Please select a Target Site before importing vendors.');
      return;
    }

    setImporting(true);
    setImportError(null);
    try {
      const res = await fetch('/api/v1/vendors/bulk-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          site_id: effectiveImportSiteId || undefined,
          vendors: csvValidation.rows.map((r) => r.normalized),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || 'Vendor CSV import failed');
      }

      showNotification(
        `Imported ${data.importedCount} vendor(s) (${data.createdCount} created, ${data.updatedCount} updated)`
      );
      closeImportModal();
      await fetchVendors();
    } catch (err: any) {
      setImportError(err.message || 'Error importing vendor CSV');
    } finally {
      setImporting(false);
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
            onClick={openImportModal}
            disabled={!canBulkCsv}
            title={canBulkCsv ? 'Upload Vendor CSV or Excel & Adjust to Form' : 'Requires [canBulkCsvImportExport] responsibility'}
            aria-label="Upload Vendor CSV"
            className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-300 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 transition-colors"
          >
            <Upload className="w-4 h-4 text-emerald-600" />
            <span>Upload CSV / Excel</span>
          </button>
          <button
            onClick={openAddModal}
            disabled={!canWriteVendor}
            title={canWriteVendor ? 'Add Indian Vendor' : 'Requires [canWrite] responsibility'}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors"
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
                    {PAYMENT_TERMS_OPTIONS.map((term) => (
                      <option key={term} value={term}>
                        {term}
                      </option>
                    ))}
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

      {/* ========================================================================= */}
      {/* UPLOAD VENDOR CSV / EXCEL & AUTO-ADJUST TO FORM MODAL                     */}
      {/* ========================================================================= */}
      {isImportModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-5xl w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-gradient-to-r from-[#2E3A87] to-[#1E63C4] text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-amber-300" />
                  <span>Upload Vendor Excel / CSV &amp; Format Adjustment</span>
                </h3>
                <p className="text-xs text-blue-100 mt-0.5">
                  Upload .xlsx, .xls, or .csv files — headers, Indian states, PAN, payment terms, currency, and status are automatically adjusted to fit the Vendor Form.
                </p>
              </div>
              <button
                type="button"
                onClick={closeImportModal}
                className="text-white/80 hover:text-white p-1 rounded hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs max-h-[82vh] overflow-y-auto">
              {/* Target Site & Worksheet Selector */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <div>
                    <div className="font-semibold text-slate-800">Target Site for Imported Vendors</div>
                    <div className="text-[11px] text-slate-500">
                      Used when rows do not include a <span className="font-mono">Site</span> column.
                    </div>
                  </div>
                  <select
                    value={importSiteId}
                    onChange={(e) => setImportSiteId(e.target.value)}
                    className="h-8 px-2.5 border border-slate-300 rounded bg-white text-slate-800 font-medium min-w-[200px] focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="">Select Target Site *</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.code})
                      </option>
                    ))}
                  </select>
                </div>

                {parsedSpreadsheet && parsedSpreadsheet.sheets.length > 1 && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg p-3">
                    <div>
                      <div className="font-semibold text-slate-800">Excel Worksheet</div>
                      <div className="text-[11px] text-slate-500">
                        {parsedSpreadsheet.sheets.length} sheets detected; best match selected.
                      </div>
                    </div>
                    <select
                      value={selectedSheetIndex}
                      onChange={(e) => handleSheetSelectionChange(Number(e.target.value))}
                      className="h-8 px-2.5 border border-slate-300 rounded bg-white text-slate-800 font-medium min-w-[180px] focus:ring-1 focus:ring-blue-500"
                    >
                      {parsedSpreadsheet.sheets.map((sheet, idx) => (
                        <option key={`${sheet.name}-${idx}`} value={idx}>
                          {sheet.name} ({sheet.rows.length} rows)
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {importError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-600" />
                  <span>{importError}</span>
                </div>
              )}

              {/* File Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingCsv(true);
                }}
                onDragLeave={() => setIsDraggingCsv(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingCsv(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) void processSelectedCsvFile(dropped);
                }}
                className={`border-2 border-dashed rounded-lg p-5 text-center transition-colors ${
                  isDraggingCsv
                    ? 'border-blue-500 bg-blue-50/60'
                    : 'border-slate-300 hover:border-blue-400 bg-slate-50/50'
                }`}
              >
                <Upload className="w-7 h-7 text-slate-400 mx-auto mb-2" />
                <p className="text-xs text-slate-700 font-semibold mb-1">
                  {importFile
                    ? importFile.name
                    : 'Drag & drop or choose a vendor Excel (.xlsx, .xls) or CSV (.csv) file'}
                </p>
                <p className="text-[11px] text-slate-500 mb-3">
                  Auto-adjusts banner rows, delimiters, column aliases, state codes/abbreviations, GSTIN→PAN/State, payment terms, currency, and status to match the Vendor Form.
                </p>
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls,.tsv"
                  onChange={handleCsvFileChange}
                  className="hidden"
                  id="vendor-csv-file-input"
                />
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <label
                    htmlFor="vendor-csv-file-input"
                    className="px-3.5 py-1.5 bg-white border border-slate-300 rounded text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer shadow-xs"
                  >
                    Browse Excel / CSV File
                  </label>
                  <button
                    type="button"
                    onClick={handleDownloadVendorTemplate}
                    className="text-xs text-blue-600 hover:underline flex items-center gap-1 font-medium"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Sample Vendor CSV</span>
                  </button>
                  {csvValidation && csvValidation.rows.length > 0 && (
                    <button
                      type="button"
                      onClick={handleDownloadAdjustedCsv}
                      className="text-xs text-emerald-700 hover:underline flex items-center gap-1 font-medium"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Adjusted CSV</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Format Check & Auto-Adjustment Summary */}
              {csvValidation && (
                <div className="space-y-3">
                  <div
                    className={`p-3.5 rounded-lg border flex items-start gap-2.5 ${
                      csvValidation.isFormatValid
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-rose-50 border-rose-200 text-rose-900'
                    }`}
                  >
                    {csvValidation.isFormatValid ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 flex-shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-rose-600 mt-0.5 flex-shrink-0" />
                    )}
                    <div className="space-y-1 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold">
                          {csvValidation.isFormatValid
                            ? `Format Fits Vendor Form (${csvValidation.validRowCount} valid row${csvValidation.validRowCount === 1 ? '' : 's'} ready)`
                            : 'Format Mismatch — Review Mapping or Fix Highlighted Cells'}
                        </span>
                        {csvValidation.totalAdjustmentsCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-semibold">
                            {csvValidation.totalAdjustmentsCount} Auto-Adjustment
                            {csvValidation.totalAdjustmentsCount === 1 ? '' : 's'} Applied
                          </span>
                        )}
                      </div>
                      {csvValidation.fileError && (
                        <div className="text-[11px]">{csvValidation.fileError}</div>
                      )}
                      {csvValidation.missingRequiredColumns.length > 0 && (
                        <div className="text-[11px]">
                          Missing required columns:{' '}
                          <span className="font-semibold">
                            {csvValidation.missingRequiredColumns.map((c) => c.label).join(', ')}
                          </span>{' '}
                          (assign from the Column Mapping panel below if present under a different name)
                        </div>
                      )}
                      {csvValidation.duplicateColumns.length > 0 && (
                        <div className="text-[11px]">
                          Duplicate mapped columns:{' '}
                          <span className="font-semibold">
                            {csvValidation.duplicateColumns.map((d) => d.headers.join(' / ')).join('; ')}
                          </span>
                        </div>
                      )}
                      {csvValidation.invalidRowCount > 0 && (
                        <div className="text-[11px]">
                          {csvValidation.invalidRowCount} of {csvValidation.rows.length} row(s) still need adjustments (click Edit or adjust directly in the table below).
                        </div>
                      )}
                      {csvValidation.structureAdjustments.length > 0 && (
                        <ul className="list-disc list-inside text-[11px] text-slate-700 pt-1 space-y-0.5">
                          {csvValidation.structureAdjustments.map((note, idx) => (
                            <li key={idx}>{note}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  {/* Interactive Column Mapping Adjustment */}
                  {csvValidation.columnMappings.length > 0 && (
                    <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/70 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-slate-700">
                          Excel Column → Vendor Form Field Mapping (adjust if needed)
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {csvValidation.matchedColumns.length} mapped • {csvValidation.unknownColumns.length} ignored
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                        {csvValidation.columnMappings.map((col) => (
                          <div
                            key={col.index}
                            className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded px-2 py-1.5"
                          >
                            <span
                              className="text-[11px] font-medium text-slate-700 truncate max-w-[120px]"
                              title={col.header}
                            >
                              {col.header}
                            </span>
                            <select
                              value={col.target}
                              onChange={(e) =>
                                handleColumnMappingChange(
                                  col.index,
                                  e.target.value as ColumnMappingTarget
                                )
                              }
                              aria-label={`Map column ${col.header}`}
                              className={`h-6 px-1.5 border rounded text-[11px] max-w-[155px] ${
                                col.target === 'IGNORE'
                                  ? 'border-slate-200 text-slate-500 bg-slate-50'
                                  : 'border-blue-300 text-blue-900 bg-blue-50/50 font-medium'
                              }`}
                            >
                              <option value="IGNORE">-- Ignore Column --</option>
                              {VENDOR_FORM_SCHEMA.map((spec) => (
                                <option key={spec.field} value={spec.field}>
                                  {spec.label}
                                  {spec.required ? ' *' : ''}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Row-by-Row Validation & Inline Adjustment Table */}
                  {csvValidation.rows.length > 0 && (
                    <div className="border border-slate-200 rounded-lg overflow-hidden">
                      <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 flex items-center justify-between text-[11px] font-semibold text-slate-700">
                        <span>
                          Adjusted Vendor Preview ({csvValidation.validRowCount} valid /{' '}
                          {csvValidation.invalidRowCount} invalid)
                        </span>
                        <span className="text-slate-500 font-normal">
                          Showing {csvValidation.rows.length} row(s)
                        </span>
                      </div>
                      <div className="overflow-x-auto max-h-64">
                        <table className="w-full text-left border-collapse text-[11px]">
                          <thead className="bg-slate-100 text-slate-600 sticky top-0 z-10">
                            <tr>
                              <th className="p-2 border-r border-slate-200">Row</th>
                              <th className="p-2 border-r border-slate-200">Check</th>
                              <th className="p-2 border-r border-slate-200">Code</th>
                              <th className="p-2 border-r border-slate-200">Legal Name</th>
                              <th className="p-2 border-r border-slate-200">GSTIN / PAN</th>
                              <th className="p-2 border-r border-slate-200">State</th>
                              <th className="p-2 border-r border-slate-200">Payment Terms</th>
                              <th className="p-2 border-r border-slate-200">Adjustments &amp; Format Issues</th>
                              <th className="p-2 text-center">Fix</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {csvValidation.rows.map((row) => {
                              const isInlineEditing =
                                editingPreviewRow === row.rowNumber || !row.isValid;
                              return (
                                <tr
                                  key={row.rowNumber}
                                  className={row.isValid ? 'hover:bg-slate-50' : 'bg-rose-50/60'}
                                >
                                  <td className="p-2 border-r border-slate-100 font-mono text-slate-500">
                                    #{row.rowNumber}
                                  </td>
                                  <td className="p-2 border-r border-slate-100">
                                    <span
                                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                                        row.isValid
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : 'bg-rose-100 text-rose-800'
                                      }`}
                                    >
                                      {row.isValid ? 'Fits Form' : 'Invalid'}
                                    </span>
                                  </td>
                                  <td className="p-2 border-r border-slate-100 font-mono">
                                    {isInlineEditing ? (
                                      <input
                                        type="text"
                                        value={
                                          rowFieldOverrides[row.rowNumber]?.code ??
                                          row.normalized.code
                                        }
                                        placeholder="Auto"
                                        onChange={(e) =>
                                          handleRowCellAdjust(
                                            row.rowNumber,
                                            'code',
                                            e.target.value
                                          )
                                        }
                                        className="w-24 h-6 px-1.5 border border-slate-300 rounded font-mono uppercase bg-white text-[11px]"
                                      />
                                    ) : (
                                      row.normalized.code || (
                                        <span className="text-slate-400">Auto</span>
                                      )
                                    )}
                                  </td>
                                  <td className="p-2 border-r border-slate-100 font-medium text-slate-900">
                                    {isInlineEditing ? (
                                      <input
                                        type="text"
                                        value={
                                          rowFieldOverrides[row.rowNumber]?.name ??
                                          row.normalized.name
                                        }
                                        placeholder="Legal Company Name *"
                                        onChange={(e) =>
                                          handleRowCellAdjust(
                                            row.rowNumber,
                                            'name',
                                            e.target.value
                                          )
                                        }
                                        className="w-40 h-6 px-1.5 border border-slate-300 rounded bg-white text-[11px]"
                                      />
                                    ) : (
                                      row.normalized.name || (
                                        <span className="text-rose-500">Missing</span>
                                      )
                                    )}
                                  </td>
                                  <td className="p-2 border-r border-slate-100 font-mono">
                                    {isInlineEditing ? (
                                      <div className="space-y-1">
                                        <input
                                          type="text"
                                          maxLength={15}
                                          value={
                                            rowFieldOverrides[row.rowNumber]?.gstin ??
                                            row.normalized.gstin
                                          }
                                          placeholder="15-digit GSTIN"
                                          onChange={(e) =>
                                            handleRowCellAdjust(
                                              row.rowNumber,
                                              'gstin',
                                              e.target.value
                                            )
                                          }
                                          className="w-32 h-6 px-1.5 border border-slate-300 rounded font-mono uppercase bg-white text-[10px]"
                                        />
                                        <input
                                          type="text"
                                          maxLength={10}
                                          value={
                                            rowFieldOverrides[row.rowNumber]?.pan ??
                                            row.normalized.pan
                                          }
                                          placeholder="10-char PAN"
                                          onChange={(e) =>
                                            handleRowCellAdjust(
                                              row.rowNumber,
                                              'pan',
                                              e.target.value
                                            )
                                          }
                                          className="w-32 h-6 px-1.5 border border-slate-300 rounded font-mono uppercase bg-white text-[10px]"
                                        />
                                      </div>
                                    ) : (
                                      <>
                                        <div>{row.normalized.gstin || '-'}</div>
                                        {row.normalized.pan && (
                                          <div className="text-[10px] text-slate-500">
                                            {row.normalized.pan}
                                          </div>
                                        )}
                                      </>
                                    )}
                                  </td>
                                  <td className="p-2 border-r border-slate-100">
                                    {isInlineEditing ? (
                                      <select
                                        value={
                                          INDIAN_STATES.some(
                                            (s) => s.name === row.normalized.state
                                          )
                                            ? row.normalized.state
                                            : ''
                                        }
                                        onChange={(e) =>
                                          handleRowCellAdjust(
                                            row.rowNumber,
                                            'state',
                                            e.target.value
                                          )
                                        }
                                        className="h-6 px-1.5 border border-slate-300 rounded bg-white text-[11px] max-w-[130px]"
                                      >
                                        <option value="">Select State *</option>
                                        {INDIAN_STATES.map((s) => (
                                          <option key={s.code} value={s.name}>
                                            {s.name} ({s.code})
                                          </option>
                                        ))}
                                      </select>
                                    ) : (
                                      row.normalized.state || (
                                        <span className="text-rose-500">Missing</span>
                                      )
                                    )}
                                  </td>
                                  <td className="p-2 border-r border-slate-100">
                                    {isInlineEditing ? (
                                      <div className="space-y-1">
                                        <select
                                          value={
                                            (PAYMENT_TERMS_OPTIONS as readonly string[]).includes(
                                              row.normalized.payment_terms
                                            )
                                              ? row.normalized.payment_terms
                                              : ''
                                          }
                                          onChange={(e) =>
                                            handleRowCellAdjust(
                                              row.rowNumber,
                                              'payment_terms',
                                              e.target.value
                                            )
                                          }
                                          className="h-6 px-1.5 border border-slate-300 rounded bg-white text-[11px]"
                                        >
                                          <option value="">Payment Terms</option>
                                          {PAYMENT_TERMS_OPTIONS.map((term) => (
                                            <option key={term} value={term}>
                                              {term}
                                            </option>
                                          ))}
                                        </select>
                                        <select
                                          value={row.normalized.status}
                                          onChange={(e) =>
                                            handleRowCellAdjust(
                                              row.rowNumber,
                                              'status',
                                              e.target.value
                                            )
                                          }
                                          className="h-6 px-1.5 border border-slate-300 rounded bg-white text-[10px] block"
                                        >
                                          {VENDOR_STATUS_OPTIONS.map((st) => (
                                            <option key={st} value={st}>
                                              {st}
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                    ) : (
                                      row.normalized.payment_terms
                                    )}
                                  </td>
                                  <td className="p-2 border-r border-slate-100">
                                    {row.errors.length > 0 && (
                                      <ul className="list-disc list-inside text-rose-700 space-y-0.5 mb-1">
                                        {row.errors.map((errMsg, eIdx) => (
                                          <li key={eIdx}>{errMsg}</li>
                                        ))}
                                      </ul>
                                    )}
                                    {row.adjustments.length > 0 && (
                                      <ul className="list-disc list-inside text-blue-700 space-y-0.5">
                                        {row.adjustments.map((adj, aIdx) => (
                                          <li key={aIdx}>{adj}</li>
                                        ))}
                                      </ul>
                                    )}
                                    {row.errors.length === 0 && row.adjustments.length === 0 && (
                                      <span className="text-emerald-700">Matches Vendor Form</span>
                                    )}
                                  </td>
                                  <td className="p-2 text-center">
                                    {row.isValid && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEditingPreviewRow(
                                            editingPreviewRow === row.rowNumber
                                              ? null
                                              : row.rowNumber
                                          )
                                        }
                                        title={
                                          editingPreviewRow === row.rowNumber
                                            ? 'Done editing row'
                                            : 'Adjust row values'
                                        }
                                        className="p-1 text-slate-500 hover:text-blue-600 rounded hover:bg-slate-100"
                                      >
                                        <Edit2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Modal Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-4 border-t border-slate-200">
                <div className="text-[11px] text-amber-700 font-medium">
                  {csvValidation?.isFormatValid && !effectiveImportSiteId && !allCsvRowsHaveSite
                    ? 'Select a Target Site above (or include a Site column) to enable import.'
                    : ''}
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={closeImportModal}
                    className="px-4 py-2 border border-slate-300 rounded text-slate-700 hover:bg-slate-50 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmVendorImport}
                    disabled={
                      !csvValidation ||
                      !csvValidation.isFormatValid ||
                      importing ||
                      (!effectiveImportSiteId && !allCsvRowsHaveSite)
                    }
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded font-semibold shadow flex items-center gap-1.5"
                  >
                    {importing && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                    <span>
                      Import {csvValidation?.isFormatValid ? `${csvValidation.validRowCount} ` : ''}
                      Vendors
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
