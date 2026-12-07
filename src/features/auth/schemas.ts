import { z } from 'zod';

/** Error messages are i18n keys (resolved with t() in the form), so validation is translatable. */
const email = z.string().trim().min(1, 'auth.errors.emailRequired').pipe(z.email('auth.errors.emailInvalid'));
const password = z
  .string()
  .min(8, 'auth.errors.passwordShort')
  .regex(/[A-Za-z]/, 'auth.errors.passwordLetter')
  .regex(/\d/, 'auth.errors.passwordDigit');

export const loginSchema = z.object({ email, password: z.string().min(1, 'auth.errors.passwordRequired') });
export const forgotSchema = z.object({ email });
export const signupSchema = z
  .object({
    displayName: z.string().trim().min(2, 'auth.errors.nameShort').max(80, 'auth.errors.nameLong'),
    email,
    password,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'auth.errors.passwordMismatch' });
export const displayNameSchema = z.object({ displayName: z.string().trim().min(2, 'auth.errors.nameShort').max(80, 'auth.errors.nameLong') });

export type LoginForm = z.infer<typeof loginSchema>;
export type SignupForm = z.infer<typeof signupSchema>;
export type ForgotForm = z.infer<typeof forgotSchema>;
