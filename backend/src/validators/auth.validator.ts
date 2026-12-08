import { Gender } from '@prisma/client';
import { z } from 'zod';
import { TokenKeys } from '../config/jwt.config';
import { withResponse } from '../utils/response.util';

const EmailSchema = z
  .string({ error: 'Email là bắt buộc và phải là chuỗi' })
  .trim()
  .min(1, 'Email không được để trống')
  .email('Email không đúng định dạng')
  .max(255, 'Email không được vượt quá 255 ký tự')
  .transform((email) => email.toLowerCase());

const PasswordSchema = z
  .string({ error: 'Mật khẩu là bắt buộc và phải là chuỗi' })
  .min(1, 'Mật khẩu không được để trống')
  .max(72, 'Mật khẩu không được vượt quá 72 ký tự');

export const SignInSchema = z
  .object({
    email: EmailSchema,
    password: PasswordSchema,
  })
  .strict();

export const SignUpSchema = z
  .object({
    fullName: z
      .string({ error: 'Họ tên là bắt buộc và phải là chuỗi' })
      .trim()
      .min(2, 'Họ tên phải có ít nhất 2 ký tự')
      .max(255, 'Họ tên không được vượt quá 255 ký tự'),
    email: EmailSchema,
    password: PasswordSchema.min(6, 'Mật khẩu phải có ít nhất 6 ký tự'),
    phone: z
      .string({ error: 'Số điện thoại phải là chuỗi' })
      .trim()
      .min(9, 'Số điện thoại phải có ít nhất 9 ký tự')
      .max(15, 'Số điện thoại không được vượt quá 15 ký tự')
      .nullable()
      .optional(),
    address: z
      .string({ error: 'Địa chỉ phải là chuỗi' })
      .trim()
      .max(500, 'Địa chỉ không được vượt quá 500 ký tự')
      .nullable()
      .optional(),
    dateOfBirth: z.preprocess(
      (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
      z.iso
        .date('Ngày sinh không đúng định dạng (YYYY-MM-DD)')
        .nullable()
        .optional(),
    ),
    gender: z.preprocess(
      (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
      z.enum(Gender, { error: 'Giới tính không hợp lệ' }).nullable().optional(),
    ),
    storeName: z
      .string({ error: 'Tên cửa hàng phải là chuỗi' })
      .trim()
      .max(255, 'Tên cửa hàng không được vượt quá 255 ký tự')
      .nullable()
      .optional(),
    taxId: z
      .string({ error: 'Mã số thuế phải là chuỗi' })
      .trim()
      .max(100, 'Mã số thuế không được vượt quá 100 ký tự')
      .nullable()
      .optional(),
    subscriptionPlan: z
      .string({ error: 'Gói đăng ký phải là chuỗi' })
      .trim()
      .max(50, 'Gói đăng ký không được vượt quá 50 ký tự')
      .nullable()
      .optional(),
    businessType: z
      .string({ error: 'Loại hình kinh doanh phải là chuỗi' })
      .trim()
      .max(100, 'Loại hình kinh doanh không được vượt quá 100 ký tự')
      .nullable()
      .optional(),
  })
  .strict();

export const SignInResponseSchema = withResponse(
  z.object({
    [TokenKeys.ACCESS_TOKEN_KEY]: z.string().min(1),
    [TokenKeys.REFRESH_TOKEN_KEY]: z.string().min(1),
  }),
);

export type SignInDto = z.infer<typeof SignInSchema>;
export type SignUpDto = z.infer<typeof SignUpSchema>;
export type SignInResponseDto = z.infer<typeof SignInResponseSchema>;
