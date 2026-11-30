/**
 * Company yang sedang dibuka super admin. Id disimpan di cookie actAsCompany agar ikut terkirim
 * ke API dan ke file upload (gambar/dokumen); backend hanya menghormatinya untuk akun super admin.
 */
const COOKIE = "actAsCompany";
const NAME_KEY = "actAsCompanyName";

export type ActingCompany = { id: string; name: string };

export function getActingCompany(): ActingCompany | null {
  if (typeof document === "undefined") return null;
  const id = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);
  if (!id) return null;
  let name = "";
  try {
    name = localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    // Penyimpanan diblokir: nama company cukup tidak ditampilkan.
  }
  return { id, name };
}

export function setActingCompany(company: ActingCompany) {
  document.cookie = `${COOKIE}=${encodeURIComponent(company.id)}; path=/; SameSite=Lax`;
  try {
    localStorage.setItem(NAME_KEY, company.name);
  } catch {
    // Abaikan; nama hanya untuk banner.
  }
}

export function clearActingCompany() {
  document.cookie = `${COOKIE}=; Max-Age=0; path=/`;
  try {
    localStorage.removeItem(NAME_KEY);
  } catch {
    // Abaikan.
  }
}
