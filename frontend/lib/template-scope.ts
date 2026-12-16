/**
 * Company template kategori bisnis yang sedang diatur Super Admin di halaman Atur Template.
 * Selama terisi, request API (kecuali /api/admin dan /api/auth) membawa header X-Template-Company
 * sehingga backend menjalankannya di company template tersebut.
 */
let templateCompanyId: string | null = null;

export const TEMPLATE_HEADER = "X-Template-Company";

export function getTemplateScope() {
  return templateCompanyId;
}

export function setTemplateScope(id: string | null) {
  templateCompanyId = id;
}

/** Endpoint Super Admin dan sesi login selalu memakai akun super admin sendiri. */
export function usesTemplateScope(url: string | undefined) {
  return Boolean(templateCompanyId) && !/^\/api\/(admin|auth)(\/|$)/.test(url ?? "");
}
