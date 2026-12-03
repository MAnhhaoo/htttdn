import { z } from 'zod';

interface FormatResponseParams {
  errors?: null | Record<string, unknown>[];
  data?: unknown;
  message?: string;
  [key: string]: unknown;
}

export type { FormatResponseParams };

export const FormatResponseSchema = z
  .object({
    errors: z.array(z.record(z.string(), z.unknown())).nullable().optional(),
    data: z.unknown().nullable().optional(),
    message: z.string().optional(),
  })
  .catchall(z.unknown());
