import { Logger } from '@nestjs/common';
import { z, ZodTypeAny } from 'zod';

const zodWarnOptional = <T extends ZodTypeAny>(schema: T, envName: string) =>
  schema.optional().transform((val) => {
    if (val === undefined || val === null || val === '') {
      Logger.warn(`ENV [${envName}] is not set. Some features may not work.`);
      return undefined;
    }
    return val;
  });

const baseEnvSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
  PORT: z.coerce.number().default(3000),
  HOST: z.string().default('localhost'),
  APP_PREFIX: z.string().default('/api'),
  APP_NAME: z.string().default('nestjs_ecommerce'),
  APP_URL: z.string().url().optional(),

  FE_URL: z.string().optional(),

  THROTTLE_TTL: z.coerce.number().default(600000),
  THROTTLE_LIMIT: z.coerce.number().default(100),

  JWT_SECRET: z.string().optional(),

  MULTER_DESTINATION_FILE: z.string().default('./uploads'),

  CACHE_INTERNAL_TTL: z.coerce.number().default(30000),

  MAIL_INCOMING_USER: zodWarnOptional(z.string(), 'MAIL_INCOMING_USER'),
  MAIL_INCOMING_PASS: zodWarnOptional(z.string(), 'MAIL_INCOMING_PASS'),
  MAIL_HOST: zodWarnOptional(z.string(), 'MAIL_HOST'),
  MAIL_PORT: zodWarnOptional(z.string(), 'MAIL_PORT'),

  DATABASE_URL: z.string().url(),
});

const envSchema = baseEnvSchema.transform((data) => {
  const expectedUrl = `http://${data.HOST}:${data.PORT}${data.APP_PREFIX}`;

  if (!data.APP_URL) {
    data = { ...data, APP_URL: expectedUrl };
  }

  if (!data.JWT_SECRET) {
    if (data.NODE_ENV === 'production') {
      throw new Error(
        'JWT_SECRET is required in production and must be at least 32 characters',
      );
    }
    data = { ...data, JWT_SECRET: `JWT_SECRET_${data.APP_NAME}` };
  } else if (data.NODE_ENV === 'production' && data.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters in production');
  }

  return data;
});

type EnvSchema = z.infer<typeof baseEnvSchema>;

export const EnvVars = Object.keys(baseEnvSchema.shape).reduce(
  (acc, key) => {
    acc[key] = key;
    return acc;
  },
  {} as Record<keyof EnvSchema, keyof EnvSchema>,
);

export const validate = (config: Record<string, unknown>) => {
  const parsed = envSchema.safeParse(config);

  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join('.') : 'ENV';

      return `[${path}] ${issue.message}`;
    });

    throw new Error(`Please check .env config:\n${errors.join('\n')}`);
  }

  return parsed.data;
};
