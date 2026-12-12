'use client';

import { type ChangeEvent, type FormEvent, type ReactElement, useRef, useState } from 'react';
import { ErrorBanner } from '@/components/auth/ErrorBanner';
import { MAX_UPLOAD_MB } from '@/lib/constants';

interface DocumentUploadFormProps {
  isUploading: boolean;
  uploadErrorMessage: string | null;
  onClearError: () => void;
  onUpload: (file: File) => Promise<boolean>;
}

export function DocumentUploadForm({
  isUploading,
  uploadErrorMessage,
  onClearError,
  onUpload,
}: DocumentUploadFormProps): ReactElement {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  function handleFileChange(event: ChangeEvent<HTMLInputElement>): void {
    onClearError();
    const file = event.target.files?.[0] ?? null;
    setSelectedFile(file);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!selectedFile) {
      return;
    }
    const succeeded = await onUpload(selectedFile);
    if (succeeded) {
      setSelectedFile(null);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <form
        onSubmit={(event) => {
          void handleSubmit(event);
        }}
        className="flex flex-col gap-3 rounded-card border border-border bg-surface-muted p-5 sm:flex-row sm:items-end sm:justify-between"
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor="document-file" className="text-sm font-medium text-ink">
            Upload knowledge document
          </label>
          <input
            ref={inputRef}
            id="document-file"
            name="file"
            type="file"
            accept=".pdf,.txt,application/pdf,text/plain"
            onChange={handleFileChange}
            disabled={isUploading}
            className="text-sm text-ink file:mr-3 file:rounded-input file:border file:border-border file:bg-surface file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-ink hover:file:bg-canvas focus:outline-none"
          />
          <p className="text-xs text-ink-muted">
            Supported formats: PDF or TXT up to {MAX_UPLOAD_MB} MB.
          </p>
        </div>

        <button
          type="submit"
          disabled={!selectedFile || isUploading}
          className="rounded-input bg-brand px-4 py-2 text-sm font-medium text-brand-ink hover:bg-brand-hover focus:outline-none focus:ring-2 focus:ring-brand/30 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isUploading ? 'Uploading...' : 'Upload document'}
        </button>
      </form>
      <ErrorBanner message={uploadErrorMessage} />
    </div>
  );
}
