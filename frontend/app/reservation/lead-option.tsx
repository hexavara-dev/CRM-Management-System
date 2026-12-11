import type { SelectOptions } from "@/components/ui/form-select";
import type { ReservationLeadOption } from "@/components/reservation/reservation-types";

const SEPARATOR = " · ";

/** Label berisi nama, email, dan telepon agar pencarian mencakup ketiganya. */
export function leadSelectOption(lead: Pick<ReservationLeadOption, "id" | "name" | "email" | "phone">): SelectOptions {
  return { value: lead.id, label: [lead.name, lead.email, lead.phone].filter(Boolean).join(SEPARATOR) };
}

/** Satu baris: nama tebal, kontak abu-abu terpotong rapi, dan penanda Deal. */
export function renderLeadOption(dealIds: ReadonlySet<string>) {
  function LeadOption(option: SelectOptions) {
    const [name, ...contact] = option.label.split(SEPARATOR);
    return (
      <span className="flex min-w-0 items-center gap-1.5" title={option.label}>
        <span className="shrink-0 font-medium text-[#1f1f1f]">{name}</span>
        {contact.length > 0 && <span className="min-w-0 truncate text-xs text-muted-foreground">{contact.join(SEPARATOR)}</span>}
        {dealIds.has(option.value) && (
          <span className="ml-auto shrink-0 rounded-full bg-[#E8F3FB] px-1.5 py-0.5 text-[10px] font-semibold text-[#1980C0]">Deal</span>
        )}
      </span>
    );
  }
  return LeadOption;
}
