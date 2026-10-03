'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useSiteContext } from '@/context/SiteContext';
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
  { key: 'short_name', label: 'Short Name', visible: true, canHide: true },
  { key: 'item_group', label: 'Item Group', visible: true, canHide: true },
  { key: 'attributes', label: 'Attributes', visible: true, canHide: true },
  { key: 'units', label: 'Units', visible: true, canHide: true },
  { key: 'alt_uom', label: 'Alt UOM (Purchase)', visible: false, canHide: true },
  { key: 'uom_relation', label: 'UOM Relation', visible: true, canHide: true },
  { key: 'hsn_sac_code', label: 'HSN/SAC Code', visible: false, canHide: true },
  { key: 'gst_rate', label: 'GST Rate', visible: false, canHide: true },
  { key: 'linked_partners', label: 'Linked Partners', visible: false, canHide: true },
  { key: 'subcontracted', label: 'Subcontracted', visible: false, canHide: true },
  { key: 'inward_tolerance', label: 'Inward Tolerance', visible: true, canHide: true },
  { key: 'created', label: 'Created', visible: true, canHide: true },
  { key: 'updated', label: 'Last Updated', visible: true, canHide: true },
];

export default function ItemsMasterPage() {
  const { activeSiteId, setActiveSiteId } = useSiteContext();
  const [items, setItems] = useState<Item[]>([]);
  const [itemGroups, setItemGroups] = useState<ItemGroup[]>([]);
  const [sites, setSites] = useState<any[]>([]);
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
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGroupFilter, setSelectedGroupFilter] = useState('');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState('');
  const [showFilterBar, setShowFilterBar] = useState(false);
  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([]);
  const [sortColumn, setSortColumn] = useState<string>('created_at');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  // Customize Table View Drawer State
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [columns, setColumns] = useState<ColumnConfig[]>(DEFAULT_COLUMNS);
  const [tempColumns, setTempColumns] = useState<ColumnConfig[]>(DEFAULT_COLUMNS);
  const [resizeMode, setResizeMode] = useState(false);
  const [editingColKey, setEditingColKey] = useState<string | null>(null);
  const [editingColLabel, setEditingColLabel] = useState('');

  // More Options Menu State
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);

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
    unit: 'Pcs',
    alt_uom: '',
    uom_conversion: 1,
    uom_relation: '',
    item_type: 'RAW_MATERIAL',
    inward_tolerance: 0,
    hsn_sac_code: '',
    gst_rate: 18,
    linked_partners: '',
    subcontracted: false,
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
    item_type: 'RM',
    unit: '',
    site_id: '',
    mandatory_expiry: false,
    set_nomenclature: false,
    set_swappable: false,
    purchase_category: '',
    sale_category: '',
    tolerance: 0,
  });
  const [groupAttributes, setGroupAttributes] = useState<GroupAttribute[]>([
    { name: '', type: 'Text', derived: false, precision: '-', values: [], required: false, productAttribute: false },
  ]);
  const [showPurchaseSaleConfig, setShowPurchaseSaleConfig] = useState(false);
  const [groupFormErrors, setGroupFormErrors] = useState<Record<string, string>>({});
  const [submittingGroup, setSubmittingGroup] = useState(false);

  // Modal State for CSV Import
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importPreviewData, setImportPreviewData] = useState<any[]>([]);
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  // Delete Confirmation Modal State
  const [deleteConfirmation, setDeleteConfirmation] = useState<{
    isOpen: boolean;
    ids: string[];
    title: string;
    message: string;
  }>({
    isOpen: false,
    ids: [],
    title: '',
    message: '',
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
      const saved = localStorage.getItem('mm_items_table_columns_v2');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setColumns(parsed);
          setTempColumns(parsed);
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

  const fetchItems = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedSiteId && selectedSiteId !== 'ALL') {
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
  }, []);

  useEffect(() => {
    fetchItems();
    fetchItemGroups();
  }, [selectedSiteId, selectedGroupFilter, selectedTypeFilter, sortColumn, sortDirection]);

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
    setTempColumns(JSON.parse(JSON.stringify(columns)));
    setEditingColKey(null);
    setIsDrawerOpen(true);
  };

  // Apply Changes from Drawer
  const handleApplyDrawerChanges = () => {
    setColumns(tempColumns);
    localStorage.setItem('mm_items_table_columns_v2', JSON.stringify(tempColumns));
    setIsDrawerOpen(false);
    showNotification('Table view updated successfully');
  };

  // Reset Drawer Changes to Default
  const handleResetDrawerChanges = () => {
    setTempColumns(DEFAULT_COLUMNS);
    setColumns(DEFAULT_COLUMNS);
    localStorage.removeItem('mm_items_table_columns_v2');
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

  // 1. CSV EXPORT (Real dynamic browser download)
  const handleExportCSV = () => {
    const activeColumns = columns.filter((c) => c.visible);
    const exportItems =
      selectedRowIds.length > 0
        ? items.filter((i) => selectedRowIds.includes(i.id))
        : items;

    if (exportItems.length === 0) {
      showNotification('No items available to export', 'error');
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
              val = `${formatDate(item.created_at)} by ${item.created_by || 'Saurav Khari'}`;
              break;
            case 'updated':
              val = `${formatDate(item.updated_at)} by ${item.updated_by || 'Saurav Khari'}`;
              break;
            default:
              val = '';
          }
          return `"${val.replace(/"/g, '""')}"`;
        })
        .join(',');
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers, ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    const timestamp = new Date().toISOString().split('T')[0];
    link.setAttribute('download', `items_export_${timestamp}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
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
        const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
        if (lines.length < 2) {
          setImportError('CSV must have a header row and at least 1 data row.');
          return;
        }

        const parseLine = (line: string) => {
          const result = [];
          let current = '';
          let inQuotes = false;
          for (let i = 0; i < line.length; i++) {
            const char = line[i];
            if (char === '"' && line[i + 1] === '"') {
              current += '"';
              i++;
            } else if (char === '"') {
              inQuotes = !inQuotes;
            } else if (char === ',' && !inQuotes) {
              result.push(current.trim());
              current = '';
            } else {
              current += char;
            }
          }
          result.push(current.trim());
          return result;
        };

        const headers = parseLine(lines[0]);
        const parsedRows = [];
        for (let i = 1; i < lines.length; i++) {
          const vals = parseLine(lines[i]);
          if (vals.length === 0 || vals.every((v) => !v)) continue;
          const rowObj: any = {};
          headers.forEach((h, idx) => {
            rowObj[h] = vals[idx] || '';
          });
          parsedRows.push(rowObj);
        }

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

  // 3. BULK DELETE & SINGLE DELETE
  const handleOpenBulkDelete = () => {
    setIsMoreMenuOpen(false);
    if (selectedRowIds.length === 0) {
      showNotification('Please select items using the checkboxes first', 'error');
      return;
    }
    setDeleteConfirmation({
      isOpen: true,
      ids: selectedRowIds,
      title: `Delete ${selectedRowIds.length} Items`,
      message: `Are you sure you want to delete these ${selectedRowIds.length} selected items? This action cannot be undone.`,
    });
  };

  const handleOpenSingleDelete = (item: Item) => {
    setDeleteConfirmation({
      isOpen: true,
      ids: [item.id],
      title: `Delete Item: ${item.name}`,
      message: `Are you sure you want to delete "${item.name}" (${item.item_code})?`,
    });
  };

  const handleExecuteDelete = async () => {
    try {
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
      setDeleteConfirmation({ isOpen: false, ids: [], title: '', message: '' });
      await Promise.all([fetchItems(), fetchItemGroups()]);
    } catch (err: any) {
      showNotification(err.message, 'error');
    }
  };

  // 4. ADD / EDIT / DUPLICATE ITEM
  const handleOpenCreateItem = () => {
    setEditingItemId(null);
    const targetGroup = (selectedGroupFilter && itemGroups.find((g) => g.id === selectedGroupFilter)) || itemGroups[0];
    const initialGroupAttrs: Record<string, string> = {};
    if (targetGroup?.attributes && Array.isArray(targetGroup.attributes)) {
      targetGroup.attributes.forEach((a) => {
        initialGroupAttrs[a.name] = '';
      });
    }

    let linkedItemType = 'RAW_MATERIAL';
    if (targetGroup?.item_type) {
      const raw = targetGroup.item_type.toUpperCase();
      if (raw === 'RM' || raw === 'RAW_MATERIAL') linkedItemType = 'RAW_MATERIAL';
      else if (raw === 'MANUFACTURED' || raw === 'FG') linkedItemType = 'MANUFACTURED';
      else if (raw === 'TRADING') linkedItemType = 'TRADING';
      else if (raw === 'SERVICE') linkedItemType = 'SERVICE';
    }

    setItemFormData({
      item_code: targetGroup?.code ? `${targetGroup.code}-` : '',
      name: '',
      short_name: '',
      description: '',
      item_group_id: targetGroup?.id || '',
      site_id: targetGroup?.site_id || (selectedSiteId !== 'ALL' ? selectedSiteId : sites[0]?.id || ''),
      unit: targetGroup?.unit || 'Pcs',
      alt_uom: '',
      uom_conversion: 1,
      uom_relation: '',
      item_type: linkedItemType,
      inward_tolerance: targetGroup?.tolerance || 0,
      hsn_sac_code: '',
      gst_rate: 18,
      linked_partners: '',
      subcontracted: false,
      groupAttributesValues: initialGroupAttrs,
      attributesList: [{ key: '', value: '' }],
    });
    setItemFormErrors({});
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
      groupAttributesValues: groupAttrsVal,
      attributesList: customAttrList.length > 0 ? customAttrList : [{ key: '', value: '' }],
    });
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
      groupAttributesValues: groupAttrsVal,
      attributesList: customAttrList.length > 0 ? customAttrList : [{ key: '', value: '' }],
    });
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
      item_type: 'RM',
      unit: '',
      site_id: selectedSiteId !== 'ALL' ? selectedSiteId : '',
      mandatory_expiry: false,
      set_nomenclature: false,
      set_swappable: false,
      purchase_category: '',
      sale_category: '',
      tolerance: 0,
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

  const handleDeleteGroup = async (group: ItemGroup) => {
    if (group.items_count && group.items_count > 0) {
      showNotification(`Cannot delete "${group.name}": ${group.items_count} items still linked to this group.`, 'error');
      return;
    }
    if (!confirm(`Are you sure you want to delete item group "${group.name}" (${group.code})?`)) return;
    try {
      const res = await fetch(`/api/v1/item-groups/${group.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        showNotification(data.error?.message || 'Failed to delete item group', 'error');
        return;
      }
      showNotification('Item group deleted successfully');
      fetchItemGroups();
    } catch (err: any) {
      showNotification(err.message || 'Error deleting item group', 'error');
    }
  };

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setGroupFormErrors({});
    if (!groupFormData.name.trim()) {
      setGroupFormErrors({ name: 'Title is required' });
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
        code: '', name: '', description: '', profile: '', item_type: 'RM', unit: '',
        site_id: '', mandatory_expiry: false, set_nomenclature: false, set_swappable: false,
        purchase_category: '', sale_category: '', tolerance: 0,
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

  const visibleColumns = columns.filter((c) => c.visible);

  const filteredItemGroups = itemGroups.filter((g) => {
    if (selectedSiteId && selectedSiteId !== 'ALL' && g.site_id && g.site_id !== selectedSiteId) {
      return false;
    }
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (g.name && g.name.toLowerCase().includes(q)) ||
      (g.code && g.code.toLowerCase().includes(q)) ||
      (g.item_type && g.item_type.toLowerCase().includes(q)) ||
      (g.profile && g.profile.toLowerCase().includes(q)) ||
      (g.unit && g.unit.toLowerCase().includes(q))
    );
  });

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

      {/* Top Header & Navigation Tabs */}
      <div className="bg-white border-b border-slate-200 px-6 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab('item_groups');
              fetchItemGroups();
            }}
            className={`text-xl font-bold transition-all px-1 py-0.5 border-b-2 cursor-pointer flex items-center gap-2 ${
              activeTab === 'item_groups'
                ? 'text-blue-600 border-blue-600'
                : 'text-slate-400 border-transparent hover:text-slate-700'
            }`}
          >
            <span>Item Group</span>
            <span
              className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                activeTab === 'item_groups' ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-500'
              }`}
            >
              {itemGroups.length}
            </span>
          </button>
          <span className="text-slate-300 text-xl font-light mx-1">|</span>
          <button
            type="button"
            onClick={() => {
              setActiveTab('items');
              fetchItems();
            }}
            className={`text-xl font-bold transition-all px-1 py-0.5 border-b-2 cursor-pointer flex items-center gap-2 ${
              activeTab === 'items'
                ? 'text-blue-600 border-blue-600'
                : 'text-slate-400 border-transparent hover:text-slate-700'
            }`}
          >
            <span>Items</span>
            <span
              className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                activeTab === 'items' ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-500'
              }`}
            >
              {items.length}
            </span>
          </button>
        </div>

        {/* Toolbar & Action Buttons */}
        <div className="flex items-center flex-wrap gap-2.5">
          {/* Site Selector Dropdown */}
          <div className="relative">
            <select
              value={selectedSiteId}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedSiteId(val);
                setActiveSiteId(val === 'ALL' ? null : val);
              }}
              className="h-9 pl-8 pr-8 text-xs font-semibold bg-white border border-slate-300 rounded-md text-slate-700 hover:border-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer appearance-none shadow-sm"
            >
              <option value="ALL">All Sites</option>
              {sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name} ({site.code})
                </option>
              ))}
            </select>
            <Building2 className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-3 pointer-events-none" />
          </div>

          {/* Search Input */}
          <div className="relative w-48 lg:w-64">
            <input
              type="text"
              placeholder="Search..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-9 pl-8 pr-8 text-xs bg-white border border-slate-300 rounded-md text-slate-800 placeholder-slate-400 hover:border-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 shadow-sm"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Filter Toggle Button */}
          <button
            onClick={() => setShowFilterBar(!showFilterBar)}
            className={`h-9 px-3 text-xs font-medium border rounded-md flex items-center gap-1.5 transition-colors shadow-sm ${
              showFilterBar || selectedGroupFilter || selectedTypeFilter
                ? 'bg-blue-50 border-blue-300 text-blue-700'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Filters</span>
            {(selectedGroupFilter || selectedTypeFilter) && (
              <span className="w-2 h-2 rounded-full bg-blue-600"></span>
            )}
          </button>

          {/* Export CSV Button (⬇) */}
          <button
            onClick={handleExportCSV}
            title="Export to CSV"
            className="h-9 w-9 border border-slate-300 rounded-md bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 flex items-center justify-center shadow-sm transition-colors"
          >
            <Download className="w-4 h-4" />
          </button>

          {/* Import CSV Button (⬆) */}
          <button
            onClick={() => setIsImportModalOpen(true)}
            title="Import from CSV"
            className="h-9 w-9 border border-slate-300 rounded-md bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 flex items-center justify-center shadow-sm transition-colors"
          >
            <Upload className="w-4 h-4" />
          </button>

          {/* Customize Table View Button (⊞) */}
          <button
            onClick={handleOpenDrawer}
            title="Customize Table View"
            className="h-9 w-9 border border-slate-300 rounded-md bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 flex items-center justify-center shadow-sm transition-colors"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>

          {/* More Options Menu (⋮) */}
          <div className="relative" ref={moreMenuRef}>
            <button
              onClick={() => setIsMoreMenuOpen(!isMoreMenuOpen)}
              title="More Options"
              className="h-9 w-9 border border-slate-300 rounded-md bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 flex items-center justify-center shadow-sm transition-colors"
            >
              <MoreVertical className="w-4 h-4" />
            </button>

            {isMoreMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-56 bg-white border border-slate-200 rounded-lg shadow-xl py-1.5 z-40 text-xs text-slate-700">
                <button
                  onClick={handleOpenBulkDelete}
                  disabled={selectedRowIds.length === 0}
                  className={`w-full px-4 py-2 text-left flex items-center gap-2 ${
                    selectedRowIds.length === 0
                      ? 'text-slate-300 cursor-not-allowed'
                      : 'text-rose-600 hover:bg-rose-50'
                  }`}
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete Selected ({selectedRowIds.length})</span>
                </button>
                <button
                  onClick={() => {
                    setIsMoreMenuOpen(false);
                    handleDownloadTemplate();
                  }}
                  className="w-full px-4 py-2 text-left flex items-center gap-2 hover:bg-slate-50 text-slate-700"
                >
                  <FileText className="w-4 h-4 text-slate-500" />
                  <span>Download CSV Template</span>
                </button>
                <div className="border-t border-slate-100 my-1"></div>
                <button
                  onClick={() => {
                    setIsMoreMenuOpen(false);
                    handleOpenCreateGroup();
                  }}
                  className="w-full px-4 py-2 text-left flex items-center gap-2 hover:bg-slate-50 text-slate-700"
                >
                  <Tag className="w-4 h-4 text-slate-500" />
                  <span>Add New Item Group</span>
                </button>
              </div>
            )}
          </div>

          {/* Refresh Button (⟳) */}
          <button
            onClick={async () => {
              await Promise.all([fetchItemGroups(), fetchItems()]);
              showNotification('Refreshed data');
            }}
            disabled={loading}
            title="Refresh"
            className="h-9 w-9 border border-slate-300 rounded-md bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 flex items-center justify-center shadow-sm transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-blue-600' : ''}`} />
          </button>

          {/* New Item / Group Button */}
          {activeTab === 'item_groups' ? (
            <button
              onClick={handleOpenCreateGroup}
              className="h-9 px-4 bg-[#1E293B] text-white text-xs font-semibold rounded-md hover:bg-slate-800 flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>NEW ITEM GROUP</span>
            </button>
          ) : (
            <button
              onClick={handleOpenCreateItem}
              className="h-9 px-4 bg-[#1E293B] text-white text-xs font-semibold rounded-md hover:bg-slate-800 flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>NEW ITEM</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar (Collapsible) */}
      {showFilterBar && (
        <div className="bg-slate-100 border-b border-slate-200 px-6 py-3 flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-medium text-slate-600">Item Group:</span>
            <select
              value={selectedGroupFilter}
              onChange={(e) => setSelectedGroupFilter(e.target.value)}
              className="h-8 px-2.5 bg-white border border-slate-300 rounded text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="">All Groups</option>
              {itemGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.code})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-medium text-slate-600">Type:</span>
            <select
              value={selectedTypeFilter}
              onChange={(e) => setSelectedTypeFilter(e.target.value)}
              className="h-8 px-2.5 bg-white border border-slate-300 rounded text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="">All Types</option>
              <option value="RAW_MATERIAL">Raw Material</option>
              <option value="MANUFACTURED">Manufactured</option>
              <option value="TRADING">Trading</option>
              <option value="SERVICE">Service</option>
            </select>
          </div>

          {(selectedGroupFilter || selectedTypeFilter) && (
            <button
              onClick={() => {
                setSelectedGroupFilter('');
                setSelectedTypeFilter('');
              }}
              className="text-blue-600 hover:text-blue-800 font-medium underline"
            >
              Clear Filters
            </button>
          )}

          <div className="ml-auto text-slate-500">
            Showing <span className="font-semibold text-slate-700">{activeTab === 'item_groups' ? filteredItemGroups.length : items.length}</span> {activeTab === 'item_groups' ? 'item groups' : 'items'}
          </div>
        </div>
      )}

      {/* Main Table Area */}
      <div className="flex-1 px-6 py-4 overflow-x-auto">
        {activeTab === 'item_groups' ? (
          <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden min-w-[900px]">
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
                    onClick={handleOpenCreateGroup}
                    className="px-4 py-2 bg-blue-600 text-white text-xs font-semibold rounded-md hover:bg-blue-700 shadow-sm flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Item Group</span>
                  </button>
                </div>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold select-none">
                    <th className="px-4 py-3 border-r border-slate-200">Group Code</th>
                    <th className="px-4 py-3 border-r border-slate-200">Group Title</th>
                    <th className="px-4 py-3 border-r border-slate-200">Item Type</th>
                    <th className="px-4 py-3 border-r border-slate-200">Profile</th>
                    <th className="px-4 py-3 border-r border-slate-200">Unit</th>
                    <th className="px-4 py-3 border-r border-slate-200">Site</th>
                    <th className="px-4 py-3 border-r border-slate-200">Attributes</th>
                    <th className="px-4 py-3 border-r border-slate-200">Settings</th>
                    <th className="px-4 py-3 border-r border-slate-200 text-center">Items</th>
                    <th className="px-4 py-3 border-r border-slate-200">Created</th>
                    <th className="px-4 py-3 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-slate-700">
                  {filteredItemGroups.map((g) => {
                    const attrCount = Array.isArray(g.attributes) ? g.attributes.length : 0;
                    return (
                      <tr key={g.id} className="hover:bg-blue-50/40 transition-colors">
                        <td className="px-4 py-3 border-r border-slate-200 font-mono text-[11px] font-semibold text-slate-800">
                          {g.code}
                        </td>
                        <td className="px-4 py-3 border-r border-slate-200 font-semibold text-slate-900">
                          {g.name}
                          {g.description && (
                            <span className="block text-[11px] font-normal text-slate-400 truncate max-w-xs">
                              {g.description}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 border-r border-slate-200">
                          <span className="inline-block px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                            {g.item_type || 'RM'}
                          </span>
                        </td>
                        <td className="px-4 py-3 border-r border-slate-200">
                          {g.profile ? (
                            <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-200">
                              {g.profile}
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="px-4 py-3 border-r border-slate-200 font-medium">
                          {g.unit || '-'}
                        </td>
                        <td className="px-4 py-3 border-r border-slate-200">
                          {g.site?.name ? `${g.site.name} (${g.site.code})` : <span className="text-slate-400">All Sites</span>}
                        </td>
                        <td className="px-4 py-3 border-r border-slate-200">
                          {attrCount > 0 ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-blue-600 font-medium bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                              {attrCount} {attrCount === 1 ? 'attr' : 'attrs'}
                            </span>
                          ) : (
                            <span className="text-slate-400 text-[11px]">None</span>
                          )}
                        </td>
                        <td className="px-4 py-3 border-r border-slate-200 text-[11px]">
                          <div className="flex flex-wrap gap-1">
                            {g.mandatory_expiry && (
                              <span className="px-1.5 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 rounded text-[10px]">
                                Expiry
                              </span>
                            )}
                            {g.set_swappable && (
                              <span className="px-1.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[10px]">
                                Swappable
                              </span>
                            )}
                            {g.set_nomenclature && (
                              <span className="px-1.5 py-0.5 bg-purple-50 text-purple-700 border border-purple-200 rounded text-[10px]">
                                Nomenclature
                              </span>
                            )}
                            {!g.mandatory_expiry && !g.set_swappable && !g.set_nomenclature && (
                              <span className="text-slate-400">-</span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 border-r border-slate-200 text-center font-bold text-slate-800">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedGroupFilter(g.id);
                              setActiveTab('items');
                              setShowFilterBar(true);
                            }}
                            title={`Click to view items in ${g.name} (${g.code})`}
                            className="inline-flex items-center justify-center min-w-[28px] px-2 py-0.5 bg-blue-50 text-blue-700 hover:bg-blue-100 hover:text-blue-900 border border-blue-200 rounded text-xs font-bold cursor-pointer transition-colors"
                          >
                            {g.items_count || 0}
                          </button>
                        </td>
                        <td className="px-4 py-3 border-r border-slate-200 text-[11px] text-slate-500 whitespace-nowrap">
                          {formatDate(g.created_at || '')}
                        </td>
                        <td className="px-4 py-3 text-center whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => handleOpenEditGroup(g)}
                              title="Edit Item Group"
                              className="p-1 rounded text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteGroup(g)}
                              title="Delete Item Group"
                              className="p-1 rounded text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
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
            )}
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden min-w-[900px]">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center text-slate-400 gap-3">
              <RefreshCw className="w-8 h-8 animate-spin text-blue-500" />
              <span className="text-sm font-medium">Loading items...</span>
            </div>
          ) : items.length === 0 ? (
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
                  onClick={() => setIsImportModalOpen(true)}
                  className="px-4 py-2 bg-white border border-slate-300 text-slate-700 text-xs font-semibold rounded-md hover:bg-slate-50 shadow-sm flex items-center gap-1.5"
                >
                  <Upload className="w-4 h-4" />
                  <span>Import from CSV</span>
                </button>
              </div>
            </div>
          ) : (
            /* Items Data Table */
            <table className={`w-full text-left border-collapse text-xs ${resizeMode ? 'table-fixed' : ''}`}>
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold select-none">
                  {/* Checkbox column */}
                  <th className="w-10 px-3 py-3 text-center border-r border-slate-200">
                    <input
                      type="checkbox"
                      checked={isAllSelected}
                      onChange={handleSelectAll}
                      className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                  </th>

                  {/* Dynamic Columns configured by Drawer */}
                  {visibleColumns.map((col) => (
                    <th
                      key={col.key}
                      onClick={() => handleSort(col.key)}
                      className="px-3.5 py-3 border-r border-slate-200 cursor-pointer hover:bg-slate-100 transition-colors group"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="truncate">{col.label}</span>
                        <span className="text-slate-400 group-hover:text-slate-600">
                          {sortColumn === col.key ? (
                            sortDirection === 'asc' ? (
                              <ArrowUp className="w-3.5 h-3.5 text-blue-600" />
                            ) : (
                              <ArrowDown className="w-3.5 h-3.5 text-blue-600" />
                            )
                          ) : (
                            <ArrowUpDown className="w-3.5 h-3.5 opacity-30 group-hover:opacity-100" />
                          )}
                        </span>
                      </div>
                    </th>
                  ))}

                  {/* Actions Column */}
                  <th className="w-24 px-3 py-3 text-center text-slate-600">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-700">
                {items.map((item) => {
                  const isSelected = selectedRowIds.includes(item.id);
                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-blue-50/40 transition-colors ${
                        isSelected ? 'bg-blue-50/70' : ''
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="px-3 py-2.5 text-center border-r border-slate-100">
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
                          <td key={col.key} className="px-3.5 py-2.5 border-r border-slate-100 align-top">
                            {col.key === 'item_details' && (
                              <div>
                                <div className="font-semibold text-blue-600 hover:underline cursor-pointer">
                                  {item.name}
                                </div>
                                <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                                  <span className="font-mono bg-slate-100 px-1 py-0.5 rounded text-slate-600">
                                    {item.item_code}
                                  </span>
                                  <span
                                    className={`px-1.5 py-0.2 rounded text-[10px] font-medium ${
                                      item.item_type === 'RAW_MATERIAL'
                                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                        : item.item_type === 'MANUFACTURED'
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                        : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                    }`}
                                  >
                                    {item.item_type.replace('_', ' ')}
                                  </span>
                                </div>
                              </div>
                            )}

                            {col.key === 'short_name' && (
                              <span className="text-slate-700 font-medium">
                                {item.short_name || '-'}
                              </span>
                            )}

                            {col.key === 'item_group' && (
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {item.item_group?.code && (
                                  <span className="font-mono font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200 text-[10px]">
                                    {item.item_group.code}
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium text-[11px]">
                                  {item.item_group?.name || '-'}
                                </span>
                              </div>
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
                              <span className="font-mono text-slate-700 font-medium">
                                {item.inward_tolerance ? `±${item.inward_tolerance}%` : '0%'}
                              </span>
                            )}

                            {col.key === 'created' && (
                              <div>
                                <div className="text-[11px] text-slate-700 font-medium">
                                  {formatDate(item.created_at)}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  by {item.created_by || 'Saurav Khari'}
                                </div>
                              </div>
                            )}

                            {col.key === 'updated' && (
                              <div>
                                <div className="text-[11px] text-slate-700 font-medium">
                                  {formatDate(item.updated_at)}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  by {item.updated_by || 'Saurav Khari'}
                                </div>
                              </div>
                            )}
                          </td>
                        );
                      })}

                      {/* Row Action Buttons */}
                      <td className="px-2 py-2.5 text-center">
                        <div className="flex items-center justify-center gap-1">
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
                            className="p-1 rounded text-slate-500 hover:text-rose-600 hover:bg-rose-50"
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
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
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

            {itemFormErrors.form && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">
                {itemFormErrors.form}
              </div>
            )}

            <form onSubmit={handleSaveItem} className="space-y-4 text-xs">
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
                    <option value="Pcs">Pcs</option>
                    <option value="Nos">Nos</option>
                    <option value="Kg">Kg</option>
                    <option value="Ton">Ton</option>
                    <option value="Meter">Meter</option>
                    <option value="Ltr">Ltr</option>
                    <option value="Set">Set</option>
                    <option value="Box">Box</option>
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

              {/* Linked Partners */}
              <div>
                <label className="block font-medium text-slate-700 mb-1">Linked Partners / Suppliers</label>
                <input
                  type="text"
                  placeholder="e.g. SUPP-001, Tata Steel"
                  value={itemFormData.linked_partners}
                  onChange={(e) => setItemFormData({ ...itemFormData, linked_partners: e.target.value })}
                  className="w-full h-8 px-2.5 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                />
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

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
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
          <div className="max-w-6xl mx-auto px-6 py-6">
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
                    <option value="Pcs">Pcs</option>
                    <option value="Kg">Kg</option>
                    <option value="Ton">Ton</option>
                    <option value="Meter">Meter</option>
                    <option value="Set">Set</option>
                    <option value="Liter">Liter</option>
                    <option value="Box">Box</option>
                    <option value="Bundle">Bundle</option>
                    <option value="Roll">Roll</option>
                    <option value="Nos">Nos</option>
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

              {/* Row 2 — Checkboxes */}
              <div className="flex items-center gap-6 flex-wrap">
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={groupFormData.mandatory_expiry}
                    onChange={(e) => setGroupFormData({ ...groupFormData, mandatory_expiry: e.target.checked })}
                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>Mandatory Expiry Date</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={groupFormData.set_nomenclature}
                    onChange={(e) => setGroupFormData({ ...groupFormData, set_nomenclature: e.target.checked })}
                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>Set nomenclature</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={groupFormData.set_swappable}
                    onChange={(e) => setGroupFormData({ ...groupFormData, set_swappable: e.target.checked })}
                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>Set Swappable</span>
                  <span className="relative group">
                    <Info className="w-3.5 h-3.5 text-slate-400" />
                    <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 w-48 p-2 bg-slate-800 text-white text-[10px] rounded hidden group-hover:block z-10">
                      When enabled, items in this group can be swapped/substituted with each other.
                    </span>
                  </span>
                </label>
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
