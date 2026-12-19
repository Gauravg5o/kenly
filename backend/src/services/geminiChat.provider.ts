import {
  CHAT_DEFAULTS,
  EMBEDDING_DEFAULTS,
  ERROR_CODES,
  HTTP_STATUS,
} from '../config/constants.js';
import { BadGatewayError } from '../errors/AppError.js';
import type { ChatGenerationParams } from '../types/chat.types.js';
import type { ChatProvider } from './chatProvider.js';

interface GeminiChatConfig {
  apiKey: string;
  model: string;
  timeoutMs?: number;
  maxRetries?: number;
  initialBackoffMs?: number;
  apiBaseUrl?: string;
  fetchFn?: typeof fetch;
  sleepFn?: (ms: number) => Promise<void>;
}

interface GeminiStreamChunk {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
}

const DEFAULT_JITTER_FACTOR = 0.2;
const MILLISECONDS_PER_SECOND = 1000;

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function isRetryableStatus(status: number): boolean {
  return status === HTTP_STATUS.TOO_MANY_REQUESTS || status >= HTTP_STATUS.INTERNAL_SERVER_ERROR;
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

function buildCombinedSignal(timeoutMs: number, externalSignal?: AbortSignal): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  return externalSignal ? AbortSignal.any([externalSignal, timeoutSignal]) : timeoutSignal;
}

function extractTextDeltasFromSseLine(rawLine: string): string[] {
  const line = rawLine.trim();
  if (!line.startsWith('data:')) {
    return [];
  }
  const jsonPayload = line.slice('data:'.length).trim();
  if (!jsonPayload || jsonPayload === '[DONE]') {
    return [];
  }

  let parsed: GeminiStreamChunk;
  try {
    parsed = JSON.parse(jsonPayload) as GeminiStreamChunk;
  } catch {
    return [];
  }

  const parts = parsed.candidates?.[0]?.content?.parts ?? [];
  const deltas: string[] = [];
  for (const part of parts) {
    if (typeof part.text === 'string' && part.text.length > 0) {
      deltas.push(part.text);
    }
  }
  return deltas;
}

async function* readSseTextDeltas(body: ReadableStream<Uint8Array>): AsyncIterable<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        break;
      }
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        for (const delta of extractTextDeltasFromSseLine(line)) {
          yield delta;
        }
      }
    }
    if (buffer.trim().length > 0) {
      for (const delta of extractTextDeltasFromSseLine(buffer)) {
        yield delta;
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export class GeminiChatProvider implements ChatProvider {
  private readonly apiKey: string;
  private readonly model: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly initialBackoffMs: number;
  private readonly apiBaseUrl: string;
  private readonly fetchFn: typeof fetch | undefined;
  private readonly sleepFn: (ms: number) => Promise<void>;

  constructor(config: GeminiChatConfig) {
    this.apiKey = config.apiKey;
    this.model = config.model;
    this.timeoutMs = config.timeoutMs ?? CHAT_DEFAULTS.TIMEOUT_MS;
    this.maxRetries = config.maxRetries ?? CHAT_DEFAULTS.MAX_RETRIES;
    this.initialBackoffMs = config.initialBackoffMs ?? CHAT_DEFAULTS.INITIAL_BACKOFF_MS;
    this.apiBaseUrl = config.apiBaseUrl ?? EMBEDDING_DEFAULTS.API_BASE_URL;
    this.fetchFn = config.fetchFn;
    this.sleepFn = config.sleepFn ?? defaultSleep;
  }

  async *streamReply(params: ChatGenerationParams): AsyncIterable<string> {
    const endpoint = `${this.apiBaseUrl}/models/${this.model}:streamGenerateContent?alt=sse`;
    const body = {
      systemInstruction: {
        parts: [{ text: params.systemInstruction }],
      },
      contents: params.messages.map((message) => ({
        role: message.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: message.content }],
      })),
    };

    const response = await this.openStreamWithRetry(endpoint, body, params.signal);
    if (!response.body) {
      throw new BadGatewayError(
        'Gemini chat response returned an empty stream',
        ERROR_CODES.CHAT_PROVIDER_FAILED,
      );
    }

    yield* readSseTextDeltas(response.body);
  }

  private computeBackoffMs(attempt: number, retryAfterHeader: string | null): number {
    const retryAfter = parseRetryAfterMs(retryAfterHeader);
    if (retryAfter !== null) {
      return retryAfter;
    }
    const base = this.initialBackoffMs * 2 ** attempt;
    return base + Math.floor(base * DEFAULT_JITTER_FACTOR * Math.random());
  }

  private async openStreamWithRetry(
    url: string,
    body: unknown,
    externalSignal?: AbortSignal,
  ): Promise<Response> {
    const requestFetch = this.fetchFn ?? globalThis.fetch;

    for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
      let response: Response;
      try {
        response = await requestFetch(url, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            [EMBEDDING_DEFAULTS.API_KEY_HEADER]: this.apiKey,
          },
          body: JSON.stringify(body),
          signal: buildCombinedSignal(this.timeoutMs, externalSignal),
        });
      } catch (err) {
        if (externalSignal?.aborted) {
          throw err;
        }
        if (attempt === this.maxRetries) {
          const reason = err instanceof Error ? err.message : 'Network or timeout error';
          throw new BadGatewayError(
            `Gemini chat request failed: ${reason}`,
            ERROR_CODES.CHAT_PROVIDER_FAILED,
          );
        }
        await this.sleepFn(this.computeBackoffMs(attempt, null));
        continue;
      }

      if (response.ok) {
        return response;
      }

      if (isRetryableStatus(response.status) && attempt < this.maxRetries) {
        await this.sleepFn(this.computeBackoffMs(attempt, response.headers.get('retry-after')));
        continue;
      }

      throw new BadGatewayError(
        `Gemini chat provider rejected request (HTTP ${response.status})`,
        ERROR_CODES.CHAT_PROVIDER_FAILED,
      );
    }

    throw new BadGatewayError('Gemini chat retries exhausted', ERROR_CODES.CHAT_PROVIDER_FAILED);
  }
}
