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

  if (message && isSafeUserMessage(message)) {
    return message.replace(/\s*\(conflict\)\.?$/i, "").trim();
  }
  if (status === 401) return "Sesi Anda telah berakhir. Silakan masuk kembali.";
  if (status === 403) return "Anda tidak memiliki akses untuk melakukan tindakan ini.";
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

/** Do not let implementation details from an API response reach a toast. */
function isSafeUserMessage(message: string): boolean {
  return !/(\bHTTP_?\d+\b|\bP\d{4}\b|\brequest\s*id\b|\breferensi\b|\bprisma\b|\bmysql\b|\bsql\b|\bstack\b|\btoken\b|\btenant\b|\bcontext\b|[a-f\d]{8}-[a-f\d-]{27,})/i.test(
    message,
  );
}
