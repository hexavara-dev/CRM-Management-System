/**
 * Mengubah nomor HP Indonesia ke format internasional untuk URL WhatsApp (tanpa "+").
 * Contoh: "0812-3456-7888" -> "6281234567888", "832978432" -> "62832978432".
 * Mengembalikan null bila nomor tidak dapat dipakai.
 */
export function toWhatsAppNumber(phone: string | null | undefined): string | null {
  let digits = (phone ?? "").replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = `62${digits.slice(1)}`;
  else if (digits.startsWith("8")) digits = `62${digits}`;
  return digits.length >= 9 && digits.length <= 15 ? digits : null;
}

/** wa.me membuka aplikasi WhatsApp di perangkat yang memilikinya, atau WhatsApp Web di desktop. */
export function whatsAppUrl(phone: string | null | undefined): string | null {
  const number = toWhatsAppNumber(phone);
  return number ? `https://wa.me/${number}` : null;
}
