import type { Request, Response } from 'express';
import { HTTP_STATUS } from '../config/constants.js';
import { UnauthorizedError } from '../errors/AppError.js';
import { sendSuccess } from '../http/apiResponse.js';
import type { RetrievalSearchInput } from '../schemas/retrieval.schema.js';
import { retrieveRelevantChunks } from '../services/retrieval.service.js';

export async function searchRetrievalController(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError('Authentication required');
  }
  const input = req.body as RetrievalSearchInput;
  const searchResult = await retrieveRelevantChunks({
    workspaceId: req.auth.workspaceId,
    query: input.query,
    topK: input.topK,
  });
  sendSuccess(res, HTTP_STATUS.OK, searchResult);
}
