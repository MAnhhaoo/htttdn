import { createServer } from 'node:http';
import { createApp } from './app';
import { getEnv } from './config/env.config';
import { AppLogger } from './config/logger.config';

// Hàm khởi chạy toàn bộ máy chủ Backend (Express + Prisma + Socket.IO)
async function bootstrap() {
  // Kiểm tra và nạp các biến môi trường từ file .env
  const env = getEnv();
  const logger = new AppLogger(env.APP_NAME);

  // Khởi tạo ứng dụng Express cùng toàn bộ Models, Services, Controllers
  const { app, container } = createApp();
  // Kết nối tới cơ sở dữ liệu PostgreSQL thông qua Prisma
  await container.prisma.connect();

  // Tạo HTTP server từ Express và gắn Socket.IO realtime lên cùng cổng
  const httpServer = createServer(app);
  const io = container.realtimeGateway.attach(httpServer);

  const listenHost = process.env.HOST || '0.0.0.0';
  const listenPort = env.PORT;

  // Bắt đầu lắng nghe các request HTTP từ phía giao diện
  await new Promise<void>((resolve) => {
    httpServer.listen(listenPort, listenHost, () => resolve());
  });

  const protocol = env.NODE_ENV === 'production' ? 'https' : 'http';
  logger.log(
    `Express MVC service is running at ${protocol}://${listenHost}:${listenPort}${env.APP_PREFIX}`,
  );

  // Hàm đóng server an toàn khi nhận tín hiệu dừng (Ctrl+C / SIGTERM)
  let isShuttingDown = false;
  const shutdown = async (signal: string) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    logger.log(`Received ${signal}, shutting down gracefully...`);

    // Đóng kết nối Socket.IO và HTTP server trước khi ngắt DB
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
