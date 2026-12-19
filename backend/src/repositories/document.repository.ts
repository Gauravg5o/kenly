import { Types } from 'mongoose';
import type { DocumentMimeType } from '../config/constants.js';
import { DocumentModel, type DocumentRecord } from '../models/document.model.js';

interface CreateDocumentInput {
  workspaceId: string;
  uploadedBy: string;
  name: string;
  mimeType: DocumentMimeType;
  sizeBytes: number;
  sourceText: string;
}

export async function createDocument(input: CreateDocumentInput): Promise<DocumentRecord> {
  return DocumentModel.create({
    workspaceId: new Types.ObjectId(input.workspaceId),
    uploadedBy: new Types.ObjectId(input.uploadedBy),
    name: input.name,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
    status: 'pending',
    errorMessage: null,
    chunkCount: 0,
    sourceText: input.sourceText,
  });
}

export async function countDocumentsInWorkspace(workspaceId: string): Promise<number> {
  if (!Types.ObjectId.isValid(workspaceId)) {
    return 0;
  }
  return DocumentModel.countDocuments({ workspaceId: new Types.ObjectId(workspaceId) });
}

export async function listDocumentsInWorkspace(workspaceId: string): Promise<DocumentRecord[]> {
  if (!Types.ObjectId.isValid(workspaceId)) {
    return [];
  }
  return DocumentModel.find({ workspaceId: new Types.ObjectId(workspaceId) }).sort({
    createdAt: -1,
  });
}

export async function findDocumentByIdInWorkspace(
  documentId: string,
  workspaceId: string,
  includeSourceText = false,
): Promise<DocumentRecord | null> {
  if (!Types.ObjectId.isValid(documentId) || !Types.ObjectId.isValid(workspaceId)) {
    return null;
  }
  const query = DocumentModel.findOne({
    _id: new Types.ObjectId(documentId),
    workspaceId: new Types.ObjectId(workspaceId),
  });
  return includeSourceText ? query.select('+sourceText') : query;
}

export async function markDocumentProcessing(
  documentId: string,
  workspaceId: string,
): Promise<DocumentRecord | null> {
  if (!Types.ObjectId.isValid(documentId) || !Types.ObjectId.isValid(workspaceId)) {
    return null;
  }
  return DocumentModel.findOneAndUpdate(
    {
      _id: new Types.ObjectId(documentId),
      workspaceId: new Types.ObjectId(workspaceId),
    },
    {
      $set: { status: 'processing', errorMessage: null },
    },
    { new: true },
  );
}

export async function markDocumentReady(
  documentId: string,
  workspaceId: string,
  chunkCount: number,
): Promise<DocumentRecord | null> {
  if (!Types.ObjectId.isValid(documentId) || !Types.ObjectId.isValid(workspaceId)) {
    return null;
  }
  return DocumentModel.findOneAndUpdate(
    {
      _id: new Types.ObjectId(documentId),
      workspaceId: new Types.ObjectId(workspaceId),
    },
    {
      $set: { status: 'ready', chunkCount, errorMessage: null },
      $unset: { sourceText: '' },
    },
    { new: true },
  );
}

export async function markDocumentFailed(
  documentId: string,
  workspaceId: string,
  errorMessage: string,
): Promise<DocumentRecord | null> {
  if (!Types.ObjectId.isValid(documentId) || !Types.ObjectId.isValid(workspaceId)) {
    return null;
  }
  return DocumentModel.findOneAndUpdate(
    {
      _id: new Types.ObjectId(documentId),
      workspaceId: new Types.ObjectId(workspaceId),
    },
    {
      $set: { status: 'failed', errorMessage },
    },
    { new: true },
  );
}

export async function resetFailedDocumentForRetry(
  documentId: string,
  workspaceId: string,
): Promise<DocumentRecord | null> {
  if (!Types.ObjectId.isValid(documentId) || !Types.ObjectId.isValid(workspaceId)) {
    return null;
  }
  return DocumentModel.findOneAndUpdate(
    {
      _id: new Types.ObjectId(documentId),
      workspaceId: new Types.ObjectId(workspaceId),
      status: 'failed',
    },
    {
      $set: { status: 'pending', errorMessage: null, chunkCount: 0 },
    },
    { new: true },
  );
}

export async function deleteDocumentInWorkspace(
  documentId: string,
  workspaceId: string,
): Promise<DocumentRecord | null> {
  if (!Types.ObjectId.isValid(documentId) || !Types.ObjectId.isValid(workspaceId)) {
    return null;
  }
  return DocumentModel.findOneAndDelete({
    _id: new Types.ObjectId(documentId),
    workspaceId: new Types.ObjectId(workspaceId),
  });
}

export async function recoverInterruptedDocuments(errorMessage: string): Promise<number> {
  const outcome = await DocumentModel.updateMany(
    { status: 'processing' },
    { $set: { status: 'failed', errorMessage } },
  );
  return outcome.modifiedCount;
}
