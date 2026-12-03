import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { NotificationType, Prisma, SurveyResponseStatus } from '@prisma/client';

import type { UserInfo } from 'src/common/decorators/user.decorator';
import { PrismaService } from 'src/common/prisma/prisma.service';
import {
  formatPaginatedList,
  normalizePagination,
} from 'src/common/utils/paginaton-util/pagintion-util.service';
import type { SubmitSurveyDto } from './dto/submit-survey.dto';
import type { GetSurveyInboxQueryDto } from './dto/survey-campaign.dto';
import {
  assertResponseAvailable,
  availableSurveyWhere,
  buildAnswerRows,
  mapVendorNotificationToInboxResponse,
  parseVendorNotificationMeta,
  resolveActor,
  responsePromptSelect,
} from './surveys-query.helper';

async function getClientResponse(
  prisma: PrismaService,
  id: string,
  clientId: string,
) {
  const response = await prisma.extended.surveyResponse.findFirst({
    where: { id, clientId },
    select: responsePromptSelect(),
  });
  if (!response) throw new NotFoundException('Khảo sát không tồn tại');
  return response;
}

export async function listSurveyInbox(
  prisma: PrismaService,
  actor: UserInfo | string,
  query: GetSurveyInboxQueryDto,
) {
  const { userId, role } = resolveActor(actor);
  const { status } = query;
  const { page, itemPerPage, skip } = normalizePagination({
    page: query.page,
    itemPerPage: query.itemPerPage,
  });
  if (role === 'vendor') {
    const allNotifs = await prisma.extended.notification.findMany({
      where: {
        vendorId: userId,
        type: NotificationType.survey_invitation,
        survey: { deletedAt: null },
      },
      include: {
        survey: { select: responsePromptSelect().survey.select },
      },
      orderBy: { createdAt: 'desc' },
    });
    const mapped = allNotifs
      .map((n) => mapVendorNotificationToInboxResponse(n))
      .filter((item) => (!status ? true : item.status === status));
    const paged = mapped.slice(skip, skip + itemPerPage);
    return formatPaginatedList(paged, mapped.length, { page, itemPerPage });
  }
  const where: Prisma.SurveyResponseWhereInput = {
    clientId: userId,
    ...(status ? { status } : {}),
    survey: { deletedAt: null },
  };
  const [totalItems, list] = await Promise.all([
    prisma.extended.surveyResponse.count({ where }),
    prisma.extended.surveyResponse.findMany({
      where,
      skip,
      take: itemPerPage,
      select: responsePromptSelect(),
      orderBy: { createdAt: 'desc' },
    }),
  ]);
  return formatPaginatedList(list, totalItems, { page, itemPerPage });
}

export async function getSurveyInboxDetail(
  prisma: PrismaService,
  responseId: string,
  actor: UserInfo | string,
) {
  const { userId, role } = resolveActor(actor);
  if (role === 'vendor') {
    const notif = await prisma.extended.notification.findFirst({
      where: {
        id: responseId,
        vendorId: userId,
        type: NotificationType.survey_invitation,
        survey: { deletedAt: null },
      },
      include: {
        survey: { select: responsePromptSelect().survey.select },
      },
    });
    if (!notif) throw new NotFoundException('Khảo sát không tồn tại');
    return mapVendorNotificationToInboxResponse(notif);
  }
  return getClientResponse(prisma, responseId, userId);
}

export async function openSurveyResponse(
  prisma: PrismaService,
  responseId: string,
  actor: UserInfo | string,
) {
  const { userId, role } = resolveActor(actor);
  if (role === 'vendor') {
    const notif = await prisma.extended.notification.findFirst({
      where: {
        id: responseId,
        vendorId: userId,
        type: NotificationType.survey_invitation,
        survey: { deletedAt: null },
      },
      include: {
        survey: { select: responsePromptSelect().survey.select },
      },
    });
    if (!notif) throw new NotFoundException('Khảo sát không tồn tại');
    const meta = parseVendorNotificationMeta(notif.data);
    if (!meta.openedAt) {
      const now = new Date();
      const nextData: Prisma.InputJsonObject = {
        ...(meta as Prisma.InputJsonObject),
        openedAt: now.toISOString(),
        status: meta.status || SurveyResponseStatus.pending,
      };
      const updatedNotif = await prisma.extended.notification.update({
        where: { id: responseId },
        data: {
          isRead: true,
          readAt: notif.readAt ?? now,
          data: nextData,
        },
        include: {
          survey: { select: responsePromptSelect().survey.select },
        },
      });
      return mapVendorNotificationToInboxResponse(updatedNotif);
    }
    return mapVendorNotificationToInboxResponse(notif);
  }

  const response = await getClientResponse(prisma, responseId, userId);
  if (!response.openedAt) {
    const now = new Date();
    await Promise.all([
      prisma.extended.surveyResponse.updateMany({
        where: { id: responseId, clientId: userId, openedAt: null },
        data: { openedAt: now },
      }),
      prisma.extended.notification.updateMany({
        where: { surveyResponseId: responseId, clientId: userId },
        data: { isRead: true, readAt: now },
      }),
    ]);
    return getClientResponse(prisma, responseId, userId);
  }
  return response;
}

export async function submitSurveyResponse(
  prisma: PrismaService,
  responseId: string,
  actor: UserInfo | string,
  dto: SubmitSurveyDto,
) {
  const { userId, role } = resolveActor(actor);
  if (role === 'vendor') {
    return submitVendorNotificationResponse(prisma, responseId, userId, dto);
  }
  try {
    return await prisma.extendedTransaction(async (tx) => {
      const response = await tx.surveyResponse.findFirst({
        where: { id: responseId, clientId: userId },
        include: {
          survey: {
            include: {
              questions: {
                where: { deletedAt: null },
                orderBy: { position: 'asc' },
                include: {
                  options: {
                    where: { deletedAt: null },
                    orderBy: { position: 'asc' },
                  },
                },
              },
            },
          },
          answers: { select: { id: true }, take: 1 },
        },
      });
      if (!response) throw new NotFoundException('Khảo sát không tồn tại');
      assertResponseAvailable(response);
      if (response.answers.length) {
        throw new ConflictException('Khảo sát đã được trả lời');
      }
      const answers = buildAnswerRows(response.survey.questions, dto.answers);
      const now = new Date();
      const updated = await tx.surveyResponse.update({
        where: { id: responseId },
        data: {
          status: SurveyResponseStatus.submitted,
          submittedAt: now,
          answers: { createMany: { data: answers } },
        },
        include: {
          answers: {
            include: { question: true, option: true },
            orderBy: { createdAt: 'asc' },
          },
        },
      });
      await tx.notification.updateMany({
        where: { surveyResponseId: responseId, clientId: userId },
        data: { isRead: true, readAt: now },
      });
      return updated;
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException('Khảo sát đã được trả lời');
    }
    throw error;
  }
}

async function submitVendorNotificationResponse(
  prisma: PrismaService,
  responseId: string,
  userId: string,
  dto: SubmitSurveyDto,
) {
  const notif = await prisma.extended.notification.findFirst({
    where: {
      id: responseId,
      vendorId: userId,
      type: NotificationType.survey_invitation,
      survey: { deletedAt: null },
    },
    include: {
      survey: {
        include: {
          admin: { select: { id: true, fullName: true } },
          vendor: { select: { id: true, fullName: true, storeName: true } },
          questions: {
            where: { deletedAt: null },
            orderBy: { position: 'asc' },
            include: {
              options: {
                where: { deletedAt: null },
                orderBy: { position: 'asc' },
              },
            },
          },
        },
      },
    },
  });
  if (!notif || !notif.survey) {
    throw new NotFoundException('Khảo sát không tồn tại');
  }
  const meta = parseVendorNotificationMeta(notif.data);
  const currentStatus = meta.status ?? SurveyResponseStatus.pending;
  if (
    currentStatus === SurveyResponseStatus.submitted ||
    (Array.isArray(meta.answers) && meta.answers.length > 0)
  ) {
    throw new ConflictException('Khảo sát đã được trả lời');
  }
  assertResponseAvailable({
    status: currentStatus,
    expiresAt: notif.expiresAt,
    survey: notif.survey,
  });
  const answerRows = buildAnswerRows(notif.survey.questions, dto.answers);
  const now = new Date();
  const storedAnswers = answerRows.map((row, idx) => ({
    id: `${responseId}-ans-${idx + 1}`,
    questionId: row.questionId,
    optionId: row.optionId ?? null,
    textAnswer: row.textAnswer ?? null,
    ratingValue: row.ratingValue ?? null,
    createdAt: now.toISOString(),
  }));
  const nextMeta: Prisma.InputJsonObject = {
    ...(meta as Prisma.InputJsonObject),
    surveyId: notif.surveyId,
    status: SurveyResponseStatus.submitted,
    openedAt: meta.openedAt || now.toISOString(),
    submittedAt: now.toISOString(),
    answers: storedAnswers,
  };
  const updatedNotif = await prisma.extended.notification.update({
    where: { id: responseId },
    data: {
      isRead: true,
      readAt: notif.readAt ?? now,
      data: nextMeta,
    },
    include: {
      survey: { select: responsePromptSelect().survey.select },
    },
  });
  return mapVendorNotificationToInboxResponse(updatedNotif);
}

export async function skipSurveyResponse(
  prisma: PrismaService,
  responseId: string,
  actor: UserInfo | string,
) {
  const { userId, role } = resolveActor(actor);
  if (role === 'vendor') {
    const notif = await prisma.extended.notification.findFirst({
      where: {
        id: responseId,
        vendorId: userId,
        type: NotificationType.survey_invitation,
        survey: { deletedAt: null },
      },
      include: {
        survey: { select: responsePromptSelect().survey.select },
      },
    });
    if (!notif || !notif.survey) {
      throw new NotFoundException('Khảo sát không tồn tại');
    }
    const meta = parseVendorNotificationMeta(notif.data);
    const currentStatus = meta.status ?? SurveyResponseStatus.pending;
    assertResponseAvailable({
      status: currentStatus,
      expiresAt: notif.expiresAt,
      survey: notif.survey,
    });
    const now = new Date();
    const updatedNotif = await prisma.extended.notification.update({
      where: { id: responseId },
      data: {
        isRead: true,
        readAt: notif.readAt ?? now,
        data: {
          ...(meta as Prisma.InputJsonObject),
          status: SurveyResponseStatus.skipped,
          skippedAt: now.toISOString(),
        },
      },
      include: {
        survey: { select: responsePromptSelect().survey.select },
      },
    });
    return mapVendorNotificationToInboxResponse(updatedNotif);
  }
  const response = await getClientResponse(prisma, responseId, userId);
  assertResponseAvailable(response);
  const now = new Date();
  return prisma.extendedTransaction(async (tx) => {
    const updated = await tx.surveyResponse.update({
      where: { id: responseId },
      data: { status: SurveyResponseStatus.skipped, skippedAt: now },
    });
    await tx.notification.updateMany({
      where: { surveyResponseId: responseId, clientId: userId },
      data: { isRead: true, readAt: now },
    });
    return updated;
  });
}

export async function listPendingSurveysForOrder(
  prisma: PrismaService,
  orderId: string,
  clientId: string,
) {
  const order = await prisma.extended.order.findFirst({
    where: { id: orderId, clientId },
    select: { id: true },
  });
  if (!order) throw new NotFoundException('Đơn hàng không tồn tại');
  return prisma.extended.surveyResponse.findMany({
    where: {
      orderId,
      clientId,
      status: SurveyResponseStatus.pending,
      survey: availableSurveyWhere(),
    },
    select: responsePromptSelect(),
    orderBy: { createdAt: 'asc' },
  });
}

export async function findOrderSurveyResponse(
  prisma: PrismaService,
  surveyId: string,
  orderId: string,
  clientId: string,
) {
  const response = await prisma.extended.surveyResponse.findFirst({
    where: { surveyId, orderId, clientId },
    orderBy: { createdAt: 'desc' },
    select: { id: true },
  });
  if (!response) {
    throw new BadRequestException('Khảo sát không dành cho đơn hàng này');
  }
  return response;
}

export async function getMySurveyResponse(
  prisma: PrismaService,
  surveyId: string,
  orderId: string,
  clientId: string,
) {
  const response = await prisma.extended.surveyResponse.findFirst({
    where: {
      surveyId,
      orderId,
      clientId,
      status: SurveyResponseStatus.submitted,
    },
    include: {
      survey: { select: { id: true, title: true, status: true } },
      answers: {
        include: {
          question: {
            select: {
              id: true,
              question: true,
              type: true,
              required: true,
              position: true,
            },
          },
          option: { select: { id: true, content: true, position: true } },
        },
        orderBy: { createdAt: 'asc' },
      },
    },
  });
  if (!response) {
    throw new NotFoundException('Bạn chưa trả lời khảo sát này cho đơn hàng');
  }
  const grouped = new Map<
    string,
    {
      question: (typeof response.answers)[number]['question'];
      textAnswer: string | null;
      ratingValue: number | null;
      options: Array<{ id: string; content: string; position: number }>;
    }
  >();
  for (const answer of response.answers) {
    const item = grouped.get(answer.questionId) ?? {
      question: answer.question,
      textAnswer: null,
      ratingValue: null,
      options: [],
    };
    item.textAnswer ??= answer.textAnswer;
    item.ratingValue ??= answer.ratingValue;
    if (answer.option) item.options.push(answer.option);
    grouped.set(answer.questionId, item);
  }
  return {
    id: response.id,
    survey: response.survey,
    submittedAt: response.submittedAt,
    answers: [...grouped.values()].sort(
      (left, right) => left.question.position - right.question.position,
    ),
  };
}
