import axios from "axios";

type ApiErrorBody = {
  error?: unknown;
  message?: unknown;
};

export function apiErrorMessage(error: unknown, fallback: string): string {
  const body = axios.isAxiosError<ApiErrorBody>(error)
    ? error.response?.data
    : undefined;
  const status = axios.isAxiosError(error) ? error.response?.status : undefined;
  const message = firstString(body?.error, body?.message);

  if (message && isSafeUserMessage(message)) return message.trim();
  // Pesan 409 dari backend sudah disusun spesifik untuk pengguna (HttpErrorMapper).
  if (status === 409 && message) return message.trim();
  if (status === 401) return "Sesi Anda telah berakhir. Silakan masuk kembali.";
  if (status === 403) return "Tindakan ini tidak dapat dilakukan dari formulir ini.";
  if (status === 404) return "Data yang diminta tidak ditemukan.";
  if (status === 409) return "Data tidak dapat diproses karena bertentangan dengan data yang sudah ada.";
  if (status && status >= 500) return "Terjadi gangguan pada sistem. Silakan coba lagi.";
  return fallback;
}

function firstString(...values: unknown[]): string | undefined {
  return values.find(
    (value): value is string =>
      typeof value === "string" && value.trim().length > 0,
  );
}

/** Hanya pesan bisnis yang telah disusun untuk pengguna boleh tampil di toast. */
function isSafeUserMessage(message: string): boolean {
  return [
    /^Nomor HP sudah terdaftar pada Lead lain\.?$/i,
    /^Email sudah terdaftar pada Lead lain\.?$/i,
    /^Kode unit sudah dipakai/i,
    /^Kode product sudah dipakai/i,
    /^Pilih file terlebih dahulu\.?$/i,
    /^Status akhir kunjungan tidak dapat dipilih dari formulir ini\. Buka Detail Lead untuk mengunggah bukti visit atau menandai kunjungan gagal\.?$/i,
    /^Data yang diisi belum valid\. Periksa kembali formulir Anda\.?$/i,
    /^Email atau kata sandi salah\. Silakan coba lagi\.?$/i,
    /^Sesi Anda telah berakhir\. Silakan masuk kembali\.?$/i,
    /^Data yang diminta tidak ditemukan\.?$/i,
    /^Data tidak dapat diproses karena bertentangan dengan data yang sudah ada\.?$/i,
    /^Terjadi gangguan pada sistem\. Silakan coba lagi\.?$/i,
  ].some((pattern) => pattern.test(message.trim()));
}
