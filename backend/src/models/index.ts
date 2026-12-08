import { PrismaService } from '../config/database.config';
import { AccountDirectoryModel } from './account-directory.model';
import { BaseModel } from './base.model';

export * from './account-directory.model';
export * from './base.model';
export * from './prisma-selects.model';

export class AdminModel extends BaseModel<'admin'> {
  constructor(prisma: PrismaService) {
    super(prisma, 'admin');
  }
}

export class ClientModel extends BaseModel<'client'> {
  constructor(prisma: PrismaService) {
    super(prisma, 'client');
  }
}

export class VendorModel extends BaseModel<'vendor'> {
  constructor(prisma: PrismaService) {
    super(prisma, 'vendor');
  }
}

export class EmployeeModel extends BaseModel<'employee'> {
  constructor(prisma: PrismaService) {
    super(prisma, 'employee');
  }
}

export class AddressModel extends BaseModel<'clientAddress'> {
  constructor(prisma: PrismaService) {
    super(prisma, 'clientAddress');
  }
}

export class CategoryModel extends BaseModel<'category'> {
  constructor(prisma: PrismaService) {
    super(prisma, 'category');
  }
}

export class ProductModel extends BaseModel<'product'> {
  constructor(prisma: PrismaService) {
    super(prisma, 'product');
  }
}

export class CartModel extends BaseModel<'cart'> {
  constructor(prisma: PrismaService) {
    super(prisma, 'cart');
  }
}

export class OrderModel extends BaseModel<'order'> {
  constructor(prisma: PrismaService) {
    super(prisma, 'order');
  }
}

export class PaymentModel extends BaseModel<'payment'> {
  constructor(prisma: PrismaService) {
    super(prisma, 'payment');
  }
}

export class ReviewModel extends BaseModel<'review'> {
  constructor(prisma: PrismaService) {
    super(prisma, 'review');
  }
}

export class ShipmentModel extends BaseModel<'shipment'> {
  constructor(prisma: PrismaService) {
    super(prisma, 'shipment');
  }
}

export class SurveyModel extends BaseModel<'survey'> {
  constructor(prisma: PrismaService) {
    super(prisma, 'survey');
  }
}

export class NotificationModel extends BaseModel<'notification'> {
  constructor(prisma: PrismaService) {
    super(prisma, 'notification');
  }
}

export class PromotionModel extends BaseModel<'promotionCampaign'> {
  constructor(prisma: PrismaService) {
    super(prisma, 'promotionCampaign');
  }
}

export class VoucherModel extends BaseModel<'voucher'> {
  constructor(prisma: PrismaService) {
    super(prisma, 'voucher');
  }
}

export function createModels(prisma: PrismaService) {
  return {
    accountDirectory: new AccountDirectoryModel(prisma),
    admin: new AdminModel(prisma),
    client: new ClientModel(prisma),
    vendor: new VendorModel(prisma),
    employee: new EmployeeModel(prisma),
    address: new AddressModel(prisma),
    category: new CategoryModel(prisma),
    product: new ProductModel(prisma),
    cart: new CartModel(prisma),
    order: new OrderModel(prisma),
    payment: new PaymentModel(prisma),
    review: new ReviewModel(prisma),
    shipment: new ShipmentModel(prisma),
    survey: new SurveyModel(prisma),
    notification: new NotificationModel(prisma),
    promotion: new PromotionModel(prisma),
    voucher: new VoucherModel(prisma),
  };
}

export type AppModels = ReturnType<typeof createModels>;
