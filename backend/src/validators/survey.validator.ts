import {
  SurveyAudienceType,
  SurveyQuestionType,
  SurveyResponseStatus,
  SurveyScope,
  SurveyStatus,
  SurveyTriggerType,
} from '@prisma/client';
import { z } from 'zod';
import { PaginationQuerySchema } from '../utils/pagination.util';

export const SurveyOptionInputSchema = z
  .object({
    content: z.string().trim().min(1).max(500),
    position: z.number().int().nonnegative(),
  })
  .strict();

export const SurveyQuestionInputSchema = z
  .object({
    question: z.string().trim().min(1).max(3000),
    type: z.enum(SurveyQuestionType),
    required: z.boolean().default(false),
    position: z.number().int().nonnegative(),
    options: z.array(SurveyOptionInputSchema).max(100).default([]),
  })
  .strict()
  .superRefine((data, context) => {
    const isChoice =
      data.type === SurveyQuestionType.single_choice ||
      data.type === SurveyQuestionType.multiple_choice;

    if (isChoice && data.options.length < 2) {
      context.addIssue({
        code: 'custom',
        path: ['options'],
        message: 'Câu hỏi lựa chọn phải có ít nhất hai phương án',
      });
    }

    if (!isChoice && data.options.length > 0) {
      context.addIssue({
        code: 'custom',
        path: ['options'],
        message: 'Câu hỏi text hoặc rating không được có phương án',
      });
    }

    const positions = data.options.map((option) => option.position);
    if (new Set(positions).size !== positions.length) {
      context.addIssue({
        code: 'custom',
        path: ['options'],
        message: 'Vị trí phương án không được trùng nhau',
      });
    }
  });

export const SurveyFieldsSchema = z.object({
  title: z.string().trim().min(1).max(255),
  description: z.string().trim().max(10_000).nullable().optional(),
  imageUrl: z
    .string()
    .trim()
    .url()
    .max(1000)
    .nullable()
    .optional()
    .or(z.literal('')),
  scope: z.enum(SurveyScope).optional(),
  status: z.enum(SurveyStatus).optional(),
  audienceType: z.enum(SurveyAudienceType).optional(),
  triggerType: z.enum(SurveyTriggerType).default(SurveyTriggerType.manual),
  startDate: z.iso
    .datetime({ offset: true })
    .nullable()
    .optional()
    .or(z.literal('')),
  endDate: z.iso
    .datetime({ offset: true })
    .nullable()
    .optional()
    .or(z.literal('')),
  questions: z.array(SurveyQuestionInputSchema).min(1).max(100),
});

export function validateSurveyFields(
  data: Partial<z.infer<typeof SurveyFieldsSchema>>,
  context: z.RefinementCtx,
) {
  if (
    data.startDate &&
    data.endDate &&
    new Date(data.endDate) <= new Date(data.startDate)
  ) {
    context.addIssue({
      code: 'custom',
      path: ['endDate'],
      message: 'Ngày kết thúc phải sau ngày bắt đầu',
    });
  }

  if (data.questions) {
    const positions = data.questions.map((question) => question.position);
    if (new Set(positions).size !== positions.length) {
      context.addIssue({
        code: 'custom',
        path: ['questions'],
        message: 'Vị trí câu hỏi không được trùng nhau',
      });
    }
  }
}

export const CreateSurveySchema =
  SurveyFieldsSchema.superRefine(validateSurveyFields);

export const UpdateSurveySchema = SurveyFieldsSchema.partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Cần gửi ít nhất một trường để cập nhật',
  })
  .superRefine(validateSurveyFields);

export const GetSurveysQuerySchema = PaginationQuerySchema.extend({
  status: z.enum(SurveyStatus).optional(),
}).strict();

export const GetSurveyResultsQuerySchema = PaginationQuerySchema.pick({
  page: true,
  itemPerPage: true,
}).strict();

export const SubmitSurveyAnswerSchema = z
  .object({
    questionId: z.uuid(),
    textAnswer: z.string().trim().min(1).max(10_000).optional(),
    optionId: z.uuid().optional(),
    optionIds: z.array(z.uuid()).min(1).max(100).optional(),
    ratingValue: z.number().int().min(1).max(5).optional(),
  })
  .strict()
  .transform((data) => {
    if (data.optionId && !data.optionIds) {
      return {
        ...data,
        optionIds: [data.optionId],
      };
    }
    return data;
  })
  .superRefine((data, context) => {
    const suppliedValues = [
      data.textAnswer !== undefined,
      data.optionIds !== undefined || data.optionId !== undefined,
      data.ratingValue !== undefined,
    ].filter(Boolean).length;

    if (suppliedValues !== 1) {
      context.addIssue({
        code: 'custom',
        message: 'Mỗi câu trả lời chỉ được dùng một loại dữ liệu',
      });
    }

    if (
      data.optionIds &&
      new Set(data.optionIds).size !== data.optionIds.length
    ) {
      context.addIssue({
        code: 'custom',
        path: ['optionIds'],
        message: 'Phương án trả lời không được trùng nhau',
      });
    }
  });

export const SubmitSurveySchema = z
  .object({
    answers: z.array(SubmitSurveyAnswerSchema).max(1000),
  })
  .strict()
  .superRefine((data, context) => {
    const questionIds = data.answers.map((answer) => answer.questionId);
    if (new Set(questionIds).size !== questionIds.length) {
      context.addIssue({
        code: 'custom',
        path: ['answers'],
        message: 'Mỗi câu hỏi chỉ được xuất hiện một lần',
      });
    }
  });

export const GetSurveyInboxQuerySchema = z
  .object({
    page: z.coerce.number().int().positive().default(1),
    itemPerPage: z.coerce.number().int().positive().max(100).default(10),
    status: z.enum(SurveyResponseStatus).optional(),
  })
  .strict();

export const SurveyStatusSchema = z
  .object({
    status: z.enum([SurveyStatus.active, SurveyStatus.closed]),
  })
  .strict();

export const ExtendSurveySchema = z
  .object({
    endDate: z.string().min(1),
  })
  .strict();

export type SurveyQuestionInput = z.infer<typeof SurveyQuestionInputSchema>;
export type SubmitSurveyAnswerInput = z.infer<typeof SubmitSurveyAnswerSchema>;
export type CreateSurveyDto = z.infer<typeof CreateSurveySchema>;
export type UpdateSurveyDto = z.infer<typeof UpdateSurveySchema>;
export type GetSurveysQueryDto = z.infer<typeof GetSurveysQuerySchema>;
export type GetSurveyResultsQueryDto = z.infer<
  typeof GetSurveyResultsQuerySchema
>;
export type SubmitSurveyDto = z.infer<typeof SubmitSurveySchema>;
export type GetSurveyInboxQueryDto = z.infer<typeof GetSurveyInboxQuerySchema>;
export type SurveyStatusDto = z.infer<typeof SurveyStatusSchema>;
export type ExtendSurveyDto = z.infer<typeof ExtendSurveySchema>;
