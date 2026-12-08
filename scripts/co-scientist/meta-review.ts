import type { TournamentReport } from '../../src/lib/tournament/types';

export interface MetaReviewResult {
  approvedForPromotion: boolean;
  winningHypothesisId: string;
  elo: number;
  meanAbsoluteError: number;
  underOrderCount: number;
  rationale: string;
  markdownTable: string;
}

/**
 * Co-Scientist Meta-Reviewer: validates that the top-ranked hypothesis
 * beats H0_Baseline, achieves zero under-ordering, and formats a deterministic
 * Elo/metric table for obsidian-vault/04_Epistemic_Boundaries/Epistemic_Ledger.md.
 */
export function metaReviewTournament(report: TournamentReport): MetaReviewResult {
  const winner = report.winner;
  const baseline = report.standings.find((s) => s.id === 'H0_Baseline');

  const beatsBaseline =
    !baseline ||
    winner.elo > baseline.elo ||
    winner.meanAbsoluteError < baseline.meanAbsoluteError;

  const approvedForPromotion =
    beatsBaseline &&
    winner.scenariosPassed === winner.totalScenarios &&
    winner.underOrderCount === 0;

  const lines = [
    '| Rank | Hypothesis | Elo | W-L-D | Passed | MAE | Under-Orders |',
    '|---|---|---|---|---|---|---|',
    ...report.standings.map(
      (s, idx) =>
        `| ${idx + 1} | \`${s.id}\` | ${s.elo} | ${s.wins}-${s.losses}-${s.draws} | ${s.scenariosPassed}/${s.totalScenarios} | ${s.meanAbsoluteError} | ${s.underOrderCount} |`
    ),
  ];

  return {
    approvedForPromotion,
    winningHypothesisId: winner.id,
    elo: winner.elo,
    meanAbsoluteError: winner.meanAbsoluteError,
    underOrderCount: winner.underOrderCount,
    rationale: approvedForPromotion
      ? `${winner.id} passed ${winner.scenariosPassed}/${winner.totalScenarios} scenarios with MAE=${winner.meanAbsoluteError} and 0 under-orders (Elo ${winner.elo} vs H0_Baseline ${baseline?.elo ?? 'N/A'}).`
      : `Promotion blocked: ${winner.id} did not satisfy all deterministic invariants.`,
    markdownTable: lines.join('\n'),
  };
}
