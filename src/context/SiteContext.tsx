'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { useCurrentUser } from './UserContext';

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
  site_type?: string | null;
  siteType?: string | null;
  is_global?: boolean;
  isGlobal?: boolean;
  parent_site_id?: string | null;
  parent_site?: { id: string; name: string; code: string } | null;
  sub_sites?: Array<{ id: string; name: string; code: string }>;
  sub_sites_count?: number;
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
  selectedWarehouseIds: string[];
  activeWarehouseIds: string[];
  activeWarehouses: Warehouse[];
  isWarehouseActive: (warehouseId: string) => boolean;
  toggleWarehouseActive: (warehouseId: string, siteId?: string) => void;
  setWarehouseActive: (warehouseId: string, active: boolean) => void;
  setAllWarehousesActiveInSite: (siteId: string, active: boolean) => void;
  setAllWarehousesActiveGlobally: (active: boolean) => void;
  setSelectedWarehouseIds: (ids: string[]) => void;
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
  const { currentUser, isSuperAdmin, loading: userLoading, isAuthenticated } = useCurrentUser();
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSiteId, setSelectedSiteIdState] = useState<string>('ALL');
  const [selectedWarehouseId, setSelectedWarehouseIdState] = useState<string>('ALL');
  const [selectedWarehouseIds, setSelectedWarehouseIdsState] = useState<string[]>(['ALL']);

  // Load saved site preference from localStorage
  useEffect(() => {
    try {
      const savedSite = localStorage.getItem('mm_active_site_id');
      if (savedSite) {
        setSelectedSiteIdState(savedSite);
      }
      const savedWhs = localStorage.getItem('mm_active_warehouse_ids');
      if (savedWhs) {
        const parsed = JSON.parse(savedWhs);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSelectedWarehouseIdsState(parsed);
          setSelectedWarehouseIdState(parsed.length === 1 ? parsed[0] : 'ALL');
        }
      } else {
        const savedWh = localStorage.getItem('mm_active_warehouse_id');
        if (savedWh) {
          setSelectedWarehouseIdState(savedWh);
          setSelectedWarehouseIdsState(savedWh === 'ALL' ? ['ALL'] : [savedWh]);
        }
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
    try {
      localStorage.setItem('mm_active_site_id', id);
    } catch {
      // ignore
    }
  };

  const saveWarehouseIds = (newIds: string[]) => {
    setSelectedWarehouseIdsState(newIds);
    const legacySingle = newIds.length === 1 ? newIds[0] : (newIds.length === 0 ? 'NONE' : 'ALL');
    setSelectedWarehouseIdState(legacySingle);
    try {
      localStorage.setItem('mm_active_warehouse_ids', JSON.stringify(newIds));
      localStorage.setItem('mm_active_warehouse_id', legacySingle);
    } catch {
      // ignore
    }
  };

  const setSelectedWarehouseId = (id: string) => {
    if (id === 'ALL') {
      saveWarehouseIds(['ALL']);
    } else {
      saveWarehouseIds([id]);
    }
  };

  // Collect all warehouses across all sites
  const allWarehouses = useMemo(() => {
    return sites.flatMap((s) => s.warehouses || []);
  }, [sites]);

  // Compute active warehouse IDs
  const activeWarehouseIds = useMemo(() => {
    if (selectedWarehouseIds.includes('ALL')) {
      if (selectedSiteId === 'ALL') {
        return allWarehouses.map((w) => w.id);
      }
      const currentSite = sites.find((s) => s.id === selectedSiteId);
      return (currentSite?.warehouses || []).map((w) => w.id);
    }
    return selectedWarehouseIds;
  }, [selectedWarehouseIds, selectedSiteId, allWarehouses, sites]);

  // Compute active warehouse objects
  const activeWarehouses = useMemo(() => {
    return allWarehouses.filter((w) => activeWarehouseIds.includes(w.id));
  }, [allWarehouses, activeWarehouseIds]);

  const isWarehouseActive = useCallback(
    (warehouseId: string) => {
      if (selectedWarehouseIds.includes('ALL')) {
        return true;
      }
      return selectedWarehouseIds.includes(warehouseId);
    },
    [selectedWarehouseIds]
  );

  const toggleWarehouseActive = useCallback(
    (warehouseId: string) => {
      let current = [...selectedWarehouseIds];
      if (current.includes('ALL')) {
        current = allWarehouses.map((w) => w.id).filter((id) => id !== warehouseId);
      } else if (current.includes(warehouseId)) {
        current = current.filter((id) => id !== warehouseId);
      } else {
        current.push(warehouseId);
      }
      saveWarehouseIds(current);
    },
    [selectedWarehouseIds, allWarehouses]
  );

  const setWarehouseActive = useCallback(
    (warehouseId: string, active: boolean) => {
      let current = selectedWarehouseIds.includes('ALL')
        ? allWarehouses.map((w) => w.id)
        : [...selectedWarehouseIds];
      if (active && !current.includes(warehouseId)) {
        current.push(warehouseId);
      } else if (!active && current.includes(warehouseId)) {
        current = current.filter((id) => id !== warehouseId);
      }
      saveWarehouseIds(current);
    },
    [selectedWarehouseIds, allWarehouses]
  );

  const setAllWarehousesActiveInSite = useCallback(
    (siteId: string, active: boolean) => {
      const site = sites.find((s) => s.id === siteId);
      const siteWhIds = (site?.warehouses || []).map((w) => w.id);
      let current = selectedWarehouseIds.includes('ALL')
        ? allWarehouses.map((w) => w.id)
        : [...selectedWarehouseIds];

      if (active) {
        siteWhIds.forEach((id) => {
          if (!current.includes(id)) current.push(id);
        });
      } else {
        current = current.filter((id) => !siteWhIds.includes(id));
      }
      saveWarehouseIds(current);
    },
    [selectedWarehouseIds, sites, allWarehouses]
  );

  const setAllWarehousesActiveGlobally = useCallback(
    (active: boolean) => {
      if (active) {
        saveWarehouseIds(['ALL']);
      } else {
        saveWarehouseIds([]);
      }
    },
    []
  );

  const setSelectedWarehouseIds = useCallback((ids: string[]) => {
    saveWarehouseIds(ids);
  }, []);

  const createWarehouse = async (
    siteId: string,
    name: string,
    type: string = 'FG_YARD',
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

  const selectedSite = isSuperAdmin ? (selectedSiteId === 'ALL' ? null : sites.find((s) => s.id === selectedSiteId) || null) : (sites.find((s) => s.id === selectedSiteId) || sites[0] || null);
  const selectedWarehouse =
    activeWarehouses.length === 1
      ? activeWarehouses[0]
      : null;

  const activeSiteId = selectedSite ? selectedSite.id : null;
  const activeWarehouseId =
    selectedWarehouseIds.includes('ALL')
      ? null
      : selectedWarehouseIds.length === 1
      ? selectedWarehouseIds[0]
      : selectedWarehouseIds.length > 1
      ? selectedWarehouseIds.join(',')
      : null;

  const setActiveSiteId = useCallback((id: string | null) => {
    setSelectedSiteId(id || 'ALL');
  }, [setSelectedSiteId]);

  const setActiveWarehouseId = useCallback((id: string | null) => {
    if (!id || id === 'ALL') {
      saveWarehouseIds(['ALL']);
    } else {
      const ids = id.split(',').filter(Boolean);
      saveWarehouseIds(ids);
    }
  }, []);

  return (
    <SiteContext.Provider
      value={{
        sites,
        loading,
        selectedSiteId,
        selectedSite,
        selectedWarehouseId,
        selectedWarehouse,
        selectedWarehouseIds,
        activeWarehouseIds,
        activeWarehouses,
        isWarehouseActive,
        toggleWarehouseActive,
        setWarehouseActive,
        setAllWarehousesActiveInSite,
        setAllWarehousesActiveGlobally,
        setSelectedWarehouseIds,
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

export const useSite = useSiteContext;
