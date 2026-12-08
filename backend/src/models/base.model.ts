import { PrismaClient } from '@prisma/client/extension';
import { PrismaService } from '../config/database.config';
import { ConflictException } from '../errors/http.error';

type ExtendedClient = PrismaService['extended'];

/**
 * BaseModel — Lớp Model gốc trong kiến trúc Express MVC.
 * Bao bọc delegate Prisma (đã mở rộng soft-delete & tự động tạo slug) cho từng bảng.
 */
export class BaseModel<K extends keyof PrismaClient & keyof ExtendedClient> {
  constructor(
    protected readonly prisma: PrismaService,
    private readonly modelName: K,
  ) {}

  get delegate(): ExtendedClient[K] {
    return this.prisma.extended[this.modelName];
  }

  /**
   * Kiểm tra bản ghi trùng khóa unique:
   * - Nếu đang hoạt động (deletedAt === null) -> ném ConflictException.
   * - Nếu đã xóa mềm (deletedAt !== null) -> khôi phục bản ghi với restoreData + deletedAt: null.
   * - Nếu chưa tồn tại -> trả về null để tiếp tục tạo mới.
   */
  async restoreOrThrowIfActive<
    TRecord extends { id: string; deletedAt?: Date | null },
    TResult = TRecord,
  >(params: {
    existing: TRecord | null | undefined;
    conflictMessage: string;
    restoreData?: Record<string, unknown>;
  }): Promise<TResult | null> {
    const { existing, conflictMessage, restoreData = {} } = params;
    if (!existing) {
      return null;
    }
    if (!existing.deletedAt) {
      throw new ConflictException(conflictMessage);
    }
    const delegate = this.delegate as unknown as {
      update: (args: {
        where: { id: string };
        data: Record<string, unknown>;
      }) => Promise<TResult>;
    };
    return delegate.update({
      where: { id: existing.id },
      data: { ...restoreData, deletedAt: null },
    });
  }
}

export class PrismaBaseService<
  K extends keyof PrismaClient & keyof ExtendedClient,
> extends BaseModel<K> {
  protected get prismaService(): PrismaService {
    return this.prisma;
  }

  protected get extended(): ExtendedClient[K] {
    return this.delegate;
  }
}
