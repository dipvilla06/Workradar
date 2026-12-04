import teamJson from '../../../mock-data/platform-squad/team.json';

import rwSlack from '../../../mock-data/platform-squad/release-week/slack.json';
import rwJira from '../../../mock-data/platform-squad/release-week/jira.json';
import rwGithub from '../../../mock-data/platform-squad/release-week/github.json';
import rwEmails from '../../../mock-data/platform-squad/release-week/emails.json';

import incSlack from '../../../mock-data/platform-squad/incident-day/slack.json';
import incJira from '../../../mock-data/platform-squad/incident-day/jira.json';
import incGithub from '../../../mock-data/platform-squad/incident-day/github.json';
import incEmails from '../../../mock-data/platform-squad/incident-day/emails.json';

import qSlack from '../../../mock-data/platform-squad/quiet-day/slack.json';
import qJira from '../../../mock-data/platform-squad/quiet-day/jira.json';
import qGithub from '../../../mock-data/platform-squad/quiet-day/github.json';
import qEmails from '../../../mock-data/platform-squad/quiet-day/emails.json';

import type { DataSource, ScenarioRawData } from './DataSource';
import { getDemoDay, shiftScenarioData } from './demoDate';
import type {
  EmailMessage,
  GitHubPR,
  JiraTicket,
  ScenarioId,
  SlackMessage,
  TeamData,
} from './types';

const SCENARIO_DATASETS: Record<ScenarioId, Omit<ScenarioRawData, 'team'>> = {
  'release-week': {
    slack: rwSlack as SlackMessage[],
    jira: rwJira as JiraTicket[],
    github: rwGithub as GitHubPR[],
    emails: rwEmails as EmailMessage[],
  },
  'incident-day': {
    slack: incSlack as SlackMessage[],
    jira: incJira as JiraTicket[],
    github: incGithub as GitHubPR[],
    emails: incEmails as EmailMessage[],
  },
  'quiet-day': {
    slack: qSlack as SlackMessage[],
    jira: qJira as JiraTicket[],
    github: qGithub as GitHubPR[],
    emails: qEmails as EmailMessage[],
  },
};

export class MockDataSource implements DataSource {
  getTeam(): TeamData {
    return teamJson as TeamData;
  }

  getScenarioData(scenario: ScenarioId): ScenarioRawData {
    const data = SCENARIO_DATASETS[scenario];
    return shiftScenarioData(
      {
        team: this.getTeam(),
        slack: data.slack,
        jira: data.jira,
        github: data.github,
        emails: data.emails,
      },
      getDemoDay()
    );
  }
}
