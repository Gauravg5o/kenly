'use client';

import type { ReactElement } from 'react';
import Link from 'next/link';
import { ErrorBanner } from '@/components/auth/ErrorBanner';
import { useAuthSession } from '@/hooks/useAuthSession';
import { AUTH_ROUTES } from '@/lib/constants';

export default function DashboardPage(): ReactElement {
  const { session, isLoading, errorMessage, logout } = useAuthSession();

  function handleLogoutClick(): void {
    void logout();
  }

  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas px-page">
        <p className="text-sm text-ink-muted">Loading workspace session...</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-canvas px-page py-10">
      <div className="mx-auto max-w-4xl rounded-card border border-border bg-surface p-8 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-brand">Workspace</p>
            <h1 className="mt-1 text-2xl font-semibold text-ink">
              {session ? session.workspace.name : 'Workspace'}
            </h1>
          </div>
          <nav className="flex items-center gap-3">
            <Link
              href={AUTH_ROUTES.CHAT}
              className="rounded-input bg-brand px-4 py-2 text-sm font-medium text-brand-ink hover:bg-brand-hover focus:outline-none focus:ring-2 focus:ring-brand/30"
            >
              Open chat
            </Link>
            <Link
              href={AUTH_ROUTES.DOCUMENTS}
              className="rounded-input border border-border bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-surface-muted focus:outline-none focus:ring-2 focus:ring-brand/20"
            >
              Manage documents
            </Link>
            <button
              type="button"
              onClick={handleLogoutClick}
              className="rounded-input border border-border bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-surface-muted focus:outline-none focus:ring-2 focus:ring-brand/20"
            >
              Sign out
            </button>
          </nav>
        </div>

        <div className="mt-6">
          <ErrorBanner message={errorMessage} />
          {session && (
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-input border border-border bg-surface-muted p-4">
                <dt className="text-xs font-medium text-ink-muted">Signed in as</dt>
                <dd className="mt-1 text-sm font-medium text-ink">{session.user.email}</dd>
              </div>
              <div className="rounded-input border border-border bg-surface-muted p-4">
                <dt className="text-xs font-medium text-ink-muted">Workspace slug</dt>
                <dd className="mt-1 text-sm font-medium text-ink">{session.workspace.slug}</dd>
              </div>
              <div className="rounded-input border border-border bg-surface-muted p-4">
                <dt className="text-xs font-medium text-ink-muted">Plan</dt>
                <dd className="mt-1 text-sm font-medium uppercase text-ink">
                  {session.workspace.plan}
                </dd>
              </div>
            </dl>
          )}
        </div>
      </div>
    </main>
  );
}
