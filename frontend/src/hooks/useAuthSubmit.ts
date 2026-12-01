'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiRequest } from '@/lib/apiClient';
import { AUTH_ROUTES } from '@/lib/constants';
import type { AuthSessionData } from '@/types/api';

export interface UseAuthSubmitResult<TPayload> {
  isSubmitting: boolean;
  errorMessage: string | null;
  submit: (payload: TPayload) => Promise<void>;
}

export function useAuthSubmit<TPayload>(endpoint: string): UseAuthSubmitResult<TPayload> {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const submit = useCallback(
    async (payload: TPayload): Promise<void> => {
      setIsSubmitting(true);
      setErrorMessage(null);
      try {
        await apiRequest<AuthSessionData>(
          endpoint,
          {
            method: 'POST',
            body: JSON.stringify(payload),
          },
          false,
        );
        router.push(AUTH_ROUTES.DASHBOARD);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Authentication failed');
      } finally {
        setIsSubmitting(false);
      }
    },
    [endpoint, router],
  );

  return { isSubmitting, errorMessage, submit };
}
