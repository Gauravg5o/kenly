import type { NextFunction, Request, Response } from 'express';
import { MulterError } from 'multer';
import { ZodError } from 'zod';
import { ERROR_CODES, HTTP_STATUS, MONGO_DUPLICATE_KEY_CODE } from '../config/constants.js';
import { logger } from '../config/logger.js';
import { AppError, NotFoundError } from '../errors/AppError.js';
import { sendError } from '../http/apiResponse.js';

interface MongoServerErrorShape {
  code?: number;
  keyPattern?: Record<string, unknown>;
}

function isDuplicateKeyError(err: unknown): err is MongoServerErrorShape {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as MongoServerErrorShape).code === MONGO_DUPLICATE_KEY_CODE
  );
}

function isMalformedJsonError(err: unknown): boolean {
  return (
    err instanceof SyntaxError &&
    'status' in err &&
    (err as { status?: number }).status === HTTP_STATUS.BAD_REQUEST
  );
}

export function notFoundMiddleware(req: Request, _res: Response, next: NextFunction): void {
  next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found`));
}

export function errorMiddleware(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    sendError(res, err.statusCode, err.code, err.message, err.details);
    return;
  }

  if (err instanceof MulterError) {
    const statusCode =
      err.code === 'LIMIT_FILE_SIZE' ? HTTP_STATUS.PAYLOAD_TOO_LARGE : HTTP_STATUS.BAD_REQUEST;
    const errorCode =
      err.code === 'LIMIT_FILE_SIZE' ? ERROR_CODES.PAYLOAD_TOO_LARGE : ERROR_CODES.BAD_REQUEST;
    sendError(res, statusCode, errorCode, err.message);
    return;
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    sendError(
      res,
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
      ERROR_CODES.VALIDATION_ERROR,
      'Request validation failed',
      details,
    );
    return;
  }

  if (isDuplicateKeyError(err)) {
    const fields = err.keyPattern ? Object.keys(err.keyPattern) : [];
    sendError(
      res,
      HTTP_STATUS.CONFLICT,
      ERROR_CODES.CONFLICT,
      'A record with these unique fields already exists',
      fields.length > 0 ? { fields } : undefined,
    );
    return;
  }

  if (isMalformedJsonError(err)) {
    sendError(res, HTTP_STATUS.BAD_REQUEST, ERROR_CODES.BAD_REQUEST, 'Malformed JSON request body');
    return;
  }

  logger.error({ err, method: req.method, path: req.originalUrl }, 'Unhandled server error');
  sendError(
    res,
    HTTP_STATUS.INTERNAL_SERVER_ERROR,
    ERROR_CODES.INTERNAL_ERROR,
    'An unexpected error occurred',
  );
}
