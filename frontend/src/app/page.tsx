import type { ReactElement } from 'react';
import Link from 'next/link';
import { AUTH_ROUTES } from '@/lib/constants';

export default function HomePage(): ReactElement {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-page py-16">
      <section className="w-full max-w-2xl rounded-card border border-border bg-surface p-10 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-wide text-brand">Kenly</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-ink">
          Cited answers from your workspace documentation
        </h1>
        <p className="mt-3 text-base text-ink-muted">
          Create an isolated workspace, index internal docs, and answer customer or team questions
          strictly from verified sources.
        </p>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href={AUTH_ROUTES.SIGNUP}
            className="rounded-input bg-brand px-5 py-2.5 text-sm font-medium text-brand-ink hover:bg-brand-hover focus:outline-none focus:ring-2 focus:ring-brand/30"
          >
            Create workspace
          </Link>
          <Link
            href={AUTH_ROUTES.LOGIN}
            className="rounded-input border border-border bg-surface px-5 py-2.5 text-sm font-medium text-ink hover:bg-surface-muted focus:outline-none focus:ring-2 focus:ring-brand/20"
          >
            Sign in
          </Link>
        </div>
      </section>
    </main>
  );
}
