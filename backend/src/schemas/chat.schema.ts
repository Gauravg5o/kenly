import { z } from 'zod';
import { CHAT_DEFAULTS } from '../config/constants.js';

const OBJECT_ID_HEX_PATTERN = /^[a-fA-F0-9]{24}$/;

export const chatRequestSchema = z.object({
  message: z.string().trim().min(1, 'Message is required').max(CHAT_DEFAULTS.MAX_MESSAGE_LENGTH),
  conversationId: z.string().regex(OBJECT_ID_HEX_PATTERN, 'Invalid conversation ID').optional(),
});

export const conversationIdParamSchema = z.object({
  id: z.string().regex(OBJECT_ID_HEX_PATTERN, 'Invalid conversation ID'),
});

export type ChatRequestInput = z.infer<typeof chatRequestSchema>;
