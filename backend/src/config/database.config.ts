import { Prisma, PrismaClient } from '@prisma/client';
import { NotFoundException } from '../errors/http.error';
import { StringUtilService } from '../utils/string.util';

interface DynamicModelDelegate {
  findUnique(args: {
    where: unknown;
  }): Promise<{ deletedAt?: Date | null } | null>;
  update(args: Record<string, unknown>): Promise<unknown>;
  updateMany(args: Record<string, unknown>): Promise<unknown>;
}

interface ExtensionModelContext {
  $name: string;
  updateMany(args: {
    data: Record<string, unknown>;
    where: unknown;
  }): Promise<{ count: number }>;
}

const ACCOUNT_MODELS: readonly string[] = [
  'Admin',
  'Client',
  'Vendor',
  'Employee',
];

export class PrismaService extends PrismaClient {
  private _extended!: ReturnType<typeof this.initExtended>;

  constructor(
    private readonly stringUtilService: StringUtilService = new StringUtilService(),
  ) {
    super({
      transactionOptions: {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        maxWait: 5000,
        timeout: 10000,
      },
    });
    this.initExtended();
  }

  // Tự động tạo đường dẫn slug từ trường name cho bảng Product và Category
  private generateData<T>(data: T, model: string): T {
    const modelsGenSlug = ['Product', 'Category'];
    if (modelsGenSlug.includes(model)) {
      if (Array.isArray(data)) {
        // Trả về mảng dữ liệu đã được bổ sung trường slug cho từng phần tử
        return data.map((item: Record<string, unknown>) => ({
          ...item,
          ...(typeof item['name'] === 'string'
            ? { slug: this.stringUtilService.toSlug(item['name']) }
            : {}),
        })) as T;
      }
      const record = data as Record<string, unknown>;
      if (record && typeof record['name'] === 'string') {
        const slug = this.stringUtilService.toSlug(record['name']);
        // Trả về bản ghi đã bổ sung slug không dấu
        return { ...record, slug } as T;
      }
    }
    // Trả về nguyên dữ liệu gốc đối với các bảng không cần sinh slug
    return data;
  }

  private readonly MODEL_FIELDS = new Map(
    Prisma.dmmf.datamodel.models.map((model) => [
      model.name,
      new Set(model.fields.map((field) => field.name)),
    ]),
  );

  private hasField(model: string, field: string) {
    return this.MODEL_FIELDS.get(model)?.has(field) ?? false;
  }

  private isSoftDeletable(model: string) {
    return !ACCOUNT_MODELS.includes(model) && this.hasField(model, 'deletedAt');
  }

  private hasExplicitDeletedAt(where: unknown): boolean {
    return Boolean(
      where &&
      typeof where === 'object' &&
      'deletedAt' in where &&
      (where as { deletedAt?: unknown }).deletedAt !== undefined,
    );
  }

  private getDelegate(client: unknown, model: string): DynamicModelDelegate {
    const delegateName = model.charAt(0).toLowerCase() + model.slice(1);
    return (client as Record<string, DynamicModelDelegate>)[delegateName];
  }

  initExtended() {
    const hasDeletedAt = (model: string) => this.hasField(model, 'deletedAt');
    const extended = this.$extends({
      query: {
        $allModels: {
          findFirst: ({ args, query, model }) => {
            if (
              this.isSoftDeletable(model) &&
              !this.hasExplicitDeletedAt(args.where)
            ) {
              args.where = { ...args.where, deletedAt: null };
            }
            return query(args);
          },
          findMany: ({ args, query, model }) => {
            if (
              this.isSoftDeletable(model) &&
              !this.hasExplicitDeletedAt(args.where)
            ) {
              args.where = { ...args.where, deletedAt: null };
            }
            if (!args.orderBy && this.hasField(model, 'createdAt')) {
              args.orderBy = { createdAt: 'desc' as const };
            }
            return query(args);
          },
          create: ({ args, query, model }) => {
            args.data = this.generateData(args.data, model);
            return query(args);
          },
          createMany: ({ args, query, model }) => {
            args.data = this.generateData(args.data, model);
            return query(args);
          },
          createManyAndReturn: ({ args, query, model }) => {
            args.data = this.generateData(args.data, model);
            return query(args);
          },
          update: ({ args, query }) => query(args),
          updateMany: ({ args, query }) => query(args),
          count: ({ args, query, model }) => {
            if (
              this.isSoftDeletable(model) &&
              !this.hasExplicitDeletedAt(args.where)
            ) {
              args.where = { ...args.where, deletedAt: null };
            }
            return query(args);
          },
          upsert: ({ args, query, model }) => {
            args.create = this.generateData(args.create, model);
            args.update = this.generateData(args.update, model);
            return query(args);
          },
          delete: async ({ args, query, model }) => {
            const record = await this.getDelegate(extended, model).findUnique({
              where: args.where,
            });
            if (!record || (this.isSoftDeletable(model) && record.deletedAt)) {
              throw new NotFoundException(`${model} not found for delete`);
            }
            if (this.hasField(model, 'deletedAt')) {
              const isAccount = ACCOUNT_MODELS.includes(model);
              const { where, ...restArgs } = args as Record<string, unknown>;
              return this.getDelegate(this, model).update({
                ...restArgs,
                where,
                data: isAccount
                  ? { status: 'inactive', deletedAt: null }
                  : { deletedAt: new Date() },
              });
            }
            return query(args);
          },
          deleteMany: async ({ args, query, model }) => {
            if (this.hasField(model, 'deletedAt')) {
              const isAccount = ACCOUNT_MODELS.includes(model);
              const where =
                !isAccount && !this.hasExplicitDeletedAt(args.where)
                  ? { ...args.where, deletedAt: null }
                  : args.where;
              return this.getDelegate(this, model).updateMany({
                where,
                data: isAccount
                  ? { status: 'inactive', deletedAt: null }
                  : { deletedAt: new Date() },
              });
            }
            return query(args);
          },
        },
      },
      model: {
        $allModels: {
          async softDelete<T>(
            this: T,
            where: Prisma.Args<T, 'deleteMany'>['where'],
          ) {
            const context = Prisma.getExtensionContext(
              this,
            ) as unknown as ExtensionModelContext;
            if (!hasDeletedAt(context.$name)) {
              throw new Error(`${context.$name} does not support soft delete`);
            }
            const isAccount = ACCOUNT_MODELS.includes(context.$name);
            return context.updateMany({
              data: isAccount
                ? { status: 'inactive', deletedAt: null }
                : { deletedAt: new Date() },
              where,
            });
          },
          async restore<T>(
            this: T,
            where: Prisma.Args<T, 'updateMany'>['where'],
          ) {
            const context = Prisma.getExtensionContext(
              this,
            ) as unknown as ExtensionModelContext;
            if (!hasDeletedAt(context.$name)) {
              throw new Error(`${context.$name} does not support restore`);
            }
            const isAccount = ACCOUNT_MODELS.includes(context.$name);
            return context.updateMany({
              data: isAccount
                ? { status: 'active', deletedAt: null }
                : { deletedAt: null },
              where,
            });
          },
        },
      },
    });
    this._extended = extended;
    return extended;
  }

  // Trả về Prisma Client đã mở rộng (tự lọc bản ghi xóa mềm và tự sinh slug)
  get extended() {
    return this._extended;
  }

  // Chạy giao dịch (transaction) nguyên tử thông qua Prisma client đã mở rộng
  async extendedTransaction<T>(
    callback: (tx: Prisma.TransactionClient) => Promise<T>,
    options?: {
      maxWait?: number;
      timeout?: number;
      isolationLevel?: Prisma.TransactionIsolationLevel;
    },
  ): Promise<T> {
    // Trả về kết quả của callback sau khi toàn bộ truy vấn trong transaction commit thành công
    return this.extended.$transaction(
      (tx) => callback(tx as unknown as Prisma.TransactionClient),
      options,
    );
  }

  // Mở kết nối tới PostgreSQL khi khởi động server
  async connect() {
    await this.$connect();
  }

  // Đóng kết nối PostgreSQL khi tắt server
  async disconnect() {
    await this.$disconnect();
  }
}
