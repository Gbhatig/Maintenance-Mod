import './helpers/alias';
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { db } from './helpers/prisma-mock';
import { verifyPassword } from '../src/lib/password';
import {
  PermissionError,
  assertPermission,
  createAndProvisionEmployee,
  updateEmployeePermissions,
} from '../src/lib/employee-provisioning-service';
import { postMovement } from '../src/lib/stock-service';

let roleTemplates: Map<string, any>;
let employeeUsers: Map<string, any>;
let permissionGrants: Map<string, any>;
let accessAuditLogs: any[];
let origTx: any;

beforeEach(() => {
  const s = db.state;
  s.inventory = new Map();
  s.ledger = [];

  roleTemplates = new Map();
  employeeUsers = new Map();
  permissionGrants = new Map();
  accessAuditLogs = [];

  const p: any = db.prisma;
  origTx = p.$transaction;

  const grantKey = (uId: string, sId: string, mod: string) => `${uId}|${sId}|${mod}`;

  const iamMethods = {
    roleTemplate: {
      findMany: async () => [...roleTemplates.values()].filter((r) => !r.isDeleted),
      findUnique: async ({ where }: any) => {
        if (where.id) return roleTemplates.get(where.id) || null;
        if (where.code) {
          return [...roleTemplates.values()].find((r) => r.code === where.code) || null;
        }
        return null;
      },
      create: async ({ data }: any) => {
        const rec = { id: `rt-${roleTemplates.size + 1}`, ...data };
        roleTemplates.set(rec.id, rec);
        return rec;
      },
    },
    employeeUser: {
      count: async () => employeeUsers.size,
      findUnique: async ({ where }: any) => {
        if (where.id) return employeeUsers.get(where.id) || null;
        if (where.employeeCode) {
          return (
            [...employeeUsers.values()].find((u) => u.employeeCode === where.employeeCode) || null
          );
        }
        return null;
      },
      create: async ({ data }: any) => {
        const rec = { id: `eu-${employeeUsers.size + 1}`, ...data };
        employeeUsers.set(rec.id, rec);
        return rec;
      },
    },
    userPermissionGrant: {
      findUnique: async ({ where }: any) => {
        const k = where.employeeUserId_siteId_moduleKey;
        if (k) return permissionGrants.get(grantKey(k.employeeUserId, k.siteId, k.moduleKey)) || null;
        return null;
      },
      create: async ({ data }: any) => {
        const rec = { id: `upg-${permissionGrants.size + 1}`, ...data };
        permissionGrants.set(grantKey(rec.employeeUserId, rec.siteId, rec.moduleKey), rec);
        return rec;
      },
      update: async ({ where, data }: any) => {
        const existing = [...permissionGrants.values()].find((g) => g.id === where.id);
        const updated = { ...existing, ...data };
        permissionGrants.set(
          grantKey(updated.employeeUserId, updated.siteId, updated.moduleKey),
          updated
        );
        return updated;
      },
    },
    accessAuditLog: {
      create: async ({ data }: any) => {
        const rec = { id: `aal-${accessAuditLogs.length + 1}`, createdAt: new Date(), ...data };
        accessAuditLogs.push(rec);
        return rec;
      },
    },
  };

  Object.assign(p, iamMethods);
  p.$transaction = async (fn: (tx: any) => Promise<any>) => fn(p);
});

afterEach(() => {
  (db.prisma as any).$transaction = origTx;
});

test('createAndProvisionEmployee auto-generates credentials, seeds 8 module grants, and writes audit log', async () => {
  const res = await createAndProvisionEmployee(db.prisma, {
    name: 'Rohan Mehta',
    email: 'rohan@plant.in',
    siteId: 's1',
    department: 'Stores',
    roleTemplateCode: 'STORE_KEEPER',
    actor: 'Admin',
  });

  assert.equal(res.employeeUser.employeeCode, 'EMP-0001');
  assert.equal(res.employeeUser.username, 'rohan.mehta.emp0001');
  assert.equal(res.employeeUser.mustResetPassword, true);
  assert.equal(await verifyPassword(res.temporaryPassword, res.employeeUser.passwordHash), true);
  assert.equal(res.grants.length, 8);
  assert.equal(accessAuditLogs.length, 1);
  assert.equal(accessAuditLogs[0].action, 'PROVISIONED');

  // STORE_KEEPER has canPostStockMovement on INVENTORY_LIVE, but NOT canApprovePO on PURCHASE_ORDERS
  await assertPermission(db.prisma, {
    employeeUserId: res.employeeUser.id,
    siteId: 's1',
    moduleKey: 'INVENTORY_LIVE',
    capability: 'canPostStockMovement',
  });

  await assert.rejects(
    () =>
      assertPermission(db.prisma, {
        employeeUserId: res.employeeUser.id,
        siteId: 's1',
        moduleKey: 'PURCHASE_ORDERS',
        capability: 'canApprovePO',
      }),
    (err: any) => err instanceof PermissionError && err.status === 403
  );
});

test('updateEmployeePermissions applies live overrides, flags isCustomOverride, and guards postMovement()', async () => {
  const provisioned = await createAndProvisionEmployee(db.prisma, {
    name: 'Anita Rao',
    siteId: 's1',
    department: 'Audit',
    roleTemplateCode: 'AUDITOR_READONLY',
    actor: 'Admin',
  });

  // AUDITOR_READONLY cannot post stock movements
  await assert.rejects(
    () =>
      postMovement(db.prisma as any, {
        itemId: 'i1',
        warehouseId: 'w1',
        stage: 'RM',
        qtyChange: 10,
        movementType: 'GRN',
        permissionContext: {
          employeeUserId: provisioned.employeeUser.id,
          siteId: 's1',
          moduleKey: 'INVENTORY_LIVE',
        },
      }),
    (err: any) => err instanceof PermissionError && err.status === 403
  );
  assert.equal(db.state.ledger.length, 0);

  // Override: grant canWrite + canPostStockMovement on INVENTORY_LIVE
  const updated = await updateEmployeePermissions(db.prisma, {
    employeeUserId: provisioned.employeeUser.id,
    siteId: 's1',
    actor: 'PlantAdmin',
    patches: [
      {
        moduleKey: 'INVENTORY_LIVE',
        flags: { canAccess: true, canRead: true, canWrite: true, canPostStockMovement: true },
      },
    ],
  });

  assert.equal(updated[0].isCustomOverride, true);
  assert.equal(accessAuditLogs[accessAuditLogs.length - 1].action, 'PERMISSION_UPDATED');

  // Now postMovement succeeds and records ledger entry
  await postMovement(db.prisma as any, {
    itemId: 'i1',
    warehouseId: 'w1',
    stage: 'RM',
    qtyChange: 10,
    movementType: 'GRN',
    permissionContext: {
      employeeUserId: provisioned.employeeUser.id,
      siteId: 's1',
      moduleKey: 'INVENTORY_LIVE',
    },
  });
  assert.equal(db.state.ledger.length, 1);

  // Revoke canPostStockMovement -> immediately blocked again
  await updateEmployeePermissions(db.prisma, {
    employeeUserId: provisioned.employeeUser.id,
    siteId: 's1',
    actor: 'PlantAdmin',
    patches: [
      {
        moduleKey: 'INVENTORY_LIVE',
        flags: { canPostStockMovement: false },
      },
    ],
  });

  await assert.rejects(
    () =>
      postMovement(db.prisma as any, {
        itemId: 'i1',
        warehouseId: 'w1',
        stage: 'RM',
        qtyChange: 5,
        movementType: 'GRN',
        permissionContext: {
          employeeUserId: provisioned.employeeUser.id,
          siteId: 's1',
          moduleKey: 'INVENTORY_LIVE',
        },
      }),
    (err: any) => err instanceof PermissionError && err.status === 403
  );
});
