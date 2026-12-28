import type { ErpModuleKey, PermissionCapability } from './iam-constants';

/**
 * Who may do what: ONE rule per API action. Anything not listed here is refused.
 * tests/access-policy.test.ts fails when a route is added without a rule.
 *
 *  'SIGNED_IN'  any active account (lists that every screen needs)
 *  'ADMIN'      Plant Administrator only
 *  [module, capability]  the permission needed, as set on the employee's permission matrix
 */
export type AccessRule = 'SIGNED_IN' | 'ADMIN' | [ErpModuleKey, PermissionCapability];

const read = (m: ErpModuleKey): AccessRule => [m, 'canRead'];
const write = (m: ErpModuleKey): AccessRule => [m, 'canWrite'];
const remove = (m: ErpModuleKey): AccessRule => [m, 'canDelete'];
const bulk = (m: ErpModuleKey): AccessRule => [m, 'canBulkCsvImportExport'];
const stock: AccessRule = ['INVENTORY_LIVE', 'canPostStockMovement'];
const approvePo: AccessRule = ['PURCHASE_ORDERS', 'canApprovePO'];
const vendorReturn: AccessRule = ['CUTTING_PLANS', 'canProcessVendorReturn'];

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
  'POST machines': write('MASTERS_SITES'),
  'PUT machines/[id]': write('MASTERS_SITES'),
  'DELETE machines/[id]': remove('MASTERS_SITES'),
  'POST machines/[id]/parameters': write('MASTERS_SITES'),
  'POST machines/[id]/production-params': write('MASTERS_SITES'),
  'GET shifts': 'SIGNED_IN',
  'POST shifts': write('MASTERS_SITES'),
  'PUT shifts/[id]': write('MASTERS_SITES'),
  'DELETE shifts/[id]': remove('MASTERS_SITES'),
  'GET plant-holidays': 'SIGNED_IN',
  'POST plant-holidays': write('MASTERS_SITES'),
  'PUT plant-holidays/[id]': write('MASTERS_SITES'),
  'DELETE plant-holidays/[id]': remove('MASTERS_SITES'),
  'GET plant-schedules': 'SIGNED_IN',
  'POST plant-schedules': write('MASTERS_SITES'),

  // ── Employees and accounts ──
  'GET employees': 'SIGNED_IN', // names only, unless allowed to view the Employees module
  'POST employees': write('MASTERS_EMPLOYEES'),
  'POST employees/bulk': bulk('MASTERS_EMPLOYEES'),
  'PUT employees/[id]': write('MASTERS_EMPLOYEES'),
  'DELETE employees/[id]': remove('MASTERS_EMPLOYEES'),
  'GET employees/[id]/leaves': read('MASTERS_EMPLOYEES'),
  'GET leaves': read('MASTERS_EMPLOYEES'),
  'POST leaves': write('MASTERS_EMPLOYEES'),
  'PUT leaves/[id]': write('MASTERS_EMPLOYEES'),
  'DELETE leaves/[id]': remove('MASTERS_EMPLOYEES'),
  'GET attendance-punches': read('MASTERS_EMPLOYEES'),
  'POST attendance-punches': 'ADMIN',
  'GET biometric-devices': 'ADMIN', // shows serial numbers, which are all a terminal needs to send punches
  'POST biometric-devices': 'ADMIN',
  'PATCH biometric-devices': 'ADMIN',
  'GET departments': 'SIGNED_IN',
  'GET roles': 'SIGNED_IN',
  'GET iam/roles': 'SIGNED_IN',
  'GET iam/employees': read('MASTERS_EMPLOYEES'),
  'POST iam/employees': 'ADMIN',
  'PATCH iam/employees/[id]': 'ADMIN',
  'POST iam/employees/[id]/reset-password': 'ADMIN',
  'GET iam/employees/[id]/permissions': read('MASTERS_EMPLOYEES'),
  'PUT iam/employees/[id]/permissions': 'ADMIN',

  // ── Purchasing ──
  'GET purchase-indents': read('PURCHASE_ORDERS'),
  'POST purchase-indents': write('PURCHASE_ORDERS'),
  'GET purchase-indents/[id]': read('PURCHASE_ORDERS'),
  'PATCH purchase-indents/[id]': write('PURCHASE_ORDERS'),
  'DELETE purchase-indents/[id]': remove('PURCHASE_ORDERS'),
  'POST purchase-indents/[id]/approve': approvePo,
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
  'GET vendor-bills': read('PURCHASE_ORDERS'),
  'POST vendor-bills': write('PURCHASE_ORDERS'),
  'POST vendor-bills/[id]/match': approvePo,
  'POST vendor-bills/[id]/pay': 'ADMIN',
  'GET approvals': read('PURCHASE_ORDERS'),
  'POST approvals': 'ADMIN',
  'GET revisions': read('PURCHASE_ORDERS'),

  // ── Stock ──
  'GET dashboard': read('INVENTORY_LIVE'),
  'GET live-inventory': read('INVENTORY_LIVE'),
  'POST live-inventory': stock,
  'DELETE live-inventory': remove('INVENTORY_LIVE'),
  'PUT live-inventory/[id]': stock,
  'DELETE live-inventory/[id]': remove('INVENTORY_LIVE'),
  'POST live-inventory/bulk-adjust': stock,
  'GET transactions': read('INVENTORY_LIVE'),
  'POST transactions': write('INVENTORY_LIVE'),
  'POST transactions/[id]/iqc': write('INVENTORY_LIVE'),
  'POST transactions/[id]/approve': stock,
  'GET stock/ledger': read('INVENTORY_LIVE'),
  'GET stock/reconcile': read('INVENTORY_LIVE'),
  'GET stock/adjustments': read('INVENTORY_LIVE'),
  'POST stock/adjustments': stock,
  'GET stock/transfers': read('INVENTORY_LIVE'),
  'POST stock/transfers': stock,
  'GET stock/reservations': read('INVENTORY_LIVE'),
  'POST stock/reservations': stock,
  'POST stock/reservations/[id]/release': stock,
  'POST stock/reversals': remove('INVENTORY_LIVE'),
  'GET stock/reorder': read('INVENTORY_LIVE'),
  'POST stock/reorder': write('INVENTORY_LIVE'),
  'GET workshops': 'SIGNED_IN',
  'POST workshops': write('INVENTORY_LIVE'),
  'GET quality-inspections': read('INVENTORY_LIVE'),
  'POST quality-inspections': stock,
  'POST quality-inspections/[id]/complete': stock,
  'GET quality-issues': read('INVENTORY_LIVE'),
  'POST quality-issues': write('INVENTORY_LIVE'),
  'DELETE quality-issues': remove('INVENTORY_LIVE'),
  'PUT quality-issues/[id]': write('INVENTORY_LIVE'),
  'DELETE quality-issues/[id]': remove('INVENTORY_LIVE'),

  // ── Cutting, conversions, vendor returns ──
  'GET cutting-plans': read('CUTTING_PLANS'),
  'POST cutting-plans': write('CUTTING_PLANS'),
  'POST cutting-plans/[id]/consume': ['CUTTING_PLANS', 'canExecuteCuttingPlan'],
  'GET material-conversions': read('CUTTING_PLANS'),
  'POST material-conversions': ['CUTTING_PLANS', 'canRunMaterialConversion'],
  'POST material-conversions/[id]/post': ['CUTTING_PLANS', 'canRunMaterialConversion'],
  'GET vendor-returns': read('CUTTING_PLANS'),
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
  'POST sites/[id]/maintenance/downtimes': write('MAINTENANCE'),
  'POST sites/[id]/maintenance/work-orders/[woId]/transition': write('MAINTENANCE'),
  'POST sites/[id]/maintenance/work-orders/[woId]/consume-parts': write('MAINTENANCE'),
  'POST sites/[id]/maintenance/work-orders/[woId]/approve': write('MAINTENANCE'),
  'GET downtime-events': read('MAINTENANCE'),
  'POST downtime-events': write('MAINTENANCE'),
  'GET pm-schedules': read('MAINTENANCE'),
  'POST pm-schedules': write('MAINTENANCE'),
  'GET pm-templates': read('MAINTENANCE'),
  'POST pm-templates': write('MAINTENANCE'),
  'GET vehicles': read('MAINTENANCE'),
  'POST vehicles': write('MAINTENANCE'),
  'GET vehicles/[id]/installed-items': read('MAINTENANCE'),
  'GET vehicles/[id]/hour-readings': read('MAINTENANCE'),
  'POST vehicles/[id]/hour-readings': write('MAINTENANCE'), // corrections: admin only, see route
  'GET installations': read('MAINTENANCE'),
  'POST installations': write('MAINTENANCE'),
  'GET installations/[id]': read('MAINTENANCE'),
  'POST installations/[id]/failures': write('MAINTENANCE'),
  'POST installations/[id]/remove': write('MAINTENANCE'),
  'POST installations/[id]/replace': write('MAINTENANCE'),
  'POST inventory/issues/[id]/install': write('MAINTENANCE'),

  // ── Reports ──
  'GET reports/deadstock': read('INVENTORY_LIVE'),
  'GET reports/po-ageing': read('PURCHASE_ORDERS'),
  'GET reports/monthly-bills': read('PURCHASE_ORDERS'),
  'GET reports/vendor-price-comparison': read('PURCHASE_ORDERS'),
  'GET reports/maintenance-kpis': read('MAINTENANCE'),
  'GET reports/item-reliability': read('MAINTENANCE'),
  'GET reports/premature-failures': read('MAINTENANCE'),
  'GET reports/vehicle-item-life-dashboard': read('MAINTENANCE'),

  // ── Other ──
  'GET notifications': 'SIGNED_IN',
  'PATCH notifications': 'SIGNED_IN',
  'POST system/format': 'ADMIN',
};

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
