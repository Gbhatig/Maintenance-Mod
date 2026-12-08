import type {
  HypothesisCandidate,
  HypothesisStanding,
  PairwiseMatch,
  ReorderHypothesisId,
  ReorderScenario,
  ScenarioEvaluation,
  TournamentReport,
} from '../../src/lib/tournament/types';
import { round4, stageForItemType } from '../../src/lib/stock-service';
import { OPEN_INDENT_STATUSES, PURCHASABLE_ITEM_TYPES } from '../../src/lib/reorder-service';

/**
 * Build the 4 competing Co-Scientist hypotheses for computeReorderSuggestions().
 */
export function buildReorderHypotheses(): HypothesisCandidate[] {
  const runHypothesis = async (
    db: any,
    mode: ReorderHypothesisId,
    opts: { siteId?: string | null; honorReservations?: boolean; leadTimeSafetyFactor?: number } = {}
  ) => {
    const rows = await db.liveInventory.findMany({
      where: {
        stage: 'RM',
        reorderLevel: { gt: 0 },
        item: { isDeleted: false, itemType: { in: PURCHASABLE_ITEM_TYPES } },
        ...(opts.siteId ? { warehouse: { siteId: opts.siteId } } : {}),
      },
      include: { item: true, warehouse: { include: { site: true } } },
    });

    // H2 & H3: subtract active StockReservations from available stock when enabled
    const reservedByWhItem = new Map<string, number>();
    if ((mode === 'H2_ReservationAware' || mode === 'H3_HybridLeadTimeBuffered') && db.stockReservation?.findMany) {
      const reservations = await db.stockReservation.findMany({
        where: { stage: 'RM', status: 'ACTIVE' },
      });
      for (const res of reservations) {
        const remaining = Math.max(0, round4(Number(res.qty) - Number(res.qtyConsumed ?? 0)));
        if (remaining <= 0) continue;
        const k = `${res.warehouseId}|${res.itemId}`;
        reservedByWhItem.set(k, round4((reservedByWhItem.get(k) ?? 0) + remaining));
      }
    }

    const grouped = new Map<string, { siteId: string; itemId: string; available: number; reorderLevel: number; maxLevel: number; shortage: number }>();
    for (const r of rows) {
      const activeReserved =
        mode === 'H2_ReservationAware' || mode === 'H3_HybridLeadTimeBuffered'
          ? (reservedByWhItem.get(`${r.warehouseId}|${r.itemId}`) ?? 0)
          : 0;
      const available = Math.max(0, round4(r.currentStock - r.booked - activeReserved));
      if (available > r.reorderLevel) continue;

      const baseTarget = r.maxLevel > r.reorderLevel ? r.maxLevel : r.reorderLevel * 2;
      const safetyBuffer =
        mode === 'H3_HybridLeadTimeBuffered' && opts.leadTimeSafetyFactor
          ? round4(r.reorderLevel * opts.leadTimeSafetyFactor)
          : 0;
      const target = round4(baseTarget + safetyBuffer);
      const shortage = round4(target - available);
      const key = `${r.warehouse.siteId}|${r.itemId}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.available = round4(existing.available + available);
        existing.reorderLevel = round4(existing.reorderLevel + r.reorderLevel);
        existing.maxLevel = round4(existing.maxLevel + r.maxLevel);
        existing.shortage = round4(existing.shortage + shortage);
      } else {
        grouped.set(key, {
          siteId: r.warehouse.siteId,
          itemId: r.itemId,
          available,
          reorderLevel: r.reorderLevel,
          maxLevel: r.maxLevel,
          shortage,
        });
      }
    }

    const suggestions = Array.from(grouped.values());
    if (suggestions.length === 0) return [];

    const itemIds = Array.from(new Set(suggestions.map((s) => s.itemId)));
    const siteIds = Array.from(new Set(suggestions.map((s) => s.siteId)));

    const open = await db.purchaseIndentItem.findMany({
      where: {
        itemId: { in: itemIds },
        indent: {
          isDeleted: false,
          siteId: { in: siteIds },
          status: { in: OPEN_INDENT_STATUSES },
        },
      },
      include: { indent: { select: { siteId: true } } },
    });

    // H1 & H3: deduct already-received PO quantities linked to open indents
    const receivedBySiteItem = new Map<string, number>();
    if ((mode === 'H1_PartialIndentDeducted' || mode === 'H3_HybridLeadTimeBuffered') && db.purchaseOrderItem?.findMany) {
      const linkedPoItems = await db.purchaseOrderItem.findMany({
        where: {
          itemId: { in: itemIds },
          purchaseOrder: {
            isDeleted: false,
            siteId: { in: siteIds },
            linkedIndentId: { in: Array.from(new Set(open.map((l: any) => l.indentId))) },
          },
        },
        include: { purchaseOrder: { select: { siteId: true } } },
      });
      for (const poi of linkedPoItems) {
        const sId = poi.purchaseOrder?.siteId;
        if (!sId || !poi.itemId) continue;
        const k = `${sId}|${poi.itemId}`;
        receivedBySiteItem.set(k, round4((receivedBySiteItem.get(k) ?? 0) + Number(poi.receivedQuantity ?? 0)));
      }
    }

    const openByKey = new Map<string, number>();
    for (const line of open) {
      const key = `${line.indent.siteId}|${line.itemId}`;
      const lineQty = Number(line.qtyPrimary || 0);
      const inlineReceived =
        mode === 'H1_PartialIndentDeducted' || mode === 'H3_HybridLeadTimeBuffered'
          ? Number(line.receivedQty ?? 0)
          : 0;
      openByKey.set(key, round4((openByKey.get(key) ?? 0) + Math.max(0, lineQty - inlineReceived)));
    }

    return suggestions
      .map((s) => {
        const key = `${s.siteId}|${s.itemId}`;
        const grossOpen = openByKey.get(key) ?? 0;
        const poReceived = receivedBySiteItem.get(key) ?? 0;
        const effectiveOpen = Math.max(0, round4(grossOpen - poReceived));
        const suggestedQty = Math.max(0, round4(s.shortage - effectiveOpen));
        return { ...s, openIndentQty: effectiveOpen, suggestedQty };
      })
      .filter((s) => s.suggestedQty > 0);
  };

  return [
    {
      id: 'H0_Baseline',
      title: 'Baseline (Full Open Indent Subtraction)',
      rationale: 'Counts partially-received indents in full and ignores active StockReservations.',
      evaluate: (db, opts) => runHypothesis(db, 'H0_Baseline', opts),
    },
    {
      id: 'H1_PartialIndentDeducted',
      title: 'Partial-Indent Deducted',
      rationale: 'Subtracts already-received PO quantities from open indent coverage.',
      evaluate: (db, opts) => runHypothesis(db, 'H1_PartialIndentDeducted', opts),
    },
    {
      id: 'H2_ReservationAware',
      title: 'Reservation-Aware Net Available',
      rationale: 'Deducts active StockReservations from available RM stock before checking reorderLevel.',
      evaluate: (db, opts) => runHypothesis(db, 'H2_ReservationAware', opts),
    },
    {
      id: 'H3_HybridLeadTimeBuffered',
      title: 'Hybrid Partial-Indent + Reservation + Lead-Time Buffer',
      rationale: 'Combines partial-indent deduction, active reservation subtraction, and optional lead-time safety buffer.',
      evaluate: (db, opts) => runHypothesis(db, 'H3_HybridLeadTimeBuffered', opts),
    },
  ];
}

/**
 * Run a deterministic pairwise Elo tournament across competing hypotheses.
 */
export async function runHypothesisTournament(
  createDb: () => any,
  scenarios: ReorderScenario[],
  hypotheses: HypothesisCandidate[] = buildReorderHypotheses()
): Promise<TournamentReport> {
  const eloMap = new Map<ReorderHypothesisId, number>();
  const stats = new Map<
    ReorderHypothesisId,
    { wins: number; losses: number; draws: number; passed: number; errSum: number; underOrders: number }
  >();

  for (const h of hypotheses) {
    eloMap.set(h.id, 1200);
    stats.set(h.id, { wins: 0, losses: 0, draws: 0, passed: 0, errSum: 0, underOrders: 0 });
  }

  const evaluations: ScenarioEvaluation[] = [];
  const matches: PairwiseMatch[] = [];

  for (const scenario of scenarios) {
    const scenarioResults = new Map<ReorderHypothesisId, ScenarioEvaluation>();

    for (const h of hypotheses) {
      const dbWrapper = createDb();
      await scenario.setup(dbWrapper);
      const dbClient = dbWrapper?.prisma ?? dbWrapper;
      const res = await h.evaluate(dbClient, {
        honorReservations: scenario.honorReservations,
        leadTimeSafetyFactor: scenario.leadTimeSafetyFactor ?? 0,
      });
      const actualQty = Array.isArray(res)
        ? round4(res.reduce((acc: number, row: any) => acc + Number(row.suggestedQty ?? 0), 0))
        : 0;
      const absErr = round4(Math.abs(actualQty - scenario.expectedOptimalQty));
      const tol = scenario.tolerance ?? 0.001;
      const passed = absErr <= tol;
      const underOrdered = actualQty + tol < scenario.expectedOptimalQty;
      const overOrdered = actualQty - tol > scenario.expectedOptimalQty;

      const ev: ScenarioEvaluation = {
        scenarioId: scenario.id,
        hypothesisId: h.id,
        actualQty,
        expectedQty: scenario.expectedOptimalQty,
        absoluteError: absErr,
        passed,
        underOrdered,
        overOrdered,
      };
      evaluations.push(ev);
      scenarioResults.set(h.id, ev);

      const st = stats.get(h.id)!;
      if (passed) st.passed += 1;
      if (underOrdered) st.underOrders += 1;
      st.errSum = round4(st.errSum + absErr);
    }

    // Pairwise Elo updates for this scenario
    const K = 32;
    for (let i = 0; i < hypotheses.length; i++) {
      for (let j = i + 1; j < hypotheses.length; j++) {
        const a = hypotheses[i].id;
        const b = hypotheses[j].id;
        const evA = scenarioResults.get(a)!;
        const evB = scenarioResults.get(b)!;

        let scoreA = 0.5;
        let winner: ReorderHypothesisId | 'DRAW' = 'DRAW';
        if (evA.absoluteError + 1e-6 < evB.absoluteError) {
          scoreA = 1;
          winner = a;
          stats.get(a)!.wins += 1;
          stats.get(b)!.losses += 1;
        } else if (evB.absoluteError + 1e-6 < evA.absoluteError) {
          scoreA = 0;
          winner = b;
          stats.get(b)!.wins += 1;
          stats.get(a)!.losses += 1;
        } else {
          stats.get(a)!.draws += 1;
          stats.get(b)!.draws += 1;
        }

        const rA = eloMap.get(a)!;
        const rB = eloMap.get(b)!;
        const expA = 1 / (1 + Math.pow(10, (rB - rA) / 400));
        const expB = 1 - expA;

        eloMap.set(a, Math.round(rA + K * (scoreA - expA)));
        eloMap.set(b, Math.round(rB + K * (1 - scoreA - expB)));

        matches.push({
          scenarioId: scenario.id,
          a,
          b,
          winner,
          aError: evA.absoluteError,
          bError: evB.absoluteError,
        });
      }
    }
  }

  const standings: HypothesisStanding[] = hypotheses
    .map((h) => {
      const st = stats.get(h.id)!;
      return {
        id: h.id,
        title: h.title,
        elo: eloMap.get(h.id)!,
        wins: st.wins,
        losses: st.losses,
        draws: st.draws,
        scenariosPassed: st.passed,
        totalScenarios: scenarios.length,
        meanAbsoluteError: scenarios.length > 0 ? round4(st.errSum / scenarios.length) : 0,
        underOrderCount: st.underOrders,
      };
    })
    .sort((a, b) => b.elo - a.elo || a.meanAbsoluteError - b.meanAbsoluteError);

  return {
    timestamp: new Date().toISOString(),
    standings,
    winner: standings[0],
    matches,
    evaluations,
  };
}
