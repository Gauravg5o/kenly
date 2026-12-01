import type { Request, Response } from 'express';
import { HTTP_STATUS } from '../config/constants.js';
import { isDatabaseHealthy } from '../config/database.js';
import { sendSuccess } from '../http/apiResponse.js';

export async function healthCheckController(_req: Request, res: Response): Promise<void> {
  const dbHealthy = await isDatabaseHealthy();
  const statusCode = dbHealthy ? HTTP_STATUS.OK : HTTP_STATUS.SERVICE_UNAVAILABLE;

  sendSuccess(res, statusCode, {
    status: dbHealthy ? 'ok' : 'degraded',
    database: dbHealthy ? 'connected' : 'disconnected',
    uptimeSeconds: Math.floor(process.uptime()),
  });
}
