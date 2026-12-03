import {
  Prisma,
  SurveyAudienceType,
  SurveyQuestionType,
  SurveyResponseStatus,
  SurveyScope,
  SurveyStatus,
  SurveyTriggerType,
} from '@prisma/client';

import { PrismaService } from 'src/common/prisma/prisma.service';
import {
  formatPaginatedList,
  normalizePagination,
} from 'src/common/utils/paginaton-util/pagintion-util.service';
import type { GetSurveyResultsQueryDto } from './dto/get-survey.dto';
import {
  parseVendorNotificationMeta,
  type SubmissionQuestion,
  type VendorStoredAnswer,
} from './surveys-query.helper';

export interface ManagementSurveyForResults {
  id: string;
  title: string;
  status: SurveyStatus;
  scope: SurveyScope;
  audienceType: SurveyAudienceType;
  triggerType: SurveyTriggerType;
  startDate: Date | null;
  endDate: Date | null;
  questions: SubmissionQuestion[];
  _count: { responses: number };
}

type VendorAnswerWithVendor = VendorStoredAnswer & {
  vendor: { id: string; fullName: string; storeName: string | null } | null;
};

function formatSurveyMeta(survey: ManagementSurveyForResults) {
  return {
    id: survey.id,
    title: survey.title,
    status: survey.status,
    scope: survey.scope,
    audienceType: survey.audienceType,
    triggerType: survey.triggerType,
    startDate: survey.startDate,
    endDate: survey.endDate,
  };
}

function buildRatingResult(getCount: (value: number) => number) {
  const distribution = [1, 2, 3, 4, 5].map((value) => ({
    value,
    count: getCount(value),
  }));
  const answeredCount = distribution.reduce((sum, item) => sum + item.count, 0);
  return {
    answeredCount,
    average: answeredCount
      ? distribution.reduce((sum, item) => sum + item.value * item.count, 0) /
        answeredCount
      : 0,
    distribution,
  };
}

export async function buildVendorSurveyResults(
  prisma: PrismaService,
  survey: ManagementSurveyForResults,
  pagination: { page: number; itemPerPage: number; skip: number },
) {
  const { page, itemPerPage, skip } = pagination;
  const notifs = await prisma.extended.notification.findMany({
    where: {
      surveyId: survey.id,
      vendorId: { not: null },
    },
    include: {
      vendor: { select: { id: true, fullName: true, storeName: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  const parsed = notifs.map((n) => {
    const meta = parseVendorNotificationMeta(n.data);
    const status = meta.status ?? SurveyResponseStatus.pending;
    return {
      notif: n,
      status,
      opened: Boolean(
        meta.openedAt || n.isRead || status === SurveyResponseStatus.submitted,
      ),
      answers: Array.isArray(meta.answers) ? meta.answers : [],
    };
  });

  const interactionCounts = Object.fromEntries(
    Object.values(SurveyResponseStatus).map((status) => [
      status,
      parsed.filter((item) => item.status === status).length,
    ]),
  ) as Record<SurveyResponseStatus, number>;

  const invitedCount = parsed.length;
  const openedCount = parsed.filter((item) => item.opened).length;
  const responseCount = interactionCounts[SurveyResponseStatus.submitted];
  const pendingCount = interactionCounts[SurveyResponseStatus.pending];
  const completionRate = invitedCount > 0 ? responseCount / invitedCount : 0;

  const submittedItems = parsed.filter(
    (item) => item.status === SurveyResponseStatus.submitted,
  );

  const questions = survey.questions.map((question) => {
    const base = {
      id: question.id,
      question: question.question,
      type: question.type,
      required: question.required,
      position: question.position,
    };
    const matchingAnswers: VendorAnswerWithVendor[] = submittedItems.flatMap(
      (item) =>
        item.answers
          .filter((a) => a.questionId === question.id)
          .map((a) => ({
            ...a,
            vendor: item.notif.vendor,
          })),
    );
    if (question.type === SurveyQuestionType.text) {
      const textRows = matchingAnswers
        .filter((a) => a.textAnswer !== null && a.textAnswer !== undefined)
        .map((a, idx) => ({
          id: a.id || `${question.id}-txt-${idx}`,
          textAnswer: a.textAnswer,
          createdAt: a.createdAt ? new Date(a.createdAt) : new Date(),
          response: {
            client: {
              id: a.vendor?.id || '',
              fullName:
                a.vendor?.storeName || a.vendor?.fullName || 'Đối tác Vendor',
            },
          },
        }));
      const paged = textRows.slice(skip, skip + itemPerPage);
      return {
        ...base,
        result: formatPaginatedList(paged, textRows.length, {
          page,
          itemPerPage,
        }),
      };
    }
    if (question.type === SurveyQuestionType.rating) {
      return {
        ...base,
        result: buildRatingResult(
          (value) =>
            matchingAnswers.filter((a) => a.ratingValue === value).length,
        ),
      };
    }
    return {
      ...base,
      result: {
        options: question.options.map((option) => {
          const count = matchingAnswers.filter(
            (a) => a.optionId === option.id,
          ).length;
          return {
            ...option,
            count,
            percentage: responseCount ? (count / responseCount) * 100 : 0,
          };
        }),
      },
    };
  });

  return {
    survey: formatSurveyMeta(survey),
    summary: {
      invitedCount,
      openedCount,
      responseCount,
      pendingCount,
      completionRate,
    },
    responseCount,
    interactionCounts,
    responseRate: completionRate * 100,
    questions,
  };
}

export async function getSurveyResults(
  prisma: PrismaService,
  survey: ManagementSurveyForResults,
  query: GetSurveyResultsQueryDto,
) {
  const pagination = normalizePagination({
    page: query.page,
    itemPerPage: query.itemPerPage,
  });

  if (
    survey.audienceType === SurveyAudienceType.all_vendors &&
    typeof prisma.extended.notification?.findMany === 'function'
  ) {
    return buildVendorSurveyResults(prisma, survey, pagination);
  }

  const { page, itemPerPage, skip } = pagination;
  const nonTextQuestionIds = survey.questions
    .filter((q) => q.type !== SurveyQuestionType.text)
    .map((q) => q.id);

  const [interactionGroups, rawOpenedCount, aggregatedAnswerGroups] =
    await Promise.all([
      prisma.extended.surveyResponse.groupBy({
        by: ['status'],
        where: { surveyId: survey.id },
        _count: { _all: true },
      }),
      typeof prisma.extended.surveyResponse.count === 'function'
        ? prisma.extended.surveyResponse.count({
            where: {
              surveyId: survey.id,
              OR: [
                { openedAt: { not: null } },
                { status: SurveyResponseStatus.submitted },
              ],
            },
          })
        : Promise.resolve(null),
      nonTextQuestionIds.length
        ? prisma.extended.surveyAnswer.groupBy({
            by: ['questionId', 'optionId', 'ratingValue'],
            where: {
              questionId: { in: nonTextQuestionIds },
              response: {
                surveyId: survey.id,
                status: SurveyResponseStatus.submitted,
              },
            },
            _count: { _all: true },
          })
        : Promise.resolve([]),
    ]);

  const interactionCounts = Object.fromEntries(
    Object.values(SurveyResponseStatus).map((status) => [
      status,
      interactionGroups.find((item) => item.status === status)?._count._all ??
        0,
    ]),
  ) as Record<SurveyResponseStatus, number>;
  const responseCount = interactionCounts[SurveyResponseStatus.submitted];
  const invitedCount = survey._count.responses;
  const pendingCount = interactionCounts[SurveyResponseStatus.pending] ?? 0;
  const openedCount = rawOpenedCount ?? responseCount;
  const completionRate = invitedCount > 0 ? responseCount / invitedCount : 0;

  const ratingCountsByQuestion = new Map<string, Map<number, number>>();
  const optionCountsByQuestion = new Map<string, Map<string, number>>();
  for (const group of aggregatedAnswerGroups) {
    const count = group._count._all ?? 0;
    if (group.ratingValue !== null && group.ratingValue !== undefined) {
      let qMap = ratingCountsByQuestion.get(group.questionId);
      if (!qMap) {
        qMap = new Map<number, number>();
        ratingCountsByQuestion.set(group.questionId, qMap);
      }
      qMap.set(group.ratingValue, (qMap.get(group.ratingValue) ?? 0) + count);
    }
    if (group.optionId !== null && group.optionId !== undefined) {
      let oMap = optionCountsByQuestion.get(group.questionId);
      if (!oMap) {
        oMap = new Map<string, number>();
        optionCountsByQuestion.set(group.questionId, oMap);
      }
      oMap.set(group.optionId, (oMap.get(group.optionId) ?? 0) + count);
    }
  }

  const questions = await Promise.all(
    survey.questions.map(async (question) => {
      const base = {
        id: question.id,
        question: question.question,
        type: question.type,
        required: question.required,
        position: question.position,
      };
      if (question.type === SurveyQuestionType.text) {
        const where: Prisma.SurveyAnswerWhereInput = {
          questionId: question.id,
          response: { surveyId: survey.id },
          textAnswer: { not: null },
        };
        const [totalItems, answers] = await Promise.all([
          prisma.extended.surveyAnswer.count({ where }),
          prisma.extended.surveyAnswer.findMany({
            where,
            skip,
            take: itemPerPage,
            select: {
              id: true,
              textAnswer: true,
              createdAt: true,
              response: {
                select: {
                  client: { select: { id: true, fullName: true } },
                },
              },
            },
            orderBy: { createdAt: 'desc' },
          }),
        ]);
        return {
          ...base,
          result: formatPaginatedList(answers, totalItems, {
            page,
            itemPerPage,
          }),
        };
      }
      if (question.type === SurveyQuestionType.rating) {
        const ratingCounts = ratingCountsByQuestion.get(question.id);
        return {
          ...base,
          result: buildRatingResult((value) => ratingCounts?.get(value) ?? 0),
        };
      }
      const counts = optionCountsByQuestion.get(question.id);
      return {
        ...base,
        result: {
          options: question.options.map((option) => {
            const count = counts?.get(option.id) ?? 0;
            return {
              ...option,
              count,
              percentage: responseCount ? (count / responseCount) * 100 : 0,
            };
          }),
        },
      };
    }),
  );

  return {
    survey: formatSurveyMeta(survey),
    summary: {
      invitedCount,
      openedCount,
      responseCount,
      pendingCount,
      completionRate,
    },
    responseCount,
    interactionCounts,
    responseRate: completionRate * 100,
    questions,
  };
}
