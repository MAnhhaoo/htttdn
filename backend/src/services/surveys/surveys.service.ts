import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '../../errors/http.error';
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
import { getSurveyResults } from './surveys-results.helper';

// Service quản lý hệ thống khảo sát ý kiến (mẫu khảo sát, CRUD, phát hành, hộp thư trả lời và thống kê kết quả)
export class SurveysService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime?: RealtimeService,
  ) {}

  // Lấy bộ câu hỏi mẫu có sẵn theo đối tượng mục tiêu (vendor, shop hoặc khách hàng)
  getTemplates(target?: string) {
    if (target === 'vendor') {
      // Trả về danh sách chủ đề và mẫu khảo sát dành cho đối tác vendor
      return {
        topics: VENDOR_TEMPLATES.map((t) => t.topic),
        templates: VENDOR_TEMPLATES,
      };
    }
    if (target === 'shop') {
      // Trả về danh sách chủ đề và mẫu khảo sát do shop tạo gửi khách mua hàng
      return {
        topics: SHOP_TEMPLATES.map((t) => t.topic),
        templates: SHOP_TEMPLATES,
      };
    }
    // Trả về danh sách chủ đề và mẫu khảo sát mặc định dành cho khách hàng
    return {
      topics: CLIENT_TEMPLATES.map((t) => t.topic),
      templates: CLIENT_TEMPLATES,
    };
  }

  // Tạo mới một biểu mẫu khảo sát (nháp hoặc kích hoạt phát hành ngay và gửi thông báo tới người nhận)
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
    // Kiểm tra tính hợp lệ của đối tượng nhận, kiểu kích hoạt và khoảng ngày áp dụng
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

    // Nếu tạo ở trạng thái active với kiểu phát hành thủ công thì gửi ngay đến toàn bộ người nhận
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

    // Trả về bản ghi khảo sát vừa tạo kèm danh sách câu hỏi và lựa chọn
    return created;
  }

  // Lấy danh sách khảo sát do chính người dùng hiện tại (admin hoặc vendor) tạo
  listMine(user: UserInfo, query: GetSurveysQueryDto) {
    const where =
      user.role === 'vendor'
        ? { vendorId: user.userID }
        : { adminId: user.userID };
    // Trả về danh sách khảo sát phân trang thuộc về người dùng
    return this.listManagement(where, query);
  }

  // Lấy toàn bộ danh sách khảo sát trên hệ thống (dành cho admin)
  listAll(query: GetSurveysQueryDto) {
    // Trả về danh sách toàn bộ khảo sát có phân trang
    return this.listManagement({}, query);
  }

  // Lấy chi tiết quản trị của một khảo sát kèm câu hỏi và kiểm tra quyền truy cập
  async getManagementDetail(id: string, user: UserInfo) {
    const survey = await this.getSurveyForManagement(id);
    assertOwnerOrAdmin(survey, user);
    // Trả về thông tin đầy đủ của khảo sát
    return survey;
  }

  // Cập nhật nội dung và bộ câu hỏi của một khảo sát đang ở trạng thái nháp (draft)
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

    // Thực hiện thay thế câu hỏi cũ (xóa mềm + dời vị trí âm tránh trùng unique) và lưu câu hỏi mới trong transaction
    // Trả về bản ghi khảo sát sau khi đã cập nhật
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

  // Đổi trạng thái khảo sát (kích hoạt phát hành gửi người nhận, tạm đóng hoặc kết thúc)
  async changeStatus(id: string, status: SurveyStatus, user: UserInfo) {
    const survey = await this.getSurveyForManagement(id);
    assertOwnerOrAdmin(survey, user);
    // Nếu trạng thái mới giống hiện tại thì trả về luôn khảo sát hiện có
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
      // Trả về khảo sát đã phát hành kèm số lượng lời mời khảo sát vừa gửi (deliveredCount)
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
    // Trả về khảo sát với trạng thái mới đã cập nhật
    return this.prisma.extended.survey.update({
      where: { id },
      data: { status },
      include: managementSurveyInclude(),
    });
  }

  // Gia hạn ngày kết thúc khảo sát (nếu khảo sát không phải nháp thì tự kích hoạt lại sang active)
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

    // Trả về bản ghi khảo sát sau khi gia hạn ngày kết thúc
    return this.prisma.extended.survey.update({
      where: { id },
      data: { endDate: newEndDate, status: nextStatus },
      include: managementSurveyInclude(),
    });
  }

  // Xóa mềm khảo sát cùng toàn bộ câu hỏi và lựa chọn trả lời trong một transaction
  async remove(id: string, user: UserInfo) {
    const survey = await this.getSurveyForManagement(id);
    assertOwnerOrAdmin(survey, user);
    const now = new Date();
    // Trả về bản ghi khảo sát đã chuyển sang closed và đánh dấu xóa mềm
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

  // Lấy danh sách khảo sát trong hộp thư của người dùng (khách hàng hoặc vendor)
  listInbox(actor: UserInfo | string, query: GetSurveyInboxQueryDto) {
    // Trả về danh sách phiếu khảo sát trong hộp thư có phân trang
    return listSurveyInbox(this.prisma, actor, query);
  }

  // Lấy chi tiết một phiếu khảo sát trong hộp thư để hiển thị biểu mẫu trả lời
  getInboxDetail(responseId: string, actor: UserInfo | string) {
    // Trả về chi tiết phiếu khảo sát kèm bộ câu hỏi và câu trả lời (nếu đã nộp)
    return getSurveyInboxDetail(this.prisma, responseId, actor);
  }

  // Ghi nhận người dùng đã mở phiếu khảo sát (chuyển trạng thái sang opened)
  openResponse(responseId: string, actor: UserInfo | string) {
    // Trả về trạng thái mới nhất của phiếu khảo sát sau khi mở
    return openSurveyResponse(this.prisma, responseId, actor);
  }

  // Nộp câu trả lời cho một phiếu khảo sát theo responseId
  submitResponse(
    responseId: string,
    actor: UserInfo | string,
    dto: SubmitSurveyDto,
  ) {
    // Trả về phiếu khảo sát đã nộp cùng toàn bộ câu trả lời đã lưu
    return submitSurveyResponse(this.prisma, responseId, actor, dto);
  }

  // Bỏ qua một phiếu khảo sát trong hộp thư theo responseId
  skipResponse(responseId: string, actor: UserInfo | string) {
    // Trả về phiếu khảo sát đã cập nhật trạng thái skipped
    return skipSurveyResponse(this.prisma, responseId, actor);
  }

  // Lấy danh sách các khảo sát đang chờ trả lời gắn với một đơn hàng cụ thể của khách hàng
  listPendingForOrder(orderId: string, clientId: string) {
    // Trả về mảng khảo sát chưa hoàn thành của đơn hàng đó
    return listPendingSurveysForOrder(this.prisma, orderId, clientId);
  }

  // Nộp câu trả lời khảo sát theo cặp (surveyId, orderId) của khách hàng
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
    // Trả về kết quả lưu phiếu trả lời khảo sát của đơn hàng
    return this.submitResponse(response.id, clientId, dto);
  }

  // Bỏ qua khảo sát gắn với một đơn hàng theo cặp (surveyId, orderId)
  async skip(surveyId: string, orderId: string, clientId: string) {
    const response = await findOrderSurveyResponse(
      this.prisma,
      surveyId,
      orderId,
      clientId,
    );
    // Trả về kết quả cập nhật trạng thái bỏ qua khảo sát
    return this.skipResponse(response.id, clientId);
  }

  // Xem lại câu trả lời khảo sát mà khách hàng đã nộp cho một đơn hàng
  getMyResponse(surveyId: string, orderId: string, clientId: string) {
    // Trả về chi tiết phiếu trả lời của khách hàng cho khảo sát và đơn hàng tương ứng
    return getMySurveyResponse(this.prisma, surveyId, orderId, clientId);
  }

  // Thống kê và tổng hợp kết quả trả lời của một khảo sát dành cho người tạo hoặc admin
  async getResults(
    id: string,
    user: UserInfo,
    query: GetSurveyResultsQueryDto,
  ) {
    const survey = await this.getSurveyForManagement(id);
    assertOwnerOrAdmin(survey, user);
    // Trả về báo cáo phân tích câu trả lời theo từng câu hỏi và tỷ lệ phản hồi
    return getSurveyResults(this.prisma, survey, query);
  }

  // Tạo tự động các phiếu khảo sát và thông báo trong transaction khi đơn hàng đạt sự kiện kích hoạt
  deliverForOrder(
    tx: Prisma.TransactionClient,
    orderId: string,
    triggerType: SurveyTriggerType,
  ) {
    // Trả về danh sách payload thông báo khảo sát cần phát realtime sau khi commit transaction
    return deliverSurveysForOrder(tx, orderId, triggerType);
  }

  // Phát sự kiện realtime thông báo khảo sát mới tới từng người nhận
  emitNotifications(notifications: NotificationPayload[]) {
    emitSurveyNotifications(this.realtime, notifications);
  }

  // Hàm nội bộ liệt kê khảo sát phân trang cho màn hình quản trị (bổ sung đếm số phản hồi từ vendor)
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
    // Với khảo sát dành cho toàn bộ vendor, đếm thêm số vendor đã nộp từ bảng Notification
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
    // Trả về danh sách khảo sát đã phân trang kèm số câu hỏi và số lượt phản hồi
    return formatPaginatedList(list, totalItems, { page, itemPerPage });
  }

  // Hàm nội bộ tìm khảo sát chưa xóa kèm cấu trúc câu hỏi và bộ đếm cho các thao tác quản trị
  private async getSurveyForManagement(id: string) {
    const survey = await this.prisma.extended.survey.findFirst({
      where: { id, deletedAt: null },
      include: managementSurveyInclude(),
    });
    if (!survey) throw new NotFoundException('Khảo sát không tồn tại');
    // Trả về bản ghi khảo sát tìm thấy
    return survey;
  }
}
