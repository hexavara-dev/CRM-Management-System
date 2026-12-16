import { randomUUID } from 'node:crypto';
import type { Prisma, ReservationStatus } from '@prisma/client';

type Tx = Prisma.TransactionClient;

/** Reservasi yang masih memegang unit. */
export const HELD_RESERVATION_STATUSES: ReservationStatus[] = ['ACTIVE', 'PAYMENT_PENDING', 'COMPLETED'];

type LeadCustomer = { firstName: string; lastName: string | null; email: string | null; phoneNumber: string | null } | null;

const customerName = (customer: LeadCustomer) =>
  [customer?.firstName, customer?.lastName].filter(Boolean).join(' ').trim().slice(0, 150) || 'Tanpa nama';

const priceOf = (amount: unknown) => BigInt(Math.max(0, Math.round(Number(amount ?? 0))));

/** Reservasi deal tersebut yang masih memegang unit ini (terbaru lebih dulu). */
export function findDealReservation(tx: Tx, tenantId: string, dealId: string, unitId: string) {
  return tx.reservation.findFirst({
    where: { tenantId, leadId: dealId, unitId, status: { in: HELD_RESERVATION_STATUSES } },
    orderBy: { reservedAt: 'desc' },
    select: { id: true, status: true },
  });
}

/**
 * Pastikan Deal punya reservasi untuk unit yang dipegangnya, agar unit menampilkan pemesan dan
 * Deal tampil di daftar Reservasi. Reservasi Deal tidak punya tanggal kedaluwarsa karena masa
 * pegangnya mengikuti Deal, bukan batas waktu reservasi.
 */
export async function ensureDealReservation(
  tx: Tx,
  input: { tenantId: string; dealId: string; unitId: string; status: 'ACTIVE' | 'COMPLETED'; amount: unknown; actorId?: string | null | undefined },
) {
  const { tenantId, dealId, unitId, status } = input;
  const price = priceOf(input.amount);
  const existing = await findDealReservation(tx, tenantId, dealId, unitId);
  if (existing) {
    await tx.reservation.update({ where: { id: existing.id }, data: { status, price, expiresAt: null } });
    return existing.id;
  }

  const lead = await tx.lead.findFirst({
    where: { id: dealId, tenantId },
    select: { assignedUserId: true, customer: { select: { firstName: true, lastName: true, email: true, phoneNumber: true } } },
  });
  if (!lead) throw new Error('Deal not found');
  // Sales reservasi = sales Deal; bila Deal belum ditugaskan, pakai pengubah lalu Admin Perusahaan.
  const salesId =
    lead.assignedUserId ??
    input.actorId ??
    (await tx.user.findFirst({ where: { tenantId, role: 'owner' }, orderBy: { createdAt: 'asc' }, select: { id: true } }))?.id;
  if (!salesId) throw new Error('Sales not found');

  const created = await tx.reservation.create({
    data: {
      tenantId,
      unitId,
      salesId,
      leadId: dealId,
      refCode: `RSV-${randomUUID().slice(0, 8).toUpperCase()}`,
      customerName: customerName(lead.customer),
      customerEmail: lead.customer?.email ?? null,
      customerPhone: lead.customer?.phoneNumber ?? null,
      price,
      status,
      expiresAt: null,
      notes: 'Dibuat otomatis dari Deal.',
    },
    select: { id: true },
  });
  return created.id;
}

/** Lepas reservasi Deal pada unit yang tidak lagi dipegangnya (Lost, ganti unit, Deal dihapus). */
export async function cancelDealReservation(tx: Tx, tenantId: string, dealId: string, unitId: string) {
  await tx.reservation.updateMany({
    where: { tenantId, leadId: dealId, unitId, status: { in: HELD_RESERVATION_STATUSES } },
    data: { status: 'CANCELLED' },
  });
}
