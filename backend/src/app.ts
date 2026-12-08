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

export function createApp(options: CreateAppOptions = {}) {
  const app: Express = express();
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

  // Security headers & cookies
  app.use(helmet());
  app.use(cookieParser());

  // CORS — allow all localhost ports in development, or explicit FE_URL list in production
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

  // Body parsers
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  if (NODE_ENV !== 'production') {
    app.set('json spaces', 2);
  }

  // Request logging
  if (options.enableLogging ?? NODE_ENV !== 'test') {
    app.use(requestLoggingMiddleware);
  }

  // Static file serving for uploads with XSS protection headers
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

  // Swagger / OpenAPI docs
  if (NODE_ENV !== 'production' || ENABLE_SWAGGER === 'true') {
    setupSwaggerDocs(app, APP_NAME);
  }

  // Mount MVC API router under /api
  app.use(
    normalizedPrefix,
    createApiRouter(container.controllers, container.guards),
  );

  // 404 & centralized error middleware
  app.use(notFoundHandler);
  app.use(errorHandler);

  return { app, container };
}
