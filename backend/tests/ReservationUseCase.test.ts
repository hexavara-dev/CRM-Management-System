import { jest } from '@jest/globals';
import { ReservationUseCase } from '../src/usecases/reservation/ReservationUseCase.js';
import { unitStatusForReservation } from '../src/usecases/reservation/reservationStatus.js';

const OWNER = { tenantId: 'tenant-1', userId: 'sales-1', role: 'owner' };
const SALES = { tenantId: 'tenant-1', userId: 'sales-1', role: 'member' };
const LEAD = { id: 'lead-1', customer: { firstName: 'Budi', lastName: 'Santoso', email: 'budi@example.com', phoneNumber: '0811' } };

const pricing = (adjustments: unknown[] = []) => ({
  productCategory: { findMany: jest.fn().mockResolvedValue([{ id: 'block', parentId: null }]) },
  productVariantPriceLog: { findMany: jest.fn().mockResolvedValue([]) },
  unitPriceAdjustment: { findMany: jest.fn().mockResolvedValue(adjustments) },
});

describe('ReservationUseCase tenant isolation', () => {
  it('does not return a reservation outside the authenticated tenant', async () => {
    const reservation = {
      findFirst: jest.fn().mockResolvedValue(null),
    };
    const useCase = new ReservationUseCase({ reservation } as never);

    await expect(useCase.get('reservation-1', 'tenant-1')).rejects.toThrow('Reservasi tidak ditemukan');

    expect(reservation.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'reservation-1', tenantId: 'tenant-1' } })
    );
  });

  it('rejects an expiration date before the reservation date', async () => {
    const prisma = { $transaction: jest.fn() };
    const useCase = new ReservationUseCase(prisma as never);
    const reservedAt = new Date('2026-11-13T10:00:00.000Z');
    const expiresAt = new Date('2026-11-13T09:00:00.000Z');

    await expect(
      useCase.create(
        {
          unitId: 'unit-1',
          leadId: 'lead-1',
          price: 500_000_000,
          reservedAt,
          expiresAt,
        },
        OWNER
      )
    ).rejects.toThrow('Tanggal kedaluwarsa harus setelah tanggal reservasi');

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects a reservation price below the unit base price', async () => {
    const tx = {
      productUnit: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'unit-1',
          code: 'A-01',
          categoryId: 'block',
          typeVariantId: 'tv-1',
          typeVariant: { basePrice: 500_000_000n },
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      ...pricing(),
      user: { findFirst: jest.fn().mockResolvedValue({ id: 'sales-1' }) },
      lead: { findFirst: jest.fn().mockResolvedValue(LEAD) },
    };
    const prisma = {
      $transaction: jest.fn(async (action: (client: typeof tx) => unknown) => action(tx)),
    };
    const useCase = new ReservationUseCase(prisma as never);

    await expect(
      useCase.create(
        { unitId: 'unit-1', leadId: 'lead-1', price: 499_999_999 },
        OWNER
      )
    ).rejects.toThrow('tidak boleh lebih rendah dari harga jual resmi');
  });

  it('uses the price lowered by Pricing as the minimum', async () => {
    const run = (price: number) => {
      const tx = {
        productUnit: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'unit-1', code: 'A-01', categoryId: 'block', typeVariantId: 'tv-1', typeVariant: { basePrice: 500_000_000n },
          }),
          updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        },
        ...pricing([{ unitId: 'unit-1', amount: -20_000_000n, effectiveDate: new Date('2020-01-01'), approvedAt: null }]),
        user: { findFirst: jest.fn().mockResolvedValue({ id: 'sales-1' }) },
        lead: { findFirst: jest.fn().mockResolvedValue(LEAD) },
      };
      const prisma = { $transaction: jest.fn(async (action: (client: typeof tx) => unknown) => action(tx)) };
      return new ReservationUseCase(prisma as never).create({ unitId: 'unit-1', leadId: 'lead-1', price }, OWNER);
    };
    // 500 jt dasar − 20 jt penyesuaian unit = 480 jt: lolos cek harga (lalu gagal karena unit tidak tersedia di mock).
    await expect(run(480_000_000)).rejects.toThrow('Unit sudah tidak tersedia');
    await expect(run(479_999_999)).rejects.toThrow('tidak boleh lebih rendah dari harga jual resmi');
  });

  it('rejects the base price when Pricing raised the unit', async () => {
    const tx = {
      productUnit: { findFirst: jest.fn().mockResolvedValue({ id: 'unit-1', code: 'A-01', categoryId: 'block', typeVariantId: 'tv-1', typeVariant: { basePrice: 310n, priceAdditions: [{ type: 'NOMINAL', value: 100n }] } }) },
      ...pricing([{ unitId: 'unit-1', amount: 100n, effectiveDate: new Date('2020-01-01'), approvedAt: null }]),
      user: { findFirst: jest.fn().mockResolvedValue({ id: 'sales-1' }) },
      lead: { findFirst: jest.fn().mockResolvedValue(LEAD) },
    };
    const prisma = { $transaction: jest.fn(async (action: (client: typeof tx) => unknown) => action(tx)) };
    await expect(
      new ReservationUseCase(prisma as never).create({ unitId: 'unit-1', leadId: 'lead-1', price: 310 }, OWNER)
    ).rejects.toThrow('harga jual resmi');
  });

  it('keeps an agreed price on edit but checks a new price or a new unit', async () => {
    const run = (dto: Record<string, unknown>) => {
      const tx = {
        reservation: {
          findFirst: jest.fn().mockResolvedValue({ id: 'r-1', unitId: 'unit-1', status: 'ACTIVE', price: 400n }),
          updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        },
        productUnit: {
          findFirst: jest.fn().mockResolvedValue({ id: 'unit-2', code: 'A-02', categoryId: 'block', typeVariantId: 'tv-1', typeVariant: { basePrice: 500n } }),
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        },
        ...pricing(),
      };
      const prisma = { $transaction: jest.fn(async (action: (client: typeof tx) => unknown) => action(tx)) };
      return new ReservationUseCase(prisma as never).update('r-1', OWNER, dto as never);
    };
    // Lolos pemeriksaan harga, lalu berhenti di penyimpanan.
    await expect(run({ price: 400, notes: 'Baru' })).rejects.toThrow('Status reservasi tidak dapat diubah');
    await expect(run({ price: 399 })).rejects.toThrow('harga jual resmi');
    await expect(run({ unitId: 'unit-2' })).rejects.toThrow('harga jual resmi');
  });

  it('requires a future expiry and rechecks price and project when reactivating', async () => {
    const past = new Date('2020-01-02');
    const run = (dto: Record<string, unknown>, unit: Record<string, unknown> = {}) => {
      const tx = {
        reservation: {
          findFirst: jest.fn().mockResolvedValue({ id: 'r-1', unitId: 'unit-1', status: 'EXPIRED', price: 400n, reservedAt: new Date('2020-01-01'), expiresAt: past }),
          updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        },
        productUnit: {
          findFirst: jest.fn().mockResolvedValue({ id: 'unit-1', code: 'A-01', categoryId: 'block', typeVariantId: 'tv-1', typeVariant: { basePrice: 400n }, ...unit }),
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        },
        ...pricing(),
      };
      const prisma = { $transaction: jest.fn(async (action: (client: typeof tx) => unknown) => action(tx)) };
      return new ReservationUseCase(prisma as never).update('r-1', OWNER, dto as never);
    };
    const future = new Date(Date.now() + 86_400_000);
    await expect(run({ status: 'ACTIVE' })).rejects.toThrow('Tanggal kedaluwarsa sudah lewat');
    await expect(run({ status: 'ACTIVE', expiresAt: past })).rejects.toThrow('harus di masa depan');
    await expect(run({ status: 'ACTIVE', expiresAt: future }, { typeVariant: { basePrice: 500n } })).rejects.toThrow('harga jual resmi');
    await expect(run({ status: 'ACTIVE', expiresAt: future }, { variant: { product: { isActive: false } } })).rejects.toThrow('proyek yang tidak aktif');
    // Lolos semua pemeriksaan, lalu berhenti di penyimpanan.
    await expect(run({ status: 'ACTIVE', expiresAt: future })).rejects.toThrow('Status reservasi tidak dapat diubah');
  });

  it('maps reservation lifecycle to the authoritative unit status', () => {
    expect(unitStatusForReservation('ACTIVE')).toBe('RESERVED');
    expect(unitStatusForReservation('PAYMENT_PENDING')).toBe('BOOKED');
    expect(unitStatusForReservation('CANCELLED')).toBe('AVAILABLE');
    expect(unitStatusForReservation('EXPIRED')).toBe('AVAILABLE');
    expect(unitStatusForReservation('COMPLETED')).toBe('SOLD');
  });
});

describe('ReservationUseCase lead integration', () => {
  const unit = { id: 'unit-1', code: 'A-01', categoryId: 'block', typeVariantId: 'tv-1', typeVariant: { basePrice: 500n } };
  function setup(lead: unknown = LEAD) {
    const tx = {
      productUnit: { findFirst: jest.fn().mockResolvedValue(unit), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      ...pricing(),
      user: { findFirst: jest.fn().mockResolvedValue({ id: 'sales-1' }) },
      lead: { findFirst: jest.fn().mockResolvedValue(lead) },
      reservation: { create: jest.fn().mockResolvedValue({ id: 'r-1' }) },
    };
    const prisma = {
      $transaction: jest.fn(async (action: (client: typeof tx) => unknown) => action(tx)),
      reservation: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    return { tx, useCase: new ReservationUseCase(prisma as never) };
  }

  it('copies the customer from the lead and always starts as an active reservation', async () => {
    const { tx, useCase } = setup();
    // get() setelah simpan tidak dimock, jadi berhenti di "not found" setelah data tersimpan.
    await expect(useCase.create({ unitId: 'unit-1', leadId: 'lead-1', price: 500 }, OWNER)).rejects.toThrow('Reservasi tidak ditemukan');

    expect(tx.reservation.create.mock.calls[0][0].data).toMatchObject({
      lead: { connect: { id: 'lead-1' } },
      customerName: 'Budi Santoso',
      customerEmail: 'budi@example.com',
      customerPhone: '0811',
      status: 'ACTIVE',
    });
    expect(tx.productUnit.updateMany.mock.calls[0][0].data).toEqual({ status: 'RESERVED' });
  });

  it('only lets the owner pick any lead; other roles need an assigned lead', async () => {
    const owner = setup();
    await owner.useCase.create({ unitId: 'unit-1', leadId: 'lead-1', price: 500 }, OWNER).catch(() => undefined);
    expect(owner.tx.lead.findFirst.mock.calls[0][0].where).toEqual({ id: 'lead-1', tenantId: 'tenant-1', isDeleted: false, archivedAt: null });

    const sales = setup();
    await sales.useCase.create({ unitId: 'unit-1', leadId: 'lead-1', price: 500 }, SALES).catch(() => undefined);
    expect(sales.tx.lead.findFirst.mock.calls[0][0].where).toEqual({
      id: 'lead-1',
      tenantId: 'tenant-1',
      isDeleted: false,
      archivedAt: null,
      assignedUserId: 'sales-1',
    });
  });

  it('rejects a lead from another company, archived or not assigned before claiming the unit', async () => {
    const { tx, useCase } = setup(null);
    await expect(useCase.create({ unitId: 'unit-1', leadId: 'lead-x', price: 500 }, SALES)).rejects.toThrow('Pemesan (lead) tidak ditemukan');
    expect(tx.productUnit.updateMany).not.toHaveBeenCalled();
    expect(tx.reservation.create).not.toHaveBeenCalled();
  });

  it('lists lead options with the customer contact and search', async () => {
    const lead = {
      findMany: jest.fn().mockResolvedValue([
        { id: 'lead-1', isDeal: true, customer: { firstName: 'Budi', lastName: null, email: null, phoneNumber: '0811' } },
      ]),
      count: jest.fn().mockResolvedValue(1),
    };
    const useCase = new ReservationUseCase({ lead } as never);
    const result = await useCase.leadOptions(SALES, { search: ' bud ', page: 1, limit: 20 });

    expect(result).toEqual({
      data: [{ id: 'lead-1', name: 'Budi', email: null, phone: '0811', isDeal: true }],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
    const where = lead.findMany.mock.calls[0][0].where;
    expect(where).toMatchObject({ tenantId: 'tenant-1', isDeleted: false, archivedAt: null, assignedUserId: 'sales-1' });
    expect(where.customer.is.OR[0]).toEqual({ firstName: { contains: 'bud' } });
  });
});

describe('ReservationUseCase lead on edit', () => {
  function setup(currentLeadId: string | null, lead: unknown = LEAD) {
    const tx = {
      reservation: {
        findFirst: jest.fn().mockResolvedValue({ id: 'r-1', unitId: 'unit-1', status: 'ACTIVE', price: 500n, leadId: currentLeadId }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      lead: { findFirst: jest.fn().mockResolvedValue(lead) },
    };
    const prisma = {
      $transaction: jest.fn(async (action: (client: typeof tx) => unknown) => action(tx)),
      reservation: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    return { tx, useCase: new ReservationUseCase(prisma as never) };
  }

  it('copies the customer again when the lead changes', async () => {
    const { tx, useCase } = setup(null);
    await expect(useCase.update('r-1', SALES, { leadId: 'lead-1' })).rejects.toThrow('Reservasi tidak ditemukan');

    expect(tx.lead.findFirst.mock.calls[0][0].where).toEqual({ id: 'lead-1', tenantId: 'tenant-1', isDeleted: false, archivedAt: null, assignedUserId: 'sales-1' });
    expect(tx.reservation.updateMany.mock.calls[0][0].data).toEqual({
      leadId: 'lead-1',
      customerName: 'Budi Santoso',
      customerEmail: 'budi@example.com',
      customerPhone: '0811',
    });
  });

  it('keeps the stored customer when the same lead is sent', async () => {
    const { tx, useCase } = setup('lead-1');
    await expect(useCase.update('r-1', OWNER, { leadId: 'lead-1', notes: 'x' })).rejects.toThrow('Reservasi tidak ditemukan');
    expect(tx.lead.findFirst).not.toHaveBeenCalled();
    expect(tx.reservation.updateMany.mock.calls[0][0].data).toEqual({ notes: 'x' });
  });

  it('rejects a lead outside the actor scope', async () => {
    const { tx, useCase } = setup(null, null);
    await expect(useCase.update('r-1', SALES, { leadId: 'lead-x' })).rejects.toThrow('Pemesan (lead) tidak ditemukan');
    expect(tx.reservation.updateMany).not.toHaveBeenCalled();
  });
});
