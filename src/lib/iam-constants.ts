export type ErpModuleKey =
  | 'MASTERS_ITEMS'
  | 'MASTERS_VENDORS'
  | 'MASTERS_SITES'
  | 'MASTERS_EMPLOYEES'
  | 'PURCHASE_ORDERS'
  | 'INVENTORY_LIVE'
  | 'CUTTING_PLANS'
  | 'MAINTENANCE';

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

export const ERP_MODULES: Array<{ key: ErpModuleKey; label: string; category: string }> = [
  { key: 'MASTERS_ITEMS', label: 'Items Master', category: 'Masters' },
  { key: 'MASTERS_VENDORS', label: 'Vendors Master', category: 'Masters' },
  { key: 'MASTERS_SITES', label: 'Sites & Warehouses', category: 'Masters' },
  { key: 'MASTERS_EMPLOYEES', label: 'Employees & IAM', category: 'Masters' },
  { key: 'PURCHASE_ORDERS', label: 'Purchase Orders & Indents', category: 'Procurement' },
  { key: 'INVENTORY_LIVE', label: 'Live Inventory & Transfers', category: 'Inventory' },
  { key: 'CUTTING_PLANS', label: 'Cutting, Conversions & Returns', category: 'Shopfloor' },
  { key: 'MAINTENANCE', label: 'Maintenance & Vehicle Life', category: 'Maintenance' },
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
  { key: 'canApprovePO', shortLabel: 'Approve PO', label: 'Approve Purchase Orders', group: 'TASK' },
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

export const ROLE_TEMPLATE_DEFINITIONS: RoleTemplateSpec[] = [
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

export function getRoleTemplateSpec(code: string): RoleTemplateSpec {
  return (
    ROLE_TEMPLATE_DEFINITIONS.find((r) => r.code === code) ||
    ROLE_TEMPLATE_DEFINITIONS[ROLE_TEMPLATE_DEFINITIONS.length - 1]
  );
}
