import dotenv from 'dotenv';
import dotenvExpand from 'dotenv-expand';
import { z } from 'zod';

const loaded = dotenv.config();
dotenvExpand.expand(loaded);

const baseEnvSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
  PORT: z.coerce.number().default(3000),
  HOST: z.string().default('localhost'),
  APP_PREFIX: z.string().default('/api'),
  APP_NAME: z.string().default('express_mvc_ecommerce'),
  APP_URL: z.string().url().optional(),
  FE_URL: z.string().optional(),
  JWT_SECRET: z.string().optional(),
  MULTER_DESTINATION_FILE: z.string().default('./uploads'),
  DATABASE_URL: z.string().url(),
  ENABLE_SWAGGER: z.string().optional(),
});

const envSchema = baseEnvSchema.transform((data) => {
  const expectedUrl = `http://${data.HOST}:${data.PORT}${data.APP_PREFIX}`;

  const resolvedAppUrl = data.APP_URL || expectedUrl;
  let resolvedJwtSecret = data.JWT_SECRET;

  if (!resolvedJwtSecret) {
    if (data.NODE_ENV === 'production') {
      throw new Error(
        'JWT_SECRET is required in production and must be at least 32 characters',
      );
    }
    resolvedJwtSecret = `JWT_SECRET_${data.APP_NAME}`;
  } else if (data.NODE_ENV === 'production' && resolvedJwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters in production');
  }

  return {
    ...data,
    APP_URL: resolvedAppUrl,
    JWT_SECRET: resolvedJwtSecret,
  };
});

export type AppEnv = z.infer<typeof envSchema>;
type BaseEnvShape = z.infer<typeof baseEnvSchema>;

export const EnvVars = Object.keys(baseEnvSchema.shape).reduce(
  (acc, key) => {
    acc[key as keyof BaseEnvShape] = key as keyof BaseEnvShape;
    return acc;
  },
  {} as Record<keyof BaseEnvShape, keyof BaseEnvShape>,
);

export function validateEnv(config: Record<string, unknown>): AppEnv {
  const parsed = envSchema.safeParse(config);

  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join('.') : 'ENV';
      return `[${path}] ${issue.message}`;
    });

    throw new Error(`Please check .env config:\n${errors.join('\n')}`);
  }

  return parsed.data;
}

export function getEnv(): AppEnv {
  return validateEnv(process.env);
}
