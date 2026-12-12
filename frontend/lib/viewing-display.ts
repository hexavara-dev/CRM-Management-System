import type { Viewing } from "@/types/viewing";

const EMPTY = "-";

export function getViewingCustomerName(viewing: Viewing): string {
  const customer = viewing.customer;
  if (customer) {
    const fullName = `${customer.firstName} ${customer.lastName ?? ""}`.trim();
    if (fullName) return fullName;
  }
  return viewing.name?.trim() || EMPTY;
}

export function getViewingPhone(viewing: Viewing): string {
  return viewing.customer?.phoneNumber || EMPTY;
}

export function getViewingSalesName(viewing: Viewing): string {
  return viewing.actor?.name || EMPTY;
}

export function getViewingProjectName(viewing: Viewing): string {
  return viewing.unit?.variant.product.name || EMPTY;
}

/** Waktu selesai, atau null bila durasi visit tidak ditentukan. */
export function getViewingEndAt(viewing: Viewing): Date | null {
  if (!viewing.durationMinutes) return null;
  const start = new Date(viewing.scheduledAt);
  return new Date(start.getTime() + viewing.durationMinutes * 60_000);
}

function formatClock(date: Date): string {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

export function formatViewingStartTime(viewing: Viewing): string {
  return formatClock(new Date(viewing.scheduledAt));
}

/** "10:00 - 11:00", atau hanya "10:00" bila durasi kosong; zona waktu browser, 24 jam. */
export function formatViewingTimeRange(viewing: Viewing): string {
  const start = formatViewingStartTime(viewing);
  const end = getViewingEndAt(viewing);
  return end ? `${start} - ${formatClock(end)}` : start;
}

/** "Dewi Anggraini" -> "DA"; a single word gives its first letter; empty gives "?". */
export function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0 || name.trim() === EMPTY) return "?";
  return words
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join("");
}
