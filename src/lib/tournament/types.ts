export type ReorderHypothesisId =
  | 'H0_Baseline'
  | 'H1_PartialIndentDeducted'
  | 'H2_ReservationAware'
  | 'H3_HybridLeadTimeBuffered';

export interface ReorderScenario {
  id: string;
  description: string;
  /** Expected mathematically optimal order quantity for this scenario. */
  expectedOptimalQty: number;
  /** Tolerance for exact/near-optimal match. */
  tolerance?: number;
  setup: (db: any) => Promise<void> | void;
  honorReservations?: boolean;
  leadTimeSafetyFactor?: number;
}

export interface HypothesisCandidate<TInput = any, TOutput = any> {
  id: ReorderHypothesisId;
  title: string;
  rationale: string;
  evaluate: (db: any, opts?: TInput) => Promise<TOutput>;
}

export interface ScenarioEvaluation {
  scenarioId: string;
  hypothesisId: ReorderHypothesisId;
  actualQty: number;
  expectedQty: number;
  absoluteError: number;
  passed: boolean;
  underOrdered: boolean;
  overOrdered: boolean;
}

export interface PairwiseMatch {
  scenarioId: string;
  a: ReorderHypothesisId;
  b: ReorderHypothesisId;
  winner: ReorderHypothesisId | 'DRAW';
  aError: number;
  bError: number;
}

export interface HypothesisStanding {
  id: ReorderHypothesisId;
  title: string;
  elo: number;
  wins: number;
  losses: number;
  draws: number;
  scenariosPassed: number;
  totalScenarios: number;
  meanAbsoluteError: number;
  underOrderCount: number;
}

export interface TournamentReport {
  timestamp: string;
  standings: HypothesisStanding[];
  winner: HypothesisStanding;
  matches: PairwiseMatch[];
  evaluations: ScenarioEvaluation[];
}
