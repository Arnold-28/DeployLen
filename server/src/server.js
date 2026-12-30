import { createApp } from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { env } from './config/env.js';

async function start() {
  try {
    await connectDB(env.MONGODB_URI);
    console.log(`Connected to MongoDB`);

    const app = createApp();
    const server = app.listen(env.PORT, () => {
      console.log(`DeployLens API listening on http://localhost:${env.PORT}`);
      console.log(`Correlation window: ${env.CORRELATION_WINDOW_MINUTES} minutes`);
    });

    const shutdown = async (signal) => {
      console.log(`Received ${signal}, shutting down gracefully...`);
      server.close(async () => {
        await disconnectDB();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (err) {
    console.error('Failed to start DeployLens API:', err.message);
    process.exit(1);
  }
}

start();

