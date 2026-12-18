'use client';

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useSiteContext } from '@/context/SiteContext';
import { isOtherSiteContext } from '@/lib/site-helpers';
import { useUserContext } from '@/context/UserContext';
import { downloadCsvFile } from '@/lib/csv-parser';
import {
  RefreshCw,
  Plus,
  Download,
  LayoutGrid,
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Trash2,
  CheckCircle2,
  AlertCircle,
  X,
  GripVertical,
  Check,
  Calendar,
  Building2,
  FileText,
  Clock,
  Eye,
  CheckSquare,
  PackageCheck,
  Ban,
  TrendingUp,
  Bell,
  Sliders,
  DollarSign,
  Printer,
  ChevronDown,
  Layers,
  ChevronRight,
  ChevronLeft,
  Info,
  Pencil,
  ArrowDownLeft,
  Upload,
  Mail,
  Send,
  Copy,
} from 'lucide-react';
import AddItemModal from '@/components/AddItemModal';
import { buildPoEmailDraft, extractVendorEmail } from '@/lib/po-email';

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
  site_id?: string | null;
  siteId?: string | null;
  site_name?: string | null;
  site_code?: string | null;
  is_global_site?: boolean;
  contactPerson?: string | null;
  phone?: string | null;
  email?: string | null;
  gstin?: string | null;
  pan?: string | null;
  state?: string | null;
  city?: string | null;
  address?: string | null;
  paymentTerms?: string | null;
  currency?: string;
}

interface PurchaseIndent {
  id: string;
  indentNumber?: string;
  indent_number?: string;
  requestedBy?: string;
  requested_by?: string;
  department?: string | null;
  status?: string;
  remarks?: string | null;
  notes?: string | null;
  linked_po_id?: string | null;
  linked_po_number?: string | null;
  items?: any[];
}

interface Item {
  id: string;
  item_code: string;
  name: string;
  unit: string;
  gst_rate?: number;
}

interface PurchaseOrderItem {
  id: string;
  purchaseOrderId: string;
  itemId?: string | null;
  itemCode: string;
  itemName: string;
  unit: string;
  orderedQuantity: number;
  receivedQuantity: number;
  unitPrice: number;
  discountPercent: number;
  gstRate: number;
  taxAmount: number;
  lineTotal: number;
}

interface ReceiptSchedule {
  id: string;
  lotNumber: string;
  scheduledDate: string;
  lotQuantity: number;
  receivedQuantity: number;
  status: string;
  warehouse?: { name: string } | null;
}

interface PurchaseOrder {
  id: string;
  po_number: string;
  vendor_id: string;
  vendor: Vendor;
  site_id?: string | null;
  site?: { id: string; name: string } | null;
  currency: string;
  linked_indent_id?: string | null;
  linked_indent_no?: string | null;
  issue_date: string;
  expected_delivery_date?: string | null;
  item_value: number;
  discount: number;
  tax_value: number;
  po_total: number;
  net_value: number;
  payment_terms?: string | null;
  delivery_terms?: string | null;
  status: string; // DRAFT | ISSUED | PARTIALLY_RECEIVED | RECEIVED | CANCELLED
  approved_by?: string | null;
  approved_at?: string | null;
  closed_by?: string | null;
  closed_at?: string | null;
  closed_reason?: string | null;
  notes?: string | null;
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;
  items: PurchaseOrderItem[];
  receipt_schedules?: ReceiptSchedule[];
}

interface ColumnConfig {
  key: string;
  label: string;
  visible: boolean;
  canHide?: boolean;
}

const DEFAULT_PO_COLUMNS: ColumnConfig[] = [
  { key: 'po_number', label: 'PO Number', visible: true, canHide: false },
  { key: 'vendor', label: 'Vendor', visible: true, canHide: true },
  { key: 'site', label: 'Site (Plant Unit)', visible: true, canHide: true },
  { key: 'linked_pi', label: 'Linked PI', visible: true, canHide: true },
  { key: 'currency', label: 'Currency', visible: false, canHide: true },
  { key: 'issue_date', label: 'Issue Date', visible: true, canHide: true },
  { key: 'expected_delivery_date', label: 'Expected Delivery Date', visible: true, canHide: true },
  { key: 'po_total', label: 'PO Total', visible: true, canHide: true },
  { key: 'item_value', label: 'Item Value', visible: true, canHide: true },
  { key: 'discount', label: 'Discount', visible: true, canHide: true },
  { key: 'net_value', label: 'Net Value', visible: true, canHide: true },
  { key: 'created_at', label: 'Created At', visible: true, canHide: true },
  { key: 'last_updated_at', label: 'Last Updated At', visible: true, canHide: true },
  { key: 'approved_by', label: 'Approved By', visible: true, canHide: true },
  { key: 'closed_by', label: 'Closed by', visible: true, canHide: true },
  { key: 'closed_reason', label: 'Closed Reason', visible: true, canHide: true },
  { key: 'status', label: 'Status', visible: true, canHide: true },
];

const numberToIndianWords = (amount: number): string => {
  const num = Math.round(Number(amount) || 0);
  if (num === 0) return 'Zero Rupees Only';
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const twoDigits = (n: number): string =>
    n < 20 ? ones[n] : `${tens[Math.floor(n / 10)]}${n % 10 ? ' ' + ones[n % 10] : ''}`;
  const threeDigits = (n: number): string =>
    n >= 100 ? `${ones[Math.floor(n / 100)]} Hundred${n % 100 ? ' ' + twoDigits(n % 100) : ''}` : twoDigits(n);

  const parts: string[] = [];
  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const rest = num % 1000;
  if (crore) parts.push(`${twoDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));
  return `${parts.join(' ')} Rupees Only`;
};

export default function PurchaseOrdersPage() {
  const { activeSiteId, activeSite, setActiveSiteId } = useSiteContext();
  const { currentUser, hasPermission } = useUserContext();
  const canApprovePo = hasPermission('PURCHASE_ORDERS', 'canApprovePO');
  const canWritePo = hasPermission('PURCHASE_ORDERS', 'canWrite');
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [itemLines, setItemLines] = useState<any[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [indents, setIndents] = useState<PurchaseIndent[]>([]);
  const [itemsCatalog, setItemsCatalog] = useState<Item[]>([]);
  const [sites, setSites] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  // Hierarchy check: HQ vs Sub Site / Central Store context
  const isGlobalContext = !activeSiteId || activeSiteId === 'ALL' || Boolean(activeSite?.is_global || activeSite?.isGlobal);
  const hasHqSite = sites.some((s: any) => (s.site_type || s.siteType) === 'HQ');
  const activeSiteType = (activeSite as any)?.site_type || (activeSite as any)?.siteType;
  const isHqContext = hasHqSite
    ? !activeSiteId || activeSiteId === 'ALL' || activeSiteType === 'HQ'
    : isGlobalContext;
  const isSubSiteOnly = isOtherSiteContext(activeSiteId, activeSite);
  const [hqNotifications, setHqNotifications] = useState<any[]>([]);

  const fetchHqNotifications = async () => {
    if (!isHqContext) {
      setHqNotifications([]);
      return;
    }
    try {
      const res = await fetch('/api/v1/notifications?target_role=HQ&unread_only=true');
      if (res.ok) {
        const json = await res.json();
        setHqNotifications((json.data || []).filter((n: any) => n.type === 'PO_CREATION_REQUIRED'));
      }
    } catch {
      // ignore
    }
  };

  // Main Tab: 'PO' (default) vs 'INDENTS'
  const [activeMainTab, setActiveMainTab] = useState<'PO' | 'INDENTS'>('PO');
  const [indentsList, setIndentsList] = useState<any[]>([]);
  const [indentStatusFilter, setIndentStatusFilter] = useState('ALL');
  const [indentStatusCounts, setIndentStatusCounts] = useState({
    all: 0,
    for_approval: 0,
    approved: 0,
    issued: 0,
    partially_received: 0,
    received: 0,
    rejected_withdrawn: 0,
  });
  const [viewingIndent, setViewingIndent] = useState<any | null>(null);
  const [stockDetailModalItem, setStockDetailModalItem] = useState<any | null>(null);
  const [convertingIndentId, setConvertingIndentId] = useState<string | null>(null);

  // View Mode: 'header' (default) vs 'item' (Item View toggle switch)
  const [itemViewMode, setItemViewMode] = useState(false);

  // Status Filter Pill selection
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [statusCounts, setStatusCounts] = useState({
    all: 0,
    issued: 0,
    partially_received: 0,
    received: 0,
    cancelled: 0,
  });

  // Selected row IDs for checkboxes
  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([]);

  // Sorting
  const [sortColumn, setSortColumn] = useState<string>('created_at');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  // Global search bar across Order Tracking (Indents & Purchase Orders)
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [indentSortDir, setIndentSortDir] = useState<'asc' | 'desc' | null>(null);

  // Per-column search popovers / inputs
  const [columnSearch, setColumnSearch] = useState<Record<string, string>>({});
  const [activeSearchCol, setActiveSearchCol] = useState<string | null>(null);

  // Customize Table View Drawer
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [columns, setColumns] = useState<ColumnConfig[]>(DEFAULT_PO_COLUMNS);
  const [tempColumns, setTempColumns] = useState<ColumnConfig[]>(DEFAULT_PO_COLUMNS);
  const [resizeMode, setResizeMode] = useState(false);
  const [editingColKey, setEditingColKey] = useState<string | null>(null);
  const [editingColLabel, setEditingColLabel] = useState('');

  // Table horizontal slider ref and handlers
  const tableContainerRef = useRef<HTMLDivElement | null>(null);
  const [tableScrollPos, setTableScrollPos] = useState({ left: 0, max: 0 });

  const handleTableScrollUpdate = React.useCallback(() => {
    const el = tableContainerRef.current;
    if (!el) return;
    const max = Math.max(0, Math.round(el.scrollWidth - el.clientWidth));
    const left = Math.min(max, Math.max(0, Math.round(el.scrollLeft)));
    setTableScrollPos((prev) => (prev.left === left && prev.max === max ? prev : { left, max }));
  }, []);

  const handleScrollTable = (direction: 'left' | 'right') => {
    const el = tableContainerRef.current;
    if (!el) return;
    const scrollAmount = 350;
    const max = Math.max(0, el.scrollWidth - el.clientWidth);
    const targetLeft = Math.min(
      max,
      Math.max(0, el.scrollLeft + (direction === 'left' ? -scrollAmount : scrollAmount))
    );
    el.scrollTo({
      left: targetLeft,
      behavior: 'smooth',
    });
  };

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    const el = tableContainerRef.current;
    if (!el) return;
    const max = Math.max(0, el.scrollWidth - el.clientWidth);
    if (max > 0) {
      const newLeft = Math.round((val / 100) * max);
      el.scrollLeft = newLeft;
      setTableScrollPos({ left: newLeft, max });
    }
  };

  useEffect(() => {
    const el = tableContainerRef.current;
    if (!el) return;

    const rafId = requestAnimationFrame(handleTableScrollUpdate);
    window.addEventListener('resize', handleTableScrollUpdate);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        handleTableScrollUpdate();
      });
      observer.observe(el);
      if (el.firstElementChild) {
        observer.observe(el.firstElementChild);
      }
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleTableScrollUpdate);
      observer?.disconnect();
    };
  }, [
    handleTableScrollUpdate,
    orders,
    itemLines,
    indentsList,
    activeMainTab,
    loading,
    itemViewMode,
    columns,
    indentStatusFilter,
    statusFilter,
    activeSiteId,
    resizeMode,
  ]);

  // Modals
  const [isNewPoModalOpen, setIsNewPoModalOpen] = useState(false);
  const [editingPo, setEditingPo] = useState<PurchaseOrder | null>(null);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [isAnalyticsModalOpen, setIsAnalyticsModalOpen] = useState(false);
  const [isNotificationsModalOpen, setIsNotificationsModalOpen] = useState(false);
  const [isViewDetailsOpen, setIsViewDetailsOpen] = useState(false);
  const [activeViewPo, setActiveViewPo] = useState<PurchaseOrder | null>(null);
  const [isEmailPoModalOpen, setIsEmailPoModalOpen] = useState(false);
  const [emailPoTarget, setEmailPoTarget] = useState<PurchaseOrder | null>(null);
  const [loadingEmailDraft, setLoadingEmailDraft] = useState(false);
  const [sendingPoEmail, setSendingPoEmail] = useState(false);
  const [emailPoForm, setEmailPoForm] = useState({
    to: '',
    subject: '',
    body: '',
    vendorName: '',
    vendorCode: '',
    vendorMasterEmail: '',
  });
  const [editingSpecialInstructions, setEditingSpecialInstructions] = useState(false);
  const [specialInstructionsDraft, setSpecialInstructionsDraft] = useState('');
  const [specialInstructionsMap, setSpecialInstructionsMap] = useState<Record<string, string[]>>({});

  const DEFAULT_SPECIAL_INSTRUCTIONS = [
    'The Supplier Should be ISO 9001:2015, ISO 14001:2015, ISO 45001:2018',
    'All Disputes are subjected to Dhanbad Jurisdiction.',
  ];

  const getPoSpecialInstructions = (poId: string): string[] => {
    if (specialInstructionsMap[poId]) return specialInstructionsMap[poId];
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(`mm_po_special_instructions_${poId}`);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // ignore
      }
    }
    return DEFAULT_SPECIAL_INSTRUCTIONS;
  };

  // Receive Goods (GRN) Modal
  const [isReceiveModalOpen, setIsReceiveModalOpen] = useState(false);
  const [receivingPo, setReceivingPo] = useState<PurchaseOrder | null>(null);
  const [receiveInputMap, setReceiveInputMap] = useState<Record<string, number>>({});
  const [submittingReceive, setSubmittingReceive] = useState(false);

  // Close / Cancel PO Modal
  const [isCloseModalOpen, setIsCloseModalOpen] = useState(false);
  const [closingPoId, setClosingPoId] = useState<string | null>(null);
  const [closedReasonInput, setClosedReasonInput] = useState('');
  const [submittingClose, setSubmittingClose] = useState(false);

  // New PO Form Data
  const [isAddItemModalOpen, setIsAddItemModalOpen] = useState(false);
  const [activeItemRowIdx, setActiveItemRowIdx] = useState<number | null>(null);
  const [poAddRowsCount, setPoAddRowsCount] = useState<number>(1);
  const [showDiscountInput, setShowDiscountInput] = useState(false);

  const [newPoData, setNewPoData] = useState({
    po_number: '',
    vendor_id: '',
    site_id: '',
    item_type: 'RM',
    delivery_address: '',
    currency: '',
    linked_indent_id: '',
    issue_date: '',
    expected_delivery_date: '',
    payment_terms: '',
    delivery_terms: '',
    notes: '',
    discount: '' as any,
    items: [
      {
        item_id: '',
        item_code: '',
        item_name: '',
        unit: 'Pcs',
        qty_alt: '' as any,
        ordered_quantity: '' as any,
        unit_price: '' as any,
        discount_percent: 0 as any,
        gst_rate: 18 as any,
        hsn: '',
        remarks: '',
        document: null as any,
      },
    ],
  });
  const [submittingPo, setSubmittingPo] = useState(false);

  const poComputedTotals = React.useMemo(() => {
    let subtotal = 0;
    let taxTotal = 0;
    newPoData.items.forEach((item) => {
      const q = parseFloat(item.ordered_quantity as any) || 0;
      const p = parseFloat(item.unit_price as any) || 0;
      const discPct = parseFloat(item.discount_percent as any) || 0;
      const gst = parseFloat(item.gst_rate as any) || 0;
      const base = q * p;
      const taxable = Math.max(0, base - (base * discPct) / 100);
      const tax = taxable * (gst / 100);
      subtotal += taxable;
      taxTotal += tax;
    });
    const disc = parseFloat(newPoData.discount as any) || 0;
    const total = Math.max(0, subtotal - disc + taxTotal);
    return { subtotal, taxTotal, total };
  }, [newPoData.items, newPoData.discount]);

  const fetchItemsCatalog = async () => {
    try {
      const res = await fetch('/api/v1/items?all_sites=true&page_size=5000&compact=true');
      if (res.ok) {
        const d = await res.json();
        setItemsCatalog(d.data || []);
      }
    } catch (err) {
      console.error('Error loading items catalog:', err);
    }
  };

  const handleOpenNewPoModal = () => {
    if (itemsCatalog.length === 0) {
      fetchItemsCatalog();
    }
    setEditingPo(null);
    setShowDiscountInput(false);
    const todayStr = new Date().toISOString().split('T')[0];
    const defaultSite = (activeSiteId && activeSiteId !== 'ALL') ? activeSiteId : (sites[0]?.id || '');
    setNewPoData({
      po_number: '',
      vendor_id: '',
      site_id: defaultSite,
      item_type: 'RM',
      delivery_address: '',
      currency: 'INR',
      linked_indent_id: '',
      issue_date: todayStr,
      expected_delivery_date: '',
      payment_terms: '',
      delivery_terms: '',
      notes: '',
      discount: '' as any,
      items: [
        { item_id: '', item_code: '', item_name: '', unit: 'Pcs', qty_alt: '', ordered_quantity: '' as any, unit_price: '' as any, discount_percent: 0, gst_rate: 18, hsn: '', remarks: '', document: null },
        { item_id: '', item_code: '', item_name: '', unit: 'Pcs', qty_alt: '', ordered_quantity: '' as any, unit_price: '' as any, discount_percent: 0, gst_rate: 18, hsn: '', remarks: '', document: null },
        { item_id: '', item_code: '', item_name: '', unit: 'Pcs', qty_alt: '', ordered_quantity: '' as any, unit_price: '' as any, discount_percent: 0, gst_rate: 18, hsn: '', remarks: '', document: null },
        { item_id: '', item_code: '', item_name: '', unit: 'Pcs', qty_alt: '', ordered_quantity: '' as any, unit_price: '' as any, discount_percent: 0, gst_rate: 18, hsn: '', remarks: '', document: null },
      ],
    });
    setIsNewPoModalOpen(true);
  };

  const handleOpenEditPoModal = (po: PurchaseOrder) => {
    setEditingPo(po);
    const formattedDate = (d?: string | null) => {
      if (!d) return '';
      try {
        return new Date(d).toISOString().split('T')[0];
      } catch {
        return '';
      }
    };

    setNewPoData({
      po_number: po.po_number || '',
      vendor_id: po.vendor_id || '',
      site_id: po.site_id || '',
      currency: po.currency || 'INR',
      linked_indent_id: po.linked_indent_id || '',
      issue_date: formattedDate(po.issue_date),
      expected_delivery_date: formattedDate(po.expected_delivery_date),
      payment_terms: po.payment_terms || '',
      item_type: (po as any).item_type || 'RM',
      delivery_address: (po as any).delivery_address || po.site_id || '',
      delivery_terms: po.delivery_terms || '',
      notes: po.notes || '',
      discount: po.discount || ('' as any),
      items: (po.items && po.items.length > 0)
        ? po.items.map((it: any) => ({
            item_id: it.itemId || it.item_id || '',
            item_code: it.itemCode || it.item_code || '',
            item_name: it.itemName || it.item_name || '',
            unit: it.unit || 'Pcs',
            ordered_quantity: it.orderedQuantity ?? it.ordered_quantity ?? ('' as any),
            unit_price: it.unitPrice ?? it.unit_price ?? ('' as any),
            discount_percent: it.discountPercent ?? it.discount_percent ?? 0,
            gst_rate: it.gstRate ?? it.gst_rate ?? 18,
            qty_alt: it.qty_alt ?? ('' as any),
            hsn: it.hsn || '',
            remarks: it.remarks || '',
            document: it.document || '',
          }))
        : [
            {
              item_id: '',
              item_code: '',
              item_name: '',
              unit: '',
              ordered_quantity: '' as any,
              unit_price: '' as any,
              discount_percent: '' as any,
              gst_rate: '' as any,
              qty_alt: '' as any,
              hsn: '',
              remarks: '',
              document: '',
            },
          ],
    });
    setIsNewPoModalOpen(true);
  };

  // Quick-Add Indian Vendor Modal
  const [isAddVendorModalOpen, setIsAddVendorModalOpen] = useState(false);
  const [newVendorData, setNewVendorData] = useState({
    name: '',
    code: '',
    contact_person: '',
    phone: '',
    email: '',
    gstin: '',
    pan: '',
    state: '',
    city: '',
    address: '',
    payment_terms: '',
    currency: '',
  });
  const [submittingVendor, setSubmittingVendor] = useState(false);

  const handleSaveNewVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVendorData.name.trim()) {
      showNotification('Vendor legal name is required', 'error');
      return;
    }
    if (!newVendorData.state) {
      showNotification('State is required for Indian tax compliance', 'error');
      return;
    }
    setSubmittingVendor(true);
    try {
      const res = await fetch('/api/v1/vendors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...newVendorData,
          site_id: (activeSiteId && activeSiteId !== 'ALL') ? activeSiteId : undefined,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error?.message || 'Failed to create vendor');
      }
      const created = await res.json();
      showNotification(`Vendor "${created.name}" registered successfully!`, 'success');

      // Refresh vendors list
      const siteQuery = activeSiteId && activeSiteId !== 'ALL' ? `?site_id=${activeSiteId}` : '';
      const resVendors = await fetch(`/api/v1/vendors${siteQuery}`);
      if (resVendors.ok) {
        const d = await resVendors.json();
        setVendors(d.data || []);
      }

      // Auto-select in current PO form
      setNewPoData((prev) => ({ ...prev, vendor_id: created.id }));
      setIsAddVendorModalOpen(false);

      // Reset vendor modal inputs
      setNewVendorData({
        name: '',
        code: '',
        contact_person: '',
        phone: '',
        email: '',
        gstin: '',
        pan: '',
        state: '',
        city: '',
        address: '',
        payment_terms: '',
        currency: '',
      });
    } catch (err: any) {
      showNotification(err.message || 'Error creating vendor', 'error');
    } finally {
      setSubmittingVendor(false);
    }
  };

  // Toast notification
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const showNotification = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  // Load column preferences from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('mm_po_table_columns_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setColumns(parsed);
          setTempColumns(parsed);
        }
      }
    } catch {}
  }, []);

  // Fetch initial master lists
  const fetchPrerequisites = async () => {
    try {
      const siteQuery = activeSiteId && activeSiteId !== 'ALL' ? `site_id=${activeSiteId}` : '';
      // PO is exclusively issued centrally, so vendors should always include all vendors across all sites
      const [resVendors, resIndents, resSites] = await Promise.all([
        fetch('/api/v1/vendors'),
        fetch(`/api/v1/purchase-indents${siteQuery ? `?${siteQuery}` : ''}`),
        fetch('/api/v1/sites'),
      ]);

      if (resVendors.ok) {
        const d = await resVendors.json();
        setVendors(d.data || []);
      }
      if (resIndents.ok) {
        const d = await resIndents.json();
        setIndents(d.data || []);
      }
      if (resSites.ok) {
        const d = await resSites.json();
        setSites(d.data || []);
      }
    } catch (err) {
      console.error('Error loading prerequisites:', err);
    }
  };

  // Fetch Purchase Orders
  const fetchOrders = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'ALL') {
        params.append('status', statusFilter);
      }
      if (activeSiteId && activeSiteId !== 'ALL') {
        params.append('site_id', activeSiteId);
      }
      if (itemViewMode) {
        params.append('view', 'item');
      }
      if (sortColumn) {
        params.append('sort_by', sortColumn);
        params.append('sort_dir', sortDirection);
      }

      if (debouncedSearchQuery.trim()) {
        params.append('q', debouncedSearchQuery.trim());
      }

      // Column filters
      Object.entries(columnSearch).forEach(([key, val]) => {
        if (val && val.trim()) {
          params.append(`q_${key}`, val.trim());
        }
      });

      const res = await fetch(`/api/v1/purchase-orders?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        if (itemViewMode) {
          setItemLines(json.data || []);
        } else {
          setOrders(json.data || []);
        }
        if (json.status_counts) {
          setStatusCounts(json.status_counts);
        }
      }
    } catch (err) {
      console.error('Error fetching POs:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchIndents = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (indentStatusFilter !== 'ALL') {
        params.append('status', indentStatusFilter);
      }
      if (activeSiteId && activeSiteId !== 'ALL') {
        params.append('site_id', activeSiteId);
      }
      if (debouncedSearchQuery.trim()) {
        params.append('q', debouncedSearchQuery.trim());
      }
      if (indentSortDir) {
        params.append('sort_by', 'start_date');
        params.append('sort_dir', indentSortDir);
      }
      const res = await fetch(`/api/v1/purchase-indents?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setIndentsList(json.data || []);
        if (json.status_counts) {
          setIndentStatusCounts(json.status_counts);
        }
      }
    } catch (err) {
      console.error('Error fetching indents:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItemsCatalog();
  }, []);

  useEffect(() => {
    fetchPrerequisites();
    fetchHqNotifications();
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      if (urlParams.get('tab') === 'indents') {
        setActiveMainTab('INDENTS');
      }
    }
  }, [activeSiteId, isHqContext]);

  useEffect(() => {
    if (isSubSiteOnly && activeMainTab !== 'INDENTS') {
      setActiveMainTab('INDENTS');
    }
  }, [isSubSiteOnly, activeMainTab]);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setDebouncedSearchQuery('');
      return;
    }
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (activeMainTab === 'PO' && !isSubSiteOnly) {
      fetchOrders();
    } else {
      fetchIndents();
    }
  }, [activeMainTab, isSubSiteOnly, statusFilter, itemViewMode, sortColumn, sortDirection, columnSearch, activeSiteId, indentStatusFilter, debouncedSearchQuery, indentSortDir]);

  const handleOpenEmailPoModal = async (po: PurchaseOrder) => {
    setEmailPoTarget(po);
    setIsEmailPoModalOpen(true);
    setLoadingEmailDraft(true);

    const matchedMasterVendor = vendors.find((v) => v.id === (po.vendor_id || po.vendor?.id));
    const fallbackEmail = extractVendorEmail(matchedMasterVendor?.email || (po.vendor as any)?.email);
    const fallbackDraft = buildPoEmailDraft(po as any, fallbackEmail);

    setEmailPoForm({
      to: fallbackDraft.to,
      subject: fallbackDraft.subject,
      body: fallbackDraft.text,
      vendorName: po.vendor?.name || matchedMasterVendor?.name || '',
      vendorCode: po.vendor?.code || matchedMasterVendor?.code || '',
      vendorMasterEmail: fallbackEmail,
    });

    try {
      const res = await fetch(`/api/v1/purchase-orders/${po.id}/send-email`);
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.data) {
        setEmailPoForm({
          to: json.data.to || fallbackDraft.to,
          subject: json.data.subject || fallbackDraft.subject,
          body: json.data.text || fallbackDraft.text,
          vendorName: json.data.vendor_name || fallbackDraft.vendor_name,
          vendorCode: json.data.vendor_code || fallbackDraft.vendor_code,
          vendorMasterEmail: json.data.vendor_master_email || fallbackEmail,
        });
      }
    } catch {
      // keep fallback draft populated from Vendor Master state
    } finally {
      setLoadingEmailDraft(false);
    }
  };

  const handleSendPoEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailPoTarget) return;
    setSendingPoEmail(true);
    try {
      const res = await fetch(`/api/v1/purchase-orders/${emailPoTarget.id}/send-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: emailPoForm.to,
          subject: emailPoForm.subject,
          body: emailPoForm.body,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error?.message || 'Failed to prepare PO email');
      }
      if (json.data?.mode === 'MAILTO' && json.data?.mailto_url) {
        window.location.href = json.data.mailto_url;
      }
      showNotification(json.message || `Email prepared for ${emailPoForm.to}`);
      setIsEmailPoModalOpen(false);
    } catch (err: any) {
      showNotification(err.message || 'Failed to send PO email', 'error');
    } finally {
      setSendingPoEmail(false);
    }
  };

  const handleConvertToPo = async (indentId: string) => {
    setConvertingIndentId(indentId);
    try {
      const res = await fetch(`/api/v1/purchase-indents/${indentId}/convert-to-po`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vendor_id: vendors[0]?.id,
          site_id: activeSiteId || null,
          caller_site_id: activeSiteId || null,
          created_by: currentUser?.name || 'Admin',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to convert indent');
      showNotification(data.message || 'Purchase Order generated and linked successfully!');
      fetchIndents();
      fetchOrders();
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setConvertingIndentId(null);
    }
  };

  const handleDeleteIndent = async (indentId: string, indentNo: string) => {
    if (!window.confirm(`Are you sure you want to delete Purchase Indent ${indentNo}? This action cannot be undone.`)) {
      return;
    }
    try {
      const res = await fetch(`/api/v1/purchase-indents/${indentId}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || 'Failed to delete indent');
      }
      showNotification(data.message || `Purchase Indent ${indentNo} deleted successfully`);
      if (viewingIndent?.id === indentId) {
        setViewingIndent(null);
      }
      await Promise.all([fetchIndents(), fetchPrerequisites()]);
    } catch (err: any) {
      showNotification(err.message, 'error');
    }
  };

  const handleApproveIndent = async (indentId: string) => {
    try {
      const res = await fetch(`/api/v1/purchase-indents/${indentId}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          approved_by: currentUser?.name || 'Admin',
          site_id: (activeSiteId && activeSiteId !== 'ALL') ? activeSiteId : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || 'Failed to approve indent');
      }
      showNotification(data.message || 'Purchase Indent approved by HQ! Ready for Purchase Order creation.');
      if (viewingIndent?.id === indentId) {
        setViewingIndent(null);
      }
      // Refresh indents & prerequisites in place without shifting tabs
      await Promise.all([
        fetchIndents(),
        fetchPrerequisites(),
        ...(isHqContext ? [fetchHqNotifications()] : []),
      ]);
    } catch (err: any) {
      showNotification(err.message, 'error');
    }
  };

  const handleRejectIndent = async (indentId: string) => {
    const reason = window.prompt('Enter reason for rejecting this indent:');
    if (reason === null) return;
    try {
      const res = await fetch(`/api/v1/purchase-indents/${indentId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'REJECTED_WITHDRAWN',
          remarks: reason ? `Rejected: ${reason}` : 'Rejected by HQ',
          site_id: (activeSiteId && activeSiteId !== 'ALL') ? activeSiteId : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || 'Failed to reject indent');
      }
      showNotification(data.message || 'Purchase Indent marked as Rejected / Withdrawn');
      if (viewingIndent?.id === indentId) {
        setViewingIndent((prev: any) => (prev ? { ...prev, status: 'REJECTED_WITHDRAWN' } : null));
      }
      fetchIndents();
    } catch (err: any) {
      showNotification(err.message, 'error');
    }
  };

  const handleCreatePoFromApprovedIndent = (ind: any) => {
    const newItems = (ind.items && ind.items.length > 0)
      ? ind.items.map((it: any) => ({
          item_id: it.itemId || it.item_id || '',
          item_code: it.itemCode || it.item_code || '',
          item_name: it.itemName || it.item_name || '',
          unit: it.unit || '',
          ordered_quantity: it.qtyPrimary || it.qty_primary || it.qtyAlt || it.qty_alt || ('' as any),
          unit_price: '' as any,
          discount_percent: 0,
          gst_rate: (it.gst_rate !== undefined && it.gst_rate !== null && it.gst_rate !== '') ? it.gst_rate : 18,
          qty_alt: it.qtyAlt || it.qty_alt || ('' as any),
          hsn: it.hsn || '',
          remarks: it.remarks || '',
          document: '',
        }))
      : [
          {
            item_id: '',
            item_code: '',
            item_name: '',
            unit: '',
            ordered_quantity: '' as any,
            unit_price: '' as any,
            discount_percent: 0,
            gst_rate: 18,
            qty_alt: '' as any,
            hsn: '',
            remarks: '',
            document: '',
          },
        ];

    const todayStr = new Date().toISOString().split('T')[0];
    const rawDeliveryDate = (ind as any).expected_delivery_date || (ind as any).end_date || (ind as any).required_date || (ind as any).required_by;
    const indentDeliveryDate = rawDeliveryDate ? new Date(rawDeliveryDate).toISOString().split('T')[0] : '';

    const firstCatalogItem = newItems[0]?.item_id
      ? itemsCatalog.find((it) => it.id === newItems[0].item_id)
      : undefined;
    const rawType = (firstCatalogItem as any)?.item_type || (firstCatalogItem as any)?.itemType || 'RAW_MATERIAL';
    const resolvedItemType =
      rawType === 'MANUFACTURED'
        ? 'Manufactured'
        : rawType === 'TRADING'
          ? 'Trading'
          : rawType === 'WIP'
            ? 'SFG'
            : 'RM';

    setNewPoData({
      po_number: '',
      vendor_id: '',
      site_id: ind.site_id || '',
      item_type: resolvedItemType,
      delivery_address: ind.site_id || '',
      currency: '',
      linked_indent_id: ind.id,
      issue_date: todayStr,
      expected_delivery_date: indentDeliveryDate,
      payment_terms: '',
      delivery_terms: '',
      notes: ind.remarks || ind.notes || '',
      discount: '' as any,
      items: newItems,
    });
    setIsNewPoModalOpen(true);
  };

  const handleIndentSelectionInPo = (indentId: string) => {
    const selectedIndent = indents.find((i: any) => i.id === indentId);
    if (selectedIndent) {
      const newItems = (selectedIndent.items && selectedIndent.items.length > 0)
        ? selectedIndent.items.map((it: any) => ({
            item_id: it.itemId || it.item_id || '',
            item_code: it.itemCode || it.item_code || '',
            item_name: it.itemName || it.item_name || 'Standard Item',
            unit: it.unit || 'Pcs',
            ordered_quantity: it.qtyPrimary || it.qty_primary || it.qtyAlt || it.qty_alt || ('' as any),
            unit_price: '' as any,
            discount_percent: 0,
            gst_rate: (it.gst_rate !== undefined && it.gst_rate !== null && it.gst_rate !== '') ? it.gst_rate : 18,
            qty_alt: it.qtyAlt || it.qty_alt || ('' as any),
            hsn: it.hsn || '',
            remarks: it.remarks || '',
            document: '',
          }))
        : newPoData.items;

      const rawIndentDate = (selectedIndent as any).expected_delivery_date || (selectedIndent as any).end_date || (selectedIndent as any).required_date || (selectedIndent as any).required_by;
      const indentDeliveryDate = rawIndentDate ? new Date(rawIndentDate).toISOString().split('T')[0] : '';

      setNewPoData((prev) => ({
        ...prev,
        linked_indent_id: indentId,
        expected_delivery_date: prev.expected_delivery_date || indentDeliveryDate,
        notes: selectedIndent.remarks || selectedIndent.notes || prev.notes,
        items: newItems,
      }));
    } else {
      setNewPoData((prev) => ({
        ...prev,
        linked_indent_id: '',
      }));
    }
  };

  // Sorting
  const handleSort = (key: string) => {
    if (sortColumn === key) {
      if (sortDirection === 'asc') setSortDirection('desc');
      else {
        setSortColumn('created_at');
        setSortDirection('desc');
      }
    } else {
      setSortColumn(key);
      setSortDirection('asc');
    }
  };

  const handleToggleIndentStartDateSort = () => {
    setIndentSortDir((prev) => (prev === null ? 'asc' : prev === 'asc' ? 'desc' : null));
  };

  // Customize Table View Handlers
  const handleOpenDrawer = () => {
    setTempColumns(JSON.parse(JSON.stringify(columns)));
    setEditingColKey(null);
    setIsDrawerOpen(true);
  };

  const handleApplyDrawerChanges = () => {
    setColumns(tempColumns);
    localStorage.setItem('mm_po_table_columns_v1', JSON.stringify(tempColumns));
    setIsDrawerOpen(false);
    showNotification('Table view updated');
  };

  const handleResetDrawerChanges = () => {
    setTempColumns(DEFAULT_PO_COLUMNS);
    setColumns(DEFAULT_PO_COLUMNS);
    localStorage.removeItem('mm_po_table_columns_v1');
    setIsDrawerOpen(false);
    showNotification('Table view reset to default');
  };

  const moveColumn = (index: number, direction: 'up' | 'down') => {
    const newIdx = direction === 'up' ? index - 1 : index + 1;
    if (newIdx < 0 || newIdx >= tempColumns.length) return;
    const updated = [...tempColumns];
    const [moved] = updated.splice(index, 1);
    updated.splice(newIdx, 0, moved);
    setTempColumns(updated);
  };

  const toggleColumnVisibility = (key: string) => {
    setTempColumns((prev) =>
      prev.map((c) => (c.key === key ? { ...c, visible: !c.visible } : c))
    );
  };

  const handleSaveRename = (key: string) => {
    if (!editingColLabel.trim()) return;
    setTempColumns((prev) =>
      prev.map((c) => (c.key === key ? { ...c, label: editingColLabel.trim() } : c))
    );
    setEditingColKey(null);
    setEditingColLabel('');
  };

  // Selection
  const isAllSelected = orders.length > 0 && selectedRowIds.length === orders.length;
  const handleSelectAll = () => {
    if (isAllSelected) setSelectedRowIds([]);
    else setSelectedRowIds(orders.map((o) => o.id));
  };
  const handleToggleRow = (id: string) => {
    setSelectedRowIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Currency & Date Formatting
  const formatINR = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
    }).format(amount || 0);
  };

  const formatDate = (isoStr?: string | null) => {
    if (!isoStr) return '-';
    try {
      const d = new Date(isoStr);
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      return isoStr;
    }
  };

  // Status Badge Component
  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'ISSUED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
            Issued
          </span>
        );
      case 'PARTIALLY_RECEIVED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-orange-50 text-orange-700 border border-orange-200">
            <span className="w-1.5 h-1.5 rounded-full bg-orange-500"></span>
            Partially Received
          </span>
        );
      case 'RECEIVED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
            Received
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
            Rejected / Cancelled
          </span>
        );
      case 'DRAFT':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
            Draft
          </span>
        );
    }
  };

  // Indent Status Badge Component
  const renderIndentStatusBadge = (status: string) => {
    switch (status) {
      case 'FOR_APPROVAL':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
            For Approval
          </span>
        );
      case 'APPROVED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
            Approved
          </span>
        );
      case 'ISSUED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
            Issued
          </span>
        );
      case 'PARTIALLY_RECEIVED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-orange-50 text-orange-700 border border-orange-200">
            <span className="w-1.5 h-1.5 rounded-full bg-orange-500"></span>
            Partially Received
          </span>
        );
      case 'RECEIVED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
            Received
          </span>
        );
      case 'REJECTED_WITHDRAWN':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
            Rejected / Withdrawn
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-slate-50 text-slate-600 border border-slate-200">
            {status}
          </span>
        );
    }
  };

  const handleExportIndentsCSV = () => {
    let exportIndents = indentsList;
    if (activeSiteId && activeSiteId !== 'ALL') {
      exportIndents = exportIndents.filter((i) => !i.site_id || i.site_id === activeSiteId);
    }
    if (exportIndents.length === 0) {
      showNotification('No indents to export for selected site', 'error');
      return;
    }
    const timestamp = new Date().toISOString().split('T')[0];
    const siteSuffix = activeSiteId && activeSiteId !== 'ALL' ? `_${activeSiteId}` : '';
    const headers = ['Indent No', 'Type', 'Start Date', 'End Date', 'Department', 'Sales Order', 'Status', 'Requested By', 'Linked PO', 'Items Count'];
    const rows = exportIndents.map((i) => [
      `"${i.indent_number}"`,
      `"${i.indent_type}"`,
      `"${formatDate(i.start_date)}"`,
      `"${formatDate(i.end_date)}"`,
      `"${i.department || ''}"`,
      `"${i.sales_order || ''}"`,
      `"${i.status}"`,
      `"${i.requested_by || ''}"`,
      `"${i.linked_po_number || ''}"`,
      i.items_count || 0,
    ].join(','));
    downloadCsvFile(`purchase_indents${siteSuffix}_${timestamp}.csv`, headers, rows);
    showNotification(`Exported ${exportIndents.length} purchase indents to CSV`);
  };

  // CSV Export (Real browser download)
  const handleExportCSV = () => {
    const timestamp = new Date().toISOString().split('T')[0];
    const siteSuffix = activeSiteId && activeSiteId !== 'ALL' ? `_${activeSiteId}` : '';

    if (itemViewMode) {
      if (itemLines.length === 0) {
        showNotification('No items to export for selected site', 'error');
        return;
      }
      const headers = ['PO Number', 'Vendor', 'Item Code', 'Item Name', 'Unit', 'Ordered Qty', 'Received Qty', 'Unit Price', 'GST %', 'Line Total', 'Status'];
      const rows = itemLines.map((row) => [
        `"${row.po_number}"`,
        `"${row.vendor_name}"`,
        `"${row.item_code}"`,
        `"${row.item_name}"`,
        `"${row.unit}"`,
        row.ordered_quantity,
        row.received_quantity,
        row.unit_price,
        row.gst_rate,
        row.line_total,
        `"${row.status}"`,
      ].join(','));
      downloadCsvFile(`po_items_export${siteSuffix}_${timestamp}.csv`, headers, rows);
      showNotification(`Exported ${itemLines.length} item lines to CSV`);
    } else {
      const activeCols = columns.filter((c) => c.visible);
      let exportList = selectedRowIds.length > 0 ? orders.filter((o) => selectedRowIds.includes(o.id)) : orders;
      if (activeSiteId && activeSiteId !== 'ALL') {
        exportList = exportList.filter((o) => o.site_id === activeSiteId);
      }
      if (exportList.length === 0) {
        showNotification('No orders to export for selected site', 'error');
        return;
      }
      const headers = activeCols.map((c) => `"${c.label}"`).join(',');
      const rows = exportList.map((po) => {
        return activeCols
          .map((c) => {
            let val = '';
            switch (c.key) {
              case 'po_number': val = po.po_number; break;
              case 'vendor': val = po.vendor?.name || ''; break;
              case 'currency': val = po.currency; break;
              case 'linked_pi': val = po.linked_indent_no || ''; break;
              case 'issue_date': val = formatDate(po.issue_date); break;
              case 'expected_delivery_date': val = formatDate(po.expected_delivery_date); break;
              case 'po_total': val = String(po.po_total); break;
              case 'item_value': val = String(po.item_value); break;
              case 'discount': val = String(po.discount); break;
              case 'net_value': val = String(po.net_value); break;
              case 'created_at': val = formatDate(po.created_at); break;
              case 'last_updated_at': val = formatDate(po.updated_at); break;
              case 'approved_by': val = po.approved_by || ''; break;
              case 'closed_by': val = po.closed_by || ''; break;
              case 'closed_reason': val = po.closed_reason || ''; break;
              case 'status': val = po.status; break;
              default: val = '';
            }
            return `"${val}"`;
          })
          .join(',');
      });
      const csv = 'data:text/csv;charset=utf-8,' + [headers, ...rows].join('\n');
      const link = document.createElement('a');
      link.setAttribute('href', encodeURI(csv));
      link.setAttribute('download', `purchase_orders${siteSuffix}_${timestamp}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showNotification(`Exported ${exportList.length} purchase orders to CSV`);
    }
  };

  // Workflow Handlers: Approve, Receive, Close
  const handleApprovePo = async (poId: string) => {
    try {
      const res = await fetch(`/api/v1/purchase-orders/${poId}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approved_by: currentUser?.name || 'Admin' }),
      });
      if (res.ok) {
        showNotification('Purchase order approved and issued');
        fetchOrders();
      }
    } catch (err: any) {
      showNotification(err.message, 'error');
    }
  };

  const handleOpenReceiveModal = (po: PurchaseOrder) => {
    setReceivingPo(po);
    const initialMap: Record<string, number> = {};
    po.items.forEach((item) => {
      const remaining = Math.max(0, item.orderedQuantity - item.receivedQuantity);
      initialMap[item.id] = remaining;
    });
    setReceiveInputMap(initialMap);
    setIsReceiveModalOpen(true);
  };

  const handleConfirmReceive = async () => {
    if (!receivingPo) return;
    setSubmittingReceive(true);
    try {
      const receipts = Object.entries(receiveInputMap).map(([itemId, qty]) => ({
        item_id: itemId,
        quantity_received: qty,
      }));

      const res = await fetch(`/api/v1/purchase-orders/${receivingPo.id}/receive`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ receipts, received_by: currentUser?.name || 'Admin' }),
      });

      if (res.ok) {
        showNotification('Receipt confirmed and recorded');
        setIsReceiveModalOpen(false);
        fetchOrders();
      }
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setSubmittingReceive(false);
    }
  };

  const handleOpenCloseModal = (poId: string) => {
    setClosingPoId(poId);
    setClosedReasonInput('');
    setIsCloseModalOpen(true);
  };

  const handleConfirmClose = async () => {
    if (!closingPoId || !closedReasonInput.trim()) {
      showNotification('Please enter a valid cancellation reason', 'error');
      return;
    }
    setSubmittingClose(true);
    try {
      const res = await fetch(`/api/v1/purchase-orders/${closingPoId}/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          closed_reason: closedReasonInput.trim(),
          closed_by: currentUser?.name || 'Admin',
        }),
      });
      if (res.ok) {
        showNotification('Purchase order cancelled successfully');
        setIsCloseModalOpen(false);
        fetchOrders();
      }
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setSubmittingClose(false);
    }
  };

  // Create New PO Handler
  const handleSaveNewPo = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetSiteId = (newPoData.site_id && newPoData.site_id !== 'ALL') ? newPoData.site_id : (activeSiteId && activeSiteId !== 'ALL' ? activeSiteId : null);
    if (!targetSiteId) {
      showNotification('Please select a receiving site', 'error');
      return;
    }

    if (!newPoData.vendor_id) {
      showNotification('Please select a vendor', 'error');
      return;
    }

    if (!newPoData.issue_date) {
      showNotification('Please enter an issue date', 'error');
      return;
    }

    if (!newPoData.expected_delivery_date) {
      showNotification('Please select an Expected Delivery Date', 'error');
      return;
    }

    if (new Date(newPoData.expected_delivery_date) < new Date(newPoData.issue_date)) {
      showNotification('Expected Delivery Date cannot be earlier than Issue Date', 'error');
      return;
    }

    // Filter out rows that are completely empty
    const filledItems = newPoData.items.filter(
      (itm) => itm.item_id || itm.item_code || itm.item_name || itm.ordered_quantity
    );

    if (filledItems.length === 0) {
      showNotification('Please add at least one line item', 'error');
      return;
    }

    for (const itm of filledItems) {
      if (!itm.item_id && !itm.item_name && !itm.item_code) {
        showNotification('Please select or specify an item for each line', 'error');
        return;
      }
      const qty = parseFloat(itm.ordered_quantity as any);
      if (isNaN(qty) || qty <= 0) {
        showNotification(`Please enter a valid quantity greater than 0 for ${itm.item_name || 'selected item'}`, 'error');
        return;
      }
      const price = parseFloat(itm.unit_price as any);
      if (isNaN(price) || price <= 0) {
        showNotification(`Please enter a valid unit rate (₹) greater than 0 for ${itm.item_name || 'selected item'}`, 'error');
        return;
      }
    }

    setSubmittingPo(true);
    try {
      const selectedPi = indents.find((i) => i.id === newPoData.linked_indent_id);
      const payload = {
        po_number: newPoData.po_number,
        vendor_id: newPoData.vendor_id,
        site_id: (newPoData.site_id && newPoData.site_id !== 'ALL') ? newPoData.site_id : (activeSiteId && activeSiteId !== 'ALL' ? activeSiteId : null),
        item_type: newPoData.item_type || 'RM',
        delivery_address: newPoData.delivery_address || null,
        currency: newPoData.currency,
        linked_indent_id: newPoData.linked_indent_id || null,
        linked_indent_no: selectedPi?.indentNumber || selectedPi?.indent_number || null,
        issue_date: newPoData.issue_date,
        expected_delivery_date: newPoData.expected_delivery_date || null,
        payment_terms: newPoData.payment_terms,
        delivery_terms: newPoData.delivery_terms,
        notes: newPoData.notes,
        discount: parseFloat(newPoData.discount as any) || 0,
        items: filledItems.map((it: any) => ({
          ...it,
          ordered_quantity: parseFloat(it.ordered_quantity as any) || 0,
          unit_price: parseFloat(it.unit_price as any) || 0,
          discount_percent: isNaN(parseFloat(it.discount_percent as any)) ? 0 : parseFloat(it.discount_percent as any),
          gst_rate: isNaN(parseFloat(it.gst_rate as any)) ? 18 : parseFloat(it.gst_rate as any),
        })),
        status: 'ISSUED', // Ready issued order
        created_by: currentUser?.name || 'Admin',
        updated_by: currentUser?.name || 'Admin',
      };

      if (editingPo) {
        const updatePayload = {
          item_type: newPoData.item_type || 'RM',
          delivery_address: newPoData.delivery_address || null,
          expected_delivery_date: newPoData.expected_delivery_date || null,
          payment_terms: newPoData.payment_terms,
          delivery_terms: newPoData.delivery_terms,
          notes: newPoData.notes,
          discount: parseFloat(newPoData.discount as any) || 0,
          items: filledItems.map((it: any) => ({
            ...it,
            ordered_quantity: parseFloat(it.ordered_quantity as any) || 0,
            unit_price: parseFloat(it.unit_price as any) || 0,
            discount_percent: isNaN(parseFloat(it.discount_percent as any)) ? 0 : parseFloat(it.discount_percent as any),
            gst_rate: isNaN(parseFloat(it.gst_rate as any)) ? 18 : parseFloat(it.gst_rate as any),
          })),
          updated_by: currentUser?.name || 'Admin',
        };

        const res = await fetch(`/api/v1/purchase-orders/${editingPo.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updatePayload),
        });

        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error?.message || 'Failed to update Purchase Order');
        }

        showNotification('Purchase Order updated successfully!');
        setIsNewPoModalOpen(false);
        setEditingPo(null);
        fetchOrders();
      } else {
        const res = await fetch('/api/v1/purchase-orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, caller_site_id: activeSiteId || null }),
        });

        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error?.message || 'Failed to create PO');
        }

        showNotification('Purchase Order created successfully!');
        setIsNewPoModalOpen(false);
        // Batch refresh PO list and linked indent list in parallel
        await Promise.all([fetchOrders(), fetchPrerequisites()]);
      }
    } catch (err: any) {
      showNotification(err.message, 'error');
    } finally {
      setSubmittingPo(false);
    }
  };

  const visibleColumns = columns.filter((c) => c.visible);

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

      {/* Top Header / Breadcrumbs (Exact reference: media_1789984944803.png) */}
      <div className="bg-white border-b border-slate-200 px-6 py-3 flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Left: Breadcrumbs & Reload */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setActiveMainTab('INDENTS')}
            className={`text-sm font-bold pb-1 transition-all flex items-center gap-1.5 ${
              activeMainTab === 'INDENTS'
                ? 'text-blue-700 border-b-2 border-blue-600'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>{isSubSiteOnly ? 'Purchase Indents (PI)' : 'Indents'}</span>
            {isHqContext && indentStatusCounts.for_approval > 0 && (
              <span
                className="bg-amber-500 text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full animate-pulse"
                title={`${indentStatusCounts.for_approval} indents awaiting HQ Approval`}
              >
                {indentStatusCounts.for_approval}
              </span>
            )}
          </button>
          {!isSubSiteOnly && (
            <>
              <span className="text-sm font-bold text-slate-300">|</span>
              <button
                type="button"
                onClick={() => setActiveMainTab('PO')}
                className={`text-base font-bold pb-1 transition-all flex items-center gap-1.5 ${
                  activeMainTab === 'PO'
                    ? 'text-blue-700 border-b-2 border-blue-600'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <span>Purchase Orders</span>
                {isHqContext && hqNotifications.length > 0 && (
                  <span
                    className="bg-blue-600 text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full"
                    title={`${hqNotifications.length} approved indent(s) awaiting HQ PO creation`}
                  >
                    {hqNotifications.length}
                  </span>
                )}
              </button>
            </>
          )}
          <button
            onClick={activeMainTab === 'PO' ? fetchOrders : fetchIndents}
            disabled={loading}
            title={activeMainTab === 'PO' ? 'Reload Orders' : 'Reload Indents'}
            className="p-1.5 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-full transition-colors ml-1"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {/* Site Selector Dropdown */}
          <div className="relative ml-2">
            <select
              value={activeSiteId || 'ALL'}
              onChange={(e) => setActiveSiteId(e.target.value === 'ALL' ? null : e.target.value)}
              className="h-7 pl-7 pr-6 text-xs font-semibold bg-white border border-slate-300 rounded text-slate-700 hover:border-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer appearance-none shadow-xs"
            >
              <option value="ALL">All Sites</option>
              {sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name} ({site.code})
                </option>
              ))}
            </select>
            <Building2 className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2 pointer-events-none" />
            <ChevronDown className="w-3 h-3 text-slate-400 absolute right-1.5 top-2 pointer-events-none" />
          </div>
        </div>

        {/* Right Toolbar Controls */}
        <div className="flex items-center flex-wrap gap-3 text-xs">
          {/* Global Order Tracking Search Bar (visible on all sites for PI & PO) */}
          <div className="relative w-56 lg:w-64">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setDebouncedSearchQuery(searchQuery);
                }
              }}
              placeholder={
                activeMainTab === 'INDENTS'
                  ? 'Search PI no, site, dept, item, PO...'
                  : 'Search PO no, vendor, site, item...'
              }
              aria-label="Search Order Tracking"
              className="w-full h-8 pl-7 pr-7 text-xs bg-white border border-slate-300 rounded text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 shadow-2xs"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2.5 pointer-events-none" />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setDebouncedSearchQuery('');
                }}
                title="Clear search"
                className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

        {activeMainTab === 'INDENTS' ? (
          <div className="flex items-center flex-wrap gap-3 text-xs">
            {canWritePo ? (
              <Link
                href="/indents/create"
                className="h-8 px-4 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded flex items-center gap-1.5 shadow-sm transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ CREATE INDENT</span>
              </Link>
            ) : (
              <button
                type="button"
                disabled
                title="Requires [canWrite] permission on Purchase Orders"
                className="h-8 px-4 bg-slate-200 text-slate-400 cursor-not-allowed font-semibold rounded flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ CREATE INDENT</span>
              </button>
            )}

            <button
              onClick={handleExportIndentsCSV}
              title="Export Indents to CSV"
              className="h-8 px-3 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold rounded flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Export CSV</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center flex-wrap gap-3 text-xs">
            {/* Item View Toggle Switch */}
            <div className="flex items-center gap-2 cursor-pointer select-none">
              <span className="font-semibold text-slate-700">Item View</span>
              <button
                type="button"
                onClick={() => setItemViewMode(!itemViewMode)}
                className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors duration-200 ${
                  itemViewMode ? 'bg-blue-600' : 'bg-slate-300'
                }`}
              >
                <div
                  className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-200 ${
                    itemViewMode ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* + NEW Button (Only HQ can issue Purchase Orders) */}
            {isHqContext ? (
              <button
                onClick={handleOpenNewPoModal}
                disabled={!canWritePo}
                className={`h-8 px-4 font-semibold rounded flex items-center gap-1.5 shadow-sm transition-colors ${
                  canWritePo
                    ? 'bg-[#1E293B] hover:bg-slate-800 text-white'
                    : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                }`}
                title={
                  canWritePo
                    ? 'Create and issue new Purchase Order (Global HQ Central Procurement)'
                    : 'Requires [canWrite] permission on Purchase Orders'
                }
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ NEW</span>
              </button>
            ) : (
              <span
                className="h-8 px-3 bg-slate-100 text-slate-500 rounded border border-slate-200 text-xs font-medium inline-flex items-center gap-1"
                title="Purchase Orders are exclusively issued by the Global Site (HQ)"
              >
                <span>Global PO Only</span>
              </span>
            )}

            {/* Receipt Scheduling Button (Bordered) */}
            <button
              onClick={() => setIsReceiptModalOpen(true)}
              className="h-8 px-3 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold rounded flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <span>Receipt Scheduling</span>
            </button>

            {/* Action Icons */}
            <div className="flex items-center gap-1.5 pl-1 border-l border-slate-200">
              {/* Analytics Icon */}
              <button
                onClick={() => setIsAnalyticsModalOpen(true)}
                title="PO Analytics & Spending"
                className="w-8 h-8 flex items-center justify-center text-slate-600 hover:text-blue-600 hover:bg-slate-100 rounded transition-colors"
              >
                <TrendingUp className="w-4 h-4" />
              </button>

              {/* Notifications / Overdue Icon */}
              <button
                onClick={() => setIsNotificationsModalOpen(true)}
                title="Alerts & Overdue Deliveries"
                className="w-8 h-8 flex items-center justify-center text-slate-600 hover:text-blue-600 hover:bg-slate-100 rounded transition-colors relative"
              >
                <Bell className="w-4 h-4" />
              </button>

              {/* Export CSV Icon (⬇) */}
              <button
                onClick={handleExportCSV}
                title="Export to CSV"
                className="w-8 h-8 flex items-center justify-center text-slate-600 hover:text-blue-600 hover:bg-slate-100 rounded transition-colors"
              >
                <Download className="w-4 h-4" />
              </button>

              {/* Table Customize Icon (⊞) */}
              <button
                onClick={handleOpenDrawer}
                title="Customize Table View"
                className="w-8 h-8 flex items-center justify-center text-slate-600 hover:text-blue-600 hover:bg-slate-100 rounded transition-colors"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
        </div>
      </div>

      {/* Status Filter Pills */}
      {activeMainTab === 'INDENTS' ? (
        <div className="bg-white border-b border-slate-200 px-6 py-2 flex items-center gap-2 overflow-x-auto select-none">
          <button
            onClick={() => setIndentStatusFilter('ALL')}
            className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              indentStatusFilter === 'ALL'
                ? 'bg-slate-800 text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            <span>{indentStatusCounts.all}</span>
            <span>All Active</span>
          </button>
          <button
            onClick={() => setIndentStatusFilter('FOR_APPROVAL')}
            className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              indentStatusFilter === 'FOR_APPROVAL'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-amber-50'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-amber-400"></span>
            <span>{indentStatusCounts.for_approval}</span>
            <span>{isGlobalContext ? 'Pending Global Approval' : 'Awaiting Global Approval'}</span>
          </button>
          <button
            onClick={() => setIndentStatusFilter('APPROVED')}
            className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              indentStatusFilter === 'APPROVED'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-emerald-50'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>{indentStatusCounts.approved}</span>
            <span>Approved</span>
          </button>
          <button
            onClick={() => setIndentStatusFilter('ISSUED')}
            className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              indentStatusFilter === 'ISSUED'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-blue-50'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-blue-400"></span>
            <span>{indentStatusCounts.issued}</span>
            <span>Moved to PO (Issued)</span>
          </button>
          <button
            onClick={() => setIndentStatusFilter('PARTIALLY_RECEIVED')}
            className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              indentStatusFilter === 'PARTIALLY_RECEIVED'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-orange-50'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-orange-400"></span>
            <span>{indentStatusCounts.partially_received}</span>
            <span>Partially Received</span>
          </button>
          <button
            onClick={() => setIndentStatusFilter('RECEIVED')}
            className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              indentStatusFilter === 'RECEIVED'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-emerald-50'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>{indentStatusCounts.received}</span>
            <span>Received</span>
          </button>
          <button
            onClick={() => setIndentStatusFilter('REJECTED_WITHDRAWN')}
            className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              indentStatusFilter === 'REJECTED_WITHDRAWN'
                ? 'bg-slate-700 text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-slate-400"></span>
            <span>{indentStatusCounts.rejected_withdrawn}</span>
            <span>Rejected / Withdrawn</span>
          </button>
        </div>
      ) : (
        <div className="bg-white border-b border-slate-200 px-6 py-2 flex items-center gap-2 overflow-x-auto select-none">
          {/* All Pill */}
          <button
            onClick={() => setStatusFilter('ALL')}
            className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              statusFilter === 'ALL'
                ? 'bg-slate-800 text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            <span>{statusCounts.all}</span>
            <span>All</span>
          </button>

          {/* Issued Pill (Yellow Dot) */}
          <button
            onClick={() => setStatusFilter('ISSUED')}
            className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              statusFilter === 'ISSUED'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-amber-50'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-amber-400"></span>
            <span>{statusCounts.issued}</span>
            <span>Issued</span>
          </button>

          {/* Partially Received Pill (Orange Dot) */}
          <button
            onClick={() => setStatusFilter('PARTIALLY_RECEIVED')}
            className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              statusFilter === 'PARTIALLY_RECEIVED'
                ? 'bg-orange-600 text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-orange-50'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-orange-400"></span>
            <span>{statusCounts.partially_received}</span>
            <span>Partially Received</span>
          </button>

          {/* Received Pill (Green Dot) */}
          <button
            onClick={() => setStatusFilter('RECEIVED')}
            className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              statusFilter === 'RECEIVED'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-emerald-50'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>{statusCounts.received}</span>
            <span>Received</span>
          </button>

          {/* Rejected / Cancelled Pill (Grey Dot) */}
          <button
            onClick={() => setStatusFilter('CANCELLED')}
            className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              statusFilter === 'CANCELLED'
                ? 'bg-slate-700 text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-slate-400"></span>
            <span>{statusCounts.cancelled}</span>
            <span>Rejected / Cancelled</span>
          </button>
        </div>
      )}



      {/* Horizontal Table Navigation & Slide Controller Bar */}
      <div className="mx-6 mt-3 px-4 py-2 bg-white border border-slate-200 rounded-lg shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs select-none">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-700 flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-blue-600" />
            <span>Table View Slider:</span>
          </span>
          <span className="text-[11px] text-slate-400">
            Slide horizontally to view all columns
          </span>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          {/* Scroll Left Button */}
          <button
            type="button"
            onClick={() => handleScrollTable('left')}
            disabled={tableScrollPos.max <= 0 || tableScrollPos.left <= 1}
            className="p-1 rounded bg-slate-100 hover:bg-slate-200 disabled:opacity-30 disabled:hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer disabled:cursor-default"
            title="Scroll table left"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          {/* Interactive Range Slider */}
          <div className="flex items-center gap-2 flex-1 sm:w-48">
            <input
              type="range"
              min="0"
              max="100"
              value={
                tableScrollPos.max > 0
                  ? Math.min(100, Math.max(0, Math.round((tableScrollPos.left / tableScrollPos.max) * 100)))
                  : 0
              }
              onChange={handleSliderChange}
              disabled={tableScrollPos.max <= 0}
              className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600 disabled:opacity-40 disabled:cursor-default"
              title="Slide across columns"
            />
            <span className="text-[11px] font-mono text-slate-500 w-11 text-right">
              {tableScrollPos.max > 0
                ? `${Math.min(100, Math.max(0, Math.round((tableScrollPos.left / tableScrollPos.max) * 100)))}%`
                : 'Fits'}
            </span>
          </div>

          {/* Scroll Right Button */}
          <button
            type="button"
            onClick={() => handleScrollTable('right')}
            disabled={tableScrollPos.max <= 0 || tableScrollPos.left >= tableScrollPos.max - 1}
            className="p-1 rounded bg-slate-100 hover:bg-slate-200 disabled:opacity-30 disabled:hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer disabled:cursor-default"
            title="Scroll table right"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Table Area */}
      <div
        ref={tableContainerRef}
        onScroll={handleTableScrollUpdate}
        className="flex-1 px-6 py-4 overflow-x-auto table-scrollbar"
      >
        <div className="bg-white border border-slate-200 rounded-lg shadow-sm min-w-full w-max">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center text-slate-400 gap-3">
              <RefreshCw className="w-8 h-8 animate-spin text-blue-600" />
              <span className="text-sm font-medium">
                {activeMainTab === 'INDENTS' ? 'Loading indents...' : 'Loading orders...'}
              </span>
            </div>
          ) : activeMainTab === 'INDENTS' ? (() => {
            const displayedIndents = indentSortDir
              ? [...indentsList].sort((a, b) => {
                  const ta = new Date(a.start_date || a.startDate || 0).getTime();
                  const tb = new Date(b.start_date || b.startDate || 0).getTime();
                  return indentSortDir === 'asc' ? ta - tb : tb - ta;
                })
              : indentsList;

            return displayedIndents.length === 0 ? (
              <div className="py-28 flex flex-col items-center justify-center text-center px-4">
                <div className="w-20 h-20 mb-3 flex items-center justify-center bg-slate-50 rounded-2xl border border-slate-100 shadow-inner">
                  <FileText className="w-10 h-10 text-slate-300" />
                </div>
                <h3 className="text-sm font-semibold text-slate-700">No purchase indents found</h3>
                <p className="text-xs text-slate-400 mt-1 max-w-sm">
                  {indentStatusFilter === 'ALL'
                    ? 'No purchase indents have been raised for this view yet.'
                    : 'No indents match this status filter.'}
                </p>
                <Link
                  href="/indents/create"
                  className="mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded shadow flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create Indent</span>
                </Link>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold select-none whitespace-nowrap">
                    <th className="px-3.5 py-3 border-r border-slate-200 sticky left-0 z-20 bg-slate-50 shadow-[1px_0_0_0_#e2e8f0]">Indent Number</th>
                    <th className="px-3.5 py-3 border-r border-slate-200">Site (Plant Unit)</th>
                    <th className="px-3.5 py-3 border-r border-slate-200">Linked PO</th>
                    <th className="px-3.5 py-3 border-r border-slate-200">Type</th>
                    <th className="px-3.5 py-3 border-r border-slate-200 hover:bg-slate-100 transition-colors group">
                      <button
                        type="button"
                        onClick={handleToggleIndentStartDateSort}
                        title={
                          indentSortDir === 'asc'
                            ? 'Sorted by Start Date: Oldest first (click for Newest first)'
                            : indentSortDir === 'desc'
                            ? 'Sorted by Start Date: Newest first (click to reset)'
                            : 'Sort by Start Date'
                        }
                        className="flex items-center justify-between gap-1.5 w-full text-left cursor-pointer hover:text-slate-900"
                      >
                        <span>Start Date</span>
                        {indentSortDir === 'asc' ? (
                          <ArrowUp className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        ) : indentSortDir === 'desc' ? (
                          <ArrowDown className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        ) : (
                          <ArrowUpDown className="w-3 h-3 text-slate-400 opacity-50 group-hover:opacity-100 shrink-0" />
                        )}
                      </button>
                    </th>
                    <th className="px-3.5 py-3 border-r border-slate-200">Expected Delivery Date</th>
                    <th className="px-3.5 py-3 border-r border-slate-200">Department</th>
                    <th className="px-3.5 py-3 border-r border-slate-200">Sales Order</th>
                    <th className="px-3.5 py-3 border-r border-slate-200">Requested By</th>
                    <th className="px-3.5 py-3 border-r border-slate-200 text-center">Items</th>
                    <th className="px-3.5 py-3 border-r border-slate-200 text-center">Status</th>
                    <th className="px-3.5 py-3 text-center sticky right-0 z-20 bg-slate-50 shadow-[-1px_0_0_0_#e2e8f0]">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {displayedIndents.map((ind) => {
                    const canCreatePo = isHqContext;

                    return (
                    <tr key={ind.id} className="hover:bg-blue-50/40 transition-colors">
                      <td className="px-3.5 py-2.5 font-bold text-blue-600 border-r border-slate-100 font-mono sticky left-0 z-10 bg-white shadow-[1px_0_0_0_#f1f5f9]">
                        {ind.indent_number}
                      </td>
                      <td className="px-3.5 py-2.5 border-r border-slate-100">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-slate-900 text-xs">
                            {ind.site_name || ind.site?.name || 'Unassigned Site'}
                          </span>
                          {ind.site_code && (
                            <span className="font-mono text-[10px] font-bold px-1 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                              {ind.site_code}
                            </span>
                          )}
                          {Boolean(ind.is_global_site || ind.site?.isGlobal) ? (
                            <span className="text-[9px] px-1 py-0.2 rounded bg-amber-100 text-amber-800 font-bold border border-amber-300">
                              HQ
                            </span>
                          ) : (
                            <span className="text-[9px] px-1 py-0.2 rounded bg-blue-50 text-blue-700 font-medium border border-blue-200">
                              Sub Site
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 border-r border-slate-100">
                        {ind.linked_po_number ? (
                          <span className="font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 font-semibold">
                            {ind.linked_po_number}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">Not Linked</span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 border-r border-slate-100 font-medium">
                        {ind.indent_type}
                      </td>
                      <td className="px-3.5 py-2.5 border-r border-slate-100 text-slate-500 font-mono">
                        {formatDate(ind.start_date)}
                      </td>
                      <td className="px-3.5 py-2.5 border-r border-slate-100 text-slate-500 font-mono">
                        {formatDate(ind.end_date) || '-'}
                      </td>
                      <td className="px-3.5 py-2.5 border-r border-slate-100">
                        {ind.department || 'Production'}
                      </td>
                      <td className="px-3.5 py-2.5 border-r border-slate-100 font-mono">
                        {ind.sales_order || '-'}
                      </td>
                      <td className="px-3.5 py-2.5 border-r border-slate-100">
                        {ind.requested_by}
                      </td>
                      <td className="px-3.5 py-2.5 text-center border-r border-slate-100">
                        <div className="flex flex-col items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingIndent(ind)}
                            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded text-[11px] inline-flex items-center gap-1 transition-colors"
                          >
                            <Eye className="w-3 h-3 text-slate-500" />
                            <span>{ind.items_count || ind.items?.length || 0} items</span>
                          </button>
                          {isGlobalContext && ind.items && ind.items.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setViewingIndent(ind);
                              }}
                              className="text-[10px] text-blue-600 hover:text-blue-800 font-medium inline-flex items-center gap-0.5"
                              title="Inspect site-wise available stock for items in this indent"
                            >
                              <Layers className="w-2.5 h-2.5" />
                              <span>Check Stock</span>
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 text-center border-r border-slate-100">
                        {renderIndentStatusBadge(ind.status)}
                      </td>
                      <td className="px-3.5 py-2.5 text-center sticky right-0 z-10 bg-white shadow-[-1px_0_0_0_#f1f5f9]">
                        <div className="flex items-center justify-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setViewingIndent(ind)}
                            title="View Indent Details"
                            className="px-2 py-1 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded border border-slate-200 text-xs font-semibold flex items-center gap-1 transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View</span>
                          </button>
                          {ind.status === 'FOR_APPROVAL' && (
                            isHqContext ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleApproveIndent(ind.id)}
                                  title="Approve this Indent"
                                  className="px-2.5 py-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white rounded border border-emerald-300 text-xs font-semibold flex items-center gap-1 transition-all"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Approve</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRejectIndent(ind.id)}
                                  title="Reject this Indent"
                                  className="px-2 py-1 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white rounded border border-rose-300 text-xs font-semibold flex items-center gap-1 transition-all"
                                >
                                  <X className="w-3.5 h-3.5" />
                                  <span>Reject</span>
                                </button>
                              </div>
                            ) : (
                              <span
                                className="px-2 py-1 bg-amber-50 text-amber-700 rounded border border-amber-200 text-[11px] font-medium"
                                title="Only HQ can approve or reject Purchase Indents"
                              >
                                Awaiting HQ Approval
                              </span>
                            )
                          )}
                          {!ind.linked_po_id && ind.status === 'APPROVED' && (
                            canCreatePo ? (
                              <button
                                type="button"
                                onClick={() => handleCreatePoFromApprovedIndent(ind)}
                                disabled={convertingIndentId === ind.id}
                                title="Generate Purchase Order from this Indent"
                                className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded text-xs font-semibold flex items-center gap-1 shadow-xs transition-colors"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>Create PO</span>
                              </button>
                            ) : (
                              <span
                                className="px-2 py-1 bg-slate-100 text-slate-500 rounded border border-slate-200 text-[11px] font-medium inline-flex items-center gap-1"
                                title="Approved Indents are routed to HQ to issue Purchase Orders"
                              >
                                <span>Awaiting HQ PO</span>
                              </span>
                            )
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteIndent(ind.id, ind.indent_number || ind.indentNumber)}
                            title="Delete this Indent"
                            className="px-2 py-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded border border-slate-200 text-xs font-semibold flex items-center gap-1 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            );
          })() : !itemViewMode && orders.length === 0 ? (
            /* Reference Pixel-Perfect Empty State */
            <div className="py-28 flex flex-col items-center justify-center text-center px-4">
              <div className="w-20 h-20 mb-3 flex items-center justify-center bg-slate-50 rounded-2xl border border-slate-100 shadow-inner">
                <svg
                  className="w-12 h-12 text-slate-300"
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
              <h3 className="text-sm font-semibold text-slate-700">No data</h3>
              <p className="text-xs text-slate-400 mt-1 max-w-sm">
                No purchase orders found matching this filter. You can create a new purchase order.
              </p>
              <button
                onClick={handleOpenNewPoModal}
                className="mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded shadow flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Create Purchase Order</span>
              </button>
            </div>
          ) : itemViewMode && itemLines.length === 0 ? (
            /* Item View Empty State */
            <div className="py-28 flex flex-col items-center justify-center text-center px-4">
              <h3 className="text-sm font-semibold text-slate-700">No data</h3>
              <p className="text-xs text-slate-400 mt-1">No item lines found in current view.</p>
            </div>
          ) : itemViewMode ? (
            /* ITEM VIEW TABLE (Flattened line items) */
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold select-none whitespace-nowrap">
                  <th className="px-3.5 py-3 border-r border-slate-200">PO Number</th>
                  <th className="px-3.5 py-3 border-r border-slate-200">Vendor</th>
                  <th className="px-3.5 py-3 border-r border-slate-200">Item Details</th>
                  <th className="px-3.5 py-3 border-r border-slate-200 text-right">Ordered Qty</th>
                  <th className="px-3.5 py-3 border-r border-slate-200 text-right">Received Qty</th>
                  <th className="px-3.5 py-3 border-r border-slate-200 text-right">Unit Price</th>
                  <th className="px-3.5 py-3 border-r border-slate-200 text-right">GST %</th>
                  <th className="px-3.5 py-3 border-r border-slate-200 text-right">Line Total</th>
                  <th className="px-3.5 py-3 border-r border-slate-200">Expected Delivery</th>
                  <th className="px-3.5 py-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {itemLines.map((row) => (
                  <tr key={row.id} className="hover:bg-blue-50/40 transition-colors">
                    <td className="px-3.5 py-2.5 font-semibold text-blue-600 border-r border-slate-100 font-mono">
                      {row.po_number}
                    </td>
                    <td className="px-3.5 py-2.5 border-r border-slate-100 font-medium">
                      {row.vendor_name}
                    </td>
                    <td className="px-3.5 py-2.5 border-r border-slate-100">
                      <div className="font-semibold text-slate-800">{row.item_name}</div>
                      <div className="text-[11px] text-slate-400 font-mono">{row.item_code}</div>
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-medium border-r border-slate-100">
                      {row.ordered_quantity} {row.unit}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-semibold border-r border-slate-100">
                      <span className={row.received_quantity >= row.ordered_quantity ? 'text-emerald-600' : 'text-slate-700'}>
                        {row.received_quantity} {row.unit}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono border-r border-slate-100">
                      {formatINR(row.unit_price)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right border-r border-slate-100">{row.gst_rate}%</td>
                    <td className="px-3.5 py-2.5 text-right font-bold text-slate-800 font-mono border-r border-slate-100">
                      {formatINR(row.line_total)}
                    </td>
                    <td className="px-3.5 py-2.5 border-r border-slate-100">{formatDate(row.expected_delivery_date)}</td>
                    <td className="px-3.5 py-2.5 text-center">{renderStatusBadge(row.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            /* HEADER VIEW TABLE (Reference: media_1789984944803.png) */
            <table className={`w-full text-left border-collapse text-xs ${resizeMode ? 'table-fixed' : ''}`}>
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold select-none whitespace-nowrap">
                  {/* Checkbox (Sticky Left) */}
                  <th className="w-10 px-3 py-3 text-center border-r border-slate-200 sticky left-0 z-20 bg-slate-50 shadow-[1px_0_0_0_#e2e8f0]">
                    <input
                      type="checkbox"
                      checked={isAllSelected}
                      onChange={handleSelectAll}
                      className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                  </th>

                  {/* Dynamic Visible Columns */}
                  {visibleColumns.map((col) => (
                    <th
                      key={col.key}
                      className="px-3.5 py-3 border-r border-slate-200 hover:bg-slate-100 transition-colors group"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          onClick={() => handleSort(col.key)}
                          className="cursor-pointer truncate hover:text-slate-900"
                        >
                          {col.label}
                        </span>
                        <div className="flex items-center gap-1 text-slate-400">
                          {/* Sort Icon */}
                          <button onClick={() => handleSort(col.key)} title="Sort">
                            {sortColumn === col.key ? (
                              sortDirection === 'asc' ? (
                                <ArrowUp className="w-3.5 h-3.5 text-blue-600" />
                              ) : (
                                <ArrowDown className="w-3.5 h-3.5 text-blue-600" />
                              )
                            ) : (
                              <ArrowUpDown className="w-3 h-3 opacity-40 group-hover:opacity-100" />
                            )}
                          </button>

                          {/* Column Search Icon */}
                          {['po_number', 'vendor', 'issue_date', 'expected_delivery_date', 'created_at', 'last_updated_at', 'closed_by', 'closed_reason', 'status'].includes(col.key) && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveSearchCol(activeSearchCol === col.key ? null : col.key);
                              }}
                              title={`Search ${col.label}`}
                              className="hover:text-blue-600"
                            >
                              <Search className="w-3 h-3 opacity-40 group-hover:opacity-100" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Inline Column Search Popup */}
                      {activeSearchCol === col.key && (
                        <div className="mt-1.5" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="text"
                            placeholder={`Filter ${col.label}...`}
                            value={columnSearch[col.key] || ''}
                            onChange={(e) =>
                              setColumnSearch({ ...columnSearch, [col.key]: e.target.value })
                            }
                            className="w-full h-6 px-1.5 text-[11px] border border-blue-400 rounded bg-white font-normal text-slate-800 focus:outline-none"
                            autoFocus
                          />
                        </div>
                      )}
                    </th>
                  ))}

                  {/* Actions Column (Sticky Right) */}
                  <th className="w-28 px-3 py-3 text-center text-slate-600 sticky right-0 z-20 bg-slate-50 shadow-[-1px_0_0_0_#e2e8f0]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {orders.map((po) => {
                  const isSelected = selectedRowIds.includes(po.id);
                  return (
                    <tr
                      key={po.id}
                      className={`hover:bg-blue-50/40 transition-colors ${
                        isSelected ? 'bg-blue-50/70' : ''
                      }`}
                    >
                      {/* Checkbox (Sticky Left) */}
                      <td className={`px-3 py-2.5 text-center border-r border-slate-100 sticky left-0 z-10 ${isSelected ? 'bg-blue-50' : 'bg-white'} shadow-[1px_0_0_0_#f1f5f9]`}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleRow(po.id)}
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </td>

                      {/* Columns */}
                      {visibleColumns.map((col) => {
                        return (
                          <td key={col.key} className="px-3.5 py-2.5 border-r border-slate-100">
                            {col.key === 'po_number' && (
                              <button
                                onClick={() => {
                                  setActiveViewPo(po);
                                  setIsViewDetailsOpen(true);
                                }}
                                className="font-mono font-bold text-blue-600 hover:underline cursor-pointer"
                              >
                                {po.po_number}
                              </button>
                            )}
                            {col.key === 'vendor' && (
                              <div>
                                <span className="font-medium text-slate-800">{po.vendor?.name || '-'}</span>
                                <span className="text-[11px] text-slate-400 block font-mono">
                                  {po.vendor?.code}
                                </span>
                              </div>
                            )}
                            {col.key === 'site' && (
                              <div>
                                <span className="font-semibold text-slate-800 text-xs">
                                  {po.site?.name || 'Central / Global HQ'}
                                </span>
                              </div>
                            )}
                            {col.key === 'currency' && <span className="font-medium">{po.currency}</span>}
                            {col.key === 'linked_pi' && (
                              <span className="font-mono text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200 text-xs font-semibold">
                                {po.linked_indent_no || '-'}
                              </span>
                            )}
                            {col.key === 'issue_date' && <span>{formatDate(po.issue_date)}</span>}
                            {col.key === 'expected_delivery_date' && (
                              <span className="font-medium text-slate-800">
                                {formatDate(po.expected_delivery_date)}
                              </span>
                            )}
                            {col.key === 'po_total' && (
                              <span className="font-mono font-bold text-slate-900">
                                {formatINR(po.po_total)}
                              </span>
                            )}
                            {col.key === 'item_value' && (
                              <span className="font-mono text-slate-700">{formatINR(po.item_value)}</span>
                            )}
                            {col.key === 'discount' && (
                              <span className="font-mono text-slate-600">{formatINR(po.discount)}</span>
                            )}
                            {col.key === 'net_value' && (
                              <span className="font-mono font-semibold text-slate-800">
                                {formatINR(po.net_value)}
                              </span>
                            )}
                            {col.key === 'created_at' && (
                              <div>
                                <div>{formatDate(po.created_at)}</div>
                                <div className="text-[10px] text-slate-400">by {po.created_by || currentUser?.name || 'Admin'}</div>
                              </div>
                            )}
                            {col.key === 'last_updated_at' && (
                              <div>
                                <div>{formatDate(po.updated_at)}</div>
                                <div className="text-[10px] text-slate-400">by {po.updated_by || currentUser?.name || 'Admin'}</div>
                              </div>
                            )}
                            {col.key === 'approved_by' && (
                              <span className="text-slate-700">{po.approved_by || '-'}</span>
                            )}
                            {col.key === 'closed_by' && (
                              <span className="text-slate-700">{po.closed_by || '-'}</span>
                            )}
                            {col.key === 'closed_reason' && (
                              <span className="text-slate-500 italic max-w-[140px] truncate block" title={po.closed_reason || ''}>
                                {po.closed_reason || '-'}
                              </span>
                            )}
                            {col.key === 'status' && renderStatusBadge(po.status)}
                          </td>
                        );
                      })}

                      {/* Row Actions (Sticky Right) */}
                      <td className={`px-2 py-2.5 text-center sticky right-0 z-10 ${isSelected ? 'bg-blue-50' : 'bg-white'} shadow-[-1px_0_0_0_#f1f5f9]`}>
                        <div className="flex items-center justify-center gap-1.5">
                          {/* View Details */}
                          <button
                            onClick={() => {
                              setActiveViewPo(po);
                              setIsViewDetailsOpen(true);
                            }}
                            title="View PO Details"
                            className="p-1 rounded text-slate-500 hover:text-blue-600 hover:bg-blue-50 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {/* Email PO to Vendor */}
                          <button
                            type="button"
                            onClick={() => handleOpenEmailPoModal(po)}
                            title={
                              extractVendorEmail((po.vendor as any)?.email)
                                ? `Send PO via Email to ${extractVendorEmail((po.vendor as any)?.email)}`
                                : 'Send PO via Email (Vendor Master)'
                            }
                            className="p-1 rounded text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                          >
                            <Mail className="w-3.5 h-3.5" />
                          </button>

                          {/* Inward Request (Open Inward Request Page with Associated PO) */}
                          <Link
                            href={`/inventory/transactions?action=inward&po_id=${po.id}`}
                            title={`Inward: Create Inward Request for ${po.po_number}`}
                            className="p-1 rounded text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 transition-colors flex items-center justify-center cursor-pointer group"
                          >
                            <ArrowDownLeft className="w-3.5 h-3.5 stroke-[2.5] group-hover:scale-110 transition-transform" />
                          </Link>

                          {/* Edit PO (Editable ONLY in Global Site) */}
                          {isGlobalContext && po.status !== 'CANCELLED' && (
                            <button
                              onClick={() => handleOpenEditPoModal(po)}
                              title="Edit Purchase Order (Global HQ Central Authority)"
                              className="p-1 rounded text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Approve (If Draft) */}
                          {po.status === 'DRAFT' && (
                            <button
                              disabled={!canApprovePo}
                              onClick={() => handleApprovePo(po.id)}
                              title={canApprovePo ? 'Approve and Issue PO' : 'Requires [canApprovePO] responsibility'}
                              className="p-1 rounded text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <CheckSquare className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Receive Goods (If Issued or Partially Received) */}
                          {['ISSUED', 'PARTIALLY_RECEIVED'].includes(po.status) && (
                            <button
                              onClick={() => handleOpenReceiveModal(po)}
                              title="Record Goods Receipt (GRN)"
                              className="p-1 rounded text-slate-500 hover:text-amber-600 hover:bg-amber-50"
                            >
                              <PackageCheck className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Close / Cancel (If not cancelled or received) */}
                          {po.status !== 'CANCELLED' && po.status !== 'RECEIVED' && (
                            <button
                              onClick={() => handleOpenCloseModal(po.id)}
                              title="Close / Cancel PO"
                              className="p-1 rounded text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* CUSTOMIZE TABLE VIEW SIDE DRAWER (Reference: media_1789984923551.png)     */}
      {/* ========================================================================= */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px] transition-opacity"
            onClick={() => setIsDrawerOpen(false)}
          />
          <div className="relative w-full max-w-md bg-white shadow-2xl flex flex-col h-full z-10 animate-in slide-in-from-right duration-200">
            {/* Header */}
            <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">Customize Table View</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Rearrange and toggle columns to focus on what matters
                </p>
              </div>
              <button
                onClick={() => setIsDrawerOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto px-6 py-3 divide-y divide-slate-100">
              {tempColumns.map((col, idx) => (
                <div
                  key={col.key}
                  className="py-3 flex items-center justify-between gap-3 group hover:bg-slate-50/80 px-2 rounded transition-colors"
                >
                  <div className="flex items-center gap-1.5 text-slate-400">
                    <GripVertical className="w-4 h-4 cursor-grab text-slate-300 group-hover:text-slate-400" />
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

                  <div className="flex-1 flex items-center gap-2">
                    {editingColKey === col.key ? (
                      <div className="flex items-center gap-1.5 flex-1">
                        <input
                          type="text"
                          value={editingColLabel}
                          onChange={(e) => setEditingColLabel(e.target.value)}
                          className="h-7 text-xs px-2 border border-blue-400 rounded w-full focus:outline-none"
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
                          <Sliders className="w-3.5 h-3.5" />
                        </button>
                        <span className={`text-xs font-medium ${col.visible ? 'text-slate-800' : 'text-slate-400'}`}>
                          {col.label}
                        </span>
                      </>
                    )}
                  </div>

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

            {/* Footer */}
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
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
                <button
                  type="button"
                  onClick={handleResetDrawerChanges}
                  className="px-3.5 py-2 text-xs font-semibold text-rose-600 border border-rose-300 rounded hover:bg-rose-50"
                >
                  Reset Changes
                </button>
                <button
                  type="button"
                  onClick={handleApplyDrawerChanges}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F172A] hover:bg-slate-800 rounded shadow"
                >
                  Apply Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* NEW PURCHASE ORDER MODAL                                                  */}
      {/* ========================================================================= */}
      {/* ========================================================================= */}
      {/* NEW PURCHASE ORDER - FULL VIEW MATCHING SPEC                               */}
      {/* ========================================================================= */}
      {isNewPoModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-50 flex flex-col animate-in fade-in duration-150">
          {/* Top Navigation Bar */}
          <div className="bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between shadow-xs sticky top-0 z-20">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setIsNewPoModalOpen(false);
                  setEditingPo(null);
                }}
                className="inline-flex items-center gap-1.5 text-slate-700 hover:text-slate-900 font-semibold text-sm transition-colors"
              >
                <ChevronLeft className="w-5 h-5 text-slate-500" />
                <span className="text-base text-slate-800 font-bold">
                  {editingPo ? `Edit PO (${editingPo.po_number})` : 'Add New PO'}
                </span>
              </button>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowDiscountInput(!showDiscountInput)}
                className="px-3.5 py-1.5 border border-slate-300 rounded text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 shadow-2xs"
              >
                <Plus className="w-3.5 h-3.5 text-blue-600" />
                <span>{showDiscountInput ? 'Hide Discount' : 'Add Discount'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsNewPoModalOpen(false);
                  setEditingPo(null);
                }}
                className="px-4 py-1.5 bg-[#0C38A8] hover:bg-blue-800 text-white rounded text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors"
              >
                View PO in List
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsNewPoModalOpen(false);
                  setEditingPo(null);
                }}
                title="Close"
                className="px-3 py-1.5 border border-slate-300 text-slate-600 hover:bg-slate-100 hover:text-slate-900 rounded text-xs font-semibold flex items-center gap-1 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                <span>Close</span>
              </button>
            </div>
          </div>

          <form onSubmit={handleSaveNewPo} className="flex-1 flex flex-col p-6 max-w-[1600px] w-full mx-auto space-y-6">
            {/* Top Form Controls: 6 columns matching Image 1 */}
            <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-2xs">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4">
                {/* 1. Item Type */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Item Type
                  </label>
                  {newPoData.linked_indent_id ? (
                    <input
                      type="text"
                      readOnly
                      value={newPoData.item_type || 'RM'}
                      className="w-full h-9 px-2.5 border border-slate-200 rounded text-xs font-semibold bg-slate-50 text-slate-700 cursor-not-allowed"
                    />
                  ) : (
                    <select
                      value={newPoData.item_type || 'RM'}
                      onChange={(e) => setNewPoData({ ...newPoData, item_type: e.target.value })}
                      className="w-full h-9 px-2.5 border border-slate-300 rounded text-xs font-medium focus:ring-1 focus:ring-blue-500 bg-white"
                    >
                      <option value="RM">RM</option>
                      <option value="Consumables">Consumables</option>
                      <option value="Manufactured">Manufactured</option>
                      <option value="Trading">Trading</option>
                      <option value="Service">Service</option>
                    </select>
                  )}
                </div>

                {/* 2. Vendor * with + Add button */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-slate-700">
                      Vendor <span className="text-rose-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsAddVendorModalOpen(true)}
                      className="text-[11px] text-blue-600 hover:text-blue-800 font-bold flex items-center gap-0.5"
                    >
                      <Plus className="w-3 h-3" /> Add
                    </button>
                  </div>
                  <select
                    required
                    value={newPoData.vendor_id}
                    onChange={(e) => {
                      const selId = e.target.value;
                      const sel = vendors.find((v) => v.id === selId);
                      setNewPoData({
                        ...newPoData,
                        vendor_id: selId,
                        ...(sel?.paymentTerms ? { payment_terms: sel.paymentTerms } : {}),
                      });
                    }}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 bg-white"
                  >
                    <option value="">Select Vendor</option>
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.code})
                      </option>
                    ))}
                  </select>
                </div>

                {/* 3. Issue Date * */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Issue Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={newPoData.issue_date}
                    onChange={(e) => setNewPoData({ ...newPoData, issue_date: e.target.value })}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 bg-white"
                  />
                </div>

                {/* 4. Expected Delivery Date * */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Expected Delivery Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={newPoData.expected_delivery_date}
                    onChange={(e) => setNewPoData({ ...newPoData, expected_delivery_date: e.target.value })}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 bg-white"
                  />
                </div>

                {/* 5. PO Remark */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    PO Remark
                  </label>
                  <input
                    type="text"
                    placeholder="Enter remark"
                    value={newPoData.notes || ''}
                    onChange={(e) => setNewPoData({ ...newPoData, notes: e.target.value })}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 bg-white"
                  />
                </div>

                {/* 6. Delivery Address */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Delivery Address
                  </label>
                  <select
                    value={newPoData.delivery_address || newPoData.site_id || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewPoData({ ...newPoData, delivery_address: val, site_id: val });
                    }}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 bg-white"
                  >
                    <option value="">Select address / plant</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Linked Indent & Optional Global Discount */}
              <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-600">Link Approved Indent:</span>
                  <select
                    value={newPoData.linked_indent_id}
                    onChange={(e) => handleIndentSelectionInPo(e.target.value)}
                    className="h-8 px-2 border border-slate-300 rounded text-xs bg-white min-w-[220px]"
                  >
                    <option value="">None (Direct PO)</option>
                    {indents.map((i: any) => {
                      const no = i.indent_number || i.indentNumber;
                      const isAppr = i.status === 'APPROVED';
                      return (
                        <option key={i.id} value={i.id}>
                          {isAppr ? '✓ [APPROVED] ' : `[${i.status}] `}
                          {no} - {i.department || 'Production'}
                        </option>
                      );
                    })}
                  </select>
                  {newPoData.linked_indent_id && (
                    <span className="text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      Imported from Indent
                    </span>
                  )}
                </div>

                {showDiscountInput && (
                  <div className="flex items-center gap-2 bg-blue-50/60 p-2 rounded border border-blue-100">
                    <span className="text-xs font-bold text-blue-900">PO Discount (%):</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      placeholder="0.00"
                      className="w-20 h-7 px-2 border border-blue-300 rounded text-xs font-mono text-right bg-white"
                      onChange={(e) => {
                        const disc = parseFloat(e.target.value) || 0;
                        const updated = newPoData.items.map((it) => ({
                          ...it,
                          discount_percent: disc as any,
                        }));
                        setNewPoData({ ...newPoData, items: updated });
                      }}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Line Items Table: 10 Columns Matching Image 1 */}
            <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden flex flex-col">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#E9EEF7] text-slate-800 font-bold border-b border-slate-300">
                      <th className={`py-2.5 px-2.5 ${newPoData.linked_indent_id ? 'whitespace-nowrap' : 'w-[240px]'}`}>
                        Item Code <span className="text-rose-500">*</span>
                      </th>
                      <th className="py-2.5 px-2.5 min-w-[150px]">Item Name</th>
                      <th className="py-2.5 px-2.5 w-24 whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          <span>Qty (Alt)</span>
                          <Info className="w-3.5 h-3.5 text-slate-400" />
                        </div>
                      </th>
                      <th className="py-2.5 px-2.5 w-28 whitespace-nowrap">Quantity</th>
                      <th className="py-2.5 px-2.5 w-28 whitespace-nowrap">Price / Unit</th>
                      <th className="py-2.5 px-2.5 w-24 whitespace-nowrap">Discount (%)</th>
                      <th className="py-2.5 px-2.5 w-28 whitespace-nowrap">Total Price</th>
                      <th className="py-2.5 px-2.5 w-20 whitespace-nowrap">GST (%)</th>
                      <th className="py-2.5 px-2.5 w-24 whitespace-nowrap">HSN</th>
                      <th className="py-2.5 px-2.5 min-w-[120px]">Remarks</th>
                      <th className="py-2.5 px-2.5 w-28 text-center whitespace-nowrap">Document</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {newPoData.items.map((line, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                        {/* 1. Item Code: Fixed read-only when imported from PI; dropdown otherwise */}
                        <td className="py-2 px-2.5 align-top">
                          {newPoData.linked_indent_id ? (
                            <input
                              type="text"
                              readOnly
                              size={Math.max((line.item_code || '').length + 2, 10)}
                              value={line.item_code || '-'}
                              className="h-8 px-2.5 border border-slate-200 rounded text-xs font-mono font-semibold bg-slate-50 text-slate-800 cursor-not-allowed"
                            />
                          ) : (
                            <div className="space-y-1">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-semibold text-slate-500">
                                  {line.item_code ? line.item_code : 'Select Item'}
                                </span>
                              </div>
                              <select
                                value={line.item_id || ''}
                                onChange={(e) => {
                                  const found = itemsCatalog.find((it) => it.id === e.target.value);
                                  const updated = [...newPoData.items];
                                  if (found) {
                                    updated[idx].item_id = found.id;
                                    updated[idx].item_code = found.item_code;
                                    updated[idx].item_name = found.name;
                                    updated[idx].unit = found.unit || '';
                                    updated[idx].gst_rate = found.gst_rate ?? ('' as any);
                                    updated[idx].hsn = (found as any)?.hsn_sac || (found as any)?.hsn || '';
                                  } else {
                                    updated[idx].item_id = '';
                                    updated[idx].item_code = '';
                                    updated[idx].item_name = '';
                                    updated[idx].unit = '';
                                    updated[idx].hsn = '';
                                  }
                                  setNewPoData({ ...newPoData, items: updated });
                                }}
                                className="w-full h-8 px-2 border border-slate-300 rounded text-xs bg-white focus:ring-1 focus:ring-blue-500"
                              >
                                <option value="">Select Item</option>
                                {itemsCatalog.map((it) => (
                                  <option key={it.id} value={it.id}>
                                    {it.item_code} - {it.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                        </td>

                        {/* 2. Item Name (Read-only auto-fill) */}
                        <td className="py-2 px-2.5 align-top">
                          <input
                            type="text"
                            readOnly
                            placeholder="-"
                            title={line.item_name || ''}
                            size={Math.min(Math.max((line.item_name || '').length + 2, 16), 36)}
                            value={line.item_name || ''}
                            className="w-full h-8 px-2 border border-slate-200 rounded text-xs bg-slate-50 text-slate-700"
                          />
                        </td>

                        {/* 3. Quantity (Alt) */}
                        <td className="py-2 px-3 align-top">
                          <input
                            type="number"
                            step="0.01"
                            placeholder="0"
                            value={line.qty_alt ?? ''}
                            onChange={(e) => {
                              const updated = [...newPoData.items];
                              updated[idx].qty_alt = e.target.value === '' ? ('' as any) : parseFloat(e.target.value);
                              setNewPoData({ ...newPoData, items: updated });
                            }}
                            className="w-full h-8 px-2 border border-slate-300 rounded text-xs font-mono text-right"
                          />
                        </td>

                        {/* 4. Quantity (Primary) */}
                        <td className="py-2 px-3 align-top">
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              required
                              step="0.01"
                              min="0.01"
                              placeholder="0"
                              value={line.ordered_quantity ?? ''}
                              onChange={(e) => {
                                const updated = [...newPoData.items];
                                updated[idx].ordered_quantity = e.target.value === '' ? ('' as any) : parseFloat(e.target.value);
                                setNewPoData({ ...newPoData, items: updated });
                              }}
                              className="w-full h-8 px-2 border border-slate-300 rounded text-xs font-mono text-right"
                            />
                            {line.unit && <span className="text-[10px] text-slate-500">{line.unit}</span>}
                          </div>
                        </td>

                        {/* 5. Price per Unit */}
                        <td className="py-2 px-3 align-top">
                          <div className="relative">
                            <span className="absolute left-2 top-2 text-slate-400 text-xs">₹</span>
                            <input
                              type="number"
                              required
                              step="0.01"
                              min="0"
                              placeholder="0"
                              value={line.unit_price ?? ''}
                              onChange={(e) => {
                                const updated = [...newPoData.items];
                                updated[idx].unit_price = e.target.value === '' ? ('' as any) : parseFloat(e.target.value);
                                setNewPoData({ ...newPoData, items: updated });
                              }}
                              className="w-full h-8 pl-5 pr-2 border border-slate-300 rounded text-xs font-mono text-right"
                            />
                          </div>
                        </td>

                        {/* 5b. Discount (%) — applied before GST */}
                        <td className="py-2 px-3 align-top">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="100"
                            placeholder="0"
                            value={line.discount_percent ?? ''}
                            onChange={(e) => {
                              const updated = [...newPoData.items];
                              updated[idx].discount_percent = e.target.value === '' ? ('' as any) : parseFloat(e.target.value);
                              setNewPoData({ ...newPoData, items: updated });
                            }}
                            className="w-full h-8 px-2 border border-slate-300 rounded text-xs font-mono text-right"
                          />
                        </td>

                        {/* 6. Total Price (Discount applied before GST) */}
                        <td className="py-2 px-3 align-top">
                          <div className="w-full h-8 px-2 border border-slate-200 rounded text-xs font-mono text-right bg-slate-50 flex items-center justify-end font-semibold text-slate-800">
                            {(() => {
                              const q = parseFloat(line.ordered_quantity as any) || 0;
                              const p = parseFloat(line.unit_price as any) || 0;
                              const d = parseFloat(line.discount_percent as any) || 0;
                              const g = parseFloat(line.gst_rate as any) || 0;
                              const taxable = Math.max(0, q * p * (1 - d / 100));
                              return formatINR(taxable * (1 + g / 100));
                            })()}
                          </div>
                        </td>

                        {/* 7. GST (%) */}
                        <td className="py-2 px-3 align-top">
                          <div className="relative">
                            <select
                              value={line.gst_rate ?? ''}
                              onChange={(e) => {
                                const updated = [...newPoData.items];
                                updated[idx].gst_rate = e.target.value === '' ? ('' as any) : parseFloat(e.target.value);
                                setNewPoData({ ...newPoData, items: updated });
                              }}
                              className="w-full h-8 px-1.5 border border-slate-300 rounded text-xs bg-white"
                            >
                              <option value="">0%</option>
                              <option value="0">0%</option>
                              <option value="5">5%</option>
                              <option value="12">12%</option>
                              <option value="18">18%</option>
                              <option value="28">28%</option>
                            </select>
                          </div>
                        </td>

                        {/* 8. HSN */}
                        <td className="py-2 px-3 align-top">
                          <input
                            type="text"
                            placeholder="HSN Code"
                            value={line.hsn || ''}
                            onChange={(e) => {
                              const updated = [...newPoData.items];
                              updated[idx].hsn = e.target.value;
                              setNewPoData({ ...newPoData, items: updated });
                            }}
                            className="w-full h-8 px-2 border border-slate-300 rounded text-xs font-mono"
                          />
                        </td>

                        {/* 9. Remarks */}
                        <td className="py-2 px-3 align-top">
                          <input
                            type="text"
                            placeholder="Add remarks"
                            value={line.remarks || ''}
                            onChange={(e) => {
                              const updated = [...newPoData.items];
                              updated[idx].remarks = e.target.value;
                              setNewPoData({ ...newPoData, items: updated });
                            }}
                            className="w-full h-8 px-2 border border-slate-300 rounded text-xs"
                          />
                        </td>

                        {/* 10. Document Upload & Action */}
                        <td className="py-2 px-3 align-top">
                          <div className="flex items-center gap-1.5 justify-center">
                            <label className="cursor-pointer px-2 py-1 border border-slate-300 rounded hover:bg-slate-50 text-[11px] font-semibold text-slate-700 flex items-center gap-1 shadow-2xs">
                              <Upload className="w-3 h-3 text-slate-500" />
                              <span>Upload File</span>
                              <input
                                type="file"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) {
                                    const updated = [...newPoData.items];
                                    updated[idx].document = file.name;
                                    setNewPoData({ ...newPoData, items: updated });
                                  }
                                }}
                              />
                            </label>
                            {line.document && (
                              <span className="text-[10px] text-blue-600 truncate max-w-[50px]" title={line.document}>
                                {line.document}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                const updated = newPoData.items.filter((_, i) => i !== idx);
                                setNewPoData({
                                  ...newPoData,
                                  items: updated.length
                                    ? updated
                                    : [
                                        {
                                          item_id: '',
                                          item_code: '',
                                          item_name: '',
                                          unit: '',
                                          ordered_quantity: '' as any,
                                          unit_price: '' as any,
                                          discount_percent: '' as any,
                                          gst_rate: '' as any,
                                          qty_alt: '' as any,
                                          hsn: '',
                                          remarks: '',
                                          document: '',
                                        },
                                      ],
                                });
                              }}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                              title="Delete row"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Table Footer: Total Items, Add New Rows, Submit Button */}
              <div className="bg-[#FAFBFD] border-t border-slate-200 px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-6">
                  <div className="text-xs font-bold text-slate-700">
                    Total Items : <span className="font-mono text-sm text-slate-900">{newPoData.items.length}</span>
                  </div>

                  {!newPoData.linked_indent_id && (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="1"
                        max="20"
                        value={poAddRowsCount}
                        onChange={(e) => setPoAddRowsCount(parseInt(e.target.value) || 1)}
                        className="w-12 h-8 px-2 border border-slate-300 rounded text-xs font-mono text-center bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const count = Math.max(1, poAddRowsCount);
                          const newRows = Array.from({ length: count }, () => ({
                            item_id: '',
                            item_code: '',
                            item_name: '',
                            unit: '',
                            ordered_quantity: '' as any,
                            unit_price: '' as any,
                            discount_percent: '' as any,
                            gst_rate: '' as any,
                            qty_alt: '' as any,
                            hsn: '',
                            remarks: '',
                            document: '',
                          }));
                          setNewPoData({ ...newPoData, items: [...newPoData.items, ...newRows] });
                        }}
                        className="px-3 py-1.5 border border-slate-300 rounded text-xs font-bold text-slate-700 hover:bg-slate-100 bg-white shadow-2xs"
                      >
                        Add New Rows
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-5">
                  <div className="flex items-center gap-4 text-xs font-mono">
                    <span className="text-slate-500 font-sans">
                      Subtotal: <strong className="text-slate-800">{formatINR(poComputedTotals.subtotal)}</strong>
                    </span>
                    <span className="text-slate-500 font-sans">
                      GST: <strong className="text-slate-800">{formatINR(poComputedTotals.taxTotal)}</strong>
                    </span>
                    <span className="text-slate-500 font-sans">
                      Total: <strong className="text-base text-blue-900">{formatINR(poComputedTotals.total)}</strong>
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setIsNewPoModalOpen(false);
                      setEditingPo(null);
                    }}
                    className="px-4 py-2 border border-slate-300 text-slate-700 hover:bg-slate-100 rounded font-semibold text-xs transition-colors"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={submittingPo}
                    className="px-6 py-2 bg-[#0C38A8] hover:bg-blue-800 text-white rounded font-bold text-xs shadow flex items-center gap-1.5 transition-colors"
                  >
                    {submittingPo && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                    <span>{editingPo ? 'Update PO' : 'Submit'}</span>
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ========================================================================= */}
      {/* QUICK ADD INDIAN VENDOR MODAL                                            */}
      {/* ========================================================================= */}
      {isAddVendorModalOpen && (
        <div className="fixed inset-0 z-[60] overflow-y-auto bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-gradient-to-r from-[#2E3A87] to-[#1E63C4] text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold flex items-center gap-2">
                  <span>🇮🇳</span>
                  <span>Add Indian Vendor / Supplier</span>
                </h3>
                <p className="text-xs text-blue-100 mt-0.5">
                  Enter statutory GSTIN, PAN, and Indian state compliance to link directly to this PO.
                </p>
              </div>
              <button
                onClick={() => setIsAddVendorModalOpen(false)}
                className="text-white/80 hover:text-white p-1 rounded hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveNewVendor} className="p-6 space-y-4 text-xs">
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
                    value={newVendorData.name}
                    onChange={(e) => setNewVendorData({ ...newVendorData, name: e.target.value })}
                    className="w-full h-8 px-2.5 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Vendor Code</label>
                  <input
                    type="text"
                    placeholder="Auto (e.g. VND-0001)"
                    value={newVendorData.code}
                    onChange={(e) => setNewVendorData({ ...newVendorData, code: e.target.value.toUpperCase() })}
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
                      value={newVendorData.gstin}
                      onChange={(e) => {
                        const upper = e.target.value.toUpperCase().trim();
                        let autoPan = newVendorData.pan;
                        if (upper.length >= 12 && !newVendorData.pan) {
                          if (/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(upper.substring(2, 12))) {
                            autoPan = upper.substring(2, 12);
                          }
                        }
                        setNewVendorData({ ...newVendorData, gstin: upper, pan: autoPan });
                      }}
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
                      value={newVendorData.pan}
                      onChange={(e) => setNewVendorData({ ...newVendorData, pan: e.target.value.toUpperCase() })}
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
                      value={newVendorData.state}
                      onChange={(e) => setNewVendorData({ ...newVendorData, state: e.target.value })}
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
                    value={newVendorData.address}
                    onChange={(e) => setNewVendorData({ ...newVendorData, address: e.target.value })}
                    className="w-full h-8 px-2.5 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">City / District</label>
                  <input
                    type="text"
                    placeholder="e.g. Pune, Jamshedpur"
                    value={newVendorData.city}
                    onChange={(e) => setNewVendorData({ ...newVendorData, city: e.target.value })}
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
                    value={newVendorData.contact_person}
                    onChange={(e) => setNewVendorData({ ...newVendorData, contact_person: e.target.value })}
                    className="w-full h-8 px-2.5 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Phone / Mobile</label>
                  <input
                    type="text"
                    placeholder="e.g. +91 98230 12345"
                    value={newVendorData.phone}
                    onChange={(e) => setNewVendorData({ ...newVendorData, phone: e.target.value })}
                    className="w-full h-8 px-2.5 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Email Address</label>
                  <input
                    type="email"
                    placeholder="sales@tatasteel.com"
                    value={newVendorData.email}
                    onChange={(e) => setNewVendorData({ ...newVendorData, email: e.target.value })}
                    className="w-full h-8 px-2.5 border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Row 5: Payment Terms & Currency */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Payment Terms</label>
                  <select
                    value={newVendorData.payment_terms}
                    onChange={(e) => setNewVendorData({ ...newVendorData, payment_terms: e.target.value })}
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
                    disabled
                    value="INR - Indian Rupee (₹)"
                    className="w-full h-8 px-2.5 border border-slate-200 bg-slate-100 text-slate-600 rounded font-medium"
                  />
                </div>
              </div>

              {/* Modal Footer */}
              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsAddVendorModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded text-slate-700 hover:bg-slate-50 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingVendor}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded font-semibold shadow flex items-center gap-1.5"
                >
                  {submittingVendor && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save & Select for PO</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* RECEIVE GOODS (GRN) MODAL                                                 */}
      {/* ========================================================================= */}
      {isReceiveModalOpen && receivingPo && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Goods Receipt (GRN): {receivingPo.po_number}
                </h3>
                <p className="text-xs text-slate-500">
                  Vendor: {receivingPo.vendor?.name} | Enter received physical quantities.
                </p>
              </div>
              <button onClick={() => setIsReceiveModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs mb-5">
              <table className="w-full text-left border-collapse border border-slate-200">
                <thead className="bg-slate-50 text-slate-700 font-semibold">
                  <tr>
                    <th className="p-2 border-r border-slate-200">Item</th>
                    <th className="p-2 border-r border-slate-200 text-right">Ordered</th>
                    <th className="p-2 border-r border-slate-200 text-right">Previously Received</th>
                    <th className="p-2 text-right">Now Receiving</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {receivingPo.items.map((line) => {
                    const remaining = Math.max(0, line.orderedQuantity - line.receivedQuantity);
                    return (
                      <tr key={line.id} className="hover:bg-slate-50">
                        <td className="p-2 border-r border-slate-100 font-medium">
                          <div>{line.itemName}</div>
                          <div className="text-[10px] text-slate-400 font-mono">{line.itemCode}</div>
                        </td>
                        <td className="p-2 border-r border-slate-100 text-right font-mono">
                          {line.orderedQuantity} {line.unit}
                        </td>
                        <td className="p-2 border-r border-slate-100 text-right font-mono text-slate-500">
                          {line.receivedQuantity} {line.unit}
                        </td>
                        <td className="p-2 text-right">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max={remaining}
                            value={receiveInputMap[line.id] ?? remaining}
                            onChange={(e) =>
                              setReceiveInputMap({
                                ...receiveInputMap,
                                [line.id]: parseFloat(e.target.value) || 0,
                              })
                            }
                            className="w-24 h-7 px-2 border border-blue-400 rounded text-right font-mono font-bold focus:outline-none"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setIsReceiveModalOpen(false)}
                className="px-4 py-2 border border-slate-300 rounded text-slate-700 hover:bg-slate-50 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReceive}
                disabled={submittingReceive}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-semibold shadow flex items-center gap-1.5"
              >
                {submittingReceive && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm Goods Inward</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* CLOSE / CANCEL PO MODAL                                                   */}
      {/* ========================================================================= */}
      {isCloseModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 border border-slate-200">
            <div className="flex items-center gap-3 text-rose-600 mb-3">
              <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center">
                <Ban className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">Close / Cancel Purchase Order</h3>
            </div>
            <p className="text-xs text-slate-600 mb-4">
              Cancelling this PO will freeze all receiving and update its status to Cancelled. Please specify the mandatory reason.
            </p>

            <div className="mb-5">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Reason for Cancellation <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                required
                placeholder="e.g. Supplier unable to commit delivery deadline, Duplicate order, etc."
                value={closedReasonInput}
                onChange={(e) => setClosedReasonInput(e.target.value)}
                className="w-full p-2 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-rose-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsCloseModalOpen(false)}
                className="px-4 py-2 border border-slate-300 rounded text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleConfirmClose}
                disabled={submittingClose || !closedReasonInput.trim()}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded text-xs font-semibold shadow disabled:opacity-50"
              >
                {submittingClose ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* RECEIPT SCHEDULING MODAL                                                  */}
      {/* ========================================================================= */}
      {isReceiptModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Receipt Scheduling & Inward Planning</h3>
                <p className="text-xs text-slate-500">Manage expected delivery batches, scheduled dates, and fulfillment.</p>
              </div>
              <button onClick={() => setIsReceiptModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs mb-4 max-h-72 overflow-y-auto">
              <table className="w-full text-left border-collapse border border-slate-200">
                <thead className="bg-slate-50 text-slate-700 font-semibold">
                  <tr>
                    <th className="p-2 border-r border-slate-200">PO Number</th>
                    <th className="p-2 border-r border-slate-200">Vendor</th>
                    <th className="p-2 border-r border-slate-200">Scheduled Date</th>
                    <th className="p-2 border-r border-slate-200">Status</th>
                    <th className="p-2 text-right">Total Net Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orders.map((po) => (
                    <tr key={po.id} className="hover:bg-slate-50">
                      <td className="p-2 border-r border-slate-100 font-mono font-bold text-blue-600">
                        {po.po_number}
                      </td>
                      <td className="p-2 border-r border-slate-100 font-medium">
                        {po.vendor?.name}
                      </td>
                      <td className="p-2 border-r border-slate-100">
                        {formatDate(po.expected_delivery_date)}
                      </td>
                      <td className="p-2 border-r border-slate-100">
                        {renderStatusBadge(po.status)}
                      </td>
                      <td className="p-2 text-right font-mono font-bold text-slate-800">
                        {formatINR(po.net_value)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setIsReceiptModalOpen(false)}
                className="px-4 py-2 bg-slate-800 text-white rounded text-xs font-semibold hover:bg-slate-700 shadow"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ANALYTICS MODAL (📊)                                                      */}
      {/* ========================================================================= */}
      {isAnalyticsModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <div className="flex items-center gap-2 text-blue-600">
                <TrendingUp className="w-5 h-5" />
                <h3 className="text-base font-bold text-slate-900">Procurement & PO Analytics</h3>
              </div>
              <button onClick={() => setIsAnalyticsModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 mb-6 text-center">
              <div className="bg-blue-50 border border-blue-200 p-3 rounded-lg">
                <div className="text-xs text-blue-600 font-medium">Total Orders</div>
                <div className="text-xl font-bold text-blue-900 mt-0.5">{orders.length}</div>
              </div>
              <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-lg">
                <div className="text-xs text-emerald-600 font-medium">Total Committed Spend</div>
                <div className="text-xl font-bold text-emerald-900 mt-0.5">
                  {formatINR(orders.reduce((acc, o) => acc + o.po_total, 0))}
                </div>
              </div>
              <div className="bg-amber-50 border border-amber-200 p-3 rounded-lg">
                <div className="text-xs text-amber-600 font-medium">Active Fulfillment Rate</div>
                <div className="text-xl font-bold text-amber-900 mt-0.5">
                  {orders.length > 0
                    ? `${Math.round(
                        (orders.filter((o) => o.status === 'RECEIVED').length / orders.length) * 100
                      )}%`
                    : '0%'}
                </div>
              </div>
            </div>

            <div className="flex justify-end border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setIsAnalyticsModalOpen(false)}
                className="px-4 py-2 bg-slate-800 text-white rounded text-xs font-semibold hover:bg-slate-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* NOTIFICATIONS & OVERDUE MODAL (🔔)                                        */}
      {/* ========================================================================= */}
      {isNotificationsModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <div className="flex items-center gap-2 text-amber-600">
                <Bell className="w-5 h-5" />
                <h3 className="text-base font-bold text-slate-900">Procurement Alerts & Overdue POs</h3>
              </div>
              <button onClick={() => setIsNotificationsModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5 max-h-60 overflow-y-auto text-xs">
              {orders.filter((o) => o.status === 'DRAFT').length > 0 && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900">
                  <div className="font-semibold flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-amber-600" />
                    <span>Pending Approvals</span>
                  </div>
                  <p className="mt-1 text-[11px] text-amber-800">
                    You have {orders.filter((o) => o.status === 'DRAFT').length} draft purchase orders pending sign-off and issuance.
                  </p>
                </div>
              )}

              {orders.filter((o) => o.status === 'PARTIALLY_RECEIVED').length > 0 && (
                <div className="p-3 bg-orange-50 border border-orange-200 rounded-lg text-orange-900">
                  <div className="font-semibold flex items-center gap-1.5">
                    <PackageCheck className="w-4 h-4 text-orange-600" />
                    <span>Partial Deliveries Awaiting Balance</span>
                  </div>
                  <p className="mt-1 text-[11px] text-orange-800">
                    {orders.filter((o) => o.status === 'PARTIALLY_RECEIVED').length} orders are partially received and awaiting vendor shipments.
                  </p>
                </div>
              )}

              {orders.filter((o) => o.status === 'DRAFT' || o.status === 'PARTIALLY_RECEIVED').length === 0 && (
                <div className="text-center py-6 text-slate-400">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                  <p className="font-medium text-slate-600">All alerts clear!</p>
                  <p className="text-[11px]">No overdue deliveries or unapproved orders.</p>
                </div>
              )}
            </div>

            <div className="flex justify-end border-t border-slate-200 pt-4 mt-4">
              <button
                type="button"
                onClick={() => setIsNotificationsModalOpen(false)}
                className="px-4 py-2 bg-slate-800 text-white rounded text-xs font-semibold hover:bg-slate-700"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PO DETAILS & PRINT PREVIEW DRAWER                                         */}
      {/* ========================================================================= */}
      {isViewDetailsOpen && activeViewPo && typeof document !== 'undefined' && createPortal(
        <div id="po-print-portal" className="fixed inset-0 z-50 overflow-hidden flex justify-end po-print-wrapper">
          <div className="fixed inset-0 bg-black/40 backdrop-blur-[1px] no-print" onClick={() => setIsViewDetailsOpen(false)} />
          <div id="po-print-area" className="relative w-full max-w-4xl bg-white shadow-2xl flex flex-col h-full z-10 animate-in slide-in-from-right duration-200">
            {/* Top Toolbar (Screen Only) */}
            <div className="px-6 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50 no-print">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900">{activeViewPo.po_number}</h2>
                {renderStatusBadge(activeViewPo.status)}
              </div>
              <div className="flex items-center gap-2">
                {isGlobalContext && activeViewPo.status !== 'CANCELLED' && (
                  <button
                    onClick={() => {
                      const poToEdit = activeViewPo;
                      setIsViewDetailsOpen(false);
                      handleOpenEditPoModal(poToEdit);
                    }}
                    title="Edit this Purchase Order (Global HQ Central Authority)"
                    className="p-1.5 border border-indigo-300 rounded text-indigo-700 bg-indigo-50 hover:bg-indigo-100 flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit PO</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleOpenEmailPoModal(activeViewPo)}
                  title={
                    extractVendorEmail((activeViewPo.vendor as any)?.email)
                      ? `Send PO via Email to ${extractVendorEmail((activeViewPo.vendor as any)?.email)}`
                      : 'Send PO via Email to Vendor'
                  }
                  className="p-1.5 border border-emerald-300 rounded text-emerald-700 bg-emerald-50 hover:bg-emerald-100 flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 cursor-pointer transition-colors"
                >
                  <Mail className="w-4 h-4 text-emerald-600" />
                  <span>Email PO</span>
                </button>
                <button
                  onClick={() => window.print()}
                  title="Print PO"
                  className="p-1.5 border border-slate-300 rounded text-slate-600 hover:bg-slate-50 flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 bg-white"
                >
                  <Printer className="w-4 h-4 text-blue-600" />
                  <span>Print PO</span>
                </button>
                <button onClick={() => setIsViewDetailsOpen(false)} className="text-slate-400 hover:text-slate-600">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Official PO Document Body */}
            <div className="flex-1 overflow-y-auto px-8 py-6 space-y-4 text-xs text-slate-900 bg-white po-print-body">
              {/* Letterhead + Metadata + Parties (keep intact on A4) */}
              <div className="space-y-3 po-print-avoid-break">
              {/* Letterhead */}
              <div className="flex items-center gap-4 pb-2">
                <img
                  src="/dev-group-logo.png"
                  alt="Dev Group Dhanbad"
                  className="w-24 h-24 object-contain shrink-0"
                />
                <div className="flex-1 text-center">
                  <h1 className="text-xl font-extrabold tracking-wide text-[#9B1C1C]">
                    DEVPRABHA CONSTRUCTION PVT. LTD.
                  </h1>
                  <p className="text-[11px] font-semibold text-[#1D4ED8] mt-0.5">
                    2nd Floor, Dev Villa, Behind Radha Swami Arcade, Saraidhela, Dhanbad -828127 (Jharkhand)
                  </p>
                  <p className="text-[11px] font-semibold text-[#1D4ED8]">
                    Phone No. 03262202025, Email:-dev.pvt.ltd@gmail.com
                  </p>
                </div>
              </div>

              {/* Blue Rule + PURCHASE ORDER + GSTIN */}
              <div className="border-t-2 border-[#3B82F6] pt-1.5 grid grid-cols-[1fr_auto_1fr] items-center">
                <div />
                <span className="text-base font-extrabold tracking-wider text-[#9B1C1C] text-center">
                  PURCHASE ORDER
                </span>
                <span className="text-[11px] font-bold text-[#1D4ED8] text-right">
                  GSTIN No. -20AAECB2652A2ZK
                </span>
              </div>

              {/* 5-Column Metadata Strip */}
              <div className="grid grid-cols-5 border border-slate-400 rounded-md overflow-hidden text-[11px]">
                <div className="p-2 border-r border-slate-300">
                  <div className="text-slate-500">Purchase Order No.</div>
                  <div className="font-bold text-slate-900 mt-0.5">{activeViewPo.po_number}</div>
                </div>
                <div className="p-2 border-r border-slate-300">
                  <div className="text-slate-500">Purchase Order Date</div>
                  <div className="font-bold text-slate-900 mt-0.5">{formatDate(activeViewPo.issue_date)}</div>
                </div>
                <div className="p-2 border-r border-slate-300">
                  <div className="text-slate-500">Effective From</div>
                  <div className="font-bold text-slate-900 mt-0.5">{formatDate(activeViewPo.issue_date)}</div>
                </div>
                <div className="p-2 border-r border-slate-300">
                  <div className="text-slate-500">Kind Atten.</div>
                  <div className="font-bold text-slate-900 mt-0.5">{(activeViewPo.vendor as any)?.contactPerson || '-'}</div>
                </div>
                <div className="p-2">
                  <div className="text-slate-500">Reference No.</div>
                  <div className="font-bold text-slate-900 mt-0.5">{activeViewPo.linked_indent_no || '-'}</div>
                </div>
              </div>

              {/* VENDOR & SHIP TO / DELIVERY ADDRESS */}
              <div className="grid grid-cols-2 gap-6 pt-1">
                <div>
                  <div className="inline-block border border-slate-700 rounded px-3 py-0.5 font-bold text-[11px] tracking-wide mb-1.5">
                    VENDOR
                  </div>
                  <div className="font-bold text-slate-900">{activeViewPo.vendor?.name}</div>
                  {(activeViewPo.vendor as any)?.address && (
                    <div className="text-[11px] text-slate-700">{(activeViewPo.vendor as any).address}</div>
                  )}
                  <div className="text-[11px] text-slate-700">
                    {[
                      (activeViewPo.vendor as any)?.city,
                      (activeViewPo.vendor as any)?.state,
                    ].filter(Boolean).join(', ') || activeViewPo.vendor?.code}
                  </div>
                  {activeViewPo.vendor?.gstin && (
                    <div className="text-[11px] text-slate-800 font-medium mt-0.5">
                      GSTIN: {activeViewPo.vendor.gstin}
                    </div>
                  )}
                </div>

                <div>
                  <div className="border border-slate-700 rounded px-3 py-0.5 font-bold text-[11px] tracking-wide mb-1.5">
                    SHIP TO / DELIVERY ADDRESS
                  </div>
                  <div className="font-bold text-slate-900">Devprabha Construction Pvt. Ltd.</div>
                  <div className="text-[11px] text-slate-700">
                    {activeViewPo.site?.name || 'Central Store'}
                    {(activeViewPo.site as any)?.address ? `, ${(activeViewPo.site as any).address}` : ''}
                  </div>
                  <div className="text-[11px] text-slate-700">
                    {[
                      (activeViewPo.site as any)?.city,
                      (activeViewPo.site as any)?.state,
                    ].filter(Boolean).join(' - ') || 'Dhanbad (Jharkhand)'}
                  </div>
                </div>
              </div>
              </div>

              {/* 8-Column PO Items Table */}
              <table className="w-full border border-slate-700 border-collapse text-[11px] po-print-table">
                <thead>
                  <tr className="border-b border-slate-700 bg-slate-50 font-bold text-slate-900 text-center">
                    <th className="p-2 border-r border-slate-700 w-[5%]">S.No.</th>
                    <th className="p-2 border-r border-slate-700 text-left w-[26%]">Description</th>
                    <th className="p-2 border-r border-slate-700 w-[12%]">Item Code</th>
                    <th className="p-2 border-r border-slate-700 w-[11%]">Quantity</th>
                    <th className="p-2 border-r border-slate-700 w-[14%]">Price (Unit)</th>
                    <th className="p-2 border-r border-slate-700 text-right w-[12%]">Total Price</th>
                    <th className="p-2 border-r border-slate-700 w-[7%]">Discount</th>
                    <th className="p-2 text-right w-[13%]">AMOUNT</th>
                  </tr>
                </thead>
                <tbody>
                  {activeViewPo.items.map((line, i) => {
                    const gross = Number(line.orderedQuantity || 0) * Number(line.unitPrice || 0);
                    const discPct = Number(line.discountPercent || 0);
                    const netLine = gross - (gross * discPct) / 100;
                    return (
                      <tr key={line.id} className="border-b border-slate-300">
                        <td className="p-2 border-r border-slate-700 text-center">{i + 1}</td>
                        <td className="p-2 border-r border-slate-700 font-medium">{line.itemName}</td>
                        <td className="p-2 border-r border-slate-700 text-center font-mono">{line.itemCode}</td>
                        <td className="p-2 border-r border-slate-700 text-center font-mono">
                          {Number(line.orderedQuantity).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          <div className="text-[10px] text-slate-600">{line.unit}</div>
                        </td>
                        <td className="p-2 border-r border-slate-700 text-center font-mono">
                          {Number(line.unitPrice).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / {line.unit}
                        </td>
                        <td className="p-2 border-r border-slate-700 text-right font-mono">
                          {gross.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="p-2 border-r border-slate-700 text-center font-mono">
                          {discPct > 0 ? `${discPct}%` : '-'}
                        </td>
                        <td className="p-2 text-right font-bold font-mono">
                          {netLine.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="border-t border-slate-700 font-bold bg-slate-50">
                    <td className="p-2 border-r border-slate-700" />
                    <td className="p-2 border-r border-slate-700">Total</td>
                    <td className="p-2 border-r border-slate-700" />
                    <td className="p-2 border-r border-slate-700 text-center font-mono">
                      {activeViewPo.items
                        .reduce((acc, l) => acc + Number(l.orderedQuantity || 0), 0)
                        .toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="p-2 border-r border-slate-700" />
                    <td className="p-2 border-r border-slate-700 text-right font-mono">
                      {Number(activeViewPo.item_value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="p-2 border-r border-slate-700" />
                    <td className="p-2 text-right font-mono">
                      {Number((activeViewPo.item_value || 0) - (activeViewPo.discount || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Tax Breakdown & Grand Total + Amount in Words */}
              <div className="space-y-3 po-print-avoid-break">
              {(() => {
                const taxable = Number((activeViewPo.item_value || 0) - (activeViewPo.discount || 0));
                const halfTax = Number(activeViewPo.tax_value || 0) / 2;
                const avgGst = activeViewPo.items[0]?.gstRate ?? 18;
                return (
                  <div className="flex justify-end">
                    <div className="w-72 space-y-1 text-[11px]">
                      <div className="flex justify-between px-2">
                        <span className="text-slate-600">Taxable Value ({avgGst}%)</span>
                        <span className="font-mono font-medium">{formatINR(taxable)}</span>
                      </div>
                      <div className="flex justify-between px-2">
                        <span className="text-slate-600">CGST ({avgGst / 2}%)</span>
                        <span className="font-mono font-medium">{formatINR(halfTax)}</span>
                      </div>
                      <div className="flex justify-between px-2">
                        <span className="text-slate-600">SGST ({avgGst / 2}%)</span>
                        <span className="font-mono font-medium">{formatINR(halfTax)}</span>
                      </div>
                      <div className="flex justify-between items-center border border-slate-700 px-3 py-1.5 font-extrabold text-sm bg-slate-50">
                        <span>Grand Total</span>
                        <span className="font-mono">{formatINR(activeViewPo.po_total)}</span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Amount in Words */}
              <div className="border border-slate-400 rounded px-3 py-2 flex items-center justify-between gap-4 text-[11px]">
                <span className="text-slate-600 shrink-0">Amount in words:</span>
                <span className="font-bold text-slate-900 text-right">{numberToIndianWords(activeViewPo.po_total)}</span>
              </div>
              </div>

              {/* Terms & Special Instructions */}
              <div className="space-y-2 pt-1 text-[11px] po-print-avoid-break">
                <div className="font-bold text-slate-900 uppercase">PURCHASE ORDER TERMS</div>
                <div className="grid grid-cols-[130px_1fr] gap-y-0.5">
                  <span className="font-bold">FREIGHT</span>
                  <span>: {activeViewPo.delivery_terms || 'Ex Works'}</span>
                  <span className="font-bold">PAYMENT TERMS</span>
                  <span>: {activeViewPo.payment_terms || '-'}</span>
                  <span className="font-bold">DELIVERY</span>
                  <span>: {activeViewPo.expected_delivery_date ? formatDate(activeViewPo.expected_delivery_date) : '-'}</span>
                  <span className="font-bold">Remarks</span>
                  <span>: {activeViewPo.notes || ''}</span>
                </div>

                <div className="pt-2">
                  <div className="flex items-center justify-between mb-1">
                    <div className="font-bold text-slate-900 uppercase">SPECIAL INSTRUCTIONS</div>
                    {!editingSpecialInstructions && (
                      <button
                        type="button"
                        onClick={() => {
                          setSpecialInstructionsDraft(getPoSpecialInstructions(activeViewPo.id).join('\n'));
                          setEditingSpecialInstructions(true);
                        }}
                        className="no-print inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                    )}
                  </div>
                  {editingSpecialInstructions ? (
                    <div className="no-print space-y-2">
                      <textarea
                        rows={4}
                        value={specialInstructionsDraft}
                        onChange={(e) => setSpecialInstructionsDraft(e.target.value)}
                        placeholder="Enter one special instruction per line..."
                        className="w-full p-2 border border-slate-300 rounded text-[11px] text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const lines = specialInstructionsDraft
                              .split('\n')
                              .map((l) => l.trim())
                              .filter(Boolean);
                            setSpecialInstructionsMap((prev) => ({
                              ...prev,
                              [activeViewPo.id]: lines,
                            }));
                            try {
                              localStorage.setItem(
                                `mm_po_special_instructions_${activeViewPo.id}`,
                                JSON.stringify(lines)
                              );
                            } catch {
                              // ignore
                            }
                            setEditingSpecialInstructions(false);
                            showNotification('Special instructions updated for this PO');
                          }}
                          className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-[11px] font-semibold"
                        >
                          Save Instructions
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingSpecialInstructions(false)}
                          className="px-3 py-1 border border-slate-300 text-slate-600 hover:bg-slate-50 rounded text-[11px] font-semibold"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <ol className="list-decimal list-inside space-y-0.5 text-slate-700">
                      {getPoSpecialInstructions(activeViewPo.id).map((inst, idx) => (
                        <li key={idx}>{inst}</li>
                      ))}
                    </ol>
                  )}
                </div>
              </div>

              {/* Signatory & Footer */}
              <div className="space-y-2 po-print-avoid-break">
              <div className="pt-8 grid grid-cols-3 items-end text-[11px] po-print-signatory">
                <div>
                  <div className="text-slate-500">Created By</div>
                  <div className="font-bold text-slate-900 mt-0.5">{activeViewPo.created_by || 'Admin'}</div>
                </div>
                <div className="text-center">
                  <div className="font-bold text-[#9B1C1C]">For&apos; Devprabha Construction Pvt. Ltd.</div>
                  <div className="text-slate-500 mt-0.5">Authorized Signatory</div>
                </div>
                <div className="text-right">
                  <div className="text-slate-500">Approved By</div>
                  <div className="font-bold text-slate-900 mt-0.5">{activeViewPo.approved_by || 'Pending'}</div>
                </div>
              </div>

              <div className="text-center pt-2 border-t border-slate-200 text-[10px] text-slate-600 space-y-1">
                <div>This Document is Electronically Authorised.</div>
                <div className="font-bold text-slate-900 flex flex-wrap justify-center gap-4">
                  <span>☎ Somnath Sharma- 7991133929</span>
                  <span>☎ Subal Kumar- 9939177290</span>
                  <span>☎ Appa Rao- 9770473660</span>
                </div>
              </div>
              </div>
            </div>

            <div className="px-6 py-3 border-t border-slate-200 flex justify-end gap-2 no-print bg-slate-50">
              <Link
                href={`/inventory/transactions?action=inward&po_id=${activeViewPo.id}`}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-semibold shadow-sm transition-colors"
              >
                <ArrowDownLeft className="w-4 h-4 stroke-[2.5]" />
                Inward Request
              </Link>
              <button
                type="button"
                onClick={() => setIsViewDetailsOpen(false)}
                className="px-4 py-2 bg-slate-800 text-white rounded text-xs font-semibold hover:bg-slate-700"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ========================================================================= */}
      {/* SEND PO VIA EMAIL TO VENDOR MODAL                                         */}
      {/* ========================================================================= */}
      {isEmailPoModalOpen && emailPoTarget && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[60] overflow-y-auto bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200">
                  <Mail className="w-4 h-4 text-emerald-600" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Send Purchase Order via Email ({emailPoTarget.po_number})
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Vendor: <span className="font-semibold text-slate-700">{emailPoForm.vendorName || emailPoTarget.vendor?.name}</span>
                    {emailPoForm.vendorCode ? ` (${emailPoForm.vendorCode})` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsEmailPoModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSendPoEmail} className="p-6 space-y-4 text-xs">
              {loadingEmailDraft ? (
                <div className="py-10 text-center text-slate-500">
                  Fetching vendor email from Vendor Master and preparing PO...
                </div>
              ) : (
                <>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-bold text-slate-700">
                        Vendor Email (To) <span className="text-rose-500">*</span>
                      </label>
                      {emailPoForm.vendorMasterEmail ? (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Fetched from Vendor Master
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                          No email saved in Vendor Master — enter manually
                        </span>
                      )}
                    </div>
                    <input
                      type="email"
                      required
                      value={emailPoForm.to}
                      onChange={(e) => setEmailPoForm((prev) => ({ ...prev, to: e.target.value }))}
                      placeholder="vendor@example.com"
                      className="w-full h-9 px-3 border border-slate-300 rounded text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Subject *</label>
                    <input
                      type="text"
                      required
                      value={emailPoForm.subject}
                      onChange={(e) => setEmailPoForm((prev) => ({ ...prev, subject: e.target.value }))}
                      className="w-full h-9 px-3 border border-slate-300 rounded text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Message Body *</label>
                    <textarea
                      rows={10}
                      required
                      value={emailPoForm.body}
                      onChange={(e) => setEmailPoForm((prev) => ({ ...prev, body: e.target.value }))}
                      className="w-full p-3 border border-slate-300 rounded font-mono text-[11px] text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(emailPoForm.body);
                        showNotification('PO email body copied to clipboard');
                      }}
                      className="px-3 py-2 border border-slate-300 rounded text-slate-700 hover:bg-slate-50 font-semibold inline-flex items-center gap-1.5"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Body</span>
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsEmailPoModalOpen(false)}
                        className="px-4 py-2 border border-slate-300 text-slate-700 rounded font-semibold hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={sendingPoEmail}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded font-bold inline-flex items-center gap-1.5 shadow-sm"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{sendingPoEmail ? 'Preparing...' : 'Send Email'}</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </form>
          </div>
        </div>,
        document.body
      )}
      {/* ========================================================================= */}
      {/* VIEW INDENT DETAILS MODAL                                                 */}
      {/* ========================================================================= */}
      {viewingIndent && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900">
                    Indent Details: {viewingIndent.indent_number}
                  </h3>
                  {renderIndentStatusBadge(viewingIndent.status)}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Indent Type: <span className="font-semibold text-slate-700">{viewingIndent.indent_type}</span> | Department: <span className="font-semibold text-slate-700">{viewingIndent.department || 'Production'}</span>
                </p>
              </div>
              <button onClick={() => setViewingIndent(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Info Grid */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs mb-4">
              <div>
                <span className="text-slate-400 block">Originating Site:</span>
                <span className="font-semibold text-slate-800 flex items-center gap-1 mt-0.5">
                  <Building2 className="w-3.5 h-3.5 text-blue-600" />
                  <span>{viewingIndent.site_name || 'Unassigned Site'}</span>
                  {viewingIndent.site_code && (
                    <span className="text-[10px] font-mono px-1 py-0.2 bg-slate-200 text-slate-700 rounded font-bold">
                      {viewingIndent.site_code}
                    </span>
                  )}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Start Date:</span>
                <span className="font-semibold text-slate-800">{formatDate(viewingIndent.start_date)}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Expected Delivery Date:</span>
                <span className="font-semibold text-slate-800">{formatDate(viewingIndent.expected_delivery_date || viewingIndent.end_date) || '-'}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Requested By:</span>
                <span className="font-semibold text-slate-800">{viewingIndent.requested_by}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Linked PO:</span>
                <span className="font-semibold text-blue-600 font-mono">{viewingIndent.linked_po_number || 'None'}</span>
              </div>
            </div>

            {viewingIndent.remarks && (
              <div className="mb-4 text-xs bg-amber-50/60 p-2.5 rounded border border-amber-200 text-amber-900">
                <span className="font-bold">Remarks:</span> {viewingIndent.remarks}
              </div>
            )}

            {/* Line Items Table with Stock Visibility */}
            <div className="border border-slate-200 rounded-lg overflow-hidden mb-4">
              <div className="bg-slate-100 px-4 py-2 border-b border-slate-200 font-bold text-xs text-slate-700 flex items-center justify-between">
                <span>Indent Line Items ({viewingIndent.items?.length || 0})</span>
                <span className="text-[11px] font-normal text-slate-500 flex items-center gap-1">
                  <Info className="w-3.5 h-3.5 text-blue-500" />
                  <span>Real-time inventory available across Plant Sites</span>
                </span>
              </div>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="p-2 border-r border-slate-200">#</th>
                    <th className="p-2 border-r border-slate-200">Item Code</th>
                    <th className="p-2 border-r border-slate-200">Item Name</th>
                    <th className="p-2 border-r border-slate-200 text-right">Req Qty</th>
                    <th className="p-2 border-r border-slate-200 text-center bg-blue-50/60">
                      Stock at {viewingIndent.site_code || 'Site'}
                    </th>
                    <th className="p-2 border-r border-slate-200 text-center bg-indigo-50/60">
                      Total Network Stock
                    </th>
                    <th className="p-2">Site Breakdown</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {viewingIndent.items?.map((it: any, idx: number) => {
                    const reqQty = it.qty_primary || it.qty_alt || 0;
                    const siteStock = it.site_stock ?? 0;
                    const totalStock = it.total_stock ?? siteStock;
                    const unit = it.unit || 'Pcs';
                    const hasSufficientSiteStock = siteStock >= reqQty && reqQty > 0;
                    const hasNetworkStock = totalStock >= reqQty && reqQty > 0;

                    return (
                      <tr key={it.id || idx} className="hover:bg-slate-50">
                        <td className="p-2 border-r border-slate-100 text-slate-400">{idx + 1}</td>
                        <td className="p-2 border-r border-slate-100 font-mono font-semibold text-blue-600">
                          {it.item_code}
                        </td>
                        <td className="p-2 border-r border-slate-100 font-medium">
                          {it.item_name}
                          {it.remarks && (
                            <span className="block text-[10px] text-slate-400 italic">{it.remarks}</span>
                          )}
                        </td>
                        <td className="p-2 border-r border-slate-100 text-right font-mono font-bold text-slate-800">
                          {reqQty} <span className="text-[10px] font-normal text-slate-500">{unit}</span>
                        </td>
                        <td className="p-2 border-r border-slate-100 text-center bg-blue-50/30">
                          <span
                            className={`inline-flex items-center gap-1 font-mono font-bold px-2 py-0.5 rounded text-xs border ${
                              siteStock > 0
                                ? hasSufficientSiteStock
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                            title={`Stock physically located at ${viewingIndent.site_name || 'Indent Site'}`}
                          >
                            {siteStock} {unit}
                          </span>
                        </td>
                        <td className="p-2 border-r border-slate-100 text-center bg-indigo-50/30">
                          <span
                            className={`inline-flex items-center gap-1 font-mono font-bold px-2 py-0.5 rounded text-xs border ${
                              totalStock > 0
                                ? hasNetworkStock
                                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                                  : 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-slate-100 text-slate-500 border-slate-200'
                            }`}
                            title="Total aggregated stock across all company plant sites and warehouses"
                          >
                            {totalStock} {unit}
                          </span>
                        </td>
                        <td className="p-2">
                          {it.site_breakdown && it.site_breakdown.length > 0 ? (
                            <div className="flex items-center gap-1 flex-wrap">
                              {it.site_breakdown.map((sb: any) => (
                                <span
                                  key={sb.site_id}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px]"
                                  title={`${sb.site_name || sb.site_code}${sb.site_code ? ` (${sb.site_code})` : ''}: ${sb.stock} ${unit} available`}
                                >
                                  <span className="font-semibold text-slate-700">
                                    {sb.site_name || sb.site_code}:
                                  </span>
                                  <span
                                    className={`font-mono font-bold ${
                                      sb.stock > 0 ? 'text-emerald-700' : 'text-slate-400'
                                    }`}
                                  >
                                    {sb.stock}
                                  </span>
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-slate-400 text-[11px] italic">
                              {siteStock > 0 ? `${siteStock} ${unit} at site` : '0 in stock'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-between border-t border-slate-200 pt-3">
              <div className="flex items-center gap-2">
                {isHqContext ? (
                  <>
                    {viewingIndent.status === 'FOR_APPROVAL' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleApproveIndent(viewingIndent.id)}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-semibold flex items-center gap-1.5 shadow"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve Indent</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRejectIndent(viewingIndent.id)}
                          className="px-3.5 py-2 bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-700 border border-rose-300 rounded text-xs font-semibold flex items-center gap-1.5 transition-all"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Reject Indent</span>
                        </button>
                      </>
                    )}
                    {!viewingIndent.linked_po_id && viewingIndent.status === 'APPROVED' && (
                      <button
                        type="button"
                        onClick={() => {
                          handleCreatePoFromApprovedIndent(viewingIndent);
                          setViewingIndent(null);
                        }}
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-semibold flex items-center gap-1.5 shadow"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Create Purchase Order</span>
                      </button>
                    )}
                  </>
                ) : (
                  <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-50 border border-amber-200 rounded text-amber-800 text-xs">
                    <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                    <span>
                      {viewingIndent.status === 'FOR_APPROVAL'
                        ? 'Awaiting HQ Approval & PO Creation'
                        : viewingIndent.status === 'APPROVED'
                        ? 'Approved — Awaiting HQ to issue Purchase Order'
                        : 'Indent status managed by HQ'}
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => handleDeleteIndent(viewingIndent.id, viewingIndent.indent_number || viewingIndent.indentNumber)}
                  className="px-3 py-2 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded text-xs font-semibold flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Indent</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setViewingIndent(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ADD / BULK ADD ITEM MODAL                                                 */}
      {/* ========================================================================= */}
      <AddItemModal
        isOpen={isAddItemModalOpen}
        onClose={() => {
          setIsAddItemModalOpen(false);
          setActiveItemRowIdx(null);
        }}
        siteId={newPoData.site_id || activeSiteId}
        onSuccess={(createdItems) => {
          fetchPrerequisites();
          if (!createdItems || createdItems.length === 0) return;

          setNewPoData((prev) => {
            const currentItems = [...prev.items];

            if (createdItems.length === 1 && activeItemRowIdx !== null && activeItemRowIdx < currentItems.length) {
              const it = createdItems[0];
              currentItems[activeItemRowIdx] = {
                ...currentItems[activeItemRowIdx],
                item_id: it.id,
                item_code: it.item_code,
                item_name: it.name,
                unit: it.unit || '',
                gst_rate: it.gst_rate ?? ('' as any),
                hsn: it.hsn_sac || (it as any).hsn || '',
              };
              return { ...prev, items: currentItems };
            }

            // Bulk or multiple items
            let startIdx = activeItemRowIdx !== null ? activeItemRowIdx : -1;
            const newRows = [...currentItems];

            createdItems.forEach((it, i) => {
              const targetIdx = startIdx !== -1 && i === 0 ? startIdx : -1;
              const mappedRow = {
                item_id: it.id,
                item_code: it.item_code,
                item_name: it.name,
                unit: it.unit || '',
                ordered_quantity: '' as any,
                unit_price: '' as any,
                discount_percent: '' as any,
                gst_rate: it.gst_rate ?? ('' as any),
                qty_alt: '' as any,
                hsn: it.hsn_sac || (it as any).hsn || '',
                remarks: '',
                document: '',
              };

              if (targetIdx !== -1 && targetIdx < newRows.length && !newRows[targetIdx].item_id) {
                newRows[targetIdx] = { ...newRows[targetIdx], ...mappedRow };
              } else {
                newRows.push(mappedRow);
              }
            });

            return { ...prev, items: newRows };
          });
          setIsAddItemModalOpen(false);
          setActiveItemRowIdx(null);
        }}
      />
    </div>
  );
}
