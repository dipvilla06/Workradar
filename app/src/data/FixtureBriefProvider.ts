import rwBrief from '../../../mock-data/platform-squad/release-week/brief.json';
import incBrief from '../../../mock-data/platform-squad/incident-day/brief.json';
import qBrief from '../../../mock-data/platform-squad/quiet-day/brief.json';

import type { BriefProvider } from './BriefProvider';
import { getDemoDay, shiftBrief } from './demoDate';
import type { DailyBrief, ScenarioId } from './types';

const BRIEFS: Record<ScenarioId, DailyBrief> = {
  'release-week': rwBrief as DailyBrief,
  'incident-day': incBrief as DailyBrief,
  'quiet-day': qBrief as DailyBrief,
};

export class FixtureBriefProvider implements BriefProvider {
  getBrief(scenario: ScenarioId): DailyBrief {
    return shiftBrief(BRIEFS[scenario], getDemoDay());
  }
}
