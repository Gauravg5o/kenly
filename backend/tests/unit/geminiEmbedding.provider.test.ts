import { describe, expect, it, vi } from 'vitest';
import { BadGatewayError } from '../../src/errors/AppError.js';
import { GeminiEmbeddingProvider } from '../../src/services/geminiEmbedding.provider.js';

function createJsonResponse(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

describe('GeminiEmbeddingProvider', () => {
  it('sends the API key in x-goog-api-key header, batches texts, and L2-normalizes vectors below 3072 dims', async () => {
    const fetchMock = vi.fn<typeof fetch>(async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as {
        requests: Array<{ taskType: string; outputDimensionality: number }>;
      };
      return createJsonResponse(200, {
        embeddings: body.requests.map(() => ({ values: [3, 4, 0, 0] })),
      });
    });
    const sleepMock = vi.fn(async () => {});

    const provider = new GeminiEmbeddingProvider({
      apiKey: 'secret-gemini-key',
      model: 'gemini-embedding-001',
      dimensions: 4,
      batchSize: 2,
      batchDelayMs: 10,
      fetchFn: fetchMock,
      sleepFn: sleepMock,
    });

    const vectors = await provider.embedDocuments(['doc-1', 'doc-2', 'doc-3']);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(sleepMock).toHaveBeenCalledTimes(1);

    const [firstUrl, firstInit] = fetchMock.mock.calls[0] ?? [];
    expect(String(firstUrl)).not.toContain('secret-gemini-key');
    expect(String(firstUrl)).toContain(':batchEmbedContents');
    expect((firstInit?.headers as Record<string, string>)['x-goog-api-key']).toBe(
      'secret-gemini-key',
    );

    expect(vectors).toHaveLength(3);
    expect(vectors[0]?.[0]).toBeCloseTo(0.6, 5);
    expect(vectors[0]?.[1]).toBeCloseTo(0.8, 5);
  });

  it('embeds search queries with RETRIEVAL_QUERY taskType', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(200, { embedding: { values: [0, 5, 0, 0] } }),
    );

    const provider = new GeminiEmbeddingProvider({
      apiKey: 'secret-gemini-key',
      model: 'gemini-embedding-001',
      dimensions: 4,
      fetchFn: fetchMock,
    });

    const vector = await provider.embedQuery('how do retries work?');

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toContain(':embedContent');
    const parsedBody = JSON.parse(String(init?.body)) as { taskType: string };
    expect(parsedBody.taskType).toBe('RETRIEVAL_QUERY');
    expect(vector).toEqual([0, 1, 0, 0]);
  });

  it('retries on 429 rate-limit responses and honors Retry-After header', async () => {
    let attempts = 0;
    const fetchMock = vi.fn<typeof fetch>(async () => {
      attempts += 1;
      if (attempts === 1) {
        return createJsonResponse(
          429,
          { error: { message: 'Quota exceeded' } },
          { 'retry-after': '2' },
        );
      }
      return createJsonResponse(200, {
        embeddings: [{ values: [1, 0, 0, 0] }],
      });
    });
    const sleepMock = vi.fn(async () => {});

    const provider = new GeminiEmbeddingProvider({
      apiKey: 'secret-gemini-key',
      model: 'gemini-embedding-001',
      dimensions: 4,
      maxRetries: 2,
      fetchFn: fetchMock,
      sleepFn: sleepMock,
    });

    const vectors = await provider.embedDocuments(['hello']);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(sleepMock).toHaveBeenCalledWith(2000);
    expect(vectors).toEqual([[1, 0, 0, 0]]);
  });

  it('fails fast on 401 unauthorized without retrying', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      createJsonResponse(401, { error: { message: 'Invalid API key' } }),
    );
    const sleepMock = vi.fn(async () => {});

    const provider = new GeminiEmbeddingProvider({
      apiKey: 'bad-key',
      model: 'gemini-embedding-001',
      dimensions: 4,
      maxRetries: 3,
      fetchFn: fetchMock,
      sleepFn: sleepMock,
    });

    await expect(provider.embedQuery('hello')).rejects.toThrow(BadGatewayError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sleepMock).not.toHaveBeenCalled();
  });

  it('retries network timeouts and surfaces a clear error when retries are exhausted', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => {
      throw new Error('Request timed out');
    });
    const sleepMock = vi.fn(async () => {});

    const provider = new GeminiEmbeddingProvider({
      apiKey: 'secret-key',
      model: 'gemini-embedding-001',
      dimensions: 4,
      maxRetries: 2,
      initialBackoffMs: 10,
      fetchFn: fetchMock,
      sleepFn: sleepMock,
    });

    await expect(provider.embedQuery('hello')).rejects.toThrow(/Gemini embedding request failed/);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
