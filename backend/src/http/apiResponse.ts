import type { Response } from 'express';

export interface ApiSuccessEnvelope<T> {
  success: true;
  data: T;
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export function sendSuccess<T>(res: Response, statusCode: number, payload: T): void {
  const body: ApiSuccessEnvelope<T> = {
    success: true,
    data: payload,
  };
  res.status(statusCode).json(body);
}

export function sendError(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  details?: unknown,
): void {
  const errorBody: ApiErrorEnvelope['error'] = {
    code,
    message,
  };
  if (details !== undefined) {
    errorBody.details = details;
  }

  const body: ApiErrorEnvelope = {
    success: false,
    error: errorBody,
  };
  res.status(statusCode).json(body);
}
