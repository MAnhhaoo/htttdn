import { createServer } from 'node:http';
import { createApp } from './app';
import { getEnv } from './config/env.config';
import { AppLogger } from './config/logger.config';

async function bootstrap() {
  const env = getEnv();
  const logger = new AppLogger(env.APP_NAME);

  const { app, container } = createApp();
  await container.prisma.connect();

  const httpServer = createServer(app);
  const io = container.realtimeGateway.attach(httpServer);

  const listenHost = process.env.HOST || '0.0.0.0';
  const listenPort = env.PORT;

  await new Promise<void>((resolve) => {
    httpServer.listen(listenPort, listenHost, () => resolve());
  });

  const protocol = env.NODE_ENV === 'production' ? 'https' : 'http';
  logger.log(
    `Express MVC service is running at ${protocol}://${listenHost}:${listenPort}${env.APP_PREFIX}`,
  );

  let isShuttingDown = false;
  const shutdown = async (signal: string) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    logger.log(`Received ${signal}, shutting down gracefully...`);

    await new Promise<void>((resolve) => {
      void io.close(() => {
        httpServer.close(() => resolve());
      });
    });

    await container.prisma.disconnect();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void bootstrap().catch((error: unknown) => {
  const logger = new AppLogger('Bootstrap');
  logger.error(
    error instanceof Error ? error.message : String(error),
    error instanceof Error ? error.stack : undefined,
  );
  process.exit(1);
});
