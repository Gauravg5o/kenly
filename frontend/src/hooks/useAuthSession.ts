'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiRequest, ApiRequestError } from '@/lib/apiClient';
import { API_ENDPOINTS, AUTH_ROUTES, HTTP_STATUS_UNAUTHORIZED } from '@/lib/constants';
import type { AuthSessionData } from '@/types/api';

interface UseAuthSessionResult {
  session: AuthSessionData | null;
  isLoading: boolean;
  errorMessage: string | null;
  logout: () => Promise<void>;
}

export function useAuthSession(): UseAuthSessionResult {
  const router = useRouter();
  const [session, setSession] = useState<AuthSessionData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadSession(): Promise<void> {
      try {
        const sessionData = await apiRequest<AuthSessionData>(API_ENDPOINTS.ME);
        if (active) {
          setSession(sessionData);
        }
      } catch (err) {
        if (!active) {
          return;
        }
        if (err instanceof ApiRequestError && err.statusCode === HTTP_STATUS_UNAUTHORIZED) {
          router.replace(AUTH_ROUTES.LOGIN);
          return;
        }
        setErrorMessage(err instanceof Error ? err.message : 'Unable to load session');
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void loadSession();
    return () => {
      active = false;
    };
  }, [router]);

  const logout = useCallback(async (): Promise<void> => {
    await apiRequest<{ loggedOut: boolean }>(API_ENDPOINTS.LOGOUT, { method: 'POST' }, false);
    router.replace(AUTH_ROUTES.LOGIN);
  }, [router]);

  return { session, isLoading, errorMessage, logout };
}
