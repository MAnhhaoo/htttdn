import { Prisma } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { ZodError } from 'zod';
import { AppLogger } from '../config/logger.config';
import { HttpError, NotFoundException } from '../errors/http.error';
import { formatResponse } from '../utils/response.util';

const logger = new AppLogger('ErrorHandler');

// Gom nhóm các lỗi validation từ Zod theo thông báo để trả về client gọn gàng
function convertZodError(zodError: ZodError): Record<string, unknown>[] {
  const grouped = new Map<string, (string | number | symbol | undefined)[]>();
  for (const issue of zodError.issues) {
    const list = grouped.get(issue.message) ?? [];
    list.push(issue.path[0]);
    grouped.set(issue.message, list);
  }
  // Trả về mảng đối tượng { message, fields } chứa thông báo lỗi và các trường vi phạm
  return Array.from(grouped.entries()).map(([message, fields]) => ({
    message,
    fields,
  }));
}

// Chuyển đổi mã lỗi nội bộ của Prisma (P2002, P2025, P2003...) sang mã HTTP và thông báo tiếng Việt thân thiện
function mapPrismaError(
  exception: unknown,
): { status: number; message: string } | null {
  if (exception instanceof Prisma.PrismaClientKnownRequestError) {
    const meta = exception.meta as { target?: unknown } | undefined;
    const rawTarget = meta?.target;
    const target = Array.isArray(rawTarget)
      ? rawTarget.join(',')
      : typeof rawTarget === 'string'
        ? rawTarget
        : '';
    switch (exception.code) {
      case 'P2002':
        // Trả về lỗi 409 khi trùng giá trị unique (VD: email, slug, code)
        return {
          status: 409,
          message: target.includes('email')
            ? 'Email đã được sử dụng'
            : 'Dữ liệu đã tồn tại (trùng giá trị duy nhất)',
        };
      case 'P2025':
        // Trả về lỗi 404 khi không tìm thấy bản ghi cần cập nhật/xóa
        return {
          status: 404,
          message: 'Không tìm thấy dữ liệu',
        };
      case 'P2003':
        // Trả về lỗi 409 khi vi phạm khóa ngoại liên kết bảng
        return {
          status: 409,
          message: 'Dữ liệu liên kết không hợp lệ hoặc đang được sử dụng',
        };
      case 'P2034':
        // Trả về lỗi 409 khi xảy ra xung đột transaction đồng thời
        return {
          status: 409,
          message:
            'Dữ liệu vừa được cập nhật bởi thao tác khác, vui lòng thử lại',
        };
      case 'P2000':
      case 'P2006':
      case 'P2007':
      case 'P2011':
      case 'P2012':
      case 'P2023':
        // Trả về lỗi 400 khi kiểu dữ liệu hoặc giá trị truyền vào không hợp lệ
        return {
          status: 400,
          message: 'Dữ liệu không hợp lệ',
        };
      default:
        return null;
    }
  }
  if (exception instanceof Prisma.PrismaClientValidationError) {
    // Trả về lỗi 400 khi query Prisma sai cấu trúc dữ liệu
    return { status: 400, message: 'Dữ liệu không hợp lệ' };
  }
  // Trả về null nếu không phải lỗi từ Prisma
  return null;
}

// Middleware bắt các đường dẫn không khớp bất kỳ route nào và ném lỗi 404
export function notFoundHandler(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  next(new NotFoundException(`Cannot ${req.method} ${req.originalUrl}`));
}

// Middleware xử lý lỗi tập trung cho toàn bộ ứng dụng Express
export function errorHandler(
  exception: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  let status = 500;
  let exceptions: Record<string, unknown>[] = [];

  // Phân loại lỗi (Zod, HttpError, Multer, Prisma hoặc lỗi hệ thống 500)
  if (exception instanceof ZodError) {
    status = 400;
    exceptions = convertZodError(exception);
  } else if (exception instanceof HttpError) {
    status = exception.status;
    exceptions = [{ message: exception.message }];
  } else if (exception instanceof multer.MulterError) {
    status = 400;
    exceptions = [{ message: exception.message || 'Lỗi tải tệp lên' }];
  } else {
    const errObj =
      exception && typeof exception === 'object'
        ? (exception as {
            getStatus?: () => number;
            message?: string;
            stack?: string;
            status?: number;
            statusCode?: number;
            error?: { message?: string };
          })
        : undefined;

    if (typeof errObj?.getStatus === 'function') {
      status = errObj.getStatus();
      exceptions = [{ message: errObj.message ?? errObj.error?.message }];
    } else {
      const prismaError = mapPrismaError(exception);
      const rawStatus = Number(errObj?.status ?? errObj?.statusCode);
      if (prismaError) {
        status = prismaError.status;
        exceptions = [{ message: prismaError.message }];
      } else if (rawStatus >= 400 && rawStatus < 500) {
        status = rawStatus;
        exceptions = [{ message: errObj?.message ?? 'Dữ liệu không hợp lệ' }];
      } else {
        // Ghi log chi tiết lỗi 500 ở server nhưng chỉ trả thông báo an toàn ra client
        logger.error(errObj?.message ?? exception, errObj?.stack);
        status = 500;
        exceptions = [{ message: 'Lỗi hệ thống, vui lòng thử lại sau' }];
      }
    }
  }

  // Đóng gói phản hồi lỗi theo chuẩn { errors, data: null, message }
  const responseBody = formatResponse({
    errors: exceptions,
  });

  // Trả về JSON lỗi kèm mã trạng thái HTTP tương ứng
  res.status(status).json(responseBody);
}
