/**
 * Role di database: owner = Admin Perusahaan, member = Sales, super_admin = pengelola semua company,
 * project_manager dan mandor = role Cost Management (penggabungan CBS).
 */
export const SUPER_ADMIN = "super_admin";
export type CompanyRole = "owner" | "member" | "project_manager" | "mandor";

/** Role yang hanya boleh mengakses modul Cost Management. */
export const COST_ONLY_ROLES = ["project_manager", "mandor"];
export const isCostOnlyRole = (role?: string | null) => Boolean(role && COST_ONLY_ROLES.includes(role));

export const ROLE_LABEL: Record<string, string> = {
  super_admin: "Super Admin",
  owner: "Admin Perusahaan",
  member: "Sales",
  project_manager: "Project Manager",
  mandor: "Mandor",
};

export const roleLabel = (role?: string | null) => (role ? (ROLE_LABEL[role] ?? role) : "-");

export const COMPANY_ROLE_OPTIONS: { value: CompanyRole; label: string }[] = [
  { value: "owner", label: ROLE_LABEL.owner },
  { value: "member", label: ROLE_LABEL.member },
  { value: "project_manager", label: ROLE_LABEL.project_manager },
  { value: "mandor", label: ROLE_LABEL.mandor },
];

/** Role yang bisa ditambahkan Admin Perusahaan dari menu Team. */
export const TEAM_ROLE_OPTIONS = COMPANY_ROLE_OPTIONS.filter((option) => option.value !== "owner");

export const USER_STATUS_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

/** Halaman yang boleh dibuka role Cost Management: modulnya sendiri dan profil. */
export const isCostOnlyPagePath = (pathname: string) => pathname === "/cost" || pathname.startsWith("/cost/") || pathname === "/profile";

/** Halaman yang boleh dibuka super admin; menu CRM tidak berlaku untuknya. */
export const isSuperAdminPath = (pathname: string) => pathname.startsWith("/admin") || pathname === "/profile";
