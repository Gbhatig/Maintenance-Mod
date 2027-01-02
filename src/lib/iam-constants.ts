/** The eight original modules. Roles are defined on these; the finer features below follow them. */
type BaseModuleKey =
  | 'MASTERS_ITEMS'
  | 'MASTERS_VENDORS'
  | 'MASTERS_SITES'
  | 'MASTERS_EMPLOYEES'
  | 'PURCHASE_ORDERS'
  | 'INVENTORY_LIVE'
  | 'CUTTING_PLANS'
  | 'MAINTENANCE';

/** Every feature whose access can be set per employee. */
export type ErpModuleKey =
  | BaseModuleKey
  | 'MACHINES'
  | 'SHIFTS_CALENDAR'
  | 'LEAVE_ATTENDANCE'
  | 'PURCHASE_INDENTS'
  | 'VENDOR_BILLS'
  | 'PURCHASE_REPORTS'
  | 'DASHBOARD'
  | 'STOCK_TRANSACTIONS'
  | 'STOCK_TRANSFERS'
  | 'QUALITY'
  | 'MATERIAL_CONVERSIONS'
  | 'VENDOR_RETURNS'
  | 'DOWNTIME'
  | 'VEHICLE_LIFE'
  | 'MAINTENANCE_REPORTS'
  | 'ACCESS_CONTROL'
  | 'BIOMETRIC_DEVICES'
  | 'VENDOR_PAYMENTS'
  | 'APPROVAL_RULES';

export type PermissionCapability =
  | 'canAccess'
  | 'canRead'
  | 'canWrite'
  | 'canDelete'
  | 'canApprovePO'
  | 'canPostStockMovement'
  | 'canExecuteCuttingPlan'
  | 'canRunMaterialConversion'
  | 'canProcessVendorReturn'
  | 'canBulkCsvImportExport';

export type RoleTemplateCode =
  | 'SUPER_ADMIN'
  | 'PLANT_ADMIN'
  | 'PROCUREMENT_OFFICER'
  | 'STORE_KEEPER'
  | 'PRODUCTION_ENGINEER'
  | 'MAINTENANCE_TECH'
  | 'AUDITOR_READONLY';

export interface ModulePermissionFlags {
  canAccess: boolean;
  canRead: boolean;
  canWrite: boolean;
  canDelete: boolean;
  canApprovePO: boolean;
  canPostStockMovement: boolean;
  canExecuteCuttingPlan: boolean;
  canRunMaterialConversion: boolean;
  canProcessVendorReturn: boolean;
  canBulkCsvImportExport: boolean;
}

export interface ErpModule {
  key: ErpModuleKey;
  label: string;
  category: string;
  /** Until this feature is set for a person, it follows this module. */
  parent?: BaseModuleKey;
  /** Until this feature is set for a person, only administrators have it. */
  adminOnly?: boolean;
}

export const ERP_MODULES: ErpModule[] = [
  { key: 'MASTERS_ITEMS', label: 'Items Master', category: 'Masters' },
  { key: 'MASTERS_VENDORS', label: 'Vendors Master', category: 'Masters' },
  { key: 'MASTERS_SITES', label: 'Sites & Warehouses', category: 'Masters' },
  { key: 'MACHINES', label: 'Machines', category: 'Masters', parent: 'MASTERS_SITES' },
  { key: 'SHIFTS_CALENDAR', label: 'Shifts & Plant Calendar', category: 'Masters', parent: 'MASTERS_SITES' },
  { key: 'MASTERS_EMPLOYEES', label: 'Employees', category: 'Masters' },
  { key: 'LEAVE_ATTENDANCE', label: 'Leave & Attendance', category: 'Masters', parent: 'MASTERS_EMPLOYEES' },
  { key: 'PURCHASE_INDENTS', label: 'Purchase Indents', category: 'Procurement', parent: 'PURCHASE_ORDERS' },
  { key: 'PURCHASE_ORDERS', label: 'Purchase Orders', category: 'Procurement' },
  { key: 'VENDOR_BILLS', label: 'Vendor Bills', category: 'Procurement', parent: 'PURCHASE_ORDERS' },
  { key: 'PURCHASE_REPORTS', label: 'Purchase Reports', category: 'Procurement', parent: 'PURCHASE_ORDERS' },
  { key: 'DASHBOARD', label: 'Dashboard', category: 'Inventory', parent: 'INVENTORY_LIVE' },
  { key: 'INVENTORY_LIVE', label: 'Live Inventory', category: 'Inventory' },
  { key: 'STOCK_TRANSACTIONS', label: 'Transactions (GRN/MRN)', category: 'Inventory', parent: 'INVENTORY_LIVE' },
  { key: 'STOCK_TRANSFERS', label: 'Material Transfers', category: 'Inventory', parent: 'INVENTORY_LIVE' },
  { key: 'QUALITY', label: 'Quality', category: 'Inventory', parent: 'INVENTORY_LIVE' },
  { key: 'CUTTING_PLANS', label: 'Cutting Plans', category: 'Shopfloor' },
  { key: 'MATERIAL_CONVERSIONS', label: 'Material Conversions', category: 'Shopfloor', parent: 'CUTTING_PLANS' },
  { key: 'VENDOR_RETURNS', label: 'Vendor Returns', category: 'Shopfloor', parent: 'CUTTING_PLANS' },
  { key: 'MAINTENANCE', label: 'Work Orders & PM', category: 'Maintenance' },
  { key: 'DOWNTIME', label: 'Downtime', category: 'Maintenance', parent: 'MAINTENANCE' },
  { key: 'VEHICLE_LIFE', label: 'Vehicles & Item Life', category: 'Maintenance', parent: 'MAINTENANCE' },
  { key: 'MAINTENANCE_REPORTS', label: 'Maintenance Reports', category: 'Maintenance', parent: 'MAINTENANCE' },
  { key: 'ACCESS_CONTROL', label: 'Logins & Access', category: 'Administration', adminOnly: true },
  { key: 'BIOMETRIC_DEVICES', label: 'Biometric Terminals', category: 'Administration', adminOnly: true },
  { key: 'VENDOR_PAYMENTS', label: 'Pay Vendor Bills', category: 'Administration', adminOnly: true },
  { key: 'APPROVAL_RULES', label: 'Approval Rules', category: 'Administration', adminOnly: true },
];

export const PERMISSION_CAPABILITIES: Array<{
  key: PermissionCapability;
  shortLabel: string;
  label: string;
  group: 'STANDARD' | 'TASK';
}> = [
  { key: 'canAccess', shortLabel: 'Access', label: 'Module Access', group: 'STANDARD' },
  { key: 'canRead', shortLabel: 'Read', label: 'View Records', group: 'STANDARD' },
  { key: 'canWrite', shortLabel: 'Write', label: 'Create & Edit', group: 'STANDARD' },
  { key: 'canDelete', shortLabel: 'Delete', label: 'Deactivate / Delete', group: 'STANDARD' },
  { key: 'canApprovePO', shortLabel: 'Approve', label: 'Approve', group: 'TASK' },
  { key: 'canPostStockMovement', shortLabel: 'Post Stock', label: 'Post Stock Movement', group: 'TASK' },
  { key: 'canExecuteCuttingPlan', shortLabel: 'Cutting', label: 'Execute Cutting Plan', group: 'TASK' },
  { key: 'canRunMaterialConversion', shortLabel: 'Convert', label: 'Run Material Conversion', group: 'TASK' },
  { key: 'canProcessVendorReturn', shortLabel: 'V. Return', label: 'Process Vendor Return', group: 'TASK' },
  { key: 'canBulkCsvImportExport', shortLabel: 'Bulk CSV', label: 'Bulk CSV/Excel Import & Export', group: 'TASK' },
];

export function emptyPermissionFlags(overrides: Partial<ModulePermissionFlags> = {}): ModulePermissionFlags {
  return {
    canAccess: false,
    canRead: false,
    canWrite: false,
    canDelete: false,
    canApprovePO: false,
    canPostStockMovement: false,
    canExecuteCuttingPlan: false,
    canRunMaterialConversion: false,
    canProcessVendorReturn: false,
    canBulkCsvImportExport: false,
    ...overrides,
  };
}

export function fullPermissionFlags(): ModulePermissionFlags {
  return {
    canAccess: true,
    canRead: true,
    canWrite: true,
    canDelete: true,
    canApprovePO: true,
    canPostStockMovement: true,
    canExecuteCuttingPlan: true,
    canRunMaterialConversion: true,
    canProcessVendorReturn: true,
    canBulkCsvImportExport: true,
  };
}

/** Only the permission flags of a database row (or of anything a browser sent), as true/false. */
export function pickFlags(row: object): Partial<ModulePermissionFlags> {
  const out: Partial<ModulePermissionFlags> = {};
  for (const { key } of PERMISSION_CAPABILITIES) {
    const value = (row as Partial<ModulePermissionFlags>)[key];
    if (value !== undefined) out[key] = value === true;
  }
  return out;
}

/**
 * What someone may do with one feature: their own setting for it, else the setting of the
 * module it belongs to, else what their role gives. Super Administrators may do everything.
 */
export function featureFlags(
  key: ErpModuleKey,
  rowFor: (key: ErpModuleKey) => object | null | undefined,
  roleCode: string
): ModulePermissionFlags {
  if (roleCode === 'SUPER_ADMIN') return fullPermissionFlags();
  const mod = ERP_MODULES.find((m) => m.key === key);
  const row = rowFor(key) ?? (mod?.parent ? rowFor(mod.parent) : null);
  if (row) return emptyPermissionFlags(pickFlags(row));
  return mod?.adminOnly && roleCode === 'PLANT_ADMIN' ? fullPermissionFlags() : emptyPermissionFlags();
}

/** featureFlags() for every feature. */
export function allFeatureFlags(
  rowFor: (key: ErpModuleKey) => object | null | undefined,
  roleCode: string
): Record<ErpModuleKey, ModulePermissionFlags> {
  return Object.fromEntries(ERP_MODULES.map((m) => [m.key, featureFlags(m.key, rowFor, roleCode)])) as Record<
    ErpModuleKey,
    ModulePermissionFlags
  >;
}

/** Roles that only a Super Administrator may give, change or take away. */
export const isAdminRole = (code?: string | null) => code === 'SUPER_ADMIN' || code === 'PLANT_ADMIN';

export interface RoleTemplateSpec {
  code: RoleTemplateCode;
  name: string;
  description: string;
  grants: Record<ErpModuleKey, ModulePermissionFlags>;
}

const readOnlyGrant = (extra: Partial<ModulePermissionFlags> = {}) =>
  emptyPermissionFlags({ canAccess: true, canRead: true, ...extra });
const readWriteGrant = (extra: Partial<ModulePermissionFlags> = {}) =>
  emptyPermissionFlags({ canAccess: true, canRead: true, canWrite: true, ...extra });

const BASE_ROLES: Array<Omit<RoleTemplateSpec, 'grants'> & { grants: Record<BaseModuleKey, ModulePermissionFlags> }> = [
  {
    code: 'SUPER_ADMIN',
    name: 'Super Administrator',
    description: 'Everything, everywhere. Decides what every other account can use.',
    grants: {
      MASTERS_ITEMS: fullPermissionFlags(),
      MASTERS_VENDORS: fullPermissionFlags(),
      MASTERS_SITES: fullPermissionFlags(),
      MASTERS_EMPLOYEES: fullPermissionFlags(),
      PURCHASE_ORDERS: fullPermissionFlags(),
      INVENTORY_LIVE: fullPermissionFlags(),
      CUTTING_PLANS: fullPermissionFlags(),
      MAINTENANCE: fullPermissionFlags(),
    },
  },
  {
    code: 'PLANT_ADMIN',
    name: 'Plant Administrator',
    description: 'Full plant-wide access, PO approvals, stock posting, and employee IAM.',
    grants: {
      MASTERS_ITEMS: fullPermissionFlags(),
      MASTERS_VENDORS: fullPermissionFlags(),
      MASTERS_SITES: fullPermissionFlags(),
      MASTERS_EMPLOYEES: fullPermissionFlags(),
      PURCHASE_ORDERS: fullPermissionFlags(),
      INVENTORY_LIVE: fullPermissionFlags(),
      CUTTING_PLANS: fullPermissionFlags(),
      MAINTENANCE: fullPermissionFlags(),
    },
  },
  {
    code: 'PROCUREMENT_OFFICER',
    name: 'Procurement Officer',
    description: 'Vendor master, item catalog, PO creation & approvals, and vendor returns.',
    grants: {
      MASTERS_ITEMS: readWriteGrant({ canBulkCsvImportExport: true }),
      MASTERS_VENDORS: readWriteGrant({ canBulkCsvImportExport: true }),
      MASTERS_SITES: readOnlyGrant(),
      MASTERS_EMPLOYEES: emptyPermissionFlags(),
      PURCHASE_ORDERS: readWriteGrant({ canApprovePO: true, canBulkCsvImportExport: true }),
      INVENTORY_LIVE: readOnlyGrant(),
      CUTTING_PLANS: readOnlyGrant({ canProcessVendorReturn: true }),
      MAINTENANCE: readOnlyGrant(),
    },
  },
  {
    code: 'STORE_KEEPER',
    name: 'Store Keeper',
    description: 'Live inventory, stock movements, GRN/MRN posting, and vendor returns.',
    grants: {
      MASTERS_ITEMS: readWriteGrant({ canBulkCsvImportExport: true }),
      MASTERS_VENDORS: readOnlyGrant(),
      MASTERS_SITES: readOnlyGrant(),
      MASTERS_EMPLOYEES: emptyPermissionFlags(),
      PURCHASE_ORDERS: readOnlyGrant(),
      INVENTORY_LIVE: readWriteGrant({ canPostStockMovement: true, canBulkCsvImportExport: true }),
      CUTTING_PLANS: readWriteGrant({ canPostStockMovement: true, canProcessVendorReturn: true }),
      MAINTENANCE: readOnlyGrant(),
    },
  },
  {
    code: 'PRODUCTION_ENGINEER',
    name: 'Production Engineer',
    description: 'Shopfloor cutting plans, material conversions, and WIP stock movements.',
    grants: {
      MASTERS_ITEMS: readOnlyGrant(),
      MASTERS_VENDORS: readOnlyGrant(),
      MASTERS_SITES: readOnlyGrant(),
      MASTERS_EMPLOYEES: emptyPermissionFlags(),
      PURCHASE_ORDERS: readOnlyGrant(),
      INVENTORY_LIVE: readWriteGrant({ canPostStockMovement: true }),
      CUTTING_PLANS: readWriteGrant({
        canPostStockMovement: true,
        canExecuteCuttingPlan: true,
        canRunMaterialConversion: true,
      }),
      MAINTENANCE: readOnlyGrant(),
    },
  },
  {
    code: 'MAINTENANCE_TECH',
    name: 'Maintenance Technician',
    description: 'Work orders, downtime logging, PM schedules, and vehicle item life.',
    grants: {
      MASTERS_ITEMS: readOnlyGrant(),
      MASTERS_VENDORS: emptyPermissionFlags(),
      MASTERS_SITES: readOnlyGrant(),
      MASTERS_EMPLOYEES: emptyPermissionFlags(),
      PURCHASE_ORDERS: emptyPermissionFlags(),
      INVENTORY_LIVE: readOnlyGrant(),
      CUTTING_PLANS: emptyPermissionFlags(),
      MAINTENANCE: readWriteGrant({ canPostStockMovement: true }),
    },
  },
  {
    code: 'AUDITOR_READONLY',
    name: 'Auditor (Read-Only)',
    description: 'Read-only visibility across all ERP modules with zero mutation rights.',
    grants: {
      MASTERS_ITEMS: readOnlyGrant(),
      MASTERS_VENDORS: readOnlyGrant(),
      MASTERS_SITES: readOnlyGrant(),
      MASTERS_EMPLOYEES: readOnlyGrant(),
      PURCHASE_ORDERS: readOnlyGrant(),
      INVENTORY_LIVE: readOnlyGrant(),
      CUTTING_PLANS: readOnlyGrant(),
      MAINTENANCE: readOnlyGrant(),
    },
  },
];

export const ROLE_TEMPLATE_DEFINITIONS: RoleTemplateSpec[] = BASE_ROLES.map((role) => ({
  ...role,
  grants: allFeatureFlags((key) => (role.grants as Partial<Record<ErpModuleKey, ModulePermissionFlags>>)[key], role.code),
}));

export function getRoleTemplateSpec(code: string): RoleTemplateSpec {
  return (
    ROLE_TEMPLATE_DEFINITIONS.find((r) => r.code === code) ||
    ROLE_TEMPLATE_DEFINITIONS[ROLE_TEMPLATE_DEFINITIONS.length - 1]
  );
}
