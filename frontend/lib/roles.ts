/** Role di database: owner = Admin Perusahaan, member = Sales, super_admin = pengelola semua company. */
export const SUPER_ADMIN = "super_admin";
export type CompanyRole = "owner" | "member";

export const ROLE_LABEL: Record<string, string> = {
  super_admin: "Super Admin",
  owner: "Admin Perusahaan",
  member: "Sales",
};

export const roleLabel = (role?: string | null) => (role ? (ROLE_LABEL[role] ?? role) : "-");

export const COMPANY_ROLE_OPTIONS: { value: CompanyRole; label: string }[] = [
  { value: "owner", label: ROLE_LABEL.owner },
  { value: "member", label: ROLE_LABEL.member },
];

export const USER_STATUS_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

/** Halaman yang boleh dibuka super admin; menu CRM tidak berlaku untuknya. */
export const isSuperAdminPath = (pathname: string) => pathname.startsWith("/admin") || pathname === "/profile";
