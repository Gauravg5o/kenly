import mongoose from 'mongoose';
import { MONGO_CONNECT_OPTIONS, MONGO_PING_COMMAND } from './constants.js';
import { logger } from './logger.js';

export async function connectDatabase(mongoUri: string): Promise<void> {
  await mongoose.connect(mongoUri, MONGO_CONNECT_OPTIONS);
  logger.info({ dbName: mongoose.connection.name }, 'Connected to MongoDB');
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState === mongoose.ConnectionStates.disconnected) {
    return;
  }
  await mongoose.disconnect();
  logger.info('Disconnected from MongoDB');
}

export async function isDatabaseHealthy(): Promise<boolean> {
  if (
    mongoose.connection.readyState !== mongoose.ConnectionStates.connected ||
    !mongoose.connection.db
  ) {
    return false;
  }
  await mongoose.connection.db.admin().command(MONGO_PING_COMMAND);
  return true;
}
