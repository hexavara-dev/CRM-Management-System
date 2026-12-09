import { z } from "zod";

export const createUserSchema = z.object({
  email: z.string().email("Invalid email address"),
  name: z.string().optional(),
  password: z.string().min(8, "Password minimal 8 karakter"),
  role: z.enum(["member", "project_manager", "mandor"]),
});

export type CreateUserFormData = z.infer<typeof createUserSchema>;
