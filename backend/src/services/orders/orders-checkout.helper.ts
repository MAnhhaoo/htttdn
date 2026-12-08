import { BadRequestException, ConflictException } from '../../errors/http.error';
import { Prisma, SurveyResponseStatus, VoucherScope } from '@prisma/client';
import { PRODUCT_VARIANT_SUMMARY_SELECT } from '../../models/prisma-selects.model';
import type { SurveysService } from '../surveys/surveys.service';
import { CheckoutDto, PreviewCheckoutDto } from '../../validators/order.validator';
import { loadShipperPoolWithLoads } from './order-assignment.helper';
import { findBestHandlingEmployee } from './orders-assignment-ops.helper';
import {
  buildCheckoutNotifications,
  createVendorOrderInTx,
  type CartCheckoutItem,
} from './orders-checkout-tx.helper';
import {
  emitOrderRealtime,
  getYearMonth,
  orderInclude,
  surveyPromptSelect,
  uniqueCodeSuffix,
  type OrdersDeps,
} from './orders.types';

export { executeReorder } from './orders-reorder.helper';

type CheckoutVoucherRecord = {
  code: string;
  scope: VoucherScope;
  vendorId: string | null;
  details: Array<{ productId: string | null }>;
};

function pickBestVendorForPlatformVoucher(
  voucher: CheckoutVoucherRecord,
  vendorGroups: Map<string, CartCheckoutItem[]>,
  codesByVendor: Map<string, string[]>,
  allVouchers: CheckoutVoucherRecord[],
): string | null {
  const restrictedIds = new Set(
    (voucher.details || [])
      .map((d) => d.productId)
      .filter((pid): pid is string => Boolean(pid)),
  );
  let bestVendorId: string | null = null;
  let bestEligibleSubtotal = -1;

  for (const [vId, items] of vendorGroups.entries()) {
    const existingCodes = codesByVendor.get(vId) || [];
    const alreadyHasPlatform = existingCodes.some((c) =>
      allVouchers.some(
        (v) => v.code === c && v.scope === VoucherScope.platform,
      ),
    );
    if (alreadyHasPlatform && !existingCodes.includes(voucher.code)) continue;

    const eligibleSubtotal = items.reduce((sum, item) => {
      const pId = item.productVariant.productColor.product.id;
      if (restrictedIds.size > 0 && !restrictedIds.has(pId)) return sum;
      return sum + Number(item.productVariant.price) * item.quantity;
    }, 0);
    if (eligibleSubtotal > 0 && eligibleSubtotal > bestEligibleSubtotal) {
      bestEligibleSubtotal = eligibleSubtotal;
      bestVendorId = vId;
    }
  }
  return bestVendorId;
}

async function resolveCheckoutVouchers(
  tx: Prisma.TransactionClient,
  dto: PreviewCheckoutDto,
  vendorGroups: Map<string, CartCheckoutItem[]>,
) {
  const codesByVendor = new Map<string, string[]>();
  for (const selection of dto.voucherSelections || []) {
    if (
      !vendorGroups.has(selection.vendorId) ||
      codesByVendor.has(selection.vendorId)
    ) {
      throw new BadRequestException(
        'Lựa chọn voucher không khớp cửa hàng trong giỏ',
      );
    }
    codesByVendor.set(
      selection.vendorId,
      selection.codes.map((code) => code.trim().toUpperCase()),
    );
  }
  const platformCodesFromDto = (dto.voucherCodes || []).map((code) =>
    code.trim().toUpperCase(),
  );
  const requestedCodes = [
    ...new Set([
      ...[...codesByVendor.values()].flat(),
      ...platformCodesFromDto,
    ]),
  ];
  if (
    !dto.voucherSelections &&
    new Set(requestedCodes).size !== requestedCodes.length
  ) {
    throw new BadRequestException('Voucher bị trùng lặp');
  }
  if (!requestedCodes.length) return codesByVendor;

  const vouchers = await tx.voucher.findMany({
    where: { code: { in: requestedCodes }, deletedAt: null },
    select: {
      code: true,
      scope: true,
      vendorId: true,
      details: {
        where: { productId: { not: null }, orderId: null, reversedAt: null },
        select: { productId: true },
      },
    },
  });
  if (vouchers.length !== requestedCodes.length) {
    throw new BadRequestException('Voucher không tồn tại');
  }
  for (const pCode of platformCodesFromDto) {
    const v = vouchers.find((voucher) => voucher.code === pCode);
    if (v && v.scope !== VoucherScope.platform) {
      throw new BadRequestException(
        `Mã ${pCode} không phải là mã giảm giá toàn sàn`,
      );
    }
  }

  for (const [vendorId] of vendorGroups) {
    const codes = dto.voucherSelections
      ? codesByVendor.get(vendorId) || []
      : vouchers
          .filter((voucher) => voucher.vendorId === vendorId)
          .map((voucher) => voucher.code);
    if (
      codes.some(
        (code) =>
          !vouchers.some(
            (v) =>
              v.code === code &&
              (v.scope === VoucherScope.platform || v.vendorId === vendorId),
          ),
      )
    ) {
      throw new BadRequestException(
        'Voucher không áp dụng cho cửa hàng được chọn',
      );
    }
    codesByVendor.set(vendorId, codes);
  }

  const platformVouchersToAssign = vouchers.filter(
    (v) =>
      v.scope === VoucherScope.platform &&
      ![...codesByVendor.values()].some((cList) => cList.includes(v.code)),
  );
  for (const pVoucher of platformVouchersToAssign) {
    const targetVendorId = pickBestVendorForPlatformVoucher(
      pVoucher,
      vendorGroups,
      codesByVendor,
      vouchers,
    );
    if (targetVendorId) {
      const prev = codesByVendor.get(targetVendorId) || [];
      if (!prev.includes(pVoucher.code)) {
        codesByVendor.set(targetVendorId, [...prev, pVoucher.code]);
      }
    }
  }

  if (
    requestedCodes.some(
      (code) =>
        ![...codesByVendor.values()].some((codes) => codes.includes(code)),
    )
  ) {
    throw new BadRequestException(
      'Voucher không áp dụng cho các sản phẩm đã chọn',
    );
  }
  return codesByVendor;
}

export async function prepareCheckout(
  tx: Prisma.TransactionClient,
  clientId: string,
  dto: PreviewCheckoutDto,
) {
  const cart = await tx.cart.findUnique({
    where: { clientId },
    include: {
      items: {
        where: { deletedAt: null },
        include: { productVariant: { select: PRODUCT_VARIANT_SUMMARY_SELECT } },
      },
    },
  });
  if (!cart?.items.length) {
    throw new BadRequestException('Giỏ hàng đang trống');
  }
  let targetItems: CartCheckoutItem[] = cart.items;
  if (dto.cartItemIds?.length) {
    targetItems = cart.items.filter((item) =>
      dto.cartItemIds!.includes(item.id),
    );
    if (new Set(dto.cartItemIds).size !== targetItems.length) {
      throw new BadRequestException(
        'Sản phẩm trong giỏ đã thay đổi, vui lòng chọn lại',
      );
    }
  } else if (dto.vendorId) {
    targetItems = cart.items.filter(
      (item) =>
        item.productVariant.productColor.product.vendorId === dto.vendorId,
    );
  }
  if (!targetItems.length) {
    throw new BadRequestException('Không tìm thấy sản phẩm hợp lệ để đặt hàng');
  }

  const vendorGroups = new Map<string, CartCheckoutItem[]>();
  for (const item of targetItems) {
    const vendorId =
      item.productVariant.productColor.product.vendorId || 'platform';
    vendorGroups.set(vendorId, [...(vendorGroups.get(vendorId) || []), item]);
  }
  const codesByVendor = await resolveCheckoutVouchers(tx, dto, vendorGroups);
  return { cartId: cart.id, targetItems, vendorGroups, codesByVendor };
}

export async function previewCheckoutOrder(
  deps: OrdersDeps,
  clientId: string,
  dto: PreviewCheckoutDto,
) {
  return deps.prisma.extendedTransaction(
    async (tx) => {
      const { vendorGroups, codesByVendor } = await prepareCheckout(
        tx,
        clientId,
        dto,
      );
      const activeCampaigns = deps.promotionsService
        ? await deps.promotionsService.loadActiveCampaigns(tx)
        : [];
      const plannedUses = new Map<string, number>();
      const packages: Array<{
        vendorId: string;
        subtotalAmount: Prisma.Decimal;
        productPromoDiscount: Prisma.Decimal;
        invoiceTierDiscount: Prisma.Decimal;
        voucherDiscount: Prisma.Decimal;
        discountAmount: Prisma.Decimal;
        totalAmount: Prisma.Decimal;
        appliedProductPromos: unknown[];
        appliedInvoiceTier: unknown;
        nextInvoiceTier: unknown;
        applications: unknown[];
      }> = [];
      for (const [vendorId, items] of vendorGroups) {
        const calculated = await deps.vouchersService.calculate(
          codesByVendor.get(vendorId) || [],
          clientId,
          items.map((item) => ({
            productVariantId: item.productVariantId,
            quantity: item.quantity,
          })),
          tx,
          plannedUses,
          ...(activeCampaigns.length ? [activeCampaigns] : []),
        );
        const zero = new Prisma.Decimal(0);
        packages.push({
          vendorId,
          subtotalAmount: calculated.subtotalAmount ?? zero,
          productPromoDiscount: calculated.productPromoDiscount ?? zero,
          invoiceTierDiscount: calculated.invoiceTierDiscount ?? zero,
          voucherDiscount: calculated.voucherDiscount ?? zero,
          discountAmount: calculated.discountAmount ?? zero,
          totalAmount: calculated.totalAmount ?? zero,
          appliedProductPromos: calculated.appliedProductPromos ?? [],
          appliedInvoiceTier: calculated.appliedInvoiceTier ?? null,
          nextInvoiceTier: calculated.nextInvoiceTier ?? null,
          applications: calculated.applications ?? [],
        });
      }
      return {
        packages,
        subtotalAmount: packages.reduce(
          (sum, pack) => sum.plus(pack.subtotalAmount),
          new Prisma.Decimal(0),
        ),
        productPromoDiscount: packages.reduce(
          (sum, pack) => sum.plus(pack.productPromoDiscount),
          new Prisma.Decimal(0),
        ),
        invoiceTierDiscount: packages.reduce(
          (sum, pack) => sum.plus(pack.invoiceTierDiscount),
          new Prisma.Decimal(0),
        ),
        voucherDiscount: packages.reduce(
          (sum, pack) => sum.plus(pack.voucherDiscount),
          new Prisma.Decimal(0),
        ),
        discountAmount: packages.reduce(
          (sum, pack) => sum.plus(pack.discountAmount),
          new Prisma.Decimal(0),
        ),
        totalAmount: packages.reduce(
          (sum, pack) => sum.plus(pack.totalAmount),
          new Prisma.Decimal(0),
        ),
      };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
  );
}

export async function executeCheckout(
  deps: OrdersDeps,
  clientId: string,
  dto: CheckoutDto,
) {
  type SurveyNotifs = Awaited<ReturnType<SurveysService['deliverForOrder']>>;
  let result:
    { orderIds: string[]; surveyNotifications: SurveyNotifs } | undefined;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      result = await deps.prisma.extendedTransaction(
        async (tx) => {
          const { cartId, targetItems, vendorGroups, codesByVendor } =
            await prepareCheckout(tx, clientId, dto);
          const allSurveyNotifications: SurveyNotifs = [];
          const yearMonth = getYearMonth();
          const batchCode = `BATCH-${yearMonth}-${uniqueCodeSuffix()}`;
          const [sharedHandlingEmp, shipperPool, activeCampaigns] =
            await Promise.all([
              findBestHandlingEmployee(deps.prisma, tx),
              loadShipperPoolWithLoads(tx),
              deps.promotionsService
                ? deps.promotionsService.loadActiveCampaigns(tx)
                : Promise.resolve([]),
            ]);

          const createdOrderSummaries: Array<{
            id: string;
            totalAmount: Prisma.Decimal;
          }> = [];

          for (const [vId, vendorItems] of vendorGroups.entries()) {
            const created = await createVendorOrderInTx(deps, tx, {
              batchCode,
              clientId,
              dto,
              vId,
              vendorItems,
              voucherCodes: codesByVendor.get(vId) || [],
              activeCampaigns,
              yearMonth,
              sharedHandlingEmp,
              shipperPool,
            });
            allSurveyNotifications.push(...created.surveyNotifications);
            createdOrderSummaries.push({
              id: created.id,
              totalAmount: created.totalAmount,
            });
          }

          if (dto.expectedTotalAmount !== undefined) {
            const actualTotal = createdOrderSummaries.reduce(
              (sum, order) => sum.plus(order.totalAmount),
              new Prisma.Decimal(0),
            );
            if (!actualTotal.equals(dto.expectedTotalAmount)) {
              throw new ConflictException(
                'Giá hoặc voucher vừa thay đổi. Vui lòng kiểm tra tổng tiền và xác nhận lại.',
              );
            }
          }

          await tx.cartItem.updateMany({
            where: {
              cartId,
              productVariantId: {
                in: targetItems.map((i) => i.productVariantId),
              },
              deletedAt: null,
            },
            data: { deletedAt: new Date() },
          });

          return {
            orderIds: createdOrderSummaries.map((o) => o.id),
            surveyNotifications: allSurveyNotifications,
          };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      break;
    } catch (error: unknown) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        if (attempt < 2) {
          await new Promise((resolve) =>
            setTimeout(resolve, 10 * (attempt + 1)),
          );
          continue;
        }
        throw new ConflictException(
          'Dữ liệu vừa thay đổi, vui lòng thực hiện checkout lại',
        );
      }
      throw error;
    }
  }

  if (!result) {
    throw new ConflictException(
      'Dữ liệu vừa thay đổi, vui lòng thực hiện checkout lại',
    );
  }

  const [hydratedOrders, allPrompts] = await Promise.all([
    deps.prisma.extended.order.findMany({
      where: { id: { in: result.orderIds } },
      include: orderInclude,
    }),
    deps.prisma.extended.surveyResponse.findMany({
      where: {
        orderId: { in: result.orderIds },
        clientId,
        status: SurveyResponseStatus.pending,
      },
      select: surveyPromptSelect,
      orderBy: { createdAt: 'asc' },
    }),
  ]);

  const promptsByOrder = new Map<string, typeof allPrompts>();
  for (const p of allPrompts) {
    if (!p.orderId) continue;
    const list = promptsByOrder.get(p.orderId) || [];
    list.push(p);
    promptsByOrder.set(p.orderId, list);
  }
  const orderById = new Map(hydratedOrders.map((o) => [o.id, o]));
  const fullOrders = result.orderIds
    .map((id) => orderById.get(id))
    .filter((o): o is NonNullable<typeof o> => Boolean(o))
    .map((o) => ({ ...o, surveyPrompts: promptsByOrder.get(o.id) || [] }));

  for (const o of fullOrders) {
    emitOrderRealtime(deps.realtime, o, 'order:created');
  }
  if (deps.notifications) {
    await deps.notifications.notifyOrderUpdates(
      buildCheckoutNotifications(fullOrders),
    );
  }
  if (
    dto.voucherCodes?.length ||
    dto.voucherSelections?.some((selection) => selection.codes.length)
  ) {
    deps.realtime.emitToCatalog('voucher:updated', {});
  }
  deps.surveysService.emitNotifications(result.surveyNotifications);

  return {
    ...fullOrders[0],
    orders: fullOrders,
    orderIds: fullOrders.map((o) => o.id),
    totalOrders: fullOrders.length,
  };
}
