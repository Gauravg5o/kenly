import type { RequestHandler } from 'express';
import multer from 'multer';
import { INGESTION } from '../config/constants.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: INGESTION.MAX_UPLOAD_BYTES,
    files: 1,
  },
});

export const singleDocumentUploadMiddleware: RequestHandler = upload.single(
  INGESTION.UPLOAD_FIELD_NAME,
);
