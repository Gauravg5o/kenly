'use client';

import type { ReactElement } from 'react';
import Link from 'next/link';
import { ErrorBanner } from '@/components/auth/ErrorBanner';
import { DocumentList } from '@/components/documents/DocumentList';
import { DocumentUploadForm } from '@/components/documents/DocumentUploadForm';
import { useAuthSession } from '@/hooks/useAuthSession';
import { useDocuments } from '@/hooks/useDocuments';
import { AUTH_ROUTES } from '@/lib/constants';

export default function DocumentsPage(): ReactElement {
  const { session, isLoading: sessionLoading, logout } = useAuthSession();
  const {
    documents,
    isLoading: docsLoading,
    isUploading,
    busyDocumentId,
    errorMessage,
    uploadErrorMessage,
    clearUploadError,
    uploadDocument,
    deleteDocument,
    retryDocument,
  } = useDocuments();

  function handleLogoutClick(): void {
    void logout();
  }

  if (sessionLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas px-page">
        <p className="text-sm text-ink-muted">Loading workspace session...</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-canvas px-page py-10">
      <div className="mx-auto flex max-w-4xl flex-col gap-6 rounded-card border border-border bg-surface p-8 shadow-sm">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-brand">
              {session ? session.workspace.name : 'Workspace'}
            </p>
            <h1 className="mt-1 text-2xl font-semibold text-ink">Documents</h1>
          </div>

          <nav className="flex items-center gap-3">
            <Link
              href={AUTH_ROUTES.DASHBOARD}
              className="rounded-input border border-border bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-surface-muted focus:outline-none focus:ring-2 focus:ring-brand/20"
            >
              Overview
            </Link>
            <button
              type="button"
              onClick={handleLogoutClick}
              className="rounded-input border border-border bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-surface-muted focus:outline-none focus:ring-2 focus:ring-brand/20"
            >
              Sign out
            </button>
          </nav>
        </header>

        <ErrorBanner message={errorMessage} />
        <DocumentUploadForm
          isUploading={isUploading}
          uploadErrorMessage={uploadErrorMessage}
          onClearError={clearUploadError}
          onUpload={uploadDocument}
        />
        <DocumentList
          documents={documents}
          isLoading={docsLoading}
          busyDocumentId={busyDocumentId}
          onRetry={retryDocument}
          onDelete={deleteDocument}
        />
      </div>
    </main>
  );
}
