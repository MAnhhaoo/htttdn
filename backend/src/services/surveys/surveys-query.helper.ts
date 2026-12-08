import { BadRequestException, ForbiddenException } from '../../errors/http.error';
import {
  Prisma,
  SurveyAudienceType,
  SurveyQuestionType,
  SurveyResponseStatus,
  SurveyScope,
  SurveyStatus,
  SurveyTriggerType,
} from '@prisma/client';

import type { UserInfo } from '../../types/auth.types';
import { PrismaService } from '../../config/database.config';
import type { SurveyQuestionInput } from '../../validators/survey.validator';
import type { SubmitSurveyAnswerInput } from '../../validators/survey.validator';
import type { UpdateSurveyDto } from '../../validators/survey.validator';

export type DatabaseClient = PrismaService | Prisma.TransactionClient;

export type ClientRecipientEntry = {
  clientId: string;
  orderId?: string | null;
  vendorId?: undefined;
};

export type VendorRecipientEntry = {
  vendorId: string;
  clientId?: null;
  orderId?: null;
};

export type RecipientEntry = ClientRecipientEntry | VendorRecipientEntry;

export type SubmissionQuestion = {
  id: string;
  question: string;
  type: SurveyQuestionType;
  required: boolean;
  position: number;
  options: Array<{ id: string; content: string; position: number }>;
};

export type DeliverySurvey = {
  id: string;
  adminId?: string | null;
  vendorId?: string | null;
  scope?: SurveyScope;
  title: string;
  description: string | null;
  audienceType: SurveyAudienceType;
  triggerType?: SurveyTriggerType;
  endDate: Date | null;
};

export type NotificationPayload = {
  id: string;
  clientId: string | null;
  vendorId?: string | null;
  title: string;
  content: string | null;
  surveyId: string | null;
  surveyResponseId: string | null;
  createdAt: Date;
};

export interface VendorStoredAnswer {
  id?: string;
  questionId: string;
  optionId: string | null;
  textAnswer: string | null;
  ratingValue: number | null;
  createdAt?: string;
}

export interface VendorNotificationMeta {
  surveyId?: string | null;
  status?: SurveyResponseStatus;
  openedAt?: string;
  submittedAt?: string;
  skippedAt?: string;
  answers?: VendorStoredAnswer[];
  [key: string]: unknown;
}

export interface PublishableSurveyInput {
  questions: ReadonlyArray<unknown>;
  startDate: Date | null | undefined;
  endDate: Date | null | undefined;
}

export function resolveActor(actor: UserInfo | string): {
  userId: string;
  role: UserInfo['role'];
} {
  if (typeof actor === 'string') {
    return { userId: actor, role: 'client' };
  }
  return { userId: actor.userID, role: actor.role };
}

export function parseVendorNotificationMeta(
  data: Prisma.JsonValue | null | undefined,
): VendorNotificationMeta {
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    return { ...(data as Record<string, unknown>) };
  }
  return {};
}

export function mapVendorNotificationToInboxResponse<TSurvey>(notif: {
  id: string;
  data: Prisma.JsonValue | null;
  createdAt: Date;
  readAt: Date | null;
  expiresAt: Date | null;
  survey: TSurvey;
}) {
  const meta = parseVendorNotificationMeta(notif.data);
  const status = meta.status ?? SurveyResponseStatus.pending;
  return {
    id: notif.id,
    orderId: null,
    status,
    notifiedAt: notif.createdAt,
    openedAt: meta.openedAt ? new Date(meta.openedAt) : (notif.readAt ?? null),
    submittedAt: meta.submittedAt ? new Date(meta.submittedAt) : null,
    skippedAt: meta.skippedAt ? new Date(meta.skippedAt) : null,
    expiresAt: notif.expiresAt,
    createdAt: notif.createdAt,
    answers: Array.isArray(meta.answers) ? meta.answers : [],
    survey: notif.survey,
  };
}

export function availableSurveyWhere(): Prisma.SurveyWhereInput {
  const now = new Date();
  return {
    deletedAt: null,
    status: SurveyStatus.active,
    AND: [
      { OR: [{ startDate: null }, { startDate: { lte: now } }] },
      { OR: [{ endDate: null }, { endDate: { gte: now } }] },
    ],
  };
}

export function responsePromptSelect() {
  return {
    id: true,
    orderId: true,
    status: true,
    notifiedAt: true,
    openedAt: true,
    submittedAt: true,
    skippedAt: true,
    expiresAt: true,
    createdAt: true,
    answers: {
      select: {
        id: true,
        questionId: true,
        optionId: true,
        textAnswer: true,
        ratingValue: true,
      },
    },
    survey: {
      select: {
        id: true,
        title: true,
        description: true,
        imageUrl: true,
        status: true,
        scope: true,
        startDate: true,
        endDate: true,
        admin: { select: { id: true, fullName: true } },
        vendor: { select: { id: true, fullName: true, storeName: true } },
        questions: {
          where: { deletedAt: null },
          orderBy: { position: 'asc' as const },
          select: {
            id: true,
            question: true,
            type: true,
            required: true,
            position: true,
            options: {
              where: { deletedAt: null },
              orderBy: { position: 'asc' as const },
              select: { id: true, content: true, position: true },
            },
          },
        },
      },
    },
  } satisfies Prisma.SurveyResponseSelect;
}

export function managementSurveyInclude() {
  return {
    admin: { select: { id: true, fullName: true } },
    vendor: { select: { id: true, fullName: true } },
    questions: {
      where: { deletedAt: null },
      orderBy: { position: 'asc' as const },
      include: {
        options: {
          where: { deletedAt: null },
          orderBy: { position: 'asc' as const },
        },
      },
    },
    _count: { select: { responses: true } },
  } satisfies Prisma.SurveyInclude;
}

export function toDate(
  value: string | null | undefined,
): Date | null | undefined {
  if (value === null || value === undefined || value === '') return null;
  return new Date(value);
}

export function surveyUpdateData(
  dto: UpdateSurveyDto,
): Prisma.SurveyUpdateInput {
  const data: Prisma.SurveyUpdateInput = {};
  if (dto.title !== undefined) data.title = dto.title;
  if (dto.description !== undefined) data.description = dto.description;
  if (dto.imageUrl !== undefined) data.imageUrl = dto.imageUrl;
  if (dto.audienceType !== undefined) data.audienceType = dto.audienceType;
  if (dto.triggerType !== undefined) data.triggerType = dto.triggerType;
  if (dto.startDate !== undefined) data.startDate = toDate(dto.startDate);
  if (dto.endDate !== undefined) data.endDate = toDate(dto.endDate);
  return data;
}

export function assertDateRange(
  startDate: Date | null | undefined,
  endDate: Date | null | undefined,
) {
  if (startDate && endDate && endDate <= startDate) {
    throw new BadRequestException('Ngày kết thúc phải sau ngày bắt đầu');
  }
}

export function questionCreateData(question: SurveyQuestionInput) {
  return {
    question: question.question,
    type: question.type,
    required: question.required,
    position: question.position,
    options: question.options.length
      ? {
          create: question.options.map((option) => ({
            content: option.content,
            position: option.position,
          })),
        }
      : undefined,
  };
}

export function assertOwnerOrAdmin(
  survey: { adminId?: string | null; vendorId?: string | null },
  user: UserInfo,
) {
  if (user.role === 'admin') return;
  if (user.role === 'vendor' && survey.vendorId === user.userID) return;
  throw new ForbiddenException('Bạn không có quyền quản lý khảo sát này');
}

export function assertPublishable(survey: PublishableSurveyInput) {
  if (!survey.questions.length) {
    throw new BadRequestException('Khảo sát phải có ít nhất một câu hỏi');
  }
  assertDateRange(survey.startDate, survey.endDate);
  if (survey.endDate && survey.endDate <= new Date()) {
    throw new BadRequestException('Ngày kết thúc khảo sát đã qua');
  }
}

export function assertDeliveryRules(
  audienceType: SurveyAudienceType,
  triggerType: SurveyTriggerType,
  role: UserInfo['role'],
) {
  if (role === 'vendor') {
    if (
      audienceType !== SurveyAudienceType.vendor_buyers &&
      audienceType !== SurveyAudienceType.vendor_completed_buyers
    ) {
      throw new ForbiddenException(
        'Vendor chỉ được gửi khảo sát cho khách đã mua sản phẩm của mình',
      );
    }
    if (
      triggerType === SurveyTriggerType.after_checkout &&
      audienceType === SurveyAudienceType.vendor_completed_buyers
    ) {
      throw new BadRequestException(
        'Khách giao thành công phải dùng after_order_completed hoặc manual',
      );
    }
    return;
  }
  if (
    audienceType !== SurveyAudienceType.all_users &&
    audienceType !== SurveyAudienceType.all_vendors &&
    audienceType !== SurveyAudienceType.all_system
  ) {
    throw new BadRequestException('Nhóm người nhận không hợp lệ với admin');
  }
  if (
    audienceType === SurveyAudienceType.all_vendors &&
    triggerType !== SurveyTriggerType.manual
  ) {
    throw new BadRequestException(
      'Khảo sát gửi vendor chỉ hỗ trợ trigger manual',
    );
  }
}

export function assertResponseAvailable(response: {
  status: SurveyResponseStatus;
  expiresAt: Date | null;
  survey: {
    status: SurveyStatus;
    startDate: Date | null;
    endDate: Date | null;
  };
}) {
  if (response.status !== SurveyResponseStatus.pending) {
    throw new BadRequestException('Khảo sát này đã được trả lời trước đó');
  }
  if (response.survey.status !== SurveyStatus.active) {
    throw new BadRequestException('Khảo sát hiện không hoạt động hoặc đã đóng');
  }
  const now = new Date();
  if (response.survey.startDate && response.survey.startDate > now) {
    throw new BadRequestException('Khảo sát chưa đến ngày bắt đầu');
  }
  if (response.survey.endDate && response.survey.endDate < now) {
    throw new BadRequestException('Khảo sát đã kết thúc thời hạn tiếp nhận');
  }
  if (response.expiresAt && response.expiresAt < now) {
    throw new BadRequestException('Lời mời khảo sát này đã hết hạn');
  }
}

export function buildAnswerRows(
  questions: SubmissionQuestion[],
  submittedAnswers: SubmitSurveyAnswerInput[],
) {
  const questionsById = new Map(
    questions.map((question) => [question.id, question]),
  );
  const answersByQuestionId = new Map(
    submittedAnswers.map((answer) => [answer.questionId, answer]),
  );
  for (const answer of submittedAnswers) {
    if (!questionsById.has(answer.questionId)) {
      throw new BadRequestException(
        'Câu trả lời chứa câu hỏi không thuộc khảo sát',
      );
    }
  }
  const missing = questions.find(
    (question) => question.required && !answersByQuestionId.has(question.id),
  );
  if (missing) {
    throw new BadRequestException(`Câu hỏi "${missing.question}" là bắt buộc`);
  }
  const rows: Array<{
    questionId: string;
    optionId?: string;
    textAnswer?: string;
    ratingValue?: number;
  }> = [];
  for (const question of questions) {
    const answer = answersByQuestionId.get(question.id);
    if (!answer) continue;
    if (question.type === SurveyQuestionType.text) {
      if (answer.textAnswer === undefined) {
        throw new BadRequestException(
          `Câu hỏi "${question.question}" yêu cầu câu trả lời văn bản`,
        );
      }
      rows.push({ questionId: question.id, textAnswer: answer.textAnswer });
      continue;
    }
    if (question.type === SurveyQuestionType.rating) {
      if (answer.ratingValue === undefined) {
        throw new BadRequestException(
          `Câu hỏi "${question.question}" yêu cầu điểm đánh giá`,
        );
      }
      rows.push({ questionId: question.id, ratingValue: answer.ratingValue });
      continue;
    }
    if (!answer.optionIds?.length) {
      throw new BadRequestException(
        `Câu hỏi "${question.question}" yêu cầu chọn phương án`,
      );
    }
    if (
      question.type === SurveyQuestionType.single_choice &&
      answer.optionIds.length !== 1
    ) {
      throw new BadRequestException(
        `Câu hỏi "${question.question}" chỉ được chọn một phương án`,
      );
    }
    const validOptionIds = new Set(question.options.map((option) => option.id));
    if (answer.optionIds.some((id) => !validOptionIds.has(id))) {
      throw new BadRequestException(
        `Câu hỏi "${question.question}" chứa phương án không hợp lệ`,
      );
    }
    rows.push(
      ...answer.optionIds.map((optionId) => ({
        questionId: question.id,
        optionId,
      })),
    );
  }
  return rows;
}
