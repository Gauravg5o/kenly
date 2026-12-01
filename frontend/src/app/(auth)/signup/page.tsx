'use client';

import { type FormEvent, type ReactElement, useState } from 'react';
import { AuthCard } from '@/components/auth/AuthCard';
import { ErrorBanner } from '@/components/auth/ErrorBanner';
import { FormField } from '@/components/auth/FormField';
import { useAuthSubmit } from '@/hooks/useAuthSubmit';
import { API_ENDPOINTS, AUTH_ROUTES } from '@/lib/constants';

interface SignupPayload {
  name: string;
  email: string;
  password: string;
  workspaceName: string;
}

const PASSWORD_MIN_LENGTH = 8;

export default function SignupPage(): ReactElement {
  const [name, setName] = useState<string>('');
  const [workspaceName, setWorkspaceName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const { isSubmitting, errorMessage, submit } = useAuthSubmit<SignupPayload>(API_ENDPOINTS.SIGNUP);

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void submit({ name, email, password, workspaceName });
  }

  return (
    <AuthCard
      title="Create your workspace"
      subtitle="Set up your account and isolated tenant workspace."
      footerPrompt="Already have an account?"
      footerLinkLabel="Sign in"
      footerLinkHref={AUTH_ROUTES.LOGIN}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <ErrorBanner message={errorMessage} />
        <FormField
          id="name"
          label="Full name"
          type="text"
          value={name}
          autoComplete="name"
          placeholder="Aarav Mehta"
          onChange={setName}
        />
        <FormField
          id="workspaceName"
          label="Workspace name"
          type="text"
          value={workspaceName}
          autoComplete="organization"
          placeholder="Acme Support"
          onChange={setWorkspaceName}
        />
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
          autoComplete="new-password"
          placeholder="Minimum 8 characters"
          minLength={PASSWORD_MIN_LENGTH}
          onChange={setPassword}
        />
        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-2 rounded-input bg-brand px-4 py-2.5 text-sm font-medium text-brand-ink hover:bg-brand-hover focus:outline-none focus:ring-2 focus:ring-brand/30 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? 'Creating workspace...' : 'Create workspace'}
        </button>
      </form>
    </AuthCard>
  );
}
