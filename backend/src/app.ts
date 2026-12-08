import { join } from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { setupSwaggerDocs } from './config/swagger.config';
import { createContainer, type ContainerOverrides } from './container';
import { errorHandler, notFoundHandler } from './middlewares/error.middleware';
import { requestLoggingMiddleware } from './middlewares/logging.middleware';
import { createApiRouter } from './routes';

export interface CreateAppOptions extends ContainerOverrides {
  enableLogging?: boolean;
}

// Hàm khởi tạo ứng dụng Express và cấu hình toàn bộ middleware + routes
export function createApp(options: CreateAppOptions = {}) {
  const app: Express = express();
  // Khởi tạo container chứa Prisma, Models, Services, Controllers và Guards
  const container = createContainer(options);

  const {
    APP_PREFIX = '/api',
    APP_NAME = 'express_mvc_ecommerce',
    FE_URL,
    NODE_ENV = 'development',
    ENABLE_SWAGGER,
  } = process.env;

  const normalizedPrefix = APP_PREFIX.startsWith('/')
    ? APP_PREFIX
    : `/${APP_PREFIX}`;

  // Bảo mật HTTP header bằng helmet và đọc cookie gửi lên từ trình duyệt
  app.use(helmet());
  app.use(cookieParser());

  // Cấu hình CORS: cho phép mọi cổng localhost khi dev, hoặc danh sách FE_URL khi production
  const allowedOrigins =
    NODE_ENV === 'development'
      ? [/^http:\/\/localhost:\d+$/]
      : FE_URL
        ? FE_URL.split(',')
            .map((u) => u.trim())
            .filter(Boolean)
        : [];

  app.use(
    cors({
      origin: allowedOrigins,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'x-app-role'],
    }),
  );

  // Parse dữ liệu JSON và form-urlencoded từ req.body
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  if (NODE_ENV !== 'production') {
    app.set('json spaces', 2);
  }

  // Ghi log thời gian xử lý từng request HTTP
  if (options.enableLogging ?? NODE_ENV !== 'test') {
    app.use(requestLoggingMiddleware);
  }

  // Phục vụ file ảnh tĩnh trong thư mục uploads kèm header chống XSS
  app.use(
    '/uploads',
    express.static(join(process.cwd(), 'uploads'), {
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader(
          'Content-Security-Policy',
          "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
        );
      },
    }),
  );

  // Mở trang tài liệu Swagger UI tại /docs khi không ở môi trường production
  if (NODE_ENV !== 'production' || ENABLE_SWAGGER === 'true') {
    setupSwaggerDocs(app, APP_NAME);
  }

  // Gắn toàn bộ API router dưới tiền tố /api
  app.use(
    normalizedPrefix,
    createApiRouter(container.controllers, container.guards),
  );

  // Xử lý route không tồn tại (404) và gom lỗi tập trung về một định dạng JSON chuẩn
  app.use(notFoundHandler);
  app.use(errorHandler);

  // Trả về đối tượng Express app và container để main.ts hoặc test sử dụng
  return { app, container };
}
