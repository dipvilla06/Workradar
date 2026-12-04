import React from 'react';
import { Link } from 'react-router-dom';
import { useScenario } from '../context/ScenarioContext';
import type { EvidenceRef } from '../data/types';

export type ItemStatus = 'Needs attention' | 'Blocked' | 'On track';

export const StatusChip: React.FC<{ status: ItemStatus }> = ({ status }) => {
  const styles: Record<ItemStatus, string> = {
    'Needs attention': 'bg-attention-container text-on-attention-container',
    Blocked: 'bg-blocked-container text-on-blocked-container',
    'On track': 'bg-success-container text-on-success-container',
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold leading-4 tracking-[0.2px] shrink-0 ${styles[status]}`}
    >
      {status}
    </span>
  );
};

export type SourceKind = 'Slack' | 'Jira' | 'GitHub' | 'Email';

export function inferSourceKind(label: string): SourceKind {
  const lower = label.toLowerCase();
  if (lower.includes('github') || lower.includes('pr #')) return 'GitHub';
  if (
    lower.includes('jira') ||
    /^(plat|sec|eng|pay|inc)-\d+/i.test(label.trim())
  ) {
    return 'Jira';
  }
  if (lower.includes('email') || lower.includes('mail') || lower.includes('sla') || lower.includes('vpc')) {
    return 'Email';
  }
  return 'Slack';
}

export const SourceTag: React.FC<{ label: string; to?: string }> = ({ label, to }) => {
  const kind = inferSourceKind(label);
  const iconName: Record<SourceKind, string> = {
    GitHub: 'code',
    Jira: 'task_alt',
    Slack: 'tag',
    Email: 'mail',
  };

  const content = (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-outline-variant bg-surface-container-low font-mono-num text-[12px] font-medium text-on-surface-variant hover:border-primary hover:text-primary transition-colors duration-150">
      <span className="material-symbols-outlined text-[14px]">{iconName[kind]}</span>
      <span>{label}</span>
    </span>
  );

  if (to) {
    return (
      <Link to={to} className="w-fit inline-flex">
        {content}
      </Link>
    );
  }
  return content;
};

export const FeedbackButtons: React.FC<{ itemId: string }> = ({ itemId }) => {
  const { getFeedback, toggleFeedback } = useScenario();
  const current = getFeedback(itemId);

  return (
    <div className="flex items-center gap-1 shrink-0">
      <button
        type="button"
        aria-label="Thumbs up"
        aria-pressed={current === 'up'}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toggleFeedback(itemId, 'up');
        }}
        className={`h-7 w-7 inline-flex items-center justify-center rounded-lg border transition-colors duration-150 cursor-pointer ${
          current === 'up'
            ? 'bg-secondary-container border-primary text-primary'
            : 'border-transparent text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
        }`}
      >
        <span className="material-symbols-outlined text-[16px]">thumb_up</span>
      </button>
      <button
        type="button"
        aria-label="Thumbs down"
        aria-pressed={current === 'down'}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toggleFeedback(itemId, 'down');
        }}
        className={`h-7 w-7 inline-flex items-center justify-center rounded-lg border transition-colors duration-150 cursor-pointer ${
          current === 'down'
            ? 'bg-blocked-container border-blocked text-blocked'
            : 'border-transparent text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
        }`}
      >
        <span className="material-symbols-outlined text-[16px]">thumb_down</span>
      </button>
    </div>
  );
};

export const DismissButton: React.FC<{
  itemId: string;
  evidence?: EvidenceRef[];
  label?: string;
}> = ({ itemId, evidence, label }) => {
  const { dismissItem } = useScenario();

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        dismissItem(itemId, evidence, label);
      }}
      className="px-2.5 py-1 rounded-lg border border-outline-variant bg-surface-container-lowest text-xs font-semibold text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors duration-150 cursor-pointer shrink-0"
    >
      Dismiss
    </button>
  );
};

export interface ItemCardProps {
  id: string;
  rank: number;
  title: string;
  reason: string;
  status: ItemStatus;
  person: string;
  source: string;
  age: string;
  evidence: EvidenceRef[];
}

export const ItemCard: React.FC<ItemCardProps> = ({
  id,
  rank,
  title,
  reason,
  status,
  person,
  source,
  age,
  evidence,
}) => {
  return (
    <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4 hover:border-primary/50 transition-colors duration-150">
      <div className="flex items-start gap-3.5 min-w-0">
        <span className="font-mono-num text-xs font-semibold text-primary bg-secondary-container rounded-md px-2 py-1 shrink-0">
          {rank}
        </span>

        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`/item/${encodeURIComponent(id)}`}
              className="font-display text-[15px] font-semibold text-on-surface hover:text-primary hover:underline"
            >
              {title}
            </Link>
            <StatusChip status={status} />
          </div>

          <p className="text-[14px] leading-[21px] text-on-surface-variant">{reason}</p>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-on-surface">
              <span className="material-symbols-outlined text-[14px] text-on-surface-variant">person</span>
              {person}
            </span>
            <SourceTag label={source} to={`/item/${encodeURIComponent(id)}`} />
            <span className="font-mono-num text-xs text-on-surface-variant">{age}</span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 self-end sm:self-start">
        <FeedbackButtons itemId={id} />
        <DismissButton itemId={id} evidence={evidence} label={title} />
      </div>
    </div>
  );
};
