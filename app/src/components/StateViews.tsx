import React from 'react';

export interface EmptyStateProps {
  icon?: string;
  title: string;
  description: string;
  primaryAction?: {
    label: string;
    onClick: () => void;
  };
  secondaryAction?: {
    label: string;
    onClick: () => void;
  };
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon = 'check_circle',
  title,
  description,
  primaryAction,
  secondaryAction,
}) => {
  return (
    <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-10 text-center flex flex-col items-center justify-center gap-3 max-w-xl mx-auto my-6">
      <div className="w-12 h-12 rounded-full bg-success-container text-success flex items-center justify-center">
        <span className="material-symbols-outlined text-2xl">{icon}</span>
      </div>
      <h2 className="font-display text-[18px] font-semibold text-on-surface">{title}</h2>
      <p className="text-sm text-on-surface-variant max-w-md">{description}</p>
      {(primaryAction || secondaryAction) && (
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          {primaryAction && (
            <button
              type="button"
              onClick={primaryAction.onClick}
              className="px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold hover:bg-primary-container transition-colors cursor-pointer"
            >
              {primaryAction.label}
            </button>
          )}
          {secondaryAction && (
            <button
              type="button"
              onClick={secondaryAction.onClick}
              className="px-4 py-2 rounded-lg border border-outline-variant bg-surface-container-lowest text-on-surface text-xs font-semibold hover:bg-surface-container transition-colors cursor-pointer"
            >
              {secondaryAction.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export interface ErrorStateProps {
  title?: string;
  description?: string;
  onRetry: () => void;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = "We couldn't load your brief",
  description = 'The mock data source returned a simulated error. Try again or switch scenarios.',
  onRetry,
}) => {
  return (
    <div className="rounded-xl border border-blocked/30 bg-surface-container-lowest p-10 text-center flex flex-col items-center justify-center gap-3 max-w-xl mx-auto my-6">
      <div className="w-12 h-12 rounded-full bg-blocked-container text-blocked flex items-center justify-center">
        <span className="material-symbols-outlined text-2xl">error</span>
      </div>
      <h2 className="font-display text-[18px] font-semibold text-on-surface">{title}</h2>
      <p className="text-sm text-on-surface-variant max-w-md">{description}</p>
      <div className="pt-2">
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold hover:bg-primary-container transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px]">refresh</span>
          <span>Retry</span>
        </button>
      </div>
    </div>
  );
};
