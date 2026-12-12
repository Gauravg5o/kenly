import type { Server } from 'node:http';
import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import {
  drainActiveIngestionBeforeShutdown,
  recoverInterruptedDocumentsOnStartup,
} from './services/ingestion.service.js';

function registerShutdownHooks(server: Server): void {
  const shutdown = async (signal: string): Promise<void> => {
    logger.info({ signal }, 'Shutting down HTTP server');
    server.close(async () => {
      await drainActiveIngestionBeforeShutdown();
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}

async function startServer(): Promise<void> {
  await connectDatabase(env.MONGODB_URI);
  await recoverInterruptedDocumentsOnStartup();
  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'Kenly backend listening');
  });
  registerShutdownHooks(server);
}

void startServer().catch((err: unknown) => {
  logger.fatal({ err }, 'Failed to start Kenly backend');
  process.exit(1);
});
