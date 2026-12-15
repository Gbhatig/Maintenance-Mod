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
