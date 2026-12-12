import type { ReactElement } from 'react';
import type { PublicDocument } from '@/types/api';
import { DocumentStatusBadge } from './DocumentStatusBadge';

interface DocumentListProps {
  documents: ReadonlyArray<PublicDocument>;
  isLoading: boolean;
  busyDocumentId: string | null;
  onRetry: (documentId: string) => Promise<void>;
  onDelete: (documentId: string) => Promise<void>;
}

const BYTES_PER_KB = 1024;

function formatBytes(sizeBytes: number): string {
  if (sizeBytes < BYTES_PER_KB) {
    return `${sizeBytes} B`;
  }
  const kilobytes = sizeBytes / BYTES_PER_KB;
  if (kilobytes < BYTES_PER_KB) {
    return `${kilobytes.toFixed(1)} KB`;
  }
  return `${(kilobytes / BYTES_PER_KB).toFixed(2)} MB`;
}

export function DocumentList({
  documents,
  isLoading,
  busyDocumentId,
  onRetry,
  onDelete,
}: DocumentListProps): ReactElement {
  if (isLoading) {
    return (
      <div className="rounded-card border border-border bg-surface p-8 text-center">
        <p className="text-sm text-ink-muted">Loading workspace documents...</p>
      </div>
    );
  }

  if (documents.length === 0) {
    return (
      <div className="rounded-card border border-border bg-surface p-8 text-center">
        <p className="text-sm font-medium text-ink">No documents uploaded yet</p>
        <p className="mt-1 text-sm text-ink-muted">
          Upload a PDF or TXT file above to chunk and index it for this workspace.
        </p>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-border rounded-card border border-border bg-surface">
      {documents.map((document) => {
        const isBusy = busyDocumentId === document.id;
        return (
          <li
            key={document.id}
            className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="truncate text-sm font-medium text-ink">{document.name}</span>
                <DocumentStatusBadge status={document.status} />
              </div>
              <p className="mt-1 text-xs text-ink-muted">
                {formatBytes(document.sizeBytes)} · {document.chunkCount} chunks
              </p>
              {document.errorMessage && (
                <p className="mt-1.5 text-xs text-danger">{document.errorMessage}</p>
              )}
            </div>

            <div className="flex items-center gap-2">
              {document.status === 'failed' && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    void onRetry(document.id);
                  }}
                  className="rounded-input border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:opacity-60"
                >
                  Retry
                </button>
              )}
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  void onDelete(document.id);
                }}
                className="rounded-input border border-danger-border bg-danger-bg px-3 py-1.5 text-xs font-medium text-danger hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-danger/20 disabled:opacity-60"
              >
                {isBusy ? 'Working...' : 'Delete'}
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
