import type { NextFunction, Request, Response } from 'express';
import { AppLogger } from '../config/logger.config';

const logger = new AppLogger('HTTP');

export function requestLoggingMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const startedAt = Date.now();
  const context = `${req.method} ${req.originalUrl}`;

  res.on('finish', () => {
    const durationMs = Date.now() - startedAt;
    if (res.statusCode >= 500) {
      logger.error({ context, statusCode: res.statusCode, durationMs });
    } else if (res.statusCode >= 400) {
      logger.warn({ context, statusCode: res.statusCode, durationMs });
    } else {
      logger.log({ context, statusCode: res.statusCode, durationMs });
    }
  });

  next();
}
