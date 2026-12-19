import type { ReactElement } from 'react';
import type { DocumentStatus } from '@/types/api';

interface DocumentStatusBadgeProps {
  status: DocumentStatus;
}

const STATUS_BADGE_CLASSES: Record<DocumentStatus, string> = {
  pending: 'border-border bg-surface-muted text-ink-muted',
  processing: 'border-warning-border bg-warning-bg text-warning',
  ready: 'border-success-border bg-success-bg text-success',
  failed: 'border-danger-border bg-danger-bg text-danger',
};

const STATUS_LABELS: Record<DocumentStatus, string> = {
  pending: 'Pending',
  processing: 'Processing',
  ready: 'Ready',
  failed: 'Failed',
};

export function DocumentStatusBadge({ status }: DocumentStatusBadgeProps): ReactElement {
  return (
    <span
      className={`inline-flex items-center rounded-input border px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASSES[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}
