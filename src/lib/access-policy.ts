import { ERP_MODULES, type ErpModuleKey, type PermissionCapability } from './iam-constants';

/**
 * Who may do what: ONE rule per API action. Anything not listed here is refused.
 * tests/access-policy.test.ts fails when a route is added without a rule.
 *
 *  'SIGNED_IN'  any active account (lists that every screen needs)
 *  'SUPER_ADMIN'  Super Administrator only; cannot be given to anyone else
 *  [feature, capability]  the permission needed, as set for the employee on the Access Control screen
 *  { anyOf }    any one of several permissions
 */
type Permission = [ErpModuleKey, PermissionCapability];
export type AccessRule = 'SIGNED_IN' | 'SUPER_ADMIN' | Permission | { anyOf: Permission[] };

/** The permissions that satisfy a rule. */
export const permissionsOf = (rule: AccessRule): Permission[] =>
  typeof rule === 'string' ? [] : Array.isArray(rule) ? [rule] : rule.anyOf;

const read = (m: ErpModuleKey): AccessRule => [m, 'canRead'];
const write = (m: ErpModuleKey): AccessRule => [m, 'canWrite'];
const remove = (m: ErpModuleKey): AccessRule => [m, 'canDelete'];
const bulk = (m: ErpModuleKey): AccessRule => [m, 'canBulkCsvImportExport'];
const stock: AccessRule = ['INVENTORY_LIVE', 'canPostStockMovement'];
const approvePo: AccessRule = ['PURCHASE_ORDERS', 'canApprovePO'];
/** The list of logins: for the Employees screen and for the Access Control screen. */
const viewLogins: AccessRule = { anyOf: [['MASTERS_EMPLOYEES', 'canRead'], ['ACCESS_CONTROL', 'canRead']] };
const approveIndent: AccessRule = ['PURCHASE_INDENTS', 'canApprovePO'];
const vendorReturn: AccessRule = ['VENDOR_RETURNS', 'canProcessVendorReturn'];

export const ACCESS_POLICY: Record<string, AccessRule> = {
  // ── Items ──
  'GET items': read('MASTERS_ITEMS'),
  'POST items': write('MASTERS_ITEMS'),
  'GET items/[id]': read('MASTERS_ITEMS'),
  'PUT items/[id]': write('MASTERS_ITEMS'),
  'DELETE items/[id]': remove('MASTERS_ITEMS'),
  'POST items/bulk-delete': remove('MASTERS_ITEMS'),
  'POST items/bulk-import': bulk('MASTERS_ITEMS'),
  'GET item-groups': read('MASTERS_ITEMS'),
  'POST item-groups': write('MASTERS_ITEMS'),
  'GET item-groups/[id]': read('MASTERS_ITEMS'),
  'PUT item-groups/[id]': write('MASTERS_ITEMS'),
  'DELETE item-groups/[id]': remove('MASTERS_ITEMS'),
  'POST item-groups/bulk-import': bulk('MASTERS_ITEMS'),

  // ── Vendors ──
  'GET vendors': read('MASTERS_VENDORS'),
  'POST vendors': write('MASTERS_VENDORS'),
  'GET vendors/[id]': read('MASTERS_VENDORS'),
  'PUT vendors/[id]': write('MASTERS_VENDORS'),
  'DELETE vendors/[id]': remove('MASTERS_VENDORS'),
  'POST vendors/bulk-import': bulk('MASTERS_VENDORS'),

  // ── Sites, warehouses, machines, shifts, calendar ──
  'GET sites': 'SIGNED_IN',
  'POST sites': write('MASTERS_SITES'),
  'PUT sites/[id]': write('MASTERS_SITES'),
  'DELETE sites/[id]': remove('MASTERS_SITES'),
  'GET warehouses': 'SIGNED_IN',
  'POST warehouses': write('MASTERS_SITES'),
  'GET warehouses/[id]': 'SIGNED_IN',
  'PUT warehouses/[id]': write('MASTERS_SITES'),
  'DELETE warehouses/[id]': remove('MASTERS_SITES'),
  'GET machines/tree': 'SIGNED_IN',
  'POST machines': write('MACHINES'),
  'PUT machines/[id]': write('MACHINES'),
  'DELETE machines/[id]': remove('MACHINES'),
  'POST machines/[id]/parameters': write('MACHINES'),
  'POST machines/[id]/production-params': write('MACHINES'),
  'GET shifts': 'SIGNED_IN',
  'POST shifts': write('SHIFTS_CALENDAR'),
  'PUT shifts/[id]': write('SHIFTS_CALENDAR'),
  'DELETE shifts/[id]': remove('SHIFTS_CALENDAR'),
  'GET plant-holidays': 'SIGNED_IN',
  'POST plant-holidays': write('SHIFTS_CALENDAR'),
  'PUT plant-holidays/[id]': write('SHIFTS_CALENDAR'),
  'DELETE plant-holidays/[id]': remove('SHIFTS_CALENDAR'),
  'GET plant-schedules': 'SIGNED_IN',
  'POST plant-schedules': write('SHIFTS_CALENDAR'),

  // ── Employees and accounts ──
  'GET employees': 'SIGNED_IN', // names only, unless allowed to view the Employees module
  'POST employees': write('MASTERS_EMPLOYEES'),
  'POST employees/bulk': bulk('MASTERS_EMPLOYEES'),
  'PUT employees/[id]': write('MASTERS_EMPLOYEES'),
  'DELETE employees/[id]': remove('MASTERS_EMPLOYEES'),
  'GET employees/[id]/leaves': read('LEAVE_ATTENDANCE'),
  'GET leaves': read('LEAVE_ATTENDANCE'),
  'POST leaves': write('LEAVE_ATTENDANCE'),
  'PUT leaves/[id]': write('LEAVE_ATTENDANCE'),
  'DELETE leaves/[id]': remove('LEAVE_ATTENDANCE'),
  'GET attendance-punches': read('LEAVE_ATTENDANCE'),
  'POST attendance-punches': write('LEAVE_ATTENDANCE'),
  'GET biometric-devices': read('BIOMETRIC_DEVICES'), // shows serial numbers, which are all a terminal needs to send punches
  'POST biometric-devices': write('BIOMETRIC_DEVICES'),
  'PATCH biometric-devices': write('BIOMETRIC_DEVICES'),
  'GET departments': 'SIGNED_IN',
  'GET roles': 'SIGNED_IN',
  'GET iam/roles': 'SIGNED_IN',
  'GET iam/employees': viewLogins,
  'POST iam/employees': write('ACCESS_CONTROL'),
  'PATCH iam/employees/[id]': write('ACCESS_CONTROL'),
  'POST iam/employees/[id]/reset-password': write('ACCESS_CONTROL'),
  'GET iam/employees/[id]/permissions': viewLogins,
  'PUT iam/employees/[id]/permissions': write('ACCESS_CONTROL'),

  // ── Purchasing ──
  'GET purchase-indents': read('PURCHASE_INDENTS'),
  'POST purchase-indents': write('PURCHASE_INDENTS'),
  'GET purchase-indents/[id]': read('PURCHASE_INDENTS'),
  'PATCH purchase-indents/[id]': write('PURCHASE_INDENTS'),
  'DELETE purchase-indents/[id]': remove('PURCHASE_INDENTS'),
  'POST purchase-indents/[id]/approve': approveIndent,
  'POST purchase-indents/[id]/convert-to-po': write('PURCHASE_ORDERS'),
  'GET purchase-orders': read('PURCHASE_ORDERS'),
  'POST purchase-orders': write('PURCHASE_ORDERS'),
  'GET purchase-orders/schedules': read('PURCHASE_ORDERS'),
  'POST purchase-orders/schedules': write('PURCHASE_ORDERS'),
  'GET purchase-orders/[id]': read('PURCHASE_ORDERS'),
  'PUT purchase-orders/[id]': write('PURCHASE_ORDERS'),
  'PATCH purchase-orders/[id]': write('PURCHASE_ORDERS'),
  'DELETE purchase-orders/[id]': remove('PURCHASE_ORDERS'),
  'POST purchase-orders/[id]/approve': approvePo,
  'POST purchase-orders/[id]/receive': write('PURCHASE_ORDERS'),
  'POST purchase-orders/[id]/close': write('PURCHASE_ORDERS'),
  'GET vendor-bills': read('VENDOR_BILLS'),
  'POST vendor-bills': write('VENDOR_BILLS'),
  'POST vendor-bills/[id]/match': ['VENDOR_BILLS', 'canApprovePO'],
  'POST vendor-bills/[id]/pay': write('VENDOR_PAYMENTS'),
  'GET approvals': read('PURCHASE_ORDERS'),
  'POST approvals': write('APPROVAL_RULES'),
  'GET revisions': read('PURCHASE_ORDERS'),

  // ── Stock ──
  'GET dashboard': read('DASHBOARD'),
  'GET live-inventory': read('INVENTORY_LIVE'),
  'POST live-inventory': stock,
  'DELETE live-inventory': remove('INVENTORY_LIVE'),
  'PUT live-inventory/[id]': stock,
  'DELETE live-inventory/[id]': remove('INVENTORY_LIVE'),
  'POST live-inventory/bulk-adjust': stock,
  'GET transactions': read('STOCK_TRANSACTIONS'),
  'POST transactions': write('STOCK_TRANSACTIONS'),
  'POST transactions/[id]/iqc': write('STOCK_TRANSACTIONS'),
  'POST transactions/[id]/approve': ['STOCK_TRANSACTIONS', 'canPostStockMovement'],
  'GET stock/ledger': read('INVENTORY_LIVE'),
  'GET stock/reconcile': read('INVENTORY_LIVE'),
  'GET stock/adjustments': read('INVENTORY_LIVE'),
  'POST stock/adjustments': stock,
  'GET stock/transfers': read('STOCK_TRANSFERS'),
  'POST stock/transfers': ['STOCK_TRANSFERS', 'canPostStockMovement'],
  'GET stock/reservations': read('INVENTORY_LIVE'),
  'POST stock/reservations': stock,
  'POST stock/reservations/[id]/release': stock,
  'POST stock/reversals': remove('INVENTORY_LIVE'),
  'GET stock/reorder': read('INVENTORY_LIVE'),
  'POST stock/reorder': write('INVENTORY_LIVE'),
  'GET workshops': 'SIGNED_IN',
  'POST workshops': write('INVENTORY_LIVE'),
  'GET quality-inspections': read('QUALITY'),
  'POST quality-inspections': ['QUALITY', 'canPostStockMovement'],
  'POST quality-inspections/[id]/complete': ['QUALITY', 'canPostStockMovement'],
  'GET quality-issues': read('QUALITY'),
  'POST quality-issues': write('QUALITY'),
  'DELETE quality-issues': remove('QUALITY'),
  'PUT quality-issues/[id]': write('QUALITY'),
  'DELETE quality-issues/[id]': remove('QUALITY'),

  // ── Cutting, conversions, vendor returns ──
  'GET cutting-plans': read('CUTTING_PLANS'),
  'POST cutting-plans': write('CUTTING_PLANS'),
  'POST cutting-plans/[id]/consume': ['CUTTING_PLANS', 'canExecuteCuttingPlan'],
  'GET material-conversions': read('MATERIAL_CONVERSIONS'),
  'POST material-conversions': ['MATERIAL_CONVERSIONS', 'canRunMaterialConversion'],
  'POST material-conversions/[id]/post': ['MATERIAL_CONVERSIONS', 'canRunMaterialConversion'],
  'GET vendor-returns': read('VENDOR_RETURNS'),
  'POST vendor-returns': vendorReturn,
  'POST vendor-returns/[id]/approve': vendorReturn,
  'POST vendor-returns/[id]/reject': vendorReturn,
  'POST vendor-returns/[id]/returned': vendorReturn,

  // ── Maintenance and vehicles ──
  'GET work-orders': read('MAINTENANCE'),
  'POST work-orders': write('MAINTENANCE'),
  'GET work-orders/[id]': read('MAINTENANCE'),
  'PUT work-orders/[id]': write('MAINTENANCE'),
  'DELETE work-orders/[id]': remove('MAINTENANCE'),
  'POST work-orders/[id]/start': write('MAINTENANCE'),
  'POST work-orders/[id]/transition': write('MAINTENANCE'),
  'POST work-orders/[id]/consume-parts': write('MAINTENANCE'),
  'POST work-orders/[id]/approve': write('MAINTENANCE'),
  'POST work-orders/[id]/close': write('MAINTENANCE'),
  'POST sites/[id]/maintenance/downtimes': write('DOWNTIME'),
  'POST sites/[id]/maintenance/work-orders/[woId]/transition': write('MAINTENANCE'),
  'POST sites/[id]/maintenance/work-orders/[woId]/consume-parts': write('MAINTENANCE'),
  'POST sites/[id]/maintenance/work-orders/[woId]/approve': write('MAINTENANCE'),
  'GET downtime-events': read('DOWNTIME'),
  'POST downtime-events': write('DOWNTIME'),
  'GET pm-schedules': read('MAINTENANCE'),
  'POST pm-schedules': write('MAINTENANCE'),
  'GET pm-templates': read('MAINTENANCE'),
  'POST pm-templates': write('MAINTENANCE'),
  'GET vehicles': read('VEHICLE_LIFE'),
  'POST vehicles': write('VEHICLE_LIFE'),
  'GET vehicles/[id]/installed-items': read('VEHICLE_LIFE'),
  'GET vehicles/[id]/hour-readings': read('VEHICLE_LIFE'),
  'POST vehicles/[id]/hour-readings': write('VEHICLE_LIFE'), // corrections also need canDelete, see route
  'GET installations': read('VEHICLE_LIFE'),
  'POST installations': write('VEHICLE_LIFE'),
  'GET installations/[id]': read('VEHICLE_LIFE'),
  'POST installations/[id]/failures': write('VEHICLE_LIFE'),
  'POST installations/[id]/remove': write('VEHICLE_LIFE'),
  'POST installations/[id]/replace': write('VEHICLE_LIFE'),
  'POST inventory/issues/[id]/install': write('VEHICLE_LIFE'),

  // ── Reports ──
  'GET reports/deadstock': read('INVENTORY_LIVE'),
  'GET reports/po-ageing': read('PURCHASE_REPORTS'),
  'GET reports/monthly-bills': read('PURCHASE_REPORTS'),
  'GET reports/vendor-price-comparison': read('PURCHASE_REPORTS'),
  'GET reports/maintenance-kpis': read('MAINTENANCE_REPORTS'),
  'GET reports/item-reliability': read('MAINTENANCE_REPORTS'),
  'GET reports/premature-failures': read('MAINTENANCE_REPORTS'),
  'GET reports/vehicle-item-life-dashboard': read('MAINTENANCE_REPORTS'),

  // ── Other ──
  'GET notifications': 'SIGNED_IN',
  'PATCH notifications': 'SIGNED_IN',
  'POST system/format': 'SUPER_ADMIN', // wipes the whole database
};

/** The permissions that make a difference for each feature. The rest are not offered on screen. */
export const FEATURE_CAPABILITIES = Object.fromEntries(
  ERP_MODULES.map(({ key }) => [key, new Set<PermissionCapability>(['canAccess', 'canRead'])])
) as Record<ErpModuleKey, Set<PermissionCapability>>;
for (const rule of Object.values(ACCESS_POLICY)) {
  for (const [feature, capability] of permissionsOf(rule)) FEATURE_CAPABILITIES[feature].add(capability);
}
FEATURE_CAPABILITIES.VEHICLE_LIFE.add('canDelete'); // meter corrections, checked inside the route

const COMPILED = Object.entries(ACCESS_POLICY)
  .map(([key, rule]) => {
    const [method, route] = key.split(' ');
    const segments = route.split('/');
    return { method, segments, rule, dynamic: segments.filter((s) => s.startsWith('[')).length };
  })
  // Fixed paths win over [id] paths, as in Next.js.
  .sort((a, b) => a.dynamic - b.dynamic);

export function findAccessRule(method: string, pathname: string): AccessRule | null {
  const segments = pathname.replace(/^\/api\/v1\//, '').replace(/\/+$/, '').split('/');
  const verb = method === 'HEAD' ? 'GET' : method;
  const hit = COMPILED.find(
    (r) =>
      r.method === verb &&
      r.segments.length === segments.length &&
      r.segments.every((s, i) => s.startsWith('[') || s === segments[i])
  );
  return hit ? hit.rule : null;
}
