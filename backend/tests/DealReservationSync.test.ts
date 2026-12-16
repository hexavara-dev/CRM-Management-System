import { jest } from '@jest/globals';
import { syncDealUnit } from '../src/usecases/deal/dealUnit.js';
import { ReservationUseCase } from '../src/usecases/reservation/ReservationUseCase.js';

type Mock = jest.Mock<(...args: any[]) => any>;
const fn = (value?: unknown): Mock => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);

const open = { id: 'd-1', amount: 750_000_000, unitId: 'u-1', unitClaimed: true, stage: { isWonStage: false }, status: null };
const won = { ...open, stage: { isWonStage: true } };
const lost = { ...open, status: { isFailedStatus: true, isClosingStatus: false } };

function tx(existing: { id: string; status: string } | null = null) {
  return {
    productUnit: { updateMany: fn({ count: 1 }) },
    reservation: { findFirst: fn(existing), create: fn({ id: 'r-new' }), update: fn({}), updateMany: fn({ count: 1 }) },
    lead: { findFirst: fn({ assignedUserId: 'sales-1', customer: { firstName: 'Budi', lastName: 'Santoso', email: 'budi@x.id', phoneNumber: '0812' } }) },
    user: { findFirst: fn({ id: 'owner-1' }) },
  };
}

describe('sinkronisasi Deal → Reservasi', () => {
  it('Deal yang memegang unit tanpa reservasi → dibuatkan reservasi Aktif tanpa kedaluwarsa', async () => {
    const db = tx();
    await syncDealUnit(db as never, 't-1', open, open, 'actor-1');
    expect(db.reservation.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          tenantId: 't-1',
          unitId: 'u-1',
          leadId: 'd-1',
          salesId: 'sales-1',
          customerName: 'Budi Santoso',
          customerPhone: '0812',
          price: 750_000_000n,
          status: 'ACTIVE',
          expiresAt: null,
        }),
      }),
    );
  });

  it('Deal Won → reservasi yang ada menjadi Selesai', async () => {
    const db = tx({ id: 'r-1', status: 'ACTIVE' });
    await syncDealUnit(db as never, 't-1', open, won);
    expect(db.reservation.update).toHaveBeenCalledWith({ where: { id: 'r-1' }, data: { status: 'COMPLETED', price: 750_000_000n, expiresAt: null } });
    expect(db.reservation.create).not.toHaveBeenCalled();
  });

  it('kembali dari Won → reservasi Aktif lagi', async () => {
    const db = tx({ id: 'r-1', status: 'COMPLETED' });
    await syncDealUnit(db as never, 't-1', won, open);
    expect(db.reservation.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'ACTIVE' }) }));
  });

  it('Deal Lost → reservasi unit dibatalkan', async () => {
    const db = tx();
    await syncDealUnit(db as never, 't-1', open, lost);
    expect(db.reservation.updateMany).toHaveBeenCalledWith({
      where: { tenantId: 't-1', leadId: 'd-1', unitId: 'u-1', status: { in: ['ACTIVE', 'PAYMENT_PENDING', 'COMPLETED'] } },
      data: { status: 'CANCELLED' },
    });
    expect(db.reservation.create).not.toHaveBeenCalled();
  });

  it('ganti unit → reservasi unit lama dibatalkan, unit baru dibuatkan reservasi', async () => {
    const db = tx();
    await syncDealUnit(db as never, 't-1', open, { ...open, unitId: 'u-2' });
    expect(db.reservation.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ unitId: 'u-1' }) }));
    expect(db.reservation.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ unitId: 'u-2', leadId: 'd-1' }) }));
  });

  it('Deal dihapus → reservasi dibatalkan', async () => {
    const db = tx();
    await syncDealUnit(db as never, 't-1', open, null);
    expect(db.reservation.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'CANCELLED' } }));
  });

  it('Deal tanpa sales → sales reservasi = pengubah', async () => {
    const db = tx();
    db.lead.findFirst.mockResolvedValue({ assignedUserId: null, customer: null });
    await syncDealUnit(db as never, 't-1', open, open, 'actor-1');
    expect(db.reservation.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ salesId: 'actor-1', customerName: 'Tanpa nama' }) }));
  });
});

describe('Reservasi milik Deal', () => {
  it('tidak bisa diubah dari menu Reservasi', async () => {
    const reservationTx = {
      reservation: {
        findFirst: fn({
          id: 'r-1', unitId: 'u-1', status: 'ACTIVE', price: 1n, leadId: 'd-1', reservedAt: new Date(), expiresAt: null,
          lead: { isDeal: true, unitClaimed: true, unitId: 'u-1' },
        }),
      },
    };
    const prisma = { $transaction: jest.fn(async (action: any) => action(reservationTx)) };
    const useCase = new ReservationUseCase(prisma as never);
    await expect(useCase.update('r-1', { tenantId: 't-1', userId: 'u', role: 'owner' } as never, { status: 'CANCELLED' })).rejects.toThrow('mengikuti Deal');
  });
});
