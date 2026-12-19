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
  ArrowLeft,
  Search,
  Tag,
  Hash,
  Sliders,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Info,
  Edit2,
  FileText,
  Boxes,
  HelpCircle,
  Globe,
} from 'lucide-react';
import { useSiteContext } from '@/context/SiteContext';

interface PreApprovalParamRow {
  id: string;
  request_type: string;
  partner_type: string;
  approval_check: string;
}

interface NomenclatureRuleRow {
  id: string;
  type: string;
  prefix: string;
  warehouse_code: string;
  no_warehouse_code: boolean;
  series: string;
  separator: string;
  order: string[];
}

interface WarehouseDetail {
  id: string;
  site_id?: string;
  siteId?: string;
  name: string;
  code?: string;
  type: string;
  org_role?: string;
  is_stock_holding?: boolean;
  linked_partners?: string[];
  mrn_to_issue?: boolean;
  rack_tracking?: boolean;
  costing_calculation?: boolean;
  bundle_tracking?: boolean;
  enable_rack_selection_inward?: boolean;
  pre_approval_params?: PreApprovalParamRow[];
  item_tags?: { approvedAcr?: string[]; unapprovedAcr?: string[] };
  machine_tags?: string[];
  common_prefix?: string;
  nomenclature?: NomenclatureRuleRow[];
  createdAt?: string;
  updatedAt?: string;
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
  is_global?: boolean;
  isGlobal?: boolean;
  site_type?: string;
  siteType?: string;
  parent_site_id?: string | null;
  parent_site?: { id: string; name: string; code: string } | null;
  sub_sites?: Array<{ id: string; name: string; code: string }>;
  sub_sites_count?: number;
  warehouses?: WarehouseDetail[];
  warehouses_count?: number;
  employees_count?: number;
  machines_count?: number;
}

const SAMPLE_COUNTERS = ['0001', '0042', '0108', '0999'];

const DEFAULT_PRE_APPROVAL_PARAMS: PreApprovalParamRow[] = [
  { id: 'p-1', request_type: 'Outward', partner_type: 'Customer', approval_check: 'Yes' },
  { id: 'p-2', request_type: 'Inward', partner_type: 'Vendor', approval_check: 'Yes' },
];

const DEFAULT_NOMENCLATURE_RULE: NomenclatureRuleRow = {
  id: 'nom-inward',
  type: 'Inward Request',
  prefix: 'GRN',
  warehouse_code: 'WH1',
  no_warehouse_code: false,
  series: 'Short Year (YY)',
  separator: '/',
  order: ['Prefix', 'Warehouse Code', 'Year'],
};

export default function SitesMasterPage() {
  const {
    selectedSiteId,
    selectedSite,
    selectedWarehouseId,
    selectedWarehouseIds,
    activeWarehouseIds,
    isWarehouseActive,
    toggleWarehouseActive,
    setAllWarehousesActiveInSite,
    setAllWarehousesActiveGlobally,
    setSelectedSiteId,
    setSelectedWarehouseId,
    refetchSites: refetchGlobalSites,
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
    country: '',
    gst_no: '',
    status: '',
    is_global: false,
    site_type: 'SUB_SITE',
  });
  const [sameAsInvoice, setSameAsInvoice] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  // Warehouse Management Modal & Configuration State
  const [isWhModalOpen, setIsWhModalOpen] = useState(false);
  const [activeWhSite, setActiveWhSite] = useState<Site | null>(null);
  const [whViewMode, setWhViewMode] = useState<'LIST' | 'CONFIG'>('LIST');
  const [activeWhTab, setActiveWhTab] = useState<'general' | 'tags' | 'nomenclature'>('general');
  const [editingWhId, setEditingWhId] = useState<string | null>(null);
  const [configSearch, setConfigSearch] = useState('');

  // Warehouse Form State
  const [whFormData, setWhFormData] = useState({
    name: '',
    code: '',
    type: '',
    org_role: 'SUB_WAREHOUSE',
    is_stock_holding: true,
    linked_partners: [] as string[],
    mrn_to_issue: false,
    rack_tracking: false,
    costing_calculation: false,
    bundle_tracking: false,
    enable_rack_selection_inward: false,
    pre_approval_params: [] as PreApprovalParamRow[],
    item_tags: {
      approvedAcr: [] as string[],
      unapprovedAcr: [] as string[],
    },
    machine_tags: [] as string[],
    common_prefix: '',
    nomenclature: [] as NomenclatureRuleRow[],
    booked_quantity: '' as string | number,
    reorder_level_threshold: '' as string | number,
    maximum_capacity: '' as string | number,
  });

  const [whErrors, setWhErrors] = useState<Record<string, string>>({});
  const [submittingWh, setSubmittingWh] = useState(false);
  const [whSuccessMessage, setWhSuccessMessage] = useState<string | null>(null);
  const [exampleRetryIndices, setExampleRetryIndices] = useState<Record<string, number>>({});

  // Lookups data for warehouse config
  const [availableVendors, setAvailableVendors] = useState<Array<{ id: string; name: string; code?: string }>>([]);
  const [availableItemGroups, setAvailableItemGroups] = useState<Array<{ id: string; name: string; code?: string }>>([]);
  const [availableMachines, setAvailableMachines] = useState<Array<{ id: string; name: string }>>([]);
  const [siteWarehouses, setSiteWarehouses] = useState<WarehouseDetail[]>([]);
  const [loadingWhData, setLoadingWhData] = useState(false);

  // Inline tag input popover / toggles
  const [partnerDropdownOpen, setPartnerDropdownOpen] = useState(false);
  const [customPartnerInput, setCustomPartnerInput] = useState('');
  const [approvedTagInputOpen, setApprovedTagInputOpen] = useState(false);
  const [newApprovedTag, setNewApprovedTag] = useState('');
  const [unapprovedTagInputOpen, setUnapprovedTagInputOpen] = useState(false);
  const [newUnapprovedTag, setNewUnapprovedTag] = useState('');
  const [machineTagInputOpen, setMachineTagInputOpen] = useState(false);
  const [newMachineTag, setNewMachineTag] = useState('');
  const [selectedNomTypeToAdd, setSelectedNomTypeToAdd] = useState('Inward Request');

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

  const handlePromoteToGlobal = async (site: Site) => {
    if (!window.confirm(`Are you sure you want to designate "${site.name}" as the Global Site (Headquarters)? All other sites will become Sub Sites.`)) {
      return;
    }
    try {
      setLoading(true);
      const res = await fetch(`/api/v1/sites/${site.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...site,
          is_global: true,
        }),
      });
      if (res.ok) {
        await fetchSites();
        await refetchGlobalSites();
      }
    } catch (err) {
      console.error('Promote global error:', err);
    } finally {
      setLoading(false);
    }
  };

  // Load lookup options for warehouses (vendors, item groups, site machines)
  const fetchWarehouseLookups = async (siteId: string) => {
    setLoadingWhData(true);
    try {
      const [whRes, venRes, igRes, machRes] = await Promise.all([
        fetch(`/api/v1/warehouses?site_id=${siteId}`),
        fetch('/api/v1/vendors'),
        fetch('/api/v1/item-groups'),
        fetch(`/api/v1/machines/tree?site_id=${siteId}`).catch(() => null),
      ]);

      if (whRes.ok) {
        const whData = await whRes.json();
        setSiteWarehouses(whData.data || []);
      }

      if (venRes && venRes.ok) {
        const venData = await venRes.json();
        setAvailableVendors(venData.data || []);
      }

      if (igRes && igRes.ok) {
        const igData = await igRes.json();
        setAvailableItemGroups(igData.data || []);
      }

      if (machRes && machRes.ok) {
        const machData = await machRes.json();
        const flattenMachines = (nodes: any[]): any[] => {
          let list: any[] = [];
          for (const n of nodes) {
            list.push({ id: n.id, name: n.name });
            if (n.children && n.children.length > 0) {
              list = list.concat(flattenMachines(n.children));
            }
          }
          return list;
        };
        setAvailableMachines(flattenMachines(machData.data || []));
      }
    } catch (err) {
      console.error('Error fetching warehouse lookups:', err);
    } finally {
      setLoadingWhData(false);
    }
  };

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
      is_global: false,
      site_type: 'SUB_SITE',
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
      is_global: Boolean(site.is_global || site.isGlobal),
      site_type: site.site_type || site.siteType || 'SUB_SITE',
    });
    setSameAsInvoice(inv !== '' && inv === del);
    setFormErrors({});
    setIsModalOpen(true);
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErrors({});

    const siteErrs: Record<string, string> = {};
    if (!formData.name?.trim()) siteErrs.name = 'Site Name is required';
    if (!formData.city?.trim()) siteErrs.city = 'City is required';
    if (!formData.state?.trim()) siteErrs.state = 'State is required';

    if (Object.keys(siteErrs).length > 0) {
      setFormErrors(siteErrs);
      return;
    }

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

  const handleDelete = async (site: Site, force = false) => {
    setDeleteConflict(null);
    const confirmMsg = force
      ? `Force delete "${site.name}"? This will liquidate any remaining stock in its warehouses (recorded in Stock Ledger) and deactivate its assigned warehouses/machines.`
      : `Are you sure you want to delete site "${site.name}"?`;
    if (!confirm(confirmMsg)) return;

    try {
      const url = force ? `/api/v1/sites/${site.id}?force=true` : `/api/v1/sites/${site.id}`;
      const res = await fetch(url, {
        method: 'DELETE',
      });

      if (res.status === 409) {
        const result = await res.json().catch(() => ({}));
        setDeleteConflict({
          site,
          siteName: site.name,
          message: result.error?.message || 'Site has active dependents.',
          dependents: result.error?.dependents,
        });
        return;
      }

      if (!res.ok) {
        const result = await res.json().catch(() => ({}));
        setDeleteConflict({
          site,
          siteName: site.name,
          message: result.error?.message || `Failed to delete site (HTTP ${res.status}).`,
        });
        return;
      }

      await fetchSites();
      await refetchGlobalSites();
      if (selectedSiteId === site.id) {
        setSelectedSiteId('ALL');
      }
    } catch (err: any) {
      console.error('Delete site error:', err);
      setDeleteConflict({
        site,
        siteName: site.name,
        message: err?.message || 'Network error while deleting site.',
      });
    }
  };

  // Open Warehouse Management Modal for a Site
  const handleOpenWarehouseModal = async (site: Site) => {
    setActiveWhSite(site);
    setWhViewMode('LIST');
    setEditingWhId(null);
    setWhSuccessMessage(null);
    setWhErrors({});
    setSiteWarehouses([]); // Clear stale warehouses from previous site before loading
    setIsWhModalOpen(true);
    await fetchWarehouseLookups(site.id);
  };

  // Switch to Create Warehouse Configuration
  const handleStartCreateWarehouse = () => {
    setEditingWhId(null);
    setWhErrors({});
    setWhSuccessMessage(null);
    setActiveWhTab('general');
    setConfigSearch('');
    setWhFormData({
      name: '',
      code: '',
      type: '',
      org_role: 'SUB_WAREHOUSE',
      is_stock_holding: true,
      linked_partners: [],
      mrn_to_issue: false,
      rack_tracking: false,
      costing_calculation: false,
      bundle_tracking: false,
      enable_rack_selection_inward: false,
      pre_approval_params: [],
      item_tags: {
        approvedAcr: [],
        unapprovedAcr: [],
      },
      machine_tags: [],
      common_prefix: '',
      nomenclature: [],
      booked_quantity: '',
      reorder_level_threshold: '',
      maximum_capacity: '',
    });
    setWhViewMode('CONFIG');
  };

  // Switch to Edit Warehouse Configuration
  const handleStartEditWarehouse = (wh: WarehouseDetail) => {
    setEditingWhId(wh.id);
    setWhErrors({});
    setWhSuccessMessage(null);
    setActiveWhTab('general');
    setConfigSearch('');

    const preParams = Array.isArray(wh.pre_approval_params) && wh.pre_approval_params.length > 0
      ? wh.pre_approval_params
      : [
          { id: `p-${Date.now()}-1`, request_type: 'Outward', partner_type: 'Customer', approval_check: 'Yes' },
          { id: `p-${Date.now()}-2`, request_type: 'Inward', partner_type: 'Vendor', approval_check: 'Yes' },
        ];

    const nomRules = Array.isArray(wh.nomenclature) && wh.nomenclature.length > 0
      ? wh.nomenclature
      : [
          {
            id: `nom-${Date.now()}`,
            type: 'Inward Request',
            prefix: 'GRN',
            warehouse_code: wh.code || '',
            no_warehouse_code: false,
            series: 'Short Year (YY)',
            separator: '/',
            order: ['Prefix', 'Warehouse Code', 'Year'],
          },
        ];

    setWhFormData({
      name: wh.name || '',
      code: wh.code || '',
      type: wh.type || 'FG_YARD',
      org_role: wh.org_role || 'SUB_WAREHOUSE',
      is_stock_holding: wh.is_stock_holding ?? true,
      linked_partners: Array.isArray(wh.linked_partners) ? wh.linked_partners : [],
      mrn_to_issue: wh.mrn_to_issue ?? true,
      rack_tracking: wh.rack_tracking ?? true,
      costing_calculation: wh.costing_calculation ?? false,
      bundle_tracking: wh.bundle_tracking ?? false,
      enable_rack_selection_inward: wh.enable_rack_selection_inward ?? false,
      pre_approval_params: preParams,
      item_tags: {
        approvedAcr: wh.item_tags?.approvedAcr || [],
        unapprovedAcr: wh.item_tags?.unapprovedAcr || [],
      },
      machine_tags: Array.isArray(wh.machine_tags) ? wh.machine_tags : [],
      common_prefix: wh.common_prefix || '',
      nomenclature: nomRules,
      booked_quantity: (wh as any).booked_quantity ?? (wh.item_tags as any)?.stockDefaults?.booked_quantity ?? '',
      reorder_level_threshold: (wh as any).reorder_level_threshold ?? (wh.item_tags as any)?.stockDefaults?.reorder_level_threshold ?? '',
      maximum_capacity: (wh as any).maximum_capacity ?? (wh.item_tags as any)?.stockDefaults?.maximum_capacity ?? '',
    });
    setWhViewMode('CONFIG');
  };

  // Save Warehouse (POST or PUT)
  const handleSaveWarehouse = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeWhSite) return;

    const whErrs: Record<string, string> = {};
    if (!whFormData.name.trim()) whErrs.name = 'Warehouse Name is required';
    if (!whFormData.code.trim()) whErrs.code = 'Warehouse Code is required';
    if (!whFormData.type) whErrs.type = 'Warehouse Type is required';

    if (Object.keys(whErrs).length > 0) {
      setWhErrors(whErrs);
      setActiveWhTab('general');
      return;
    }

    setSubmittingWh(true);
    setWhErrors({});
    try {
      const payload = {
        site_id: activeWhSite.id,
        name: whFormData.name.trim(),
        code: whFormData.code.trim(),
        type: whFormData.type,
        org_role: whFormData.org_role,
        is_stock_holding: whFormData.org_role === 'HQ' ? false : whFormData.is_stock_holding,
        linked_partners: whFormData.linked_partners,
        mrn_to_issue: whFormData.mrn_to_issue,
        rack_tracking: whFormData.rack_tracking,
        costing_calculation: whFormData.costing_calculation,
        bundle_tracking: whFormData.bundle_tracking,
        enable_rack_selection_inward: whFormData.enable_rack_selection_inward,
        pre_approval_params: whFormData.pre_approval_params,
        item_tags: whFormData.item_tags,
        machine_tags: whFormData.machine_tags,
        common_prefix: whFormData.common_prefix,
        nomenclature: whFormData.nomenclature,
      };

      const isEdit = !!editingWhId;
      const url = isEdit ? `/api/v1/warehouses/${editingWhId}` : '/api/v1/warehouses';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const resData = await res.json();
      if (!res.ok) {
        setWhErrors({ general: resData.error?.message || 'Failed to save warehouse' });
        return;
      }

      setWhSuccessMessage(isEdit ? 'Warehouse configuration updated successfully!' : 'New warehouse created successfully!');
      await fetchWarehouseLookups(activeWhSite.id);
      await fetchSites();
      await refetchGlobalSites();

      setTimeout(() => {
        setWhSuccessMessage(null);
        setWhViewMode('LIST');
        setEditingWhId(null);
      }, 1200);
    } catch (err: any) {
      setWhErrors({ general: err.message || 'An error occurred while saving' });
    } finally {
      setSubmittingWh(false);
    }
  };

  // Delete Warehouse
  const handleDeleteWarehouse = async (warehouseId: string) => {
    if (!confirm('Are you sure you want to delete this warehouse?')) return;
    try {
      const res = await fetch(`/api/v1/warehouses/${warehouseId}`, { method: 'DELETE' });
      if (res.ok) {
        if (activeWhSite) {
          await fetchWarehouseLookups(activeWhSite.id);
        }
        await fetchSites();
        await refetchGlobalSites();
      }
    } catch (err) {
      console.error('Delete warehouse error:', err);
    }
  };

  // Pre Approval Params Helpers
  const handleAddPreApprovalParam = () => {
    const newParam: PreApprovalParamRow = {
      id: `p-${Date.now()}`,
      request_type: 'Outward',
      partner_type: 'Customer',
      approval_check: 'Yes',
    };
    setWhFormData((prev) => ({
      ...prev,
      pre_approval_params: [...prev.pre_approval_params, newParam],
    }));
  };

  const handleUpdatePreApprovalParam = (id: string, field: keyof PreApprovalParamRow, val: string) => {
    setWhFormData((prev) => ({
      ...prev,
      pre_approval_params: prev.pre_approval_params.map((p) =>
        p.id === id ? { ...p, [field]: val } : p
      ),
    }));
  };

  const handleDeletePreApprovalParam = (id: string) => {
    setWhFormData((prev) => ({
      ...prev,
      pre_approval_params: prev.pre_approval_params.filter((p) => p.id !== id),
    }));
  };

  // Linked Partners Helpers
  const handleToggleLinkAllPartners = () => {
    const allPartnerNames = availableVendors.map((v) => v.name);
    const isAllSelected = allPartnerNames.length > 0 && allPartnerNames.every((n) => whFormData.linked_partners.includes(n));
    if (isAllSelected) {
      setWhFormData((prev) => ({ ...prev, linked_partners: [] }));
    } else {
      setWhFormData((prev) => ({ ...prev, linked_partners: Array.from(new Set([...prev.linked_partners, ...allPartnerNames])) }));
    }
  };

  const handleAddPartner = (name: string) => {
    if (!name.trim()) return;
    if (!whFormData.linked_partners.includes(name.trim())) {
      setWhFormData((prev) => ({
        ...prev,
        linked_partners: [...prev.linked_partners, name.trim()],
      }));
    }
    setCustomPartnerInput('');
    setPartnerDropdownOpen(false);
  };

  const handleRemovePartner = (name: string) => {
    setWhFormData((prev) => ({
      ...prev,
      linked_partners: prev.linked_partners.filter((p) => p !== name),
    }));
  };

  // Tags Helpers
  const handleAddApprovedTag = (tag: string) => {
    if (!tag.trim()) return;
    if (!whFormData.item_tags.approvedAcr.includes(tag.trim())) {
      setWhFormData((prev) => ({
        ...prev,
        item_tags: {
          ...prev.item_tags,
          approvedAcr: [...prev.item_tags.approvedAcr, tag.trim()],
        },
      }));
    }
    setNewApprovedTag('');
    setApprovedTagInputOpen(false);
  };

  const handleRemoveApprovedTag = (tag: string) => {
    setWhFormData((prev) => ({
      ...prev,
      item_tags: {
        ...prev.item_tags,
        approvedAcr: prev.item_tags.approvedAcr.filter((t) => t !== tag),
      },
    }));
  };

  const handleAddUnapprovedTag = (tag: string) => {
    if (!tag.trim()) return;
    if (!whFormData.item_tags.unapprovedAcr.includes(tag.trim())) {
      setWhFormData((prev) => ({
        ...prev,
        item_tags: {
          ...prev.item_tags,
          unapprovedAcr: [...prev.item_tags.unapprovedAcr, tag.trim()],
        },
      }));
    }
    setNewUnapprovedTag('');
    setUnapprovedTagInputOpen(false);
  };

  const handleRemoveUnapprovedTag = (tag: string) => {
    setWhFormData((prev) => ({
      ...prev,
      item_tags: {
        ...prev.item_tags,
        unapprovedAcr: prev.item_tags.unapprovedAcr.filter((t) => t !== tag),
      },
    }));
  };

  const handleAddMachineTag = (tag: string) => {
    if (!tag.trim()) return;
    if (!whFormData.machine_tags.includes(tag.trim())) {
      setWhFormData((prev) => ({
        ...prev,
        machine_tags: [...prev.machine_tags, tag.trim()],
      }));
    }
    setNewMachineTag('');
    setMachineTagInputOpen(false);
  };

  const handleRemoveMachineTag = (tag: string) => {
    setWhFormData((prev) => ({
      ...prev,
      machine_tags: prev.machine_tags.filter((t) => t !== tag),
    }));
  };

  // Nomenclature Helpers
  const handleAddNomenclatureRule = (typeToAdd?: string) => {
    const type = typeToAdd || selectedNomTypeToAdd;
    if (!type) return;

    if (whFormData.nomenclature.some((n) => n.type === type)) {
      return;
    }

    const defaultPrefixMap: Record<string, string> = {
      'Inward Request': 'GRN',
      'Outward Request': 'OUT',
      'MRN': 'MRN',
      'Material Issue': 'ISS',
      'Transfer Order': 'TRF',
      'Gate Pass': 'GP',
      'Stock Adjustment': 'ADJ',
    };

    const newRule: NomenclatureRuleRow = {
      id: `nom-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      type,
      prefix: defaultPrefixMap[type] || 'DOC',
      warehouse_code: whFormData.code || '',
      no_warehouse_code: false,
      series: 'Short Year (YY)',
      separator: '/',
      order: ['Prefix', 'Warehouse Code', 'Year'],
    };

    setWhFormData((prev) => ({
      ...prev,
      nomenclature: [...prev.nomenclature, newRule],
    }));
  };

  const handleAddAllNomenclatureTypes = () => {
    const allTypes = [
      'Inward Request',
      'Outward Request',
      'MRN',
      'Material Issue',
      'Transfer Order',
      'Gate Pass',
      'Stock Adjustment',
    ];
    allTypes.forEach((t) => handleAddNomenclatureRule(t));
  };

  const handleRemoveNomenclatureRule = (id: string) => {
    setWhFormData((prev) => ({
      ...prev,
      nomenclature: prev.nomenclature.filter((n) => n.id !== id),
    }));
  };

  const handleUpdateNomenclatureRule = (id: string, updates: Partial<NomenclatureRuleRow>) => {
    setWhFormData((prev) => ({
      ...prev,
      nomenclature: prev.nomenclature.map((n) => (n.id === id ? { ...n, ...updates } : n)),
    }));
  };

  const handleMoveOrderItem = (ruleId: string, itemIdx: number, direction: 'left' | 'right') => {
    setWhFormData((prev) => ({
      ...prev,
      nomenclature: prev.nomenclature.map((rule) => {
        if (rule.id !== ruleId) return rule;
        const currentOrder = [...(rule.order || ['Prefix', 'Warehouse Code', 'Year'])];
        const targetIdx = direction === 'left' ? itemIdx - 1 : itemIdx + 1;
        if (targetIdx < 0 || targetIdx >= currentOrder.length) return rule;

        const temp = currentOrder[itemIdx];
        currentOrder[itemIdx] = currentOrder[targetIdx];
        currentOrder[targetIdx] = temp;
        return { ...rule, order: currentOrder };
      }),
    }));
  };

  // Generate live example preview string
  const generatePreview = (rule: NomenclatureRuleRow) => {
    const parts: string[] = [];
    const whCodeToUse = rule.no_warehouse_code ? '' : (rule.warehouse_code || whFormData.code || 'WH1');

    const now = new Date();
    const fullYear = now.getFullYear();
    const shortYear = String(fullYear).slice(-2);
    const finYear = `${shortYear}-${Number(shortYear) + 1}`;

    let yearVal = '';
    if (rule.series === 'Short Year (YY)') yearVal = shortYear;
    else if (rule.series === 'Full Year (YYYY)') yearVal = String(fullYear);
    else if (rule.series === 'Financial Year (YY-YY)') yearVal = finYear;
    else if (rule.series === 'Sequential Only') yearVal = '';

    const order = rule.order && rule.order.length > 0 ? rule.order : ['Prefix', 'Warehouse Code', 'Year'];
    for (const item of order) {
      if (item === 'Prefix' && rule.prefix) {
        parts.push(rule.prefix);
      } else if (item === 'Warehouse Code' && whCodeToUse) {
        parts.push(whCodeToUse);
      } else if (item === 'Year' && yearVal) {
        parts.push(yearVal);
      }
    }

    const retryIdx = exampleRetryIndices[rule.id] || 0;
    const sampleSeq = SAMPLE_COUNTERS[retryIdx % SAMPLE_COUNTERS.length];
    parts.push(sampleSeq);

    const sep = rule.separator === 'None' || !rule.separator ? '' : rule.separator;
    return parts.filter(Boolean).join(sep);
  };

  const handleRetryExample = (ruleId: string) => {
    setExampleRetryIndices((prev) => ({
      ...prev,
      [ruleId]: (prev[ruleId] || 0) + 1,
    }));
  };

  // Filter configuration tabs by search query
  const isTabMatchingSearch = (tab: 'general' | 'tags' | 'nomenclature') => {
    if (!configSearch.trim()) return true;
    const q = configSearch.toLowerCase();
    if (tab === 'general') {
      return (
        'general configurations name code partners attributes mrn to issue rack tracking costing bundle pre approval'.includes(
          q
        )
      );
    }
    if (tab === 'tags') {
      return 'tag configurations item level params approved unapproved acr machine tags condition'.includes(q);
    }
    if (tab === 'nomenclature') {
      return 'nomenclature mrn series prefix warehouse code separator order example'.includes(q);
    }
    return true;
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
      getSearchValue: (r) => `${r.name} ${r.city || ''} ${r.state || ''} ${r.country || ''} ${r.email_id || ''}`,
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
                <span>
                  {r.city}, {r.state || r.country}
                </span>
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
      getSearchValue: (r) => `${r.invoice_address || ''} ${r.delivery_address || ''} ${r.address || ''}`,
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
      key: 'hierarchy',
      header: 'Hierarchy / Role',
      getSearchValue: (r) =>
        `${r.is_global || r.isGlobal ? 'Global Site (HQ)' : 'Sub Site'} ${r.parent_site?.name || ''}`,
      render: (r) => {
        const isGlobal = Boolean(r.is_global || r.isGlobal);
        const sType = r.site_type || r.siteType || 'SUB_SITE';
        return (
          <div className="space-y-1">
            {sType === 'HQ' ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-100 text-purple-900 border border-purple-300 shadow-2xs">
                <span>🏢</span>
                <span>HQ (Headquarters)</span>
              </span>
            ) : sType === 'CENTRAL' ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-900 border border-indigo-300 shadow-2xs">
                <span>🏭</span>
                <span>Central Store</span>
              </span>
            ) : isGlobal ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300 shadow-2xs">
                <span>👑</span>
                <span>Global Site</span>
              </span>
            ) : (
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                  <Building2 className="w-3 h-3 text-slate-400" />
                  <span>Sub Site</span>
                </span>
                <button
                  type="button"
                  onClick={() => handlePromoteToGlobal(r)}
                  className="px-2 py-0.5 text-[10px] font-bold text-amber-700 hover:text-amber-900 hover:bg-amber-50 rounded border border-amber-200 transition-colors"
                  title="Make this site the Global Headquarters"
                >
                  Set Global
                </button>
              </div>
            )}
            {!isGlobal && r.parent_site && (
              <div className="text-[10px] text-slate-400">
                HQ: {r.parent_site.name}
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: 'warehouses',
      header: 'Warehouses',
      getSearchValue: (r) =>
        `${(r.warehouses || []).map((w) => `${w.name} ${w.code}`).join(' ')} ${r.warehouses_count ?? r.warehouses?.length ?? 0} Warehouses`,
      render: (r) => {
        const count = r.warehouses_count ?? r.warehouses?.length ?? 0;
        const siteWhs = r.warehouses || [];
        const activeCount = siteWhs.filter((w) => isWarehouseActive(w.id)).length;

        return (
          <button
            type="button"
            onClick={() => handleOpenWarehouseModal(r)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-semibold transition-colors group cursor-pointer"
            title="Click to manage warehouses & full configuration for this site"
          >
            <WarehouseIcon className="w-3.5 h-3.5 text-amber-600 group-hover:scale-110 transition-transform" />
            <span>{count} Warehouses</span>
            {count > 0 && (
              <span
                className={`px-1.5 py-0.2 rounded text-[10px] font-bold border ${
                  activeCount > 0
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : 'bg-slate-100 text-slate-500 border-slate-200'
                }`}
                title={`${activeCount} of ${count} warehouses active in this site`}
              >
                {activeCount} Active
              </span>
            )}
            <ExternalLink className="w-3 h-3 text-amber-500 opacity-60 group-hover:opacity-100" />
          </button>
        );
      },
    },
    {
      key: 'actions_site',
      header: 'Site Switcher',
      searchable: false,
      render: (r) => {
        const isGlobalActive = selectedSiteId === r.id;
        return (
          <button
            type="button"
            onClick={() => setSelectedSiteId(isGlobalActive ? 'ALL' : r.id)}
            className={`px-2.5 py-1 rounded text-[11px] font-bold border transition-colors flex items-center gap-1 cursor-pointer ${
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
    <div className="p-6 space-y-5 w-full">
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
              className="px-3 py-1.5 bg-white/10 hover:bg-white/20 border border-white/20 rounded font-semibold text-white transition-colors cursor-pointer"
            >
              Reset to All Sites
            </button>
          )}
          <span className="text-[11px] text-blue-100 hidden md:inline">
            Switch site anytime via the top <strong>Site icon</strong> in navigation.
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

        <div className="flex items-center flex-wrap gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setAllWarehousesActiveGlobally(true)}
            className="flex items-center space-x-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 rounded-[4px] text-xs font-bold transition-colors cursor-pointer shadow-2xs"
            title="Make all warehouses active across all sites in ERP"
          >
            <Globe className="w-3.5 h-3.5 text-emerald-600" />
            <span>Make All Warehouses Active</span>
          </button>
          <button
            onClick={() => fetchSites()}
            className="flex items-center space-x-1.5 px-3 py-2 border border-[#E0E3E8] text-slate-600 hover:bg-slate-50 rounded-[4px] text-xs font-bold transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            onClick={handleOpenCreate}
            className="flex items-center space-x-1.5 px-4 py-2 bg-[#1E63C4] hover:bg-[#1853a8] text-white rounded-[4px] text-xs font-bold shadow-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Site</span>
          </button>
        </div>
      </div>

      {/* Conflict Error Message */}
      {deleteConflict && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-lg flex items-start justify-between gap-3 text-rose-800">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 shrink-0 text-rose-600 mt-0.5" />
            <div className="text-xs space-y-1.5">
              <div className="font-bold">Cannot Delete Site: {deleteConflict.siteName}</div>
              <div>{deleteConflict.message}</div>
              {deleteConflict.dependents && (
                <div className="text-[11px] text-rose-700">
                  Dependents: {deleteConflict.dependents.warehouses || 0} warehouses,{' '}
                  {deleteConflict.dependents.machines || 0} machines,{' '}
                  {deleteConflict.dependents.employees || 0} employees.
                </div>
              )}
              {deleteConflict.site && deleteConflict.dependents && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleOpenWarehouseModal(deleteConflict.site)}
                    className="px-3 py-1 bg-white border border-rose-300 text-rose-800 hover:bg-rose-100 rounded text-[11px] font-semibold"
                  >
                    Manage Warehouses
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(deleteConflict.site, true)}
                    className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded text-[11px] font-semibold"
                  >
                    Force Delete Site &amp; Clear Dependents
                  </button>
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDeleteConflict(null)}
            className="text-rose-500 hover:text-rose-700 p-1"
            title="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Sites DataGrid */}
      <DataGrid<Site>
        columns={columns}
        data={selectedSiteId && selectedSiteId !== 'ALL' ? sites.filter((s) => s.id === selectedSiteId) : sites}
        loading={loading}
        totalRecords={selectedSiteId && selectedSiteId !== 'ALL' ? sites.filter((s) => s.id === selectedSiteId).length : totalRecords}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onEdit={handleOpenEdit}
        onDelete={handleDelete}
      />

      {/* ========================================================================= */}
      {/* SITE CREATE / EDIT MODAL                                                 */}
      {/* ========================================================================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white border border-[#E0E3E8] rounded-lg w-full max-w-2xl shadow-xl overflow-hidden animate-in fade-in duration-150">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E0E3E8] bg-slate-50">
              <h2 className="text-base font-bold text-[#2E3A87]">
                {editingSiteId ? 'Edit Plant Site' : 'Add New Plant Site'}
              </h2>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto text-xs">
              {formErrors.general && (
                <div className="p-3 bg-red-50 border border-red-200 text-[#D93025] rounded text-xs">
                  {formErrors.general}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Site Code <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. SITE-01"
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] uppercase font-mono focus:outline-none focus:border-[#1E63C4]"
                  />
                  {formErrors.code && <p className="text-[#D93025] text-[11px] mt-0.5">{formErrors.code}</p>}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Site Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Punjab Heavy Fabrication Plant"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] focus:outline-none focus:border-[#1E63C4]"
                  />
                  {formErrors.name && <p className="text-[#D93025] text-[11px] mt-0.5">{formErrors.name}</p>}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">City</label>
                  <input
                    type="text"
                    placeholder="e.g. Ludhiana"
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] focus:outline-none focus:border-[#1E63C4]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">State</label>
                  <input
                    type="text"
                    placeholder="e.g. Punjab"
                    value={formData.state}
                    onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E0E3E8] rounded-[4px] focus:outline-none focus:border-[#1E63C4]"
                  />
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
                    <option value="">Select Status</option>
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
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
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

              {/* Unit / Site Role Designation */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2">
                <label className="block text-xs font-bold text-slate-800">
                  Unit / Site Role
                </label>
                <select
                  value={formData.site_type}
                  onChange={(e) => {
                    const nextType = e.target.value;
                    setFormData({
                      ...formData,
                      site_type: nextType,
                      is_global: nextType === 'HQ' ? true : formData.is_global,
                    });
                  }}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="SUB_SITE">Level 3: Site Warehouse (Requests Material via PI from Central &amp; Local Stock)</option>
                  <option value="CENTRAL">Level 2: Central Store (Main Receiving Warehouse, Vendor Inward &amp; PI Approval)</option>
                  <option value="HQ">Level 1: HQ — Headquarters (PO Approvals, Billing &amp; Dashboards — No Physical Warehouse)</option>
                </select>
              </div>

              {/* Global Site Designation */}
              <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-md">
                <div className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    id="isGlobalSiteToggle"
                    checked={formData.is_global}
                    onChange={(e) => setFormData({ ...formData, is_global: e.target.checked })}
                    className="mt-0.5 h-4 w-4 rounded border-amber-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                  />
                  <div>
                    <label htmlFor="isGlobalSiteToggle" className="font-bold text-amber-900 cursor-pointer flex items-center gap-1.5">
                      <span>👑 Designate as Global Site (Central Hub / HQ)</span>
                    </label>
                    <p className="text-[11px] text-amber-700 mt-0.5 leading-relaxed">
                      Only one site can be designated as Global Site. Indents created by sub-sites will route to this site for review and Purchase Order (PO) creation.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-[#E0E3E8] shrink-0">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-[#E0E3E8] text-slate-600 hover:bg-slate-100 rounded-[4px] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-[#2E3A87] hover:bg-[#232d69] text-white font-bold rounded-[4px] cursor-pointer"
                >
                  {submitting ? 'Saving...' : editingSiteId ? 'Update Site' : 'Save Site'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* WAREHOUSE MANAGEMENT & ADVANCED MULTI-TAB CONFIGURATION MODAL             */}
      {/* ========================================================================= */}
      {isWhModalOpen && activeWhSite && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-5">
          <div className="bg-white border border-[#E0E3E8] rounded-xl w-full max-w-6xl h-[92vh] max-h-[92vh] shadow-2xl flex flex-col overflow-hidden animate-in fade-in duration-200">
            {/* View Mode 1: LIST VIEW (Shows all warehouses for this site) */}
            {whViewMode === 'LIST' && (
              <div className="flex flex-col h-full">
                {/* List Header */}
                <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-lg bg-amber-100 text-amber-800 border border-amber-300">
                      <WarehouseIcon className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                        <span>Warehouses &amp; Yards: {activeWhSite.name}</span>
                        <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-200 text-slate-700">
                          {activeWhSite.code}
                        </span>
                      </h2>
                      <p className="text-xs text-slate-500">
                        {activeWhSite.city}, {activeWhSite.state || activeWhSite.country} • Manage storage yards, rack policies, partner approvals, and nomenclature
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {(activeWhSite.site_type || activeWhSite.siteType) === 'HQ' ? (
                      <span className="px-3 py-1.5 bg-purple-100 text-purple-900 border border-purple-300 rounded text-xs font-bold">
                        HQ Unit — No Physical Warehouse
                      </span>
                    ) : (
                      <button
                        onClick={handleStartCreateWarehouse}
                        className="px-4 py-2 bg-[#1E63C4] hover:bg-[#1853a8] text-white rounded text-xs font-bold shadow flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add New Warehouse</span>
                      </button>
                    )}
                    <button
                      onClick={() => setIsWhModalOpen(false)}
                      className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
                      title="Close"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* List Body */}
                <div className="flex-1 overflow-y-auto p-6 space-y-4">
                  {/* Multi-Warehouse Active Control Toolbar */}
                  <div className="bg-slate-100/90 px-4 py-2.5 rounded-lg border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center flex-wrap gap-2">
                      <span className="font-bold text-slate-700 flex items-center gap-1.5">
                        <Sliders className="w-3.5 h-3.5 text-blue-600" />
                        <span>Active Warehouses:</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-full font-bold text-[11px] bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        <span>
                          {siteWarehouses.filter((w) => isWarehouseActive(w.id)).length} of {siteWarehouses.length} Active in {activeWhSite.name}
                        </span>
                      </span>
                      <span className="text-slate-500 text-[11px]">
                        • {activeWarehouseIds.length} active globally across all sites
                      </span>
                    </div>

                    <div className="flex items-center flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setAllWarehousesActiveInSite(activeWhSite.id, true)}
                        className="px-2.5 py-1 bg-white hover:bg-emerald-50 border border-slate-300 hover:border-emerald-400 text-slate-700 hover:text-emerald-700 rounded text-xs font-semibold flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
                        title="Make all warehouses in this site active"
                      >
                        <Check className="w-3 h-3 text-emerald-600" />
                        <span>Make All Active (This Site)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAllWarehousesActiveGlobally(true)}
                        className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 border border-blue-300 text-blue-800 rounded text-xs font-semibold flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
                        title="Make all warehouses across all sites active"
                      >
                        <Globe className="w-3 h-3 text-blue-600" />
                        <span>Make All Active (All Sites)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAllWarehousesActiveInSite(activeWhSite.id, false)}
                        className="px-2 py-1 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded text-xs font-medium transition-colors cursor-pointer"
                        title="Deactivate all warehouses in this site"
                      >
                        <span>Deactivate This Site</span>
                      </button>
                    </div>
                  </div>

                  {whSuccessMessage && (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs font-semibold flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{whSuccessMessage}</span>
                    </div>
                  )}

                  {loadingWhData ? (
                    <div className="p-12 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin text-blue-600" />
                      <span>Loading site warehouses and configuration parameters...</span>
                    </div>
                  ) : siteWarehouses.length === 0 ? (
                    <div className="p-12 text-center border-2 border-dashed border-slate-200 rounded-xl space-y-3">
                      <WarehouseIcon className="w-12 h-12 text-slate-300 mx-auto" />
                      <div className="font-bold text-slate-700 text-sm">No Warehouses Configured Yet</div>
                      <p className="text-xs text-slate-400 max-w-md mx-auto">
                        This site does not have any warehouse storage yards configured. Click the button below to add your first warehouse with custom rack tracking, approvals, tags, and document nomenclature.
                      </p>
                      <button
                        onClick={handleStartCreateWarehouse}
                        className="mt-2 inline-flex items-center gap-2 px-4 py-2 bg-[#1E63C4] hover:bg-[#1853a8] text-white rounded font-bold text-xs shadow transition-colors cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add First Warehouse</span>
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {siteWarehouses.map((wh) => {
                        const isSelectedWh = isWarehouseActive(wh.id);
                        const partnerCount = Array.isArray(wh.linked_partners) ? wh.linked_partners.length : 0;
                        const approvalCount = Array.isArray(wh.pre_approval_params) ? wh.pre_approval_params.length : 0;
                        const nomCount = Array.isArray(wh.nomenclature) ? wh.nomenclature.length : 0;
                        const approvedTagsCount = wh.item_tags?.approvedAcr?.length || 0;
                        const unapprovedTagsCount = wh.item_tags?.unapprovedAcr?.length || 0;

                        return (
                          <div
                            key={wh.id}
                            className={`p-4 rounded-xl border transition-all ${
                              isSelectedWh
                                ? 'bg-emerald-50/30 border-emerald-400 shadow-sm ring-1 ring-emerald-300/50'
                                : 'bg-white border-slate-200 hover:border-blue-300 hover:shadow-xs'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3 mb-2.5">
                              <div className="flex items-center gap-2.5">
                                <div className={`p-2 rounded-lg border ${
                                  isSelectedWh
                                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                    : 'bg-blue-50 text-blue-700 border-blue-200'
                                }`}>
                                  <WarehouseIcon className="w-4 h-4" />
                                </div>
                                <div>
                                  <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
                                    <span>{wh.name}</span>
                                    {wh.code && (
                                      <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                                        {wh.code}
                                      </span>
                                    )}
                                    <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-blue-100 text-blue-800">
                                      {wh.type}
                                    </span>
                                    {wh.org_role === 'HQ' && (
                                      <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-purple-100 text-purple-800 border border-purple-200">
                                        HQ · Non-Stock
                                      </span>
                                    )}
                                    {wh.org_role === 'CENTRAL' && (
                                      <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
                                        CENTRAL WAREHOUSE
                                      </span>
                                    )}
                                    {isSelectedWh && (
                                      <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                        <span>ACTIVE</span>
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-slate-400">
                                    Site: {activeWhSite.name} ({activeWhSite.code})
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleStartEditWarehouse(wh)}
                                  className="p-1.5 rounded hover:bg-slate-100 text-slate-500 hover:text-blue-700 transition-colors cursor-pointer"
                                  title="Edit full configuration (General, Tags, Nomenclature)"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteWarehouse(wh.id)}
                                  className="p-1.5 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                                  title="Delete warehouse"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>

                            {/* Attributes & Features Pills */}
                            <div className="flex flex-wrap gap-1.5 py-2 border-y border-slate-100 text-[10px]">
                              <span
                                className={`px-2 py-0.5 rounded ${
                                  wh.mrn_to_issue ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold' : 'bg-slate-100 text-slate-500'
                                }`}
                              >
                                MRN to Issue: {wh.mrn_to_issue ? 'Yes' : 'No'}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded ${
                                  wh.rack_tracking ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold' : 'bg-slate-100 text-slate-500'
                                }`}
                              >
                                Rack Tracking: {wh.rack_tracking ? 'Yes' : 'No'}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded ${
                                  wh.costing_calculation ? 'bg-blue-50 text-blue-700 border border-blue-200 font-semibold' : 'bg-slate-100 text-slate-500'
                                }`}
                              >
                                Costing: {wh.costing_calculation ? 'Yes' : 'No'}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded ${
                                  wh.bundle_tracking ? 'bg-purple-50 text-purple-700 border border-purple-200 font-semibold' : 'bg-slate-100 text-slate-500'
                                }`}
                              >
                                Bundle: {wh.bundle_tracking ? 'Yes' : 'No'}
                              </span>
                              {wh.enable_rack_selection_inward && (
                                <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold">
                                  Inward Rack Selection
                                </span>
                              )}
                            </div>

                            {/* Quick Stats Summary */}
                            <div className="grid grid-cols-3 gap-2 pt-2.5 text-[11px] text-slate-500">
                              <div>
                                <span className="font-bold text-slate-700">{partnerCount}</span> Linked Partners
                              </div>
                              <div>
                                <span className="font-bold text-slate-700">{approvalCount}</span> Pre-Approvals
                              </div>
                              <div>
                                <span className="font-bold text-slate-700">{nomCount}</span> Doc Nomenclatures
                              </div>
                            </div>

                            {/* Tags Summary */}
                            {(approvedTagsCount > 0 || unapprovedTagsCount > 0 || (wh.machine_tags && wh.machine_tags.length > 0)) && (
                              <div className="pt-2 flex flex-wrap items-center gap-1 text-[10px] text-slate-500">
                                <span className="font-semibold text-slate-600">Tags:</span>
                                {approvedTagsCount > 0 && (
                                  <span className="px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    {approvedTagsCount} Approved ACR
                                  </span>
                                )}
                                {unapprovedTagsCount > 0 && (
                                  <span className="px-1.5 py-0.2 rounded bg-amber-50 text-amber-700 border border-amber-200">
                                    {unapprovedTagsCount} Unapproved ACR
                                  </span>
                                )}
                                {wh.machine_tags && wh.machine_tags.length > 0 && (
                                  <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 border border-slate-200">
                                    {wh.machine_tags.length} Machines
                                  </span>
                                )}
                              </div>
                            )}

                            {/* Bottom Actions */}
                            <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between">
                              <button
                                type="button"
                                onClick={() => toggleWarehouseActive(wh.id, activeWhSite.id)}
                                className={`px-3 py-1.5 rounded text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer shadow-xs ${
                                  isSelectedWh
                                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600 ring-2 ring-emerald-200'
                                    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
                                }`}
                                title={isSelectedWh ? 'Click to deactivate this warehouse' : 'Click to make this warehouse active'}
                              >
                                {isSelectedWh ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                    <span>Active Warehouse</span>
                                  </>
                                ) : (
                                  <>
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Set Active Warehouse</span>
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => handleStartEditWarehouse(wh)}
                                className="text-xs text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <span>Configure All Settings</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* View Mode 2: CONFIG VIEW (The Exact UI from Images 1, 2, 3, 4) */}
            {whViewMode === 'CONFIG' && (
              <div className="flex flex-col h-full">
                {/* Top Nav: Back Arrow + "< Add New Warehouses" or "< Edit Warehouse: {name}" */}
                <div className="px-6 py-3.5 border-b border-slate-200 bg-white flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setWhViewMode('LIST')}
                      className="inline-flex items-center gap-2 text-slate-800 hover:text-blue-600 font-bold text-sm transition-colors cursor-pointer group"
                    >
                      <ArrowLeft className="w-4 h-4 text-slate-600 group-hover:text-blue-600 group-hover:-translate-x-0.5 transition-transform" />
                      <span>{editingWhId ? `Edit Warehouse: ${whFormData.name || 'Warehouse'}` : 'Add New Warehouses'}</span>
                    </button>
                    <span className="text-xs text-slate-400 font-normal ml-2">
                      Site: <strong className="text-slate-700">{activeWhSite.name}</strong> ({activeWhSite.code})
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setWhViewMode('LIST')}
                      className="px-3.5 py-1.5 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveWarehouse()}
                      disabled={submittingWh}
                      className="px-5 py-1.5 bg-[#1E63C4] hover:bg-[#1853a8] text-white rounded text-xs font-bold shadow flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {submittingWh ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Saving...</span>
                        </>
                      ) : (
                        <span>Submit</span>
                      )}
                    </button>
                  </div>
                </div>

                {/* Subtitle / Feedback Bar */}
                {whErrors.general && (
                  <div className="px-6 py-2 bg-red-50 border-b border-red-200 text-[#D93025] text-xs font-semibold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                    <span>{whErrors.general}</span>
                  </div>
                )}
                {whSuccessMessage && (
                  <div className="px-6 py-2 bg-emerald-50 border-b border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{whSuccessMessage}</span>
                  </div>
                )}

                {/* Main 2-Column Layout */}
                <div className="flex flex-1 overflow-hidden">
                  {/* Left Sidebar: Configurations Search & Tabs */}
                  <div className="w-64 sm:w-72 bg-[#F8FAFC] border-r border-slate-200 p-4 flex flex-col shrink-0">
                    <div className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2.5">
                      Configurations
                    </div>

                    {/* Search Configurations Input */}
                    <div className="relative mb-3">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="Search Configurations"
                        value={configSearch}
                        onChange={(e) => setConfigSearch(e.target.value)}
                        className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:border-blue-500 text-slate-800"
                      />
                      {configSearch && (
                        <button
                          type="button"
                          onClick={() => setConfigSearch('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>

                    {/* Tabs List */}
                    <nav className="space-y-1 text-xs">
                      {isTabMatchingSearch('general') && (
                        <button
                          type="button"
                          onClick={() => setActiveWhTab('general')}
                          className={`w-full text-left px-3 py-2.5 rounded-md font-semibold transition-colors flex items-center justify-between cursor-pointer ${
                            activeWhTab === 'general'
                              ? 'bg-blue-100/70 text-[#1E63C4] border-l-4 border-[#1E63C4]'
                              : 'text-slate-600 hover:bg-slate-200/60'
                          }`}
                        >
                          <span>General Configurations</span>
                          {whErrors.name && <span className="w-2 h-2 rounded-full bg-red-500" />}
                        </button>
                      )}

                      {isTabMatchingSearch('tags') && (
                        <button
                          type="button"
                          onClick={() => setActiveWhTab('tags')}
                          className={`w-full text-left px-3 py-2.5 rounded-md font-semibold transition-colors flex items-center justify-between cursor-pointer ${
                            activeWhTab === 'tags'
                              ? 'bg-blue-100/70 text-[#1E63C4] border-l-4 border-[#1E63C4]'
                              : 'text-slate-600 hover:bg-slate-200/60'
                          }`}
                        >
                          <span>Tag Configurations</span>
                          {(whFormData.item_tags.approvedAcr.length > 0 || whFormData.machine_tags.length > 0) && (
                            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-blue-200 text-blue-800 font-mono">
                              {whFormData.item_tags.approvedAcr.length + whFormData.machine_tags.length}
                            </span>
                          )}
                        </button>
                      )}

                      {isTabMatchingSearch('nomenclature') && (
                        <button
                          type="button"
                          onClick={() => setActiveWhTab('nomenclature')}
                          className={`w-full text-left px-3 py-2.5 rounded-md font-semibold transition-colors flex items-center justify-between cursor-pointer ${
                            activeWhTab === 'nomenclature'
                              ? 'bg-blue-100/70 text-[#1E63C4] border-l-4 border-[#1E63C4]'
                              : 'text-slate-600 hover:bg-slate-200/60'
                          }`}
                        >
                          <span>Nomenclature</span>
                          <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-slate-200 text-slate-700 font-mono">
                            {whFormData.nomenclature.length}
                          </span>
                        </button>
                      )}
                    </nav>

                    <div className="mt-auto pt-4 border-t border-slate-200 text-[11px] text-slate-400">
                      All settings are saved together when you click <strong>Submit</strong>.
                    </div>
                  </div>

                  {/* Right Content Panel */}
                  <div className="flex-1 overflow-y-auto p-6 bg-white">
                    {/* ============================================================== */}
                    {/* TAB 1: GENERAL CONFIGURATIONS (Images 1 & 2)                  */}
                    {/* ============================================================== */}
                    {activeWhTab === 'general' && (
                      <div className="max-w-3xl space-y-6">
                        {/* Name * */}
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Name <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. Fabrication Yard 1"
                            value={whFormData.name}
                            onChange={(e) => setWhFormData({ ...whFormData, name: e.target.value })}
                            className={`w-full px-3 py-2 text-xs border rounded focus:outline-none focus:ring-1 ${
                              whErrors.name ? 'border-red-400 focus:ring-red-500' : 'border-slate-300 focus:ring-blue-500'
                            }`}
                          />
                          {whErrors.name && <p className="text-red-500 text-[11px] mt-0.5">{whErrors.name}</p>}
                        </div>

                        {/* Warehouse Code & Type */}
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Warehouse Code
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. WH1"
                              value={whFormData.code}
                              onChange={(e) => setWhFormData({ ...whFormData, code: e.target.value.toUpperCase() })}
                              className="w-full px-3 py-2 text-xs font-mono uppercase border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                            />
                            <p className="text-[11px] text-slate-400 mt-0.5">Used in sequential MRN document naming</p>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Yard / Storage Type
                            </label>
                            <select
                              value={whFormData.type}
                              onChange={(e) => setWhFormData({ ...whFormData, type: e.target.value })}
                              className="w-full px-3 py-2 text-xs border border-slate-300 rounded bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                            >
                              <option value="">Select yard / storage type</option>
                              <option value="FG_YARD">Finished Goods Yard</option>
                              <option value="RAW_MATERIAL">Raw Material Yard</option>
                              <option value="SCRAP_YARD">Scrap Yard</option>
                              <option value="OTHER">Other Yard</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Organizational Role
                            </label>
                            <select
                              value={whFormData.org_role}
                              onChange={(e) => {
                                const role = e.target.value;
                                setWhFormData({
                                  ...whFormData,
                                  org_role: role,
                                  is_stock_holding: role !== 'HQ',
                                });
                              }}
                              className="w-full px-3 py-2 text-xs border border-slate-300 rounded bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                            >
                              <option value="SUB_WAREHOUSE">Sub-Warehouse (Site Stock Holding)</option>
                              <option value="CENTRAL">Central Warehouse (Receiving &amp; Dispatch)</option>
                              <option value="HQ">HQ (Procurement &amp; Finance — Non-Stock-Holding)</option>
                            </select>
                            {whFormData.org_role === 'HQ' && (
                              <p className="text-[11px] text-amber-700 mt-0.5">
                                HQ is non-stock-holding and cannot hold or modify physical stock.
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Linked Partners */}
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label className="text-xs font-semibold text-slate-700">Linked Partners</label>
                            <button
                              type="button"
                              onClick={handleToggleLinkAllPartners}
                              className="text-xs text-blue-600 hover:text-blue-800 font-semibold cursor-pointer"
                            >
                              Link All
                            </button>
                          </div>

                          {/* Partners Tag Pills Container */}
                          <div className="p-2 border border-slate-300 rounded bg-slate-50 min-h-[42px] flex flex-wrap items-center gap-1.5">
                            {whFormData.linked_partners.length === 0 ? (
                              <span className="text-slate-400 text-xs italic">
                                No partners linked yet. All partners allowed, or pick partners below.
                              </span>
                            ) : (
                              whFormData.linked_partners.map((partner) => (
                                <span
                                  key={partner}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-100 text-blue-800 text-xs font-medium border border-blue-200"
                                >
                                  <span>{partner}</span>
                                  <button
                                    type="button"
                                    onClick={() => handleRemovePartner(partner)}
                                    className="hover:text-blue-900 cursor-pointer"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </span>
                              ))
                            )}
                          </div>

                          {/* Inline Partner Selector */}
                          <div className="mt-2 flex items-center gap-2">
                            <select
                              value=""
                              onChange={(e) => {
                                if (e.target.value) handleAddPartner(e.target.value);
                              }}
                              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                            >
                              <option value="">+ Add Partner from Vendor Register...</option>
                              {availableVendors
                                .filter((v) => !whFormData.linked_partners.includes(v.name))
                                .map((v) => (
                                  <option key={v.id} value={v.name}>
                                    {v.name} {v.code ? `(${v.code})` : ''}
                                  </option>
                                ))}
                            </select>

                            <span className="text-slate-400 text-xs">or</span>

                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                placeholder="Type custom partner..."
                                value={customPartnerInput}
                                onChange={(e) => setCustomPartnerInput(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleAddPartner(customPartnerInput);
                                  }
                                }}
                                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                              />
                              <button
                                type="button"
                                onClick={() => handleAddPartner(customPartnerInput)}
                                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold border border-slate-300 cursor-pointer"
                              >
                                Add
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Stock Thresholds & Capacity */}
                        <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/50 space-y-3">
                          <div className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                            Stock Thresholds &amp; Capacity
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">Booked Quantity</label>
                              <input
                                type="number"
                                step="any"
                                value={whFormData.booked_quantity}
                                onChange={(e) => setWhFormData({ ...whFormData, booked_quantity: e.target.value })}
                                placeholder="0"
                                className="w-full h-9 px-3 border border-slate-300 rounded font-mono bg-white focus:ring-1 focus:ring-blue-500"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">Reorder Level Threshold</label>
                              <input
                                type="number"
                                step="any"
                                value={whFormData.reorder_level_threshold}
                                onChange={(e) => setWhFormData({ ...whFormData, reorder_level_threshold: e.target.value })}
                                placeholder="0"
                                className="w-full h-9 px-3 border border-slate-300 rounded font-mono bg-white focus:ring-1 focus:ring-blue-500"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">Maximum Capacity</label>
                              <input
                                type="number"
                                step="any"
                                value={whFormData.maximum_capacity}
                                onChange={(e) => setWhFormData({ ...whFormData, maximum_capacity: e.target.value })}
                                placeholder="0"
                                className="w-full h-9 px-3 border border-slate-300 rounded font-mono bg-white focus:ring-1 focus:ring-blue-500"
                              />
                            </div>
                          </div>
                        </div>

                        {/* Attributes Section */}
                        <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/50 space-y-3.5">
                          <div className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                            Attributes
                          </div>

                          <div className="space-y-3 text-xs">
                            {/* MRN to Issue */}
                            <div className="flex items-center justify-between py-1 border-b border-slate-200/60">
                              <span className="text-slate-700 font-medium">MRN to Issue</span>
                              <div className="flex items-center gap-4">
                                <label className="flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="radio"
                                    name="mrn_to_issue"
                                    checked={whFormData.mrn_to_issue === true}
                                    onChange={() => setWhFormData({ ...whFormData, mrn_to_issue: true })}
                                    className="text-blue-600 focus:ring-blue-500 cursor-pointer"
                                  />
                                  <span className="text-slate-700">Yes</span>
                                </label>
                                <label className="flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="radio"
                                    name="mrn_to_issue"
                                    checked={whFormData.mrn_to_issue === false}
                                    onChange={() => setWhFormData({ ...whFormData, mrn_to_issue: false })}
                                    className="text-blue-600 focus:ring-blue-500 cursor-pointer"
                                  />
                                  <span className="text-slate-700">No</span>
                                </label>
                              </div>
                            </div>

                            {/* Rack Tracking */}
                            <div className="flex items-center justify-between py-1 border-b border-slate-200/60">
                              <span className="text-slate-700 font-medium">Rack Tracking</span>
                              <div className="flex items-center gap-4">
                                <label className="flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="radio"
                                    name="rack_tracking"
                                    checked={whFormData.rack_tracking === true}
                                    onChange={() => setWhFormData({ ...whFormData, rack_tracking: true })}
                                    className="text-blue-600 focus:ring-blue-500 cursor-pointer"
                                  />
                                  <span className="text-slate-700">Yes</span>
                                </label>
                                <label className="flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="radio"
                                    name="rack_tracking"
                                    checked={whFormData.rack_tracking === false}
                                    onChange={() => setWhFormData({ ...whFormData, rack_tracking: false })}
                                    className="text-blue-600 focus:ring-blue-500 cursor-pointer"
                                  />
                                  <span className="text-slate-700">No</span>
                                </label>
                              </div>
                            </div>

                            {/* Costing Calculation */}
                            <div className="flex items-center justify-between py-1 border-b border-slate-200/60">
                              <span className="text-slate-700 font-medium">Costing Calculation</span>
                              <div className="flex items-center gap-4">
                                <label className="flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="radio"
                                    name="costing_calculation"
                                    checked={whFormData.costing_calculation === true}
                                    onChange={() => setWhFormData({ ...whFormData, costing_calculation: true })}
                                    className="text-blue-600 focus:ring-blue-500 cursor-pointer"
                                  />
                                  <span className="text-slate-700">Yes</span>
                                </label>
                                <label className="flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="radio"
                                    name="costing_calculation"
                                    checked={whFormData.costing_calculation === false}
                                    onChange={() => setWhFormData({ ...whFormData, costing_calculation: false })}
                                    className="text-blue-600 focus:ring-blue-500 cursor-pointer"
                                  />
                                  <span className="text-slate-700">No</span>
                                </label>
                              </div>
                            </div>

                            {/* Bundle Tracking */}
                            <div className="flex items-center justify-between py-1">
                              <span className="text-slate-700 font-medium">Bundle Tracking</span>
                              <div className="flex items-center gap-4">
                                <label className="flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="radio"
                                    name="bundle_tracking"
                                    checked={whFormData.bundle_tracking === true}
                                    onChange={() => setWhFormData({ ...whFormData, bundle_tracking: true })}
                                    className="text-blue-600 focus:ring-blue-500 cursor-pointer"
                                  />
                                  <span className="text-slate-700">Yes</span>
                                </label>
                                <label className="flex items-center gap-1.5 cursor-pointer">
                                  <input
                                    type="radio"
                                    name="bundle_tracking"
                                    checked={whFormData.bundle_tracking === false}
                                    onChange={() => setWhFormData({ ...whFormData, bundle_tracking: false })}
                                    className="text-blue-600 focus:ring-blue-500 cursor-pointer"
                                  />
                                  <span className="text-slate-700">No</span>
                                </label>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Enable Rack Selection for Inward */}
                        <div className="flex items-center gap-2 pt-1">
                          <input
                            type="checkbox"
                            id="enableRackInward"
                            checked={whFormData.enable_rack_selection_inward}
                            onChange={(e) =>
                              setWhFormData({ ...whFormData, enable_rack_selection_inward: e.target.checked })
                            }
                            className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                          <label htmlFor="enableRackInward" className="text-xs font-semibold text-slate-800 cursor-pointer">
                            Enable Rack Selection for Inward
                          </label>
                        </div>

                        {/* Pre Approval Params (Images 1 & 2) */}
                        <div className="space-y-3 pt-2">
                          <div className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                            Pre Approval Params
                          </div>

                          <div className="border border-slate-200 rounded-lg overflow-hidden">
                            <table className="w-full text-left text-xs">
                              <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                                <tr>
                                  <th className="px-4 py-2.5">Request Type</th>
                                  <th className="px-4 py-2.5">Partner Type</th>
                                  <th className="px-4 py-2.5">Approval Check</th>
                                  <th className="px-4 py-2.5 w-12 text-center">Delete</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {whFormData.pre_approval_params.length === 0 ? (
                                  <tr>
                                    <td colSpan={4} className="px-4 py-4 text-center text-slate-400 italic">
                                      No pre-approval parameters added yet. Click &quot;Add params&quot; below.
                                    </td>
                                  </tr>
                                ) : (
                                  whFormData.pre_approval_params.map((param) => (
                                    <tr key={param.id} className="hover:bg-slate-50/50">
                                      <td className="px-4 py-2">
                                        <select
                                          value={param.request_type}
                                          onChange={(e) =>
                                            handleUpdatePreApprovalParam(param.id, 'request_type', e.target.value)
                                          }
                                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white text-xs"
                                        >
                                          <option value="Outward">Outward</option>
                                          <option value="Inward">Inward</option>
                                        </select>
                                      </td>
                                      <td className="px-4 py-2">
                                        <select
                                          value={param.partner_type}
                                          onChange={(e) =>
                                            handleUpdatePreApprovalParam(param.id, 'partner_type', e.target.value)
                                          }
                                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white text-xs"
                                        >
                                          <option value="Customer">Customer</option>
                                          <option value="Vendor">Vendor</option>
                                          <option value="Subcontracting Customer">Subcontracting Customer</option>
                                          <option value="Subcontracting Vendor">Subcontracting Vendor</option>
                                          <option value="Other">Other</option>
                                        </select>
                                      </td>
                                      <td className="px-4 py-2">
                                        <select
                                          value={param.approval_check}
                                          onChange={(e) =>
                                            handleUpdatePreApprovalParam(param.id, 'approval_check', e.target.value)
                                          }
                                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white text-xs font-semibold"
                                        >
                                          <option value="Yes">Yes</option>
                                          <option value="No">No</option>
                                        </select>
                                      </td>
                                      <td className="px-4 py-2 text-center">
                                        <button
                                          type="button"
                                          onClick={() => handleDeletePreApprovalParam(param.id)}
                                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                                          title="Delete param"
                                        >
                                          <Trash2 className="w-4 h-4 mx-auto" />
                                        </button>
                                      </td>
                                    </tr>
                                  ))
                                )}
                              </tbody>
                            </table>
                          </div>

                          <button
                            type="button"
                            onClick={handleAddPreApprovalParam}
                            className="inline-flex items-center gap-1.5 text-xs text-blue-600 hover:text-blue-800 font-bold cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add params</span>
                          </button>
                        </div>

                        {/* Submit Button on General Tab */}
                        <div className="pt-6 border-t border-slate-200 flex justify-end">
                          <button
                            type="button"
                            onClick={() => handleSaveWarehouse()}
                            disabled={submittingWh}
                            className="px-6 py-2 bg-[#1E63C4] hover:bg-[#1853a8] text-white rounded text-xs font-bold shadow transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {submittingWh ? 'Saving...' : 'Submit'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* ============================================================== */}
                    {/* TAB 2: TAG CONFIGURATIONS (Image 3)                           */}
                    {/* ============================================================== */}
                    {activeWhTab === 'tags' && (
                      <div className="max-w-3xl space-y-6">
                        {/* Warning / Instruction Banner */}
                        <div className="p-3.5 bg-amber-50/90 border border-amber-200 rounded-lg flex items-start gap-2.5 text-amber-900 text-xs">
                          <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          <div>
                            <strong>Note:</strong> Please be careful while adding configurations to warehouse. If a
                            warehouse is tagged to a specific condition, inward &amp; outward will be allowed for only
                            those condition. If nothing is selected, everything is allowed.
                          </div>
                        </div>

                        {/* Item Level Params Card */}
                        <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-xs">
                          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800">
                            Item Level Params
                          </div>

                          <div className="p-4 space-y-5">
                            {/* Approved (ACR) */}
                            <div className="space-y-2">
                              <div className="flex items-center justify-between">
                                <label className="text-xs font-bold text-slate-700">Approved (ACR)</label>
                                <button
                                  type="button"
                                  onClick={() => setApprovedTagInputOpen(!approvedTagInputOpen)}
                                  className="text-xs text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Add</span>
                                </button>
                              </div>

                              {approvedTagInputOpen && (
                                <div className="p-2.5 bg-blue-50/70 border border-blue-200 rounded-md flex items-center gap-2 text-xs">
                                  <select
                                    value=""
                                    onChange={(e) => {
                                      if (e.target.value) handleAddApprovedTag(e.target.value);
                                    }}
                                    className="px-2 py-1 border border-slate-300 rounded bg-white"
                                  >
                                    <option value="">Select Item Group...</option>
                                    {availableItemGroups
                                      .filter((ig) => !whFormData.item_tags.approvedAcr.includes(ig.name))
                                      .map((ig) => (
                                        <option key={ig.id} value={ig.name}>
                                          {ig.name}
                                        </option>
                                      ))}
                                  </select>
                                  <span className="text-slate-400">or</span>
                                  <input
                                    type="text"
                                    placeholder="Custom tag name..."
                                    value={newApprovedTag}
                                    onChange={(e) => setNewApprovedTag(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleAddApprovedTag(newApprovedTag);
                                      }
                                    }}
                                    className="px-2 py-1 border border-slate-300 rounded bg-white flex-1"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleAddApprovedTag(newApprovedTag)}
                                    className="px-3 py-1 bg-blue-600 text-white rounded font-bold cursor-pointer"
                                  >
                                    Add
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setApprovedTagInputOpen(false)}
                                    className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}

                              <div className="p-3 border border-slate-200 rounded-lg min-h-[46px] flex flex-wrap items-center gap-1.5 bg-slate-50/50">
                                {whFormData.item_tags.approvedAcr.length === 0 ? (
                                  <span className="text-slate-400 text-xs italic">
                                    No approved tags specified (all items allowed).
                                  </span>
                                ) : (
                                  whFormData.item_tags.approvedAcr.map((tag) => (
                                    <span
                                      key={tag}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-100 text-emerald-800 text-xs font-medium border border-emerald-300"
                                    >
                                      <span>{tag}</span>
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveApprovedTag(tag)}
                                        className="hover:text-emerald-950 cursor-pointer"
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                    </span>
                                  ))
                                )}
                              </div>
                            </div>

                            {/* Unapproved (ACR) */}
                            <div className="space-y-2">
                              <div className="flex items-center justify-between">
                                <label className="text-xs font-bold text-slate-700">Unapproved (ACR)</label>
                                <button
                                  type="button"
                                  onClick={() => setUnapprovedTagInputOpen(!unapprovedTagInputOpen)}
                                  className="text-xs text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Add</span>
                                </button>
                              </div>

                              {unapprovedTagInputOpen && (
                                <div className="p-2.5 bg-amber-50/70 border border-amber-200 rounded-md flex items-center gap-2 text-xs">
                                  <select
                                    value=""
                                    onChange={(e) => {
                                      if (e.target.value) handleAddUnapprovedTag(e.target.value);
                                    }}
                                    className="px-2 py-1 border border-slate-300 rounded bg-white"
                                  >
                                    <option value="">Select Item Group...</option>
                                    {availableItemGroups
                                      .filter((ig) => !whFormData.item_tags.unapprovedAcr.includes(ig.name))
                                      .map((ig) => (
                                        <option key={ig.id} value={ig.name}>
                                          {ig.name}
                                        </option>
                                      ))}
                                  </select>
                                  <span className="text-slate-400">or</span>
                                  <input
                                    type="text"
                                    placeholder="Custom unapproved tag..."
                                    value={newUnapprovedTag}
                                    onChange={(e) => setNewUnapprovedTag(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleAddUnapprovedTag(newUnapprovedTag);
                                      }
                                    }}
                                    className="px-2 py-1 border border-slate-300 rounded bg-white flex-1"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleAddUnapprovedTag(newUnapprovedTag)}
                                    className="px-3 py-1 bg-amber-600 text-white rounded font-bold cursor-pointer"
                                  >
                                    Add
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setUnapprovedTagInputOpen(false)}
                                    className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}

                              <div className="p-3 border border-slate-200 rounded-lg min-h-[46px] flex flex-wrap items-center gap-1.5 bg-slate-50/50">
                                {whFormData.item_tags.unapprovedAcr.length === 0 ? (
                                  <span className="text-slate-400 text-xs italic">
                                    No unapproved tags specified.
                                  </span>
                                ) : (
                                  whFormData.item_tags.unapprovedAcr.map((tag) => (
                                    <span
                                      key={tag}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-100 text-amber-900 text-xs font-medium border border-amber-300"
                                    >
                                      <span>{tag}</span>
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveUnapprovedTag(tag)}
                                        className="hover:text-amber-950 cursor-pointer"
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                    </span>
                                  ))
                                )}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Machine Tags Section */}
                        <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-xs">
                          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800 flex items-center justify-between">
                            <span>Machine Tags</span>
                            <button
                              type="button"
                              onClick={() => setMachineTagInputOpen(!machineTagInputOpen)}
                              className="text-xs text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add</span>
                            </button>
                          </div>

                          <div className="p-4 space-y-3">
                            {machineTagInputOpen && (
                              <div className="p-2.5 bg-slate-50 border border-slate-300 rounded-md flex items-center gap-2 text-xs">
                                <select
                                  value=""
                                  onChange={(e) => {
                                    if (e.target.value) handleAddMachineTag(e.target.value);
                                  }}
                                  className="px-2 py-1 border border-slate-300 rounded bg-white"
                                >
                                  <option value="">Select Machine from Site Registry...</option>
                                  {availableMachines
                                    .filter((m) => !whFormData.machine_tags.includes(m.name))
                                    .map((m) => (
                                      <option key={m.id} value={m.name}>
                                        {m.name}
                                      </option>
                                    ))}
                                </select>
                                <span className="text-slate-400">or</span>
                                <input
                                  type="text"
                                  placeholder="Custom machine code / tag..."
                                  value={newMachineTag}
                                  onChange={(e) => setNewMachineTag(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleAddMachineTag(newMachineTag);
                                    }
                                  }}
                                  className="px-2 py-1 border border-slate-300 rounded bg-white flex-1"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleAddMachineTag(newMachineTag)}
                                  className="px-3 py-1 bg-blue-600 text-white rounded font-bold cursor-pointer"
                                >
                                  Add
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setMachineTagInputOpen(false)}
                                  className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}

                            <div className="p-3 border border-slate-200 rounded-lg min-h-[46px] flex flex-wrap items-center gap-1.5 bg-slate-50/50">
                              {whFormData.machine_tags.length === 0 ? (
                                <span className="text-slate-400 text-xs italic">
                                  No machine tags configured for this warehouse.
                                </span>
                              ) : (
                                whFormData.machine_tags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 text-slate-800 text-xs font-medium border border-slate-300"
                                  >
                                    <span>{tag}</span>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveMachineTag(tag)}
                                      className="hover:text-slate-950 cursor-pointer"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </span>
                                ))
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Submit Button on Tags Tab */}
                        <div className="pt-6 border-t border-slate-200 flex justify-end">
                          <button
                            type="button"
                            onClick={() => handleSaveWarehouse()}
                            disabled={submittingWh}
                            className="px-6 py-2 bg-[#1E63C4] hover:bg-[#1853a8] text-white rounded text-xs font-bold shadow transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {submittingWh ? 'Saving...' : 'Submit'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* ============================================================== */}
                    {/* TAB 3: NOMENCLATURE (Image 4)                                 */}
                    {/* ============================================================== */}
                    {activeWhTab === 'nomenclature' && (
                      <div className="max-w-3xl space-y-6">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900">MRN Nomenclature</h3>
                          <p className="text-xs text-slate-500">
                            Configure automatic sequential series numbering for Material Receipt Notes and yard movements
                          </p>
                        </div>

                        {/* Common Prefix with 0 / 2 counter */}
                        <div className="max-w-xs">
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-xs font-semibold text-slate-700">Common Prefix</label>
                            <span className="text-[11px] text-slate-400 font-mono">
                              {whFormData.common_prefix.length} / 2
                            </span>
                          </div>
                          <input
                            type="text"
                            maxLength={2}
                            placeholder="e.g. GR"
                            value={whFormData.common_prefix}
                            onChange={(e) =>
                              setWhFormData({ ...whFormData, common_prefix: e.target.value.toUpperCase() })
                            }
                            className="w-full px-3 py-1.5 text-xs font-mono uppercase border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                        </div>

                        {/* Add MRN type selector row */}
                        <div className="flex items-center gap-2 pt-2">
                          <select
                            value={selectedNomTypeToAdd}
                            onChange={(e) => setSelectedNomTypeToAdd(e.target.value)}
                            className="px-3 py-1.5 text-xs border border-slate-300 rounded bg-white text-slate-800"
                          >
                            <option value="Inward Request">Inward Request</option>
                            <option value="Outward Request">Outward Request</option>
                            <option value="MRN">MRN (Material Receipt Note)</option>
                            <option value="Material Issue">Material Issue</option>
                            <option value="Transfer Order">Transfer Order</option>
                            <option value="Gate Pass">Gate Pass</option>
                            <option value="Stock Adjustment">Stock Adjustment</option>
                          </select>

                          <button
                            type="button"
                            onClick={() => handleAddNomenclatureRule()}
                            className="px-4 py-1.5 bg-[#1E63C4] hover:bg-[#1853a8] text-white rounded text-xs font-bold shadow transition-colors cursor-pointer"
                          >
                            Add
                          </button>

                          <button
                            type="button"
                            onClick={handleAddAllNomenclatureTypes}
                            className="text-xs text-blue-600 hover:text-blue-800 font-semibold ml-2 cursor-pointer"
                          >
                            See all types
                          </button>
                        </div>

                        {/* Configured Document Type Cards */}
                        <div className="space-y-4 pt-2">
                          {whFormData.nomenclature.map((rule) => {
                            const exampleText = generatePreview(rule);

                            return (
                              <div
                                key={rule.id}
                                className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-xs"
                              >
                                {/* Card Header */}
                                <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                                  <span className="text-xs font-bold text-slate-900">{rule.type}</span>
                                  {whFormData.nomenclature.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveNomenclatureRule(rule.id)}
                                      className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                                      title="Remove document configuration"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>

                                <div className="p-5 space-y-4 text-xs">
                                  {/* Grid of Inputs: Prefix, Warehouse Code, Series, Separator */}
                                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                                    {/* Prefix */}
                                    <div>
                                      <label className="block text-slate-600 font-semibold mb-1">Prefix</label>
                                      <input
                                        type="text"
                                        placeholder="e.g. GRN"
                                        value={rule.prefix}
                                        onChange={(e) =>
                                          handleUpdateNomenclatureRule(rule.id, {
                                            prefix: e.target.value.toUpperCase(),
                                          })
                                        }
                                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono uppercase focus:ring-1 focus:ring-blue-500"
                                      />
                                    </div>

                                    {/* Warehouse Code */}
                                    <div>
                                      <label className="block text-slate-600 font-semibold mb-1">
                                        Warehouse Code
                                      </label>
                                      <input
                                        type="text"
                                        placeholder={whFormData.code || 'WH1'}
                                        disabled={rule.no_warehouse_code}
                                        value={rule.warehouse_code}
                                        onChange={(e) =>
                                          handleUpdateNomenclatureRule(rule.id, {
                                            warehouse_code: e.target.value.toUpperCase(),
                                          })
                                        }
                                        className={`w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono uppercase focus:ring-1 focus:ring-blue-500 ${
                                          rule.no_warehouse_code ? 'bg-slate-100 text-slate-400 line-through' : ''
                                        }`}
                                      />
                                      <div className="flex items-center gap-1.5 mt-1.5">
                                        <input
                                          type="checkbox"
                                          id={`noCode-${rule.id}`}
                                          checked={rule.no_warehouse_code}
                                          onChange={(e) =>
                                            handleUpdateNomenclatureRule(rule.id, {
                                              no_warehouse_code: e.target.checked,
                                            })
                                          }
                                          className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                        />
                                        <label
                                          htmlFor={`noCode-${rule.id}`}
                                          className="text-[11px] text-slate-600 select-none cursor-pointer"
                                        >
                                          No code
                                        </label>
                                      </div>
                                    </div>

                                    {/* Series */}
                                    <div>
                                      <label className="block text-slate-600 font-semibold mb-1">Series</label>
                                      <select
                                        value={rule.series}
                                        onChange={(e) =>
                                          handleUpdateNomenclatureRule(rule.id, { series: e.target.value })
                                        }
                                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white focus:ring-1 focus:ring-blue-500"
                                      >
                                        <option value="Short Year (YY)">Short Year (YY)</option>
                                        <option value="Full Year (YYYY)">Full Year (YYYY)</option>
                                        <option value="Financial Year (YY-YY)">Financial Year (YY-YY)</option>
                                        <option value="Sequential Only">Sequential Only</option>
                                      </select>
                                    </div>

                                    {/* Separator */}
                                    <div>
                                      <label className="block text-slate-600 font-semibold mb-1">Separator</label>
                                      <select
                                        value={rule.separator}
                                        onChange={(e) =>
                                          handleUpdateNomenclatureRule(rule.id, { separator: e.target.value })
                                        }
                                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono focus:ring-1 focus:ring-blue-500"
                                      >
                                        <option value="/">/ (Slash)</option>
                                        <option value="-">- (Hyphen)</option>
                                        <option value="_">_ (Underscore)</option>
                                        <option value=".">. (Dot)</option>
                                        <option value="None">None</option>
                                      </select>
                                    </div>
                                  </div>

                                  {/* Order Pills */}
                                  <div>
                                    <div className="text-slate-600 font-semibold mb-1.5">Order</div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      {rule.order.map((item, idx) => (
                                        <div
                                          key={item}
                                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-100 border border-slate-300 font-medium text-slate-700 select-none shadow-2xs"
                                        >
                                          <span>{item}</span>
                                          <div className="flex items-center gap-0.5 ml-1">
                                            <button
                                              type="button"
                                              disabled={idx === 0}
                                              onClick={() => handleMoveOrderItem(rule.id, idx, 'left')}
                                              className="p-0.5 rounded hover:bg-slate-200 text-slate-500 disabled:opacity-30 cursor-pointer"
                                              title="Move left"
                                            >
                                              <ChevronLeft className="w-3 h-3" />
                                            </button>
                                            <button
                                              type="button"
                                              disabled={idx === rule.order.length - 1}
                                              onClick={() => handleMoveOrderItem(rule.id, idx, 'right')}
                                              className="p-0.5 rounded hover:bg-slate-200 text-slate-500 disabled:opacity-30 cursor-pointer"
                                              title="Move right"
                                            >
                                              <ChevronRight className="w-3 h-3" />
                                            </button>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>

                                  {/* EXAMPLE Box */}
                                  <div className="p-3.5 bg-slate-900 text-white rounded-lg flex items-center justify-between">
                                    <div>
                                      <div className="text-[10px] tracking-wider text-slate-400 font-bold uppercase mb-0.5">
                                        EXAMPLE
                                      </div>
                                      <div className="text-sm font-mono font-bold tracking-wide text-emerald-400">
                                        {exampleText}
                                      </div>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() => handleRetryExample(rule.id)}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 text-xs font-semibold text-blue-200 transition-colors cursor-pointer"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      <span>Retry</span>
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Submit Button on Nomenclature Tab */}
                        <div className="pt-6 border-t border-slate-200 flex justify-end">
                          <button
                            type="button"
                            onClick={() => handleSaveWarehouse()}
                            disabled={submittingWh}
                            className="px-6 py-2 bg-[#1E63C4] hover:bg-[#1853a8] text-white rounded text-xs font-bold shadow transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {submittingWh ? 'Saving...' : 'Submit'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
