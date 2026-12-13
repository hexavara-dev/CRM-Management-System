import type { ReservationStatus } from '@prisma/client';

/** Pemesan diambil dari lead; nama, email, dan telepon disalin dari data customer lead. Status selalu ACTIVE. */
export interface CreateReservationDTO {
  unitId: string;
  leadId: string;
  salesId?: string;
  refCode?: string;
  reservedAt?: Date;
  expiresAt?: Date | null;
  price: number;
  notes?: string | null;
}

/** Konteks dari JWT: owner melihat semua lead company, selain itu hanya lead yang ditugaskan kepadanya. */
export interface ReservationActor {
  tenantId: string;
  userId: string;
  role: string;
}

/** Mengganti lead menyalin ulang nama/email/telepon pemesan dari lead baru. */
export interface UpdateReservationDTO {
  unitId?: string;
  salesId?: string;
  leadId?: string;
  price?: number;
  status?: ReservationStatus;
  /** Wajib (atau tetap di masa depan) saat reservasi kedaluwarsa/dibatalkan diaktifkan lagi. */
  expiresAt?: Date | null;
  notes?: string | null;
}

export interface ReservationListFilters {
  page: number;
  limit: number;
  search?: string | undefined;
  project?: string | undefined;
  cluster?: string | undefined;
  block?: string | undefined;
  status?: ReservationStatus | undefined;
  period?: 'today' | 'week' | 'month' | undefined;
}
