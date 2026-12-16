'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Search,
  Plus,
  RefreshCw,
  Download,
  CheckCircle2,
  AlertCircle,
  Clock,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Folder,
  FolderOpen,
  X,
  FileText,
  Truck,
  Gauge,
  ShieldCheck,
  Trash2,
  Layers,
  Sparkles,
} from 'lucide-react';
import { useSiteContext } from '@/context/SiteContext';
import { isOtherSiteContext } from '@/lib/site-helpers';
import SelectItemsModal, { CatalogItem } from '@/components/SelectItemsModal';
import SearchableItemSelect from '@/components/SearchableItemSelect';
import { ModalSizeControls, ModalSize, MODAL_SIZE_CLASSES } from '@/components/ModalSizeControls';
import {
  formatTransactionDateTime,
  groupTransactionsIntoFolders,
  TransactionFolderGroup,
  TransactionGroupItem,
} from '@/lib/transaction-groups';

type Transaction = TransactionGroupItem;

export default function TransactionsPage() {
  const { activeSiteId, sites, selectedSite, activeSite } = useSiteContext();
  const isSubSiteOnly = isOtherSiteContext(activeSiteId, activeSite);

  const [directionTab, setDirectionTab] = useState<'INWARD' | 'OUTWARD'>('INWARD');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [isInwardModalOpen, setIsInwardModalOpen] = useState(false);
  const [isOutwardModalOpen, setIsOutwardModalOpen] = useState(false);
  const [isSelectItemsModalOpen, setIsSelectItemsModalOpen] = useState(false);
  const [activeSelectRowIdx, setActiveSelectRowIdx] = useState<number | null>(null);
  const [qualityIssuesList, setQualityIssuesList] = useState<Array<{ id: string; label: string; department?: string; severity?: string }>>([]);
  const [iqcModalTxn, setIqcModalTxn] = useState<Transaction | null>(null);
  const [iqcActiveTab, setIqcActiveTab] = useState<'DELIVERED' | 'REJECTION'>('REJECTION');
  const [iqcRows, setIqcRows] = useState<Array<{ reason_id: string; reason_label: string; qty: string }>>([
    { reason_id: '', reason_label: '', qty: '' },
  ]);
  const [iqcRemarks, setIqcRemarks] = useState('');
  const [iqcShowRemarks, setIqcShowRemarks] = useState(false);
  const [submittingIqc, setSubmittingIqc] = useState(false);
  const [inwardModalSize, setInwardModalSize] = useState<ModalSize>('xl');
  const [iqcModalSize, setIqcModalSize] = useState<ModalSize>('lg');
  const [itemsCatalog, setItemsCatalog] = useState<any[]>([]);
  const [itemGroupsList, setItemGroupsList] = useState<any[]>([]);
  const [warehousesList, setWarehousesList] = useState<any[]>([]);
  const [allWarehousesList, setAllWarehousesList] = useState<any[]>([]);
  const [vendorsList, setVendorsList] = useState<any[]>([]);
  const [purchaseOrdersList, setPurchaseOrdersList] = useState<any[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [liveInventoryList, setLiveInventoryList] = useState<any[]>([]);
  const [siteVehiclesList, setSiteVehiclesList] = useState<any[]>([]);
  const [pendingRequisitions, setPendingRequisitions] = useState<any[]>([]);
  const [pendingRequisitionIdFromUrl, setPendingRequisitionIdFromUrl] = useState<string | null>(null);

  // Inward Form Data
  interface InwardItemRow {
    item_id: string;
    item_code: string;
    item_name: string;
    unit: string;
    ordered_qty: number;
    unit_price: number;
    total_price: number;
    hsn_sac_code: string;
    gst_rate: number;
    tax_amount: number;
    total_with_gst: number;
    inward_qty: number | string;
  }

  const [inwardForm, setInwardForm] = useState<{
    partner_name: string;
    po_id: string;
    sales_order: string;
    dest_warehouse_id: string;
    item_id: string;
    qty: number | string;
    unit: string;
    inspected_by: string;
    truck_number: string;
    invoice_number: string;
    mrn_type: string;
    items: InwardItemRow[];
  }>({
    partner_name: '',
    po_id: '',
    sales_order: '',
    dest_warehouse_id: '',
    item_id: '',
    qty: '' as any,
    unit: '',
    inspected_by: '',
    truck_number: '',
    invoice_number: '',
    mrn_type: '',
    items: [],
  });

  // Workshops list & Create Workshop Modal state
  const [workshopsList, setWorkshopsList] = useState<any[]>([]);
  const [isCreateWorkshopModalOpen, setIsCreateWorkshopModalOpen] = useState(false);
  const [newWorkshopForm, setNewWorkshopForm] = useState({
    name: '',
    code: '',
    site_id: '',
    warehouse_id: '',
    description: '',
  });
  const [creatingWorkshop, setCreatingWorkshop] = useState(false);

  // Outward Form Data (Central: destination warehouse; Sub-site: vehicle, person issued, meter reading)
  const [outwardForm, setOutwardForm] = useState({
    outward_to: '', // Destination Warehouse (Central)
    partner_name: '', // Workshop
    workshop_id: '',
    truck_number: '',
    invoice_number: '',
    src_warehouse_id: '',
    inspected_by: '', // Supervisor / Issuer (Central)
    vehicle_id: '', // Vehicle (Sub-site)
    vehicle_meter_reading: '', // Meter Reading (Sub-site)
    person_issued: '', // Person Issued (Sub-site)
    requisition_id: '', // Linked Material Requisition (Central fulfilling site request)
    requisition_no: '',
    requisition_actor: '',
    remarks: '',
    show_remarks: false,
    is_bulk_request: false,
    add_rows_count: 1,
    items: [
      { item_id: '', item_code: '', item_name: '', qty: '' as any, unit: 'Pcs' },
      { item_id: '', item_code: '', item_name: '', qty: '' as any, unit: 'Pcs' },
      { item_id: '', item_code: '', item_name: '', qty: '' as any, unit: 'Pcs' },
      { item_id: '', item_code: '', item_name: '', qty: '' as any, unit: 'Pcs' },
      { item_id: '', item_code: '', item_name: '', qty: '' as any, unit: 'Pcs' },
    ] as Array<{
      item_id: string;
      item_code: string;
      item_name: string;
      qty: number | string;
      unit: string;
      warehouse_id?: string;
    }>,
  });

  const [submittingForm, setSubmittingForm] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [approvingFolderKey, setApprovingFolderKey] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectingFolderKey, setRejectingFolderKey] = useState<string | null>(null);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(() => new Set());
  const [outwardRequestNow, setOutwardRequestNow] = useState<Date>(() => new Date());

  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const showNotification = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  // Warehouse-scoped Quality and General Employees for Inward GRN
  const inwardWarehouseEmployees = React.useMemo(() => {
    if (!inwardForm.dest_warehouse_id) return [];
    return employeesList.filter(
      (e) =>
        Array.isArray(e.warehouses) &&
        e.warehouses.some((w: any) => w.id === inwardForm.dest_warehouse_id)
    );
  }, [employeesList, inwardForm.dest_warehouse_id]);

  const qualityEmployees = React.useMemo(() => {
    return inwardWarehouseEmployees.filter((e) => {
      const deptName = (e.department?.name || '').toLowerCase();
      const roleName = (e.role?.name || '').toLowerCase();
      return deptName.includes('quality') || roleName.includes('quality') || roleName.includes('inspector');
    });
  }, [inwardWarehouseEmployees]);

  const otherEmployees = React.useMemo(() => {
    return inwardWarehouseEmployees.filter((e) => !qualityEmployees.some((q) => q.id === e.id));
  }, [inwardWarehouseEmployees, qualityEmployees]);

  // All approved POs across current site for awaiting inward banner
  const approvedPurchaseOrders = React.useMemo(() => {
    return purchaseOrdersList.filter(
      (po) => po.status === 'ISSUED' || po.status === 'APPROVED' || po.status === 'PARTIALLY_RECEIVED'
    );
  }, [purchaseOrdersList]);

  // Approved POs filtered by selected vendor
  const vendorApprovedPOs = React.useMemo(() => {
    return purchaseOrdersList.filter((po) => {
      const isApproved = po.status === 'ISSUED' || po.status === 'APPROVED' || po.status === 'PARTIALLY_RECEIVED';
      if (!isApproved) return false;
      if (!inwardForm.partner_name) return true;
      const vName = inwardForm.partner_name.toLowerCase().trim();
      return (
        (po.vendor?.name && po.vendor.name.toLowerCase().trim() === vName) ||
        po.vendor_id === inwardForm.partner_name ||
        po.vendorId === inwardForm.partner_name
      );
    });
  }, [purchaseOrdersList, inwardForm.partner_name]);

  // Group all available warehouses across all sites for Destination Warehouse selection
  const destinationWarehousesGrouped = React.useMemo(() => {
    const list = allWarehousesList.length > 0 ? allWarehousesList : warehousesList;
    const groups: { [siteName: string]: any[] } = {};

    list.forEach((wh: any) => {
      const siteName = wh.site?.name || 'Main / General Site';
      if (!groups[siteName]) {
        groups[siteName] = [];
      }
      groups[siteName].push(wh);
    });

    return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b));
  }, [allWarehousesList, warehousesList]);

  // Items associated strictly with the selected vendor
  const vendorAssociatedItems = React.useMemo(() => {
    if (!inwardForm.partner_name) {
      return [];
    }

    const vendorNameLower = inwardForm.partner_name.toLowerCase().trim();
    const vendorObj = vendorsList.find(
      (v) => v.name?.toLowerCase().trim() === vendorNameLower || v.id === inwardForm.partner_name
    );
    const vendorCodeLower = vendorObj?.code ? vendorObj.code.toLowerCase().trim() : '';
    const vendorId = vendorObj?.id || '';

    // 1. If a specific PO is selected, show only items present in that PO
    if (inwardForm.po_id) {
      const selectedPo = purchaseOrdersList.find((p) => p.id === inwardForm.po_id);
      if (selectedPo && Array.isArray(selectedPo.items) && selectedPo.items.length > 0) {
        return selectedPo.items.map((it: any) => {
          const matchCatalog = itemsCatalog.find(
            (c) => c.id === (it.itemId || it.item_id) || c.item_code === (it.itemCode || it.item_code)
          );
          return (
            matchCatalog || {
              id: it.itemId || it.item_id,
              item_code: it.itemCode || it.item_code,
              name: it.itemName || it.item_name || it.item?.name || 'Item',
              unit: it.unit || it.item?.unit || 'Pcs',
              ordered_quantity: it.orderedQuantity || it.ordered_quantity,
            }
          );
        });
      }
    }

    // 2. Otherwise find items associated with this vendor:
    // a) From purchase orders of this vendor
    const matchingPos = purchaseOrdersList.filter(
      (p) =>
        (p.vendor?.name && p.vendor.name.toLowerCase().trim() === vendorNameLower) ||
        (vendorId && (p.vendor_id === vendorId || p.vendorId === vendorId)) ||
        (vendorCodeLower && p.vendor?.code && p.vendor.code.toLowerCase().trim() === vendorCodeLower)
    );

    const vendorItemIds = new Set<string>();
    const vendorItemCodes = new Set<string>();

    matchingPos.forEach((p) => {
      (p.items || []).forEach((it: any) => {
        const iId = it.itemId || it.item_id;
        const iCode = (it.itemCode || it.item_code || '').toLowerCase().trim();
        if (iId) vendorItemIds.add(iId);
        if (iCode) vendorItemCodes.add(iCode);
      });
    });

    // b) From itemsCatalog where linked_partners mentions this vendor
    const matched = itemsCatalog.filter((item) => {
      if (vendorItemIds.has(item.id)) return true;
      if (item.item_code && vendorItemCodes.has(item.item_code.toLowerCase().trim())) return true;
      if (item.linked_partners) {
        const lp = item.linked_partners.toLowerCase();
        if (lp.includes(vendorNameLower)) return true;
        if (vendorCodeLower && lp.includes(vendorCodeLower)) return true;
        if (vendorId && lp.includes(vendorId.toLowerCase())) return true;
      }
      return false;
    });

    return matched;
  }, [inwardForm.partner_name, inwardForm.po_id, itemsCatalog, purchaseOrdersList, vendorsList]);

  // Warehouses strictly belonging to the currently active site
  const outwardSiteWarehouses = React.useMemo(() => {
    const list = warehousesList.length > 0 ? warehousesList : allWarehousesList;
    if (!activeSiteId || activeSiteId === 'ALL') return list;
    return list.filter((w) => w.site_id === activeSiteId || w.siteId === activeSiteId);
  }, [activeSiteId, warehousesList, allWarehousesList]);

  // Live Inventory stock available for the outward source (site-wide for sub-sites, warehouse-scoped for Central)
  const outwardAvailableLiveItems = React.useMemo(() => {
    const siteWhIds = new Set(outwardSiteWarehouses.map((w: any) => w.id));

    if (isSubSiteOnly) {
      if (!activeSiteId) return [];
      const siteLiveRecords = liveInventoryList.filter(
        (inv: any) =>
          (inv.site_id === activeSiteId || siteWhIds.has(inv.warehouse_id)) &&
          inv.stage !== 'REJECTED'
      );

      // Deduplicate by item_id, preferring the warehouse/stage record with the highest stock
      const bestByItem = new Map<string, any>();
      for (const inv of siteLiveRecords) {
        const existing = bestByItem.get(inv.item_id);
        if (!existing || Number(inv.current_stock || 0) > Number(existing.current_stock || 0)) {
          bestByItem.set(inv.item_id, inv);
        }
      }

      return Array.from(bestByItem.values())
        .map((inv: any) => {
          const catalogMatch = itemsCatalog.find((c) => c.id === inv.item_id);
          return {
            id: inv.item_id,
            item_code: inv.item_code || catalogMatch?.item_code || '',
            name: inv.item_name || catalogMatch?.name || 'Item',
            short_name: catalogMatch?.short_name || '',
            item_type: catalogMatch?.item_type || inv.stage || 'RAW_MATERIAL',
            unit: inv.unit || catalogMatch?.unit || 'Pcs',
            item_group: catalogMatch?.item_group || (inv.item_group ? { id: inv.item_group, name: inv.item_group } : null),
            item_group_id: catalogMatch?.item_group_id || null,
            available_stock: Number(inv.current_stock || 0),
            warehouse_id: inv.warehouse_id,
            warehouse_name: inv.warehouse_name,
          };
        })
        .sort((a, b) => {
          const aHasStock = a.available_stock > 0 ? 0 : 1;
          const bHasStock = b.available_stock > 0 ? 0 : 1;
          if (aHasStock !== bHasStock) return aHasStock - bHasStock;
          return (a.item_code || '').localeCompare(b.item_code || '');
        });
    }

    if (!outwardForm.src_warehouse_id) {
      return [];
    }

    // Filter live inventory records strictly for the chosen outward warehouse with positive stock
    const warehouseLiveRecords = liveInventoryList.filter(
      (inv: any) =>
        inv.warehouse_id === outwardForm.src_warehouse_id &&
        inv.stage !== 'REJECTED' &&
        Number(inv.current_stock || 0) > 0
    );

    // Map each live inventory record to a selectable item format
    return warehouseLiveRecords.map((inv: any) => {
      const catalogMatch = itemsCatalog.find((c) => c.id === inv.item_id);
      return {
        id: inv.item_id,
        item_code: inv.item_code || catalogMatch?.item_code || '',
        name: inv.item_name || catalogMatch?.name || 'Item',
        short_name: catalogMatch?.short_name || '',
        item_type: catalogMatch?.item_type || inv.stage || 'RAW_MATERIAL',
        unit: inv.unit || catalogMatch?.unit || 'Pcs',
        item_group: catalogMatch?.item_group || (inv.item_group ? { id: inv.item_group, name: inv.item_group } : null),
        item_group_id: catalogMatch?.item_group_id || null,
        available_stock: Number(inv.current_stock || 0),
        warehouse_id: inv.warehouse_id,
        warehouse_name: inv.warehouse_name,
      };
    });
  }, [isSubSiteOnly, activeSiteId, outwardSiteWarehouses, outwardForm.src_warehouse_id, liveInventoryList, itemsCatalog]);

  // Supervisors strictly linked to the chosen Source Warehouse / Active Site
  const warehouseSupervisors = React.useMemo(() => {
    const allWhs = allWarehousesList.length > 0 ? allWarehousesList : warehousesList;
    const effectiveWhId = outwardForm.src_warehouse_id || (isSubSiteOnly ? outwardSiteWarehouses[0]?.id : '');
    const selectedWh = allWhs.find((w) => w.id === effectiveWhId);
    const selectedSiteId = selectedWh?.site_id || selectedWh?.siteId || (isSubSiteOnly ? activeSiteId : null);

    if (!effectiveWhId && !selectedSiteId) {
      return {
        assignedStaff: employeesList,
        siteStaff: [],
        allStaff: employeesList,
      };
    }

    // 1. Employees directly assigned to this warehouse in employee_warehouses
    const assignedStaff = effectiveWhId
      ? employeesList.filter((e) => e.warehouses?.some((w: any) => w.id === effectiveWhId))
      : [];

    // 2. Employees at the same site
    const siteStaff = employeesList.filter((e) => {
      if (assignedStaff.some((a) => a.id === e.id)) return false;
      const onSite = selectedSiteId
        ? e.sites?.some((s: any) => s.id === selectedSiteId)
        : true;
      return onSite;
    });

    return {
      assignedStaff,
      siteStaff,
      allStaff: employeesList,
    };
  }, [outwardForm.src_warehouse_id, outwardSiteWarehouses, isSubSiteOnly, activeSiteId, employeesList, allWarehousesList, warehousesList]);

  // Handle Create Workshop
  const handleCreateWorkshop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWorkshopForm.name.trim()) {
      showNotification('Workshop name is required', 'error');
      return;
    }
    setCreatingWorkshop(true);
    try {
      const selectedSite = sites.find((s) => s.id === newWorkshopForm.site_id);
      const allWhs = allWarehousesList.length > 0 ? allWarehousesList : warehousesList;
      const selectedWh = allWhs.find((w) => w.id === newWorkshopForm.warehouse_id);

      const res = await fetch('/api/v1/workshops', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...newWorkshopForm,
          site_name: selectedSite?.name || null,
          warehouse_name: selectedWh?.name || null,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error?.message || 'Failed to create workshop');
      }

      const json = await res.json();
      const created = json.data;

      showNotification(`Workshop "${created.name}" created successfully!`);
      setWorkshopsList((prev) => [created, ...prev]);

      // Auto-select the newly created workshop in outwardForm
      setOutwardForm((prev) => ({
        ...prev,
        partner_name: created.name,
        workshop_id: created.id,
        outward_to: prev.outward_to || created.warehouse_name || '',
      }));

      setIsCreateWorkshopModalOpen(false);
      setNewWorkshopForm({
        name: '',
        code: '',
        site_id: '',
        warehouse_id: '',
        description: '',
      });
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setCreatingWorkshop(false);
    }
  };

  // Helper to map all items from a Purchase Order with full financial info, HSN code, and inward qty equal to PO qty
  const mapPoItemsToInward = (po: any, customCatalog?: any[]): InwardItemRow[] => {
    if (!po || !Array.isArray(po.items)) return [];
    const catalog = customCatalog && customCatalog.length > 0 ? customCatalog : itemsCatalog;

    return po.items.map((it: any) => {
      const matchCat = catalog.find(
        (c: any) =>
          (it.itemId && c.id === it.itemId) ||
          (it.item_id && c.id === it.item_id) ||
          (it.itemCode && c.item_code?.toLowerCase() === it.itemCode?.toLowerCase()) ||
          (it.item_code && c.item_code?.toLowerCase() === it.item_code?.toLowerCase())
      );

      const itemId = it.itemId || it.item_id || matchCat?.id || it.id || '';
      const itemCode = it.itemCode || it.item_code || matchCat?.item_code || '';
      const itemName = it.itemName || it.item_name || matchCat?.name || it.item?.name || 'Item';
      const unit = it.unit || matchCat?.unit || it.item?.unit || 'Pcs';
      const orderedQty = Number(it.orderedQuantity ?? it.ordered_quantity ?? 0);
      const unitPrice = Number(it.unitPrice ?? it.unit_price ?? 0);
      const totalPrice = unitPrice * orderedQty;
      const gstRate = Number(it.gstRate ?? it.gst_rate ?? (matchCat?.gst_rate ?? 18));
      const taxAmount = Number(
        it.taxAmount ?? it.tax_amount ?? (totalPrice * (gstRate / 100))
      );
      const totalWithGst = Number(
        it.lineTotal ?? it.line_total ?? (totalPrice + taxAmount)
      );
      const hsnSacCode =
        it.item?.hsnSacCode ||
        it.item?.hsn_sac_code ||
        matchCat?.hsn_sac_code ||
        matchCat?.hsnSacCode ||
        '—';

      return {
        item_id: itemId,
        item_code: itemCode,
        item_name: itemName,
        unit,
        ordered_qty: orderedQty,
        unit_price: unitPrice,
        total_price: totalPrice,
        hsn_sac_code: hsnSacCode,
        gst_rate: gstRate,
        tax_amount: taxAmount,
        total_with_gst: totalWithGst,
        inward_qty: orderedQty, // Inward quantity strictly equal to quantity of items in PO
      };
    });
  };

  const handleVendorChangeInward = (vendorName: string) => {
    // If current po_id doesn't belong to new vendor, reset po_id
    const matchingPo = purchaseOrdersList.find(
      (p) =>
        p.id === inwardForm.po_id &&
        ((p.vendor?.name && p.vendor.name.toLowerCase().trim() === vendorName.toLowerCase().trim()) ||
          p.vendor_id === vendorName)
    );

    setInwardForm((prev) => ({
      ...prev,
      partner_name: vendorName,
      po_id: matchingPo ? prev.po_id : '',
      item_id: matchingPo ? prev.item_id : '',
      unit: matchingPo ? prev.unit : '',
      qty: matchingPo ? prev.qty : ('' as any),
      items: matchingPo ? prev.items : [],
    }));
  };

  const handleOpenInwardForPo = (
    po: any,
    customWarehouses?: any[],
    customVendors?: any[],
    customCatalog?: any[]
  ) => {
    const mappedItems = mapPoItemsToInward(po, customCatalog);
    const firstItem = mappedItems[0] || po.items?.[0];
    const sourceList =
      customWarehouses && customWarehouses.length > 0
        ? customWarehouses
        : allWarehousesList.length > 0
        ? allWarehousesList
        : warehousesList;
    const warehouseMatch = po.site_id
      ? sourceList.find((w) => w.site_id === po.site_id)
      : sourceList[0];

    const vList = customVendors && customVendors.length > 0 ? customVendors : vendorsList;
    const matchedVendor = vList.find((v) => v.id === po.vendor_id || v.name === po.vendor?.name);

    setInwardForm({
      partner_name: matchedVendor?.name || po.vendor?.name || '',
      po_id: po.id,
      sales_order: '',
      dest_warehouse_id: warehouseMatch?.id || '',
      item_id: firstItem ? (firstItem.item_id || (firstItem as any).itemId || '') : '',
      qty: firstItem ? (firstItem.ordered_qty ?? (firstItem as any).orderedQuantity ?? '') : '',
      unit: firstItem?.unit || '',
      inspected_by: '',
      truck_number: '',
      invoice_number: po.po_number ? `INV-${po.po_number}` : '',
      mrn_type: '',
      items: mappedItems,
    });
    setDirectionTab('INWARD');
    setIsInwardModalOpen(true);
  };

  const handlePoChangeInward = (poId: string) => {
    const selectedPo = purchaseOrdersList.find((p) => p.id === poId);
    if (selectedPo) {
      const mappedItems = mapPoItemsToInward(selectedPo);
      const firstItem = mappedItems[0] || selectedPo.items?.[0];
      const sourceList = allWarehousesList.length > 0 ? allWarehousesList : warehousesList;
      const warehouseMatch = selectedPo.site_id
        ? sourceList.find((w) => w.site_id === selectedPo.site_id)
        : null;

      setInwardForm((prev) => ({
        ...prev,
        po_id: poId,
        partner_name: selectedPo.vendor?.name || prev.partner_name,
        dest_warehouse_id: warehouseMatch?.id || prev.dest_warehouse_id,
        item_id: firstItem ? (firstItem.item_id || (firstItem as any).itemId || '') : '',
        qty: firstItem ? (firstItem.ordered_qty ?? (firstItem as any).orderedQuantity ?? '') : '',
        unit: firstItem?.unit || '',
        invoice_number: prev.invoice_number || (selectedPo.po_number ? `INV-${selectedPo.po_number}` : ''),
        items: mappedItems,
      }));
    } else {
      setInwardForm((prev) => ({
        ...prev,
        po_id: '',
        item_id: '',
        unit: '',
        qty: '' as any,
        items: [],
      }));
    }
  };

  const handleItemChangeInward = (itemId: string) => {
    const selectedItem =
      vendorAssociatedItems.find((i: any) => i.id === itemId) ||
      itemsCatalog.find((i) => i.id === itemId);

    setInwardForm((prev) => ({
      ...prev,
      item_id: itemId,
      unit: selectedItem?.unit || prev.unit || '',
      qty: selectedItem?.ordered_quantity || prev.qty || '',
    }));
  };

  const fetchTransactions = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.append('direction', directionTab);
      if (statusFilter !== 'ALL') {
        params.append('status', statusFilter);
      }
      if (activeSiteId && activeSiteId !== 'ALL') {
        params.append('site_id', activeSiteId);
      }
      if (searchQuery.trim()) {
        params.append('q', searchQuery.trim());
      }

      const res = await fetch(`/api/v1/transactions?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setTransactions(json.data || []);
      }
    } catch (err) {
      console.error('Error fetching transactions:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchPrerequisites = async () => {
    try {
      const siteQuery = activeSiteId && activeSiteId !== 'ALL' ? `site_id=${activeSiteId}` : '';
      const [itRes, igRes, whRes, allWhRes, vnRes, poRes, empRes, invRes, wsRes, vehRes] = await Promise.all([
        fetch(`/api/v1/items?page_size=5000${siteQuery ? `&${siteQuery}` : ''}`),
        fetch(`/api/v1/item-groups${siteQuery ? `?${siteQuery}` : ''}`),
        fetch(`/api/v1/warehouses${siteQuery ? `?${siteQuery}` : ''}`),
        fetch('/api/v1/warehouses'),
        fetch(`/api/v1/vendors${siteQuery ? `?${siteQuery}` : ''}`),
        fetch(`/api/v1/purchase-orders?page_size=100${siteQuery ? `&${siteQuery}` : ''}`),
        fetch(`/api/v1/employees?page_size=200`),
        fetch(`/api/v1/live-inventory${siteQuery ? `?${siteQuery}` : ''}`),
        fetch('/api/v1/workshops'),
        fetch(`/api/v1/vehicles?status=ACTIVE${siteQuery ? `&${siteQuery}` : ''}`),
      ]);
      if (itRes.ok) setItemsCatalog((await itRes.json()).data || []);
      if (igRes.ok) setItemGroupsList((await igRes.json()).data || []);
      if (whRes.ok) setWarehousesList((await whRes.json()).data || []);
      if (allWhRes.ok) setAllWarehousesList((await allWhRes.json()).data || []);
      if (vnRes.ok) setVendorsList((await vnRes.json()).data || []);
      if (poRes.ok) setPurchaseOrdersList((await poRes.json()).data || []);
      if (empRes && empRes.ok) setEmployeesList((await empRes.json()).data || []);
      if (invRes && invRes.ok) setLiveInventoryList((await invRes.json()).data || []);
      if (wsRes && wsRes.ok) setWorkshopsList((await wsRes.json()).data || []);
      if (vehRes && vehRes.ok) setSiteVehiclesList((await vehRes.json()).data || []);
      if (!isSubSiteOnly) {
        const reqRes = await fetch('/api/v1/stock/transfers?status=PENDING&page_size=50');
        if (reqRes.ok) {
          setPendingRequisitions((await reqRes.json()).data || []);
        }
      } else {
        setPendingRequisitions([]);
      }
    } catch (err) {
      console.error('Error fetching prerequisites:', err);
    }
  };

  const fetchPendingRequisitions = async () => {
    if (isSubSiteOnly) {
      setPendingRequisitions([]);
      return;
    }
    try {
      const reqRes = await fetch('/api/v1/stock/transfers?status=PENDING&page_size=50');
      if (reqRes.ok) {
        setPendingRequisitions((await reqRes.json()).data || []);
      }
    } catch (err) {
      console.error('Error fetching pending requisitions:', err);
    }
  };

  const handleOpenOutwardForRequisition = (req: any, customEmployees?: any[]) => {
    const emps = customEmployees && customEmployees.length > 0 ? customEmployees : employeesList;
    const whEmp = emps.find((e) =>
      e.warehouses?.some((w: any) => w.id === req.src_warehouse_id)
    );
    const reqLines = Array.isArray(req.lines) && req.lines.length > 0
      ? req.lines.map((l: any) => ({
          item_id: l.item_id || '',
          item_code: l.item_code || '',
          item_name: l.item_name || '',
          qty: l.qty ?? '',
          unit: l.unit || 'Pcs',
          warehouse_id: req.src_warehouse_id,
        }))
      : [{ item_id: '', item_code: '', item_name: '', qty: '' as any, unit: 'Pcs' }];

    setDirectionTab('OUTWARD');
    setOutwardRequestNow(new Date());
    setOutwardForm({
      outward_to: req.dest_warehouse_id || '',
      partner_name: req.dest_warehouse_name || '',
      workshop_id: '',
      truck_number: '',
      invoice_number: '',
      src_warehouse_id: req.src_warehouse_id || '',
      inspected_by: whEmp?.name || emps[0]?.name || '',
      vehicle_id: '',
      vehicle_meter_reading: '',
      person_issued: '',
      requisition_id: req.id,
      requisition_no: req.transfer_no || '',
      requisition_actor: req.actor || '',
      remarks: req.notes
        ? `${req.notes} (Requisition: ${req.transfer_no}${req.actor ? ` • Requested by ${req.actor}` : ''})`
        : `Material Requisition ${req.transfer_no}${req.actor ? ` • Requested by ${req.actor}` : ''}`,
      show_remarks: true,
      is_bulk_request: false,
      add_rows_count: 1,
      items: reqLines,
    });
    setIsOutwardModalOpen(true);
  };

  const prevActiveSiteIdRef = React.useRef<string | null | undefined>(undefined);
  useEffect(() => {
    fetchPrerequisites();
    if (prevActiveSiteIdRef.current !== undefined && prevActiveSiteIdRef.current !== activeSiteId) {
      if (prevActiveSiteIdRef.current !== null) {
        setIsInwardModalOpen(false);
        setIsOutwardModalOpen(false);
      }
    }
    prevActiveSiteIdRef.current = activeSiteId;
  }, [activeSiteId, isSubSiteOnly]);

  // Handle URL query parameters (e.g. ?action=inward&po_id=XYZ)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const searchParams = new URLSearchParams(window.location.search);
    const action = searchParams.get('action');
    const dirParam = searchParams.get('direction');
    const requisitionIdParam = searchParams.get('requisition_id');
    const poId = searchParams.get('po_id') || searchParams.get('inward_po_id');

    if (dirParam === 'OUTWARD') {
      setDirectionTab('OUTWARD');
    } else if (dirParam === 'INWARD') {
      setDirectionTab('INWARD');
    }

    if (requisitionIdParam && !isSubSiteOnly) {
      setDirectionTab('OUTWARD');
      setPendingRequisitionIdFromUrl(requisitionIdParam);
    }

    if (action === 'inward' || poId) {
      setDirectionTab('INWARD');
      if (poId) {
        // Fetch full PO details to ensure it is populated even across sites
        (async () => {
          try {
            const [poRes, whRes, vnRes, itRes] = await Promise.all([
              fetch(`/api/v1/purchase-orders/${poId}`),
              fetch('/api/v1/warehouses'),
              fetch('/api/v1/vendors'),
              fetch('/api/v1/items?page_size=200'),
            ]);

            let poData: any = null;
            if (poRes.ok) {
              const json = await poRes.json();
              poData = json.data;
              if (poData) {
                setPurchaseOrdersList((prev) => {
                  if (prev.some((p) => p.id === poData.id)) return prev;
                  return [poData, ...prev];
                });
              }
            }

            let loadedWhs: any[] = [];
            if (whRes.ok) {
              const whJson = await whRes.json();
              loadedWhs = whJson.data || [];
              if (loadedWhs.length > 0) {
                setAllWarehousesList(loadedWhs);
              }
            }

            let loadedVns: any[] = [];
            if (vnRes.ok) {
              const vnJson = await vnRes.json();
              loadedVns = vnJson.data || [];
              if (loadedVns.length > 0) {
                setVendorsList(loadedVns);
              }
            }

            let loadedItems: any[] = [];
            if (itRes && itRes.ok) {
              const itJson = await itRes.json();
              loadedItems = itJson.data || [];
              if (loadedItems.length > 0) {
                setItemsCatalog(loadedItems);
              }
            }

            if (poData) {
              handleOpenInwardForPo(poData, loadedWhs, loadedVns, loadedItems);
            } else {
              setIsInwardModalOpen(true);
            }
          } catch (err) {
            console.error('Error auto-loading PO for inward:', err);
            setIsInwardModalOpen(true);
          }
        })();
      } else {
        setIsInwardModalOpen(true);
      }
    }
  }, []);

  useEffect(() => {
    if (directionTab === 'OUTWARD' && statusFilter === 'IQC_PENDING') {
      setStatusFilter('ALL');
    }
  }, [directionTab, statusFilter]);

  useEffect(() => {
    fetchTransactions();
  }, [directionTab, statusFilter, activeSiteId, searchQuery]);

  // Auto-open Outward Request pre-filled when arriving from a Material Requisition notification
  useEffect(() => {
    if (!pendingRequisitionIdFromUrl || isSubSiteOnly) return;
    const match = pendingRequisitions.find((r) => r.id === pendingRequisitionIdFromUrl);
    if (match) {
      handleOpenOutwardForRequisition(match);
      setPendingRequisitionIdFromUrl(null);
    }
  }, [pendingRequisitionIdFromUrl, pendingRequisitions, isSubSiteOnly]);

  // Live system clock for the Outward Request form Date & Time field
  useEffect(() => {
    if (!isOutwardModalOpen) return;
    setOutwardRequestNow(new Date());
    const timer = setInterval(() => {
      setOutwardRequestNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, [isOutwardModalOpen]);

  const groupedTransactions = React.useMemo(
    () => groupTransactionsIntoFolders(transactions),
    [transactions]
  );

  const pendingCentralInwards = React.useMemo(
    () =>
      groupedTransactions.filter(
        (g) =>
          g.direction === 'INWARD' &&
          g.items.some(
            (it) =>
              it.mrn_type === 'CENTRAL_TRANSFER' &&
              (it.status === 'PENDING' || it.status === 'IQC_PENDING')
          )
      ),
    [groupedTransactions]
  );

  const toggleFolder = (folderKey: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderKey)) {
        next.delete(folderKey);
      } else {
        next.add(folderKey);
      }
      return next;
    });
  };

  const openIqcModal = async (txn: Transaction) => {
    setIqcModalTxn(txn);
    setIqcActiveTab('REJECTION');
    setIqcRows([{ reason_id: '', reason_label: '', qty: '' }]);
    setIqcRemarks('');
    setIqcShowRemarks(false);
    try {
      const res = await fetch('/api/v1/quality-issues?all_sites=true');
      if (res.ok) {
        const json = await res.json();
        setQualityIssuesList(Array.isArray(json.data) ? json.data : []);
      }
    } catch (err) {
      console.error('Failed to load quality issues:', err);
    }
  };

  const handleSubmitIqc = async (allOkOverride = false) => {
    if (!iqcModalTxn) return;
    const deliveredQty = Number(iqcModalTxn.qty || 0);
    const activeRows = allOkOverride
      ? []
      : iqcRows
          .map((r) => ({
            reason_id: r.reason_id,
            reason_label: r.reason_label,
            qty: parseFloat(r.qty || '0'),
            unit: iqcModalTxn.unit || 'Pcs',
          }))
          .filter((r) => !Number.isNaN(r.qty) && r.qty > 0);

    for (const r of activeRows) {
      if (!r.reason_label) {
        showNotification('Please select a Rejection Reason from Quality Master for each rejected quantity.', 'error');
        return;
      }
    }

    const totalRejected = activeRows.reduce((sum, r) => sum + r.qty, 0);
    if (totalRejected > deliveredQty + 1e-6) {
      showNotification(`Rejected quantity (${totalRejected}) cannot exceed delivered quantity (${deliveredQty}).`, 'error');
      return;
    }

    setSubmittingIqc(true);
    try {
      const res = await fetch(`/api/v1/transactions/${iqcModalTxn.id}/iqc`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          all_ok: allOkOverride || totalRejected === 0,
          rejections: activeRows,
          remarks: iqcRemarks,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || 'Failed to submit IQC');
      }
      showNotification(data.message || 'IQC submitted successfully!');
      setIqcModalTxn(null);
      fetchTransactions();
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setSubmittingIqc(false);
    }
  };

  // Handle Approve Transaction
  const handleApproveTransaction = async (id: string) => {
    setApprovingId(id);
    try {
      const res = await fetch(`/api/v1/transactions/${id}/approve`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || 'Failed to approve transaction');
      }
      showNotification(data.message || 'Transaction approved and stock synced!');
      fetchTransactions();
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setApprovingId(null);
    }
  };

  // Handle Approve All pending items inside a request folder
  const handleApproveFolder = async (group: TransactionFolderGroup<Transaction>) => {
    const pendingItems = group.items.filter((it) => it.status === 'PENDING');
    if (pendingItems.length === 0) return;

    setApprovingFolderKey(group.key);
    let approvedCount = 0;
    let lastError = '';
    try {
      for (const item of pendingItems) {
        const res = await fetch(`/api/v1/transactions/${item.id}/approve`, {
          method: 'POST',
        });
        const data = await res.json();
        if (!res.ok) {
          lastError = data.error?.message || `Failed to approve ${item.grn_no}`;
        } else {
          approvedCount += 1;
        }
      }

      if (approvedCount === pendingItems.length) {
        showNotification(
          `Approved all ${approvedCount} item${approvedCount > 1 ? 's' : ''} in ${group.baseRef} and synced stock!`
        );
      } else if (approvedCount > 0) {
        showNotification(
          `Approved ${approvedCount}/${pendingItems.length} items in ${group.baseRef}. Error: ${lastError}`,
          'error'
        );
      } else {
        showNotification(lastError || 'Failed to approve folder items', 'error');
      }
      fetchTransactions();
    } catch (err: any) {
      showNotification(err.message || 'Failed to approve folder items', 'error');
    } finally {
      setApprovingFolderKey(null);
    }
  };

  // Handle Reject Transaction (e.g. Outward MRN request)
  const handleRejectTransaction = async (t: Transaction) => {
    const reason = window.prompt(
      `Enter optional reason to reject ${t.grn_no || 'this MRN request'} (leave blank to reject without note):`,
      ''
    );
    if (reason === null) return;

    setRejectingId(t.id);
    try {
      const res = await fetch(`/api/v1/transactions/${t.id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || 'Failed to reject transaction');
      }
      showNotification(data.message || 'MRN request rejected and marked as Withdrawn.');
      fetchTransactions();
    } catch (err: any) {
      showNotification(err.message || 'Failed to reject transaction', 'error');
    } finally {
      setRejectingId(null);
    }
  };

  // Handle Reject All pending items inside a request folder
  const handleRejectFolder = async (group: TransactionFolderGroup<Transaction>) => {
    const pendingItems = group.items.filter((it) => it.status === 'PENDING');
    if (pendingItems.length === 0) return;

    const reason = window.prompt(
      `Enter optional reason to reject ${pendingItems.length > 1 ? `all ${pendingItems.length} pending items in ` : ''}${group.baseRef} (leave blank to reject without note):`,
      ''
    );
    if (reason === null) return;

    setRejectingFolderKey(group.key);
    let rejectedCount = 0;
    let lastError = '';
    try {
      for (const item of pendingItems) {
        const res = await fetch(`/api/v1/transactions/${item.id}/reject`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason }),
        });
        const data = await res.json();
        if (!res.ok) {
          lastError = data.error?.message || `Failed to reject ${item.grn_no}`;
        } else {
          rejectedCount += 1;
        }
      }

      if (rejectedCount === pendingItems.length) {
        showNotification(
          `Rejected ${rejectedCount} item${rejectedCount > 1 ? 's' : ''} in ${group.baseRef} and marked as Withdrawn.`
        );
      } else if (rejectedCount > 0) {
        showNotification(
          `Rejected ${rejectedCount}/${pendingItems.length} items in ${group.baseRef}. Error: ${lastError}`,
          'error'
        );
      } else {
        showNotification(lastError || 'Failed to reject folder items', 'error');
      }
      fetchTransactions();
    } catch (err: any) {
      showNotification(err.message || 'Failed to reject folder items', 'error');
    } finally {
      setRejectingFolderKey(null);
    }
  };

  // Submit Inward Request
  const handleSaveInward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inwardForm.partner_name?.trim()) {
      showNotification('Supplier / Vendor is required', 'error');
      return;
    }
    if (!inwardForm.dest_warehouse_id) {
      showNotification('Destination warehouse is required', 'error');
      return;
    }

    // 1. Inward against Purchase Order with full line items
    if (inwardForm.po_id && inwardForm.items && inwardForm.items.length > 0) {
      for (const it of inwardForm.items) {
        const inQty = parseFloat(it.inward_qty as any);
        if (isNaN(inQty) || inQty <= 0) {
          showNotification(
            `Inward quantity for ${it.item_name || 'item'} must be greater than 0`,
            'error'
          );
          return;
        }
      }

      setSubmittingForm(true);
      try {
        const payload = {
          direction: 'INWARD',
          partner_name: inwardForm.partner_name.trim(),
          po_id: inwardForm.po_id,
          sales_order: inwardForm.sales_order || null,
          dest_warehouse_id: inwardForm.dest_warehouse_id,
          inspected_by: inwardForm.inspected_by || null,
          truck_number: inwardForm.truck_number || null,
          invoice_number: inwardForm.invoice_number || null,
          mrn_type: inwardForm.mrn_type || 'STANDARD',
          status: 'IQC_PENDING',
          item_id: inwardForm.items[0]?.item_id,
          qty: parseFloat(inwardForm.items[0]?.inward_qty as any),
          unit: inwardForm.items[0]?.unit || 'Pcs',
          items: inwardForm.items.map((it) => ({
            item_id: it.item_id,
            qty: parseFloat(it.inward_qty as any),
            unit: it.unit || 'Pcs',
          })),
        };

        const res = await fetch('/api/v1/transactions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error?.message || 'Failed to create inward request');
        }

        showNotification(
          'Inward GRN request created & Purchase Order marked as complete!'
        );
        setIsInwardModalOpen(false);
        fetchTransactions();
        fetchPrerequisites();
      } catch (err: any) {
        showNotification(err.message, 'error');
      } finally {
        setSubmittingForm(false);
      }
      return;
    }

    // 2. Direct Inward fallback (without PO)
    if (!inwardForm.item_id) {
      showNotification('Item selection is required', 'error');
      return;
    }
    const inQty = parseFloat(inwardForm.qty as any);
    if (isNaN(inQty) || inQty <= 0) {
      showNotification('Inward quantity must be greater than 0', 'error');
      return;
    }

    setSubmittingForm(true);
    try {
      const res = await fetch('/api/v1/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...inwardForm,
          qty: inQty,
          direction: 'INWARD',
          status: 'IQC_PENDING',
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error?.message || 'Failed to create inward request');
      }

      showNotification('Inward GRN request created successfully!');
      setIsInwardModalOpen(false);
      fetchTransactions();
      fetchPrerequisites();
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setSubmittingForm(false);
    }
  };

  // Submit Outward Request
  const handleSaveOutward = async (e: React.FormEvent) => {
    e.preventDefault();

    const filledItems = outwardForm.items.filter(
      (it) => it.item_id || it.item_code || it.item_name || it.qty
    );

    const resolvedSrcWarehouseId = isSubSiteOnly
      ? filledItems.find((it) => it.warehouse_id)?.warehouse_id ||
        outwardForm.src_warehouse_id ||
        outwardSiteWarehouses[0]?.id ||
        ''
      : outwardForm.src_warehouse_id;

    if (!resolvedSrcWarehouseId) {
      showNotification(
        isSubSiteOnly
          ? 'No active warehouse found for this site'
          : 'Source warehouse is required to dispatch stock',
        'error'
      );
      return;
    }

    let selectedVehicle: any = null;
    let parsedMeterReading: number | null = null;

    if (isSubSiteOnly) {
      if (!outwardForm.vehicle_id) {
        showNotification('Please select a site vehicle', 'error');
        return;
      }
      selectedVehicle = siteVehiclesList.find((v: any) => v.id === outwardForm.vehicle_id);
      if (!selectedVehicle) {
        showNotification('Selected vehicle does not belong to this site', 'error');
        return;
      }
      if (!outwardForm.person_issued?.trim()) {
        showNotification('Person issued is required', 'error');
        return;
      }
      parsedMeterReading = Number(outwardForm.vehicle_meter_reading);
      if (
        outwardForm.vehicle_meter_reading === '' ||
        Number.isNaN(parsedMeterReading) ||
        parsedMeterReading < 0
      ) {
        showNotification('Please enter a valid vehicle meter reading', 'error');
        return;
      }
      if (parsedMeterReading < Number(selectedVehicle.currentMeterReading || 0)) {
        showNotification(
          `Meter reading (${parsedMeterReading}) cannot be lower than vehicle's current reading (${selectedVehicle.currentMeterReading} ${selectedVehicle.meterUnit || 'HOURS'})`,
          'error'
        );
        return;
      }
    } else if (!outwardForm.outward_to?.trim()) {
      showNotification('Destination Warehouse is required', 'error');
      return;
    }

    if (filledItems.length === 0) {
      showNotification('Please add at least one item with requested quantity', 'error');
      return;
    }

    for (const itm of filledItems) {
      if (!itm.item_id) {
        showNotification('Please select an item for each row', 'error');
        return;
      }
      const outQty = parseFloat(itm.qty as any);
      if (isNaN(outQty) || outQty <= 0) {
        showNotification(`Please enter a valid quantity for ${itm.item_name || 'selected item'}`, 'error');
        return;
      }

      // Check available live stock in the item's warehouse
      const itemWhId = itm.warehouse_id || resolvedSrcWarehouseId;
      const stockMatch = liveInventoryList.find(
        (inv: any) => inv.item_id === itm.item_id && inv.warehouse_id === itemWhId && inv.stage !== 'REJECTED'
      );
      const available = stockMatch ? Number(stockMatch.current_stock || 0) : 0;
      if (outQty > available) {
        showNotification(
          `Requested qty (${outQty}) exceeds available stock (${available} ${itm.unit || 'units'}) for ${itm.item_name || 'item'}`,
          'error'
        );
        return;
      }
    }

    // Try to match destination warehouse if outward_to was selected (Central flow)
    const allWhs = allWarehousesList.length > 0 ? allWarehousesList : warehousesList;
    const matchedDestWh = !isSubSiteOnly
      ? allWhs.find((w: any) => w.id === outwardForm.outward_to || w.name === outwardForm.outward_to)
      : null;

    const payload = isSubSiteOnly
      ? {
          direction: 'OUTWARD',
          src_warehouse_id: resolvedSrcWarehouseId,
          vehicle_id: selectedVehicle.id,
          vehicle_meter_reading: parsedMeterReading,
          person_issued: outwardForm.person_issued.trim(),
          inspected_by: outwardForm.person_issued.trim(),
          partner_name: selectedVehicle.name
            ? `${selectedVehicle.vehicleNumber} (${selectedVehicle.name})`
            : selectedVehicle.vehicleNumber,
          mrn_type: 'VEHICLE_ISSUE',
          status: 'PENDING',
          items: filledItems.map((it) => ({
            item_id: it.item_id,
            qty: parseFloat(it.qty as any),
            unit: it.unit || 'Pcs',
          })),
        }
      : {
          direction: 'OUTWARD',
          partner_name: matchedDestWh ? matchedDestWh.name : outwardForm.outward_to.trim(),
          dest_warehouse_id: matchedDestWh?.id || null,
          truck_number: outwardForm.truck_number || null,
          invoice_number: outwardForm.invoice_number || null,
          src_warehouse_id: resolvedSrcWarehouseId,
          inspected_by: outwardForm.inspected_by || null,
          mrn_type: matchedDestWh ? matchedDestWh.name : outwardForm.outward_to || 'Site Dispatch',
          requisition_id: outwardForm.requisition_id || undefined,
          status: 'PENDING',
          items: filledItems.map((it) => ({
            item_id: it.item_id,
            qty: parseFloat(it.qty as any),
            unit: it.unit || 'Pcs',
          })),
        };

    setSubmittingForm(true);
    try {
      const res = await fetch('/api/v1/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error?.message || 'Failed to create outward request');
      }

      showNotification(
        isSubSiteOnly
          ? `Vehicle outward request created for ${selectedVehicle.vehicleNumber}!`
          : outwardForm.requisition_id
          ? `Requisition ${outwardForm.requisition_no} approved & Outward Dispatch initiated! Requesting site notified.`
          : 'Outward dispatch request created successfully!'
      );
      setIsOutwardModalOpen(false);
      if (directionTab !== 'OUTWARD') {
        setDirectionTab('OUTWARD');
      } else {
        fetchTransactions();
      }
      fetchPrerequisites();
      fetchPendingRequisitions();
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setSubmittingForm(false);
    }
  };

  const handleExportCSV = () => {
    let exportList = transactions;
    if (activeSiteId && activeSiteId !== 'ALL') {
      exportList = exportList.filter((t) => !t.site_id || t.site_id === activeSiteId);
    }

    if (exportList.length === 0) {
      showNotification('No transactions to export for selected site', 'error');
      return;
    }

    const headers = [
      'GRN/MRN No',
      'Direction',
      'Partner Name',
      'PO Number',
      'Sales Order',
      'Item Code',
      'Item Name',
      'Quantity',
      'Unit',
      'Warehouse',
      'Inspected By',
      'Truck No',
      'Invoice No',
      'Status',
      'Date',
    ];

    const rows = exportList.map((t) => [
      `"${t.grn_no}"`,
      `"${t.direction}"`,
      `"${t.partner_name || ''}"`,
      `"${t.po_number || ''}"`,
      `"${t.sales_order || ''}"`,
      `"${t.item_code || ''}"`,
      `"${t.item_name || ''}"`,
      t.qty,
      `"${t.unit}"`,
      `"${t.direction === 'INWARD' ? t.dest_warehouse_name || '' : t.src_warehouse_name || ''}"`,
      `"${t.inspected_by || ''}"`,
      `"${t.truck_number || ''}"`,
      `"${t.invoice_number || ''}"`,
      `"${t.status}"`,
      `"${formatTransactionDateTime(t.txn_date)}"`,
    ]);

    const timestamp = new Date().toISOString().split('T')[0];
    const siteSuffix = activeSiteId && activeSiteId !== 'ALL' ? `_${activeSiteId}` : '';
    const csvContent = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Transactions_${directionTab}${siteSuffix}_${timestamp}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showNotification('CSV exported successfully!');
  };

  const renderTransactionRow = (t: Transaction, isFolderChild = false, lineIndex = 0) => (
    <tr
      key={t.id}
      className={
        isFolderChild
          ? 'bg-blue-50/25 hover:bg-blue-50/50 transition-colors border-l-4 border-l-blue-400'
          : 'hover:bg-slate-50/80 transition-colors'
      }
    >
      <td className={`py-3 px-4 ${isFolderChild ? 'pl-9' : ''}`}>
        <div className="flex items-center gap-1.5">
          {isFolderChild && (
            <span className="text-[10px] font-mono text-slate-400">#{lineIndex + 1}</span>
          )}
          <span className="font-mono font-bold text-blue-700">{t.grn_no}</span>
        </div>
        <div className="text-[10px] text-slate-400">{formatTransactionDateTime(t.txn_date)}</div>
      </td>

      <td className="py-3 px-4 font-medium text-slate-900">
        {t.partner_name || '-'}
        <div className="text-[10px] text-slate-400 font-normal">{t.mrn_type}</div>
      </td>

      <td className="py-3 px-4 font-mono text-slate-700">
        <div>{t.po_number || '-'}</div>
        {t.sales_order && <div className="text-[10px] text-slate-400">Ref: {t.sales_order}</div>}
      </td>

      <td className="py-3 px-4">
        <div className="font-bold text-slate-900">{t.item_code || '-'}</div>
        <div className="text-[11px] text-slate-500 max-w-[180px] truncate">{t.item_name}</div>
      </td>

      <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
        {directionTab === 'INWARD' ? (t.delivered_qty ?? t.qty) : t.qty}{' '}
        <span className="text-[10px] font-normal text-slate-400">{t.unit}</span>
      </td>

      {directionTab === 'INWARD' && (
        <>
          <td className="py-3 px-4 text-right font-mono font-bold">
            {t.approved_qty !== null && t.approved_qty !== undefined ? (
              <span className="text-emerald-700">
                {t.approved_qty}{' '}
                <span className="text-[10px] font-normal text-slate-400">{t.unit}</span>
              </span>
            ) : (
              <span className="text-slate-400 font-normal">-</span>
            )}
          </td>
          <td className="py-3 px-4 text-right font-mono font-bold">
            {t.rejected_qty !== null && t.rejected_qty !== undefined ? (
              <span className={t.rejected_qty > 0 ? 'text-rose-600' : 'text-slate-500'}>
                {t.rejected_qty}{' '}
                <span className="text-[10px] font-normal text-slate-400">{t.unit}</span>
              </span>
            ) : (
              <span className="text-slate-400 font-normal">-</span>
            )}
          </td>
        </>
      )}

      <td className="py-3 px-4 text-slate-700 font-medium">
        {t.direction === 'INWARD' ? t.dest_warehouse_name || '-' : t.src_warehouse_name || '-'}
      </td>

      <td className="py-3 px-4 text-slate-600 text-[11px]">
        {t.truck_number && (
          <div className="flex items-center gap-1">
            <Truck className="w-3 h-3 text-slate-400" />
            <span>{t.truck_number}</span>
          </div>
        )}
        {t.invoice_number && (
          t.invoice_number.startsWith('Meter:') ? (
            <div className="flex items-center gap-1 text-[10px] text-cyan-700 font-medium mt-0.5">
              <Gauge className="w-3 h-3 text-cyan-600" />
              <span>{t.invoice_number}</span>
            </div>
          ) : (
            <div className="text-[10px] text-slate-400">Inv: {t.invoice_number}</div>
          )
        )}
      </td>

      <td className="py-3 px-4 text-slate-600">{t.inspected_by || '-'}</td>

      <td className="py-3 px-4 text-center">
        {t.status === 'APPROVED' ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
            <span>APPROVED</span>
          </span>
        ) : t.status === 'IQC_PENDING' ? (
          <button
            type="button"
            onClick={() => openIqcModal(t)}
            title="Click to perform Incoming Quality Control (IQC)"
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 hover:bg-amber-200 hover:ring-2 hover:ring-amber-300 cursor-pointer transition-all"
          >
            <span>IQC PENDING</span>
          </button>
        ) : t.status === 'WITHDRAWN' ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
            <span>WITHDRAWN</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
            <span>PENDING</span>
          </span>
        )}
      </td>

      <td className="py-3 px-4 text-center sticky right-0 z-10 bg-white shadow-[-1px_0_0_0_#f1f5f9]">
        {t.status === 'IQC_PENDING' ? (
          <button
            type="button"
            onClick={() => openIqcModal(t)}
            className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white font-bold text-[11px] rounded shadow-2xs flex items-center gap-1 mx-auto transition-colors"
            title="Complete IQC before approving inward receipt"
          >
            <span>Complete IQC</span>
          </button>
        ) : t.status === 'WITHDRAWN' ? (
          <span className="text-[11px] text-rose-600 font-semibold">
            Rejected / Withdrawn
          </span>
        ) : t.status !== 'APPROVED' ? (
          <div className="flex items-center justify-center gap-1.5">
            <button
              onClick={() => handleApproveTransaction(t.id)}
              disabled={approvingId === t.id || rejectingId === t.id}
              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] rounded shadow-2xs flex items-center gap-1 transition-colors disabled:opacity-50"
              title="Approve transaction and sync Live Inventory stock"
            >
              <ShieldCheck className="w-3 h-3" />
              <span>{approvingId === t.id ? 'Syncing...' : t.direction === 'INWARD' ? 'Inward' : 'Approve'}</span>
            </button>
            {t.direction === 'OUTWARD' && (
              <button
                type="button"
                onClick={() => handleRejectTransaction(t)}
                disabled={approvingId === t.id || rejectingId === t.id}
                className="px-2.5 py-1 bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-300 font-bold text-[11px] rounded shadow-2xs flex items-center gap-1 transition-colors disabled:opacity-50"
                title="Reject this outward MRN request"
              >
                <X className="w-3 h-3" />
                <span>{rejectingId === t.id ? 'Rejecting...' : 'Reject'}</span>
              </button>
            )}
          </div>
        ) : (
          <span className="text-[11px] text-emerald-600 font-semibold flex items-center justify-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" /> Stock Synced
          </span>
        )}
      </td>
    </tr>
  );

  const renderFolderRow = (group: TransactionFolderGroup<Transaction>) => {
    const isExpanded = expandedFolders.has(group.key);
    const totalCount = group.items.length;
    const approvedCount = group.items.filter((i) => i.status === 'APPROVED').length;
    const pendingItems = group.items.filter((i) => i.status === 'PENDING');
    const iqcCount = group.items.filter((i) => i.status === 'IQC_PENDING').length;
    const withdrawnCount = group.items.filter((i) => i.status === 'WITHDRAWN').length;

    const units = Array.from(new Set(group.items.map((i) => i.unit || 'Pcs')));
    const totalQty = group.items.reduce(
      (sum, i) => sum + Number(directionTab === 'INWARD' ? (i.delivered_qty ?? i.qty) : i.qty || 0),
      0
    );
    const totalApprovedQty = group.items.reduce((sum, i) => sum + Number(i.approved_qty ?? 0), 0);
    const totalRejectedQty = group.items.reduce((sum, i) => sum + Number(i.rejected_qty ?? 0), 0);
    const hasIqcTotals = group.items.some((i) => i.approved_qty !== null && i.approved_qty !== undefined);

    const previewNames = group.items
      .slice(0, 2)
      .map((i) => i.item_code || i.item_name || 'Item')
      .join(', ');

    const isAllApproved = approvedCount === totalCount;
    const isAllWithdrawn = withdrawnCount === totalCount;
    const isAllIqc = iqcCount === totalCount;
    const isAllPending = pendingItems.length === totalCount;

    return (
      <React.Fragment key={group.key}>
        <tr
          onClick={() => toggleFolder(group.key)}
          className={`cursor-pointer transition-colors border-b border-slate-200 ${
            isExpanded ? 'bg-blue-50/60 hover:bg-blue-50' : 'bg-slate-50/70 hover:bg-blue-50/40'
          }`}
        >
          <td className="py-3 px-4">
            <div className="flex items-center gap-2">
              {isExpanded ? (
                <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
              )}
              {isExpanded ? (
                <FolderOpen className="w-4 h-4 text-amber-600 shrink-0" />
              ) : (
                <Folder className="w-4 h-4 text-amber-600 shrink-0" />
              )}
              <span className="font-mono font-bold text-slate-900">{group.baseRef}</span>
            </div>
            <div className="text-[10px] text-slate-500 mt-1 pl-6 flex items-center gap-1">
              <Clock className="w-3 h-3 text-slate-400 shrink-0" />
              <span>{formatTransactionDateTime(group.txn_date)}</span>
            </div>
          </td>

          <td className="py-3 px-4 font-medium text-slate-900">
            <div>
              {group.direction === 'OUTWARD' && group.dest_warehouse_name
                ? `To: ${group.dest_warehouse_name}${group.dest_warehouse_site_name ? ` (${group.dest_warehouse_site_name})` : ''}`
                : group.partner_name}
            </div>
            <div className="text-[10px] text-slate-500 font-normal">
              {group.mrn_type === 'CENTRAL_TRANSFER'
                ? 'Central Transfer Folder'
                : group.direction === 'OUTWARD' && group.dest_warehouse_id
                ? 'Central → Site Dispatch'
                : group.mrn_type}
            </div>
          </td>

          <td className="py-3 px-4 font-mono text-slate-700">
            <div>{group.po_number || '-'}</div>
            {group.sales_order && (
              <div className="text-[10px] text-slate-400">Ref: {group.sales_order}</div>
            )}
          </td>

          <td className="py-3 px-4">
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-bold text-[11px]">
                {totalCount} {totalCount === 1 ? 'Item' : 'Items'}
              </span>
              <span className="text-[10px] text-slate-400 font-medium">
                {isExpanded ? 'Click to collapse' : 'Click to open'}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 max-w-[210px] truncate mt-0.5">
              {previewNames}
              {totalCount > 2 ? ` +${totalCount - 2} more` : ''}
            </div>
          </td>

          <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
            {totalQty}{' '}
            <span className="text-[10px] font-normal text-slate-400">
              {units.length === 1 ? units[0] : 'units'}
            </span>
          </td>

          {directionTab === 'INWARD' && (
            <>
              <td className="py-3 px-4 text-right font-mono font-bold">
                {hasIqcTotals ? (
                  <span className="text-emerald-700">
                    {totalApprovedQty}{' '}
                    <span className="text-[10px] font-normal text-slate-400">
                      {units.length === 1 ? units[0] : ''}
                    </span>
                  </span>
                ) : (
                  <span className="text-slate-400 font-normal">-</span>
                )}
              </td>
              <td className="py-3 px-4 text-right font-mono font-bold">
                {hasIqcTotals ? (
                  <span className={totalRejectedQty > 0 ? 'text-rose-600' : 'text-slate-500'}>
                    {totalRejectedQty}{' '}
                    <span className="text-[10px] font-normal text-slate-400">
                      {units.length === 1 ? units[0] : ''}
                    </span>
                  </span>
                ) : (
                  <span className="text-slate-400 font-normal">-</span>
                )}
              </td>
            </>
          )}

          <td className="py-3 px-4 text-slate-700 font-medium">
            {group.src_warehouse_name && group.dest_warehouse_name
              ? `${group.src_warehouse_name} → ${group.dest_warehouse_name}`
              : group.direction === 'INWARD'
              ? group.dest_warehouse_name || '-'
              : group.src_warehouse_name || '-'}
          </td>

          <td className="py-3 px-4 text-slate-600 text-[11px]">
            {group.truck_number && (
              <div className="flex items-center gap-1">
                <Truck className="w-3 h-3 text-slate-400" />
                <span>{group.truck_number}</span>
              </div>
            )}
            {group.invoice_number && (
              group.invoice_number.startsWith('Meter:') ? (
                <div className="flex items-center gap-1 text-[10px] text-cyan-700 font-medium mt-0.5">
                  <Gauge className="w-3 h-3 text-cyan-600" />
                  <span>{group.invoice_number}</span>
                </div>
              ) : (
                <div className="text-[10px] text-slate-400">Inv: {group.invoice_number}</div>
              )
            )}
          </td>

          <td className="py-3 px-4 text-slate-600">{group.inspected_by || '-'}</td>

          <td className="py-3 px-4 text-center">
            {isAllApproved ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                APPROVED
              </span>
            ) : isAllWithdrawn ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                WITHDRAWN
              </span>
            ) : isAllIqc ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                IQC PENDING
              </span>
            ) : isAllPending ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700">
                PENDING
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800">
                PARTIAL ({approvedCount}/{totalCount})
              </span>
            )}
          </td>

          <td className="py-3 px-4 text-center sticky right-0 z-10 bg-slate-50 shadow-[-1px_0_0_0_#e2e8f0]" onClick={(e) => e.stopPropagation()}>
            {pendingItems.length > 0 ? (
              <div className="flex items-center justify-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleApproveFolder(group)}
                  disabled={approvingFolderKey === group.key || rejectingFolderKey === group.key}
                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] rounded shadow-2xs flex items-center gap-1 transition-colors disabled:opacity-50"
                  title="Approve all pending items in this folder and sync stock"
                >
                  <ShieldCheck className="w-3 h-3" />
                  <span>
                    {approvingFolderKey === group.key
                      ? 'Syncing...'
                      : group.direction === 'INWARD' && group.mrn_type === 'CENTRAL_TRANSFER'
                      ? pendingItems.length > 1
                        ? 'Inward All'
                        : 'Inward'
                      : pendingItems.length > 1
                      ? 'Approve All'
                      : 'Approve'}
                  </span>
                </button>
                {group.direction === 'OUTWARD' && (
                  <button
                    type="button"
                    onClick={() => handleRejectFolder(group)}
                    disabled={approvingFolderKey === group.key || rejectingFolderKey === group.key}
                    className="px-2.5 py-1 bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-300 font-bold text-[11px] rounded shadow-2xs flex items-center gap-1 transition-colors disabled:opacity-50"
                    title="Reject pending outward MRN items in this folder"
                  >
                    <X className="w-3 h-3" />
                    <span>
                      {rejectingFolderKey === group.key
                        ? 'Rejecting...'
                        : pendingItems.length > 1
                        ? 'Reject All'
                        : 'Reject'}
                    </span>
                  </button>
                )}
              </div>
            ) : isAllApproved ? (
              <span className="text-[11px] text-emerald-600 font-semibold flex items-center justify-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Stock Synced
              </span>
            ) : isAllWithdrawn ? (
              <span className="text-[11px] text-rose-600 font-semibold">
                Rejected / Withdrawn
              </span>
            ) : (
              <button
                type="button"
                onClick={() => toggleFolder(group.key)}
                className="text-[11px] text-blue-700 font-semibold hover:underline"
              >
                {isExpanded ? 'Hide Items' : 'Open Folder'}
              </button>
            )}
          </td>
        </tr>
        {isExpanded && group.items.map((item, idx) => renderTransactionRow(item, true, idx))}
      </React.Fragment>
    );
  };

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

      {/* Top Header / Breadcrumbs */}
      <div className="bg-white border-b border-slate-200 px-6 py-3 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="text-sm font-semibold text-slate-500">Inventory</span>
          <span className="text-sm font-bold text-slate-300">|</span>
          <span className="text-base font-bold text-slate-900">Transactions & Requests</span>
          <button
            onClick={fetchTransactions}
            disabled={loading}
            title="Reload Transactions"
            className="p-1.5 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-full transition-colors ml-1"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Toolbar Controls */}
        <div className="flex items-center flex-wrap gap-3 text-xs">
          {/* Search Input */}
          <div className="relative w-48 lg:w-56">
            <input
              type="text"
              placeholder="Search GRN, partner, truck..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-8 pl-7 pr-7 text-xs bg-white border border-slate-300 rounded text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 shadow-2xs"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2.5 pointer-events-none" />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} className="absolute right-2 top-2 text-slate-400 hover:text-slate-600">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Action Buttons */}
          {!isSubSiteOnly ? (
            <button
              onClick={() => {
                setInwardForm({
                  partner_name: '',
                  po_id: '',
                  sales_order: '',
                  dest_warehouse_id: '',
                  item_id: '',
                  qty: '' as any,
                  unit: '',
                  inspected_by: '',
                  truck_number: '',
                  invoice_number: '',
                  mrn_type: '',
                  items: [],
                });
                setIsInwardModalOpen(true);
              }}
              className="h-8 px-3 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded flex items-center gap-1.5 shadow-2xs transition-colors"
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              <span>+ Inward Request</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setDirectionTab('INWARD');
                setStatusFilter('ALL');
              }}
              title="This site receives inward stock from Central Warehouse dispatches"
              className={`h-8 px-3 border font-semibold rounded flex items-center gap-1.5 transition-colors ${
                pendingCentralInwards.length > 0
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700 shadow-2xs'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
              }`}
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              <span>
                {pendingCentralInwards.length > 0
                  ? `Incoming from Central (${pendingCentralInwards.length})`
                  : 'Inward: Central Only'}
              </span>
            </button>
          )}

          <button
            onClick={() => {
              const allWhs = allWarehousesList.length > 0 ? allWarehousesList : warehousesList;
              const centralWh = allWhs.find((w: any) => w.org_role === 'CENTRAL' || w.orgRole === 'CENTRAL');
              const defaultWh = isSubSiteOnly
                ? outwardSiteWarehouses[0]?.id || warehousesList[0]?.id || ''
                : (activeSiteId && activeSiteId !== 'ALL' ? warehousesList[0]?.id : centralWh?.id) ||
                  warehousesList[0]?.id ||
                  allWhs[0]?.id ||
                  '';
              const whEmp = employeesList.find((e) =>
                e.warehouses?.some((w: any) => w.id === defaultWh)
              );
              const siteEmp = employeesList.find((e) =>
                e.sites?.some((s: any) => s.id === activeSiteId)
              );
              setOutwardRequestNow(new Date());
              setOutwardForm({
                outward_to: '',
                partner_name: '',
                workshop_id: '',
                truck_number: '',
                invoice_number: '',
                src_warehouse_id: defaultWh,
                inspected_by: whEmp?.name || employeesList[0]?.name || '',
                vehicle_id: '',
                vehicle_meter_reading: '',
                person_issued: whEmp?.name || siteEmp?.name || '',
                requisition_id: '',
                requisition_no: '',
                requisition_actor: '',
                remarks: '',
                show_remarks: false,
                is_bulk_request: false,
                add_rows_count: 1,
                items: [
                  { item_id: '', item_code: '', item_name: '', qty: '' as any, unit: 'Pcs' },
                  { item_id: '', item_code: '', item_name: '', qty: '' as any, unit: 'Pcs' },
                  { item_id: '', item_code: '', item_name: '', qty: '' as any, unit: 'Pcs' },
                  { item_id: '', item_code: '', item_name: '', qty: '' as any, unit: 'Pcs' },
                  { item_id: '', item_code: '', item_name: '', qty: '' as any, unit: 'Pcs' },
                ],
              });
              setIsOutwardModalOpen(true);
            }}
            className="h-8 px-3 bg-[#1E293B] hover:bg-slate-800 text-white font-semibold rounded flex items-center gap-1.5 shadow-2xs transition-colors"
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>+ Outward Request</span>
          </button>

          {/* Export CSV Button */}
          <button
            onClick={handleExportCSV}
            title="Download CSV"
            className="w-8 h-8 flex items-center justify-center text-slate-600 hover:text-blue-600 hover:bg-slate-100 rounded border border-slate-300 bg-white transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Direction Tabs (Inward | Outward) */}
      <div className="bg-white border-b border-slate-200 px-6 flex items-center justify-between">
        <div className="flex items-center space-x-1">
          <button
            onClick={() => setDirectionTab('INWARD')}
            className={`py-3 px-5 text-xs font-bold border-b-2 flex items-center gap-2 transition-colors cursor-pointer ${
              directionTab === 'INWARD'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <ArrowDownLeft className="w-4 h-4" />
            <span>Inward Receipts (GRN)</span>
          </button>

          <button
            onClick={() => setDirectionTab('OUTWARD')}
            className={`py-3 px-5 text-xs font-bold border-b-2 flex items-center gap-2 transition-colors cursor-pointer ${
              directionTab === 'OUTWARD'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <ArrowUpRight className="w-4 h-4" />
            <span>Outward Dispatches (MRN)</span>
            {!isSubSiteOnly && pendingRequisitions.length > 0 && (
              <span
                title={`${pendingRequisitions.length} pending site material requisition(s)`}
                className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold animate-pulse"
              >
                {pendingRequisitions.length}
              </span>
            )}
          </button>
        </div>

        {/* Status Filter Tabs */}
        <div className="flex items-center gap-1.5 text-xs">
          {(directionTab === 'OUTWARD'
            ? ['ALL', 'PENDING', 'APPROVED', 'WITHDRAWN']
            : ['ALL', 'PENDING', 'IQC_PENDING', 'APPROVED', 'WITHDRAWN']
          ).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-slate-800 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Data Table */}
      <div className="p-6 space-y-4">
        {/* Incoming Central Warehouse Dispatches Panel in Inward Receipts */}
        {directionTab === 'INWARD' && pendingCentralInwards.length > 0 && (
          <div className="bg-white border border-emerald-200 rounded-lg shadow-2xs overflow-hidden">
            <div className="px-4 py-2.5 bg-emerald-50/80 border-b border-emerald-200 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-950">
                <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
                <span>Incoming Dispatches from Central Warehouse ({pendingCentralInwards.length})</span>
              </div>
              <span className="text-[11px] text-emerald-700 font-medium">
                Click &ldquo;Inward &amp; Sync Stock&rdquo; to receive dispatched items into site inventory
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {pendingCentralInwards.map((grp) => {
                const pendingLines = grp.items.filter((i) => i.status === 'PENDING');
                const iqcLines = grp.items.filter((i) => i.status === 'IQC_PENDING');
                return (
                  <div
                    key={grp.key}
                    className="px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center flex-wrap gap-2">
                        <span className="font-mono font-bold text-emerald-700">{grp.baseRef}</span>
                        {grp.sales_order && (
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-mono text-[10px] font-semibold">
                            Dispatch: {grp.sales_order}
                          </span>
                        )}
                        <span className="text-slate-700 font-semibold">
                          {grp.src_warehouse_name || 'Central Warehouse'} &rarr; {grp.dest_warehouse_name || 'Site Warehouse'}
                        </span>
                        {grp.truck_number && (
                          <span className="text-slate-500 text-[11px] font-mono">Truck: {grp.truck_number}</span>
                        )}
                        <span className="text-[11px] text-slate-500">
                          {formatTransactionDateTime(grp.txn_date)}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-700">{grp.items.length} item(s):</span>
                        {grp.items.slice(0, 4).map((it) => (
                          <span
                            key={it.id}
                            className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] text-slate-700"
                          >
                            {it.item_code || it.item_name} ({it.qty} {it.unit})
                          </span>
                        ))}
                        {grp.items.length > 4 && (
                          <span className="text-slate-400">+{grp.items.length - 4} more</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {iqcLines.length > 0 && (
                        <button
                          type="button"
                          onClick={() => openIqcModal(iqcLines[0])}
                          className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded shadow-2xs transition-colors cursor-pointer"
                        >
                          Complete IQC ({iqcLines.length})
                        </button>
                      )}
                      {pendingLines.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleApproveFolder(grp)}
                          disabled={approvingFolderKey === grp.key}
                          className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs rounded shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>
                            {approvingFolderKey === grp.key
                              ? 'Inwarding...'
                              : pendingLines.length > 1
                              ? `Inward & Sync Stock (${pendingLines.length})`
                              : 'Inward & Sync Stock'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Pending Site Requisition Notification Banner for Central */}
        {!isSubSiteOnly && pendingRequisitions.length > 0 && directionTab === 'INWARD' && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 text-amber-900">
              <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                <strong>{pendingRequisitions.length} Pending Material Requisition{pendingRequisitions.length > 1 ? 's' : ''}</strong>{' '}
                received from sites awaiting Outward Dispatch approval.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setDirectionTab('OUTWARD')}
              className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded text-xs transition-colors shrink-0"
            >
              View in Outward Dispatches &rarr;
            </button>
          </div>
        )}

        {/* Incoming Material Requisitions Panel in Outward Dispatches (Central / HQ) */}
        {!isSubSiteOnly && directionTab === 'OUTWARD' && pendingRequisitions.length > 0 && (
          <div className="bg-white border border-blue-200 rounded-lg shadow-2xs overflow-hidden">
            <div className="px-4 py-2.5 bg-blue-50/80 border-b border-blue-200 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-blue-950">
                <Truck className="w-4 h-4 text-blue-600" />
                <span>Incoming Material Requisitions from Sites ({pendingRequisitions.length})</span>
              </div>
              <span className="text-[11px] text-blue-700 font-medium">
                Open a request to review items, fill dispatch details &amp; approve
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {pendingRequisitions.map((req) => (
                <div
                  key={req.id}
                  className="px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center flex-wrap gap-2">
                      <span className="font-mono font-bold text-blue-700">{req.transfer_no}</span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                        PENDING DISPATCH
                      </span>
                      <span className="text-slate-700 font-semibold">
                        To: {req.dest_warehouse_name}
                        {req.dest_site_name ? ` (${req.dest_site_name})` : ''}
                      </span>
                      <span className="text-slate-400">•</span>
                      <span className="text-slate-600">
                        Requested by: <strong>{req.actor || 'Site Staff'}</strong>
                      </span>
                      <span className="text-slate-400">•</span>
                      <span className="text-[11px] text-slate-500">
                        {formatTransactionDateTime(req.created_at)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-slate-700">
                        {req.lines?.length || 0} item(s):
                      </span>
                      {(req.lines || []).slice(0, 4).map((l: any, i: number) => (
                        <span
                          key={l.id || i}
                          className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] text-slate-700"
                        >
                          {l.item_code || l.item_id} ({l.qty} {l.unit || ''})
                        </span>
                      ))}
                      {(req.lines?.length || 0) > 4 && (
                        <span className="text-slate-400">+{req.lines.length - 4} more</span>
                      )}
                      {req.notes && (
                        <span className="text-slate-500 italic ml-1">— &ldquo;{req.notes}&rdquo;</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenOutwardForRequisition(req)}
                      className="px-3.5 py-1.5 bg-[#0C38A8] hover:bg-blue-800 text-white font-bold text-xs rounded shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      <span>Open Outward Request</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">GRN / Ref No</th>
                  <th className="py-3 px-4">
                    {directionTab === 'OUTWARD' ? 'Destination / Vehicle' : 'Partner / Destination'}
                  </th>
                  <th className="py-3 px-4">PO / Sales Order</th>
                  <th className="py-3 px-4">Item Details</th>
                  <th className="py-3 px-4 text-right">Quantity</th>
                  {directionTab === 'INWARD' && (
                    <>
                      <th className="py-3 px-4 text-right">Approved</th>
                      <th className="py-3 px-4 text-right">Rejected</th>
                    </>
                  )}
                  <th className="py-3 px-4">Warehouse</th>
                  <th className="py-3 px-4">
                    {directionTab === 'OUTWARD' ? 'Vehicle & Meter / Inv' : 'Vehicle & Invoice'}
                  </th>
                  <th className="py-3 px-4">
                    {directionTab === 'OUTWARD' ? 'Person Issued / Issuer' : 'Inspected By'}
                  </th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-center w-44 sticky right-0 z-10 bg-slate-50 shadow-[-1px_0_0_0_#e2e8f0]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={directionTab === 'INWARD' ? 12 : 10} className="py-12 text-center text-slate-400">
                      Loading transactions...
                    </td>
                  </tr>
                ) : transactions.length === 0 ? (
                  <tr>
                    <td colSpan={directionTab === 'INWARD' ? 12 : 10} className="py-16 text-center">
                      <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <div className="text-slate-500 font-semibold">No transactions found</div>
                      <p className="text-slate-400 text-[11px] mt-0.5">
                        Raise a new Inward or Outward request to initiate stock movement.
                      </p>
                    </td>
                  </tr>
                ) : (
                  groupedTransactions.map((group) =>
                    group.isFolder
                      ? renderFolderRow(group)
                      : renderTransactionRow(group.items[0], false, 0)
                  )
                )}
              </tbody>
            </table>
          </div>

          <div className="bg-slate-50 px-6 py-2.5 border-t border-slate-200 text-xs text-slate-600 font-medium">
            Showing {groupedTransactions.length}{' '}
            {groupedTransactions.length === 1 ? 'request' : 'requests'} ({transactions.length}{' '}
            {directionTab.toLowerCase()} {transactions.length === 1 ? 'line item' : 'line items'})
          </div>
        </div>
      </div>

      {/* New Inward Request Modal (Central / HQ / Global only) */}
      {isInwardModalOpen && !isSubSiteOnly && (
        <div
          data-modal-size-managed="true"
          className="fixed inset-0 z-50 overflow-y-auto bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150"
        >
          <div
            className={`bg-white rounded-xl shadow-2xl w-full border border-slate-200 flex flex-col transition-all duration-150 ${
              MODAL_SIZE_CLASSES[inwardModalSize]
            }`}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/70 rounded-t-xl shrink-0 gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <ArrowDownLeft className="w-5 h-5 text-emerald-600" />
                  New Inward Goods Receipt (GRN)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Receive inbound material against Purchase Orders or direct inward receipt
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <ModalSizeControls
                  size={inwardModalSize}
                  onChange={setInwardModalSize}
                  variant="light"
                />
                <button
                  type="button"
                  onClick={() => setIsInwardModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 p-1 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Form Body */}
            <form onSubmit={handleSaveInward} className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Supplier / Vendor *</label>
                  <select
                    required
                    value={inwardForm.partner_name}
                    onChange={(e) => handleVendorChangeInward(e.target.value)}
                    className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 text-xs"
                  >
                    <option value="">Select Supplier</option>
                    {vendorsList.map((v) => (
                      <option key={v.id} value={v.name}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Linked Purchase Order (Approved POs)
                  </label>
                  <select
                    value={inwardForm.po_id}
                    onChange={(e) => handlePoChangeInward(e.target.value)}
                    className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 font-mono text-xs"
                  >
                    <option value="">None / Direct Inward</option>
                    {vendorApprovedPOs.map((p) => (
                      <option key={p.id} value={p.id}>
                        ✓ [APPROVED] {p.po_number} - {p.vendor?.name || 'Vendor'} (₹{Number(p.po_total || 0).toLocaleString('en-IN')})
                      </option>
                    ))}
                    {purchaseOrdersList
                      .filter(
                        (p) =>
                          !vendorApprovedPOs.some((a) => a.id === p.id) &&
                          (!inwardForm.partner_name ||
                            (p.vendor?.name &&
                              p.vendor.name.toLowerCase().trim() ===
                                inwardForm.partner_name.toLowerCase().trim()))
                      )
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          [{p.status}] {p.po_number} - {p.vendor?.name || 'Vendor'}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              {/* PO Info Card if PO is selected */}
              {inwardForm.po_id && (() => {
                const selPo = purchaseOrdersList.find((p) => p.id === inwardForm.po_id);
                if (!selPo) return null;
                return (
                  <div className="p-3 bg-gradient-to-r from-blue-50/70 via-slate-50 to-emerald-50/70 border border-blue-200 rounded-lg text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-200/60 pb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 font-mono text-sm">{selPo.po_number}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300">
                          {selPo.status}
                        </span>
                        <span className="text-slate-600 font-medium">| Supplier: {selPo.vendor?.name || inwardForm.partner_name}</span>
                      </div>
                      <div className="font-mono text-xs font-semibold text-emerald-800">
                        PO Total: ₹{Number(selPo.po_total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-600">
                      <div>
                        <span className="text-slate-400">PO Issue Date:</span>{' '}
                        <span className="font-medium text-slate-700">
                          {selPo.issue_date ? new Date(selPo.issue_date).toLocaleDateString('en-GB') : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400">Expected Delivery:</span>{' '}
                        <span className="font-medium text-slate-700">
                          {selPo.expected_delivery_date ? new Date(selPo.expected_delivery_date).toLocaleDateString('en-GB') : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400">Items Ordered:</span>{' '}
                        <span className="font-bold text-slate-800">
                          {inwardForm.items.length || selPo.items?.length || 0} Lines
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400">Total Tax / GST:</span>{' '}
                        <span className="font-medium text-slate-700 font-mono">
                          ₹{Number(selPo.tax_value || inwardForm.items.reduce((s, i) => s + (Number(i.tax_amount) || 0), 0)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Destination Warehouse * <span className="font-normal text-slate-500 text-[11px]">({allWarehousesList.length || warehousesList.length} across all sites)</span>
                  </label>
                  <select
                    required
                    value={inwardForm.dest_warehouse_id}
                    onChange={(e) => {
                      const nextWhId = e.target.value;
                      const validForWh = employeesList.some(
                        (emp) =>
                          emp.name === inwardForm.inspected_by &&
                          Array.isArray(emp.warehouses) &&
                          emp.warehouses.some((w: any) => w.id === nextWhId)
                      );
                      setInwardForm({
                        ...inwardForm,
                        dest_warehouse_id: nextWhId,
                        inspected_by: validForWh ? inwardForm.inspected_by : '',
                      });
                    }}
                    className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 text-xs"
                  >
                    <option value="">Select Destination Warehouse</option>
                    {destinationWarehousesGrouped.map(([siteName, whs]) => (
                      <optgroup key={siteName} label={`📍 Site: ${siteName}`}>
                        {whs.map((w: any) => (
                          <option key={w.id} value={w.id}>
                            {w.name} ({siteName})
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Supplier Invoice No</label>
                  <input
                    type="text"
                    placeholder="e.g. INV-2026-90"
                    value={inwardForm.invoice_number}
                    onChange={(e) => setInwardForm({ ...inwardForm, invoice_number: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Truck / Vehicle No</label>
                  <input
                    type="text"
                    placeholder="e.g. UP16-BT-4421"
                    value={inwardForm.truck_number}
                    onChange={(e) => setInwardForm({ ...inwardForm, truck_number: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Inspected By {qualityEmployees.length > 0 && <span className="text-[10px] text-emerald-600 font-normal">({qualityEmployees.length} Quality Staff)</span>}
                  </label>
                  <select
                    value={inwardForm.inspected_by}
                    onChange={(e) => setInwardForm({ ...inwardForm, inspected_by: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 text-xs"
                  >
                    <option value="">
                      {!inwardForm.dest_warehouse_id
                        ? 'Select Destination Warehouse first'
                        : inwardWarehouseEmployees.length === 0
                        ? 'No employees assigned to this warehouse'
                        : 'Select Employee / Quality Inspector'}
                    </option>
                    {qualityEmployees.length > 0 && (
                      <optgroup label="⭐ Quality Department & Inspectors">
                        {qualityEmployees.map((e) => (
                          <option key={e.id} value={e.name}>
                            {e.name} {e.emp_code ? `(${e.emp_code})` : ''} - {e.role?.name || e.department?.name || 'Quality'}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {otherEmployees.length > 0 && (
                      <optgroup label="Warehouse Assigned Staff">
                        {otherEmployees.map((e) => (
                          <option key={e.id} value={e.name}>
                            {e.name} {e.emp_code ? `(${e.emp_code})` : ''} - {e.department?.name || 'Staff'}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>
              </div>

              {/* Full PO Items Table Breakdown when PO is linked */}
              {inwardForm.po_id && inwardForm.items.length > 0 ? (
                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-800 text-xs uppercase tracking-wider flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-blue-600" />
                        PO Items Ordered & Inward Receiving Breakdown
                      </span>
                      <span className="text-[10px] bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full font-bold">
                        {inwardForm.items.length} {inwardForm.items.length === 1 ? 'Item' : 'Items'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setInwardForm((prev) => ({
                          ...prev,
                          items: prev.items.map((it) => ({
                            ...it,
                            inward_qty: it.ordered_qty,
                          })),
                        }));
                      }}
                      className="text-[11px] text-emerald-700 hover:text-emerald-800 font-semibold flex items-center gap-1 hover:underline cursor-pointer"
                      title="Reset all inward quantities to equal PO ordered quantities"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Sync All to PO Qty
                    </button>
                  </div>

                  <div className="border border-slate-200 rounded-lg overflow-x-auto shadow-2xs">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-100/90 border-b border-slate-200 text-slate-700 text-[11px] font-semibold uppercase tracking-wider">
                        <tr>
                          <th className="py-2.5 px-3">#</th>
                          <th className="py-2.5 px-3 min-w-[170px]">Item Code & Name</th>
                          <th className="py-2.5 px-3 text-center whitespace-nowrap">GST / HSN Code</th>
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">PO Ordered Qty</th>
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">Price / Unit</th>
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">Total Price</th>
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">GST (Tax)</th>
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">Total with GST</th>
                          <th className="py-2.5 px-3 text-right min-w-[130px] bg-emerald-50/80 text-emerald-900 border-l border-emerald-200">
                            Inward Quantity *
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-800">
                        {inwardForm.items.map((item, idx) => {
                          const isMatch = Number(item.inward_qty) === Number(item.ordered_qty);
                          return (
                            <tr key={item.item_id || idx} className="hover:bg-slate-50/70 transition-colors">
                              <td className="py-2 px-3 text-slate-400 font-mono text-[11px]">{idx + 1}</td>
                              <td className="py-2 px-3">
                                <div className="font-semibold text-slate-900 leading-tight">{item.item_name}</div>
                                <div className="text-[10px] text-slate-500 font-mono mt-0.5">{item.item_code}</div>
                              </td>
                              <td className="py-2 px-3 text-center">
                                <span className="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[11px] font-medium border border-slate-200">
                                  {item.hsn_sac_code || '—'}
                                </span>
                              </td>
                              <td className="py-2 px-3 text-right font-semibold font-mono text-slate-900">
                                {item.ordered_qty} <span className="text-[10px] font-normal text-slate-500">{item.unit}</span>
                              </td>
                              <td className="py-2 px-3 text-right font-mono text-slate-700">
                                ₹{Number(item.unit_price).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </td>
                              <td className="py-2 px-3 text-right font-mono text-slate-800 font-medium">
                                ₹{Number(item.total_price).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </td>
                              <td className="py-2 px-3 text-right">
                                <div className="font-mono text-slate-700 text-[11px]">
                                  ₹{Number(item.tax_amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </div>
                                <div className="text-[10px] text-slate-500 font-mono">({item.gst_rate}%)</div>
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-bold text-slate-950">
                                ₹{Number(item.total_with_gst).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </td>
                              <td className="py-2 px-3 bg-emerald-50/40 border-l border-emerald-200 text-right">
                                <div className="flex flex-col items-end gap-1">
                                  <div className="flex items-center gap-1.5 w-full justify-end">
                                    <input
                                      type="number"
                                      step="any"
                                      min="0.0001"
                                      required
                                      value={item.inward_qty ?? ''}
                                      onChange={(e) => {
                                        const val = e.target.value === '' ? '' : parseFloat(e.target.value);
                                        setInwardForm((prev) => {
                                          const newItems = [...prev.items];
                                          newItems[idx] = { ...newItems[idx], inward_qty: val };
                                          return {
                                            ...prev,
                                            items: newItems,
                                            qty: idx === 0 ? val : prev.qty,
                                          };
                                        });
                                      }}
                                      className={`w-24 h-8 px-2 text-right border rounded font-mono font-bold text-xs focus:ring-1 focus:ring-emerald-500 ${
                                        isMatch
                                          ? 'border-emerald-400 bg-emerald-50/70 text-emerald-950'
                                          : 'border-amber-400 bg-amber-50/70 text-amber-950'
                                      }`}
                                    />
                                    <span className="text-[11px] text-slate-600 font-medium">{item.unit}</span>
                                  </div>
                                  {isMatch ? (
                                    <span className="text-[10px] text-emerald-700 font-semibold flex items-center gap-0.5">
                                      ✓ Equal to PO ({item.ordered_qty})
                                    </span>
                                  ) : (
                                    <span className="text-[10px] text-amber-700 font-medium">
                                      PO: {item.ordered_qty} {item.unit}
                                    </span>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-semibold text-slate-900 text-xs">
                        <tr>
                          <td colSpan={3} className="py-2.5 px-3 text-slate-600 font-medium">
                            PO Financial Totals ({inwardForm.items.length} items)
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-blue-700">
                            {inwardForm.items.reduce((sum, it) => sum + (Number(it.ordered_qty) || 0), 0)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-400">—</td>
                          <td className="py-2.5 px-3 text-right font-mono text-slate-800">
                            ₹{inwardForm.items.reduce((sum, it) => sum + (Number(it.total_price) || 0), 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-slate-700">
                            ₹{inwardForm.items.reduce((sum, it) => sum + (Number(it.tax_amount) || 0), 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-950 text-sm">
                            ₹{inwardForm.items.reduce((sum, it) => sum + (Number(it.total_with_gst) || 0), 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700 bg-emerald-50/70 border-l border-emerald-200">
                            Total Inward: {inwardForm.items.reduce((sum, it) => sum + (Number(it.inward_qty) || 0), 0)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              ) : (
                /* Direct Inward without PO */
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-2 border-t border-slate-200">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Item to Receive * {inwardForm.partner_name && <span className="font-normal text-slate-500 text-[11px]">({vendorAssociatedItems.length} associated)</span>}
                    </label>
                    <select
                      required
                      value={inwardForm.item_id}
                      onChange={(e) => handleItemChangeInward(e.target.value)}
                      disabled={!inwardForm.partner_name}
                      className="w-full h-9 px-3 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500 disabled:bg-slate-100 disabled:text-slate-400 text-xs"
                    >
                      {!inwardForm.partner_name ? (
                        <option value="">-- Please Select Supplier / Vendor First --</option>
                      ) : vendorAssociatedItems.length > 0 ? (
                        <>
                          <option value="">Select Associated Item</option>
                          {vendorAssociatedItems.map((i: any) => (
                            <option key={i.id} value={i.id}>
                              {i.item_code} - {i.name} ({i.unit || 'Unit'})
                            </option>
                          ))}
                        </>
                      ) : (
                        <>
                          <option value="">No items specifically linked to this vendor</option>
                          <optgroup label="All Catalog Items (Unlinked to this vendor)">
                            {itemsCatalog.map((i) => (
                              <option key={i.id} value={i.id}>
                                {i.item_code} - {i.name} ({i.unit || 'Unit'})
                              </option>
                            ))}
                          </optgroup>
                        </>
                      )}
                    </select>
                    {!inwardForm.partner_name && (
                      <p className="mt-1 text-[11px] text-amber-600 font-medium flex items-center gap-1">
                        ℹ Please select a Supplier / Vendor above to load authorized items.
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Inward Quantity *</label>
                    <input
                      type="number"
                      step="any"
                      min="0.0001"
                      onKeyDown={(e) => ['e', 'E', '+', '-'].includes(e.key) && e.preventDefault()}
                      required
                      value={inwardForm.qty ?? ''}
                      onChange={(e) =>
                        setInwardForm({
                          ...inwardForm,
                          qty: e.target.value === '' ? ('' as any) : parseFloat(e.target.value),
                        })
                      }
                      className="w-full h-9 px-3 border border-slate-300 rounded font-mono focus:ring-1 focus:ring-blue-500 text-xs"
                    />
                  </div>
                </div>
              )}

              {/* Modal Actions Footer */}
              <div className="flex justify-end gap-2 pt-4 border-t border-slate-200 mt-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsInwardModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 font-semibold rounded hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingForm}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  {submittingForm ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Create Inward Request
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* OUTWARD REQUEST VIEW (MATCHING IMAGE 1)                                   */}
      {/* ========================================================================= */}
      {isOutwardModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-50 flex flex-col animate-in fade-in duration-150">
          {/* Top Header Bar matching Image 1 */}
          <div className="bg-white border-b border-slate-200 px-6 py-3 flex items-center justify-between sticky top-0 z-20 shadow-2xs">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsOutwardModalOpen(false)}
                className="inline-flex items-center gap-2 text-slate-800 hover:text-slate-950 font-bold text-base transition-colors"
              >
                <ChevronLeft className="w-5 h-5 text-slate-600" />
                <span>{isSubSiteOnly ? 'Site Outward Request (Vehicle Issue)' : 'Outward Request'}</span>
              </button>

              {/* Site Selector pill / dropdown (locked to current site for non-Central/non-HQ sites) */}
              {isSubSiteOnly ? (
                <span className="h-8 px-3 bg-blue-50 border border-blue-200 rounded text-xs font-semibold text-blue-800 inline-flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-blue-600" />
                  <span>{activeSite?.name} (Site Specific)</span>
                </span>
              ) : (
                <div className="relative">
                  <select
                    value={
                      outwardForm.src_warehouse_id
                        ? (warehousesList.length > 0 ? warehousesList : allWarehousesList).find(
                            (w) => w.id === outwardForm.src_warehouse_id
                          )?.site_id || activeSiteId || ''
                        : activeSiteId || ''
                    }
                    onChange={(e) => {
                      const selSiteId = e.target.value;
                      const availableWhs = (warehousesList.length > 0 ? warehousesList : allWarehousesList).filter(
                        (w) => !selSiteId || selSiteId === 'ALL' || w.site_id === selSiteId || w.siteId === selSiteId
                      );
                      setOutwardForm((prev) => ({
                        ...prev,
                        src_warehouse_id: availableWhs[0]?.id || '',
                        // Reset item selections since warehouse changed
                        items: [
                          { item_id: '', item_code: '', item_name: '', qty: '' as any, unit: 'Pcs' },
                          { item_id: '', item_code: '', item_name: '', qty: '' as any, unit: 'Pcs' },
                          { item_id: '', item_code: '', item_name: '', qty: '' as any, unit: 'Pcs' },
                          { item_id: '', item_code: '', item_name: '', qty: '' as any, unit: 'Pcs' },
                          { item_id: '', item_code: '', item_name: '', qty: '' as any, unit: 'Pcs' },
                        ],
                      }));
                    }}
                    className="h-8 pl-3 pr-7 bg-white border border-slate-300 rounded text-xs font-semibold text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-600 cursor-pointer appearance-none shadow-2xs"
                  >
                    {sites.length > 0 ? (
                      sites.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))
                    ) : (
                      <option value={activeSiteId || ''}>{activeSite?.name || 'Main Site'}</option>
                    )}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-2.5 pointer-events-none" />
                </div>
              )}
            </div>

            {/* Right: Close button */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsOutwardModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-md hover:bg-slate-100 transition-colors"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Form Content Container */}
          <form
            onSubmit={handleSaveOutward}
            className="flex-1 flex flex-col p-6 max-w-[1500px] w-full mx-auto space-y-5"
          >
            {outwardForm.requisition_id && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-blue-950">
                <div className="flex items-center gap-2">
                  <Truck className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>
                    Fulfilling Site Material Requisition{' '}
                    <strong className="font-mono">{outwardForm.requisition_no}</strong>
                    {outwardForm.requisition_actor
                      ? ` • Requested by ${outwardForm.requisition_actor}`
                      : ''}
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-blue-700">
                  Fill remaining dispatch details and click Approve &amp; Initiate Outward
                </span>
              </div>
            )}
            {/* Top Form Controls */}
            {isSubSiteOnly ? (
              <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* Vehicle Number */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Vehicle Number <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <select
                        required
                        data-searchable="true"
                        data-search-placeholder="Search vehicle number or name..."
                        value={outwardForm.vehicle_id}
                        onChange={(e) => {
                          const vehId = e.target.value;
                          const veh = siteVehiclesList.find((v: any) => v.id === vehId);
                          setOutwardForm({
                            ...outwardForm,
                            vehicle_id: vehId,
                            vehicle_meter_reading:
                              veh && veh.currentMeterReading !== undefined
                                ? String(veh.currentMeterReading)
                                : '',
                          });
                        }}
                        className="w-full h-9 px-3 pr-8 border border-slate-300 rounded text-xs text-slate-800 bg-white focus:outline-none focus:ring-1 focus:ring-blue-600 appearance-none shadow-2xs"
                      >
                        <option value="">
                          {siteVehiclesList.length === 0
                            ? 'No active vehicles registered for this site'
                            : 'Select Site Vehicle'}
                        </option>
                        {siteVehiclesList.map((v: any) => (
                          <option key={v.id} value={v.id}>
                            {v.vehicleNumber}
                            {v.name ? ` — ${v.name}` : ''}
                            {v.model ? ` (${v.model})` : ''} [Curr: {v.currentMeterReading ?? 0}{' '}
                            {v.meterUnit || 'HOURS'}]
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
                    </div>
                    {siteVehiclesList.length === 0 && (
                      <p className="text-[11px] text-amber-700 mt-1">
                        No vehicles found for {activeSite?.name}.{' '}
                        <Link href="/inventory/vehicle-life" className="underline font-semibold">
                          Register vehicle in Vehicle Item Life
                        </Link>
                      </p>
                    )}
                  </div>

                  {/* Vehicle Meter Reading */}
                  <div>
                    {(() => {
                      const selVeh = siteVehiclesList.find((v: any) => v.id === outwardForm.vehicle_id);
                      const meterUnit = selVeh?.meterUnit || 'HOURS';
                      return (
                        <>
                          <label className="flex items-center justify-between text-xs font-bold text-slate-700 mb-1.5">
                            <span>
                              Vehicle Meter Reading <span className="text-rose-500">*</span>
                            </span>
                            {selVeh && (
                              <span className="text-[10px] font-normal text-slate-500">
                                Current: <strong>{selVeh.currentMeterReading ?? 0}</strong> {meterUnit}
                              </span>
                            )}
                          </label>
                          <div className="flex items-center">
                            <div className="relative flex-1">
                              <Gauge className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
                              <input
                                type="number"
                                step="any"
                                min={selVeh ? Number(selVeh.currentMeterReading || 0) : 0}
                                required
                                placeholder="Enter current meter reading"
                                value={outwardForm.vehicle_meter_reading}
                                onChange={(e) =>
                                  setOutwardForm({
                                    ...outwardForm,
                                    vehicle_meter_reading: e.target.value,
                                  })
                                }
                                className="w-full h-9 pl-8 pr-3 border border-slate-300 rounded-l text-xs font-mono text-slate-800 bg-white focus:outline-none focus:ring-1 focus:ring-blue-600 shadow-2xs"
                              />
                            </div>
                            <span className="h-9 px-2.5 inline-flex items-center bg-slate-100 border border-l-0 border-slate-300 rounded-r text-[11px] font-semibold text-slate-600">
                              {meterUnit}
                            </span>
                          </div>
                        </>
                      );
                    })()}
                  </div>

                  {/* Person Issued */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Person Issued <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <select
                        required
                        data-searchable="true"
                        data-search-placeholder="Search employee name or code..."
                        value={outwardForm.person_issued}
                        onChange={(e) =>
                          setOutwardForm({
                            ...outwardForm,
                            person_issued: e.target.value,
                            inspected_by: e.target.value,
                          })
                        }
                        className="w-full h-9 px-3 pr-8 border border-slate-300 rounded text-xs text-slate-800 bg-white focus:outline-none focus:ring-1 focus:ring-blue-600 appearance-none shadow-2xs"
                      >
                        <option value="">Select Person Issued</option>
                        {warehouseSupervisors.assignedStaff.length > 0 && (
                          <optgroup label="Warehouse Staff">
                            {warehouseSupervisors.assignedStaff.map((e) => (
                              <option key={e.id} value={e.name}>
                                {e.name} {e.emp_code ? `(${e.emp_code})` : ''} -{' '}
                                {e.role?.name || e.department?.name || 'Staff'}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {warehouseSupervisors.siteStaff.length > 0 && (
                          <optgroup label="Site Staff">
                            {warehouseSupervisors.siteStaff.map((e) => (
                              <option key={e.id} value={e.name}>
                                {e.name} {e.emp_code ? `(${e.emp_code})` : ''} -{' '}
                                {e.role?.name || e.department?.name || 'Staff'}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {warehouseSupervisors.assignedStaff.length === 0 &&
                          warehouseSupervisors.siteStaff.length === 0 && (
                            <optgroup label="All Staff">
                              {employeesList.map((e) => (
                                <option key={e.id} value={e.name}>
                                  {e.name} {e.emp_code ? `(${e.emp_code})` : ''} -{' '}
                                  {e.role?.name || e.department?.name || 'Staff'}
                                </option>
                              ))}
                            </optgroup>
                          )}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
                    </div>
                  </div>

                  {/* Date & Time (System Generated) */}
                  <div>
                    <label className="flex items-center justify-between text-xs font-bold text-slate-700 mb-1.5">
                      <span>Date &amp; Time</span>
                      <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-semibold">
                        System Generated
                      </span>
                    </label>
                    <div className="relative">
                      <Clock className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
                      <input
                        type="text"
                        readOnly
                        disabled
                        value={formatTransactionDateTime(outwardRequestNow)}
                        title="Automatically generated by the system"
                        className="w-full h-9 pl-8 pr-3 border border-slate-200 rounded text-xs font-mono font-medium text-slate-700 bg-slate-50 cursor-not-allowed shadow-2xs"
                      />
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs space-y-4">
                {/* Row 1: Outward to (Destination Warehouse) & System-Generated Date & Time of Request */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Outward to */}
                  <div className="md:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Outward to (Destination Warehouse) <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <select
                        required
                        value={outwardForm.outward_to}
                        onChange={(e) => setOutwardForm({ ...outwardForm, outward_to: e.target.value })}
                        className="w-full h-9 px-3 pr-8 border border-slate-300 rounded text-xs text-slate-800 bg-white focus:outline-none focus:ring-1 focus:ring-blue-600 appearance-none shadow-2xs"
                      >
                        <option value="">Select Destination Warehouse</option>
                        {destinationWarehousesGrouped.map(([siteName, whs]) => (
                          <optgroup key={siteName} label={`Site: ${siteName}`}>
                            {whs.map((w) => (
                              <option key={w.id} value={w.id}>
                                {w.name} {w.code ? `(${w.code})` : ''}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
                    </div>
                  </div>

                  {/* Date & Time of Request (System Generated) */}
                  <div>
                    <label className="flex items-center justify-between text-xs font-bold text-slate-700 mb-1.5">
                      <span>Date &amp; Time of Request</span>
                      <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-semibold">
                        System Generated
                      </span>
                    </label>
                    <div className="relative">
                      <Clock className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
                      <input
                        type="text"
                        readOnly
                        disabled
                        value={formatTransactionDateTime(outwardRequestNow)}
                        title="Automatically generated by the system"
                        className="w-full h-9 pl-8 pr-3 border border-slate-200 rounded text-xs font-mono font-medium text-slate-700 bg-slate-50 cursor-not-allowed shadow-2xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Row 2: Truck Number, Invoice Number, Source Warehouse, Supervisor / Issuer */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
                  {/* Truck Number */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Truck Number</label>
                    <textarea
                      rows={2}
                      placeholder="Enter truck / vehicle details"
                      value={outwardForm.truck_number}
                      onChange={(e) => setOutwardForm({ ...outwardForm, truck_number: e.target.value })}
                      className="w-full p-2.5 border border-slate-300 rounded text-xs text-slate-800 bg-white focus:outline-none focus:ring-1 focus:ring-blue-600 resize-none shadow-2xs"
                    />
                  </div>

                  {/* Invoice Number */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Invoice Number</label>
                    <textarea
                      rows={2}
                      placeholder="Enter invoice / challan number"
                      value={outwardForm.invoice_number}
                      onChange={(e) => setOutwardForm({ ...outwardForm, invoice_number: e.target.value })}
                      className="w-full p-2.5 border border-slate-300 rounded text-xs text-slate-800 bg-white focus:outline-none focus:ring-1 focus:ring-blue-600 resize-none shadow-2xs"
                    />
                  </div>

                  {/* Source Warehouse * (All warehouses across all sites) */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Source Warehouse <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <select
                        required
                        value={outwardForm.src_warehouse_id}
                        onChange={(e) => {
                          const newWhId = e.target.value;
                          setOutwardForm({
                            ...outwardForm,
                            src_warehouse_id: newWhId,
                            // Reset item rows when source warehouse changes
                            items: [
                              { item_id: '', item_code: '', item_name: '', qty: '' as any, unit: 'Pcs' },
                              { item_id: '', item_code: '', item_name: '', qty: '' as any, unit: 'Pcs' },
                              { item_id: '', item_code: '', item_name: '', qty: '' as any, unit: 'Pcs' },
                              { item_id: '', item_code: '', item_name: '', qty: '' as any, unit: 'Pcs' },
                              { item_id: '', item_code: '', item_name: '', qty: '' as any, unit: 'Pcs' },
                            ],
                          });
                        }}
                        className="w-full h-9 px-3 pr-8 border border-slate-300 rounded text-xs text-slate-800 bg-white focus:outline-none focus:ring-1 focus:ring-blue-600 appearance-none shadow-2xs"
                      >
                        <option value="">Select Source Warehouse</option>
                        {destinationWarehousesGrouped.map(([siteName, whs]) => (
                          <optgroup key={siteName} label={`Site: ${siteName}`}>
                            {whs.map((w) => (
                              <option key={w.id} value={w.id}>
                                {w.name} {w.code ? `(${w.code})` : ''}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
                    </div>
                  </div>

                  {/* Supervisor / Issuer * (Linked to Source Warehouse) */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Supervisor / Issuer <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <select
                        required
                        value={outwardForm.inspected_by}
                        onChange={(e) => setOutwardForm({ ...outwardForm, inspected_by: e.target.value })}
                        className="w-full h-9 px-3 pr-8 border border-slate-300 rounded text-xs text-slate-800 bg-white focus:outline-none focus:ring-1 focus:ring-blue-600 appearance-none shadow-2xs"
                      >
                        <option value="">Select Issuer / Supervisor</option>
                        {warehouseSupervisors.assignedStaff.length > 0 && (
                          <optgroup label="Assigned Warehouse In-charge & Supervisors">
                            {warehouseSupervisors.assignedStaff.map((e) => (
                              <option key={e.id} value={e.name}>
                                {e.name} {e.emp_code ? `(${e.emp_code})` : ''} - {e.role?.name || e.department?.name || 'Supervisor'}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {warehouseSupervisors.siteStaff.length > 0 && (
                          <optgroup label="Site Staff & Officers">
                            {warehouseSupervisors.siteStaff.map((e) => (
                              <option key={e.id} value={e.name}>
                                {e.name} {e.emp_code ? `(${e.emp_code})` : ''} - {e.role?.name || e.department?.name || 'Staff'}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        <optgroup label="All Staff & Issuers">
                          {employeesList.map((e) => (
                            <option key={e.id} value={e.name}>
                              {e.name} {e.emp_code ? `(${e.emp_code})` : ''} - {e.role?.name || e.department?.name || 'Staff'}
                            </option>
                          ))}
                        </optgroup>
                      </select>
                      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Matrix Table matching Image 1 */}
            <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden flex flex-col">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[750px]">
                  <thead>
                    <tr className="bg-[#FAFBFD] text-slate-700 font-bold border-b border-slate-200">
                      <th className="py-3 px-4 w-[320px]">
                        <div className="flex items-center justify-between">
                          <span>Item Code</span>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSelectRowIdx(null);
                              setIsSelectItemsModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0C38A8] hover:text-blue-900 transition-colors"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Select</span>
                          </button>
                        </div>
                      </th>
                      <th className="py-3 px-4 w-[320px]">Item Name</th>
                      <th className="py-3 px-4 w-[220px]">
                        {isSubSiteOnly ? 'Item Issued Qty' : 'Requested Qty (Primary)'}
                      </th>
                      <th className="py-3 px-3 w-12 text-center"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {outwardForm.items.map((line, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                        {/* 1. Item Code searchable dropdown */}
                        <td className="py-2 px-4">
                          <SearchableItemSelect
                            items={outwardAvailableLiveItems}
                            value={line.item_id || ''}
                            placeholder="Search / Select Item"
                            emptyLabel={
                              isSubSiteOnly
                                ? '(No live inventory items at this site)'
                                : '(No stock available in warehouse)'
                            }
                            onChange={(found) => {
                              const updated = [...outwardForm.items];
                              if (found) {
                                updated[idx].item_id = found.id;
                                updated[idx].item_code = found.item_code;
                                updated[idx].item_name = found.name;
                                updated[idx].unit = found.unit || 'Pcs';
                                updated[idx].warehouse_id = found.warehouse_id;
                              } else {
                                updated[idx].item_id = '';
                                updated[idx].item_code = '';
                                updated[idx].item_name = '';
                                updated[idx].unit = 'Pcs';
                                updated[idx].warehouse_id = undefined;
                              }
                              setOutwardForm({ ...outwardForm, items: updated });
                            }}
                          />
                        </td>

                        {/* 2. Item Name (Read-only auto-filled) */}
                        <td className="py-2 px-4">
                          <input
                            type="text"
                            readOnly
                            placeholder="-"
                            value={line.item_name || ''}
                            className="w-full h-8 px-2.5 border border-slate-200 rounded text-xs bg-slate-50 text-slate-700"
                          />
                        </td>

                        {/* 3. Requested Qty (Primary) */}
                        <td className="py-2 px-4">
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                step="any"
                                min="0.0001"
                                placeholder="0"
                                value={line.qty ?? ''}
                                onChange={(e) => {
                                  const updated = [...outwardForm.items];
                                  updated[idx].qty = e.target.value === '' ? ('' as any) : parseFloat(e.target.value);
                                  setOutwardForm({ ...outwardForm, items: updated });
                                }}
                                className="w-full h-8 px-2.5 border border-slate-300 rounded text-xs font-mono text-right focus:outline-none focus:ring-1 focus:ring-blue-600"
                              />
                              {line.unit && <span className="text-[11px] text-slate-400 font-sans">{line.unit}</span>}
                            </div>
                            {line.item_id && (() => {
                              const matchItem = outwardAvailableLiveItems.find((it) => it.id === line.item_id);
                              const maxAvail = matchItem ? matchItem.available_stock : 0;
                              const isOver = typeof line.qty === 'number' && line.qty > maxAvail;
                              return (
                                <div className="flex items-center justify-between text-[10px]">
                                  <span className="text-slate-400 font-medium">
                                    Avail: <strong className="text-slate-700">{maxAvail} {line.unit || ''}</strong>
                                  </span>
                                  {isOver && (
                                    <span className="text-rose-600 font-semibold">Exceeds stock!</span>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        </td>

                        {/* 4. Delete Row */}
                        <td className="py-2 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              const updated = outwardForm.items.filter((_, i) => i !== idx);
                              setOutwardForm({
                                ...outwardForm,
                                items: updated.length
                                  ? updated
                                  : [{ item_id: '', item_code: '', item_name: '', qty: '' as any, unit: 'Pcs' }],
                              });
                            }}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                            title="Delete row"
                          >
                            <Trash2 className="w-4 h-4 text-blue-900" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Table Footer: Total Items & Add New Rows matching Image 1 */}
              <div className="bg-white border-t border-slate-200 px-5 py-3.5 space-y-3">
                <div className="text-xs font-bold text-slate-800">
                  Total Items : <span className="font-mono text-slate-900">{outwardForm.items.filter(it => it.item_id).length}</span>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={outwardForm.add_rows_count}
                    onChange={(e) =>
                      setOutwardForm({ ...outwardForm, add_rows_count: parseInt(e.target.value) || 1 })
                    }
                    className="w-12 h-8 px-2 border border-slate-300 rounded text-xs font-mono text-center bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const count = Math.max(1, outwardForm.add_rows_count);
                      const newRows = Array.from({ length: count }, () => ({
                        item_id: '',
                        item_code: '',
                        item_name: '',
                        qty: '' as any,
                        unit: 'Pcs',
                      }));
                      setOutwardForm({ ...outwardForm, items: [...outwardForm.items, ...newRows] });
                    }}
                    className="px-3 py-1.5 border border-slate-300 rounded text-xs font-semibold text-slate-700 hover:bg-slate-50 bg-white shadow-2xs"
                  >
                    Add New Rows
                  </button>
                </div>
              </div>
            </div>

            {/* Remarks Section matching Image 1 */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={() =>
                  setOutwardForm({ ...outwardForm, show_remarks: !outwardForm.show_remarks })
                }
                className="px-3.5 py-1.5 border border-blue-600 text-blue-700 rounded text-xs font-semibold flex items-center gap-1.5 hover:bg-blue-50/50 transition-colors shadow-2xs"
              >
                <span>Remarks:</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transform transition-transform ${
                    outwardForm.show_remarks ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {outwardForm.show_remarks && (
                <div className="animate-in fade-in duration-100">
                  <textarea
                    rows={2}
                    placeholder="Enter dispatch remarks or packing instructions"
                    value={outwardForm.remarks}
                    onChange={(e) => setOutwardForm({ ...outwardForm, remarks: e.target.value })}
                    className="w-full md:w-1/2 p-2.5 border border-slate-300 rounded text-xs text-slate-800 bg-white focus:outline-none focus:ring-1 focus:ring-blue-600 shadow-2xs"
                  />
                </div>
              )}
            </div>

            {/* Bottom Actions: Submit & Cancel matching Image 1 */}
            <div className="flex items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={submittingForm}
                className="px-6 py-2 bg-[#0C38A8] hover:bg-blue-800 text-white font-bold text-xs rounded shadow-xs transition-colors flex items-center gap-1.5"
              >
                {submittingForm && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {outwardForm.requisition_id ? 'Approve & Initiate Outward' : 'Submit'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setIsOutwardModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:underline transition-colors"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SELECT ITEMS MODAL (MATCHING IMAGE 2)                                     */}
      {/* ========================================================================= */}
      <SelectItemsModal
        isOpen={isSelectItemsModalOpen}
        onClose={() => {
          setIsSelectItemsModalOpen(false);
          setActiveSelectRowIdx(null);
        }}
        items={outwardAvailableLiveItems}
        itemGroups={itemGroupsList}
        alreadySelectedIds={outwardForm.items.map((it) => it.item_id).filter(Boolean)}
        onSelectItems={(selectedItems) => {
          if (!selectedItems || selectedItems.length === 0) return;

          setOutwardForm((prev) => {
            const currentRows = [...prev.items];

            // If a specific row was targeted:
            if (activeSelectRowIdx !== null && activeSelectRowIdx < currentRows.length) {
              const first = selectedItems[0];
              currentRows[activeSelectRowIdx] = {
                ...currentRows[activeSelectRowIdx],
                item_id: first.id,
                item_code: first.item_code,
                item_name: first.name,
                unit: first.unit || 'Pcs',
                warehouse_id: first.warehouse_id,
              };

              // Append remaining items if multiple selected
              for (let i = 1; i < selectedItems.length; i++) {
                const item = selectedItems[i];
                currentRows.push({
                  item_id: item.id,
                  item_code: item.item_code,
                  item_name: item.name,
                  qty: '' as any,
                  unit: item.unit || 'Pcs',
                  warehouse_id: item.warehouse_id,
                });
              }

              return { ...prev, items: currentRows };
            }

            // Otherwise fill empty rows first then append
            let itemIdx = 0;
            const updatedRows = currentRows.map((row) => {
              if (!row.item_id && itemIdx < selectedItems.length) {
                const item = selectedItems[itemIdx++];
                return {
                  ...row,
                  item_id: item.id,
                  item_code: item.item_code,
                  item_name: item.name,
                  unit: item.unit || 'Pcs',
                  warehouse_id: item.warehouse_id,
                };
              }
              return row;
            });

            while (itemIdx < selectedItems.length) {
              const item = selectedItems[itemIdx++];
              updatedRows.push({
                item_id: item.id,
                item_code: item.item_code,
                item_name: item.name,
                qty: '' as any,
                unit: item.unit || 'Pcs',
                warehouse_id: item.warehouse_id,
              });
            }

            return { ...prev, items: updatedRows };
          });

          setIsSelectItemsModalOpen(false);
          setActiveSelectRowIdx(null);
        }}
      />
      {/* ========================================================================= */}
      {/* CREATE WORKSHOP MODAL                                                     */}
      {/* ========================================================================= */}
      {isCreateWorkshopModalOpen && (
        <div className="fixed inset-0 z-[60] bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col">
            <div className="bg-gradient-to-r from-slate-900 to-blue-950 px-6 py-4 flex items-center justify-between text-white">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 bg-blue-600/30 border border-blue-400/30 rounded-lg">
                  <Plus className="w-4 h-4 text-blue-300" />
                </div>
                <div>
                  <h3 className="text-sm font-bold tracking-tight">Create Workshop</h3>
                  <p className="text-[11px] text-slate-300">Link workshop to sites and respective warehouses</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateWorkshopModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-md hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateWorkshop} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Workshop Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Central Mechanical Fabrication Workshop"
                  value={newWorkshopForm.name}
                  onChange={(e) => setNewWorkshopForm({ ...newWorkshopForm, name: e.target.value })}
                  className="w-full h-9 px-3 border border-slate-300 rounded text-xs text-slate-800 bg-white focus:outline-none focus:ring-1 focus:ring-blue-600 shadow-2xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Workshop Code</label>
                  <input
                    type="text"
                    placeholder="e.g. WS-MECH-01"
                    value={newWorkshopForm.code}
                    onChange={(e) => setNewWorkshopForm({ ...newWorkshopForm, code: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded text-xs text-slate-800 bg-white focus:outline-none focus:ring-1 focus:ring-blue-600 shadow-2xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Linked Site</label>
                  <select
                    value={newWorkshopForm.site_id}
                    onChange={(e) =>
                      setNewWorkshopForm({ ...newWorkshopForm, site_id: e.target.value, warehouse_id: '' })
                    }
                    className="w-full h-9 px-3 border border-slate-300 rounded text-xs text-slate-800 bg-white focus:outline-none focus:ring-1 focus:ring-blue-600 shadow-2xs"
                  >
                    <option value="">All / Any Site</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Respective Warehouse</label>
                <select
                  value={newWorkshopForm.warehouse_id}
                  onChange={(e) => setNewWorkshopForm({ ...newWorkshopForm, warehouse_id: e.target.value })}
                  className="w-full h-9 px-3 border border-slate-300 rounded text-xs text-slate-800 bg-white focus:outline-none focus:ring-1 focus:ring-blue-600 shadow-2xs"
                >
                  <option value="">Select Respective Warehouse</option>
                  {(allWarehousesList.length > 0 ? allWarehousesList : warehousesList)
                    .filter((w) => !newWorkshopForm.site_id || w.site_id === newWorkshopForm.site_id || w.siteId === newWorkshopForm.site_id)
                    .map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} {w.site?.name ? `(${w.site.name})` : ''}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Description / Purpose</label>
                <textarea
                  rows={2}
                  placeholder="Details about workshop operations, equipment repaired..."
                  value={newWorkshopForm.description}
                  onChange={(e) => setNewWorkshopForm({ ...newWorkshopForm, description: e.target.value })}
                  className="w-full p-2.5 border border-slate-300 rounded text-xs text-slate-800 bg-white focus:outline-none focus:ring-1 focus:ring-blue-600 shadow-2xs resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsCreateWorkshopModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 rounded hover:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingWorkshop}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded shadow-xs transition-colors flex items-center gap-1.5"
                >
                  {creatingWorkshop ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Creating...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Create Workshop</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* IQC Inspection Modal */}
      {iqcModalTxn && (
        <div
          data-modal-size-managed="true"
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4"
        >
          <div
            className={`bg-white rounded-md shadow-xl w-full overflow-y-auto border border-slate-200 animate-in fade-in zoom-in-95 duration-150 transition-all ${
              MODAL_SIZE_CLASSES[iqcModalSize]
            }`}
          >
            {/* Top Tabs Header matching reference */}
            <div className="px-6 pt-3 border-b border-slate-200 flex items-center justify-between bg-white">
              <div className="flex items-center gap-6">
                <button
                  type="button"
                  onClick={() => setIqcActiveTab('DELIVERED')}
                  className={`pb-2.5 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-colors ${
                    iqcActiveTab === 'DELIVERED'
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>Delivered</span>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 fill-emerald-600/15" />
                </button>
                <button
                  type="button"
                  onClick={() => setIqcActiveTab('REJECTION')}
                  className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors ${
                    iqcActiveTab === 'REJECTION'
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Rejection
                </button>
              </div>
              <div className="flex items-center gap-2 mb-1">
                <ModalSizeControls
                  size={iqcModalSize}
                  onChange={setIqcModalSize}
                  variant="light"
                />
                <button
                  type="button"
                  onClick={() => setIqcModalTxn(null)}
                  className="p-1 text-slate-400 hover:text-slate-700 rounded"
                  title="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-4">
              {iqcActiveTab === 'DELIVERED' ? (
                <div className="border border-slate-200 rounded p-4 bg-slate-50/50 text-xs space-y-3">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                      <div className="text-slate-400 text-[11px] font-medium">GRN / Ref No</div>
                      <div className="font-mono font-bold text-slate-900 mt-0.5">{iqcModalTxn.grn_no}</div>
                    </div>
                    <div>
                      <div className="text-slate-400 text-[11px] font-medium">Vendor / Partner</div>
                      <div className="font-semibold text-slate-800 mt-0.5">{iqcModalTxn.partner_name || '-'}</div>
                    </div>
                    <div>
                      <div className="text-slate-400 text-[11px] font-medium">Item Code & Name</div>
                      <div className="font-semibold text-slate-900 mt-0.5">
                        {iqcModalTxn.item_code || '-'} — {iqcModalTxn.item_name || '-'}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400 text-[11px] font-medium">Delivered Quantity</div>
                      <div className="font-mono font-bold text-emerald-700 mt-0.5">
                        {iqcModalTxn.qty} {iqcModalTxn.unit}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {/* Main Rejection Table */}
                  <div className="border border-slate-200 rounded overflow-hidden">
                    <div className="grid grid-cols-12 items-center gap-3 px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold text-slate-800">
                      <div className="col-span-3">Item Code</div>
                      <div className="col-span-3">Item Name</div>
                      <div className="col-span-3">Rejection Reason</div>
                      <div className="col-span-2">Rejected</div>
                      <div className="col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setIqcRows([{ reason_id: '', reason_label: '0', qty: '0' }].map(() => ({ reason_id: '', reason_label: '', qty: '0' })));
                            handleSubmitIqc(true);
                          }}
                          disabled={submittingIqc}
                          className="px-2.5 py-1 border border-blue-500 text-blue-600 hover:bg-blue-50 rounded text-[11px] font-semibold whitespace-nowrap transition-colors disabled:opacity-50"
                        >
                          All OK
                        </button>
                      </div>
                    </div>

                    <div className="divide-y divide-slate-100 bg-white">
                      {iqcRows.map((row, idx) => (
                        <div key={idx} className="grid grid-cols-12 items-center gap-3 px-4 py-2.5 text-xs">
                          {/* Item Code */}
                          <div className="col-span-3">
                            <div className="h-8 px-2.5 border border-slate-200 rounded bg-slate-50/60 flex items-center justify-between gap-2 text-slate-600 text-[11px] font-mono truncate">
                              <span className="truncate font-semibold text-slate-700">
                                {iqcModalTxn.item_code || '-'}
                              </span>
                              <span className="text-slate-400 truncate">({iqcModalTxn.grn_no})</span>
                              <span className="text-slate-600 shrink-0">
                                ({iqcModalTxn.qty} {iqcModalTxn.unit})
                              </span>
                            </div>
                          </div>

                          {/* Item Name */}
                          <div className="col-span-3">
                            <div
                              title={iqcModalTxn.item_name || ''}
                              className="h-8 px-2.5 border border-slate-200 rounded bg-slate-50/60 flex items-center text-slate-600 text-[11px] truncate"
                            >
                              {iqcModalTxn.item_name || '-'}
                            </div>
                          </div>

                          {/* Rejection Reason linked to Quality Master */}
                          <div className="col-span-3">
                            <select
                              value={row.reason_id}
                              onChange={(e) => {
                                const selectedId = e.target.value;
                                const foundIssue = qualityIssuesList.find((q) => q.id === selectedId);
                                setIqcRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? {
                                          ...r,
                                          reason_id: selectedId,
                                          reason_label: foundIssue ? foundIssue.label : '',
                                        }
                                      : r
                                  )
                                );
                              }}
                              className="w-full h-8 px-2.5 border border-slate-200 rounded bg-white text-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
                            >
                              <option value="">Select Reason...</option>
                              {qualityIssuesList.map((q) => (
                                <option key={q.id} value={q.id}>
                                  {q.label}
                                  {q.severity ? ` (${q.severity})` : ''}
                                </option>
                              ))}
                            </select>
                          </div>

                          {/* Rejected Qty + Unit */}
                          <div className="col-span-2">
                            <div className="flex items-center h-8 border border-slate-200 rounded overflow-hidden bg-slate-50/40 focus-within:ring-1 focus-within:ring-blue-600 focus-within:border-blue-600">
                              <input
                                type="number"
                                min="0"
                                max={iqcModalTxn.qty}
                                step="any"
                                placeholder="0"
                                value={row.qty}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setIqcRows((prev) =>
                                    prev.map((r, i) => (i === idx ? { ...r, qty: val } : r))
                                  );
                                }}
                                className="w-full h-full px-2.5 bg-transparent text-xs text-slate-800 focus:outline-none font-mono"
                              />
                              <span className="px-2.5 h-full flex items-center bg-slate-100 border-l border-slate-200 text-[11px] text-slate-500 font-medium">
                                {iqcModalTxn.unit || 'pc'}
                              </span>
                            </div>
                          </div>

                          {/* Row Actions: Trash & + */}
                          <div className="col-span-1 flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                if (iqcRows.length === 1) {
                                  setIqcRows([{ reason_id: '', reason_label: '', qty: '' }]);
                                } else {
                                  setIqcRows((prev) => prev.filter((_, i) => i !== idx));
                                }
                              }}
                              title="Clear / Remove row"
                              className="p-1 text-blue-700 hover:text-rose-600 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setIqcRows((prev) => [
                                  ...prev,
                                  { reason_id: '', reason_label: '', qty: '' },
                                ])
                              }
                              title="Add rejection reason row"
                              className="p-1 text-blue-700 hover:text-blue-900 transition-colors"
                            >
                              <Plus className="w-4 h-4 rounded-full border border-blue-700 p-0.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Total Items Footer inside Table */}
                    <div className="px-4 py-2 border-t border-slate-200 bg-white text-[11px] font-bold text-slate-800 flex items-center justify-between">
                      <span>Total Items : {iqcRows.length}</span>
                      <span className="font-normal text-slate-500">
                        Accepted:{' '}
                        <strong className="text-emerald-700">
                          {Math.max(
                            0,
                            Number(iqcModalTxn.qty || 0) -
                              iqcRows.reduce((s, r) => s + (parseFloat(r.qty || '0') || 0), 0)
                          )}{' '}
                          {iqcModalTxn.unit}
                        </strong>{' '}
                        | Rejected:{' '}
                        <strong className="text-rose-600">
                          {iqcRows.reduce((s, r) => s + (parseFloat(r.qty || '0') || 0), 0)}{' '}
                          {iqcModalTxn.unit}
                        </strong>
                      </span>
                    </div>
                  </div>

                  {/* Remarks collapsible */}
                  <div>
                    <button
                      type="button"
                      onClick={() => setIqcShowRemarks((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-blue-200 text-blue-700 hover:bg-blue-50 rounded text-xs font-medium transition-colors"
                    >
                      <span>Remarks:</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${iqcShowRemarks ? 'rotate-180' : ''}`}
                      />
                    </button>
                    {iqcShowRemarks && (
                      <textarea
                        rows={2}
                        value={iqcRemarks}
                        onChange={(e) => setIqcRemarks(e.target.value)}
                        placeholder="Enter inspection remarks or notes..."
                        className="mt-2 w-full p-2.5 border border-slate-200 rounded text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-600"
                      />
                    )}
                  </div>
                </>
              )}

              {/* Bottom Action Buttons */}
              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIqcModalTxn(null)}
                  className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded text-xs font-semibold transition-colors"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={submittingIqc}
                  onClick={() => handleSubmitIqc(false)}
                  className="px-5 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded text-xs font-semibold shadow-2xs transition-colors disabled:opacity-50"
                >
                  {submittingIqc ? 'Submitting...' : 'Submit'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
