import { getEncoding } from 'js-tiktoken';
import { INGESTION } from '../config/constants.js';
import type { TextChunk } from '../types/rag.types.js';

interface ChunkingOptions {
  targetTokens?: number;
  overlapTokens?: number;
}

const tokenEncoder = getEncoding('cl100k_base');

function countTokens(text: string): number {
  return tokenEncoder.encode(text).length;
}

function splitLongSegmentByTokens(segment: string, maxTokens: number): string[] {
  const tokens = tokenEncoder.encode(segment);
  const parts: string[] = [];
  for (let start = 0; start < tokens.length; start += maxTokens) {
    const slice = tokens.slice(start, start + maxTokens);
    const decoded = tokenEncoder.decode(slice).trim();
    if (decoded.length > 0) {
      parts.push(decoded);
    }
  }
  return parts;
}

function splitIntoSemanticUnits(text: string, maxUnitTokens: number): string[] {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0);

  const units: string[] = [];
  for (const paragraph of paragraphs) {
    if (countTokens(paragraph) <= maxUnitTokens) {
      units.push(paragraph);
      continue;
    }
    const sentences = paragraph
      .split(/(?<=[.!?])\s+/)
      .map((sentence) => sentence.trim())
      .filter((sentence) => sentence.length > 0);

    for (const sentence of sentences) {
      if (countTokens(sentence) <= maxUnitTokens) {
        units.push(sentence);
      } else {
        units.push(...splitLongSegmentByTokens(sentence, maxUnitTokens));
      }
    }
  }
  return units;
}

function buildOverlapUnits(units: ReadonlyArray<string>, overlapTokens: number): string[] {
  if (overlapTokens <= 0 || units.length === 0) {
    return [];
  }
  const carried: string[] = [];
  let carriedTokens = 0;
  for (let idx = units.length - 1; idx >= 0; idx -= 1) {
    const candidate = units[idx];
    if (!candidate) {
      continue;
    }
    const candidateTokens = countTokens(candidate);
    if (carriedTokens + candidateTokens > overlapTokens && carried.length > 0) {
      break;
    }
    if (candidateTokens > overlapTokens && carried.length === 0) {
      const tokens = tokenEncoder.encode(candidate);
      const tail = tokenEncoder.decode(tokens.slice(-overlapTokens)).trim();
      if (tail.length > 0) {
        carried.unshift(tail);
      }
      break;
    }
    carried.unshift(candidate);
    carriedTokens += candidateTokens;
  }
  return carried;
}

export function chunkDocumentText(rawText: string, options: ChunkingOptions = {}): TextChunk[] {
  const targetTokens = options.targetTokens ?? INGESTION.CHUNK_TARGET_TOKENS;
  const overlapTokens = options.overlapTokens ?? INGESTION.CHUNK_OVERLAP_TOKENS;
  const normalized = rawText.replace(/\r\n?/g, '\n').trim();
  if (normalized.length === 0) {
    return [];
  }

  const maxUnitTokens = Math.max(1, targetTokens - overlapTokens);
  const units = splitIntoSemanticUnits(normalized, maxUnitTokens);
  const chunks: TextChunk[] = [];
  let activeUnits: string[] = [];

  for (const unit of units) {
    const candidateText = activeUnits.length > 0 ? `${activeUnits.join('\n\n')}\n\n${unit}` : unit;
    if (activeUnits.length > 0 && countTokens(candidateText) > targetTokens) {
      const finalizedText = activeUnits.join('\n\n');
      chunks.push({
        index: chunks.length,
        text: finalizedText,
        tokenCount: countTokens(finalizedText),
      });
      activeUnits = buildOverlapUnits(activeUnits, overlapTokens);
      if (
        activeUnits.length > 0 &&
        countTokens(`${activeUnits.join('\n\n')}\n\n${unit}`) > targetTokens
      ) {
        activeUnits = [];
      }
    }
    activeUnits.push(unit);
  }

  if (activeUnits.length > 0) {
    const finalText = activeUnits.join('\n\n');
    chunks.push({
      index: chunks.length,
      text: finalText,
      tokenCount: countTokens(finalText),
    });
  }

  return chunks;
}
