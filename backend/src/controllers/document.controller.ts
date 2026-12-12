import type { Request, Response } from 'express';
import { HTTP_STATUS } from '../config/constants.js';
import { UnauthorizedError } from '../errors/AppError.js';
import { sendSuccess } from '../http/apiResponse.js';
import {
  deleteWorkspaceDocument,
  getWorkspaceDocument,
  listWorkspaceDocuments,
  retryFailedDocument,
  uploadAndQueueDocument,
} from '../services/ingestion.service.js';

export async function uploadDocumentController(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError('Authentication required');
  }
  const document = await uploadAndQueueDocument(req.auth.workspaceId, req.auth.userId, req.file);
  sendSuccess(res, HTTP_STATUS.ACCEPTED, { document });
}

export async function listDocumentsController(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError('Authentication required');
  }
  const documents = await listWorkspaceDocuments(req.auth.workspaceId);
  sendSuccess(res, HTTP_STATUS.OK, { documents });
}

export async function getDocumentController(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError('Authentication required');
  }
  const documentId = req.params.id ?? '';
  const document = await getWorkspaceDocument(documentId, req.auth.workspaceId);
  sendSuccess(res, HTTP_STATUS.OK, { document });
}

export async function deleteDocumentController(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError('Authentication required');
  }
  const documentId = req.params.id ?? '';
  await deleteWorkspaceDocument(documentId, req.auth.workspaceId);
  sendSuccess(res, HTTP_STATUS.OK, { deleted: true });
}

export async function retryDocumentController(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError('Authentication required');
  }
  const documentId = req.params.id ?? '';
  const document = await retryFailedDocument(documentId, req.auth.workspaceId);
  sendSuccess(res, HTTP_STATUS.ACCEPTED, { document });
}
