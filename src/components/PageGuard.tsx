'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { useCurrentUser } from '@/context/UserContext';
import { ERP_MODULES, type ErpModuleKey } from '@/lib/iam-constants';

/** The features a page belongs to. Being able to view any one of them opens the page. */
const PAGES: Array<[string, ErpModuleKey[]]> = [
  ['/dashboard', ['DASHBOARD']],
  ['/masters/access', ['ACCESS_CONTROL']],
  ['/masters/employees', ['MASTERS_EMPLOYEES']],
  ['/masters/items', ['MASTERS_ITEMS']],
  ['/masters/vendors', ['MASTERS_VENDORS']],
  ['/masters/sites', ['MASTERS_SITES']],
  ['/masters/machines', ['MACHINES']],
  ['/masters/shifts', ['SHIFTS_CALENDAR']],
  ['/masters/quality', ['QUALITY']],
  ['/masters/vehicle-life', ['VEHICLE_LIFE', 'MAINTENANCE_REPORTS']],
  ['/purchase-orders', ['PURCHASE_ORDERS', 'PURCHASE_INDENTS']],
  ['/indents', ['PURCHASE_INDENTS']],
  ['/inventory/live', ['INVENTORY_LIVE']],
  ['/inventory/transactions', ['STOCK_TRANSACTIONS']],
  ['/inventory/transfers', ['STOCK_TRANSFERS']],
  ['/inventory/cutting-plans', ['CUTTING_PLANS', 'MATERIAL_CONVERSIONS', 'VENDOR_RETURNS']],
  ['/inventory/vehicle-life', ['VEHICLE_LIFE', 'MAINTENANCE_REPORTS']],
  ['/maintenance/work-orders', ['MAINTENANCE']],
  ['/maintenance/downtime', ['DOWNTIME']],
  ['/maintenance/kpis', ['MAINTENANCE_REPORTS']],
];

/** Replaces a page the person may not view with a short explanation. The server checks every action itself. */
export default function PageGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const { ready, hasPermission } = useCurrentUser();
  const path = pathname === '/' ? '/dashboard' : pathname;
  const features = PAGES.find(([p]) => path === p || path.startsWith(`${p}/`))?.[1];
  if (!ready || !features || features.some((f) => hasPermission(f, 'canRead'))) return <>{children}</>;

  const names = features.map((f) => ERP_MODULES.find((m) => m.key === f)!.label).join(' or ');
  return (
    <div className="p-16 text-center">
      <h1 className="text-base font-bold text-slate-900">You do not have access to this page</h1>
      <p className="mt-1 text-sm text-slate-600">It needs access to {names}. Ask your administrator.</p>
    </div>
  );
}
