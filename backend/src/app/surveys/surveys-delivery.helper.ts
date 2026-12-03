import {
  NotificationType,
  OrderStatus,
  Prisma,
  SurveyAudienceType,
  SurveyResponseStatus,
  SurveyScope,
  SurveyTriggerType,
} from '@prisma/client';

import { RealtimeService } from 'src/app/realtime/realtime.service';
import {
  availableSurveyWhere,
  type ClientRecipientEntry,
  type DatabaseClient,
  type DeliverySurvey,
  type NotificationPayload,
  type RecipientEntry,
  type VendorRecipientEntry,
} from './surveys-query.helper';

export async function resolveManualRecipientIds(
  db: DatabaseClient,
  survey: Pick<
    DeliverySurvey,
    'scope' | 'adminId' | 'vendorId' | 'audienceType'
  >,
): Promise<RecipientEntry[]> {
  if (survey.scope === SurveyScope.platform || survey.adminId) {
    if (survey.audienceType === SurveyAudienceType.all_vendors) {
      const vendors = await db.vendor.findMany({
        where: { status: 'active', deletedAt: null },
        select: { id: true },
      });
      return vendors.map((v) => ({ vendorId: v.id, clientId: null }));
    }
    const clients = await db.client.findMany({
      where: { status: 'active', deletedAt: null },
      select: { id: true },
    });
    return clients.map((c) => ({ clientId: c.id, orderId: null }));
  }

  const vendorId = survey.vendorId ?? undefined;
  const orders = await db.order.findMany({
    where: {
      status:
        survey.audienceType === SurveyAudienceType.vendor_completed_buyers
          ? OrderStatus.completed
          : { not: OrderStatus.cancelled },
      details: {
        some: {
          productVariant: {
            productColor: { product: { vendorId } },
          },
        },
      },
    },
    select: { clientId: true, id: true },
    distinct: ['clientId'],
  });

  return orders.map((order) => ({
    clientId: order.clientId,
    orderId: order.id,
  }));
}

export async function createSurveyResponses(
  tx: Prisma.TransactionClient,
  survey: Pick<DeliverySurvey, 'id' | 'title' | 'description' | 'endDate'>,
  entries: RecipientEntry[],
): Promise<NotificationPayload[]> {
  if (!entries.length) return [];
  const now = new Date();

  const clientEntries = entries.filter((e): e is ClientRecipientEntry =>
    Boolean(e.clientId),
  );
  const vendorEntries = entries.filter((e): e is VendorRecipientEntry =>
    Boolean(e.vendorId),
  );
  let newSurveyResponseIds: string[] = [];
  let newVendorIds: string[] = [];

  if (clientEntries.length) {
    const rows = clientEntries.map((entry) => ({
      surveyId: survey.id,
      clientId: entry.clientId,
      orderId: entry.orderId ?? null,
      deliveryKey: `${survey.id}:${entry.clientId}:${entry.orderId ?? 'manual'}`,
      status: SurveyResponseStatus.pending,
      notifiedAt: now,
      expiresAt: survey.endDate,
    }));
    await tx.surveyResponse.createMany({ data: rows, skipDuplicates: true });
    const responses = await tx.surveyResponse.findMany({
      where: { deliveryKey: { in: rows.map((r) => r.deliveryKey) } },
      select: {
        id: true,
        clientId: true,
        orderId: true,
        notification: { select: { id: true } },
      },
    });
    const withoutNotification = responses.filter((r) => !r.notification);
    newSurveyResponseIds = withoutNotification.map((r) => r.id);
    if (withoutNotification.length) {
      await tx.notification.createMany({
        data: withoutNotification.map((response) => ({
          clientId: response.clientId,
          surveyId: survey.id,
          surveyResponseId: response.id,
          type: NotificationType.survey_invitation,
          title: survey.title,
          content:
            survey.description ||
            'Mời bạn tham gia khảo sát để đóng góp ý kiến.',
          data: {
            responseId: response.id,
            surveyId: survey.id,
            orderId: response.orderId,
          },
          expiresAt: survey.endDate,
        })),
        skipDuplicates: true,
      });
    }
  }

  if (vendorEntries.length) {
    const targetVendorIds = [...new Set(vendorEntries.map((e) => e.vendorId))];
    const existingVendorNotifs = await tx.notification.findMany({
      where: {
        surveyId: survey.id,
        vendorId: { in: targetVendorIds },
      },
      select: { vendorId: true },
    });
    const existingVendorSet = new Set(
      existingVendorNotifs
        .map((n) => n.vendorId)
        .filter((id): id is string => Boolean(id)),
    );
    newVendorIds = targetVendorIds.filter((id) => !existingVendorSet.has(id));
    if (newVendorIds.length) {
      await tx.notification.createMany({
        data: newVendorIds.map((vendorId) => ({
          vendorId,
          surveyId: survey.id,
          type: NotificationType.survey_invitation,
          title: `[MIVA gửi Đối tác] ${survey.title}`,
          content:
            survey.description ||
            'Ban quản trị MIVA trân trọng gửi khảo sát tới Quý Đối tác bán hàng.',
          data: {
            surveyId: survey.id,
            status: SurveyResponseStatus.pending,
          },
          expiresAt: survey.endDate,
        })),
        skipDuplicates: true,
      });
    }
  }

  if (!newSurveyResponseIds.length && !newVendorIds.length) {
    return [];
  }

  const notificationFilter: Prisma.NotificationWhereInput =
    newSurveyResponseIds.length && newVendorIds.length
      ? {
          surveyId: survey.id,
          OR: [
            { surveyResponseId: { in: newSurveyResponseIds } },
            { vendorId: { in: newVendorIds } },
          ],
        }
      : newSurveyResponseIds.length
        ? {
            surveyId: survey.id,
            surveyResponseId: { in: newSurveyResponseIds },
          }
        : {
            surveyId: survey.id,
            vendorId: { in: newVendorIds },
          };

  return tx.notification.findMany({
    where: notificationFilter,
    select: {
      id: true,
      clientId: true,
      vendorId: true,
      title: true,
      content: true,
      surveyId: true,
      surveyResponseId: true,
      createdAt: true,
    },
  });
}

export async function deliverSurveysForOrder(
  tx: Prisma.TransactionClient,
  orderId: string,
  triggerType: SurveyTriggerType,
): Promise<NotificationPayload[]> {
  const order = await tx.order.findUniqueOrThrow({
    where: { id: orderId },
    select: {
      clientId: true,
      status: true,
      details: {
        select: {
          productVariant: {
            select: {
              productColor: {
                select: { product: { select: { vendorId: true } } },
              },
            },
          },
        },
      },
    },
  });
  const vendorIds = new Set(
    order.details.flatMap((detail) => {
      const id = detail.productVariant.productColor.product.vendorId;
      return id ? [id] : [];
    }),
  );
  const surveys = await tx.survey.findMany({
    where: {
      ...availableSurveyWhere(),
      triggerType,
      OR: [{ adminId: { not: null } }, { vendorId: { in: [...vendorIds] } }],
    },
    select: {
      id: true,
      adminId: true,
      vendorId: true,
      audienceType: true,
      title: true,
      description: true,
      endDate: true,
    },
  });
  const eligible = surveys.filter((survey) => {
    if (survey.adminId) {
      return (
        survey.audienceType === SurveyAudienceType.all_users ||
        survey.audienceType === SurveyAudienceType.all_system
      );
    }
    if (!survey.vendorId || !vendorIds.has(survey.vendorId)) return false;
    if (survey.audienceType === SurveyAudienceType.vendor_completed_buyers) {
      return order.status === OrderStatus.completed;
    }
    return survey.audienceType === SurveyAudienceType.vendor_buyers;
  });
  const notifications: NotificationPayload[] = [];
  for (const survey of eligible) {
    notifications.push(
      ...(await createSurveyResponses(tx, survey, [
        { clientId: order.clientId, orderId },
      ])),
    );
  }
  return notifications;
}

export function emitSurveyNotifications(
  realtime: RealtimeService | undefined,
  notifications: NotificationPayload[],
) {
  for (const notification of notifications) {
    const targetUserId = notification.clientId || notification.vendorId;
    if (!targetUserId) continue;
    realtime?.emitToUser(targetUserId, 'notification:created', {
      id: notification.id,
      type: NotificationType.survey_invitation,
      title: notification.title,
      content: notification.content,
      surveyId: notification.surveyId,
      responseId: notification.surveyResponseId ?? notification.id,
      createdAt: notification.createdAt,
    });
  }
}
