import type { AuthUser } from "@/types/auth";

/**
 * UI guard untuk menyembunyikan aksi yang tidak dimiliki user.
 * Array permissions yang kosong berarti memang tidak ada akses; fallback role
 * hanya dipakai untuk sesi lama yang belum mengembalikan daftar permission.
 */
export function hasPermission(
  user: Pick<AuthUser, "role" | "permissions"> | null | undefined,
  permission: string,
) {
  if (!user) return false;
  if (user.permissions !== undefined) return user.permissions.includes(permission);
  return user.role === "owner" || user.role === "super_admin";
}
