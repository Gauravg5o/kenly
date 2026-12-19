import { describe, expect, it } from 'vitest';
import { chunkDocumentText } from '../../src/services/chunking.service.js';

describe('Chunking service', () => {
  it('returns an empty array for blank or whitespace-only text', () => {
    expect(chunkDocumentText('   \n\n\t  ')).toEqual([]);
  });

  it('splits multi-paragraph text near target token size with overlap', () => {
    const paragraphs = Array.from({ length: 24 }, (_, idx) => {
      return `Paragraph ${idx + 1} explains workspace isolation, retrieval indexing, and source citations in Kenly.`;
    });
    const documentText = paragraphs.join('\n\n');

    const chunks = chunkDocumentText(documentText, { targetTokens: 150, overlapTokens: 35 });

    expect(chunks.length).toBeGreaterThan(2);
    for (let i = 0; i < chunks.length; i += 1) {
      const chunk = chunks[i];
      expect(chunk?.index).toBe(i);
      expect(chunk?.tokenCount).toBeGreaterThan(0);
      expect(chunk?.tokenCount).toBeLessThanOrEqual(150);
    }

    const firstChunkTail = chunks[0]?.text.split('\n\n').at(-1) ?? '';
    expect(firstChunkTail.length).toBeGreaterThan(0);
    expect(chunks[1]?.text.includes(firstChunkTail)).toBe(true);
  });

  it('splits an oversized single sentence into chunks within the token limit', () => {
    const hugeSentence = Array.from({ length: 650 }, (_, idx) => `token${idx}`).join(' ');
    const chunks = chunkDocumentText(hugeSentence, { targetTokens: 150, overlapTokens: 25 });

    expect(chunks.length).toBeGreaterThan(3);
    for (const chunk of chunks) {
      expect(chunk.tokenCount).toBeLessThanOrEqual(150);
    }
  });
});
