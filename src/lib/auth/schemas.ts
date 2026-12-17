import { z } from "zod";

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("ایمیل را به‌شکل معتبر وارد کنید.");

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "رمز عبور را وارد کنید."),
});

const signupBaseSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "نام و نام خانوادگی را وارد کنید.")
    .max(120, "نام بیش از حد طولانی است."),
  email: emailSchema,
  password: z.string().min(8, "رمز عبور باید دست‌کم ۸ نویسه باشد."),
  passwordConfirmation: z.string().min(1, "تکرار رمز عبور را وارد کنید."),
});

export const signupSchema = signupBaseSchema.superRefine((values, context) => {
  if (values.password.toLowerCase() === values.email.toLowerCase()) {
    context.addIssue({
      code: "custom",
      path: ["password"],
      message: "رمز عبور نباید با ایمیل یکسان باشد.",
    });
  }
  if (values.password !== values.passwordConfirmation) {
    context.addIssue({
      code: "custom",
      path: ["passwordConfirmation"],
      message: "تکرار رمز عبور با رمز عبور یکسان نیست.",
    });
  }
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({
    password: z.string().min(8, "رمز عبور باید دست‌کم ۸ نویسه باشد."),
    passwordConfirmation: z.string().min(1, "تکرار رمز عبور را وارد کنید."),
    email: emailSchema,
  })
  .superRefine((values, context) => {
    if (values.password.toLowerCase() === values.email.toLowerCase()) {
      context.addIssue({
        code: "custom",
        path: ["password"],
        message: "رمز عبور نباید با ایمیل یکسان باشد.",
      });
    }
    if (values.password !== values.passwordConfirmation) {
      context.addIssue({
        code: "custom",
        path: ["passwordConfirmation"],
        message: "تکرار رمز عبور با رمز عبور یکسان نیست.",
      });
    }
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "رمز عبور فعلی را وارد کنید."),
    password: z.string().min(8, "رمز عبور باید دست‌کم ۸ نویسه باشد."),
    passwordConfirmation: z.string().min(1, "تکرار رمز عبور را وارد کنید."),
    email: emailSchema,
  })
  .superRefine((values, context) => {
    if (values.password.toLowerCase() === values.email.toLowerCase()) {
      context.addIssue({
        code: "custom",
        path: ["password"],
        message: "رمز عبور نباید با ایمیل یکسان باشد.",
      });
    }
    if (values.password !== values.passwordConfirmation) {
      context.addIssue({
        code: "custom",
        path: ["passwordConfirmation"],
        message: "تکرار رمز عبور با رمز عبور یکسان نیست.",
      });
    }
  });

export const deleteAccountSchema = z.object({ confirmationEmail: emailSchema });

export const profileNameSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "نام باید دست‌کم ۲ نویسه باشد.")
    .max(120, "نام بیش از حد طولانی است."),
});

export function getPasswordStrengthHint(password: string) {
  if (password.length < 8) return "رمز عبور باید دست‌کم ۸ نویسه باشد.";
  const variety = [
    /[a-z]/i.test(password),
    /\d/.test(password),
    /[^\p{L}\p{N}]/u.test(password),
  ].filter(Boolean).length;
  if (variety < 2)
    return "برای امنیت بهتر، از ترکیب حروف، عدد یا نشانه استفاده کنید.";
  return "قدرت رمز عبور مناسب است.";
}
