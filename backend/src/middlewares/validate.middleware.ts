import { UserStatus } from '@prisma/client';
import type { NextFunction, Response } from 'express';
import type { z } from 'zod';
import { BadRequestException } from '../errors/http.error';
import type { AppRequest } from '../types/auth.types';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Middleware kiểm tra và chuẩn hóa dữ liệu req.body bằng Zod schema
export function validateBody<TSchema extends z.ZodTypeAny>(schema: TSchema) {
  return (req: AppRequest, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      // Đẩy lỗi ZodError sang errorHandler để trả 400 kèm danh sách trường lỗi
      next(result.error);
      return;
    }
    // Gán lại req.body đã được parse/trim/transform sạch
    req.body = result.data;
    next();
  };
}

// Middleware kiểm tra tham số truy vấn req.query bằng Zod schema và lưu vào req.validatedQuery
export function validateQuery<TSchema extends z.ZodTypeAny>(schema: TSchema) {
  return (req: AppRequest, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query ?? {});
    if (!result.success) {
      next(result.error);
      return;
    }
    // Lưu query đã chuẩn hóa vào req.validatedQuery (an toàn với Express 5)
    req.validatedQuery = result.data;
    next();
  };
}

// Middleware kiểm tra tham số đường dẫn (:id, :orderId, ...) phải đúng định dạng UUID
export function validateUuidParam(...paramNames: string[]) {
  return (req: AppRequest, _res: Response, next: NextFunction): void => {
    for (const name of paramNames) {
      const value = req.params[name];
      if (typeof value !== 'string' || !UUID_REGEX.test(value)) {
        next(new BadRequestException('Validation failed (uuid is expected)'));
        return;
      }
    }
    next();
  };
}

// Hàm phụ kiểm tra và ép kiểu tham số phân trang sang số nguyên dương
function parsePositiveInteger(
  value: unknown,
  defaultValue: number,
  fieldName: string,
): number {
  if (value === undefined || value === null || value === '') {
    // Trả về giá trị mặc định nếu client không truyền lên
    return defaultValue;
  }

  const result = Number(value);

  if (!Number.isInteger(result) || result <= 0) {
    throw new BadRequestException(`${fieldName} phải là số nguyên lớn hơn 0`);
  }

  // Trả về số nguyên dương hợp lệ
  return result;
}

// Middleware chuẩn hóa tham số phân trang (page, itemPerPage tối đa 100) và bộ lọc role/status
export function parsePaginationQuery(
  req: AppRequest,
  _res: Response,
  next: NextFunction,
): void {
  try {
    const value: Record<string, unknown> = { ...(req.query ?? {}) };

    // Giới hạn itemPerPage tối đa 100 bản ghi/trang để tránh quá tải DB
    value.page = parsePositiveInteger(value.page, 1, 'page');
    value.itemPerPage = Math.min(
      parsePositiveInteger(value.itemPerPage, 10, 'itemPerPage'),
      100,
    );

    if (value.role !== undefined && value.role !== '') {
      const validRoles = ['admin', 'client', 'customer', 'vendor', 'employee'];
      if (!validRoles.includes(value.role as string)) {
        throw new BadRequestException(
          `role không hợp lệ. Giá trị hợp lệ: ${validRoles.join(', ')}`,
        );
      }
      if (value.role === 'customer') {
        value.role = 'client';
      }
    } else if (value.role === '') {
      value.role = undefined;
    }

    if (
      value.role !== undefined &&
      value.status !== undefined &&
      value.status !== ''
    ) {
      const validStatuses = Object.values(UserStatus);
      if (!validStatuses.includes(value.status as UserStatus)) {
        throw new BadRequestException(
          `status không hợp lệ. Giá trị hợp lệ: ${validStatuses.join(', ')}`,
        );
      }
    } else if (value.status === '') {
      value.status = undefined;
    }

    req.validatedQuery = value;
    next();
  } catch (error) {
    next(error);
  }
}
