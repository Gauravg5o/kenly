import { z } from 'zod';

const OBJECT_ID_HEX_PATTERN = /^[a-fA-F0-9]{24}$/;

export const documentIdParamSchema = z.object({
  id: z.string().regex(OBJECT_ID_HEX_PATTERN, 'Invalid document ID'),
});
