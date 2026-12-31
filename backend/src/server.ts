import type { Server } from 'node:http';
import { createApp } from './app.js';
import { SERVER_TIMEOUTS } from './config/constants.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import {
  drainActiveIngestionBeforeShutdown,
  recoverInterruptedDocumentsOnStartup,
} from './services/ingestion.service.js';

function registerShutdownHooks(server: Server): void {
  let isShuttingDown = false;

  const shutdown = (signal: string): void => {
    if (isShuttingDown) {
      return;
    }
    isShuttingDown = true;
    logger.info({ signal }, 'Shutting down HTTP server');

    const forceExitTimer = setTimeout(() => {
      logger.warn('Forcing server shutdown after timeout');
      process.exit(1);
    }, SERVER_TIMEOUTS.SHUTDOWN_FORCE_EXIT_MS);
    forceExitTimer.unref();

    server.close(async () => {
      clearTimeout(forceExitTimer);
      await drainActiveIngestionBeforeShutdown();
      await disconnectDatabase();
      process.exit(0);
    });
    server.closeIdleConnections?.();
  };

  process.on('SIGINT', () => {
    shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    shutdown('SIGTERM');
  });
}

async function startServer(): Promise<void> {
  await connectDatabase(env.MONGODB_URI);
  await recoverInterruptedDocumentsOnStartup();
  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'Kenly backend listening');
  });
  server.keepAliveTimeout = SERVER_TIMEOUTS.KEEP_ALIVE_MS;
  server.headersTimeout = SERVER_TIMEOUTS.HEADERS_MS;
  registerShutdownHooks(server);
}

void startServer().catch((err: unknown) => {
  logger.fatal({ err }, 'Failed to start Kenly backend');
  process.exit(1);
});
