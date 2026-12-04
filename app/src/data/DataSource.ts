import type {
  EmailMessage,
  GitHubPR,
  JiraTicket,
  ScenarioId,
  SlackMessage,
  TeamData,
} from './types';

export interface ScenarioRawData {
  team: TeamData;
  slack: SlackMessage[];
  jira: JiraTicket[];
  github: GitHubPR[];
  emails: EmailMessage[];
}

/**
 * Swappable data-source interface.
 * Phase 1 uses MockDataSource; Phase 2 replaces this with live Slack/Jira/GitHub/Email connectors.
 */
export interface DataSource {
  getTeam(): TeamData;
  getScenarioData(scenario: ScenarioId): ScenarioRawData;
}
