import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useScenario, type SnoozePreset } from '../context/ScenarioContext';
import { formatSnoozeReturnTime } from '../data/demoDate';
import type { EvidenceRef } from '../data/types';

export type ItemStatus = 'Needs attention' | 'Blocked' | 'On track';

export function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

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

export const AssigneeChip: React.FC<{ name: string }> = ({ name }) => {
  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-secondary-container text-primary text-[11px] font-semibold leading-4 shrink-0">
      <span className="w-4 h-4 rounded-full bg-primary text-on-primary text-[9px] font-bold inline-flex items-center justify-center shrink-0">
        {initials(name)}
      </span>
      <span>Assigned to {name}</span>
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
        title="Helpful item"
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
        title="Not helpful"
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
      title="Dismiss as not relevant — hides this item from the brief"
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

function useMenuDismiss(
  open: boolean,
  setOpen: (v: boolean) => void,
  containerRef: React.RefObject<HTMLDivElement | null>,
  triggerRef: React.RefObject<HTMLButtonElement | null>
) {
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, setOpen, containerRef, triggerRef]);
}

function handleMenuKeyNav(e: React.KeyboardEvent<HTMLDivElement>) {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  const items = Array.from(
    e.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]:not(:disabled)')
  );
  if (items.length === 0) return;
  e.preventDefault();
  const idx = items.indexOf(document.activeElement as HTMLButtonElement);
  const nextIdx =
    e.key === 'ArrowDown'
      ? (idx + 1) % items.length
      : (idx - 1 + items.length) % items.length;
  items[nextIdx]?.focus();
}

export const AssignMenuButton: React.FC<{
  itemId: string;
  evidence?: EvidenceRef[];
  label?: string;
  compact?: boolean;
}> = ({ itemId, evidence, label, compact = true }) => {
  const { teamMembers, getAssignee, assignItem, unassignItem } = useScenario();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const currentAssignee = getAssignee(itemId, evidence);

  useMenuDismiss(open, setOpen, containerRef, triggerRef);

  return (
    <div ref={containerRef} className="relative inline-flex">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={currentAssignee ? `Assign (${currentAssignee})` : 'Assign'}
        title={
          currentAssignee
            ? `Assigned to ${currentAssignee} — click to change or unassign`
            : 'Assign to a team member'
        }
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={`inline-flex items-center gap-1 rounded-lg border transition-colors duration-150 cursor-pointer shrink-0 ${
          compact ? 'px-2 py-1 text-xs font-semibold' : 'px-3 py-1.5 text-xs font-semibold'
        } ${
          currentAssignee
            ? 'border-primary/40 bg-secondary-container text-primary hover:bg-secondary-container/80'
            : 'border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
        }`}
      >
        <span className="material-symbols-outlined text-[14px]">person_add</span>
        <span>Assign</span>
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Assign to team member"
          onKeyDown={handleMenuKeyNav}
          onClick={(e) => e.stopPropagation()}
          className="absolute right-0 top-full mt-1 z-30 w-56 rounded-xl border border-outline-variant bg-surface-container-lowest py-1.5 shadow-sm max-h-72 overflow-y-auto"
        >
          <button
            type="button"
            role="menuitem"
            disabled={!currentAssignee}
            onClick={() => {
              unassignItem(itemId, evidence, label);
              setOpen(false);
            }}
            className="w-full px-3 py-1.5 text-left text-xs font-semibold flex items-center gap-2 text-on-surface-variant hover:bg-surface-container hover:text-on-surface disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            <span className="material-symbols-outlined text-[15px]">person_remove</span>
            <span>Unassign</span>
          </button>
          <div className="my-1 border-t border-outline-variant/60" />
          {teamMembers.map((member) => {
            const isSelected = currentAssignee === member.name;
            return (
              <button
                key={member.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  assignItem(itemId, member.name, evidence, label);
                  setOpen(false);
                }}
                className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between gap-2 hover:bg-surface-container cursor-pointer ${
                  isSelected ? 'bg-secondary-container/60 text-primary font-semibold' : 'text-on-surface'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="w-5 h-5 rounded-full bg-secondary-container text-primary text-[10px] font-semibold inline-flex items-center justify-center shrink-0">
                    {initials(member.name)}
                  </span>
                  <span className="truncate">{member.name}</span>
                </span>
                {isSelected && (
                  <span className="material-symbols-outlined text-[15px] text-primary shrink-0">
                    check
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

const SNOOZE_OPTIONS: Array<{ preset: SnoozePreset; label: string }> = [
  { preset: '1h', label: '1 hour' },
  { preset: 'tomorrow', label: 'Until tomorrow 9 AM' },
  { preset: 'monday', label: 'Until Monday 9 AM' },
];

export const SnoozeMenuButton: React.FC<{
  itemId: string;
  evidence?: EvidenceRef[];
  label?: string;
  compact?: boolean;
}> = ({ itemId, evidence, label, compact = true }) => {
  const { snoozeItem } = useScenario();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useMenuDismiss(open, setOpen, containerRef, triggerRef);

  return (
    <div ref={containerRef} className="relative inline-flex">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Snooze"
        title="Snooze — temporarily hide until a later time"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={`inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface-container-lowest text-xs font-semibold text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors duration-150 cursor-pointer shrink-0 ${
          compact ? 'px-2 py-1' : 'px-3 py-1.5'
        }`}
      >
        <span className="material-symbols-outlined text-[14px]">schedule</span>
        <span>Snooze</span>
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Snooze options"
          onKeyDown={handleMenuKeyNav}
          onClick={(e) => e.stopPropagation()}
          className="absolute right-0 top-full mt-1 z-30 w-48 rounded-xl border border-outline-variant bg-surface-container-lowest py-1.5 shadow-sm"
        >
          {SNOOZE_OPTIONS.map((opt) => (
            <button
              key={opt.preset}
              type="button"
              role="menuitem"
              onClick={() => {
                snoozeItem(itemId, opt.preset, evidence, label);
                setOpen(false);
              }}
              className="w-full px-3 py-1.5 text-left text-xs font-medium text-on-surface hover:bg-surface-container cursor-pointer"
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export const MarkDoneButton: React.FC<{
  itemId: string;
  evidence?: EvidenceRef[];
  label?: string;
  isBlocker?: boolean;
  compact?: boolean;
}> = ({ itemId, evidence, label, isBlocker = false, compact = true }) => {
  const { markDone } = useScenario();

  return (
    <button
      type="button"
      aria-label={isBlocker ? 'Mark done (blocker resolved)' : 'Mark done'}
      title={
        isBlocker
          ? 'Mark blocker as resolved — moves item to Done'
          : 'Mark as completed — moves item to Done'
      }
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        markDone(itemId, evidence, label, isBlocker);
      }}
      className={`inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface-container-lowest text-xs font-semibold text-on-surface-variant hover:bg-success-container hover:text-on-success-container hover:border-success/40 transition-colors duration-150 cursor-pointer shrink-0 ${
        compact ? 'px-2 py-1' : 'px-3 py-1.5'
      }`}
    >
      <span className="material-symbols-outlined text-[14px] text-success">check_circle</span>
      <span>Mark done</span>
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
  mode?: 'active' | 'done' | 'snoozed';
  snoozedUntil?: number;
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
  mode = 'active',
  snoozedUntil,
}) => {
  const { getAssignee, reopenItem, unsnoozeItem } = useScenario();
  const assignee = getAssignee(id, evidence);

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
            {mode === 'done' && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-success-container text-on-success-container">
                Done
              </span>
            )}
            {mode === 'snoozed' && snoozedUntil && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-surface-container text-on-surface-variant font-mono-num">
                Returns at {formatSnoozeReturnTime(snoozedUntil)}
              </span>
            )}
          </div>

          <p className="text-[14px] leading-[21px] text-on-surface-variant">{reason}</p>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-on-surface">
              <span className="material-symbols-outlined text-[14px] text-on-surface-variant">person</span>
              {person}
            </span>
            <SourceTag label={source} to={`/item/${encodeURIComponent(id)}`} />
            <span className="font-mono-num text-xs text-on-surface-variant">{age}</span>
            {assignee && <AssigneeChip name={assignee} />}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-end sm:self-start">
        <AssignMenuButton itemId={id} evidence={evidence} label={title} />
        {mode === 'active' && (
          <>
            <MarkDoneButton
              itemId={id}
              evidence={evidence}
              label={title}
              isBlocker={status === 'Blocked'}
            />
            <SnoozeMenuButton itemId={id} evidence={evidence} label={title} />
            <DismissButton itemId={id} evidence={evidence} label={title} />
          </>
        )}
        {mode === 'done' && (
          <button
            type="button"
            title="Reopen item — returns to active lists"
            onClick={() => reopenItem(id, evidence, title)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-outline-variant bg-surface-container-lowest text-xs font-semibold text-primary hover:bg-secondary-container transition-colors duration-150 cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[14px]">restart_alt</span>
            <span>Reopen</span>
          </button>
        )}
        {mode === 'snoozed' && (
          <button
            type="button"
            title="Unsnooze — returns item to active lists now"
            onClick={() => unsnoozeItem(id, evidence, title)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-outline-variant bg-surface-container-lowest text-xs font-semibold text-primary hover:bg-secondary-container transition-colors duration-150 cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[14px]">notifications_active</span>
            <span>Unsnooze</span>
          </button>
        )}
        <FeedbackButtons itemId={id} />
      </div>
    </div>
  );
};
