import { z } from 'zod';

export interface FormatResponseParams {
  errors?: null | Record<string, unknown>[];
  data?: unknown;
  message?: string;
  [key: string]: unknown;
}

export const FormatResponseSchema = z
  .object({
    errors: z.array(z.record(z.string(), z.unknown())).nullable().optional(),
    data: z.unknown().nullable().optional(),
    message: z.string().optional(),
  })
  .catchall(z.unknown());

export const withResponse = <T extends z.ZodTypeAny>(schema: T) =>
  FormatResponseSchema.extend({
    data: schema,
  });

export function formatResponse({
  errors = null,
  data = null,
  message = 'OK',
  ...params
}: FormatResponseParams) {
  const messageData =
    data && typeof data === 'object' && 'message' in data
      ? (data as { message?: unknown }).message
      : undefined;
  const firstErrorMessage = errors?.find(
    (error) => typeof error?.message === 'string' && error.message.trim(),
  )?.message;
  const messageDefault = errors ? firstErrorMessage || 'ERROR' : message;
  const messageResponse = messageData ? messageData : messageDefault;
  return {
    errors,
    data,
    message: messageResponse,
    ...params,
  };
}

export class ApiUtilService {
  formatResponse(params: FormatResponseParams) {
    return formatResponse(params);
  }
}

export const apiUtil = new ApiUtilService();
