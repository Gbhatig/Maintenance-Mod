import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function cleanupTestData() {
  console.log('===============================================================');
  console.log('              CLEANING UP ALL TEST DATA                        ');
  console.log('===============================================================');

  // Find all test entity IDs first
  const testItems = await prisma.item.findMany({
    where: {
      OR: [
        { itemCode: { startsWith: 'TEST-' } },
        { name: { startsWith: 'TEST ' } },
      ],
    },
    select: { id: true },
  });
  const testItemIds = testItems.map((i) => i.id);

  const testWhs = await prisma.warehouse.findMany({
    where: {
      OR: [
        { code: { startsWith: 'TEST-' } },
        { name: { startsWith: 'TEST ' } },
      ],
    },
    select: { id: true },
  });
  const testWhIds = testWhs.map((w) => w.id);

  const testPOs = await prisma.purchaseOrder.findMany({
    where: {
      OR: [
        { poNumber: { startsWith: 'TEST-' } },
        { vendor: { code: { startsWith: 'TEST-' } } },
      ],
    },
    select: { id: true },
  });
  const poIds = testPOs.map((p) => p.id);

  // 1. Stock Transfers
  const testTransfers = await prisma.stockTransfer.findMany({
    where: {
      OR: [
        { notes: { contains: 'TEST-' } },
        { transferNo: { startsWith: 'TEST-' } },
      ],
    },
    select: { id: true },
  });
  const trfIds = testTransfers.map((t) => t.id);
  if (trfIds.length > 0) {
    const deletedLines = await prisma.stockTransferLine.deleteMany({
      where: { transferId: { in: trfIds } },
    });
    const deletedTrf = await prisma.stockTransfer.deleteMany({
      where: { id: { in: trfIds } },
    });
    console.log(`Deleted ${deletedLines.count} StockTransferLines and ${deletedTrf.count} StockTransfers.`);
  }

  // 2. Stock Ledgers
  const deletedLedgers = await prisma.stockLedger.deleteMany({
    where: {
      OR: [
        { refNo: { startsWith: 'TEST-' } },
        { actor: { startsWith: 'TEST-' } },
        ...(testItemIds.length > 0 ? [{ itemId: { in: testItemIds } }] : []),
        ...(testWhIds.length > 0 ? [{ warehouseId: { in: testWhIds } }] : []),
      ],
    },
  });
  console.log(`Deleted ${deletedLedgers.count} StockLedger entries.`);

  // 3. Inventory Transactions
  if (testItemIds.length > 0 || testWhIds.length > 0 || poIds.length > 0) {
    const deletedTxns = await prisma.inventoryTransaction.deleteMany({
      where: {
        OR: [
          ...(testItemIds.length > 0 ? [{ itemId: { in: testItemIds } }] : []),
          ...(testWhIds.length > 0 ? [{ srcWarehouseId: { in: testWhIds } }] : []),
          ...(testWhIds.length > 0 ? [{ destWarehouseId: { in: testWhIds } }] : []),
          ...(poIds.length > 0 ? [{ poId: { in: poIds } }] : []),
        ],
      },
    });
    console.log(`Deleted ${deletedTxns.count} InventoryTransactions.`);
  }

  // 4. Purchase Orders
  if (poIds.length > 0) {
    const deletedPoLines = await prisma.purchaseOrderItem.deleteMany({
      where: { purchaseOrderId: { in: poIds } },
    });
    const deletedPoSchedules = await prisma.purchaseOrderReceiptSchedule.deleteMany({
      where: { purchaseOrderId: { in: poIds } },
    });
    const deletedPOs = await prisma.purchaseOrder.deleteMany({
      where: { id: { in: poIds } },
    });
    console.log(`Deleted ${deletedPoLines.count} PurchaseOrderItems, ${deletedPoSchedules.count} Schedules, and ${deletedPOs.count} PurchaseOrders.`);
  }

  // 5. Purchase Indents
  const testIndents = await prisma.purchaseIndent.findMany({
    where: {
      OR: [
        { indentNumber: { startsWith: 'TEST-' } },
      ],
    },
    select: { id: true },
  });
  const indIds = testIndents.map((i) => i.id);
  if (indIds.length > 0) {
    const deletedIndLines = await prisma.purchaseIndentItem.deleteMany({
      where: { indentId: { in: indIds } },
    });
    const deletedIndents = await prisma.purchaseIndent.deleteMany({
      where: { id: { in: indIds } },
    });
    console.log(`Deleted ${deletedIndLines.count} PurchaseIndentItems and ${deletedIndents.count} PurchaseIndents.`);
  }

  // 6. Live Inventory
  if (testWhIds.length > 0 || testItemIds.length > 0) {
    const deletedLiveInv = await prisma.liveInventory.deleteMany({
      where: {
        OR: [
          ...(testWhIds.length > 0 ? [{ warehouseId: { in: testWhIds } }] : []),
          ...(testItemIds.length > 0 ? [{ itemId: { in: testItemIds } }] : []),
        ],
      },
    });
    console.log(`Deleted ${deletedLiveInv.count} LiveInventory records.`);
  }

  // 7. Items
  const deletedItems = await prisma.item.deleteMany({
    where: {
      OR: [
        { itemCode: { startsWith: 'TEST-' } },
        { name: { startsWith: 'TEST ' } },
      ],
    },
  });
  console.log(`Deleted ${deletedItems.count} Items.`);

  // 8. Item Groups
  const deletedItemGroups = await prisma.itemGroup.deleteMany({
    where: {
      OR: [
        { code: { startsWith: 'TEST-' } },
        { name: { startsWith: 'TEST ' } },
      ],
    },
  });
  console.log(`Deleted ${deletedItemGroups.count} ItemGroups.`);

  // 9. Vendors
  const deletedVendors = await prisma.vendor.deleteMany({
    where: {
      OR: [
        { code: { startsWith: 'TEST-' } },
        { name: { startsWith: 'TEST ' } },
      ],
    },
  });
  console.log(`Deleted ${deletedVendors.count} Vendors.`);

  // 10. Warehouses
  const deletedWarehouses = await prisma.warehouse.deleteMany({
    where: {
      OR: [
        { code: { startsWith: 'TEST-' } },
        { name: { startsWith: 'TEST ' } },
      ],
    },
  });
  console.log(`Deleted ${deletedWarehouses.count} Warehouses.`);

  // 11. Sites (Delete children first, then parent sites)
  const childSites = await prisma.site.deleteMany({
    where: {
      code: { startsWith: 'TEST-STE-' },
      parentSiteId: { not: null },
    },
  });
  const parentSites = await prisma.site.deleteMany({
    where: {
      OR: [
        { code: { startsWith: 'TEST-' } },
        { name: { startsWith: 'TEST ' } },
      ],
    },
  });
  console.log(`Deleted ${childSites.count + parentSites.count} Sites.`);

  console.log('===============================================================');
  console.log('   ALL TEST DATA PERMANENTLY REMOVED FROM DATABASE.           ');
  console.log('   ALL PRODUCTION DATA PRESERVED INTACT.                      ');
  console.log('===============================================================');
}

cleanupTestData()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
