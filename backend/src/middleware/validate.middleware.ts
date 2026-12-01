import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { ZodSchema } from 'zod';
import { ValidationError } from '../errors/AppError.js';

interface RequestSchemas {
  body?: ZodSchema;
  query?: ZodSchema;
  params?: ZodSchema;
}

function formatZodIssues(
  issues: ReadonlyArray<{ path: (string | number)[]; message: string }>,
): Array<{
  path: string;
  message: string;
}> {
  return issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
  }));
}

export function validateRequest(schemas: RequestSchemas): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (schemas.body) {
      const parsedBody = schemas.body.safeParse(req.body);
      if (!parsedBody.success) {
        next(new ValidationError('Invalid request body', formatZodIssues(parsedBody.error.issues)));
        return;
      }
      req.body = parsedBody.data;
    }

    if (schemas.query) {
      const parsedQuery = schemas.query.safeParse(req.query);
      if (!parsedQuery.success) {
        next(
          new ValidationError(
            'Invalid query parameters',
            formatZodIssues(parsedQuery.error.issues),
          ),
        );
        return;
      }
      req.query = parsedQuery.data as Request['query'];
    }

    if (schemas.params) {
      const parsedParams = schemas.params.safeParse(req.params);
      if (!parsedParams.success) {
        next(
          new ValidationError(
            'Invalid route parameters',
            formatZodIssues(parsedParams.error.issues),
          ),
        );
        return;
      }
      req.params = parsedParams.data as Request['params'];
    }

    next();
  };
}
