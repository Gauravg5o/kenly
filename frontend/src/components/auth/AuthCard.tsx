import type { ReactElement, ReactNode } from 'react';
import Link from 'next/link';

interface AuthCardProps {
  title: string;
  subtitle: string;
  footerPrompt: string;
  footerLinkLabel: string;
  footerLinkHref: string;
  children: ReactNode;
}

export function AuthCard({
  title,
  subtitle,
  footerPrompt,
  footerLinkLabel,
  footerLinkHref,
  children,
}: AuthCardProps): ReactElement {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-page py-12">
      <section className="w-full max-w-md rounded-card border border-border bg-surface p-8 shadow-sm">
        <div className="mb-6">
          <Link href="/" className="text-sm font-semibold tracking-tight text-brand">
            Kenly
          </Link>
          <h1 className="mt-2 text-2xl font-semibold text-ink">{title}</h1>
          <p className="mt-1 text-sm text-ink-muted">{subtitle}</p>
        </div>

        {children}

        <p className="mt-6 text-center text-sm text-ink-muted">
          {footerPrompt}{' '}
          <Link href={footerLinkHref} className="font-medium text-brand hover:underline">
            {footerLinkLabel}
          </Link>
        </p>
      </section>
    </main>
  );
}
