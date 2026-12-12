import { extractText, getDocumentProxy } from 'unpdf';
import { type DocumentMimeType, INGESTION } from '../config/constants.js';
import { BadRequestError } from '../errors/AppError.js';

function normalizeExtractedText(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function extractPdfTextWithPageCheck(buffer: Buffer): Promise<string> {
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  try {
    if (pdf.numPages > INGESTION.MAX_PDF_PAGES) {
      throw new BadRequestError(
        `PDF exceeds maximum page limit of ${INGESTION.MAX_PDF_PAGES} pages`,
      );
    }
    const extracted = await extractText(pdf, { mergePages: true });
    return extracted.text;
  } finally {
    await pdf.destroy();
  }
}

async function withExtractionTimeout<T>(operation: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new BadRequestError('Text extraction timed out'));
    }, INGESTION.EXTRACTION_TIMEOUT_MS);
  });

  try {
    return await Promise.race([operation, timeoutPromise]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export async function extractTextFromUpload(
  buffer: Buffer,
  mimeType: DocumentMimeType,
): Promise<string> {
  const rawText =
    mimeType === 'text/plain'
      ? buffer.toString('utf8')
      : await withExtractionTimeout(extractPdfTextWithPageCheck(buffer));

  const normalized = normalizeExtractedText(rawText);
  if (normalized.length === 0) {
    throw new BadRequestError(
      'No extractable text found in document. Image-only PDFs are not supported.',
    );
  }
  return normalized;
}
