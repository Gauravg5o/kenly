import path from 'node:path';
import { type DocumentMimeType, INGESTION } from '../config/constants.js';
import { BadRequestError, PayloadTooLargeError } from '../errors/AppError.js';

export interface ValidatedUploadFile {
  sanitizedName: string;
  mimeType: DocumentMimeType;
  sizeBytes: number;
  buffer: Buffer;
}

const PDF_MAGIC_PREFIX = Buffer.from('%PDF-', 'ascii');
const EXTENSION_TO_MIME: Record<string, DocumentMimeType> = {
  '.pdf': 'application/pdf',
  '.txt': 'text/plain',
};

const BINARY_SIGNATURES: ReadonlyArray<Buffer> = [
  PDF_MAGIC_PREFIX,
  Buffer.from([0x89, 0x50, 0x4e, 0x47]), // PNG
  Buffer.from([0xff, 0xd8, 0xff]), // JPEG
  Buffer.from('GIF8', 'ascii'),
  Buffer.from([0x50, 0x4b, 0x03, 0x04]), // ZIP / DOCX
  Buffer.from([0x4d, 0x5a]), // Windows PE executable
  Buffer.from([0x7f, 0x45, 0x4c, 0x46]), // ELF binary
];

function isPlainTextBuffer(buffer: Buffer): boolean {
  for (const sig of BINARY_SIGNATURES) {
    if (buffer.length >= sig.length && buffer.subarray(0, sig.length).equals(sig)) {
      return false;
    }
  }

  try {
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    for (let i = 0; i < decoded.length; i += 1) {
      const code = decoded.charCodeAt(i);
      const isAllowedWhitespace = code === 9 || code === 10 || code === 13;
      if (code === 0 || (code < 32 && !isAllowedWhitespace)) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

function sanitizeFilename(originalName: string, mimeType: DocumentMimeType): string {
  const base = path.basename(originalName).trim();
  const cleaned = base.replace(/[^a-zA-Z0-9._ -]/g, '_').replace(/\s+/g, ' ');
  const fallback = mimeType === 'application/pdf' ? 'document.pdf' : 'document.txt';
  if (cleaned.length === 0) {
    return fallback;
  }
  return cleaned.slice(0, INGESTION.FILENAME_MAX_LENGTH);
}

export function validateAndNormalizeUpload(
  file: Express.Multer.File | undefined,
): ValidatedUploadFile {
  if (!file) {
    throw new BadRequestError('A PDF or TXT file is required');
  }
  if (file.size === 0 || file.buffer.length === 0) {
    throw new BadRequestError('Uploaded file cannot be empty');
  }
  if (file.size > INGESTION.MAX_UPLOAD_BYTES) {
    throw new PayloadTooLargeError('Uploaded file exceeds maximum allowed size');
  }

  const ext = path.extname(file.originalname).toLowerCase();
  const expectedMime = EXTENSION_TO_MIME[ext];
  if (!expectedMime || expectedMime !== file.mimetype) {
    throw new BadRequestError('Only PDF (.pdf) and plain text (.txt) files are supported');
  }

  if (expectedMime === 'application/pdf') {
    const hasPdfMagic =
      file.buffer.length >= PDF_MAGIC_PREFIX.length &&
      file.buffer.subarray(0, PDF_MAGIC_PREFIX.length).equals(PDF_MAGIC_PREFIX);
    if (!hasPdfMagic) {
      throw new BadRequestError('File contents do not match a valid PDF document');
    }
  } else if (!isPlainTextBuffer(file.buffer)) {
    throw new BadRequestError('File contents do not match valid UTF-8 plain text');
  }

  return {
    sanitizedName: sanitizeFilename(file.originalname, expectedMime),
    mimeType: expectedMime,
    sizeBytes: file.size,
    buffer: file.buffer,
  };
}
