export const USER_ROLES = [
  'SUPER_ADMIN',
  'ADMIN',
  'PLANT_MANAGER',
  'INVENTORY_HEAD',
  'PRODUCTION_ENGINEER',
  'QUALITY_INSPECTOR',
  'MAINTENANCE_LEAD',
  'OPERATOR',
] as const;

export type UserRoleCode = (typeof USER_ROLES)[number];

/**
 * Normalize a role string from DB/JWT into canonical UPPER_SNAKE_CASE.
 * Handles legacy names like 'Admin' -> 'ADMIN', 'Operator' -> 'OPERATOR', etc.
 */
export function normalizeUserRole(role?: string | null): string {
  if (!role) return '';
  return role.trim().toUpperCase().replace(/[\s-]+/g, '_');
}

/**
 * Only SUPER_ADMIN has unrestricted access across all sites.
 * All other roles (including ADMIN) are scoped to their dedicated site(s) in the DB.
 */
export function isSuperAdminRole(role?: string | null): boolean {
  return normalizeUserRole(role) === 'SUPER_ADMIN';
}

/**
 * True for administrative roles (SUPER_ADMIN or ADMIN).
 */
export function isAdminRole(role?: string | null): boolean {
  const norm = normalizeUserRole(role);
  return norm === 'SUPER_ADMIN' || norm === 'ADMIN';
}
