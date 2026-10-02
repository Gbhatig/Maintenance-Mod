'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

export interface PreApprovalParam {
  id?: string;
  requestType: string;
  partnerType: string;
  approvalCheck: string;
}

export interface ItemTagsConfig {
  approvedAcr: string[];
  unapprovedAcr: string[];
}

export interface NomenclatureRule {
  id?: string;
  type: string;
  prefix: string;
  noWarehouseCode: boolean;
  series: string;
  separator: string;
  order: string[];
}

export interface Warehouse {
  id: string;
  siteId: string;
  site_id?: string;
  name: string;
  code?: string | null;
  type: string;
  linked_partners?: string[] | null;
  linkedPartners?: string[] | null;
  mrn_to_issue?: boolean;
  mrnToIssue?: boolean;
  rack_tracking?: boolean;
  rackTracking?: boolean;
  costing_calculation?: boolean;
  costingCalculation?: boolean;
  bundle_tracking?: boolean;
  bundleTracking?: boolean;
  enable_rack_selection_inward?: boolean;
  enableRackSelectionInward?: boolean;
  pre_approval_params?: PreApprovalParam[] | null;
  preApprovalParams?: PreApprovalParam[] | null;
  item_tags?: ItemTagsConfig | null;
  itemTags?: ItemTagsConfig | null;
  machine_tags?: string[] | null;
  machineTags?: string[] | null;
  common_prefix?: string | null;
  commonPrefix?: string | null;
  nomenclature?: NomenclatureRule[] | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface Site {
  id: string;
  code: string;
  name: string;
  address?: string | null;
  invoice_address?: string | null;
  delivery_address?: string | null;
  city?: string | null;
  state?: string | null;
  country: string;
  gst_no?: string | null;
  email_id?: string | null;
  email?: string | null;
  status: string;
  warehouses: Warehouse[];
  warehouses_count: number;
  employees_count: number;
  machines_count: number;
}

interface SiteContextType {
  sites: Site[];
  loading: boolean;
  selectedSiteId: string; // 'ALL' or UUID
  selectedSite: Site | null;
  selectedWarehouseId: string; // 'ALL' or UUID
  selectedWarehouse: Warehouse | null;
  activeSiteId: string | null;
  activeSite: Site | null;
  activeWarehouseId: string | null;
  activeWarehouse: Warehouse | null;
  setSelectedSiteId: (id: string) => void;
  setSelectedWarehouseId: (id: string) => void;
  setActiveSiteId: (id: string | null) => void;
  setActiveWarehouseId: (id: string | null) => void;
  refetchSites: () => Promise<void>;
  createWarehouse: (siteId: string, name: string, type?: string, extraData?: any) => Promise<boolean>;
  updateWarehouse: (warehouseId: string, data: any) => Promise<boolean>;
}

const SiteContext = createContext<SiteContextType | undefined>(undefined);

export function SiteProvider({ children }: { children: React.ReactNode }) {
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSiteId, setSelectedSiteIdState] = useState<string>('ALL');
  const [selectedWarehouseId, setSelectedWarehouseIdState] = useState<string>('ALL');

  // Load saved site preference from localStorage
  useEffect(() => {
    try {
      const savedSite = localStorage.getItem('mm_active_site_id');
      if (savedSite) {
        setSelectedSiteIdState(savedSite);
      }
      const savedWh = localStorage.getItem('mm_active_warehouse_id');
      if (savedWh) {
        setSelectedWarehouseIdState(savedWh);
      }
    } catch {
      // ignore
    }
  }, []);

  const fetchSites = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/sites?page_size=100');
      if (res.ok) {
        const json = await res.json();
        const loadedSites: Site[] = json.data || [];
        setSites(loadedSites);

        // Sanitize stale site ID from localStorage if it does not exist in DB
        const savedSite = localStorage.getItem('mm_active_site_id');
        if (savedSite && savedSite !== 'ALL') {
          const exists = loadedSites.some((s) => s.id === savedSite);
          if (!exists) {
            const fallbackId = loadedSites.length > 0 ? loadedSites[0].id : 'ALL';
            setSelectedSiteIdState(fallbackId);
            try {
              localStorage.setItem('mm_active_site_id', fallbackId);
            } catch {}
          }
        }
      }
    } catch (err) {
      console.error('Error loading sites in SiteContext:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSites();
  }, [fetchSites]);

  const setSelectedSiteId = (id: string) => {
    setSelectedSiteIdState(id);
    setSelectedWarehouseIdState('ALL');
    try {
      localStorage.setItem('mm_active_site_id', id);
      localStorage.setItem('mm_active_warehouse_id', 'ALL');
    } catch {
      // ignore
    }
  };

  const setSelectedWarehouseId = (id: string) => {
    setSelectedWarehouseIdState(id);
    try {
      localStorage.setItem('mm_active_warehouse_id', id);
    } catch {
      // ignore
    }
  };

  const createWarehouse = async (
    siteId: string,
    name: string,
    type: string = 'FABRICATION',
    extraData: any = {}
  ): Promise<boolean> => {
    try {
      const res = await fetch('/api/v1/warehouses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ site_id: siteId, name, type, ...extraData }),
      });
      if (res.ok) {
        await fetchSites();
        return true;
      }
      return false;
    } catch (err) {
      console.error('Failed to create warehouse:', err);
      return false;
    }
  };

  const updateWarehouse = async (warehouseId: string, data: any): Promise<boolean> => {
    try {
      const res = await fetch(`/api/v1/warehouses/${warehouseId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (res.ok) {
        await fetchSites();
        return true;
      }
      return false;
    } catch (err) {
      console.error('Failed to update warehouse:', err);
      return false;
    }
  };

  const selectedSite = selectedSiteId === 'ALL' ? null : sites.find((s) => s.id === selectedSiteId) || null;
  const selectedWarehouse =
    selectedWarehouseId === 'ALL' || !selectedSite
      ? null
      : selectedSite.warehouses.find((w) => w.id === selectedWarehouseId) || null;

  const activeSiteId = selectedSite ? selectedSite.id : null;
  const activeWarehouseId = selectedWarehouseId === 'ALL' ? null : selectedWarehouseId;
  const setActiveSiteId = useCallback((id: string | null) => {
    setSelectedSiteId(id || 'ALL');
  }, [setSelectedSiteId]);
  const setActiveWarehouseId = useCallback((id: string | null) => {
    setSelectedWarehouseId(id || 'ALL');
  }, [setSelectedWarehouseId]);

  return (
    <SiteContext.Provider
      value={{
        sites,
        loading,
        selectedSiteId,
        selectedSite,
        selectedWarehouseId,
        selectedWarehouse,
        activeSiteId,
        activeSite: selectedSite,
        activeWarehouseId,
        activeWarehouse: selectedWarehouse,
        setSelectedSiteId,
        setSelectedWarehouseId,
        setActiveSiteId,
        setActiveWarehouseId,
        refetchSites: fetchSites,
        createWarehouse,
        updateWarehouse,
      }}
    >
      {children}
    </SiteContext.Provider>
  );
}

export function useSiteContext() {
  const context = useContext(SiteContext);
  if (!context) {
    throw new Error('useSiteContext must be used within a SiteProvider');
  }
  return context;
}
