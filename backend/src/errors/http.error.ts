export class HttpError extends Error {
  public readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = new.target.name;
    this.status = status;
    Object.setPrototypeOf(this, new.target.prototype);
  }

  getStatus(): number {
    return this.status;
  }
}

export class BadRequestException extends HttpError {
  constructor(message = 'Dữ liệu không hợp lệ') {
    super(400, message);
  }
}

export class UnauthorizedException extends HttpError {
  constructor(message = 'Bạn chưa đăng nhập') {
    super(401, message);
  }
}

export class ForbiddenException extends HttpError {
  constructor(message = 'Bạn không có quyền thực hiện chức năng này') {
    super(403, message);
  }
}

export class NotFoundException extends HttpError {
  constructor(message = 'Không tìm thấy dữ liệu') {
    super(404, message);
  }
}

export class ConflictException extends HttpError {
  constructor(message = 'Dữ liệu đã tồn tại') {
    super(409, message);
  }
}

export class ServiceUnavailableException extends HttpError {
  constructor(message = 'Dịch vụ tạm thời không khả dụng') {
    super(503, message);
  }
}
