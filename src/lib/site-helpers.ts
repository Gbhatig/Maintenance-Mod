export interface SiteRoleLike {
  id?: string;
  site_type?: string | null;
  siteType?: string | null;
  is_global?: boolean;
  isGlobal?: boolean;
}

/**
 * Resolves a site's role in the 3-tier hierarchy: HQ -> CENTRAL -> SUB_SITE.
 */
export function resolveSiteType(site?: SiteRoleLike | null): 'HQ' | 'CENTRAL' | 'SUB_SITE' {
  if (!site) return 'HQ';
  const raw = site.site_type || site.siteType;
  if (raw === 'HQ' || raw === 'CENTRAL' || raw === 'SUB_SITE') {
    return raw;
  }
  if (site.is_global || site.isGlobal) {
    return 'HQ';
  }
  return 'SUB_SITE';
}

/**
 * Returns true when the active selection is a specific site other than CENTRAL or HQ.
 */
export function isOtherSiteContext(
  activeSiteId?: string | null,
  activeSite?: SiteRoleLike | null
): boolean {
  if (!activeSiteId || activeSiteId === 'ALL' || !activeSite) return false;
  const st = resolveSiteType(activeSite);
  return st !== 'CENTRAL' && st !== 'HQ';
}

export interface WarehouseRoleLike {
  id?: string;
  org_role?: string | null;
  orgRole?: string | null;
  site?: SiteRoleLike | null;
}

/**
 * Clear Data in Live Inventory is allowed only for Central Warehouse and HQ contexts,
 * never for sub-sites or sub-site warehouses.
 */
export function canClearLiveInventory(
  activeSiteId?: string | null,
  activeSite?: SiteRoleLike | null,
  selectedWarehouseId?: string | null,
  warehouses: WarehouseRoleLike[] = []
): boolean {
  if (activeSiteId && activeSiteId !== 'ALL') {
    if (!activeSite || isOtherSiteContext(activeSiteId, activeSite)) {
      return false;
    }
  }
  if (selectedWarehouseId && selectedWarehouseId !== 'ALL') {
    const wh = warehouses.find((w) => w.id === selectedWarehouseId);
    if (!wh) return false;
    const isCentralWh = wh.org_role === 'CENTRAL' || wh.orgRole === 'CENTRAL';
    const whSiteType = wh.site ? resolveSiteType(wh.site) : 'SUB_SITE';
    if (!isCentralWh && whSiteType !== 'CENTRAL' && whSiteType !== 'HQ') {
      return false;
    }
  }
  return true;
}
