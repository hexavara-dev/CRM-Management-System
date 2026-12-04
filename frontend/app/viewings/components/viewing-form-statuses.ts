import type { Status } from "@/hooks/use-statuses";

export const VIEWING_FORM_STATUS_NAMES = ["Terjadwal", "Reschedule", "Selesai", "Dibatalkan"] as const;

/** Form Visit hanya menawarkan empat status workflow yang disepakati. */
export function viewingFormStatusOptions(statuses: Status[]) {
  const byName = new Map(statuses.map((status) => [status.name, status]));
  return VIEWING_FORM_STATUS_NAMES.flatMap((name) => {
    const status = byName.get(name);
    return status ? [{ value: status.id, label: name, color: status.color }] : [];
  });
}
