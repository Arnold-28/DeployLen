import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../app.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { seedDatabase } from './seed.js';

async function startDemo() {
  if (env.isProduction) {
    console.error('devWithMemoryDb is for local development demos only.');
    process.exit(1);
  }

  console.log('Starting local in-memory MongoDB for DeployLens demo...');
  const mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();

  await connectDB(uri);
  console.log('Connected to in-memory MongoDB.');

  await seedDatabase({ reset: true });

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`DeployLens API (demo mode) listening on http://localhost:${env.PORT}`);
    console.log(`Correlation window: ${env.CORRELATION_WINDOW_MINUTES} minutes`);
    console.log('Note: Data is stored in memory and resets when this server stops.');
  });

  const shutdown = async (signal) => {
    console.log(`Received ${signal}, shutting down demo server...`);
    server.close(async () => {
      await disconnectDB();
      await mongoServer.stop();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startDemo().catch((err) => {
  console.error('Failed to start DeployLens demo server:', err);
  process.exit(1);
});

