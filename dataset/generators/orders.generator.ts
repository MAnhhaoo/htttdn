/**
 * Orders, OrderDetails, and Payments generator.
 *
 * Business rules:
 *  - Each order belongs to a customer and a single vendor (1 Order = 1 Vendor package)
 *  - Each order has 1–4 order details (unique variant per order)
 *  - Each order has exactly 1 payment
 *  - OrderDetail snapshots product name, color, size, image
 *  - Order totals are computed from item prices × quantities
 */
import { faker } from '../utils/faker';
import { buildInsert, sqlSection } from '../utils/sqlBuilder';
import { CONFIG } from '../config/dataset.config';
import { createId } from '@paralleldrive/cuid2';
import type { GeneratedClient } from './users.generator';
import type { GeneratedEmployee } from './employees.generator';
import type { GeneratedProduct } from './products.generator';
import type { GeneratedProductColor } from './productColors.generator';
import type { GeneratedProductVariant } from './productVariants.generator';
import type { GeneratedClientAddress } from './clientAddresses.generator';

export interface GeneratedOrder {
  id: string;
  orderCode: string;
  batchCode: string | null;
  clientId: string;
  vendorId: string | null;
  assignedEmployeeId: string | null;
  subtotalAmount: number;
  discountAmount: number;
  shippingFee: number;
  totalAmount: number;
  status: string;
  fulfillmentStatus: string;
  notes: string | null;
  vendorNotes: string | null;
  receiverName: string | null;
  receiverPhone: string | null;
  shippingAddress: string | null;
  createdAt: Date;
  updatedAt: Date;
  cancelledAt: Date | null;
}

export interface GeneratedOrderDetail {
  id: string;
  orderId: string;
  productVariantId: string;
  quantity: number;
  price: number;
  productName: string | null;
  colorName: string | null;
  sizeName: string | null;
  imageUrl: string | null;
}

export interface GeneratedPayment {
  id: string;
  orderId: string;
  method: string;
  amount: number;
  status: string;
  paidAt: Date | null;
  failedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

function mapOrderStatusToFulfillment(orderStatus: string): string {
  switch (orderStatus) {
    case 'pending':
      return 'pending';
    case 'confirmed':
      return 'confirmed';
    case 'processing':
      return faker.helpers.arrayElement(['processing', 'ready_for_pickup']);
    case 'shipping':
      return 'shipping';
    case 'completed':
      return 'delivered';
    case 'cancelled':
      return 'cancelled';
    default:
      return 'pending';
  }
}

export function generateOrders(
  customers: GeneratedClient[],
  products: GeneratedProduct[],
  colors: GeneratedProductColor[],
  variants: GeneratedProductVariant[],
  addresses?: GeneratedClientAddress[],
  employees?: GeneratedEmployee[],
) {
  const orders: GeneratedOrder[] = [];
  const orderDetails: GeneratedOrderDetail[] = [];
  const payments: GeneratedPayment[] = [];

  if (variants.length === 0 || customers.length === 0) {
    return {
      orders,
      orderDetails,
      payments,
      ordersSql: '',
      getOrdersSql: () => '',
      getOrderDetailsSql: () => '',
      paymentsSql: '',
      getPaymentsSql: () => '',
    };
  }

  const coordinators = (employees || []).filter(
    (e) => e.status === 'active' && e.department.includes('Điều phối'),
  );
  const exceptionStaff = (employees || []).filter(
    (e) => e.status === 'active' && e.department.includes('Sự cố'),
  );

  // Build lookups
  const colorById = new Map(colors.map((c) => [c.id, c]));
  const productById = new Map(products.map((p) => [p.id, p]));

  // Group variants by vendorId so each Order strictly belongs to 1 Vendor
  const variantsByVendor = new Map<string, GeneratedProductVariant[]>();
  for (const v of variants) {
    const color = colorById.get(v.productColorId);
    const product = color ? productById.get(color.productId) : undefined;
    if (!product?.vendorId) continue;
    const bucket = variantsByVendor.get(product.vendorId) || [];
    bucket.push(v);
    variantsByVendor.set(product.vendorId, bucket);
  }
  const activeVendorBuckets = Array.from(variantsByVendor.entries()).filter(
    ([, list]) => list.length > 0,
  );

  // Build client address lookup (prefer default address)
  const addressByClient = new Map<string, GeneratedClientAddress>();
  if (addresses) {
    for (const addr of addresses) {
      if (addr.isDefault || !addressByClient.has(addr.clientId)) {
        addressByClient.set(addr.clientId, addr);
      }
    }
  }

  const statuses = distributeStatuses(CONFIG.counts.orders, CONFIG.orderStatusDistribution);

  const VN_STREETS = [
    'Nguyễn Huệ', 'Lê Lợi', 'Trần Hưng Đạo', 'Hai Bà Trưng',
    'Điện Biên Phủ', 'Nguyễn Trãi', 'Lý Thường Kiệt', 'Bà Triệu',
    'Phạm Ngũ Lão', 'Lê Duẩn', 'Hoàng Diệu',
  ];
  const VN_CITIES = [
    'TP. Hồ Chí Minh', 'Hà Nội', 'Đà Nẵng', 'Hải Phòng', 'Cần Thơ',
  ];

  for (let i = 0; i < CONFIG.counts.orders; i++) {
    const customer = faker.helpers.arrayElement(customers);
    const status = statuses[i];

    const created = faker.date.between({
      from: new Date('2025-06-01'),
      to: new Date('2026-10-12'),
    });

    const orderId = faker.string.uuid();
    const orderCode = createId();

    const [vendorId, vendorVariantPool] =
      activeVendorBuckets.length > 0
        ? faker.helpers.arrayElement(activeVendorBuckets)
        : [null, variants];

    const itemCount = faker.number.int({
      min: CONFIG.counts.orderItemsPerOrder.min,
      max: CONFIG.counts.orderItemsPerOrder.max,
    });
    const selectedVariants = faker.helpers.arrayElements(
      vendorVariantPool,
      Math.min(itemCount, vendorVariantPool.length),
    );

    let subtotal = 0;
    const usedVariantIds = new Set<string>();

    for (const variant of selectedVariants) {
      if (usedVariantIds.has(variant.id)) continue;
      usedVariantIds.add(variant.id);

      const qty = faker.number.int({ min: 1, max: 3 });
      const lineTotal = variant.price * qty;
      subtotal += lineTotal;

      const color = colorById.get(variant.productColorId);
      const product = color ? productById.get(color.productId) : undefined;

      orderDetails.push({
        id: faker.string.uuid(),
        orderId,
        productVariantId: variant.id,
        quantity: qty,
        price: variant.price,
        productName: product?.name ?? null,
        colorName: color?.color ?? null,
        sizeName: variant.size,
        imageUrl: color?.imageUrls[0] ?? null,
      });
    }

    const shippingFee = faker.helpers.arrayElement([0, 15000, 25000, 30000, 40000]);
    const discountAmount = 0;
    const totalAmount = Math.max(0, subtotal - discountAmount + shippingFee);

    const clientAddr = addressByClient.get(customer.id);
    const receiverName = customer.fullName;
    const receiverPhone = customer.phone ?? clientAddr?.phone ?? `090${faker.string.numeric(7)}`;
    const receiverAddr = clientAddr
      ? `${clientAddr.addressLine}, ${clientAddr.ward}, ${clientAddr.district}, ${clientAddr.province}`
      : `${faker.number.int({ min: 1, max: 200 })} ${faker.helpers.arrayElement(VN_STREETS)}, ${faker.helpers.arrayElement(VN_CITIES)}`;

    const assigneePool =
      status === 'cancelled' && exceptionStaff.length > 0
        ? exceptionStaff
        : coordinators;
    const assignedEmployeeId =
      assigneePool.length > 0 ? faker.helpers.arrayElement(assigneePool).id : null;

    orders.push({
      id: orderId,
      orderCode,
      batchCode: `BATCH-${createId().slice(0, 10).toUpperCase()}`,
      clientId: customer.id,
      vendorId,
      assignedEmployeeId,
      subtotalAmount: subtotal,
      discountAmount,
      shippingFee,
      totalAmount,
      status,
      fulfillmentStatus: mapOrderStatusToFulfillment(status),
      notes: faker.datatype.boolean(0.2) ? faker.lorem.sentence() : null,
      vendorNotes: null,
      receiverName,
      receiverPhone,
      shippingAddress: receiverAddr,
      createdAt: created,
      updatedAt: created,
      cancelledAt: status === 'cancelled' ? new Date(created.getTime() + 3600000) : null,
    });

    const payMethod = pickWeighted(CONFIG.paymentMethodDistribution);
    const paymentStatus = derivePaymentStatus(status, payMethod);

    payments.push({
      id: faker.string.uuid(),
      orderId,
      method: payMethod,
      amount: totalAmount,
      status: paymentStatus,
      paidAt: paymentStatus === 'paid'
        ? new Date(created.getTime() + faker.number.int({ min: 60000, max: 86400000 }))
        : null,
      failedAt: paymentStatus === 'failed'
        ? new Date(created.getTime() + faker.number.int({ min: 60000, max: 3600000 }))
        : null,
      createdAt: created,
      updatedAt: created,
    });
  }

  const getOrdersSql = () => sqlSection('Orders', orders.length) + buildInsert('Order', orders);
  const getOrderDetailsSql = () => sqlSection('OrderDetails', orderDetails.length) + buildInsert('OrderDetail', orderDetails);
  const getPaymentsSql = () => sqlSection('Payments', payments.length) + buildInsert('Payment', payments);

  return {
    orders,
    orderDetails,
    payments,
    ordersSql: getOrdersSql(),
    getOrdersSql,
    getOrderDetailsSql,
    paymentsSql: getPaymentsSql(),
    getPaymentsSql,
  };
}

function distributeStatuses(count: number, distribution: Record<string, number>): string[] {
  const result: string[] = [];
  for (const [status, ratio] of Object.entries(distribution)) {
    const n = Math.round(count * ratio);
    for (let i = 0; i < n; i++) result.push(status);
  }
  while (result.length < count) result.push('completed');
  while (result.length > count) result.pop();
  for (let i = result.length - 1; i > 0; i--) {
    const j = faker.number.int({ min: 0, max: i });
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function pickWeighted(distribution: Record<string, number>): string {
  const entries = Object.entries(distribution);
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  let rand = faker.number.float({ min: 0, max: total });
  for (const [key, weight] of entries) {
    rand -= weight;
    if (rand <= 0) return key;
  }
  return entries[entries.length - 1][0];
}

function derivePaymentStatus(orderStatus: string, payMethod: string): string {
  if (orderStatus === 'cancelled') return 'cancelled';
  if (orderStatus === 'completed') {
    return 'paid';
  }
  if (['shipping', 'processing', 'confirmed'].includes(orderStatus)) {
    return payMethod === 'cod' ? 'pending' : 'paid';
  }
  return 'pending';
}
