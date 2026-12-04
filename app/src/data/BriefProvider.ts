import type { DailyBrief, ScenarioId } from './types';

/**
 * Interface for generating or loading the daily brief for a scenario.
 * Phase 1 uses FixtureBriefProvider (reading brief.json); later replaced by AI/computed briefs.
 */
export interface BriefProvider {
  getBrief(scenario: ScenarioId): DailyBrief;
}
