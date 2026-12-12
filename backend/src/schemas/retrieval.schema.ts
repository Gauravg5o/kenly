import { z } from 'zod';
import { RETRIEVAL } from '../config/constants.js';

export const retrievalSearchSchema = z.object({
  query: z.string().trim().min(1, 'Query is required').max(RETRIEVAL.MAX_QUERY_LENGTH),
  topK: z.coerce.number().int().min(1).max(RETRIEVAL.MAX_TOP_K).optional(),
});

export type RetrievalSearchInput = z.infer<typeof retrievalSearchSchema>;
