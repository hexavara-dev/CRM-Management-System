import type { IRepository } from '../src/domain/repositories/IRepository.js';
import { DealUseCases } from '../src/usecases/deal/DealUseCases.js';
import { jest } from '@jest/globals';

class MockRepository implements IRepository<any> {
  constructor(public items: any[] = []) {}

  get delegate() {
    return {
      findUnique: async ({ where }: any) => this.findById(where.id),
    };
  }

  async create(data: any) {
    this.items.push(data);
    return data;
  }

  async findById(id: string) {
    return this.items.find((item) => item.id === id) ?? null;
  }

  async findOne(where: any) {
    return (
      this.items.find((item) =>
        Object.entries(where).every(([key, value]) => item[key] === value)
      ) ?? null
    );
  }

  async update(id: string, data: any) {
    const item = await this.findById(id);
    if (!item) throw new Error('Not found');
    Object.assign(item, data);
    return item;
  }

  async delete(id: string) {
    const item = await this.findById(id);
    if (!item) throw new Error('Not found');
    return item;
  }

  async findAll() {
    return this.items;
  }
}

describe('DealUseCases.updateDeal', () => {
  it('rejects stage changes that bypass the transition workflow', async () => {
    const dealRepo = new MockRepository([
      { id: 'deal-1', tenantId: 'tenant-1', stageId: 'stage-1', amount: 750000 },
    ]);
    const stageRepo = new MockRepository([
      { id: 'stage-2', tenantId: 'tenant-1', entityType: 'deal' },
    ]);
    const useCases = new DealUseCases(
      dealRepo,
      undefined,
      undefined,
      undefined,
      stageRepo
    );

    await expect(useCases.updateDeal(
      'deal-1',
      { stageId: 'stage-2' },
      'tenant-1'
    )).rejects.toThrow(/stage transition workflow/i);
    expect(dealRepo.items[0]?.amount).toBe(750000);
  });

  it('rejects a stage owned by another tenant', async () => {
    const dealRepo = new MockRepository([
      { id: 'deal-1', tenantId: 'tenant-1', stageId: 'stage-1', amount: 750000 },
    ]);
    const stageRepo = new MockRepository([
      { id: 'stage-2', tenantId: 'tenant-2', entityType: 'deal' },
    ]);
    const useCases = new DealUseCases(
      dealRepo,
      undefined,
      undefined,
      undefined,
      stageRepo
    );

    await expect(
      useCases.updateDeal('deal-1', { stageId: 'stage-2' }, 'tenant-1')
    ).rejects.toThrow('Stage not found');
  });
});

describe('DealUseCases.deleteDeal', () => {
  it('never deletes a deal from another tenant', async () => {
    const repository = new MockRepository([{ id: 'deal-1', tenantId: 'tenant-a' }]);
    const useCases = new DealUseCases(repository);
    await expect(useCases.deleteDeal('deal-1', 'tenant-b')).rejects.toThrow('Deal not found');
  });

  it('removes tenant-owned child data while preserving inventory history', async () => {
    const recordUpdateMany = jest.fn().mockResolvedValue({ count: 1 });
    const attachmentDeleteMany = jest.fn().mockResolvedValue({ count: 2 });
    const demote = jest.fn().mockResolvedValue({ count: 1 });
    const deal = {
      id: 'deal-1', tenantId: 'tenant-1', customerId: 'customer-1', isDeal: true,
      preDealState: { assignedUserId: null, sourceId: null, stageId: null, statusId: null, type: null, evidenceGrandfatheredStageIds: null },
      unitId: null, unitClaimed: false, stageId: null, statusId: null, amount: null,
      refCode: 'DEAL-1', dealType: null, expectedAmount: null, currency: 'IDR', expectedClosingDate: null,
      closingDate: null, lostReason: null, lostNotes: null, paymentMethod: 'CASH', bankName: null,
      dealNotes: null, financingBankId: null, dealCreatedAt: new Date(), updatedAt: new Date(), confirmedAt: null,
      dealEvidenceGrandfatheredStageIds: null, assignedUserId: null, sourceId: null, converted: true,
      convertedDate: new Date(), createdAt: new Date(), projectId: null, productVariantId: null, priority: 'MEDIUM',
      type: null, budget: null, needsNotes: null, customer: {}, source: null, stage: null, status: null,
      assignedUser: null, unit: null, financingBank: null, dealActivities: [], dealAttachments: [], dealPayments: [], dealLostRequests: [],
    };
    const transaction = jest.fn(async (callback: (tx: any) => Promise<any>) =>
      callback({
        record: { updateMany: recordUpdateMany },
        attachment: { deleteMany: attachmentDeleteMany },
        lead: { updateMany: demote, findFirst: jest.fn().mockResolvedValue(deal) },
        user: { findFirst: jest.fn().mockResolvedValue(null) },
        source: { findFirst: jest.fn().mockResolvedValue(null) },
        stage: { findFirst: jest.fn().mockResolvedValue(null) },
        status: { findFirst: jest.fn().mockResolvedValue(null) },
        dealActivity: { deleteMany: jest.fn().mockResolvedValue({ count: 1 }) },
        dealPayment: { deleteMany: jest.fn().mockResolvedValue({ count: 1 }) },
        dealLostRequest: { deleteMany: jest.fn().mockResolvedValue({ count: 1 }) },
      })
    );
    const prisma = {
      lead: { findFirst: jest.fn().mockResolvedValue(deal) },
      $transaction: transaction,
    } as any;
    const useCases = new DealUseCases(
      new MockRepository(),
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      prisma
    );

    const result = await useCases.deleteDeal('deal-1', 'tenant-1');

    expect(recordUpdateMany).toHaveBeenCalledWith({
      where: { dealId: 'deal-1', deal: { tenantId: 'tenant-1' } },
      data: { dealId: null },
    });
    expect(attachmentDeleteMany).toHaveBeenCalledWith({
      where: { dealId: 'deal-1', tenantId: 'tenant-1' },
    });
    expect(demote).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { id: 'deal-1', tenantId: 'tenant-1', isDeal: true },
      data: expect.objectContaining({ isDeal: false, converted: false }),
    }));
    expect(result.id).toBe('deal-1');
  });
});

describe('DealUseCases.getAllDeals label prospek', () => {
  function setup() {
    const row = {
      id: 'deal-1', tenantId: 'tenant-1', customerId: 'c-1', createdAt: new Date('2026-12-01T00:00:00Z'), dealCreatedAt: new Date('2026-12-02T00:00:00Z'),
      dealAttachments: [],
      labelAssignments: [{ label: { id: 'label-hot', name: 'Hot', color: 'red', icon: null } }],
    };
    const findMany = jest.fn<(...args: any[]) => any>().mockImplementation(async (args: any) => (args.select ? [] : [row]));
    const prisma: any = {
      lead: { findMany, count: jest.fn<(...args: any[]) => any>().mockResolvedValue(1) },
      dealActivity: { groupBy: jest.fn<(...args: any[]) => any>().mockResolvedValue([]) },
    };
    const useCases = new DealUseCases({} as never, undefined, undefined, undefined, undefined, undefined, prisma as never);
    return { useCases, findMany };
  }

  it('memfilter berdasarkan label prospek milik tenant dan mengirim labels di daftar', async () => {
    const { useCases, findMany } = setup();
    const result = await useCases.getAllDeals('tenant-1', 1, 10, { labelId: 'label-hot' });
    const listWhere = findMany.mock.calls[0]![0].where;
    expect(listWhere.AND[0]).toMatchObject({ tenantId: 'tenant-1', isDeal: true, labelAssignments: { some: { tenantId: 'tenant-1', labelId: 'label-hot' } } });
    expect(findMany.mock.calls[0]![0].include.labelAssignments).toBeDefined();
    expect(result.data[0]).toMatchObject({ id: 'deal-1', labels: [{ id: 'label-hot', name: 'Hot' }] });
  });

  it('tanpa labelId tidak menambah filter label', async () => {
    const { useCases, findMany } = setup();
    await useCases.getAllDeals('tenant-1', 1, 10, {});
    expect(findMany.mock.calls[0]![0].where.AND[0].labelAssignments).toBeUndefined();
  });
});
