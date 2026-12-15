import { z } from "zod";

export const createUserSchema = z.object({
  email: z.string().email("Invalid email address"),
  name: z.string().optional(),
  password: z.string().min(8, "Password minimal 8 karakter"),
  role: z.enum(["member", "project_manager", "mandor"]),
});

export type CreateUserFormData = z.infer<typeof createUserSchema>;

export const editUserSchema = z.object({
  name: z.string().trim().max(150, "Nama maksimal 150 karakter"),
  role: z.enum(["member", "project_manager", "mandor"]),
});

export type EditUserFormData = z.infer<typeof editUserSchema>;

export const resetPasswordSchema = z
  .object({
    password: z.string().min(8, "Password minimal 8 karakter").max(128, "Password maksimal 128 karakter"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Konfirmasi password tidak sama",
    path: ["confirmPassword"],
  });

export type ResetPasswordFormData = z.infer<typeof resetPasswordSchema>;
