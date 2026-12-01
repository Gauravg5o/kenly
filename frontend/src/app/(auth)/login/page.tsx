'use client';

import { type FormEvent, type ReactElement, useState } from 'react';
import { AuthCard } from '@/components/auth/AuthCard';
import { ErrorBanner } from '@/components/auth/ErrorBanner';
import { FormField } from '@/components/auth/FormField';
import { useAuthSubmit } from '@/hooks/useAuthSubmit';
import { API_ENDPOINTS, AUTH_ROUTES } from '@/lib/constants';

interface LoginPayload {
  email: string;
  password: string;
}

export default function LoginPage(): ReactElement {
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const { isSubmitting, errorMessage, submit } = useAuthSubmit<LoginPayload>(API_ENDPOINTS.LOGIN);

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void submit({ email, password });
  }

  return (
    <AuthCard
      title="Sign in to your workspace"
      subtitle="Enter your account email and password to continue."
      footerPrompt="Need a workspace?"
      footerLinkLabel="Create one"
      footerLinkHref={AUTH_ROUTES.SIGNUP}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <ErrorBanner message={errorMessage} />
        <FormField
          id="email"
          label="Work email"
          type="email"
          value={email}
          autoComplete="email"
          placeholder="you@company.com"
          onChange={setEmail}
        />
        <FormField
          id="password"
          label="Password"
          type="password"
          value={password}
          autoComplete="current-password"
          placeholder="Enter your password"
          onChange={setPassword}
        />
        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-2 rounded-input bg-brand px-4 py-2.5 text-sm font-medium text-brand-ink hover:bg-brand-hover focus:outline-none focus:ring-2 focus:ring-brand/30 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? 'Signing in...' : 'Sign in'}
        </button>
      </form>
    </AuthCard>
  );
}
