import test from 'node:test';
import assert from 'node:assert/strict';
import { createFakeDb } from './helpers/fake-db';
import { runHypothesisTournament, buildReorderHypotheses } from '../scripts/co-scientist/harness';
import { metaReviewTournament } from '../scripts/co-scientist/meta-review';
import { computeReorderSuggestions } from '../src/lib/reorder-service';
import type { ReorderScenario } from '../src/lib/tournament/types';

function seedBaseItemAndWh(db: any, opts: { currentStock: number; booked?: number; reorderLevel: number; maxLevel: number }) {
  db.state.items.set('item-1', {
    id: 'item-1',
    itemCode: 'RM-STEEL-01',
    name: 'MS Plate 10mm',
    itemType: 'RAW_MATERIAL',
    unit: 'KG',
    isDeleted: false,
  });
  db.state.warehouses.set('wh-1', {
    id: 'wh-1',
    name: 'Central RM Store',
    siteId: 'site-1',
    site: { id: 'site-1', name: 'Central Plant' },
    isDeleted: false,
  });
  db.state.inventory.set('item-1|wh-1|RM', {
    id: 'inv-1',
    itemId: 'item-1',
    warehouseId: 'wh-1',
    stage: 'RM',
    currentStock: opts.currentStock,
    booked: opts.booked ?? 0,
    reorderLevel: opts.reorderLevel,
    maxLevel: opts.maxLevel,
  });
}

test('Co-Scientist Reorder Tournament: H3_HybridLeadTimeBuffered wins Elo & Meta-Review', async () => {
  const scenarios: ReorderScenario[] = [
    {
      id: 'S1_StandardReorder',
      description: 'Basic reorder below threshold with no open indents or reservations',
      // available = 40 <= 50, target = 150 -> shortage = 110
      expectedOptimalQty: 110,
      setup: (db) => {
        seedBaseItemAndWh(db, { currentStock: 40, reorderLevel: 50, maxLevel: 150 });
      },
    },
    {
      id: 'S2_PartialIndentReceived',
      description: 'Open PARTIALLY_RECEIVED indent for 80 where 50 was already received on linked PO',
      // available = 20 <= 50, target = 150 -> shortage = 130. Remaining open indent = 80 - 50 = 30 -> optimal = 100
      // H0 counts all 80 (suggests 50, under-ordering by 50). H1 & H3 deduct 50 received (suggest 100).
      expectedOptimalQty: 100,
      setup: (db) => {
        seedBaseItemAndWh(db, { currentStock: 20, reorderLevel: 50, maxLevel: 150 });
        db.state.indents.set('ind-1', {
          id: 'ind-1',
          siteId: 'site-1',
          status: 'PARTIALLY_RECEIVED',
          isDeleted: false,
        });
        db.state.indentItems.push({
          id: 'indl-1',
          indentId: 'ind-1',
          itemId: 'item-1',
          qtyPrimary: 80,
        });
        db.state.pos.set('po-1', {
          id: 'po-1',
          siteId: 'site-1',
          linkedIndentId: 'ind-1',
          isDeleted: false,
        });
        db.state.poItems.push({
          id: 'poi-1',
          purchaseOrderId: 'po-1',
          itemId: 'item-1',
          orderedQuantity: 80,
          receivedQuantity: 50,
        });
      },
    },
    {
      id: 'S3_ActiveStockReservation',
      description: 'Physical stock is 80 (above reorderLevel 50), but 60 is actively reserved for a sales order',
      // net available = 80 - 60 = 20 <= 50, target = 150 -> optimal = 130
      // H0 & H1 see 80 > 50 (suggest 0, under-ordering by 130). H2 & H3 see 20 <= 50 (suggest 130).
      expectedOptimalQty: 130,
      honorReservations: true,
      setup: (db) => {
        seedBaseItemAndWh(db, { currentStock: 80, reorderLevel: 50, maxLevel: 150 });
        db.state.reservations.set('rsv-1', {
          id: 'rsv-1',
          reservationNo: 'RSV-001',
          itemId: 'item-1',
          warehouseId: 'wh-1',
          stage: 'RM',
          qty: 60,
          qtyConsumed: 0,
          status: 'ACTIVE',
        });
      },
    },
    {
      id: 'S4_CombinedPartialIndentReservationAndLeadBuffer',
      description: 'Combined partial indent (40 of 60 received) + active reservation (50) + 20% lead-time buffer',
      // currentStock = 70, reserved = 50 -> available = 20 <= 50.
      // target = 150 + (50 * 0.20) = 160 -> shortage = 140.
      // open indent = 60 - 40 = 20 -> optimal = 120.
      expectedOptimalQty: 120,
      honorReservations: true,
      leadTimeSafetyFactor: 0.2,
      setup: (db) => {
        seedBaseItemAndWh(db, { currentStock: 70, reorderLevel: 50, maxLevel: 150 });
        db.state.reservations.set('rsv-2', {
          id: 'rsv-2',
          reservationNo: 'RSV-002',
          itemId: 'item-1',
          warehouseId: 'wh-1',
          stage: 'RM',
          qty: 50,
          qtyConsumed: 0,
          status: 'ACTIVE',
        });
        db.state.indents.set('ind-2', {
          id: 'ind-2',
          siteId: 'site-1',
          status: 'PARTIALLY_RECEIVED',
          isDeleted: false,
        });
        db.state.indentItems.push({
          id: 'indl-2',
          indentId: 'ind-2',
          itemId: 'item-1',
          qtyPrimary: 60,
        });
        db.state.pos.set('po-2', {
          id: 'po-2',
          siteId: 'site-1',
          linkedIndentId: 'ind-2',
          isDeleted: false,
        });
        db.state.poItems.push({
          id: 'poi-2',
          purchaseOrderId: 'po-2',
          itemId: 'item-1',
          orderedQuantity: 60,
          receivedQuantity: 40,
        });
      },
    },
  ];

  const report = await runHypothesisTournament(createFakeDb, scenarios, buildReorderHypotheses());
  const review = metaReviewTournament(report);

  assert.equal(report.winner.id, 'H3_HybridLeadTimeBuffered');
  assert.equal(review.approvedForPromotion, true);
  assert.equal(report.winner.scenariosPassed, 4);
  assert.equal(report.winner.underOrderCount, 0);
  assert.equal(report.winner.meanAbsoluteError, 0);
});

test('Promoted computeReorderSuggestions deducts partial PO receipts & honors active reservations', async () => {
  const db = createFakeDb();
  seedBaseItemAndWh(db, { currentStock: 70, reorderLevel: 50, maxLevel: 150 });
  db.state.reservations.set('rsv-p1', {
    id: 'rsv-p1',
    reservationNo: 'RSV-P1',
    itemId: 'item-1',
    warehouseId: 'wh-1',
    stage: 'RM',
    qty: 50,
    qtyConsumed: 0,
    status: 'ACTIVE',
  });
  db.state.indents.set('ind-p1', {
    id: 'ind-p1',
    siteId: 'site-1',
    status: 'PARTIALLY_RECEIVED',
    isDeleted: false,
  });
  db.state.indentItems.push({
    id: 'indl-p1',
    indentId: 'ind-p1',
    itemId: 'item-1',
    qtyPrimary: 60,
  });
  db.state.pos.set('po-p1', {
    id: 'po-p1',
    siteId: 'site-1',
    linkedIndentId: 'ind-p1',
    isDeleted: false,
  });
  db.state.poItems.push({
    id: 'poi-p1',
    purchaseOrderId: 'po-p1',
    itemId: 'item-1',
    orderedQuantity: 60,
    receivedQuantity: 40,
  });

  const prevHonor = process.env.STOCK_HONOR_RESERVATIONS;
  process.env.STOCK_HONOR_RESERVATIONS = 'true';
  try {
    const suggestions = await computeReorderSuggestions(db.prisma, {
      siteId: 'site-1',
      leadTimeSafetyFactor: 0.2,
    });
    assert.equal(suggestions.length, 1);
    assert.equal(suggestions[0].availableStock, 20);
    assert.equal(suggestions[0].openIndentQty, 20);
    assert.equal(suggestions[0].suggestedQty, 120);
  } finally {
    if (prevHonor === undefined) delete process.env.STOCK_HONOR_RESERVATIONS;
    else process.env.STOCK_HONOR_RESERVATIONS = prevHonor;
  }
});
