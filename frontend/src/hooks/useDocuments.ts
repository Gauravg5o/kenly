'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiRequest, ApiRequestError } from '@/lib/apiClient';
import {
  API_ENDPOINTS,
  AUTH_ROUTES,
  DOCUMENT_POLL_INTERVAL_MS,
  HTTP_STATUS_UNAUTHORIZED,
} from '@/lib/constants';
import type { PublicDocument } from '@/types/api';

interface UseDocumentsResult {
  documents: PublicDocument[];
  isLoading: boolean;
  isUploading: boolean;
  busyDocumentId: string | null;
  errorMessage: string | null;
  uploadDocument: (file: File) => Promise<boolean>;
  deleteDocument: (documentId: string) => Promise<void>;
  retryDocument: (documentId: string) => Promise<void>;
}

export function useDocuments(): UseDocumentsResult {
  const router = useRouter();
  const [documents, setDocuments] = useState<PublicDocument[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [busyDocumentId, setBusyDocumentId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleRequestError = useCallback(
    (err: unknown, fallback: string): void => {
      if (err instanceof ApiRequestError && err.statusCode === HTTP_STATUS_UNAUTHORIZED) {
        router.replace(AUTH_ROUTES.LOGIN);
        return;
      }
      setErrorMessage(err instanceof Error ? err.message : fallback);
    },
    [router],
  );

  const fetchDocuments = useCallback(async (): Promise<void> => {
    try {
      const response = await apiRequest<{ documents: PublicDocument[] }>(API_ENDPOINTS.DOCUMENTS);
      setDocuments(response.documents);
      setErrorMessage(null);
    } catch (err) {
      handleRequestError(err, 'Unable to load workspace documents');
    } finally {
      setIsLoading(false);
    }
  }, [handleRequestError]);

  useEffect(() => {
    void fetchDocuments();
  }, [fetchDocuments]);

  useEffect(() => {
    const hasActiveIngestion = documents.some(
      (doc) => doc.status === 'pending' || doc.status === 'processing',
    );
    if (!hasActiveIngestion) {
      return undefined;
    }

    const timer = setInterval(() => {
      void fetchDocuments();
    }, DOCUMENT_POLL_INTERVAL_MS);

    return () => {
      clearInterval(timer);
    };
  }, [documents, fetchDocuments]);

  const uploadDocument = useCallback(
    async (file: File): Promise<boolean> => {
      setIsUploading(true);
      setErrorMessage(null);
      try {
        const formData = new FormData();
        formData.append('file', file);
        const response = await apiRequest<{ document: PublicDocument }>(API_ENDPOINTS.DOCUMENTS, {
          method: 'POST',
          body: formData,
        });
        setDocuments((prev) => [response.document, ...prev]);
        return true;
      } catch (err) {
        handleRequestError(err, 'Failed to upload document');
        return false;
      } finally {
        setIsUploading(false);
      }
    },
    [handleRequestError],
  );

  const deleteDocument = useCallback(
    async (documentId: string): Promise<void> => {
      setBusyDocumentId(documentId);
      setErrorMessage(null);
      try {
        await apiRequest<{ deleted: boolean }>(`${API_ENDPOINTS.DOCUMENTS}/${documentId}`, {
          method: 'DELETE',
        });
        setDocuments((prev) => prev.filter((doc) => doc.id !== documentId));
      } catch (err) {
        handleRequestError(err, 'Failed to delete document');
      } finally {
        setBusyDocumentId(null);
      }
    },
    [handleRequestError],
  );

  const retryDocument = useCallback(
    async (documentId: string): Promise<void> => {
      setBusyDocumentId(documentId);
      setErrorMessage(null);
      try {
        const response = await apiRequest<{ document: PublicDocument }>(
          `${API_ENDPOINTS.DOCUMENTS}/${documentId}/retry`,
          { method: 'POST' },
        );
        setDocuments((prev) =>
          prev.map((doc) => (doc.id === documentId ? response.document : doc)),
        );
      } catch (err) {
        handleRequestError(err, 'Failed to retry ingestion');
      } finally {
        setBusyDocumentId(null);
      }
    },
    [handleRequestError],
  );

  return {
    documents,
    isLoading,
    isUploading,
    busyDocumentId,
    errorMessage,
    uploadDocument,
    deleteDocument,
    retryDocument,
  };
}
