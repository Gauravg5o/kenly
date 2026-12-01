import type { ReactElement } from 'react';

interface ErrorBannerProps {
  message: string | null;
}

export function ErrorBanner({ message }: ErrorBannerProps): ReactElement | null {
  if (!message) {
    return null;
  }

  return (
    <div
      role="alert"
      aria-live="polite"
      className="rounded-input border border-danger-border bg-danger-bg px-3 py-2 text-sm text-danger"
    >
      {message}
    </div>
  );
}
