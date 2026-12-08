import fs from 'node:fs';
import path from 'node:path';
import winston from 'winston';

const logsDir = path.join(process.cwd(), 'logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

const isTestEnv = process.env.NODE_ENV === 'test';

const fileTransports = isTestEnv
  ? []
  : (['error', 'warn', 'info'] as const).map(
      (level) =>
        new winston.transports.File({
          filename: path.join(logsDir, `${level}s.log`),
          level,
          format: winston.format.combine(
            winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss A' }),
            winston.format.json(),
          ),
        }),
    );

function formatLogValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return JSON.stringify(value);
}

const consoleTransport = new winston.transports.Console({
  silent: isTestEnv,
  format: winston.format.combine(
    winston.format.colorize(),
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.printf(({ timestamp, level, message, context, stack }) => {
      const ctx = context ? `[${formatLogValue(context)}] ` : '';
      const msg = formatLogValue(message);
      const stackText = stack ? `\n${formatLogValue(stack)}` : '';
      return `${formatLogValue(timestamp)} ${formatLogValue(level)} ${ctx}${msg}${stackText}`;
    }),
  ),
});

export const rootLogger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  transports: [consoleTransport, ...fileTransports],
});

export class AppLogger {
  constructor(private readonly context?: string) {}

  log(message: unknown, context?: string) {
    rootLogger.info({ message, context: context ?? this.context });
  }

  info(message: unknown, context?: string) {
    rootLogger.info({ message, context: context ?? this.context });
  }

  warn(message: unknown, context?: string) {
    rootLogger.warn({ message, context: context ?? this.context });
  }

  error(message: unknown, stack?: string, context?: string) {
    rootLogger.error({
      message,
      stack,
      context: context ?? this.context,
    });
  }

  debug(message: unknown, context?: string) {
    rootLogger.debug({ message, context: context ?? this.context });
  }
}
