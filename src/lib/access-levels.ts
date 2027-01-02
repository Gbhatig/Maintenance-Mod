import { FEATURE_CAPABILITIES } from './access-policy';
import {
  PERMISSION_CAPABILITIES,
  allFeatureFlags,
  type ErpModuleKey,
  type ModulePermissionFlags,
  type PermissionCapability,
} from './iam-constants';

/** Simple steps for the Access Control grid. Anything in between shows as "Custom". */
export type AccessLevel = 'NONE' | 'VIEW' | 'EDIT' | 'FULL';
export const LEVEL_LABELS: Record<AccessLevel, string> = {
  NONE: 'No access',
  VIEW: 'View',
  EDIT: 'Edit',
  FULL: 'Full',
};

const VIEW: PermissionCapability[] = ['canAccess', 'canRead'];
const FULL_ONLY: PermissionCapability[] = ['canDelete', 'canApprovePO'];

/** The flags a level stands for, limited to those that matter for the feature. */
export function levelFlags(feature: ErpModuleKey, level: AccessLevel): Partial<ModulePermissionFlags> {
  const has = (c: PermissionCapability) => {
    if (level === 'NONE') return false;
    if (level === 'VIEW') return VIEW.includes(c);
    return level === 'FULL' || !FULL_ONLY.includes(c);
  };
  return Object.fromEntries(Array.from(FEATURE_CAPABILITIES[feature], (c) => [c, has(c)]));
}

const matches = (feature: ErpModuleKey, level: AccessLevel, flags: Partial<ModulePermissionFlags>) =>
  Object.entries(levelFlags(feature, level)).every(([c, on]) => Boolean(flags[c as PermissionCapability]) === on);

/** The levels that differ from each other for this feature, highest last. */
export function levelsFor(feature: ErpModuleKey): AccessLevel[] {
  return (['NONE', 'VIEW', 'EDIT', 'FULL'] as AccessLevel[]).filter(
    (level) => level !== 'EDIT' || (!matches(feature, 'VIEW', levelFlags(feature, 'EDIT')) && !matches(feature, 'FULL', levelFlags(feature, 'EDIT')))
  ).filter((level) => level !== 'FULL' || !matches(feature, 'VIEW', levelFlags(feature, 'FULL')));
}

export function levelOf(feature: ErpModuleKey, flags: Partial<ModulePermissionFlags>): AccessLevel | 'CUSTOM' {
  if (!flags.canAccess) return 'NONE';
  return levelsFor(feature).find((level) => matches(feature, level, flags)) ?? 'CUSTOM';
}

/** What an account from GET /iam/employees may do at its own site. */
export function accountFlags(user: {
  siteId: string;
  roleTemplate?: { code: string } | null;
  permissionGrants?: Array<{ siteId: string; moduleKey: string }>;
}) {
  return allFeatureFlags(
    (key) => (user.permissionGrants || []).find((g) => g.siteId === user.siteId && g.moduleKey === key),
    user.roleTemplate?.code || ''
  );
}

export const usableCapabilities = (feature: ErpModuleKey) =>
  PERMISSION_CAPABILITIES.filter((c) => FEATURE_CAPABILITIES[feature].has(c.key));
