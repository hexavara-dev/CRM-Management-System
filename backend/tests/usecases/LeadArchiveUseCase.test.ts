import { jest } from '@jest/globals';
import { LeadArchiveUseCase } from '../../src/usecases/lead/LeadArchiveUseCase.js';

const ID = '11111111-1111-1111-1111-111111111111';
const ACTOR = '22222222-2222-2222-2222-222222222222';

function createPrisma() {
  const tx = {
    lead: {
      findFirst: jest.fn(), update: jest.fn(), findMany: jest.fn(), deleteMany: jest.fn(), count: jest.fn(), groupBy: jest.fn(),
    },
    leadActivity: { create: jest.fn() },
    leadArchiveCategory: { findFirst: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
    auditLog: { create: jest.fn() },
  };
  return {
    ...tx,
    $transaction: jest.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
  };
}

describe('LeadArchiveUseCase', () => {
  it('keeps non-owners on their own archived leads even with a sales filter', async () => {
    const prisma = createPrisma();
    prisma.lead.findMany.mockResolvedValue([]);
    prisma.lead.count.mockResolvedValue(0);
    prisma.lead.groupBy.mockResolvedValue([]);
    const useCase = new LeadArchiveUseCase(prisma as any);
    const filters = { assignedUserId: 'other-sales', direction: 'desc', page: 1, limit: 10 } as any;
    await useCase.list('tenant-1', filters, 'sales', ACTOR);
    expect((prisma.lead.findMany.mock.calls[0] as any)[0].where.assignedUserId).toBe(ACTOR);
    await useCase.list('tenant-1', filters, 'owner', ACTOR);
    expect((prisma.lead.findMany.mock.calls[1] as any)[0].where.assignedUserId).toBe('other-sales');
  });

  it('archives with category, trims an optional reason, and writes both history records atomically', async () => {
    const prisma = createPrisma();
    prisma.lead.findFirst.mockResolvedValue({ id: ID, customerId: 'customer-1' });
    prisma.leadArchiveCategory.findFirst.mockResolvedValue({ id: 'cat-invalid', code: 'INVALID', name: 'Invalid', isSystem: false, isActive: true });
    prisma.lead.update.mockResolvedValue({ id: ID, archiveCategoryId: 'cat-invalid' });
    const useCase = new LeadArchiveUseCase(prisma as any);

    await expect(useCase.archive(ID, 'tenant-1', ACTOR, { category: 'INVALID', reason: '  nomor tidak aktif  ' }, 'owner')).resolves.toEqual({ id: ID, archiveCategoryId: 'cat-invalid' });
    // Kategori dicari per company lewat kode bawaan.
    expect(prisma.leadArchiveCategory.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { tenantId: 'tenant-1', code: 'INVALID' } }));
    expect(prisma.lead.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ archiveCategory: { connect: { id: 'cat-invalid' } }, archiveReason: 'nomor tidak aktif', archivedBy: { connect: { id: ACTOR } } }) }));
    expect(prisma.leadActivity.create).toHaveBeenCalledWith({ data: expect.objectContaining({ leadId: ID, customerId: 'customer-1', actorId: ACTOR, activityType: 'archive' }) });
    expect(prisma.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ entityId: ID, action: 'archive', actorId: ACTOR }) });
  });

  it('reactivates without changing the last stage and clears only archive state', async () => {
    const prisma = createPrisma();
    prisma.lead.findFirst.mockResolvedValue({ id: ID, customerId: 'customer-1', archiveCategory: { code: 'NOT_RESPOND', isSystem: false }, archiveReason: null, stageId: 'stage-kept' });
    prisma.lead.update.mockResolvedValue({ id: ID, stageId: 'stage-kept', archivedAt: null });
    const useCase = new LeadArchiveUseCase(prisma as any);

    await useCase.reactivate(ID, 'tenant-1', ACTOR, 'owner');
    expect(prisma.lead.update).toHaveBeenCalledWith({ where: { id: ID }, data: { archiveCategory: { disconnect: true }, archiveReason: null, archivedAt: null, archivedBy: { disconnect: true } } });
    expect(prisma.leadActivity.create).toHaveBeenCalledWith({ data: expect.objectContaining({ activityType: 'reactivation' }) });
    expect(prisma.lead.update.mock.calls[0]?.[0].data).not.toHaveProperty('stageId');
  });

  it('does not directly reactivate an archived Lead from a Lost Deal', async () => {
    const prisma = createPrisma();
    prisma.lead.findFirst.mockResolvedValue({ id: ID, customerId: 'customer-1', archiveCategory: { code: 'DEAL_LOST', isSystem: true }, archiveReason: 'Batal' });
    const useCase = new LeadArchiveUseCase(prisma as any);

    await expect(useCase.reactivate(ID, 'tenant-1', ACTOR, 'owner')).rejects.toThrow(/cannot be reactivated directly/i);
    expect(prisma.lead.update).not.toHaveBeenCalled();
  });

  it.each([
    [null, /valid archive category/i],
    [{ id: 'cat-lost', code: 'DEAL_LOST', name: 'Deal Lost', isSystem: true, isActive: true }, /managed by the Lost Deal workflow/i],
    [{ id: 'cat-old', code: null, name: 'Lama', isSystem: false, isActive: false }, /active archive category/i],
  ])('rejects archiving into a missing, system, or inactive category %#', async (category, message) => {
    const prisma = createPrisma();
    prisma.lead.findFirst.mockResolvedValue({ id: ID, customerId: 'customer-1' });
    prisma.leadArchiveCategory.findFirst.mockResolvedValue(category);
    const useCase = new LeadArchiveUseCase(prisma as any);

    await expect(useCase.archive(ID, 'tenant-1', ACTOR, { category: '33333333-3333-3333-3333-333333333333' }, 'owner')).rejects.toThrow(message);
    expect(prisma.leadArchiveCategory.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { tenantId: 'tenant-1', id: '33333333-3333-3333-3333-333333333333' } }));
    expect(prisma.lead.update).not.toHaveBeenCalled();
  });

  it('refuses permanent delete when any selected Lead is active, missing, or from another tenant', async () => {
    const prisma = createPrisma();
    prisma.lead.findMany.mockResolvedValue([{ id: ID }]);
    const useCase = new LeadArchiveUseCase(prisma as any);

    await expect(useCase.permanentDelete([ID, ACTOR], 'tenant-1', 'owner', ACTOR)).rejects.toThrow(/One or more archived Leads were not found/);
    expect(prisma.lead.deleteMany).not.toHaveBeenCalled();
  });

  it('refuses permanent delete for Leads that already have a Deal', async () => {
    const prisma = createPrisma();
    prisma.lead.findMany.mockResolvedValue([{ id: ID }]);
    prisma.lead.count.mockResolvedValue(1);
    const useCase = new LeadArchiveUseCase(prisma as any);

    await expect(useCase.permanentDelete([ID], 'tenant-1', 'owner', ACTOR)).rejects.toThrow(/existing Deal/i);
    expect(prisma.lead.deleteMany).not.toHaveBeenCalled();
  });

  it('does not partially bulk-reactivate if one selected record is not archived', async () => {
    const prisma = createPrisma();
    prisma.lead.findFirst.mockResolvedValueOnce({ id: ID, customerId: 'customer-1', archiveCategory: 'INVALID', archiveReason: null }).mockResolvedValueOnce(null);
    prisma.lead.update.mockResolvedValue({ id: ID });
    const useCase = new LeadArchiveUseCase(prisma as any);

    await expect(useCase.bulkReactivate([ID, ACTOR], 'tenant-1', ACTOR, 'owner')).rejects.toThrow(/Archived Lead not found/);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });
});
