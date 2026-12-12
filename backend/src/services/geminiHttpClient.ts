import { EMBEDDING_DEFAULTS, ERROR_CODES, HTTP_STATUS } from '../config/constants.js';
import { BadGatewayError } from '../errors/AppError.js';

export interface GeminiHttpConfig {
  apiKey: string;
  timeoutMs: number;
  maxRetries: number;
  initialBackoffMs: number;
  fetchFn?: typeof fetch | undefined;
  sleepFn: (ms: number) => Promise<void>;
}

const DEFAULT_JITTER_FACTOR = 0.2;
const MILLISECONDS_PER_SECOND = 1000;

function parseRetryAfterMs(headerValue: string | null): number | null {
  if (!headerValue) {
    return null;
  }
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.ceil(seconds * MILLISECONDS_PER_SECOND);
  }
  return null;
}

function isRetryableStatus(status: number): boolean {
  return status === HTTP_STATUS.TOO_MANY_REQUESTS || status >= HTTP_STATUS.INTERNAL_SERVER_ERROR;
}

function computeBackoffMs(
  attempt: number,
  initialBackoffMs: number,
  retryAfterHeader: string | null,
): number {
  const retryAfter = parseRetryAfterMs(retryAfterHeader);
  if (retryAfter !== null) {
    return retryAfter;
  }
  const base = initialBackoffMs * 2 ** attempt;
  const jitter = Math.floor(base * DEFAULT_JITTER_FACTOR * Math.random());
  return base + jitter;
}

async function buildGeminiProviderError(response: Response): Promise<BadGatewayError> {
  let detail = `HTTP ${response.status}`;
  try {
    const errorJson = (await response.json()) as { error?: { message?: string } };
    if (errorJson.error?.message) {
      detail = `${detail}: ${errorJson.error.message}`;
    }
  } catch {
    // Keep status fallback when provider returns a non-JSON error body.
  }
  if (response.status === HTTP_STATUS.TOO_MANY_REQUESTS) {
    return new BadGatewayError(
      `Gemini embedding rate limit exceeded (${detail})`,
      ERROR_CODES.EMBEDDING_FAILED,
    );
  }
  return new BadGatewayError(
    `Gemini embedding provider rejected request (${detail})`,
    ERROR_CODES.EMBEDDING_FAILED,
  );
}

export async function postGeminiJsonWithRetry<TResponse>(
  url: string,
  body: unknown,
  config: GeminiHttpConfig,
): Promise<TResponse> {
  const requestFetch = config.fetchFn ?? globalThis.fetch;

  for (let attempt = 0; attempt <= config.maxRetries; attempt += 1) {
    let response: Response;
    try {
      response = await requestFetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          [EMBEDDING_DEFAULTS.API_KEY_HEADER]: config.apiKey,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(config.timeoutMs),
      });
    } catch (err) {
      if (attempt === config.maxRetries) {
        const reason = err instanceof Error ? err.message : 'Network or timeout error';
        throw new BadGatewayError(
          `Gemini embedding request failed: ${reason}`,
          ERROR_CODES.EMBEDDING_FAILED,
        );
      }
      await config.sleepFn(computeBackoffMs(attempt, config.initialBackoffMs, null));
      continue;
    }

    if (response.ok) {
      return (await response.json()) as TResponse;
    }

    if (isRetryableStatus(response.status) && attempt < config.maxRetries) {
      const delayMs = computeBackoffMs(
        attempt,
        config.initialBackoffMs,
        response.headers.get('retry-after'),
      );
      await config.sleepFn(delayMs);
      continue;
    }

    throw await buildGeminiProviderError(response);
  }

  throw new BadGatewayError('Gemini embedding retries exhausted', ERROR_CODES.EMBEDDING_FAILED);
}
