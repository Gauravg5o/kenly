import type { ReactElement } from 'react';
import type { Citation } from '@/types/api';

interface CitationListProps {
  citations: ReadonlyArray<Citation>;
}

export function CitationList({ citations }: CitationListProps): ReactElement | null {
  if (citations.length === 0) {
    return null;
  }

  return (
    <div className="mt-3 border-t border-border pt-2">
      <p className="text-xs font-medium text-ink-muted">Sources</p>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {citations.map((citation) => (
          <li
            key={`${citation.documentId}-${citation.chunkIndex}`}
            className="rounded-input border border-border bg-surface px-2 py-1 text-xs text-ink-muted"
          >
            {citation.documentName} · chunk {citation.chunkIndex + 1} ({citation.score.toFixed(2)})
          </li>
        ))}
      </ul>
    </div>
  );
}
