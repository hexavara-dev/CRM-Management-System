import { cn } from "@/lib/utils";
import { whatsAppUrl } from "@/lib/whatsapp";

/** Logo WhatsApp (outline) sebagai penanda nomor dapat dibuka di WhatsApp. */
export function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={cn("size-4", className)}>
      <path d="M3.5 20.5l1.3-4.1A8.5 8.5 0 1 1 8 19.6l-4.5.9z" />
      <path d="M9.2 8.3c.2-.5.4-.5.7-.5h.5c.2 0 .4 0 .5.4l.7 1.6c.1.2 0 .4-.1.6l-.5.6c-.1.1-.2.3 0 .5.3.6.8 1.2 1.3 1.6.5.4 1 .7 1.6.9.2.1.4 0 .5-.1l.6-.7c.2-.2.3-.2.5-.1l1.6.7c.2.1.3.2.3.4 0 .4-.1 1-.6 1.4-.5.4-1.1.6-1.7.5-1.2-.2-2.4-.8-3.4-1.6-1-.9-1.8-1.9-2.3-3.1-.3-.8-.3-1.7.4-2.5z" />
    </svg>
  );
}

/**
 * Nomor HP yang dapat diklik untuk membuka percakapan WhatsApp.
 * Nomor yang tidak valid tetap ditampilkan sebagai teks biasa.
 */
export function WhatsAppLink({ phone, className }: { phone: string | null | undefined; className?: string }) {
  if (!phone) return <span className={className}>-</span>;
  const url = whatsAppUrl(phone);
  if (!url) return <span className={className}>{phone}</span>;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => event.stopPropagation()}
      title={`Buka WhatsApp ${phone}`}
      aria-label={`Buka WhatsApp ${phone}`}
      className={cn("inline-flex items-center gap-1 whitespace-nowrap text-[#16803A] underline underline-offset-2 hover:text-[#11652E]", className)}
    >
      <WhatsAppIcon className="size-3.5 shrink-0" />
      {phone}
    </a>
  );
}
