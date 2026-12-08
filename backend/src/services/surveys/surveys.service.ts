import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '../../errors/http.error';
import {
  Prisma,
  SurveyAudienceType,
  SurveyResponseStatus,
  SurveyScope,
  SurveyStatus,
  SurveyTriggerType,
} from '@prisma/client';

import { RealtimeService } from '../../realtime/realtime.service';
import type { UserInfo } from '../../types/auth.types';
import { PrismaService } from '../../config/database.config';
import {
  formatPaginatedList,
  normalizePagination,
} from '../../utils/pagination.util';
import { CreateSurveyDto } from '../../validators/survey.validator';
import {
  GetSurveyResultsQueryDto,
  GetSurveysQueryDto,
} from '../../validators/survey.validator';
import { SubmitSurveyDto } from '../../validators/survey.validator';
import { GetSurveyInboxQueryDto } from '../../validators/survey.validator';
import { UpdateSurveyDto } from '../../validators/survey.validator';
import {
  CLIENT_TEMPLATES,
  SHOP_TEMPLATES,
  VENDOR_TEMPLATES,
} from './survey-templates.data';
import {
  createSurveyResponses,
  deliverSurveysForOrder,
  emitSurveyNotifications,
  resolveManualRecipientIds,
} from './surveys-delivery.helper';
import {
  findOrderSurveyResponse,
  getMySurveyResponse,
  getSurveyInboxDetail,
  listPendingSurveysForOrder,
  listSurveyInbox,
  openSurveyResponse,
  skipSurveyResponse,
  submitSurveyResponse,
} from './surveys-inbox.helper';
import {
  assertDateRange,
  assertDeliveryRules,
  assertOwnerOrAdmin,
  assertPublishable,
  managementSurveyInclude,
  type NotificationPayload,
  questionCreateData,
  surveyUpdateData,
  toDate,
} from './surveys-query.helper';
import { getSurveyResults } from './surveys-results.helper';export class SurveysService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime?: RealtimeService,
  ) {}

  getTemplates(target?: string) {
    if (target === 'vendor') {
      return {
        topics: VENDOR_TEMPLATES.map((t) => t.topic),
        templates: VENDOR_TEMPLATES,
      };
    }
    if (target === 'shop') {
      return {
        topics: SHOP_TEMPLATES.map((t) => t.topic),
        templates: SHOP_TEMPLATES,
      };
    }
    return {
      topics: CLIENT_TEMPLATES.map((t) => t.topic),
      templates: CLIENT_TEMPLATES,
    };
  }

  async create(dto: CreateSurveyDto, user: UserInfo) {
    if (user.role !== 'admin' && user.role !== 'vendor') {
      throw new ForbiddenException('Chỉ admin hoặc vendor được tạo khảo sát');
    }
    const { questions, audienceType, triggerType, scope, status, ...fields } =
      dto;
    const resolvedAudience =
      audienceType ??
      (user.role === 'vendor'
        ? SurveyAudienceType.vendor_buyers
        : SurveyAudienceType.all_users);
    assertDeliveryRules(resolvedAudience, triggerType, user.role);
    const startDate = toDate(fields.startDate);
    const endDate = toDate(fields.endDate);
    assertDateRange(startDate, endDate);

    const resolvedStatus = status ?? SurveyStatus.draft;
    if (resolvedStatus === SurveyStatus.active) {
      assertPublishable({ startDate, endDate, questions });
    }

    const created = await this.prisma.extended.survey.create({
      data: {
        ...fields,
        imageUrl: fields.imageUrl || null,
        startDate,
        endDate,
        audienceType: resolvedAudience,
        triggerType,
        scope:
          user.role === 'vendor'
            ? SurveyScope.vendor
            : (scope ?? SurveyScope.platform),
        status: resolvedStatus,
        adminId: user.role === 'admin' ? user.userID : undefined,
        vendorId: user.role === 'vendor' ? user.userID : undefined,
        questions: {
          create: questions.map((question) => questionCreateData(question)),
        },
      },
      include: managementSurveyInclude(),
    });

    if (
      resolvedStatus === SurveyStatus.active &&
      triggerType === SurveyTriggerType.manual
    ) {
      const notifications = await this.prisma.extendedTransaction(
        async (tx) => {
          const recipients = await resolveManualRecipientIds(tx, created);
          return createSurveyResponses(tx, created, recipients);
        },
      );
      this.emitNotifications(notifications);
    }

    return created;
  }

  listMine(user: UserInfo, query: GetSurveysQueryDto) {
    const where =
      user.role === 'vendor'
        ? { vendorId: user.userID }
        : { adminId: user.userID };
    return this.listManagement(where, query);
  }

  listAll(query: GetSurveysQueryDto) {
    return this.listManagement({}, query);
  }

  async getManagementDetail(id: string, user: UserInfo) {
    const survey = await this.getSurveyForManagement(id);
    assertOwnerOrAdmin(survey, user);
    return survey;
  }

  async update(id: string, dto: UpdateSurveyDto, user: UserInfo) {
    const current = await this.getSurveyForManagement(id);
    assertOwnerOrAdmin(current, user);
    if (current.status !== SurveyStatus.draft) {
      throw new BadRequestException(
        'Chỉ được sửa khảo sát đang ở trạng thái nháp',
      );
    }
    if (dto.questions && current._count.responses > 0) {
      throw new ConflictException(
        'Không thể thay câu hỏi khi khảo sát đã có người tham gia',
      );
    }
    const audienceType = dto.audienceType ?? current.audienceType;
    const triggerType = dto.triggerType ?? current.triggerType;
    assertDeliveryRules(audienceType, triggerType, user.role);
    const startDate =
      dto.startDate === undefined ? current.startDate : toDate(dto.startDate);
    const endDate =
      dto.endDate === undefined ? current.endDate : toDate(dto.endDate);
    assertDateRange(startDate, endDate);
    const data = surveyUpdateData(dto);

    return this.prisma.extendedTransaction(async (tx) => {
      if (dto.questions) {
        const now = new Date();
        const oldQuestions = await tx.surveyQuestion.findMany({
          where: { surveyId: id, deletedAt: null },
          select: { id: true },
        });
        if (oldQuestions.length > 0) {
          await tx.surveyOption.updateMany({
            where: {
              questionId: { in: oldQuestions.map((q) => q.id) },
              deletedAt: null,
            },
            data: { deletedAt: now },
          });
          const minPosAgg = await tx.surveyQuestion.aggregate({
            where: { surveyId: id },
            _min: { position: true },
          });
          const baseNeg = Math.min(0, minPosAgg?._min?.position ?? 0) - 1;
          for (let i = 0; i < oldQuestions.length; i += 1) {
            await tx.surveyQuestion.update({
              where: { id: oldQuestions[i].id },
              data: { deletedAt: now, position: baseNeg - i },
            });
          }
        }
        data.questions = {
          create: dto.questions.map((question) => questionCreateData(question)),
        };
      }
      return tx.survey.update({
        where: { id },
        data,
        include: managementSurveyInclude(),
      });
    });
  }

  async changeStatus(id: string, status: SurveyStatus, user: UserInfo) {
    const survey = await this.getSurveyForManagement(id);
    assertOwnerOrAdmin(survey, user);
    if (survey.status === status) return survey;
    if (status === SurveyStatus.active) {
      assertPublishable(survey);
      const result = await this.prisma.extendedTransaction(async (tx) => {
        const activeSurvey = await tx.survey.update({
          where: { id },
          data: { status: SurveyStatus.active },
          include: {
            admin: { select: { id: true, fullName: true } },
            vendor: { select: { id: true, fullName: true, storeName: true } },
          },
        });
        const recipients = await resolveManualRecipientIds(tx, activeSurvey);
        const notifications =
          activeSurvey.triggerType === SurveyTriggerType.manual
            ? await createSurveyResponses(tx, activeSurvey, recipients)
            : [];
        return { activeSurvey, notifications };
      });
      this.emitNotifications(result.notifications);
      return {
        ...result.activeSurvey,
        deliveredCount: result.notifications.length,
      };
    }
    if (
      status === SurveyStatus.closed &&
      survey.status === SurveyStatus.draft
    ) {
      throw new BadRequestException('Khảo sát nháp chưa thể đóng');
    }
    return this.prisma.extended.survey.update({
      where: { id },
      data: { status },
      include: managementSurveyInclude(),
    });
  }

  async extend(id: string, newEndDateStr: string, user: UserInfo) {
    const survey = await this.getSurveyForManagement(id);
    assertOwnerOrAdmin(survey, user);

    const newEndDate = new Date(newEndDateStr);
    if (isNaN(newEndDate.getTime()) || newEndDate <= new Date()) {
      throw new BadRequestException('Thời hạn mới phải ở thời điểm tương lai');
    }
    if (survey.startDate && newEndDate <= new Date(survey.startDate)) {
      throw new BadRequestException('Ngày kết thúc phải sau ngày bắt đầu');
    }

    const nextStatus =
      survey.status === SurveyStatus.draft
        ? SurveyStatus.draft
        : SurveyStatus.active;

    return this.prisma.extended.survey.update({
      where: { id },
      data: { endDate: newEndDate, status: nextStatus },
      include: managementSurveyInclude(),
    });
  }

  async remove(id: string, user: UserInfo) {
    const survey = await this.getSurveyForManagement(id);
    assertOwnerOrAdmin(survey, user);
    const now = new Date();
    return this.prisma.extendedTransaction(async (tx) => {
      await tx.surveyOption.updateMany({
        where: { question: { surveyId: id }, deletedAt: null },
        data: { deletedAt: now },
      });
      await tx.surveyQuestion.updateMany({
        where: { surveyId: id, deletedAt: null },
        data: { deletedAt: now },
      });
      return tx.survey.update({
        where: { id },
        data: { status: SurveyStatus.closed, deletedAt: now },
      });
    });
  }

  listInbox(actor: UserInfo | string, query: GetSurveyInboxQueryDto) {
    return listSurveyInbox(this.prisma, actor, query);
  }

  getInboxDetail(responseId: string, actor: UserInfo | string) {
    return getSurveyInboxDetail(this.prisma, responseId, actor);
  }

  openResponse(responseId: string, actor: UserInfo | string) {
    return openSurveyResponse(this.prisma, responseId, actor);
  }

  submitResponse(
    responseId: string,
    actor: UserInfo | string,
    dto: SubmitSurveyDto,
  ) {
    return submitSurveyResponse(this.prisma, responseId, actor, dto);
  }

  skipResponse(responseId: string, actor: UserInfo | string) {
    return skipSurveyResponse(this.prisma, responseId, actor);
  }

  listPendingForOrder(orderId: string, clientId: string) {
    return listPendingSurveysForOrder(this.prisma, orderId, clientId);
  }

  async submit(
    surveyId: string,
    orderId: string,
    clientId: string,
    dto: SubmitSurveyDto,
  ) {
    const response = await findOrderSurveyResponse(
      this.prisma,
      surveyId,
      orderId,
      clientId,
    );
    return this.submitResponse(response.id, clientId, dto);
  }

  async skip(surveyId: string, orderId: string, clientId: string) {
    const response = await findOrderSurveyResponse(
      this.prisma,
      surveyId,
      orderId,
      clientId,
    );
    return this.skipResponse(response.id, clientId);
  }

  getMyResponse(surveyId: string, orderId: string, clientId: string) {
    return getMySurveyResponse(this.prisma, surveyId, orderId, clientId);
  }

  async getResults(
    id: string,
    user: UserInfo,
    query: GetSurveyResultsQueryDto,
  ) {
    const survey = await this.getSurveyForManagement(id);
    assertOwnerOrAdmin(survey, user);
    return getSurveyResults(this.prisma, survey, query);
  }

  deliverForOrder(
    tx: Prisma.TransactionClient,
    orderId: string,
    triggerType: SurveyTriggerType,
  ) {
    return deliverSurveysForOrder(tx, orderId, triggerType);
  }

  emitNotifications(notifications: NotificationPayload[]) {
    emitSurveyNotifications(this.realtime, notifications);
  }

  private async listManagement(
    baseWhere: Prisma.SurveyWhereInput,
    query: GetSurveysQueryDto,
  ) {
    const { search, status } = query;
    const { page, itemPerPage, skip } = normalizePagination({
      page: query.page,
      itemPerPage: query.itemPerPage,
    });
    const where: Prisma.SurveyWhereInput = {
      ...baseWhere,
      deletedAt: null,
      ...(status ? { status } : {}),
      ...(search
        ? {
            OR: [
              { title: { contains: search, mode: 'insensitive' } },
              { description: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [totalItems, list] = await Promise.all([
      this.prisma.extended.survey.count({ where }),
      this.prisma.extended.survey.findMany({
        where,
        skip,
        take: itemPerPage,
        include: {
          admin: { select: { id: true, fullName: true } },
          vendor: { select: { id: true, fullName: true } },
          _count: {
            select: {
              questions: { where: { deletedAt: null } },
              responses: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    const vendorSurveyIds = list
      .filter((s) => s.audienceType === SurveyAudienceType.all_vendors)
      .map((s) => s.id);
    if (vendorSurveyIds.length && this.prisma.extended.$queryRaw) {
      const submittedRows = await this.prisma.extended.$queryRaw<
        Array<{ surveyId: string; cnt: number }>
      >(Prisma.sql`
        SELECT "surveyId", COUNT(*)::int AS cnt
        FROM "Notification"
        WHERE "surveyId" IN (${Prisma.join(vendorSurveyIds.map((sid) => Prisma.sql`${sid}::uuid`))})
          AND "vendorId" IS NOT NULL
          AND data->>'status' = ${SurveyResponseStatus.submitted}
        GROUP BY "surveyId"
      `);
      const submittedBySurvey = new Map<string, number>(
        submittedRows.map((row) => [row.surveyId, Number(row.cnt) || 0]),
      );
      for (const s of list) {
        if (s.audienceType === SurveyAudienceType.all_vendors) {
          s._count.responses = submittedBySurvey.get(s.id) ?? 0;
        }
      }
    }
    return formatPaginatedList(list, totalItems, { page, itemPerPage });
  }

  private async getSurveyForManagement(id: string) {
    const survey = await this.prisma.extended.survey.findFirst({
      where: { id, deletedAt: null },
      include: managementSurveyInclude(),
    });
    if (!survey) throw new NotFoundException('Khảo sát không tồn tại');
    return survey;
  }
}
