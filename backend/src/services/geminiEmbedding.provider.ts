import { EMBEDDING_DEFAULTS, ERROR_CODES, HTTP_STATUS } from '../config/constants.js';
import { BadGatewayError } from '../errors/AppError.js';
import type { EmbeddingProvider } from './embeddingProvider.js';

interface GeminiEmbeddingConfig {
  apiKey: string;
  model: string;
  dimensions: number;
  batchSize?: number;
  batchDelayMs?: number;
  timeoutMs?: number;
  maxRetries?: number;
  initialBackoffMs?: number;
  apiBaseUrl?: string;
  fetchFn?: typeof fetch;
  sleepFn?: (ms: number) => Promise<void>;
}

interface GeminiBatchResponse {
  embeddings?: Array<{ values?: number[] }>;
  error?: { message?: string };
}

interface GeminiSingleResponse {
  embedding?: { values?: number[] };
  error?: { message?: string };
}

const DEFAULT_JITTER_FACTOR = 0.2;
const MILLISECONDS_PER_SECOND = 1000;

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function l2Normalize(vector: ReadonlyArray<number>): number[] {
  let sumSquares = 0;
  for (const value of vector) {
    sumSquares += value * value;
  }
  const norm = Math.sqrt(sumSquares);
  if (norm === 0) {
    return [...vector];
  }
  return vector.map((value) => value / norm);
}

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

export class GeminiEmbeddingProvider implements EmbeddingProvider {
  private readonly apiKey: string;
  private readonly model: string;
  private readonly dimensions: number;
  private readonly batchSize: number;
  private readonly batchDelayMs: number;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly initialBackoffMs: number;
  private readonly apiBaseUrl: string;
  private readonly fetchFn: typeof fetch;
  private readonly sleepFn: (ms: number) => Promise<void>;

  constructor(config: GeminiEmbeddingConfig) {
    this.apiKey = config.apiKey;
    this.model = config.model;
    this.dimensions = config.dimensions;
    this.batchSize = config.batchSize ?? EMBEDDING_DEFAULTS.BATCH_SIZE;
    this.batchDelayMs = config.batchDelayMs ?? EMBEDDING_DEFAULTS.BATCH_DELAY_MS;
    this.timeoutMs = config.timeoutMs ?? EMBEDDING_DEFAULTS.TIMEOUT_MS;
    this.maxRetries = config.maxRetries ?? EMBEDDING_DEFAULTS.MAX_RETRIES;
    this.initialBackoffMs = config.initialBackoffMs ?? EMBEDDING_DEFAULTS.INITIAL_BACKOFF_MS;
    this.apiBaseUrl = config.apiBaseUrl ?? EMBEDDING_DEFAULTS.API_BASE_URL;
    this.fetchFn = config.fetchFn ?? globalThis.fetch;
    this.sleepFn = config.sleepFn ?? defaultSleep;
  }

  async embedDocuments(texts: ReadonlyArray<string>): Promise<number[][]> {
    if (texts.length === 0) {
      return [];
    }

    const vectors: number[][] = [];
    for (let start = 0; start < texts.length; start += this.batchSize) {
      if (start > 0 && this.batchDelayMs > 0) {
        await this.sleepFn(this.batchDelayMs);
      }
      const batch = texts.slice(start, start + this.batchSize);
      const batchVectors = await this.embedBatch(batch);
      vectors.push(...batchVectors);
    }
    return vectors;
  }

  async embedQuery(text: string): Promise<number[]> {
    const endpoint = `${this.apiBaseUrl}/models/${this.model}:embedContent`;
    const body = {
      model: `models/${this.model}`,
      content: { parts: [{ text }] },
      taskType: 'RETRIEVAL_QUERY',
      outputDimensionality: this.dimensions,
    };

    const payload = await this.postJsonWithRetry<GeminiSingleResponse>(endpoint, body);
    const values = payload.embedding?.values;
    if (!values || values.length !== this.dimensions) {
      throw new BadGatewayError(
        'Gemini embedding response returned unexpected vector dimensions',
        ERROR_CODES.EMBEDDING_FAILED,
      );
    }
    return this.normalizeIfTruncated(values);
  }

  private async embedBatch(batch: ReadonlyArray<string>): Promise<number[][]> {
    const endpoint = `${this.apiBaseUrl}/models/${this.model}:batchEmbedContents`;
    const body = {
      requests: batch.map((text) => ({
        model: `models/${this.model}`,
        content: { parts: [{ text }] },
        taskType: 'RETRIEVAL_DOCUMENT',
        outputDimensionality: this.dimensions,
      })),
    };

    const payload = await this.postJsonWithRetry<GeminiBatchResponse>(endpoint, body);
    const items = payload.embeddings;
    if (!items || items.length !== batch.length) {
      throw new BadGatewayError(
        'Gemini batch embedding response count did not match request batch',
        ERROR_CODES.EMBEDDING_FAILED,
      );
    }

    return items.map((item) => {
      const values = item.values;
      if (!values || values.length !== this.dimensions) {
        throw new BadGatewayError(
          'Gemini batch embedding returned unexpected vector dimensions',
          ERROR_CODES.EMBEDDING_FAILED,
        );
      }
      return this.normalizeIfTruncated(values);
    });
  }

  // Gemini MRL embeddings truncated below 3072 dimensions are not unit-normalized by the API.
  private normalizeIfTruncated(vector: ReadonlyArray<number>): number[] {
    if (this.dimensions < EMBEDDING_DEFAULTS.NATIVE_FULL_DIMENSIONS) {
      return l2Normalize(vector);
    }
    return [...vector];
  }

  private computeBackoffMs(attempt: number, retryAfterHeader: string | null): number {
    const retryAfter = parseRetryAfterMs(retryAfterHeader);
    if (retryAfter !== null) {
      return retryAfter;
    }
    const base = this.initialBackoffMs * 2 ** attempt;
    const jitter = Math.floor(base * DEFAULT_JITTER_FACTOR * Math.random());
    return base + jitter;
  }

  private async executeJsonPost(url: string, body: unknown): Promise<Response> {
    return this.fetchFn(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [EMBEDDING_DEFAULTS.API_KEY_HEADER]: this.apiKey,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
  }

  private async postJsonWithRetry<TResponse>(url: string, body: unknown): Promise<TResponse> {
    for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
      let response: Response;
      try {
        response = await this.executeJsonPost(url, body);
      } catch (err) {
        if (attempt === this.maxRetries) {
          const reason = err instanceof Error ? err.message : 'Network or timeout error';
          throw new BadGatewayError(
            `Gemini embedding request failed: ${reason}`,
            ERROR_CODES.EMBEDDING_FAILED,
          );
        }
        await this.sleepFn(this.computeBackoffMs(attempt, null));
        continue;
      }

      if (response.ok) {
        return (await response.json()) as TResponse;
      }

      if (isRetryableStatus(response.status) && attempt < this.maxRetries) {
        await this.sleepFn(this.computeBackoffMs(attempt, response.headers.get('retry-after')));
        continue;
      }

      throw await this.buildProviderError(response);
    }

    throw new BadGatewayError('Gemini embedding retries exhausted', ERROR_CODES.EMBEDDING_FAILED);
  }

  private async buildProviderError(response: Response): Promise<BadGatewayError> {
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
}
