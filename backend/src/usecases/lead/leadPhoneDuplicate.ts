import type { Prisma, PrismaClient } from '@prisma/client';

type CustomerReader = Pick<PrismaClient, 'customer'> | Prisma.TransactionClient;

/**
 * Makes common Indonesian phone representations comparable:
 * 0812…, 812…, and +62812… all become 62812….
 */
export function normalizeLeadPhone(phone: string | null | undefined): string | null {
  const digits = phone?.replace(/\D/g, '') ?? '';
  if (!digits) return null;
  if (digits.startsWith('0') || digits.startsWith('8')) {
    return `62${digits.replace(/^0/, '')}`;
  }
  if (digits.startsWith('62')) return digits;
  return digits;
}

/** Email dibandingkan tanpa perbedaan huruf besar/kecil atau spasi di tepi. */
export function normalizeLeadEmail(email: string | null | undefined): string | null {
  const normalized = email?.trim().toLowerCase() ?? '';
  return normalized || null;
}

/**
 * Rejects a phone number already used by a non-deleted Lead in the same tenant.
 * Customer records without Leads intentionally do not block Lead creation.
 */
export async function assertNoDuplicateLeadPhone(
  prisma: CustomerReader,
  tenantId: string,
  phone: string | null | undefined,
  currentCustomerId?: string,
) {
  const normalizedPhone = normalizeLeadPhone(phone);
  if (!normalizedPhone) return;

  const customers = await prisma.customer.findMany({
    where: {
      tenantId,
      phoneNumber: { not: null },
      leads: { some: { tenantId, isDeleted: false } },
    },
    select: { id: true, phoneNumber: true },
  });

  const duplicate = customers.some(
    (customer) =>
      customer.id !== currentCustomerId &&
      normalizeLeadPhone(customer.phoneNumber) === normalizedPhone,
  );
  if (duplicate) {
    throw new Error('Nomor HP sudah terdaftar pada Lead lain (conflict)');
  }
}

/**
 * Rejects an email address already used by a non-deleted Lead in the same tenant.
 * As with phone numbers, standalone Customer records do not block Lead creation.
 */
export async function assertNoDuplicateLeadEmail(
  prisma: CustomerReader,
  tenantId: string,
  email: string | null | undefined,
  currentCustomerId?: string,
) {
  const normalizedEmail = normalizeLeadEmail(email);
  if (!normalizedEmail) return;

  const customers = await prisma.customer.findMany({
    where: {
      tenantId,
      email: { not: null },
      leads: { some: { tenantId, isDeleted: false } },
    },
    select: { id: true, email: true },
  });

  const duplicate = customers.some(
    (customer) =>
      customer.id !== currentCustomerId &&
      normalizeLeadEmail(customer.email) === normalizedEmail,
  );
  if (duplicate) {
    throw new Error('Email sudah terdaftar pada Lead lain (conflict)');
  }
}
