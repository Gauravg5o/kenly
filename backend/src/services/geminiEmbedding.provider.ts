import { EMBEDDING_DEFAULTS, ERROR_CODES } from '../config/constants.js';
import { BadGatewayError } from '../errors/AppError.js';
import type { EmbeddingProvider } from './embeddingProvider.js';
import { type GeminiHttpConfig, postGeminiJsonWithRetry } from './geminiHttpClient.js';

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
}

interface GeminiSingleResponse {
  embedding?: { values?: number[] };
}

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

export class GeminiEmbeddingProvider implements EmbeddingProvider {
  private readonly model: string;
  private readonly dimensions: number;
  private readonly batchSize: number;
  private readonly batchDelayMs: number;
  private readonly apiBaseUrl: string;
  private readonly httpConfig: GeminiHttpConfig;

  constructor(config: GeminiEmbeddingConfig) {
    this.model = config.model;
    this.dimensions = config.dimensions;
    this.batchSize = config.batchSize ?? EMBEDDING_DEFAULTS.BATCH_SIZE;
    this.batchDelayMs = config.batchDelayMs ?? EMBEDDING_DEFAULTS.BATCH_DELAY_MS;
    this.apiBaseUrl = config.apiBaseUrl ?? EMBEDDING_DEFAULTS.API_BASE_URL;
    this.httpConfig = {
      apiKey: config.apiKey,
      timeoutMs: config.timeoutMs ?? EMBEDDING_DEFAULTS.TIMEOUT_MS,
      maxRetries: config.maxRetries ?? EMBEDDING_DEFAULTS.MAX_RETRIES,
      initialBackoffMs: config.initialBackoffMs ?? EMBEDDING_DEFAULTS.INITIAL_BACKOFF_MS,
      fetchFn: config.fetchFn,
      sleepFn: config.sleepFn ?? defaultSleep,
    };
  }

  async embedDocuments(texts: ReadonlyArray<string>): Promise<number[][]> {
    if (texts.length === 0) {
      return [];
    }

    const vectors: number[][] = [];
    for (let start = 0; start < texts.length; start += this.batchSize) {
      if (start > 0 && this.batchDelayMs > 0) {
        await this.httpConfig.sleepFn(this.batchDelayMs);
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

    const payload = await postGeminiJsonWithRetry<GeminiSingleResponse>(
      endpoint,
      body,
      this.httpConfig,
    );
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

    const payload = await postGeminiJsonWithRetry<GeminiBatchResponse>(
      endpoint,
      body,
      this.httpConfig,
    );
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
}
