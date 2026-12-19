import type { Request, Response } from 'express';
import { ERROR_CODES } from '../config/constants.js';
import { logger } from '../config/logger.js';
import { AppError, UnauthorizedError } from '../errors/AppError.js';
import type { ChatRequestInput } from '../schemas/chat.schema.js';
import { streamWorkspaceChat } from '../services/chat.service.js';

function writeSseEvent(res: Response, event: string, payload: unknown): void {
  if (res.writableEnded) {
    return;
  }
  res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
}

function initSseHeaders(res: Response): void {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();
}

export async function streamChatController(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError('Authentication required');
  }

  const input = req.body as ChatRequestInput;
  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  });

  try {
    const outcome = await streamWorkspaceChat(
      {
        workspaceId: req.auth.workspaceId,
        userId: req.auth.userId,
        message: input.message,
        conversationId: input.conversationId,
        signal: abortController.signal,
      },
      {
        onConversation: (conversation) => {
          if (!res.headersSent) {
            initSseHeaders(res);
          }
          writeSseEvent(res, 'conversation', { conversation });
        },
        onToken: (delta) => {
          writeSseEvent(res, 'token', { delta });
        },
        onCitations: (citations) => {
          writeSseEvent(res, 'citations', { citations });
        },
      },
    );

    if (!abortController.signal.aborted) {
      writeSseEvent(res, 'done', {
        conversationId: outcome.conversation.id,
        messageId: outcome.assistantMessage?.id ?? null,
      });
    }
    res.end();
  } catch (err) {
    if (!res.headersSent) {
      throw err;
    }
    if (!abortController.signal.aborted) {
      const code = err instanceof AppError ? err.code : ERROR_CODES.INTERNAL_ERROR;
      const message = err instanceof Error ? err.message : 'Chat stream failed';
      logger.warn({ err, workspaceId: req.auth.workspaceId }, 'Chat SSE stream error');
      writeSseEvent(res, 'error', { code, message });
    }
    res.end();
  }
}
