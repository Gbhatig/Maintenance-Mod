'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useSiteContext } from '@/context/SiteContext';
import { useCurrentUser } from '@/context/UserContext';
import { parseCsvText } from '@/lib/csv-parser';
import { COMMON_UNITS } from '@/lib/units';
import {
  RefreshCw,
  Plus,
  Upload,
  Download,
  LayoutGrid,
  MoreVertical,
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Edit,
  Trash2,
  Copy,
  CheckCircle2,
  AlertCircle,
  Filter,
  X,
  GripVertical,
  ChevronDown,
  FileText,
  Check,
  Building2,
  Tag,
  Info,
  ArrowLeft,
  PlusCircle,
  GitBranch,
} from 'lucide-react';

interface ItemGroup {
  id: string;
  code: string;
  name: string;
  description?: string;
  profile?: string;
  item_type?: string;
  unit?: string;
  site_id?: string;
  site?: { id: string; name: string; code: string } | null;
  mandatory_expiry?: boolean;
  set_nomenclature?: boolean;
  set_swappable?: boolean;
  attributes?: GroupAttribute[];
  purchase_category?: string;
  sale_category?: string;
  tolerance?: number;
  items_count?: number;
  created_at?: string;
}

interface GroupAttribute {
  name: string;
  type: string;
  derived: boolean;
  precision: string;
  values: string[];
  required: boolean;
  productAttribute: boolean;
}

interface Item {
  id: string;
  item_code: string;
  name: string;
  short_name?: string | null;
  description?: string | null;
  item_group_id: string;
  item_group: ItemGroup;
  site_id?: string | null;
  site?: { id: string; name: string; code: string } | null;
  attributes: Record<string, string>;
  unit: string;
  alt_uom?: string | null;
  uom_conversion?: number | null;
  uom_relation?: string | null;
  item_type: string;
  purchase_category?: string | null;
  sale_category?: string | null;
  inward_tolerance?: number | null;
  hsn_sac_code?: string | null;
  gst_rate?: number | null;
  linked_partners?: string | null;
  subcontracted: boolean;
  expected_life_hours?: number | null;
  warning_threshold_pct?: number | null;
  early_failure_threshold_pct?: number | null;
  max_calendar_days?: number | null;
  created_by?: string;
  updated_by?: string;
  created_at: string;
  updated_at: string;
}

interface ColumnConfig {
  key: string;
  label: string;
  visible: boolean;
  canHide?: boolean;
}

const DEFAULT_COLUMNS: ColumnConfig[] = [
  { key: 'item_details', label: 'Item Details', visible: true, canHide: false },
  { key: 'item_group', label: 'Item Group', visible: true, canHide: true },
  { key: 'units', label: 'Unit', visible: true, canHide: true },
  { key: 'item_type', label: 'Item Type', visible: true, canHide: true },
  { key: 'bom_status', label: 'BOM Status', visible: true, canHide: true },
  { key: 'purchase_category', label: 'Purchase Category', visible: false, canHide: true },
  { key: 'sale_category', label: 'Sale Category', visible: false, canHide: true },
  { key: 'inward_tolerance', label: 'Inward Tolerance', visible: false, canHide: true },
  { key: 'ref_id', label: 'Reference Id', visible: true, canHide: true },
  { key: 'created', label: 'Created', visible: true, canHide: true },
  { key: 'updated', label: 'Last Updated', visible: true, canHide: true },
  { key: 'short_name', label: 'Short Name', visible: false, canHide: true },
  { key: 'attributes', label: 'Attributes', visible: true, canHide: true },
  { key: 'expected_life_hours', label: 'Life (Hours)', visible: false, canHide: true },
  { key: 'alt_uom', label: 'Alt UOM (Purchase)', visible: false, canHide: true },
  { key: 'uom_relation', label: 'UOM Relation', visible: false, canHide: true },
  { key: 'hsn_sac_code', label: 'HSN/SAC Code', visible: false, canHide: true },
  { key: 'gst_rate', label: 'GST Rate', visible: false, canHide: true },
  { key: 'linked_partners', label: 'Linked Partners', visible: false, canHide: true },
  { key: 'subcontracted', label: 'Subcontracted', visible: false, canHide: true },
];

const SITE_TAB_COLUMN_KEYS = [
  'item_details',
  'item_type',
  'units',
  'attributes',
  'item_group',
  'bom_status',
  'created',
  'updated',
];

const ALL_TAB_COLUMN_KEYS = [
  'item_details',
  'item_type',
  'units',
  'attributes',
  'item_group',
  'bom_status',
  'created',
  'updated',
];

const ITEM_TYPE_SHORT_LABELS: Record<string, string> = {
  MANUFACTURED: 'FG',
  RAW_MATERIAL: 'RM',
  WIP: 'SFG',
  TRADING: 'TRD',
};

export default function ItemsMasterPage() {
  const { activeSiteId, setActiveSiteId } = useSiteContext();
  const { hasPermission } = useCurrentUser();
  const canBulkCsvItems = hasPermission('MASTERS_ITEMS', 'canBulkCsvImportExport');
  const [items, setItems] = useState<Item[]>([]);
  const [itemGroups, setItemGroups] = useState<ItemGroup[]>([]);
  const [sites, setSites] = useState<any[]>([]);
  const [vendors, setVendors] = useState<any[]>([]);
  const [isOtherVendor, setIsOtherVendor] = useState(false);
  const [selectedSiteId, setSelectedSiteId] = useState<string>(activeSiteId || 'ALL');

  // Sync selectedSiteId with global SiteContext
  useEffect(() => {
    if (activeSiteId) {
      setSelectedSiteId(activeSiteId);
    } else {
      setSelectedSiteId('ALL');
    }
  }, [activeSiteId]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'items' | 'item_groups'>('items');
  const [activeSubTab, setActiveSubTab] = useState<'site' | 'all'>('site');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGroupFilter, setSelectedGroupFilter] = useState('');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState('');
  const [bomFilterOnly, setBomFilterOnly] = useState(false);
  const [processFilterOnly, setProcessFilterOnly] = useState(false);
  const [showFilterBar, setShowFilterBar] = useState(false);
  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([]);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);
  const [sortColumn, setSortColumn] = useState<string>('created_at');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [groupSortColumn, setGroupSortColumn] = useState<string>('created_at');
  const [groupSortDirection, setGroupSortDirection] = useState<'asc' | 'desc'>('desc');
  const [columnSearchOpen, setColumnSearchOpen] = useState<Record<string, boolean>>({});
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});

  // Customize Table View Drawer State
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [hasCustomColumns, setHasCustomColumns] = useState(false);
  const [columns, setColumns] = useState<ColumnConfig[]>(DEFAULT_COLUMNS);
  const [tempColumns, setTempColumns] = useState<ColumnConfig[]>(DEFAULT_COLUMNS);
  const [resizeMode, setResizeMode] = useState(false);
  const [editingColKey, setEditingColKey] = useState<string | null>(null);
  const [editingColLabel, setEditingColLabel] = useState('');

  // Menus State
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [isNewMenuOpen, setIsNewMenuOpen] = useState(false);
  const [openActionRowId, setOpenActionRowId] = useState<string | null>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const newMenuRef = useRef<HTMLDivElement>(null);
  const actionMenuRef = useRef<HTMLDivElement>(null);

  // Close menus when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (newMenuRef.current && !newMenuRef.current.contains(e.target as Node)) {
        setIsNewMenuOpen(false);
      }
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setIsMoreMenuOpen(false);
      }
      if (actionMenuRef.current && !actionMenuRef.current.contains(e.target as Node)) {
        setOpenActionRowId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Modal State for Add / Edit Item
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemFormData, setItemFormData] = useState({
    item_code: '',
    name: '',
    short_name: '',
    description: '',
    item_group_id: '',
    site_id: '',
    unit: '',
    alt_uom: '',
    uom_conversion: '' as any,
    uom_relation: '',
    item_type: '',
    inward_tolerance: '' as any,
    hsn_sac_code: '',
    gst_rate: '' as any,
    linked_partners: '',
    subcontracted: false,
    expected_life_hours: '' as any,
    warning_threshold_pct: '80' as any,
    early_failure_threshold_pct: '80' as any,
    max_calendar_days: '' as any,
    groupAttributesValues: {} as Record<string, string>,
    attributesList: [{ key: '', value: '' }],
  });
  const [itemFormErrors, setItemFormErrors] = useState<Record<string, string>>({});
  const [submittingItem, setSubmittingItem] = useState(false);

  // Full-page Add/Edit Item Group form state
  const [showGroupForm, setShowGroupForm] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false); // kept for backward compat
  const [groupFormData, setGroupFormData] = useState({
    code: '',
    name: '',
    description: '',
    profile: '',
    item_type: '',
    unit: '',
    site_id: '',
    mandatory_expiry: false,
    set_nomenclature: false,
    set_swappable: false,
    purchase_category: '',
    sale_category: '',
    tolerance: '' as any,
  });
  const [groupAttributes, setGroupAttributes] = useState<GroupAttribute[]>([
    { name: '', type: 'Text', derived: false, precision: '-', values: [], required: false, productAttribute: false },
  ]);
  const [showPurchaseSaleConfig, setShowPurchaseSaleConfig] = useState(false);
  const [groupFormErrors, setGroupFormErrors] = useState<Record<string, string>>({});
  const [submittingGroup, setSubmittingGroup] = useState(false);

  // Modal State for CSV Import (Items)
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importPreviewData, setImportPreviewData] = useState<any[]>([]);
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  // Modal State for CSV Import (Item Groups)
  const [isGroupImportModalOpen, setIsGroupImportModalOpen] = useState(false);
  const [groupImportFile, setGroupImportFile] = useState<File | null>(null);
  const [groupImportPreviewData, setGroupImportPreviewData] = useState<any[]>([]);
  const [groupImportError, setGroupImportError] = useState<string | null>(null);
  const [groupImporting, setGroupImporting] = useState(false);

  // Delete Confirmation Modal State
  const [deleteConfirmation, setDeleteConfirmation] = useState<{
    isOpen: boolean;
    ids: string[];
    title: string;
    message: string;
    entityType?: 'items' | 'groups';
  }>({
    isOpen: false,
    ids: [],
    title: '',
    message: '',
    entityType: 'items',
  });

  // Success / Alert banner
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showNotification = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  // Load saved column preferences from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('mm_items_table_columns_v4');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setColumns(parsed);
          setTempColumns(parsed);
          setHasCustomColumns(true);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  // Close menus on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target as Node)) {
        setIsMoreMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const fetchItemGroups = async (siteId?: string) => {
    try {
      const sId = siteId !== undefined ? siteId : selectedSiteId;
      const url = sId && sId !== 'ALL' ? `/api/v1/item-groups?site_id=${encodeURIComponent(sId)}` : '/api/v1/item-groups';
      const res = await fetch(url);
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

  const fetchVendors = async () => {
    try {
      const res = await fetch('/api/v1/vendors');
      if (res.ok) {
        const json = await res.json();
        setVendors(json.data || []);
      }
    } catch (err) {
      console.error('Fetch vendors error:', err);
    }
  };

  const fetchItems = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.append('page_size', '5000');
      if (activeSubTab === 'all') {
        params.append('all_sites', 'true');
      } else if (selectedSiteId && selectedSiteId !== 'ALL') {
        params.append('site_id', selectedSiteId);
      }
      if (selectedGroupFilter) {
        params.append('item_group_id', selectedGroupFilter);
      }
      if (selectedTypeFilter) {
        params.append('q_type', selectedTypeFilter);
      }
      if (searchQuery.trim()) {
        params.append('q', searchQuery.trim());
      }
      if (sortColumn) {
        params.append('sort_by', sortColumn);
        params.append('sort_dir', sortDirection);
      }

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
    fetchVendors();
  }, []);

  useEffect(() => {
    fetchItems();
    fetchItemGroups();
  }, [selectedSiteId, activeSubTab, selectedGroupFilter, selectedTypeFilter, sortColumn, sortDirection]);

  // Debounced search query
  useEffect(() => {
    const handler = setTimeout(() => {
      fetchItems();
    }, 300);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  // Sorting Handler
  const handleSort = (key: string) => {
    if (sortColumn === key) {
      if (sortDirection === 'asc') {
        setSortDirection('desc');
      } else {
        setSortColumn('created_at');
        setSortDirection('desc');
      }
    } else {
      setSortColumn(key);
      setSortDirection('asc');
    }
  };

  // Open Drawer and copy current columns to temporary edit state
  const handleOpenDrawer = () => {
    const activeKeys = activeSubTab === 'all' ? ALL_TAB_COLUMN_KEYS : SITE_TAB_COLUMN_KEYS;
    const baseCols = hasCustomColumns
      ? columns
      : columns.map((c) => ({ ...c, visible: activeKeys.includes(c.key) }));
    setTempColumns(JSON.parse(JSON.stringify(baseCols)));
    setEditingColKey(null);
    setIsDrawerOpen(true);
  };

  // Apply Changes from Drawer
  const handleApplyDrawerChanges = () => {
    setColumns(tempColumns);
    setHasCustomColumns(true);
    localStorage.setItem('mm_items_table_columns_v4', JSON.stringify(tempColumns));
    setIsDrawerOpen(false);
    showNotification('Table view updated successfully');
  };

  // Reset Drawer Changes to Default
  const handleResetDrawerChanges = () => {
    setTempColumns(DEFAULT_COLUMNS);
    setColumns(DEFAULT_COLUMNS);
    setHasCustomColumns(false);
    localStorage.removeItem('mm_items_table_columns_v4');
    setIsDrawerOpen(false);
    showNotification('Table view reset to default');
  };

  // Reordering in drawer
  const moveColumn = (index: number, direction: 'up' | 'down') => {
    const newIdx = direction === 'up' ? index - 1 : index + 1;
    if (newIdx < 0 || newIdx >= tempColumns.length) return;
    const updated = [...tempColumns];
    const [moved] = updated.splice(index, 1);
    updated.splice(newIdx, 0, moved);
    setTempColumns(updated);
  };

  // Toggle visibility in drawer
  const toggleColumnVisibility = (key: string) => {
    setTempColumns((prev) =>
      prev.map((c) => (c.key === key ? { ...c, visible: !c.visible } : c))
    );
  };

  // Save renamed column label
  const handleSaveRename = (key: string) => {
    if (!editingColLabel.trim()) return;
    setTempColumns((prev) =>
      prev.map((c) => (c.key === key ? { ...c, label: editingColLabel.trim() } : c))
    );
    setEditingColKey(null);
    setEditingColLabel('');
  };

  // Checkbox selection logic
  const isAllSelected = items.length > 0 && selectedRowIds.length === items.length;
  const handleSelectAll = () => {
    if (isAllSelected) {
      setSelectedRowIds([]);
    } else {
      setSelectedRowIds(items.map((i) => i.id));
    }
  };

  const handleToggleRow = (id: string) => {
    setSelectedRowIds((prev) =>
      prev.includes(id) ? prev.filter((rowId) => rowId !== id) : [...prev, id]
    );
  };

  // Format dates nicely
  const formatDate = (isoStr: string) => {
    if (!isoStr) return '-';
    try {
      const d = new Date(isoStr);
      return (
        d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) +
        ', ' +
        d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
      );
    } catch {
      return isoStr;
    }
  };

  // Format date/time matching table spec: e.g. "31 Aug 2026 17:38"
  const formatDateTimeDisplay = (isoStr?: string) => {
    if (!isoStr) return '-';
    try {
      const d = new Date(isoStr);
      if (isNaN(d.getTime())) return '-';
      const day = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
      const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
      return `${day} ${time}`;
    } catch {
      return '-';
    }
  };

  const handleSortGroup = (col: string) => {
    if (groupSortColumn === col) {
      setGroupSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setGroupSortColumn(col);
      setGroupSortDirection('asc');
    }
  };

  const toggleColumnSearch = (colKey: string) => {
    setColumnSearchOpen((prev) => ({
      ...prev,
      [colKey]: !prev[colKey],
    }));
  };

  // Handle "Use Default Group" from + NEW dropdown (Image 2)
  const handleUseDefaultGroup = () => {
    setIsNewMenuOpen(false);
    setEditingGroupId(null);
    const activeSiteObj = sites.find((s) => s.id === selectedSiteId) || (sites.length > 0 ? sites[0] : null);
    setGroupFormData({
      code: 'GRP_DEFAULT',
      name: 'Standard Production Group',
      description: 'Default WIP item group with standard tolerances',
      profile: 'General',
      item_type: 'WIP',
      unit: 'pc',
      site_id: activeSiteObj?.id || '',
      mandatory_expiry: false,
      set_nomenclature: false,
      set_swappable: false,
      purchase_category: '',
      sale_category: '',
      tolerance: 0,
    });
    setGroupAttributes([
      { name: 'Grade', type: 'Text', derived: false, precision: '-', values: [], required: false, productAttribute: true },
      { name: 'Length', type: 'Number', derived: false, precision: '2', values: [], required: false, productAttribute: true },
    ]);
    setShowPurchaseSaleConfig(false);
    setGroupFormErrors({});
    setShowGroupForm(true);
  };

  // Handle "Copy Item Group" from row ⋮ dropdown (Image 3)
  const handleDuplicateGroup = (group: ItemGroup) => {
    setOpenActionRowId(null);
    setEditingGroupId(null);
    const activeSiteObj = sites.find((s) => s.id === selectedSiteId) || (sites.length > 0 ? sites[0] : null);
    setGroupFormData({
      code: `${group.code || ''}_COPY`,
      name: `${group.name || ''} (Copy)`,
      description: group.description || '',
      profile: group.profile || '',
      item_type: group.item_type || 'WIP',
      unit: group.unit || 'pc',
      site_id: group.site_id || activeSiteObj?.id || '',
      mandatory_expiry: Boolean(group.mandatory_expiry),
      set_nomenclature: Boolean(group.set_nomenclature),
      set_swappable: Boolean(group.set_swappable),
      purchase_category: group.purchase_category || '',
      sale_category: group.sale_category || '',
      tolerance: group.tolerance || 0,
    });
    setGroupAttributes(
      group.attributes && Array.isArray(group.attributes) && group.attributes.length > 0
        ? JSON.parse(JSON.stringify(group.attributes))
        : [{ name: '', type: 'Text', derived: false, precision: '-', values: [], required: false, productAttribute: false }]
    );
    setShowPurchaseSaleConfig(Boolean(group.purchase_category || group.sale_category || group.tolerance));
    setGroupFormErrors({});
    setShowGroupForm(true);
  };

  const downloadCsvFile = (filename: string, csvContent: string) => {
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // 1. CSV EXPORT (Real dynamic browser download)
  const handleExportCSV = (targetGroup?: ItemGroup) => {
    const timestamp = new Date().toISOString().split('T')[0];
    const siteSuffix = selectedSiteId && selectedSiteId !== 'ALL' ? `_${selectedSiteId}` : '';

    if (activeTab === 'item_groups' || targetGroup) {
      const groupsToExport = targetGroup
        ? [targetGroup]
        : selectedGroupIds.length > 0
          ? filteredItemGroups.filter((g) => selectedGroupIds.includes(g.id))
          : filteredItemGroups;
      if (groupsToExport.length === 0) {
        showNotification('No item groups available to export for selected site', 'error');
        return;
      }

      const headers = ['Group Code', 'Group Name', 'Item Type', 'Unit', 'Site', 'Tolerance', 'Items Count', 'Description'].map((c) => `"${c}"`).join(',');
      const rows = groupsToExport.map((g) => [
        `"${g.code || ''}"`,
        `"${(g.name || '').replace(/"/g, '""')}"`,
        `"${g.item_type || ''}"`,
        `"${g.unit || ''}"`,
        `"${g.site?.name ? `${g.site.name} (${g.site.code})` : 'All Sites'}"`,
        `"${g.tolerance ? `±${g.tolerance}%` : '0%'}"`,
        g.items_count || 0,
        `"${(g.description || '').replace(/"/g, '""')}"`,
      ].join(','));

      const filename = targetGroup
        ? `item_group_${(targetGroup.code || targetGroup.name || 'export').replace(/[^a-zA-Z0-9_-]/g, '_')}_${timestamp}.csv`
        : `item_groups_export${siteSuffix}_${timestamp}.csv`;
      downloadCsvFile(filename, [headers, ...rows].join('\n'));
      showNotification(`Exported ${groupsToExport.length} item group${groupsToExport.length === 1 ? '' : 's'} to CSV`);
      return;
    }

    const activeColumns = columns.filter((c) => c.visible);
    let exportItems =
      selectedRowIds.length > 0
        ? items.filter((i) => selectedRowIds.includes(i.id))
        : items;

    // Enforce site-specific export when viewing a specific site tab
    if (activeSubTab !== 'all' && selectedSiteId && selectedSiteId !== 'ALL') {
      exportItems = exportItems.filter((i) => i.site_id === selectedSiteId);
    }

    if (exportItems.length === 0) {
      showNotification('No items available to export for selected site', 'error');
      return;
    }

    const headers = activeColumns.map((c) => `"${c.label.replace(/"/g, '""')}"`).join(',');

    const rows = exportItems.map((item) => {
      return activeColumns
        .map((col) => {
          let val = '';
          switch (col.key) {
            case 'item_details':
              val = `${item.item_code} - ${item.name} (${item.item_type})`;
              break;
            case 'short_name':
              val = item.short_name || '';
              break;
            case 'item_group':
              val = item.item_group?.name || '';
              break;
            case 'attributes':
              val = Object.entries(item.attributes || {})
                .map(([k, v]) => `${k}:${v}`)
                .join('; ');
              break;
            case 'units':
              val = item.unit || '';
              break;
            case 'alt_uom':
              val = item.alt_uom || '';
              break;
            case 'uom_relation':
              val = item.uom_relation || (item.alt_uom ? `1 ${item.alt_uom} = ${item.uom_conversion || 1} ${item.unit}` : '');
              break;
            case 'hsn_sac_code':
              val = item.hsn_sac_code || '';
              break;
            case 'gst_rate':
              val = item.gst_rate !== null && item.gst_rate !== undefined ? `${item.gst_rate}%` : '';
              break;
            case 'linked_partners':
              val = item.linked_partners || '';
              break;
            case 'subcontracted':
              val = item.subcontracted ? 'Yes' : 'No';
              break;
            case 'inward_tolerance':
              val = item.inward_tolerance ? `±${item.inward_tolerance}%` : '0%';
              break;
            case 'created':
              val = `${formatDate(item.created_at)} by ${item.created_by || 'Admin'}`;
              break;
            case 'updated':
              val = `${formatDate(item.updated_at)} by ${item.updated_by || 'Admin'}`;
              break;
            default:
              val = '';
          }
          return `"${val.replace(/"/g, '""')}"`;
        })
        .join(',');
    });

    downloadCsvFile(`items_export${siteSuffix}_${timestamp}.csv`, [headers, ...rows].join('\n'));
    showNotification(`Exported ${exportItems.length} items to CSV`);
  };

  // Download Sample Template CSV
  const handleDownloadTemplate = () => {
    const headers = [
      'Item Code',
      'Item Name',
      'Short Name',
      'Item Group',
      'Item Type',
      'Units',
      'Alt UOM (Purchase)',
      'Inward Tolerance',
      'HSN/SAC Code',
      'GST Rate',
      'Linked Partners',
      'Subcontracted',
      'Attributes',
      'Description',
    ].join(',');

    const sampleRow = [
      'ITM-9901',
      'Hex Bolt M12 x 50mm',
      'Hex Bolt M12',
      'Fasteners',
      'RAW_MATERIAL',
      'Pcs',
      'Box',
      '5',
      '7318',
      '18',
      'SUPP-001',
      'No',
      '{"Material":"SS 304","Finish":"Zinc"}',
      'High tensile bolt',
    ]
      .map((val) => `"${val}"`)
      .join(',');

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers, sampleRow].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', 'items_import_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showNotification('Sample template downloaded');
  };

  // 2. CSV IMPORT HANDLERS
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFile(file);
    setImportError(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const text = evt.target?.result as string;
        const { rows: parsedRows } = parseCsvText(text);
        setImportPreviewData(parsedRows);
      } catch (err: any) {
        setImportError(`Failed to parse CSV file: ${err.message}`);
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = async () => {
    if (importPreviewData.length === 0) {
      setImportError('No valid data rows found in CSV');
      return;
    }

    setImporting(true);
    setImportError(null);
    try {
      const res = await fetch('/api/v1/items/bulk-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: importPreviewData }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || 'Import failed');
      }

      showNotification(`Successfully imported ${data.importedCount} items!`);
      setIsImportModalOpen(false);
      setImportFile(null);
      setImportPreviewData([]);
      await Promise.all([fetchItems(), fetchItemGroups()]);
    } catch (err: any) {
      setImportError(err.message || 'Error importing CSV');
    } finally {
      setImporting(false);
    }
  };

  // Download Sample Template CSV for Item Groups
  const handleDownloadGroupTemplate = () => {
    const headers = [
      'Group Code',
      'Group Name',
      'Item Type',
      'Unit',
      'Site Code / ID',
      'Description',
      'Tolerance',
    ].join(',');

    const sampleRows = [
      ['RM-ST', 'Structural Steel', 'RAW_MATERIAL', 'Kg', selectedSiteId && selectedSiteId !== 'ALL' ? selectedSiteId : '', 'Raw steel beams and angles', '5'],
      ['FAST', 'Fasteners & Bolts', 'RAW_MATERIAL', 'Pcs', selectedSiteId && selectedSiteId !== 'ALL' ? selectedSiteId : '', 'Bolts, nuts, washers', '2'],
    ]
      .map((row) => row.map((val) => `"${val}"`).join(','))
      .join('\n');

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers, sampleRows].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', 'item_groups_import_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showNotification('Sample item groups template downloaded');
  };

  const handleGroupFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setGroupImportFile(file);
    setGroupImportError(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const text = evt.target?.result as string;
        const { rows: parsedRows } = parseCsvText(text);
        for (const rowObj of parsedRows) {
          // Default to selected site if none provided in row
          if (!rowObj['Site Code / ID'] && !rowObj['site_id'] && selectedSiteId && selectedSiteId !== 'ALL') {
            rowObj['site_id'] = selectedSiteId;
          }
        }

        setGroupImportPreviewData(parsedRows);
      } catch (err: any) {
        setGroupImportError(`Failed to parse CSV file: ${err.message}`);
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmGroupImport = async () => {
    if (groupImportPreviewData.length === 0) {
      setGroupImportError('No valid data rows found in CSV');
      return;
    }

    setGroupImporting(true);
    setGroupImportError(null);
    try {
      const res = await fetch('/api/v1/item-groups/bulk-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ groups: groupImportPreviewData }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || 'Item group import failed');
      }

      showNotification(`Successfully imported ${data.importedCount} item groups!`);
      setIsGroupImportModalOpen(false);
      setGroupImportFile(null);
      setGroupImportPreviewData([]);
      await Promise.all([fetchItemGroups(), fetchItems()]);
    } catch (err: any) {
      setGroupImportError(err.message || 'Error importing CSV');
    } finally {
      setGroupImporting(false);
    }
  };

  // 3. BULK DELETE & SINGLE DELETE
  const handleOpenBulkDelete = () => {
    setIsMoreMenuOpen(false);
    if (activeTab === 'item_groups') {
      if (selectedGroupIds.length === 0) {
        showNotification('Please select item groups using the checkboxes first', 'error');
        return;
      }
      setDeleteConfirmation({
        isOpen: true,
        ids: selectedGroupIds,
        title: `Delete ${selectedGroupIds.length} Item Group(s)`,
        message: `Are you sure you want to delete these ${selectedGroupIds.length} selected item group(s)? Note: Groups with linked items cannot be deleted.`,
        entityType: 'groups',
      });
      return;
    }

    if (selectedRowIds.length === 0) {
      showNotification('Please select items using the checkboxes first', 'error');
      return;
    }
    setDeleteConfirmation({
      isOpen: true,
      ids: selectedRowIds,
      title: `Delete ${selectedRowIds.length} Items`,
      message: `Are you sure you want to delete these ${selectedRowIds.length} selected items? This action cannot be undone.`,
      entityType: 'items',
    });
  };

  const handleOpenSingleDelete = (item: Item) => {
    setDeleteConfirmation({
      isOpen: true,
      ids: [item.id],
      title: `Delete Item: ${item.name}`,
      message: `Are you sure you want to delete "${item.name}" (${item.item_code})?`,
      entityType: 'items',
    });
  };

  const handleExecuteDelete = async () => {
    try {
      if (deleteConfirmation.entityType === 'groups') {
        let deletedCount = 0;
        const failedErrors: string[] = [];

        for (const groupId of deleteConfirmation.ids) {
          try {
            const res = await fetch(`/api/v1/item-groups/${groupId}`, { method: 'DELETE' });
            const data = res.status === 204 ? {} : await res.json().catch(() => ({}));
            if (res.ok) {
              deletedCount++;
            } else {
              failedErrors.push(data.error?.message || `Group ID ${groupId} failed`);
            }
          } catch (e: any) {
            failedErrors.push(e.message || `Group ID ${groupId} failed`);
          }
        }

        if (deletedCount > 0) {
          showNotification(`Deleted ${deletedCount} item group(s) successfully`);
          setSelectedGroupIds((prev) => prev.filter((id) => !deleteConfirmation.ids.includes(id)));
        }
        if (failedErrors.length > 0) {
          showNotification(`Some groups could not be deleted: ${failedErrors.join('; ')}`, 'error');
        }

        setDeleteConfirmation({ isOpen: false, ids: [], title: '', message: '', entityType: 'items' });
        await Promise.all([fetchItems(), fetchItemGroups()]);
        return;
      }

      // Default: bulk delete items
      const res = await fetch('/api/v1/items/bulk-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: deleteConfirmation.ids }),
      });

      if (!res.ok) {
        throw new Error('Failed to delete items');
      }

      showNotification(`Deleted ${deleteConfirmation.ids.length} item(s) successfully`);
      setSelectedRowIds((prev) => prev.filter((id) => !deleteConfirmation.ids.includes(id)));
      setDeleteConfirmation({ isOpen: false, ids: [], title: '', message: '', entityType: 'items' });
      await Promise.all([fetchItems(), fetchItemGroups()]);
    } catch (err: any) {
      showNotification(err.message, 'error');
    }
  };

  // 4. ADD / EDIT / DUPLICATE ITEM
  const handleOpenCreateItem = () => {
    setEditingItemId(null);
    const targetGroup = selectedGroupFilter ? itemGroups.find((g) => g.id === selectedGroupFilter) : null;
    const initialGroupAttrs: Record<string, string> = {};
    if (targetGroup?.attributes && Array.isArray(targetGroup.attributes)) {
      targetGroup.attributes.forEach((a) => {
        initialGroupAttrs[a.name] = '';
      });
    }

    setItemFormData({
      item_code: '',
      name: '',
      short_name: '',
      description: '',
      item_group_id: '',
      site_id: '',
      unit: '',
      alt_uom: '',
      uom_conversion: '' as any,
      uom_relation: '',
      item_type: '',
      inward_tolerance: '' as any,
      hsn_sac_code: '',
      gst_rate: '' as any,
      linked_partners: '',
      subcontracted: false,
      expected_life_hours: '',
      warning_threshold_pct: '80',
      early_failure_threshold_pct: '80',
      max_calendar_days: '',
      groupAttributesValues: initialGroupAttrs,
      attributesList: [{ key: '', value: '' }],
    });
    setItemFormErrors({});
    setIsOtherVendor(false);
    setIsItemModalOpen(true);
  };

  const handleOpenEditItem = (item: Item) => {
    setEditingItemId(item.id);
    const itemGroup = itemGroups.find((g) => g.id === item.item_group_id);
    const groupAttrNames = new Set((itemGroup?.attributes || []).map((a) => a.name));

    const groupAttrsVal: Record<string, string> = {};
    const customAttrList: { key: string; value: string }[] = [];

    // Pre-populate group attributes
    if (itemGroup?.attributes && Array.isArray(itemGroup.attributes)) {
      itemGroup.attributes.forEach((a) => {
        groupAttrsVal[a.name] = (item.attributes && item.attributes[a.name]) ? String(item.attributes[a.name]) : '';
      });
    }

    // Put remaining into custom attributes
    Object.entries(item.attributes || {}).forEach(([key, value]) => {
      if (!groupAttrNames.has(key)) {
        customAttrList.push({ key, value: String(value) });
      }
    });

    setItemFormData({
      item_code: item.item_code,
      name: item.name,
      short_name: item.short_name || '',
      description: item.description || '',
      item_group_id: item.item_group_id,
      site_id: item.site_id || '',
      unit: item.unit,
      alt_uom: item.alt_uom || '',
      uom_conversion: item.uom_conversion || 1,
      uom_relation: item.uom_relation || (item.alt_uom ? `1 ${item.alt_uom} = ${item.uom_conversion || 1} ${item.unit}` : ''),
      item_type: item.item_type,
      inward_tolerance: item.inward_tolerance || 0,
      hsn_sac_code: item.hsn_sac_code || '',
      gst_rate: item.gst_rate ?? 18,
      linked_partners: item.linked_partners || '',
      subcontracted: item.subcontracted,
      expected_life_hours: item.expected_life_hours != null ? String(item.expected_life_hours) : '',
      warning_threshold_pct: item.warning_threshold_pct != null ? String(item.warning_threshold_pct) : '80',
      early_failure_threshold_pct: item.early_failure_threshold_pct != null ? String(item.early_failure_threshold_pct) : '80',
      max_calendar_days: item.max_calendar_days != null ? String(item.max_calendar_days) : '',
      groupAttributesValues: groupAttrsVal,
      attributesList: customAttrList.length > 0 ? customAttrList : [{ key: '', value: '' }],
    });
    const isKnownVendor = vendors.some(
      (v) => v.name?.toLowerCase().trim() === (item.linked_partners || '').toLowerCase().trim()
    );
    setIsOtherVendor(Boolean(item.linked_partners && !isKnownVendor));
    setItemFormErrors({});
    setIsItemModalOpen(true);
  };

  const handleDuplicateItem = (item: Item) => {
    setEditingItemId(null);
    const itemGroup = itemGroups.find((g) => g.id === item.item_group_id);
    const groupAttrNames = new Set((itemGroup?.attributes || []).map((a) => a.name));

    const groupAttrsVal: Record<string, string> = {};
    const customAttrList: { key: string; value: string }[] = [];

    if (itemGroup?.attributes && Array.isArray(itemGroup.attributes)) {
      itemGroup.attributes.forEach((a) => {
        groupAttrsVal[a.name] = (item.attributes && item.attributes[a.name]) ? String(item.attributes[a.name]) : '';
      });
    }

    Object.entries(item.attributes || {}).forEach(([key, value]) => {
      if (!groupAttrNames.has(key)) {
        customAttrList.push({ key, value: String(value) });
      }
    });

    setItemFormData({
      item_code: `${item.item_code}-COPY`,
      name: `${item.name} (Copy)`,
      short_name: item.short_name ? `${item.short_name} Copy` : '',
      description: item.description || '',
      item_group_id: item.item_group_id,
      site_id: item.site_id || '',
      unit: item.unit,
      alt_uom: item.alt_uom || '',
      uom_conversion: item.uom_conversion || 1,
      uom_relation: item.uom_relation || (item.alt_uom ? `1 ${item.alt_uom} = ${item.uom_conversion || 1} ${item.unit}` : ''),
      item_type: item.item_type,
      inward_tolerance: item.inward_tolerance || 0,
      hsn_sac_code: item.hsn_sac_code || '',
      gst_rate: item.gst_rate ?? 18,
      linked_partners: item.linked_partners || '',
      subcontracted: item.subcontracted,
      expected_life_hours: item.expected_life_hours != null ? String(item.expected_life_hours) : '',
      warning_threshold_pct: item.warning_threshold_pct != null ? String(item.warning_threshold_pct) : '80',
      early_failure_threshold_pct: item.early_failure_threshold_pct != null ? String(item.early_failure_threshold_pct) : '80',
      max_calendar_days: item.max_calendar_days != null ? String(item.max_calendar_days) : '',
      groupAttributesValues: groupAttrsVal,
      attributesList: customAttrList.length > 0 ? customAttrList : [{ key: '', value: '' }],
    });
    const isKnownVendor = vendors.some(
      (v) => v.name?.toLowerCase().trim() === (item.linked_partners || '').toLowerCase().trim()
    );
    setIsOtherVendor(Boolean(item.linked_partners && !isKnownVendor));
    setItemFormErrors({});
    setIsItemModalOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setItemFormErrors({});

    const errors: Record<string, string> = {};
    if (!itemFormData.name.trim()) errors.name = 'Item Name is required';
    if (!itemFormData.item_group_id) errors.item_group_id = 'Item Group is required';
    if (!itemFormData.unit.trim()) errors.unit = 'Unit is required';
    if (!itemFormData.item_type) errors.item_type = 'Item Type is required';
    if (!itemFormData.site_id) errors.site_id = 'Site is required';

    // Validate required group attributes
    const currentGroup = itemGroups.find((g) => g.id === itemFormData.item_group_id);
    if (currentGroup?.attributes && Array.isArray(currentGroup.attributes)) {
      for (const attr of currentGroup.attributes) {
        if (attr.required && !itemFormData.groupAttributesValues[attr.name]?.trim()) {
          errors[`group_attr_${attr.name}`] = `${attr.name} is required by ${currentGroup.name}`;
        }
      }
    }

    if (Object.keys(errors).length > 0) {
      setItemFormErrors(errors);
      return;
    }

    const attrMap: Record<string, string> = {};
    // Merge group attributes
    Object.entries(itemFormData.groupAttributesValues || {}).forEach(([key, value]) => {
      if (key.trim() && value.trim()) {
        attrMap[key.trim()] = value.trim();
      }
    });
    // Merge custom attributes
    itemFormData.attributesList.forEach(({ key, value }) => {
      if (key.trim() && value.trim()) {
        attrMap[key.trim()] = value.trim();
      }
    });

    setSubmittingItem(true);
    try {
      const conv = Number(itemFormData.uom_conversion) || 1;
      const rel = itemFormData.uom_relation?.trim() || (itemFormData.alt_uom?.trim() ? `1 ${itemFormData.alt_uom.trim()} = ${conv} ${itemFormData.unit.trim()}` : null);

      const payload = {
        item_code: itemFormData.item_code.trim(),
        name: itemFormData.name.trim(),
        short_name: itemFormData.short_name.trim() || null,
        description: itemFormData.description.trim() || null,
        item_group_id: itemFormData.item_group_id,
        site_id: itemFormData.site_id || null,
        attributes: attrMap,
        unit: itemFormData.unit.trim(),
        alt_uom: itemFormData.alt_uom.trim() || null,
        uom_conversion: conv,
        uom_relation: rel,
        item_type: itemFormData.item_type,
        inward_tolerance: Number(itemFormData.inward_tolerance) || 0,
        hsn_sac_code: itemFormData.hsn_sac_code.trim() || null,
        gst_rate: Number(itemFormData.gst_rate) || 18,
        linked_partners: itemFormData.linked_partners.trim() || null,
        subcontracted: itemFormData.subcontracted,
        expected_life_hours: itemFormData.expected_life_hours ? Number(itemFormData.expected_life_hours) : null,
        warning_threshold_pct: itemFormData.warning_threshold_pct ? Number(itemFormData.warning_threshold_pct) : 80,
        early_failure_threshold_pct: itemFormData.early_failure_threshold_pct ? Number(itemFormData.early_failure_threshold_pct) : 80,
        max_calendar_days: itemFormData.max_calendar_days ? Number(itemFormData.max_calendar_days) : null,
      };

      const url = editingItemId ? `/api/v1/items/${editingItemId}` : '/api/v1/items';
      const method = editingItemId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const resData = await res.json();
      if (!res.ok) {
        if (resData.error?.fields) {
          setItemFormErrors(resData.error.fields);
        } else {
          setItemFormErrors({ form: resData.error?.message || 'Failed to save item' });
        }
        return;
      }

      setIsItemModalOpen(false);
      showNotification(editingItemId ? 'Item updated successfully' : 'Item created successfully');
      await Promise.all([fetchItems(), fetchItemGroups()]);
    } catch (err: any) {
      setItemFormErrors({ form: err.message || 'Server error' });
    } finally {
      setSubmittingItem(false);
    }
  };

  // 5. ITEM GROUP CREATION & MANAGEMENT
  const handleOpenCreateGroup = () => {
    setEditingGroupId(null);
    setGroupFormData({
      code: '',
      name: '',
      description: '',
      profile: '',
      item_type: '',
      unit: '',
      site_id: '',
      mandatory_expiry: false,
      set_nomenclature: false,
      set_swappable: false,
      purchase_category: '',
      sale_category: '',
      tolerance: '' as any,
    });
    setGroupAttributes([
      { name: '', type: 'Text', derived: false, precision: '-', values: [], required: false, productAttribute: false },
    ]);
    setShowPurchaseSaleConfig(false);
    setGroupFormErrors({});
    setShowGroupForm(true);
  };

  const handleOpenEditGroup = (g: ItemGroup) => {
    setEditingGroupId(g.id);
    setGroupFormData({
      code: g.code || '',
      name: g.name || '',
      description: g.description || '',
      profile: g.profile || '',
      item_type: g.item_type || 'RM',
      unit: g.unit || '',
      site_id: g.site_id || '',
      mandatory_expiry: Boolean(g.mandatory_expiry),
      set_nomenclature: Boolean(g.set_nomenclature),
      set_swappable: Boolean(g.set_swappable),
      purchase_category: g.purchase_category || '',
      sale_category: g.sale_category || '',
      tolerance: g.tolerance || 0,
    });
    setGroupAttributes(
      g.attributes && Array.isArray(g.attributes) && g.attributes.length > 0
        ? g.attributes
        : [{ name: '', type: 'Text', derived: false, precision: '-', values: [], required: false, productAttribute: false }]
    );
    setShowPurchaseSaleConfig(Boolean(g.purchase_category || g.sale_category || g.tolerance));
    setGroupFormErrors({});
    setShowGroupForm(true);
  };

  const handleDeleteGroup = (group: ItemGroup) => {
    if (group.items_count && group.items_count > 0) {
      showNotification(`Cannot delete "${group.name}": ${group.items_count} items still linked to this group.`, 'error');
      return;
    }
    setDeleteConfirmation({
      isOpen: true,
      ids: [group.id],
      title: `Delete Item Group: ${group.name}`,
      message: `Are you sure you want to delete item group "${group.name}" (${group.code})? This will deactivate the group from the master catalog.`,
      entityType: 'groups',
    });
  };

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setGroupFormErrors({});
    const grpErrors: Record<string, string> = {};
    if (!groupFormData.name.trim()) grpErrors.name = 'Item Group Name is required';
    if (!groupFormData.code?.trim()) grpErrors.code = 'Group Code is required';
    if (!groupFormData.site_id) grpErrors.site_id = 'Site is required';

    if (Object.keys(grpErrors).length > 0) {
      setGroupFormErrors(grpErrors);
      return;
    }

    setSubmittingGroup(true);
    try {
      // Filter out empty attributes
      const validAttrs = groupAttributes.filter((a) => a.name.trim());

      const payload = {
        ...groupFormData,
        attributes: validAttrs,
      };

      const url = editingGroupId ? `/api/v1/item-groups/${editingGroupId}` : '/api/v1/item-groups';
      const method = editingGroupId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const resData = await res.json();
      if (!res.ok) {
        setGroupFormErrors({ form: resData.error?.message || 'Failed to save item group' });
        return;
      }

      setShowGroupForm(false);
      setIsGroupModalOpen(false);
      setEditingGroupId(null);
      setGroupFormData({
        code: '', name: '', description: '', profile: '', item_type: '', unit: '',
        site_id: '', mandatory_expiry: false, set_nomenclature: false, set_swappable: false,
        purchase_category: '', sale_category: '', tolerance: '' as any,
      });
      setGroupAttributes([
        { name: '', type: 'Text', derived: false, precision: '-', values: [], required: false, productAttribute: false },
      ]);
      setShowPurchaseSaleConfig(false);
      showNotification(editingGroupId ? 'Item Group updated successfully' : 'Item Group created successfully');
      fetchItemGroups();
      if (isItemModalOpen && !editingGroupId) {
        setItemFormData((prev) => ({ ...prev, item_group_id: resData.id }));
      }
    } catch (err: any) {
      setGroupFormErrors({ form: err.message || 'Server error' });
    } finally {
      setSubmittingGroup(false);
    }
  };

  const visibleColumns = React.useMemo(() => {
    if (hasCustomColumns) {
      return columns.filter((c) => c.visible);
    }
    const orderedKeys = activeSubTab === 'all' ? ALL_TAB_COLUMN_KEYS : SITE_TAB_COLUMN_KEYS;
    return orderedKeys
      .map((key) => columns.find((c) => c.key === key))
      .filter((c): c is ColumnConfig => Boolean(c));
  }, [columns, hasCustomColumns, activeSubTab]);

  const activeSiteObj = sites.find((s) => s.id === selectedSiteId) || (sites.length > 0 ? sites[0] : null);
  const activeSiteDisplayName = activeSiteObj?.name || 'Transmission Tower';

  const siteItemGroups = itemGroups.filter((g) => !activeSiteObj || !g.site_id || g.site_id === activeSiteObj.id);
  const siteItems = items.filter((i) => !activeSiteObj || !i.site_id || i.site_id === activeSiteObj.id);

  const filteredItemGroups = React.useMemo(() => {
    let result = activeSubTab === 'site' ? siteItemGroups : itemGroups;

    if (selectedSiteId && selectedSiteId !== 'ALL') {
      result = result.filter((g) => !g.site_id || g.site_id === selectedSiteId);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (g) =>
          (g.name && g.name.toLowerCase().includes(q)) ||
          (g.code && g.code.toLowerCase().includes(q)) ||
          (g.item_type && g.item_type.toLowerCase().includes(q)) ||
          (g.profile && g.profile.toLowerCase().includes(q)) ||
          (g.unit && g.unit.toLowerCase().includes(q))
      );
    }

    // Column Filters
    if (columnFilters.details) {
      const q = columnFilters.details.toLowerCase();
      result = result.filter((g) => ((g.code || '') + ' ' + (g.name || '')).toLowerCase().includes(q));
    }
    if (columnFilters.type) {
      const q = columnFilters.type.toLowerCase();
      result = result.filter((g) => (g.item_type || '').toLowerCase().includes(q));
    }
    if (columnFilters.unit) {
      const q = columnFilters.unit.toLowerCase();
      result = result.filter((g) => (g.unit || '').toLowerCase().includes(q));
    }
    if (columnFilters.attributes) {
      const q = columnFilters.attributes.toLowerCase();
      result = result.filter((g) => (g.attributes || []).some((a) => a.name.toLowerCase().includes(q)));
    }
    if (columnFilters.purchase_category) {
      const q = columnFilters.purchase_category.toLowerCase();
      result = result.filter((g) => (g.purchase_category || '').toLowerCase().includes(q));
    }
    if (columnFilters.sale_category) {
      const q = columnFilters.sale_category.toLowerCase();
      result = result.filter((g) => (g.sale_category || '').toLowerCase().includes(q));
    }

    return [...result].sort((a, b) => {
      let valA: any = (a as any)[groupSortColumn] || '';
      let valB: any = (b as any)[groupSortColumn] || '';
      if (groupSortColumn === 'name' || groupSortColumn === 'item_details') {
        valA = a.code || a.name || '';
        valB = b.code || b.name || '';
      }
      if (typeof valA === 'string') {
        const cmp = valA.localeCompare(valB);
        return groupSortDirection === 'asc' ? cmp : -cmp;
      }
      return groupSortDirection === 'asc' ? (valA > valB ? 1 : -1) : (valA < valB ? 1 : -1);
    });
  }, [itemGroups, siteItemGroups, activeSubTab, selectedSiteId, searchQuery, columnFilters, groupSortColumn, groupSortDirection]);

  const isAllGroupsSelected = filteredItemGroups.length > 0 && selectedGroupIds.length === filteredItemGroups.length;
  const handleToggleAllGroups = () => {
    if (isAllGroupsSelected) {
      setSelectedGroupIds([]);
    } else {
      setSelectedGroupIds(filteredItemGroups.map((g) => g.id));
    }
  };

  const handleToggleGroupRow = (id: string) => {
    setSelectedGroupIds((prev) =>
      prev.includes(id) ? prev.filter((rowId) => rowId !== id) : [...prev, id]
    );
  };

  const handleOpenCreateItemForGroup = (groupId: string) => {
    handleOpenCreateItem();
    setItemFormData((prev) => ({
      ...prev,
      item_group_id: groupId,
    }));
  };

  const hasBomStatus = (it: Item) =>
    Boolean(it.subcontracted || it.uom_relation || it.item_type === 'MANUFACTURED');

  const hasProcessConfig = (it: Item) =>
    Boolean(it.expected_life_hours || it.subcontracted || it.alt_uom);

  const filteredItems = React.useMemo(() => {
    let result = items;
    if (bomFilterOnly) {
      result = result.filter(hasBomStatus);
    }
    if (processFilterOnly) {
      result = result.filter(hasProcessConfig);
    }
    const qVal = (key: string) => (columnFilters[key] || '').trim().toLowerCase();
    if (qVal('item_details')) {
      const q = qVal('item_details');
      result = result.filter(
        (it) =>
          (it.item_code || '').toLowerCase().includes(q) ||
          (it.name || '').toLowerCase().includes(q) ||
          (it.item_type || '').toLowerCase().includes(q)
      );
    }
    if (qVal('bom_status')) {
      const q = qVal('bom_status');
      result = result.filter((it) => (hasBomStatus(it) ? 'available' : 'not available').includes(q));
    }
    if (qVal('units')) {
      const q = qVal('units');
      result = result.filter((it) => (it.unit || '').toLowerCase().includes(q));
    }
    if (qVal('item_type')) {
      const q = qVal('item_type');
      result = result.filter((it) => {
        const shortLabel = ITEM_TYPE_SHORT_LABELS[it.item_type] || it.item_type || '';
        return `${shortLabel} ${it.item_type || ''}`.toLowerCase().includes(q);
      });
    }
    if (qVal('ref_id')) {
      const q = qVal('ref_id');
      result = result.filter((it) => (it.short_name || '').toLowerCase().includes(q));
    }
    if (qVal('purchase_category')) {
      const q = qVal('purchase_category');
      result = result.filter((it) =>
        (it.purchase_category || it.item_group?.purchase_category || '').toLowerCase().includes(q)
      );
    }
    if (qVal('sale_category')) {
      const q = qVal('sale_category');
      result = result.filter((it) =>
        (it.sale_category || it.item_group?.sale_category || '').toLowerCase().includes(q)
      );
    }
    if (qVal('inward_tolerance')) {
      const q = qVal('inward_tolerance');
      result = result.filter((it) => String(it.inward_tolerance ?? 0).toLowerCase().includes(q));
    }
    if (qVal('item_group')) {
      const q = qVal('item_group');
      result = result.filter((it) =>
        `${it.item_group?.code || ''} ${it.item_group?.name || ''}`.toLowerCase().includes(q)
      );
    }
    if (qVal('created')) {
      const q = qVal('created');
      result = result.filter((it) =>
        `${it.created_by || ''} ${formatDateTimeDisplay(it.created_at)}`.toLowerCase().includes(q)
      );
    }
    if (qVal('updated')) {
      const q = qVal('updated');
      result = result.filter((it) =>
        `${it.updated_by || ''} ${formatDateTimeDisplay(it.updated_at)}`.toLowerCase().includes(q)
      );
    }
    return result;
  }, [items, bomFilterOnly, processFilterOnly, columnFilters]);

  const bomAvailableCount = React.useMemo(() => items.filter(hasBomStatus).length, [items]);
  const processReadyCount = React.useMemo(() => items.filter(hasProcessConfig).length, [items]);
  const rawMaterialCount = React.useMemo(() => items.filter((i) => i.item_type === 'RAW_MATERIAL').length, [items]);
  const semiFinishCount = React.useMemo(() => items.filter((i) => i.item_type === 'WIP' || i.item_type === 'TRADING').length, [items]);
  const finishedGoodsCount = React.useMemo(() => items.filter((i) => i.item_type === 'MANUFACTURED').length, [items]);
  const groupItemCounts = React.useMemo(() => {
    const counts: Record<string, number> = {};
    for (const it of items) {
      if (it.item_group_id) counts[it.item_group_id] = (counts[it.item_group_id] || 0) + 1;
    }
    return counts;
  }, [items]);

  const [itemsPage, setItemsPage] = useState(1);
  const ITEMS_PAGE_SIZE = 15;

  useEffect(() => {
    setItemsPage(1);
  }, [selectedSiteId, activeSubTab, selectedGroupFilter, selectedTypeFilter, searchQuery, bomFilterOnly, processFilterOnly, columnFilters]);

  const totalItemsPages = Math.max(1, Math.ceil(filteredItems.length / ITEMS_PAGE_SIZE));
  const safeItemsPage = Math.min(itemsPage, totalItemsPages);
  const paginatedItems = React.useMemo(
    () => filteredItems.slice((safeItemsPage - 1) * ITEMS_PAGE_SIZE, safeItemsPage * ITEMS_PAGE_SIZE),
    [filteredItems, safeItemsPage]
  );

  return (
    <div className="flex flex-col min-h-screen bg-[#F8FAFC]">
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

      {/* Top Header & Navigation Tabs (Image 1) */}
      <div className="bg-white border-b border-slate-200 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => {
              setActiveTab('item_groups');
              fetchItemGroups();
            }}
            className={`text-lg transition-all cursor-pointer ${
              activeTab === 'item_groups'
                ? 'font-bold text-slate-900'
                : 'font-semibold text-slate-500 hover:text-slate-800'
            }`}
          >
            Item Group
          </button>
          <span className="text-slate-400 font-light mx-2 text-lg">|</span>
          <button
            type="button"
            onClick={() => {
              setActiveTab('items');
              fetchItems();
            }}
            className={`text-lg transition-all cursor-pointer ${
              activeTab === 'items'
                ? 'font-bold text-slate-900'
                : 'font-semibold text-slate-500 hover:text-slate-800'
            }`}
          >
            Items
          </button>
          <button
            type="button"
            onClick={async () => {
              await Promise.all([fetchItemGroups(), fetchItems()]);
              showNotification('Refreshed data');
            }}
            disabled={loading}
            title="Refresh"
            className="ml-2.5 text-blue-600 hover:text-blue-800 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Toolbar & Action Buttons */}
        <div className="flex items-center gap-2">
          {/* Quick Upload CSV Icon (↑) */}
          <button
            type="button"
            disabled={activeTab === 'items' && !canBulkCsvItems}
            onClick={() => {
              if (activeTab === 'item_groups') setIsGroupImportModalOpen(true);
              else setIsImportModalOpen(true);
            }}
            title={
              activeTab === 'item_groups'
                ? 'Quick Upload Item Groups (CSV)'
                : canBulkCsvItems
                  ? 'Quick Upload Items (CSV)'
                  : 'Requires [canBulkCsvImportExport] responsibility'
            }
            className="p-1.5 text-[#0b3b95] hover:text-blue-900 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed rounded transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4" />
          </button>

          {/* Download CSV Icon (↓) */}
          <button
            onClick={() => handleExportCSV()}
            title={activeTab === 'item_groups' ? 'Export Item Groups to CSV' : 'Export Items to CSV'}
            className="p-1.5 text-[#0b3b95] hover:text-blue-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
          </button>

          {/* More Options Menu (⋮) */}
          <div className="relative" ref={moreMenuRef}>
            <button
              onClick={() => setIsMoreMenuOpen(!isMoreMenuOpen)}
              title="More Options"
              className="p-1.5 text-[#0b3b95] hover:text-blue-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" />
            </button>

            {isMoreMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-60 bg-white border border-slate-200 rounded-lg shadow-xl py-1.5 z-50 text-xs text-slate-700">
                <button
                  onClick={() => {
                    setIsMoreMenuOpen(false);
                    handleExportCSV();
                  }}
                  className="w-full px-4 py-2 text-left flex items-center gap-2 hover:bg-slate-50 text-slate-700"
                >
                  <Download className="w-4 h-4 text-slate-500" />
                  <span>{activeTab === 'item_groups' ? 'Export Item Groups (CSV)' : 'Export Items (CSV)'}</span>
                </button>
                <button
                  onClick={handleOpenBulkDelete}
                  disabled={activeTab === 'item_groups' ? selectedGroupIds.length === 0 : selectedRowIds.length === 0}
                  className={`w-full px-4 py-2 text-left flex items-center gap-2 ${
                    (activeTab === 'item_groups' ? selectedGroupIds.length === 0 : selectedRowIds.length === 0)
                      ? 'text-slate-300 cursor-not-allowed'
                      : 'text-rose-600 hover:bg-rose-50'
                  }`}
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete Selected ({activeTab === 'item_groups' ? selectedGroupIds.length : selectedRowIds.length})</span>
                </button>
                <button
                  onClick={() => {
                    setIsMoreMenuOpen(false);
                    if (activeTab === 'item_groups') {
                      handleDownloadGroupTemplate();
                    } else {
                      handleDownloadTemplate();
                    }
                  }}
                  className="w-full px-4 py-2 text-left flex items-center gap-2 hover:bg-slate-50 text-slate-700"
                >
                  <FileText className="w-4 h-4 text-slate-500" />
                  <span>{activeTab === 'item_groups' ? 'Download Groups CSV Template' : 'Download Items CSV Template'}</span>
                </button>
                <button
                  onClick={() => {
                    setIsMoreMenuOpen(false);
                    if (activeTab === 'item_groups') {
                      setIsGroupImportModalOpen(true);
                    } else {
                      setIsImportModalOpen(true);
                    }
                  }}
                  className="w-full px-4 py-2 text-left flex items-center gap-2 hover:bg-slate-50 text-slate-700"
                >
                  <Upload className="w-4 h-4 text-slate-500" />
                  <span>{activeTab === 'item_groups' ? 'Bulk Import Item Groups' : 'Bulk Import Items'}</span>
                </button>
              </div>
            )}
          </div>

          {/* + NEW Button (Image 2) */}
          <div className="relative" ref={newMenuRef}>
            <button
              onClick={() => setIsNewMenuOpen(!isNewMenuOpen)}
              className="bg-[#0b3b95] hover:bg-[#082b6e] text-white font-bold text-xs px-3.5 py-1.5 rounded flex items-center gap-1 shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 stroke-[3]" />
              <span>NEW</span>
            </button>

            {isNewMenuOpen && (
              <div className="absolute right-0 mt-1 w-64 bg-white border border-slate-200 rounded-lg shadow-xl py-1.5 z-50 text-xs text-slate-800 animate-in fade-in zoom-in-95 duration-100">
                <button
                  onClick={() => {
                    setIsNewMenuOpen(false);
                    if (activeTab === 'item_groups') {
                      handleOpenCreateGroup();
                    } else {
                      handleOpenCreateItem();
                    }
                  }}
                  className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-slate-50 font-medium cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4 text-slate-500" />
                  <span>Create New</span>
                </button>
                <button
                  onClick={handleUseDefaultGroup}
                  className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-slate-50 font-medium cursor-pointer"
                >
                  <Copy className="w-4 h-4 text-slate-500" />
                  <span>Use Default Group</span>
                </button>
                <button
                  onClick={() => {
                    setIsNewMenuOpen(false);
                    if (activeTab === 'item_groups') {
                      setIsGroupImportModalOpen(true);
                    } else {
                      setIsImportModalOpen(true);
                    }
                  }}
                  className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-slate-50 font-medium cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-slate-500" />
                  <span>{activeTab === 'item_groups' ? 'Quick Upload Item Groups (CSV)' : 'Quick Upload Items (CSV)'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Sort Button (↕) */}
          <button
            onClick={() => {
              if (activeTab === 'item_groups') {
                setGroupSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
              } else {
                setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
              }
            }}
            title="Sort Direction"
            className="p-1.5 text-[#0b3b95] hover:text-blue-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
          >
            <ArrowUpDown className="w-4 h-4" />
          </button>

          {/* Filter Toggle Button (▼) */}
          <button
            onClick={() => setShowFilterBar(!showFilterBar)}
            title="Filters"
            className={`p-1.5 rounded transition-colors cursor-pointer ${
              showFilterBar || selectedGroupFilter || selectedTypeFilter || searchQuery
                ? 'bg-blue-50 text-blue-700'
                : 'text-[#0b3b95] hover:text-blue-900 hover:bg-slate-100'
            }`}
          >
            <Filter className="w-4 h-4" />
          </button>

          {/* Customize Table View Button (⊞) */}
          <button
            onClick={handleOpenDrawer}
            title="Customize Table View"
            className="p-1.5 text-[#0b3b95] hover:text-blue-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Sub-tabs Row + Template Action Pills */}
      <div className="bg-white border-b border-slate-200 px-6 pt-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-6">
          <button
            onClick={() => setActiveSubTab('site')}
            className={`text-xs pb-2 border-b-2 transition-all cursor-pointer ${
              activeSubTab === 'site'
                ? 'border-blue-600 text-blue-600 font-semibold'
                : 'border-transparent text-slate-700 hover:text-slate-900 font-medium'
            }`}
          >
            {activeTab === 'item_groups'
              ? `${activeSiteDisplayName} Item Groups(${siteItemGroups.length})`
              : `${activeSiteDisplayName} Items(${siteItems.length})`}
          </button>
          <button
            onClick={() => setActiveSubTab('all')}
            className={`text-xs pb-2 border-b-2 transition-all cursor-pointer ${
              activeSubTab === 'all'
                ? 'border-blue-600 text-blue-600 font-semibold'
                : 'border-transparent text-slate-700 hover:text-slate-900 font-medium'
            }`}
          >
            {activeTab === 'item_groups' ? 'All Item Groups' : `All Items(${items.length})`}
          </button>
        </div>

        {activeTab === 'items' && activeSubTab === 'site' && (
          <div className="flex items-center flex-wrap gap-2 pb-2">
            {/* Inline Search item group... dropdown */}
            <div className="relative">
              <select
                value={selectedGroupFilter}
                onChange={(e) => setSelectedGroupFilter(e.target.value)}
                className="h-7 pl-2.5 pr-7 text-[11px] bg-white border border-slate-300 rounded text-slate-600 focus:outline-none focus:ring-1 focus:ring-blue-500 appearance-none cursor-pointer"
              >
                <option value="">Search item group...</option>
                {itemGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.code})
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3 h-3 text-slate-400 absolute right-2 top-2 pointer-events-none" />
            </div>

            <button
              type="button"
              onClick={() => setBomFilterOnly((prev) => !prev)}
              className={`h-7 px-3 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                bomFilterOnly
                  ? 'bg-[#0b3b95] text-white border-[#0b3b95]'
                  : 'bg-white text-[#0b3b95] border-slate-300 hover:bg-blue-50'
              }`}
            >
              Finalize BOM ({bomAvailableCount})
            </button>

            <button
              type="button"
              onClick={() => setProcessFilterOnly((prev) => !prev)}
              className={`h-7 px-3 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                processFilterOnly
                  ? 'bg-[#0b3b95] text-white border-[#0b3b95]'
                  : 'bg-white text-[#0b3b95] border-slate-300 hover:bg-blue-50'
              }`}
            >
              Set Process ({processReadyCount})
            </button>

            <button
              type="button"
              onClick={() => {
                if (selectedRowIds.length === 1) {
                  const target = items.find((i) => i.id === selectedRowIds[0]);
                  if (target) handleOpenEditItem(target);
                  return;
                }
                setColumns((prev) =>
                  prev.map((c) => (c.key === 'linked_partners' ? { ...c, visible: true } : c))
                );
                showNotification('Partner Codes column enabled — select an item to edit partner codes.');
              }}
              className="h-7 px-3 rounded-full text-[11px] font-semibold bg-white text-[#0b3b95] border border-slate-300 hover:bg-blue-50 transition-colors cursor-pointer"
            >
              Add Partner Codes ({items.length})
            </button>

            <button
              type="button"
              onClick={() => {
                if (selectedRowIds.length === 1) {
                  const target = items.find((i) => i.id === selectedRowIds[0]);
                  if (target) handleOpenEditItem(target);
                  return;
                }
                setColumns((prev) =>
                  prev.map((c) => (c.key === 'expected_life_hours' ? { ...c, visible: true } : c))
                );
                showNotification('Life / Work Instruction column enabled — select an item to edit instructions.');
              }}
              className="h-7 px-3 rounded-full text-[11px] font-semibold bg-white text-[#0b3b95] border border-slate-300 hover:bg-blue-50 transition-colors cursor-pointer"
            >
              Add Work Instruction ({items.length})
            </button>
          </div>
        )}
      </div>

      {/* Category / Group Filter Pills Row (Items Tab) */}
      {activeTab === 'items' && (
        <div className="bg-white border-b border-slate-200 px-6 py-2 flex items-center flex-wrap gap-2 text-xs">
          <button
            type="button"
            onClick={() => {
              setSelectedTypeFilter('');
              setSelectedGroupFilter('');
              setBomFilterOnly(false);
              setProcessFilterOnly(false);
            }}
            className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer flex items-center gap-1.5 ${
              !selectedTypeFilter && !selectedGroupFilter && !bomFilterOnly && !processFilterOnly
                ? 'bg-[#0b3b95] text-white border-[#0b3b95]'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <span>All</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
              !selectedTypeFilter && !selectedGroupFilter && !bomFilterOnly && !processFilterOnly
                ? 'bg-white/20 text-white'
                : 'bg-slate-200 text-slate-700'
            }`}>
              {items.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedTypeFilter((prev) => (prev === 'RAW_MATERIAL' ? '' : 'RAW_MATERIAL'))}
            className={`px-3 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer flex items-center gap-1.5 ${
              selectedTypeFilter === 'RAW_MATERIAL'
                ? 'bg-[#0b3b95] text-white border-[#0b3b95]'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <span>Raw Material Group</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
              selectedTypeFilter === 'RAW_MATERIAL'
                ? 'bg-white/20 text-white'
                : 'bg-slate-200 text-slate-700'
            }`}>
              {rawMaterialCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedTypeFilter((prev) => (prev === 'TRADING' ? '' : 'TRADING'))}
            className={`px-3 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer flex items-center gap-1.5 ${
              selectedTypeFilter === 'TRADING'
                ? 'bg-[#0b3b95] text-white border-[#0b3b95]'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <span>Semi Finish Goods</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
              selectedTypeFilter === 'TRADING'
                ? 'bg-white/20 text-white'
                : 'bg-slate-200 text-slate-700'
            }`}>
              {semiFinishCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedTypeFilter((prev) => (prev === 'MANUFACTURED' ? '' : 'MANUFACTURED'))}
            className={`px-3 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer flex items-center gap-1.5 ${
              selectedTypeFilter === 'MANUFACTURED'
                ? 'bg-[#0b3b95] text-white border-[#0b3b95]'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <span>Finished goods</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
              selectedTypeFilter === 'MANUFACTURED'
                ? 'bg-white/20 text-white'
                : 'bg-slate-200 text-slate-700'
            }`}>
              {finishedGoodsCount}
            </span>
          </button>

          {siteItemGroups
            .filter((g) => (groupItemCounts[g.id] || 0) > 0 || selectedGroupFilter === g.id)
            .slice(0, 6)
            .map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setSelectedGroupFilter((prev) => (prev === g.id ? '' : g.id))}
                className={`px-3 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer flex items-center gap-1.5 ${
                  selectedGroupFilter === g.id
                    ? 'bg-[#0b3b95] text-white border-[#0b3b95]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span>{g.name}</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-slate-200 text-slate-700">
                  {groupItemCounts[g.id] ?? g.items_count ?? 0}
                </span>
              </button>
            ))}
        </div>
      )}

      {/* Collapsible Filter Bar */}
      {showFilterBar && (
        <div className="bg-slate-50 border-b border-slate-200 px-6 py-2.5 flex flex-wrap items-center gap-3 text-xs">
          {/* Site Selector Dropdown */}
          <div className="relative">
            <select
              value={selectedSiteId}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedSiteId(val);
                setActiveSiteId(val === 'ALL' ? null : val);
              }}
              className="h-8 pl-7 pr-7 text-xs font-medium bg-white border border-slate-300 rounded text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer appearance-none shadow-2xs"
            >
              <option value="ALL">All Sites</option>
              {sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name} ({site.code})
                </option>
              ))}
            </select>
            <Building2 className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2 pointer-events-none" />
            <ChevronDown className="w-3 h-3 text-slate-400 absolute right-2 top-2.5 pointer-events-none" />
          </div>

          {/* Search Input */}
          <div className="relative w-56">
            <input
              type="text"
              placeholder="Search items or groups..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-8 pl-7 pr-7 text-xs bg-white border border-slate-300 rounded text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 shadow-2xs"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2 pointer-events-none" />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Group Filter */}
          <div className="flex items-center gap-1.5">
            <span className="font-medium text-slate-600">Group:</span>
            <select
              value={selectedGroupFilter}
              onChange={(e) => setSelectedGroupFilter(e.target.value)}
              className="h-8 px-2 bg-white border border-slate-300 rounded text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="">All Groups</option>
              {itemGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.code})
                </option>
              ))}
            </select>
          </div>

          {/* Type Filter */}
          <div className="flex items-center gap-1.5">
            <span className="font-medium text-slate-600">Type:</span>
            <select
              value={selectedTypeFilter}
              onChange={(e) => setSelectedTypeFilter(e.target.value)}
              className="h-8 px-2 bg-white border border-slate-300 rounded text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="">All Types</option>
              <option value="WIP">WIP</option>
              <option value="RAW_MATERIAL">Raw Material</option>
              <option value="MANUFACTURED">Manufactured</option>
              <option value="TRADING">Trading</option>
              <option value="SERVICE">Service</option>
            </select>
          </div>

          {(selectedGroupFilter || selectedTypeFilter || searchQuery || Object.values(columnFilters).some(Boolean)) && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {Object.entries(columnFilters)
                .filter(([_, val]) => Boolean(val))
                .map(([colKey, val]) => (
                  <span
                    key={colKey}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] bg-blue-50 text-blue-700 border border-blue-200"
                  >
                    <span className="font-semibold capitalize">{colKey.replace('_', ' ')}:</span> {val}
                    <button
                      type="button"
                      onClick={() => {
                        const next = { ...columnFilters };
                        delete next[colKey];
                        setColumnFilters(next);
                      }}
                      className="hover:text-blue-900 ml-0.5 cursor-pointer text-xs leading-none"
                    >
                      ×
                    </button>
                  </span>
                ))}
              <button
                type="button"
                onClick={() => {
                  setSelectedGroupFilter('');
                  setSelectedTypeFilter('');
                  setSearchQuery('');
                  setColumnFilters({});
                }}
                className="text-blue-600 hover:text-blue-800 font-medium underline text-xs ml-1 cursor-pointer"
              >
                Clear All Filters
              </button>
            </div>
          )}

          <div className="ml-auto text-slate-500 text-xs">
            Showing <span className="font-semibold text-slate-700">{activeTab === 'item_groups' ? filteredItemGroups.length : filteredItems.length}</span> {activeTab === 'item_groups' ? 'item groups' : 'items'}
          </div>
        </div>
      )}

      {/* Main Table Area */}
      <div className="flex-1 px-6 py-4 overflow-x-auto">
        {activeTab === 'item_groups' ? (
          <div className="bg-white border border-slate-200/80 rounded-lg shadow-2xs overflow-hidden min-w-[1000px]">
            {loading ? (
              <div className="py-20 flex flex-col items-center justify-center text-slate-400 gap-3">
                <RefreshCw className="w-8 h-8 animate-spin text-blue-500" />
                <span className="text-sm font-medium">Loading item groups...</span>
              </div>
            ) : filteredItemGroups.length === 0 ? (
              <div className="py-24 flex flex-col items-center justify-center text-center px-4">
                <div className="w-20 h-20 mb-4 flex items-center justify-center bg-slate-50 rounded-2xl border border-slate-100 shadow-inner">
                  <Tag className="w-10 h-10 text-slate-300" />
                </div>
                <h3 className="text-base font-semibold text-slate-700">No item groups found</h3>
                <p className="text-xs text-slate-400 mt-1 max-w-sm">
                  Create your first item group with profiles, units, and custom attributes.
                </p>
                <div className="mt-5 flex items-center gap-3">
                  <button
                    onClick={() => setIsGroupImportModalOpen(true)}
                    className="px-4 py-2 bg-white border border-slate-300 text-slate-700 text-xs font-semibold rounded-md hover:bg-slate-50 shadow-sm flex items-center gap-1.5"
                  >
                    <Upload className="w-4 h-4 text-slate-500" />
                    <span>Bulk Import Groups</span>
                  </button>
                  <button
                    onClick={handleOpenCreateGroup}
                    className="px-4 py-2 bg-[#0b3b95] text-white text-xs font-semibold rounded-md hover:bg-[#082b6e] shadow-sm flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Item Group</span>
                  </button>
                </div>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-white border-b border-slate-200 text-slate-700 font-semibold select-none">
                    {/* Checkbox */}
                    <th className="w-10 px-3 py-2.5 text-center border-r border-slate-100">
                      <input
                        type="checkbox"
                        checked={isAllGroupsSelected}
                        onChange={handleToggleAllGroups}
                        className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                    </th>

                    {/* Item Details */}
                    <th className="px-4 py-2.5 border-r border-slate-100">
                      <div className="flex items-center justify-between gap-1">
                        <span>Item Details</span>
                        <div className="flex items-center gap-1 text-slate-400">
                          <ArrowUpDown className="w-3.5 h-3.5 hover:text-slate-600 cursor-pointer" onClick={() => handleSortGroup('name')} />
                          <Search
                            className={`w-3.5 h-3.5 cursor-pointer ${
                              columnFilters.details ? 'text-blue-600 font-bold' : 'hover:text-slate-600'
                            }`}
                            onClick={() => toggleColumnSearch('details')}
                          />
                        </div>
                      </div>
                      {columnSearchOpen.details && (
                        <input
                          type="text"
                          placeholder="Search..."
                          value={columnFilters.details || ''}
                          onChange={(e) => setColumnFilters({ ...columnFilters, details: e.target.value })}
                          className="mt-1 w-full h-6 px-1.5 text-[11px] font-normal border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                      )}
                    </th>

                    {/* Item Type */}
                    <th className="px-4 py-2.5 border-r border-slate-100">
                      <div className="flex items-center justify-between gap-1">
                        <span>Item Type</span>
                        <div className="flex items-center gap-1 text-slate-400">
                          <ArrowUpDown className="w-3.5 h-3.5 hover:text-slate-600 cursor-pointer" onClick={() => handleSortGroup('item_type')} />
                          <Search
                            className={`w-3.5 h-3.5 cursor-pointer ${
                              columnFilters.type ? 'text-blue-600 font-bold' : 'hover:text-slate-600'
                            }`}
                            onClick={() => toggleColumnSearch('type')}
                          />
                        </div>
                      </div>
                      {columnSearchOpen.type && (
                        <input
                          type="text"
                          placeholder="Filter type..."
                          value={columnFilters.type || ''}
                          onChange={(e) => setColumnFilters({ ...columnFilters, type: e.target.value })}
                          className="mt-1 w-full h-6 px-1.5 text-[11px] font-normal border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                      )}
                    </th>

                    {/* Unit */}
                    <th className="px-4 py-2.5 border-r border-slate-100">
                      <div className="flex items-center justify-between gap-1">
                        <span>Unit</span>
                        <div className="flex items-center gap-1 text-slate-400">
                          <ArrowUpDown className="w-3.5 h-3.5 hover:text-slate-600 cursor-pointer" onClick={() => handleSortGroup('unit')} />
                          <Search
                            className={`w-3.5 h-3.5 cursor-pointer ${
                              columnFilters.unit ? 'text-blue-600 font-bold' : 'hover:text-slate-600'
                            }`}
                            onClick={() => toggleColumnSearch('unit')}
                          />
                        </div>
                      </div>
                      {columnSearchOpen.unit && (
                        <input
                          type="text"
                          placeholder="Filter unit..."
                          value={columnFilters.unit || ''}
                          onChange={(e) => setColumnFilters({ ...columnFilters, unit: e.target.value })}
                          className="mt-1 w-full h-6 px-1.5 text-[11px] font-normal border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                      )}
                    </th>

                    {/* Attributes */}
                    <th className="px-4 py-2.5 border-r border-slate-100">
                      <div className="flex items-center justify-between gap-1">
                        <span>Attributes</span>
                        <div className="flex items-center gap-1 text-slate-400">
                          <ArrowUpDown className="w-3.5 h-3.5 hover:text-slate-600 cursor-pointer" onClick={() => handleSortGroup('attributes')} />
                          <Search
                            className={`w-3.5 h-3.5 cursor-pointer ${
                              columnFilters.attributes ? 'text-blue-600 font-bold' : 'hover:text-slate-600'
                            }`}
                            onClick={() => toggleColumnSearch('attributes')}
                          />
                        </div>
                      </div>
                      {columnSearchOpen.attributes && (
                        <input
                          type="text"
                          placeholder="Filter attributes..."
                          value={columnFilters.attributes || ''}
                          onChange={(e) => setColumnFilters({ ...columnFilters, attributes: e.target.value })}
                          className="mt-1 w-full h-6 px-1.5 text-[11px] font-normal border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                      )}
                    </th>

                    {/* Item Count */}
                    <th className="px-4 py-2.5 border-r border-slate-100">
                      <span>Item Count</span>
                    </th>

                    {/* Purchase Category */}
                    <th className="px-4 py-2.5 border-r border-slate-100">
                      <div className="flex items-center justify-between gap-1">
                        <span>Purchase Category</span>
                        <Search
                          className={`w-3.5 h-3.5 cursor-pointer ${
                            columnFilters.purchase_category ? 'text-blue-600 font-bold' : 'text-slate-400 hover:text-slate-600'
                          }`}
                          onClick={() => toggleColumnSearch('purchase_category')}
                        />
                      </div>
                      {columnSearchOpen.purchase_category && (
                        <input
                          type="text"
                          placeholder="Filter purchase cat..."
                          value={columnFilters.purchase_category || ''}
                          onChange={(e) => setColumnFilters({ ...columnFilters, purchase_category: e.target.value })}
                          className="mt-1 w-full h-6 px-1.5 text-[11px] font-normal border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                      )}
                    </th>

                    {/* Sale Category */}
                    <th className="px-4 py-2.5 border-r border-slate-100">
                      <div className="flex items-center justify-between gap-1">
                        <span>Sale Category</span>
                        <Search
                          className={`w-3.5 h-3.5 cursor-pointer ${
                            columnFilters.sale_category ? 'text-blue-600 font-bold' : 'text-slate-400 hover:text-slate-600'
                          }`}
                          onClick={() => toggleColumnSearch('sale_category')}
                        />
                      </div>
                      {columnSearchOpen.sale_category && (
                        <input
                          type="text"
                          placeholder="Filter sale cat..."
                          value={columnFilters.sale_category || ''}
                          onChange={(e) => setColumnFilters({ ...columnFilters, sale_category: e.target.value })}
                          className="mt-1 w-full h-6 px-1.5 text-[11px] font-normal border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                      )}
                    </th>

                    {/* Inward Tolerance */}
                    <th className="px-4 py-2.5 border-r border-slate-100">
                      <div className="flex items-center justify-between gap-1">
                        <span>Inward Tolerance</span>
                        <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 hover:text-slate-600 cursor-pointer" onClick={() => handleSortGroup('tolerance')} />
                      </div>
                    </th>

                    {/* Created */}
                    <th className="px-4 py-2.5 border-r border-slate-100">
                      <div className="flex items-center justify-between gap-1">
                        <span>Created</span>
                        <div className="flex items-center gap-1 text-slate-400">
                          <ArrowUpDown className="w-3.5 h-3.5 hover:text-slate-600 cursor-pointer" onClick={() => handleSortGroup('created_at')} />
                          <Search
                            className={`w-3.5 h-3.5 cursor-pointer ${
                              columnFilters.created ? 'text-blue-600 font-bold' : 'hover:text-slate-600'
                            }`}
                            onClick={() => toggleColumnSearch('created')}
                          />
                        </div>
                      </div>
                      {columnSearchOpen.created && (
                        <input
                          type="text"
                          placeholder="Filter created..."
                          value={columnFilters.created || ''}
                          onChange={(e) => setColumnFilters({ ...columnFilters, created: e.target.value })}
                          className="mt-1 w-full h-6 px-1.5 text-[11px] font-normal border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                      )}
                    </th>

                    {/* Last Updated */}
                    <th className="px-4 py-2.5 border-r border-slate-100">
                      <div className="flex items-center justify-between gap-1">
                        <span>Last Updated</span>
                        <div className="flex items-center gap-1 text-slate-400">
                          <ArrowUpDown className="w-3.5 h-3.5 hover:text-slate-600 cursor-pointer" onClick={() => handleSortGroup('created_at')} />
                          <Search
                            className={`w-3.5 h-3.5 cursor-pointer ${
                              columnFilters.updated ? 'text-blue-600 font-bold' : 'hover:text-slate-600'
                            }`}
                            onClick={() => toggleColumnSearch('updated')}
                          />
                        </div>
                      </div>
                      {columnSearchOpen.updated && (
                        <input
                          type="text"
                          placeholder="Filter updated..."
                          value={columnFilters.updated || ''}
                          onChange={(e) => setColumnFilters({ ...columnFilters, updated: e.target.value })}
                          className="mt-1 w-full h-6 px-1.5 text-[11px] font-normal border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                      )}
                    </th>

                    {/* Actions */}
                    <th className="px-4 py-2.5 text-center">
                      <span>Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {filteredItemGroups.map((g) => {
                    return (
                      <tr key={g.id} className="hover:bg-slate-50/70 transition-colors">
                        {/* Checkbox */}
                        <td className="w-10 px-3 py-3 text-center border-r border-slate-100">
                          <input
                            type="checkbox"
                            checked={selectedGroupIds.includes(g.id)}
                            onChange={() => handleToggleGroupRow(g.id)}
                            className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                        </td>

                        {/* Item Details: Blue bold link */}
                        <td className="px-4 py-3 border-r border-slate-100 font-semibold">
                          <button
                            type="button"
                            onClick={() => handleOpenEditGroup(g)}
                            className="text-[#0040c0] font-bold text-xs hover:underline cursor-pointer text-left"
                          >
                            {g.code || g.name}
                          </button>
                        </td>

                        {/* Item Type */}
                        <td className="px-4 py-3 border-r border-slate-100 text-slate-700 font-medium">
                          {g.item_type || 'WIP'}
                        </td>

                        {/* Unit */}
                        <td className="px-4 py-3 border-r border-slate-100 text-slate-700 font-medium">
                          {g.unit || 'pc'}
                        </td>

                        {/* Attributes */}
                        <td className="px-4 py-3 border-r border-slate-100 text-slate-500">
                          {g.attributes && g.attributes.length > 0 ? (
                            <span className="text-[11px] text-blue-600">{g.attributes.map((a) => a.name).join(', ')}</span>
                          ) : (
                            <span>-</span>
                          )}
                        </td>

                        {/* Item Count: [ 526 ⓘ ] badge */}
                        <td className="px-4 py-3 border-r border-slate-100">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedGroupFilter(g.id);
                              setActiveTab('items');
                              setShowFilterBar(true);
                            }}
                            title="View items in this group"
                            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 border border-blue-500 text-blue-600 bg-white hover:bg-blue-50 rounded text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <span>{g.items_count || 0}</span>
                            <Info className="w-3.5 h-3.5 text-blue-500" />
                          </button>
                        </td>

                        {/* Purchase Category */}
                        <td className="px-4 py-3 border-r border-slate-100 text-slate-600">
                          {g.purchase_category || '-'}
                        </td>

                        {/* Sale Category */}
                        <td className="px-4 py-3 border-r border-slate-100 text-slate-600">
                          {g.sale_category || '-'}
                        </td>

                        {/* Inward Tolerance */}
                        <td className="px-4 py-3 border-r border-slate-100 text-slate-600">
                          {g.tolerance !== undefined && g.tolerance !== null && Number(g.tolerance) > 0 ? `${g.tolerance}%` : '-'}
                        </td>

                        {/* Created */}
                        <td className="px-4 py-3 border-r border-slate-100 whitespace-nowrap">
                          <div className="text-slate-700">-</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">{formatDateTimeDisplay(g.created_at)}</div>
                        </td>

                        {/* Last Updated */}
                        <td className="px-4 py-3 border-r border-slate-100 whitespace-nowrap">
                          <div className="text-slate-700">-</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">{formatDateTimeDisplay(g.created_at)}</div>
                        </td>

                        {/* Actions: 4 blue icons */}
                        <td className="px-4 py-3 text-center whitespace-nowrap">
                          <div className="flex items-center justify-center gap-3 text-[#0040c0]">
                            {/* 1. Add item to group */}
                            <button
                              onClick={() => handleOpenCreateItemForGroup(g.id)}
                              title="Add Item to this Group"
                              className="hover:text-blue-800 transition-colors p-0.5 cursor-pointer"
                            >
                              <PlusCircle className="w-4 h-4" />
                            </button>

                            {/* 2. Download/Export */}
                            <button
                              onClick={() => handleExportCSV(g)}
                              title="Export Group"
                              className="hover:text-blue-800 transition-colors p-0.5 cursor-pointer"
                            >
                              <Download className="w-4 h-4" />
                            </button>

                            {/* 3. Upload/Import */}
                            <button
                              onClick={() => setIsGroupImportModalOpen(true)}
                              title="Quick Upload Items to Group"
                              className="hover:text-blue-800 transition-colors p-0.5 cursor-pointer"
                            >
                              <Upload className="w-4 h-4" />
                            </button>

                            {/* 4. More Vertical Dropdown (Image 3) */}
                            <div className="relative inline-block text-left" ref={actionMenuRef}>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenActionRowId(openActionRowId === g.id ? null : g.id);
                                }}
                                title="More Actions"
                                className="hover:text-blue-800 transition-colors p-0.5 cursor-pointer"
                              >
                                <MoreVertical className="w-4 h-4" />
                              </button>

                              {openActionRowId === g.id && (
                                <div className="absolute right-0 mt-1 w-44 bg-white border border-slate-200 rounded-lg shadow-xl py-1 z-50 text-xs text-left animate-in fade-in zoom-in-95 duration-100">
                                  <button
                                    onClick={() => {
                                      setOpenActionRowId(null);
                                      handleDuplicateGroup(g);
                                    }}
                                    className="w-full px-3.5 py-2 text-left flex items-center gap-2 hover:bg-slate-50 text-slate-800 font-medium cursor-pointer"
                                  >
                                    <Copy className="w-4 h-4 text-slate-600" />
                                    <span>Copy Item Group</span>
                                  </button>
                                  <button
                                    onClick={() => {
                                      setOpenActionRowId(null);
                                      handleDeleteGroup(g);
                                    }}
                                    className="w-full px-3.5 py-2 text-left flex items-center gap-2 hover:bg-rose-50 text-rose-600 font-medium cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4 text-rose-500" />
                                    <span>Deactivate</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden w-full">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center text-slate-400 gap-3">
              <RefreshCw className="w-8 h-8 animate-spin text-blue-500" />
              <span className="text-sm font-medium">Loading items...</span>
            </div>
          ) : filteredItems.length === 0 ? (
            /* Reference Pixel-Perfect Empty State */
            <div className="py-24 flex flex-col items-center justify-center text-center px-4">
              <div className="w-24 h-24 mb-4 flex items-center justify-center bg-slate-50 rounded-2xl border border-slate-100 shadow-inner">
                <svg
                  className="w-14 h-14 text-slate-300"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="22 12 16 12 14 15 10 15 8 12 2 12" />
                  <path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
                </svg>
              </div>
              <h3 className="text-base font-semibold text-slate-700">No data</h3>
              <p className="text-xs text-slate-400 mt-1 max-w-sm">
                No items found matching your filters. You can create a new item or import from CSV.
              </p>
              <div className="mt-5 flex items-center gap-3">
                <button
                  onClick={handleOpenCreateItem}
                  className="px-4 py-2 bg-blue-600 text-white text-xs font-semibold rounded-md hover:bg-blue-700 shadow-sm flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add First Item</span>
                </button>
                <button
                  disabled={!canBulkCsvItems}
                  title={canBulkCsvItems ? 'Import Items from CSV' : 'Requires [canBulkCsvImportExport] responsibility'}
                  onClick={() => setIsImportModalOpen(true)}
                  className="px-4 py-2 bg-white border border-slate-300 text-slate-700 text-xs font-semibold rounded-md hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed shadow-sm flex items-center gap-1.5"
                >
                  <Upload className="w-4 h-4" />
                  <span>Import from CSV</span>
                </button>
              </div>
            </div>
          ) : (
            /* Items Data Table */
            <div className="overflow-x-auto w-full">
            <table className={`w-full text-left border-collapse text-[11px] ${resizeMode ? 'table-fixed' : ''}`}>
              <thead>
                <tr className="bg-white border-b border-slate-200 text-slate-700 font-semibold select-none">
                  {/* Checkbox column */}
                  <th className="w-9 px-2 py-2.5 text-center border-r border-slate-100">
                    <input
                      type="checkbox"
                      checked={filteredItems.length > 0 && selectedRowIds.length === filteredItems.length}
                      onChange={() =>
                        setSelectedRowIds(
                          filteredItems.length > 0 && selectedRowIds.length === filteredItems.length
                            ? []
                            : filteredItems.map((i) => i.id)
                        )
                      }
                      className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                  </th>

                  {/* Dynamic Columns configured by Drawer with Sort & Inline Search */}
                  {visibleColumns.map((col) => {
                    const showSort = col.key !== 'bom_status' && col.key !== 'purchase_category' && col.key !== 'sale_category';
                    const showSearch = col.key !== 'bom_status' && col.key !== 'inward_tolerance';
                    return (
                      <th
                        key={col.key}
                        className="px-2.5 py-2.5 border-r border-slate-100 align-top"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            onClick={showSort ? () => handleSort(col.key) : undefined}
                            className={`leading-tight ${showSort ? 'cursor-pointer hover:text-slate-900' : ''}`}
                          >
                            {col.label}
                          </span>
                          {(showSort || showSearch) && (
                            <div className="flex items-center gap-0.5 text-slate-400 shrink-0">
                              {showSort && (
                                <span
                                  onClick={() => handleSort(col.key)}
                                  className="cursor-pointer hover:text-slate-600"
                                  title={`Sort by ${col.label}`}
                                >
                                  {sortColumn === col.key ? (
                                    sortDirection === 'asc' ? (
                                      <ArrowUp className="w-3 h-3 text-blue-600" />
                                    ) : (
                                      <ArrowDown className="w-3 h-3 text-blue-600" />
                                    )
                                  ) : (
                                    <ArrowUpDown className="w-3 h-3 hover:text-slate-600" />
                                  )}
                                </span>
                              )}
                              {showSearch && (
                                <Search
                                  className={`w-3 h-3 cursor-pointer ${
                                    columnFilters[col.key] ? 'text-blue-600 font-bold' : 'hover:text-slate-600'
                                  }`}
                                  onClick={() => toggleColumnSearch(col.key)}
                                />
                              )}
                            </div>
                          )}
                        </div>
                        {showSearch && columnSearchOpen[col.key] && (
                          <input
                            type="text"
                            placeholder={`Filter ${col.label.toLowerCase()}...`}
                            value={columnFilters[col.key] || ''}
                            onChange={(e) => setColumnFilters({ ...columnFilters, [col.key]: e.target.value })}
                            className="mt-1 w-full h-6 px-1.5 text-[11px] font-normal border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                        )}
                      </th>
                    );
                  })}

                  {/* Actions Column */}
                  <th className="w-20 px-2 py-2.5 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-700">
                {paginatedItems.map((item) => {
                  const isSelected = selectedRowIds.includes(item.id);
                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-blue-50/40 transition-colors ${
                        isSelected ? 'bg-blue-50/70' : ''
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="px-2 py-2 text-center border-r border-slate-100">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleRow(item.id)}
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </td>

                      {/* Visible Columns */}
                      {visibleColumns.map((col) => {
                        return (
                          <td key={col.key} className="px-2.5 py-2 border-r border-slate-100 align-top">
                            {col.key === 'item_details' && (
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditItem(item)}
                                    className="font-semibold text-[#1E63C4] hover:underline cursor-pointer text-left"
                                  >
                                    {item.item_code}
                                  </button>
                                  {hasBomStatus(item) && (
                                    <span
                                      title="BOM / Process Configured"
                                      className="inline-flex items-center justify-center text-emerald-600"
                                    >
                                      <GitBranch className="w-3.5 h-3.5" />
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-600 uppercase mt-0.5 leading-snug">
                                  {item.name}
                                </div>
                              </div>
                            )}

                            {col.key === 'bom_status' && (
                              hasBomStatus(item) ? (
                                <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-medium whitespace-nowrap">
                                  Available
                                </span>
                              ) : (
                                <span className="inline-block px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-medium whitespace-nowrap">
                                  Not available
                                </span>
                              )
                            )}

                            {col.key === 'purchase_category' && (
                              <span className="text-slate-600">
                                {item.purchase_category || item.item_group?.purchase_category || '-'}
                              </span>
                            )}

                            {col.key === 'sale_category' && (
                              <span className="text-slate-600">
                                {item.sale_category || item.item_group?.sale_category || '-'}
                              </span>
                            )}

                            {col.key === 'short_name' && (
                              <span className="text-slate-700 font-medium">
                                {item.short_name || '-'}
                              </span>
                            )}

                            {col.key === 'item_group' && (
                              <span className="text-slate-700 font-medium">
                                {item.item_group?.name || '-'}
                              </span>
                            )}

                            {col.key === 'item_type' && (
                              <span className="text-slate-700 font-medium">
                                {ITEM_TYPE_SHORT_LABELS[item.item_type] || item.item_type || '-'}
                              </span>
                            )}

                            {col.key === 'ref_id' && (
                              <span className="font-mono text-slate-600">
                                {item.short_name || '-'}
                              </span>
                            )}

                            {col.key === 'attributes' && (
                              <div className="flex flex-wrap gap-1">
                                {Object.entries(item.attributes || {}).length > 0 ? (
                                  Object.entries(item.attributes).map(([k, v]) => (
                                    <span
                                      key={k}
                                      className="px-1.5 py-0.5 bg-slate-50 border border-slate-200 rounded text-[10px] text-slate-600"
                                    >
                                      <strong className="text-slate-700">{k}:</strong> {v}
                                    </span>
                                  ))
                                ) : (
                                  <span className="text-slate-400">-</span>
                                )}
                              </div>
                            )}

                            {col.key === 'units' && (
                              <span className="font-semibold text-slate-700">{item.unit}</span>
                            )}

                            {col.key === 'expected_life_hours' && (
                              <span className="font-mono text-xs font-semibold text-slate-800">
                                {item.expected_life_hours ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                                    {item.expected_life_hours} hrs
                                  </span>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </span>
                            )}

                            {col.key === 'alt_uom' && (
                              <span className="text-slate-600">{item.alt_uom || '-'}</span>
                            )}

                            {col.key === 'uom_relation' && (
                              <span className="font-medium text-slate-700">
                                {item.uom_relation ? (
                                  <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-mono">
                                    {item.uom_relation}
                                  </span>
                                ) : item.alt_uom ? (
                                  <span className="inline-block px-2 py-0.5 rounded bg-slate-50 text-slate-700 border border-slate-200 text-[11px] font-mono">
                                    1 {item.alt_uom} = {item.uom_conversion || 1} {item.unit}
                                  </span>
                                ) : (
                                  <span className="text-slate-400">-</span>
                                )}
                              </span>
                            )}

                            {col.key === 'hsn_sac_code' && (
                              <span className="font-mono text-slate-600">{item.hsn_sac_code || '-'}</span>
                            )}

                            {col.key === 'gst_rate' && (
                              <span className="font-medium text-slate-700">
                                {item.gst_rate !== null && item.gst_rate !== undefined
                                  ? `${item.gst_rate}%`
                                  : '-'}
                              </span>
                            )}

                            {col.key === 'linked_partners' && (
                              <span className="text-slate-600">{item.linked_partners || '-'}</span>
                            )}

                            {col.key === 'subcontracted' && (
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                  item.subcontracted
                                    ? 'bg-blue-100 text-blue-800'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {item.subcontracted ? 'Yes' : 'No'}
                              </span>
                            )}

                            {col.key === 'inward_tolerance' && (
                              <span className="font-mono text-slate-600">
                                {item.inward_tolerance ? `±${item.inward_tolerance}%` : '-'}
                              </span>
                            )}

                            {col.key === 'created' && (
                              <div className="whitespace-nowrap">
                                <div className="text-slate-700">{item.created_by || '-'}</div>
                                <div className="text-[11px] text-slate-400 mt-0.5">
                                  {formatDateTimeDisplay(item.created_at)}
                                </div>
                              </div>
                            )}

                            {col.key === 'updated' && (
                              <div className="whitespace-nowrap">
                                <div className="text-slate-700">{item.updated_by || '-'}</div>
                                <div className="text-[11px] text-slate-400 mt-0.5">
                                  {formatDateTimeDisplay(item.updated_at)}
                                </div>
                              </div>
                            )}
                          </td>
                        );
                      })}

                      {/* Row Action Buttons */}
                      <td className="px-1.5 py-2 text-center">
                        <div className="flex items-center justify-center gap-0.5">
                          <button
                            onClick={() => handleOpenEditItem(item)}
                            title="Edit Item"
                            className="p-1 rounded text-slate-500 hover:text-blue-600 hover:bg-blue-50"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDuplicateItem(item)}
                            title="Duplicate Item"
                            className="p-1 rounded text-slate-500 hover:text-indigo-600 hover:bg-indigo-50"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleOpenSingleDelete(item)}
                            title="Delete Item"
                            className="p-1 rounded text-rose-500 hover:text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          )}

          {/* 15-items-per-page Pagination Footer */}
          {!loading && filteredItems.length > 0 && (
            <div className="bg-slate-50 border-t border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
              <div>
                Showing{' '}
                <span className="font-semibold text-slate-800">
                  {(safeItemsPage - 1) * ITEMS_PAGE_SIZE + 1}
                </span>{' '}
                to{' '}
                <span className="font-semibold text-slate-800">
                  {Math.min(safeItemsPage * ITEMS_PAGE_SIZE, filteredItems.length)}
                </span>{' '}
                of <span className="font-semibold text-slate-800">{filteredItems.length}</span> items
                <span className="ml-2 text-[11px] text-slate-400">(15 per page)</span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setItemsPage(1)}
                  disabled={safeItemsPage <= 1}
                  className="px-2 py-1 border border-slate-300 bg-white hover:bg-slate-100 rounded disabled:opacity-40 disabled:cursor-not-allowed font-medium cursor-pointer"
                >
                  First
                </button>
                <button
                  type="button"
                  onClick={() => setItemsPage((p) => Math.max(1, p - 1))}
                  disabled={safeItemsPage <= 1}
                  className="px-2.5 py-1 border border-slate-300 bg-white hover:bg-slate-100 rounded disabled:opacity-40 disabled:cursor-not-allowed font-medium cursor-pointer"
                >
                  Prev
                </button>

                {Array.from({ length: totalItemsPages }, (_, idx) => idx + 1)
                  .filter(
                    (p) =>
                      p === 1 ||
                      p === totalItemsPages ||
                      Math.abs(p - safeItemsPage) <= 2
                  )
                  .reduce<(number | 'ellipsis')[]>((acc, p, i, arr) => {
                    if (i > 0 && p - arr[i - 1] > 1) acc.push('ellipsis');
                    acc.push(p);
                    return acc;
                  }, [])
                  .map((entry, idx) =>
                    entry === 'ellipsis' ? (
                      <span key={`el-${idx}`} className="px-1.5 text-slate-400">
                        …
                      </span>
                    ) : (
                      <button
                        key={entry}
                        type="button"
                        onClick={() => setItemsPage(entry)}
                        className={`min-w-[28px] px-2 py-1 border rounded font-semibold cursor-pointer transition-colors ${
                          entry === safeItemsPage
                            ? 'bg-[#0b3b95] text-white border-[#0b3b95]'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {entry}
                      </button>
                    )
                  )}

                <button
                  type="button"
                  onClick={() => setItemsPage((p) => Math.min(totalItemsPages, p + 1))}
                  disabled={safeItemsPage >= totalItemsPages}
                  className="px-2.5 py-1 border border-slate-300 bg-white hover:bg-slate-100 rounded disabled:opacity-40 disabled:cursor-not-allowed font-medium cursor-pointer"
                >
                  Next
                </button>
                <button
                  type="button"
                  onClick={() => setItemsPage(totalItemsPages)}
                  disabled={safeItemsPage >= totalItemsPages}
                  className="px-2 py-1 border border-slate-300 bg-white hover:bg-slate-100 rounded disabled:opacity-40 disabled:cursor-not-allowed font-medium cursor-pointer"
                >
                  Last
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>

      {/* ========================================================================= */}
      {/* CUSTOMIZE TABLE VIEW SIDE DRAWER (Reference: media_1789984009416.png)     */}
      {/* ========================================================================= */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
          {/* Dimmed backdrop */}
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px] transition-opacity"
            onClick={() => setIsDrawerOpen(false)}
          />

          {/* Drawer container */}
          <div className="relative w-full max-w-md bg-white shadow-2xl flex flex-col h-full z-10 animate-in slide-in-from-right duration-200">
            {/* Drawer Header */}
            <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">Customize Table View</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Rearrange and toggle columns to focus on what matters
                </p>
              </div>
              <button
                onClick={() => setIsDrawerOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-md hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Column List */}
            <div className="flex-1 overflow-y-auto px-6 py-3 divide-y divide-slate-100">
              {tempColumns.map((col, idx) => (
                <div
                  key={col.key}
                  className="py-3 flex items-center justify-between gap-3 group hover:bg-slate-50/80 px-2 rounded-md transition-colors"
                >
                  {/* Left: Drag Handle & Reorder arrows */}
                  <div className="flex items-center gap-1.5 text-slate-400">
                    <GripVertical className="w-4 h-4 cursor-grab active:cursor-grabbing text-slate-300 group-hover:text-slate-400" />
                    <div className="flex flex-col">
                      <button
                        onClick={() => moveColumn(idx, 'up')}
                        disabled={idx === 0}
                        title="Move Up"
                        className="text-slate-400 hover:text-blue-600 disabled:opacity-20 leading-none p-0.5"
                      >
                        ▲
                      </button>
                      <button
                        onClick={() => moveColumn(idx, 'down')}
                        disabled={idx === tempColumns.length - 1}
                        title="Move Down"
                        className="text-slate-400 hover:text-blue-600 disabled:opacity-20 leading-none p-0.5"
                      >
                        ▼
                      </button>
                    </div>
                  </div>

                  {/* Middle: Pencil Icon & Column Name (with rename inline support) */}
                  <div className="flex-1 flex items-center gap-2">
                    {editingColKey === col.key ? (
                      <div className="flex items-center gap-1.5 flex-1">
                        <input
                          type="text"
                          value={editingColLabel}
                          onChange={(e) => setEditingColLabel(e.target.value)}
                          className="h-7 text-xs px-2 border border-blue-400 rounded w-full focus:outline-none focus:ring-1 focus:ring-blue-500"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveRename(col.key);
                            if (e.key === 'Escape') setEditingColKey(null);
                          }}
                        />
                        <button
                          onClick={() => handleSaveRename(col.key)}
                          className="p-1 text-blue-600 hover:bg-blue-50 rounded"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          onClick={() => {
                            setEditingColKey(col.key);
                            setEditingColLabel(col.label);
                          }}
                          title="Rename Column"
                          className="text-slate-400 hover:text-slate-700"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <span
                          className={`text-xs font-medium select-none ${
                            col.visible ? 'text-slate-800' : 'text-slate-400'
                          }`}
                        >
                          {col.label}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Right: Checkbox */}
                  <div>
                    <input
                      type="checkbox"
                      checked={col.visible}
                      disabled={col.canHide === false}
                      onChange={() => toggleColumnVisibility(col.key)}
                      className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer disabled:opacity-50"
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Drawer Footer (Reference: media_1789984009416.png) */}
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              {/* Resize Columns Button */}
              <button
                type="button"
                onClick={() => setResizeMode(!resizeMode)}
                className={`text-xs font-medium px-3 py-2 rounded border flex items-center gap-1.5 transition-colors ${
                  resizeMode
                    ? 'bg-blue-50 border-blue-400 text-blue-700'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span>&lt;&gt;</span>
                <span>Resize Columns</span>
              </button>

              <div className="flex items-center gap-2">
                {/* Reset Changes Button */}
                <button
                  type="button"
                  onClick={handleResetDrawerChanges}
                  className="px-3.5 py-2 text-xs font-semibold text-rose-600 border border-rose-300 rounded hover:bg-rose-50 transition-colors"
                >
                  Reset Changes
                </button>

                {/* Apply Changes Button */}
                <button
                  type="button"
                  onClick={handleApplyDrawerChanges}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F172A] hover:bg-slate-800 rounded shadow transition-colors"
                >
                  Apply Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* CSV IMPORT MODAL                                                          */}
      {/* ========================================================================= */}
      {isImportModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Import Items from CSV</h3>
                <p className="text-xs text-slate-500">Upload a spreadsheet of items to import or update in bulk.</p>
              </div>
              <button
                onClick={() => {
                  setIsImportModalOpen(false);
                  setImportFile(null);
                  setImportPreviewData([]);
                  setImportError(null);
                }}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {importError && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-600" />
                <span>{importError}</span>
              </div>
            )}

            {/* File Dropzone */}
            <div className="border-2 border-dashed border-slate-300 rounded-lg p-6 text-center hover:border-blue-400 transition-colors bg-slate-50/50 mb-4">
              <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-xs text-slate-600 font-medium mb-1">
                {importFile ? importFile.name : 'Select a .csv file from your computer'}
              </p>
              <p className="text-[11px] text-slate-400 mb-3">Comma-separated values (.csv) format</p>
              <input
                type="file"
                accept=".csv"
                onChange={handleFileChange}
                className="hidden"
                id="csv-file-input"
              />
              <div className="flex items-center justify-center gap-3">
                <label
                  htmlFor="csv-file-input"
                  className="px-3.5 py-1.5 bg-white border border-slate-300 rounded text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer shadow-sm"
                >
                  Browse File
                </label>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="text-xs text-blue-600 hover:underline flex items-center gap-1 font-medium"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Sample Template</span>
                </button>
              </div>
            </div>

            {/* Preview of Parsed Rows */}
            {importPreviewData.length > 0 && (
              <div className="mb-4">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-2">
                  <span>Previewing {Math.min(5, importPreviewData.length)} of {importPreviewData.length} records:</span>
                  <span className="text-emerald-600 font-normal">Valid format detected</span>
                </div>
                <div className="border border-slate-200 rounded-lg overflow-x-auto max-h-48 text-[11px]">
                  <table className="w-full text-left">
                    <thead className="bg-slate-100 text-slate-600 font-medium">
                      <tr>
                        {Object.keys(importPreviewData[0]).slice(0, 5).map((col) => (
                          <th key={col} className="p-2 border-r border-slate-200 truncate">{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {importPreviewData.slice(0, 5).map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-50">
                          {Object.keys(importPreviewData[0]).slice(0, 5).map((col) => (
                            <td key={col} className="p-2 border-r border-slate-100 truncate max-w-[120px]">
                              {String(row[col] || '')}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => {
                  setIsImportModalOpen(false);
                  setImportFile(null);
                  setImportPreviewData([]);
                }}
                className="px-4 py-2 border border-slate-300 rounded text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                disabled={importPreviewData.length === 0 || importing}
                className="px-5 py-2 bg-blue-600 text-white rounded text-xs font-semibold hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1.5 shadow"
              >
                {importing && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>Import {importPreviewData.length} Items</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ITEM GROUPS CSV IMPORT MODAL                                              */}
      {/* ========================================================================= */}
      {isGroupImportModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Import Item Groups from CSV</h3>
                <p className="text-xs text-slate-500">Upload a spreadsheet of item groups to import or update in bulk.</p>
              </div>
              <button
                onClick={() => {
                  setIsGroupImportModalOpen(false);
                  setGroupImportFile(null);
                  setGroupImportPreviewData([]);
                  setGroupImportError(null);
                }}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {groupImportError && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-600" />
                <span>{groupImportError}</span>
              </div>
            )}

            {/* File Dropzone */}
            <div className="border-2 border-dashed border-slate-300 rounded-lg p-6 text-center hover:border-blue-400 transition-colors bg-slate-50/50 mb-4">
              <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-xs text-slate-600 font-medium mb-1">
                {groupImportFile ? groupImportFile.name : 'Select an Item Groups .csv file from your computer'}
              </p>
              <p className="text-[11px] text-slate-400 mb-3">Comma-separated values (.csv) format</p>
              <input
                type="file"
                accept=".csv"
                onChange={handleGroupFileChange}
                className="hidden"
                id="csv-group-file-input"
              />
              <div className="flex items-center justify-center gap-3">
                <label
                  htmlFor="csv-group-file-input"
                  className="px-3.5 py-1.5 bg-white border border-slate-300 rounded text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer shadow-sm"
                >
                  Browse File
                </label>
                <button
                  type="button"
                  onClick={handleDownloadGroupTemplate}
                  className="text-xs text-blue-600 hover:underline flex items-center gap-1 font-medium"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Sample Template</span>
                </button>
              </div>
            </div>

            {/* Preview of Parsed Rows */}
            {groupImportPreviewData.length > 0 && (
              <div className="mb-4">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-2">
                  <span>Previewing {Math.min(5, groupImportPreviewData.length)} of {groupImportPreviewData.length} records:</span>
                  <span className="text-emerald-600 font-normal">Valid format detected</span>
                </div>
                <div className="border border-slate-200 rounded-lg overflow-x-auto max-h-48 text-[11px]">
                  <table className="w-full text-left">
                    <thead className="bg-slate-100 text-slate-600 font-medium">
                      <tr>
                        {Object.keys(groupImportPreviewData[0]).slice(0, 6).map((col) => (
                          <th key={col} className="p-2 border-r border-slate-200 truncate">{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {groupImportPreviewData.slice(0, 5).map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-50">
                          {Object.keys(groupImportPreviewData[0]).slice(0, 6).map((col) => (
                            <td key={col} className="p-2 border-r border-slate-100 truncate max-w-[120px]">
                              {String(row[col] || '')}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => {
                  setIsGroupImportModalOpen(false);
                  setGroupImportFile(null);
                  setGroupImportPreviewData([]);
                  setGroupImportError(null);
                }}
                className="px-4 py-2 border border-slate-300 rounded text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmGroupImport}
                disabled={groupImportPreviewData.length === 0 || groupImporting}
                className="px-5 py-2 bg-blue-600 text-white rounded text-xs font-semibold hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1.5 shadow"
              >
                {groupImporting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>Import {groupImportPreviewData.length} Item Groups</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* DELETE CONFIRMATION MODAL                                                 */}
      {/* ========================================================================= */}
      {deleteConfirmation.isOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 border border-slate-200">
            <div className="flex items-center gap-3 text-rose-600 mb-3">
              <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center">
                <Trash2 className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">{deleteConfirmation.title}</h3>
            </div>
            <p className="text-xs text-slate-600 mb-6">{deleteConfirmation.message}</p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteConfirmation({ isOpen: false, ids: [], title: '', message: '' })}
                className="px-4 py-2 border border-slate-300 rounded text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecuteDelete}
                className="px-5 py-2 bg-rose-600 text-white rounded text-xs font-semibold hover:bg-rose-700 shadow"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* CREATE / EDIT / DUPLICATE ITEM MODAL                                      */}
      {/* ========================================================================= */}
      {isItemModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 shrink-0">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingItemId ? 'Edit Item' : 'New Item'}
                </h3>
                <p className="text-xs text-slate-500">
                  Define specifications, categorization, attributes, and tax rules.
                </p>
              </div>
              <button
                onClick={() => setIsItemModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="flex flex-col flex-1 min-h-0 text-xs">
              <div className="px-6 py-4 overflow-y-auto flex-1 space-y-4">
              {itemFormErrors.form && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">
                  {itemFormErrors.form}
                </div>
              )}
              {/* Row 1: Code & Name */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Item Code</label>
                  <input
                    type="text"
                    placeholder="Auto-generated if empty"
                    value={itemFormData.item_code}
                    onChange={(e) => setItemFormData({ ...itemFormData, item_code: e.target.value })}
                    className="w-full h-8 px-2.5 border border-slate-300 rounded font-mono uppercase focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Item Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Hex Bolt M12 x 50"
                    value={itemFormData.name}
                    onChange={(e) => setItemFormData({ ...itemFormData, name: e.target.value })}
                    className="w-full h-8 px-2.5 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  />
                  {itemFormErrors.name && (
                    <p className="text-rose-500 text-[11px] mt-0.5">{itemFormErrors.name}</p>
                  )}
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Short Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Hex Bolt M12"
                    value={itemFormData.short_name}
                    onChange={(e) => setItemFormData({ ...itemFormData, short_name: e.target.value })}
                    className="w-full h-8 px-2.5 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Row 2: Item Group, Type & Site */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-medium text-slate-700">
                      Item Group <span className="text-rose-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowGroupForm(true)}
                      className="text-[11px] text-blue-600 hover:underline"
                    >
                      + Add Group
                    </button>
                  </div>
                  <select
                    value={itemFormData.item_group_id}
                    onChange={(e) => {
                      const newGroupId = e.target.value;
                      const selectedG = itemGroups.find((g) => g.id === newGroupId);
                      const newGroupAttrs: Record<string, string> = {};
                      if (selectedG?.attributes && Array.isArray(selectedG.attributes)) {
                        selectedG.attributes.forEach((a) => {
                          newGroupAttrs[a.name] = itemFormData.groupAttributesValues[a.name] || '';
                        });
                      }

                      // Linked Item Type
                      let linkedItemType = itemFormData.item_type;
                      if (selectedG?.item_type) {
                        const rawType = selectedG.item_type.toUpperCase();
                        if (rawType === 'RM' || rawType === 'RAW_MATERIAL') {
                          linkedItemType = 'RAW_MATERIAL';
                        } else if (rawType === 'MANUFACTURED' || rawType === 'FG') {
                          linkedItemType = 'MANUFACTURED';
                        } else if (rawType === 'TRADING') {
                          linkedItemType = 'TRADING';
                        } else if (rawType === 'SERVICE') {
                          linkedItemType = 'SERVICE';
                        }
                      }

                      // Linked Unit
                      const linkedUnit = selectedG?.unit || itemFormData.unit;

                      // Linked Site: If group has an assigned site, adopt it
                      const linkedSiteId = selectedG?.site_id || itemFormData.site_id;

                      // Linked Tolerance
                      const linkedTolerance =
                        selectedG?.tolerance !== undefined && selectedG?.tolerance !== null && selectedG.tolerance > 0
                          ? selectedG.tolerance
                          : itemFormData.inward_tolerance;

                      // Linked Code suggestion: if empty or starts with ITM- or old group code
                      let nextCode = itemFormData.item_code;
                      const oldGroupCode = itemGroups.find((g) => g.id === itemFormData.item_group_id)?.code;
                      if (!nextCode || nextCode.startsWith('ITM-') || (oldGroupCode && nextCode.startsWith(oldGroupCode))) {
                        if (selectedG?.code) {
                          nextCode = `${selectedG.code}-`;
                        }
                      }

                      setItemFormData((prev) => ({
                        ...prev,
                        item_group_id: newGroupId,
                        item_code: nextCode,
                        unit: linkedUnit,
                        item_type: linkedItemType,
                        site_id: linkedSiteId,
                        inward_tolerance: linkedTolerance,
                        groupAttributesValues: newGroupAttrs,
                        uom_relation: prev.alt_uom?.trim()
                          ? `1 ${prev.alt_uom.trim()} = ${prev.uom_conversion || 1} ${linkedUnit}`
                          : '',
                      }));
                    }}
                    className="w-full h-8 px-2.5 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="">Select Item Group</option>
                    {itemGroups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} ({g.code})
                      </option>
                    ))}
                  </select>
                  {/* Group Code section */}
                  <div className="mt-1.5 flex items-center justify-between text-[11px] bg-slate-50 px-2 py-1 rounded border border-slate-200">
                    <span className="text-slate-500 font-medium">Group Code:</span>
                    {itemGroups.find((g) => g.id === itemFormData.item_group_id) ? (
                      <span className="font-mono font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                        {itemGroups.find((g) => g.id === itemFormData.item_group_id)?.code}
                      </span>
                    ) : (
                      <span className="text-slate-400 italic">No group selected</span>
                    )}
                  </div>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Item Type</label>
                  <select
                    value={itemFormData.item_type}
                    onChange={(e) => setItemFormData({ ...itemFormData, item_type: e.target.value })}
                    className="w-full h-8 px-2.5 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="">Select Item Type</option>
                    <option value="RAW_MATERIAL">Raw Material</option>
                    <option value="MANUFACTURED">Manufactured</option>
                    <option value="TRADING">Trading</option>
                    <option value="SERVICE">Service</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Assigned Site</label>
                  <select
                    value={itemFormData.site_id}
                    onChange={(e) => setItemFormData({ ...itemFormData, site_id: e.target.value })}
                    className="w-full h-8 px-2.5 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="">All Sites (Global)</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Row 3: Units, Alt UOM, Tolerance */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Units (Base UOM) <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={itemFormData.unit}
                    onChange={(e) => {
                      const newUnit = e.target.value;
                      setItemFormData((prev) => ({
                        ...prev,
                        unit: newUnit,
                        uom_relation: prev.alt_uom?.trim() ? `1 ${prev.alt_uom.trim()} = ${prev.uom_conversion || 1} ${newUnit}` : '',
                      }));
                    }}
                    className="w-full h-8 px-2.5 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="">Select Unit</option>
                    {COMMON_UNITS.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Alt UOM (Purchase)</label>
                  <input
                    type="text"
                    placeholder="e.g. Box, Bundle, Pack"
                    value={itemFormData.alt_uom}
                    onChange={(e) => {
                      const newAlt = e.target.value;
                      setItemFormData((prev) => ({
                        ...prev,
                        alt_uom: newAlt,
                        uom_relation: newAlt.trim() ? `1 ${newAlt.trim()} = ${prev.uom_conversion || 1} ${prev.unit}` : '',
                      }));
                    }}
                    className="w-full h-8 px-2.5 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Inward Tolerance (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    onKeyDown={(e) => ['e', 'E', '+', '-'].includes(e.key) && e.preventDefault()}
                    placeholder="e.g. 5 for ±5%"
                    value={itemFormData.inward_tolerance}
                    onChange={(e) =>
                      setItemFormData({ ...itemFormData, inward_tolerance: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full h-8 px-2.5 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* UOM Relation Section: Units <=> Alt UOM */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <label className="block font-semibold text-slate-800 text-xs">
                      UOM Relation / Conversion
                    </label>
                    <p className="text-[11px] text-slate-500">
                      Define the conversion: how many {itemFormData.unit || 'units'} equal 1 {itemFormData.alt_uom || 'Alt UOM'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 bg-white px-3 py-1.5 border border-slate-300 rounded-md shadow-sm">
                    <span className="font-semibold text-slate-700 text-xs whitespace-nowrap">
                      1 {itemFormData.alt_uom?.trim() || 'Alt UOM'} =
                    </span>
                    <input
                      type="number"
                      step="any"
                      min="0.0001"
                      onKeyDown={(e) => ['e', 'E', '+', '-'].includes(e.key) && e.preventDefault()}
                      placeholder="1"
                      value={itemFormData.uom_conversion ?? 1}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 1;
                        setItemFormData((prev) => ({
                          ...prev,
                          uom_conversion: val,
                          uom_relation: prev.alt_uom?.trim() ? `1 ${prev.alt_uom.trim()} = ${val} ${prev.unit}` : '',
                        }));
                      }}
                      className="w-20 h-7 px-2 text-xs border border-slate-300 rounded text-center font-bold text-blue-600 focus:ring-1 focus:ring-blue-500"
                    />
                    <span className="font-semibold text-slate-700 text-xs whitespace-nowrap">
                      {itemFormData.unit || 'Units'}
                    </span>
                  </div>
                </div>
                {itemFormData.alt_uom?.trim() && (
                  <div className="mt-2 flex items-center gap-2 text-[11px] text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded border border-emerald-200">
                    <span className="font-medium">Active Relation:</span>
                    <span className="font-mono font-bold">
                      1 {itemFormData.alt_uom.trim()} = {itemFormData.uom_conversion || 1} {itemFormData.unit}
                    </span>
                  </div>
                )}
              </div>

              {/* Row 4: HSN/SAC, GST Rate, Subcontracted */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">HSN/SAC Code</label>
                  <input
                    type="text"
                    placeholder="e.g. 7318"
                    value={itemFormData.hsn_sac_code}
                    onChange={(e) => setItemFormData({ ...itemFormData, hsn_sac_code: e.target.value })}
                    className="w-full h-8 px-2.5 border border-slate-300 rounded font-mono focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">GST Rate (%)</label>
                  <select
                    value={itemFormData.gst_rate}
                    onChange={(e) =>
                      setItemFormData({ ...itemFormData, gst_rate: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full h-8 px-2.5 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="">Select GST Rate</option>
                    <option value="0">0%</option>
                    <option value="5">5%</option>
                    <option value="12">12%</option>
                    <option value="18">18%</option>
                    <option value="28">28%</option>
                  </select>
                </div>
                <div className="flex items-center gap-2 pt-6">
                  <input
                    type="checkbox"
                    id="subcontracted-check"
                    checked={itemFormData.subcontracted}
                    onChange={(e) => setItemFormData({ ...itemFormData, subcontracted: e.target.checked })}
                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                  <label htmlFor="subcontracted-check" className="font-medium text-slate-700 cursor-pointer">
                    Subcontracted (Job Work)
                  </label>
                </div>
              </div>
              {/* Linked Group Attributes */}
              {(() => {
                const currentGroup = itemGroups.find((g) => g.id === itemFormData.item_group_id);
                if (!currentGroup || !currentGroup.attributes || currentGroup.attributes.length === 0) return null;
                return (
                  <div className="border border-blue-200 rounded-lg p-3 bg-blue-50/40">
                    <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-blue-100">
                      <div className="flex items-center gap-1.5">
                        <Tag className="w-3.5 h-3.5 text-blue-600" />
                        <span className="font-semibold text-slate-800 text-xs">
                          Group Attributes ({currentGroup.name})
                        </span>
                      </div>
                      <span className="text-[10px] text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full font-medium">
                        Linked from {currentGroup.code}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {currentGroup.attributes.map((attr, idx) => (
                        <div key={idx}>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">
                            {attr.name}
                            {attr.required && <span className="text-rose-500 ml-0.5">*</span>}
                            <span className="text-[10px] text-slate-400 font-normal ml-1.5">({attr.type})</span>
                          </label>
                          {attr.values && attr.values.length > 0 ? (
                            <div>
                              <input
                                type="text"
                                list={`group-attr-opts-${idx}`}
                                placeholder={`Select or type ${attr.name}`}
                                value={itemFormData.groupAttributesValues[attr.name] || ''}
                                onChange={(e) =>
                                  setItemFormData((prev) => ({
                                    ...prev,
                                    groupAttributesValues: {
                                      ...prev.groupAttributesValues,
                                      [attr.name]: e.target.value,
                                    },
                                  }))
                                }
                                className="w-full h-8 px-2.5 text-xs border border-slate-300 rounded bg-white focus:ring-1 focus:ring-blue-500"
                              />
                              <datalist id={`group-attr-opts-${idx}`}>
                                {attr.values.map((val, vi) => (
                                  <option key={vi} value={val} />
                                ))}
                              </datalist>
                            </div>
                          ) : attr.type === 'Number' ? (
                            <input
                              type="number"
                              step="any"
                              onKeyDown={(e) => ['e', 'E', '+', '-'].includes(e.key) && e.preventDefault()}
                              placeholder={`Enter ${attr.name}`}
                              value={itemFormData.groupAttributesValues[attr.name] || ''}
                              onChange={(e) =>
                                setItemFormData((prev) => ({
                                  ...prev,
                                  groupAttributesValues: {
                                    ...prev.groupAttributesValues,
                                    [attr.name]: e.target.value,
                                  },
                                }))
                              }
                              className="w-full h-8 px-2.5 text-xs border border-slate-300 rounded bg-white focus:ring-1 focus:ring-blue-500"
                            />
                          ) : (
                            <input
                              type="text"
                              placeholder={`Enter ${attr.name}`}
                              value={itemFormData.groupAttributesValues[attr.name] || ''}
                              onChange={(e) =>
                                setItemFormData((prev) => ({
                                  ...prev,
                                  groupAttributesValues: {
                                    ...prev.groupAttributesValues,
                                    [attr.name]: e.target.value,
                                  },
                                }))
                              }
                              className={`w-full h-8 px-2.5 text-xs border rounded bg-white focus:ring-1 focus:ring-blue-500 ${
                                itemFormErrors[`group_attr_${attr.name}`] ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
                              }`}
                            />
                          )}
                          {itemFormErrors[`group_attr_${attr.name}`] && (
                            <span className="text-[10px] text-rose-500 mt-1 block font-medium">
                              {itemFormErrors[`group_attr_${attr.name}`]}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Component Operating Life Standards */}
              <div className="border border-indigo-200/80 rounded-lg p-3.5 bg-indigo-50/30 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-xs text-indigo-950 block">
                      Component Operating Life &amp; Wear Standards
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Configure expected running hours for vehicle equipment wear tracking &amp; premature failure alerts.
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Expected Life (Hours)
                    </label>
                    <input
                      type="number"
                      step="1"
                      placeholder="e.g. 1000"
                      value={itemFormData.expected_life_hours}
                      onChange={(e) => setItemFormData({ ...itemFormData, expected_life_hours: e.target.value })}
                      className="w-full h-8 px-2.5 border border-slate-300 rounded text-xs bg-white font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Warning Alert (%)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      placeholder="80"
                      value={itemFormData.warning_threshold_pct}
                      onChange={(e) => setItemFormData({ ...itemFormData, warning_threshold_pct: e.target.value })}
                      className="w-full h-8 px-2.5 border border-slate-300 rounded text-xs bg-white font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Early Failure (%)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      placeholder="80"
                      value={itemFormData.early_failure_threshold_pct}
                      onChange={(e) => setItemFormData({ ...itemFormData, early_failure_threshold_pct: e.target.value })}
                      className="w-full h-8 px-2.5 border border-slate-300 rounded text-xs bg-white font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Max Calendar (Days)
                    </label>
                    <input
                      type="number"
                      placeholder="e.g. 180 (Optional)"
                      value={itemFormData.max_calendar_days}
                      onChange={(e) => setItemFormData({ ...itemFormData, max_calendar_days: e.target.value })}
                      className="w-full h-8 px-2.5 border border-slate-300 rounded text-xs bg-white font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Dynamic Attributes (Key-Value) */}
              <div className="border border-slate-200 rounded-lg p-3 bg-slate-50">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold text-slate-700">Additional Custom Attributes</span>
                  <button
                    type="button"
                    onClick={() =>
                      setItemFormData((prev) => ({
                        ...prev,
                        attributesList: [...prev.attributesList, { key: '', value: '' }],
                      }))
                    }
                    className="text-[11px] text-blue-600 hover:underline font-medium"
                  >
                    + Add Attribute
                  </button>
                </div>
                <div className="space-y-2">
                  {itemFormData.attributesList.map((attr, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Key (e.g. Material)"
                        value={attr.key}
                        onChange={(e) => {
                          const updated = [...itemFormData.attributesList];
                          updated[idx].key = e.target.value;
                          setItemFormData({ ...itemFormData, attributesList: updated });
                        }}
                        className="w-1/2 h-7 px-2 border border-slate-300 rounded bg-white"
                      />
                      <input
                        type="text"
                        placeholder="Value (e.g. SS304)"
                        value={attr.value}
                        onChange={(e) => {
                          const updated = [...itemFormData.attributesList];
                          updated[idx].value = e.target.value;
                          setItemFormData({ ...itemFormData, attributesList: updated });
                        }}
                        className="w-1/2 h-7 px-2 border border-slate-300 rounded bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const updated = itemFormData.attributesList.filter((_, i) => i !== idx);
                          setItemFormData({
                            ...itemFormData,
                            attributesList: updated.length > 0 ? updated : [{ key: '', value: '' }],
                          });
                        }}
                        className="p-1 text-slate-400 hover:text-rose-600"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 px-6 py-3.5 bg-slate-50/70 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsItemModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingItem}
                  className="px-5 py-2 bg-blue-600 text-white rounded text-xs font-semibold hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1.5 shadow"
                >
                  {submittingItem && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Item</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ========================================================================= */}
      {/* ADD NEW ITEM GROUP — FULL PAGE FORM                                       */}
      {/* ========================================================================= */}
      {showGroupForm && (
        <div className="fixed inset-0 z-50 bg-[#F8FAFC] overflow-auto">
          {/* Header */}
          <div className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between sticky top-0 z-10">
            <div className="flex items-center gap-3">
              <button
                onClick={() => {
                  setShowGroupForm(false);
                  setEditingGroupId(null);
                }}
                className="text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h2 className="text-lg font-bold text-slate-900">
                {editingGroupId ? 'Edit Item Group' : 'Add New Item Groups'}
              </h2>
            </div>
            <button
              onClick={() => setShowPurchaseSaleConfig(!showPurchaseSaleConfig)}
              className="flex items-center gap-1.5 px-4 py-2 border border-blue-300 rounded-lg text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 transition-colors"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Purchase/Sale Category & Tolerance</span>
            </button>
          </div>

          {/* Form Body */}
          <div className="w-full px-6 py-6">
            {groupFormErrors.form && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded text-xs text-rose-700">
                {groupFormErrors.form}
              </div>
            )}

            <form onSubmit={handleSaveGroup} className="space-y-6">
              {/* Row 1 — Group Code, Title, Profile, Item Type, Unit, Sites */}
              <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Group Code
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. GRP-001 (Auto)"
                    value={groupFormData.code}
                    onChange={(e) => setGroupFormData({ ...groupFormData, code: e.target.value.toUpperCase() })}
                    className="w-full h-9 px-3 text-xs border border-slate-300 rounded-md font-mono uppercase focus:outline-none focus:ring-1 focus:ring-blue-500 bg-white"
                  />
                  {groupFormErrors.code && (
                    <p className="text-rose-500 text-[11px] mt-0.5">{groupFormErrors.code}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Title<span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Enter title"
                    value={groupFormData.name}
                    onChange={(e) => setGroupFormData({ ...groupFormData, name: e.target.value })}
                    className="w-full h-9 px-3 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                  {groupFormErrors.name && (
                    <p className="text-rose-500 text-[11px] mt-0.5">{groupFormErrors.name}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Profile</label>
                  <select
                    value={groupFormData.profile}
                    onChange={(e) => setGroupFormData({ ...groupFormData, profile: e.target.value })}
                    className="w-full h-9 px-3 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 bg-white appearance-none"
                  >
                    <option value="">Select profile</option>
                    <option value="Standard">Standard</option>
                    <option value="Premium">Premium</option>
                    <option value="Custom">Custom</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Item Type</label>
                  <select
                    value={groupFormData.item_type}
                    onChange={(e) => setGroupFormData({ ...groupFormData, item_type: e.target.value })}
                    className="w-full h-9 px-3 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 bg-white appearance-none"
                  >
                    <option value="">Select item type</option>
                    <option value="RM">RM</option>
                    <option value="WIP">WIP</option>
                    <option value="FG">FG</option>
                    <option value="Scrap">Scrap</option>
                    <option value="Consumables">Consumables</option>
                    <option value="Sample">Sample</option>
                    <option value="Tool">Tool</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Unit</label>
                  <select
                    value={groupFormData.unit}
                    onChange={(e) => setGroupFormData({ ...groupFormData, unit: e.target.value })}
                    className="w-full h-9 px-3 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 bg-white appearance-none"
                  >
                    <option value="">Select unit</option>
                    {COMMON_UNITS.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Sites</label>
                  <select
                    value={groupFormData.site_id}
                    onChange={(e) => setGroupFormData({ ...groupFormData, site_id: e.target.value })}
                    className="w-full h-9 px-3 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 bg-white appearance-none"
                  >
                    <option value="">Select site</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Purchase/Sale Category & Tolerance (collapsible) */}
              {showPurchaseSaleConfig && (
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-blue-900">Purchase/Sale Category & Tolerance</h4>
                    <button
                      type="button"
                      onClick={() => setShowPurchaseSaleConfig(false)}
                      className="text-blue-400 hover:text-blue-600"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Purchase Category</label>
                      <input
                        type="text"
                        placeholder="e.g. Raw Materials"
                        value={groupFormData.purchase_category}
                        onChange={(e) => setGroupFormData({ ...groupFormData, purchase_category: e.target.value })}
                        className="w-full h-8 px-2.5 text-xs border border-slate-300 rounded"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Sale Category</label>
                      <input
                        type="text"
                        placeholder="e.g. Finished Goods"
                        value={groupFormData.sale_category}
                        onChange={(e) => setGroupFormData({ ...groupFormData, sale_category: e.target.value })}
                        className="w-full h-8 px-2.5 text-xs border border-slate-300 rounded"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Tolerance (%)</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={0.1}
                        onKeyDown={(e) => ['e', 'E', '+', '-'].includes(e.key) && e.preventDefault()}
                        placeholder="e.g. 5"
                        value={groupFormData.tolerance || ''}
                        onChange={(e) => setGroupFormData({ ...groupFormData, tolerance: Number(e.target.value) })}
                        className="w-full h-8 px-2.5 text-xs border border-slate-300 rounded"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Row 3 — Dynamic Attributes */}
              <div className="space-y-3">
                {groupAttributes.map((attr, idx) => (
                  <div key={idx} className="grid grid-cols-[1fr_120px_90px_1fr_1fr_auto_auto_auto_auto] gap-3 items-end">
                    {/* Attribute Name */}
                    <div>
                      {idx === 0 && (
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Attribute Name<span className="text-rose-500">*</span>
                        </label>
                      )}
                      <input
                        type="text"
                        placeholder="Attribute Name"
                        value={attr.name}
                        onChange={(e) => {
                          const updated = [...groupAttributes];
                          updated[idx] = { ...updated[idx], name: e.target.value };
                          setGroupAttributes(updated);
                        }}
                        className="w-full h-9 px-3 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </div>

                    {/* Attribute Type */}
                    <div>
                      {idx === 0 && (
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Attribute Type
                          <span className="text-[10px] text-slate-400 ml-1">Derived</span>
                        </label>
                      )}
                      <select
                        value={attr.type}
                        onChange={(e) => {
                          const updated = [...groupAttributes];
                          updated[idx] = { ...updated[idx], type: e.target.value };
                          setGroupAttributes(updated);
                        }}
                        className="w-full h-9 px-2 text-xs border border-slate-300 rounded-md bg-white appearance-none"
                      >
                        <option value="Text">Text</option>
                        <option value="Number">Number</option>
                        <option value="Date">Date</option>
                        <option value="Boolean">Boolean</option>
                        <option value="Dropdown">Dropdown</option>
                      </select>
                    </div>

                    {/* Precision */}
                    <div>
                      {idx === 0 && (
                        <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                          Precision
                          <span className="relative group">
                            <Info className="w-3 h-3 text-slate-400" />
                            <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 w-36 p-2 bg-slate-800 text-white text-[10px] rounded hidden group-hover:block z-10">
                              Decimal precision for numeric attributes.
                            </span>
                          </span>
                        </label>
                      )}
                      <select
                        value={attr.precision}
                        onChange={(e) => {
                          const updated = [...groupAttributes];
                          updated[idx] = { ...updated[idx], precision: e.target.value };
                          setGroupAttributes(updated);
                        }}
                        className="w-full h-9 px-2 text-xs border border-slate-300 rounded-md bg-white appearance-none"
                      >
                        <option value="-">-</option>
                        <option value="0">0</option>
                        <option value="1">1</option>
                        <option value="2">2</option>
                        <option value="3">3</option>
                        <option value="4">4</option>
                      </select>
                    </div>

                    {/* Attribute Value (tag input) */}
                    <div>
                      {idx === 0 && (
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Attribute value</label>
                      )}
                      <div className="flex flex-wrap gap-1 min-h-[36px] px-2 py-1 border border-slate-300 rounded-md bg-white items-center">
                        {attr.values.map((val, vi) => (
                          <span key={vi} className="inline-flex items-center gap-1 bg-blue-100 text-blue-800 text-[10px] font-medium px-1.5 py-0.5 rounded">
                            {val}
                            <button
                              type="button"
                              onClick={() => {
                                const updated = [...groupAttributes];
                                updated[idx] = { ...updated[idx], values: attr.values.filter((_, i) => i !== vi) };
                                setGroupAttributes(updated);
                              }}
                              className="text-blue-500 hover:text-blue-700"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </span>
                        ))}
                        <input
                          type="text"
                          placeholder="Type & Enter"
                          className="flex-1 min-w-[60px] text-xs border-none outline-none bg-transparent h-6"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              const val = (e.target as HTMLInputElement).value.trim();
                              if (val) {
                                const updated = [...groupAttributes];
                                updated[idx] = { ...updated[idx], values: [...attr.values, val] };
                                setGroupAttributes(updated);
                                (e.target as HTMLInputElement).value = '';
                              }
                            }
                          }}
                        />
                      </div>
                    </div>

                    {/* Second dropdown (for value type/format) */}
                    <div>
                      {idx === 0 && (
                        <label className="block text-xs font-semibold text-slate-700 mb-1">&nbsp;</label>
                      )}
                      <select
                        className="w-full h-9 px-2 text-xs border border-slate-300 rounded-md bg-white appearance-none"
                        defaultValue=""
                      >
                        <option value="">-</option>
                        <option value="exact">Exact Match</option>
                        <option value="range">Range</option>
                        <option value="contains">Contains</option>
                      </select>
                    </div>

                    {/* Required checkbox */}
                    <div className="flex flex-col items-center">
                      {idx === 0 && (
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Required</label>
                      )}
                      <input
                        type="checkbox"
                        checked={attr.required}
                        onChange={(e) => {
                          const updated = [...groupAttributes];
                          updated[idx] = { ...updated[idx], required: e.target.checked };
                          setGroupAttributes(updated);
                        }}
                        className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 mt-2"
                      />
                    </div>

                    {/* Product Attribute checkbox */}
                    <div className="flex flex-col items-center">
                      {idx === 0 && (
                        <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                          Product Attribute
                          <span className="relative group">
                            <Info className="w-3 h-3 text-slate-400" />
                            <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 w-40 p-2 bg-slate-800 text-white text-[10px] rounded hidden group-hover:block z-10">
                              Mark this attribute as a product-level attribute visible in catalogs.
                            </span>
                          </span>
                        </label>
                      )}
                      <input
                        type="checkbox"
                        checked={attr.productAttribute}
                        onChange={(e) => {
                          const updated = [...groupAttributes];
                          updated[idx] = { ...updated[idx], productAttribute: e.target.checked };
                          setGroupAttributes(updated);
                        }}
                        className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 mt-2"
                      />
                    </div>

                    {/* Delete / Add buttons */}
                    <div className="flex items-center gap-1.5">
                      {idx === 0 && (
                        <div className="h-5 mb-1" />
                      )}
                      {groupAttributes.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            setGroupAttributes(groupAttributes.filter((_, i) => i !== idx));
                          }}
                          className="text-rose-500 hover:text-rose-700 p-1"
                          title="Remove attribute"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                      {idx === groupAttributes.length - 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            setGroupAttributes([
                              ...groupAttributes,
                              { name: '', type: 'Text', derived: false, precision: '-', values: [], required: false, productAttribute: false },
                            ]);
                          }}
                          className="text-emerald-500 hover:text-emerald-700 p-1"
                          title="Add attribute"
                        >
                          <PlusCircle className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Submit */}
              <div className="pt-4">
                <button
                  type="submit"
                  disabled={submittingGroup}
                  className="px-8 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2 shadow"
                >
                  {submittingGroup && <RefreshCw className="w-4 h-4 animate-spin" />}
                  <span>{editingGroupId ? 'Update Group' : 'Submit'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
