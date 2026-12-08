/**
 * Small in-memory stand-in for the parts of Prisma the stock code uses.
 * It supports a rollback: if the function passed to $transaction throws,
 * all state is restored, like a real database transaction.
 *
 * It only understands the query shapes the code under test uses
 * (equality, { not }, { in }, { gte }, { gt }, increment / decrement).
 */
export function createFakeDb() {
  const state: any = {
    inventory: new Map<string, any>(), // key: item|warehouse|stage
    ledger: [] as any[],
    txns: new Map<string, any>(),
    items: new Map<string, any>(),
    pos: new Map<string, any>(),
    poItems: [] as any[],
    warehouses: new Map<string, any>(),
    machines: new Map<string, any>(),
    vendorReturns: new Map<string, any>(),
    conversions: new Map<string, any>(),
    cuttingPlans: new Map<string, any>(),
    reservations: new Map<string, any>(),
    postings: new Map<string, any>(),
    indents: new Map<string, any>(),
    indentItems: [] as any[],
  };
  let seq = 0;
  const nextTime = () => new Date(1_700_000_000_000 + ++seq * 1000);
  const keyOf = (w: any) => `${w.itemId}|${w.warehouseId}|${w.stage}`;
  const clone = (x: any) => (x === null || x === undefined ? x : structuredClone(x));

  /** Does a value satisfy a Prisma-style condition? */
  const test = (value: any, cond: any): boolean => {
    if (cond === false) return !value; // a missing flag counts as false, like a column default
    if (cond === null || typeof cond !== 'object' || cond instanceof Date) return value === cond;
    if ('not' in cond && value === cond.not) return false;
    if ('in' in cond && !cond.in.includes(value)) return false;
    if ('gte' in cond && !(value >= cond.gte)) return false;
    if ('gt' in cond && !(value > cond.gt)) return false;
    return true;
  };
  const matches = (row: any, where: any = {}) =>
    Object.entries(where).every(([k, cond]) => test(row[k], cond));

  const applyData = (row: any, data: any) => {
    for (const [k, v] of Object.entries<any>(data)) {
      if (v && typeof v === 'object' && !(v instanceof Date) && ('increment' in v || 'decrement' in v)) {
        row[k] = (row[k] ?? 0) + (v.increment ?? 0) - (v.decrement ?? 0);
      } else {
        row[k] = v;
      }
    }
    return row;
  };

  const invByIdOrKey = (where: any) =>
    where.id
      ? [...state.inventory.values()].find((r) => r.id === where.id)
      : state.inventory.get(keyOf(where.itemId_warehouseId_stage));

  /** Generic helpers for tables kept in a Map by id. */
  const mapTable = (name: string, opts: { include?: (row: any, include: any) => void } = {}) => ({
    findUnique: async ({ where, include }: any) => {
      const row = state[name].get(where.id);
      if (!row) return null;
      const out = clone(row);
      if (include && opts.include) opts.include(out, include);
      return out;
    },
    findUniqueOrThrow: async (args: any) => {
      const r = await (tx as any)[tableKey[name]].findUnique(args);
      if (!r) throw new Error('Record not found');
      return r;
    },
    findFirst: async ({ where }: any) => {
      const row = [...state[name].values()].find((r) => matches(r, where));
      return clone(row ?? null);
    },
    findMany: async ({ where, orderBy }: any = {}) => {
      let rows = [...state[name].values()].filter((r) => matches(r, where));
      if (orderBy?.createdAt === 'asc') rows.sort((a, b) => a.createdAt - b.createdAt);
      return rows.map(clone);
    },
    updateMany: async ({ where, data }: any) => {
      const rows = [...state[name].values()].filter((r) => matches(r, where));
      rows.forEach((r) => applyData(r, data));
      return { count: rows.length };
    },
    update: async ({ where, data }: any) => {
      const row = state[name].get(where.id);
      applyData(row, data);
      return clone(row);
    },
  });
  const tableKey: Record<string, string> = {
    txns: 'inventoryTransaction',
    reservations: 'stockReservation',
    vendorReturns: 'vendorReturn',
    conversions: 'materialConversion',
    cuttingPlans: 'cuttingPlan',
  };

  const tx: any = {
    $queryRaw: async () => [],

    liveInventory: {
      findUnique: async ({ where }: any) => clone(invByIdOrKey(where) ?? null),
      findMany: async ({ where = {}, include }: any = {}) => {
        const rows = [...state.inventory.values()].filter((r) => {
          if (where.stage && r.stage !== where.stage) return false;
          if (where.reorderLevel && !test(r.reorderLevel, where.reorderLevel)) return false;
          const item = state.items.get(r.itemId);
          if (where.item) {
            if (where.item.isDeleted !== undefined && !!item?.isDeleted !== where.item.isDeleted) return false;
            if (where.item.itemType && !test(item?.itemType, where.item.itemType)) return false;
          }
          const wh = state.warehouses.get(r.warehouseId);
          if (where.warehouse?.siteId && wh?.siteId !== where.warehouse.siteId) return false;
          return true;
        });
        return rows.map((r) => {
          const out = clone(r);
          if (include?.item) out.item = clone(state.items.get(r.itemId));
          if (include?.warehouse) {
            out.warehouse = clone(state.warehouses.get(r.warehouseId));
            out.warehouse.site = { id: out.warehouse.siteId, name: `Site ${out.warehouse.siteId}` };
          }
          return out;
        });
      },
      upsert: async ({ where, update, create }: any) => {
        const k = keyOf(where.itemId_warehouseId_stage);
        const row = state.inventory.get(k);
        if (row) {
          applyData(row, update);
          return clone(row);
        }
        const created = { id: `inv${++seq}`, booked: 0, ...create };
        state.inventory.set(k, created);
        return clone(created);
      },
      updateMany: async ({ where, data }: any) => {
        const row = state.inventory.get(keyOf(where));
        if (!row || row.currentStock < where.currentStock.gte) return { count: 0 };
        applyData(row, data);
        return { count: 1 };
      },
      update: async ({ where, data }: any) => {
        const row = invByIdOrKey(where);
        applyData(row, data);
        return clone(row);
      },
    },

    stockLedger: {
      create: async ({ data }: any) => {
        const row = { id: `led${++seq}`, ...data };
        state.ledger.push(row);
        return clone(row);
      },
    },

    stockPosting: {
      create: async ({ data }: any) => {
        const k = `${data.refType}|${data.refId}`;
        if (state.postings.has(k)) throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
        state.postings.set(k, { id: `post${++seq}`, ...data });
        return clone(state.postings.get(k));
      },
    },

    stockReservation: {
      ...mapTable('reservations'),
      create: async ({ data }: any) => {
        const row = { id: `rsv${++seq}`, createdAt: nextTime(), ...data };
        state.reservations.set(row.id, row);
        return clone(row);
      },
    },

    inventoryTransaction: {
      ...mapTable('txns', {
        include: (out, include) => {
          if (include.item) out.item = clone(state.items.get(out.itemId) ?? null);
        },
      }),
    },

    vendorReturn: {
      ...mapTable('vendorReturns', {
        include: (out, include) => {
          if (include.item) out.item = clone(state.items.get(out.itemId) ?? null);
        },
      }),
    },

    materialConversion: {
      ...mapTable('conversions', {
        include: (out, include) => {
          if (include.machine) out.machine = clone(state.machines.get(out.machineId) ?? null);
        },
      }),
    },

    cuttingPlan: {
      ...mapTable('cuttingPlans', {
        include: (out, include) => {
          if (include.stockItem) out.stockItem = clone(state.items.get(out.stockItemId) ?? null);
        },
      }),
    },

    warehouse: mapTable('warehouses'),
    item: mapTable('items'),

    purchaseOrder: {
      findUnique: async ({ where }: any) => clone(state.pos.get(where.id) ?? null),
      update: async ({ where, data }: any) => {
        const po = state.pos.get(where.id);
        Object.assign(po, data);
        return clone(po);
      },
    },

    purchaseIndent: {
      create: async ({ data }: any) => {
        const { items, ...rest } = data;
        const indent = { id: `ind${++seq}`, ...rest };
        state.indents.set(indent.id, indent);
        const lines = (items?.create ?? []).map((l: any) => ({ id: `indl${++seq}`, indentId: indent.id, ...l }));
        state.indentItems.push(...lines);
        return { ...clone(indent), items: clone(lines) };
      },
    },

    purchaseIndentItem: {
      findMany: async ({ where }: any) => {
        const rows = state.indentItems.filter((l: any) => {
          const indent = state.indents.get(l.indentId);
          return (
            test(l.itemId, where.itemId) &&
            !!indent?.isDeleted === where.indent.isDeleted &&
            test(indent?.siteId, where.indent.siteId) &&
            test(indent?.status, where.indent.status)
          );
        });
        return rows.map((l: any) => ({ ...clone(l), indent: { siteId: state.indents.get(l.indentId).siteId } }));
      },
    },

    purchaseOrderItem: {
      findMany: async ({ where }: any) => {
        const rows = state.poItems.filter((l: any) => {
          const po = state.pos.get(l.purchaseOrderId);
          if (!po) return false;
          if (where?.itemId && !test(l.itemId, where.itemId)) return false;
          if (where?.purchaseOrder) {
            if (where.purchaseOrder.isDeleted !== undefined && !!po.isDeleted !== where.purchaseOrder.isDeleted) {
              return false;
            }
            if (where.purchaseOrder.siteId && !test(po.siteId, where.purchaseOrder.siteId)) {
              return false;
            }
            if (where.purchaseOrder.linkedIndentId && !test(po.linkedIndentId, where.purchaseOrder.linkedIndentId)) {
              return false;
            }
          }
          return true;
        });
        return rows.map((l: any) => ({
          ...clone(l),
          purchaseOrder: { siteId: state.pos.get(l.purchaseOrderId)?.siteId ?? null },
        }));
      },
    },
  };

  const prisma: any = {
    ...tx,
    $transaction: async (fn: (t: any) => Promise<any>) => {
      const snapshot = structuredClone(state);
      try {
        return await fn(tx);
      } catch (err) {
        for (const k of Object.keys(snapshot)) state[k] = snapshot[k];
        throw err;
      }
    },
  };

  return { state, prisma };
}
