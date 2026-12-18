import { jest } from '@jest/globals';
import { DealDetailUseCase } from '../src/usecases/deal/DealDetailUseCase.js';

function database(overrides: Record<string, unknown> = {}) {
  const db: Record<string, any> = {
    productUnit: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    reservation: { findFirst: jest.fn<(...args: any[]) => any>().mockResolvedValue(null), create: jest.fn<(...args: any[]) => any>().mockResolvedValue({ id: 'r-1' }), update: jest.fn<(...args: any[]) => any>().mockResolvedValue({}), updateMany: jest.fn<(...args: any[]) => any>().mockResolvedValue({ count: 0 }) },
    dealPayment: {
      create: jest.fn().mockResolvedValue({ id: 'payment-1', type: 'ITJ', stageName: 'Booking', amount: 10n, status: 'PAID' }),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    dealLostRequest: {
      create: jest.fn().mockResolvedValue({
        id: 'request-1', reason: 'Harga', status: 'PENDING', requestedBy: {}, reviewedBy: null,
      }),
      findFirst: jest.fn().mockResolvedValue({
        id: 'request-1', dealId: 'deal-1', tenantId: 'tenant-1', status: 'PENDING',
        requestedById: 'sales-1', reason: 'Harga', chronology: 'Customer batal',
      }),
      findMany: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 'request-1', status: 'APPROVED' }),
    },
    dealActivity: { create: jest.fn().mockResolvedValue({ id: 'activity-1' }) },
    lead: {
      findFirst: jest.fn().mockResolvedValue({ id: 'deal-1', legacyDealId: null, customerId: 'customer-1', archivedAt: null, statusId: 'open', status: null, unitId: 'unit-1', unitClaimed: true, stage: { isWonStage: false } }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      update: jest.fn().mockResolvedValue({ id: 'deal-1', archiveCategory: 'DEAL_LOST' }),
    },
    leadActivity: { create: jest.fn().mockResolvedValue({ id: 'lead-activity-1' }) },
    auditLog: { create: jest.fn().mockResolvedValue({ id: 'audit-1' }), findMany: jest.fn() },
    status: { findFirst: jest.fn().mockResolvedValue({ id: 'lost-status' }) },
    leadArchiveCategory: { findFirst: jest.fn().mockResolvedValue({ id: 'cat-deal-lost' }) },
  };
  Object.assign(db, overrides);
  db.$transaction = jest.fn(async (callback: (tx: typeof db) => Promise<unknown>) => callback(db));
  return db;
}

describe('DealDetailUseCase Lost workflow', () => {
  it('marks the Deal Lost directly without approval and archives the Lead as Deal Lost', async () => {
    const db = database();
    db.dealLostRequest.create.mockResolvedValue({ id: 'request-1', reason: 'Harga', chronology: 'Customer batal', status: 'APPROVED' });
    const useCase = new DealDetailUseCase(db as never);

    const result = await useCase.requestLost(
      'deal-1',
      { tenantId: 'tenant-1', userId: 'sales-1' },
      ' Harga ',
      ' Customer batal '
    );

    expect(result.status).toBe('APPROVED');
    expect(db.dealLostRequest.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ reason: 'Harga', chronology: 'Customer batal', status: 'APPROVED', reviewedById: 'sales-1', activeGuard: null }) })
    );
    expect(db.lead.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ statusId: 'lost-status' }) }));
    expect(db.lead.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ archiveCategoryId: 'cat-deal-lost', archiveReason: 'Harga' }) }));
    expect(db.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: 'lost_approved' }) })
    );
  });

  it('prevents the requester from reviewing their own request', async () => {
    const db = database();
    const useCase = new DealDetailUseCase(db as never);

    await expect(
      useCase.reviewLost(
        'deal-1',
        'request-1',
        { tenantId: 'tenant-1', userId: 'sales-1' },
        'APPROVED'
      )
    ).rejects.toThrow('cannot be reviewed by its requester');
    expect(db.dealLostRequest.updateMany).not.toHaveBeenCalled();
  });

  it('marks the Deal Lost only after approval by another user', async () => {
    const db = database();
    const useCase = new DealDetailUseCase(db as never);

    await useCase.reviewLost(
      'deal-1',
      'request-1',
      { tenantId: 'tenant-1', userId: 'manager-1' },
      'APPROVED'
    );

    expect(db.lead.update).toHaveBeenCalledWith({
      where: { id: 'deal-1' },
      data: expect.objectContaining({
        statusId: 'lost-status',
        lostReason: 'Harga',
        lostNotes: 'Customer batal',
      }),
    });
    expect(db.productUnit.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: 'AVAILABLE' } })
    );
    expect(db.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: 'lost_approved' }) })
    );
    expect(db.lead.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'deal-1' },
      data: expect.objectContaining({ archiveCategoryId: 'cat-deal-lost', archiveReason: 'Harga' }),
    }));
  });
});

describe('DealDetailUseCase payments', () => {
  it('records payment and history atomically', async () => {
    const db = database();
    const useCase = new DealDetailUseCase(db as never);

    await useCase.createPayment(
      'deal-1',
      { tenantId: 'tenant-1', userId: 'sales-1' },
      { type: 'ITJ', stageName: 'Booking', amount: 10, status: 'PAID' }
    );

    expect(db.dealPayment.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ stageName: 'Booking', amount: 10n, status: 'PAID' }) })
    );
    expect(db.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: 'payment_added' }) })
    );
  });

  it('deletes a tenant-scoped payment and writes an audit record', async () => {
    const db = database();
    db.dealPayment.findFirst.mockResolvedValue({
      id: 'payment-1', stageName: 'Booking', amount: 10n, evidenceFileUrl: null,
    });
    const useCase = new DealDetailUseCase(db as never);

    await useCase.deletePayment('deal-1', 'payment-1', { tenantId: 'tenant-1', userId: 'sales-1' });

    expect(db.dealPayment.findFirst).toHaveBeenCalledWith({
      where: { id: 'payment-1', dealId: 'deal-1', tenantId: 'tenant-1' },
    });
    expect(db.dealPayment.delete).toHaveBeenCalledWith({ where: { id: 'payment-1' } });
    expect(db.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: 'payment_deleted' }) })
    );
  });

  it('stores uploaded evidence on the payment and replaces its public URL', async () => {
    const db = database();
    db.dealPayment.findFirst.mockResolvedValue({
      id: 'payment-1', stageName: 'Booking', amount: 10n, evidenceFileUrl: null,
    });
    db.dealPayment.update.mockResolvedValue({
      id: 'payment-1', stageName: 'Booking', amount: 10n, status: 'PAID', recordedBy: {},
    });
    const storage = {
      upload: jest.fn(),
      getPublicUrl: jest.fn().mockReturnValue({ publicUrl: 'http://localhost:3000/uploads/tenant-1/evidence.pdf' }),
      getFilePathFromPublicUrl: jest.fn(),
      remove: jest.fn(),
    };
    const useCase = new DealDetailUseCase(db as never, storage as never);

    await useCase.uploadPaymentEvidence('deal-1', 'payment-1', { tenantId: 'tenant-1', userId: 'sales-1' }, {
      originalname: 'bukti transfer.pdf', mimetype: 'application/pdf', buffer: Buffer.from('evidence'),
    } as Express.Multer.File);

    expect(storage.upload).toHaveBeenCalled();
    expect(db.dealPayment.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ evidenceFileName: 'bukti transfer.pdf' }),
    }));
    expect(db.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: 'payment_evidence_uploaded' }) })
    );
  });
});

describe('DealDetailUseCase Lost list', () => {
  function listDb() {
    const findMany = jest.fn()
      .mockResolvedValueOnce([{ id: 'request-1', status: 'APPROVED', deal: { id: 'deal-1', amount: 1500n, expectedAmount: null } }])
      .mockResolvedValueOnce([{ deal: { amount: 1500n, expectedAmount: null } }, { deal: { amount: null, expectedAmount: 500n } }])
      .mockResolvedValueOnce([{ reason: 'Harga tidak sesuai' }]);
    return database({
      dealLostRequest: {
        findMany,
        count: jest.fn().mockResolvedValue(1),
        groupBy: jest.fn().mockResolvedValue([
          { status: 'PENDING', _count: { _all: 2 } },
          { status: 'APPROVED', _count: { _all: 2 } },
        ]),
      },
    });
  }

  it('scopes every query to the tenant and summarises statuses and lost value', async () => {
    const db = listDb();
    const result = await new DealDetailUseCase(db as never).listLostRequests('tenant-1', {
      status: 'APPROVED', search: 'Budi', page: 2, limit: 10,
    });

    const listArgs = db.dealLostRequest.findMany.mock.calls[0][0];
    expect(listArgs.where).toMatchObject({ tenantId: 'tenant-1', status: 'APPROVED', deal: { tenantId: 'tenant-1', isDeleted: false } });
    expect(listArgs.where.OR).toEqual(expect.arrayContaining([{ deal: { customer: { firstName: { contains: 'Budi' } } } }]));
    expect(listArgs).toMatchObject({ skip: 10, take: 10 });
    // Ringkasan memakai filter yang sama tanpa status.
    expect(db.dealLostRequest.groupBy.mock.calls[0][0].where.status).toBeUndefined();
    expect(db.dealLostRequest.groupBy.mock.calls[0][0].where.tenantId).toBe('tenant-1');
    expect(db.dealLostRequest.findMany.mock.calls[2][0].where).toEqual({ tenantId: 'tenant-1', deal: { tenantId: 'tenant-1', isDeleted: false } });
    expect(result.summary).toEqual({ pending: 2, approved: 2, rejected: 0, lostValue: 2000 });
    expect(result.data[0].deal?.amount).toBe(1500);
    expect(result.reasons).toEqual(['Harga tidak sesuai']);
  });
});
