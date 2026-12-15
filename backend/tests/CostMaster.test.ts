import { jest } from '@jest/globals';
import { CostMasterUseCase } from '../src/usecases/cost/CostMasterUseCase.js';

type Mock = jest.Mock<(...args: any[]) => any>;
const fn = (value?: unknown): Mock => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);

function delegate(found: unknown = { id: 'x-1' }) {
  return {
    findMany: fn([]),
    count: fn(0),
    findFirst: fn(found),
    create: jest.fn(async ({ data }: any) => ({ id: 'new', ...data })),
    update: jest.fn(async ({ data }: any) => ({ id: 'x-1', ...data })),
    delete: fn({}),
  };
}

function setup(over: { exists?: unknown; duplicate?: unknown } = {}) {
  const make = () => {
    const d = delegate();
    // Panggilan findFirst: cek keberadaan (dengan id + tenantId) lalu cek duplikat (dengan nilai unik).
    d.findFirst.mockImplementation(async ({ where }: any) =>
      'name' in where || 'description' in where ? (over.duplicate ?? null) : ('exists' in over ? over.exists : { id: where.id })
    );
    return d;
  };
  const prisma = { costCategory: make(), costVendor: make(), costItemDescription: make(), costProjectCategory: { count: fn(0) }, costOut: { count: fn(0) }, costOutItem: { count: fn(0) } };
  return { prisma, useCase: new CostMasterUseCase(prisma as never) };
}

describe('CostMasterUseCase', () => {
  it('lists only the company rows with search, status, cost type and pagination', async () => {
    const { prisma, useCase } = setup();
    prisma.costCategory.count.mockResolvedValue(23);
    const result = await useCase.list('categories', 't-1', { page: 3, limit: 10, search: ' semen ', isActive: true, costType: 'BORONGAN' });
    const args = prisma.costCategory.findMany.mock.calls[0]![0];
    expect(args.where).toEqual({
      tenantId: 't-1',
      isActive: true,
      costType: 'BORONGAN',
      OR: [{ name: { contains: 'semen' } }, { description: { contains: 'semen' } }],
    });
    expect([args.skip, args.take]).toEqual([20, 10]);
    expect(args.orderBy).toEqual([{ name: 'asc' }, { id: 'asc' }]);
    expect(result.meta).toEqual({ total: 23, page: 3, limit: 10, totalPages: 3 });
  });

  it('searches vendors by name and contact, and ignores costType outside categories', async () => {
    const { prisma, useCase } = setup();
    await useCase.list('vendors', 't-1', { page: 1, limit: 10, search: 'budi', costType: 'PER_ITEM' });
    const where = prisma.costVendor.findMany.mock.calls[0]![0].where;
    expect(where.OR.map((item: object) => Object.keys(item)[0])).toEqual(['name', 'contactPerson', 'phone', 'email']);
    expect(where.costType).toBeUndefined();
  });

  it('creates rows in the actor company and records who created a category', async () => {
    const { prisma, useCase } = setup();
    await useCase.create('categories', 't-1', { name: 'Material', costType: 'PER_ITEM' }, 'u-1');
    expect(prisma.costCategory.create.mock.calls[0]![0].data).toEqual({ name: 'Material', costType: 'PER_ITEM', tenantId: 't-1', createdById: 'u-1' });
    await useCase.create('item-descriptions', 't-1', { description: 'Semen 50kg' }, 'u-1');
    expect(prisma.costItemDescription.create.mock.calls[0]![0].data).toEqual({ description: 'Semen 50kg', tenantId: 't-1' });
  });

  it('rejects duplicates within the company only', async () => {
    const { prisma, useCase } = setup({ duplicate: { id: 'other' } });
    await expect(useCase.create('vendors', 't-1', { name: 'PT Baja' })).rejects.toThrow(/Conflict: Vendor "PT Baja" already exists/);
    expect(prisma.costVendor.findFirst.mock.calls[0]![0].where).toEqual({ tenantId: 't-1', name: 'PT Baja' });
    await expect(useCase.update('vendors', 'v-1', 't-1', { name: 'PT Baja' })).rejects.toThrow(/Conflict/);
    expect(prisma.costVendor.findFirst.mock.calls.at(-1)![0].where).toEqual({ tenantId: 't-1', name: 'PT Baja', id: { not: 'v-1' } });
  });

  it('treats rows of another company as missing', async () => {
    const { prisma, useCase } = setup({ exists: null });
    await expect(useCase.update('categories', 'c-9', 't-1', { name: 'X' })).rejects.toThrow(/Kategori CBS not found/);
    await expect(useCase.remove('item-descriptions', 'd-9', 't-1')).rejects.toThrow(/Deskripsi item biaya not found/);
    expect(prisma.costCategory.findFirst.mock.calls[0]![0].where).toEqual({ id: 'c-9', tenantId: 't-1' });
    expect(prisma.costCategory.update).not.toHaveBeenCalled();
    expect(prisma.costItemDescription.delete).not.toHaveBeenCalled();
  });

  it('updates and deletes own rows', async () => {
    const { prisma, useCase } = setup();
    await useCase.update('categories', 'c-1', 't-1', { isActive: false });
    expect(prisma.costCategory.update.mock.calls[0]![0]).toEqual({ where: { id: 'c-1' }, data: { isActive: false } });
    await useCase.remove('vendors', 'v-1', 't-1');
    expect(prisma.costVendor.delete).toHaveBeenCalledWith({ where: { id: 'v-1' } });
  });

  it('keeps vendors and categories used by cost outs', async () => {
    const { prisma, useCase } = setup();
    prisma.costOut.count.mockResolvedValue(4);
    await expect(useCase.remove('vendors', 'v-1', 't-1')).rejects.toThrow('Conflict: Vendor dipakai 4 pengeluaran');
    expect(prisma.costOut.count).toHaveBeenCalledWith({ where: { vendorId: 'v-1' } });
    prisma.costOutItem.count.mockResolvedValue(1);
    await expect(useCase.remove('categories', 'c-1', 't-1')).rejects.toThrow('Conflict: Kategori CBS dipakai 1 item pengeluaran');
    expect(prisma.costVendor.delete).not.toHaveBeenCalled();
  });

  it('keeps categories that a project still uses', async () => {
    const { prisma, useCase } = setup();
    prisma.costProjectCategory.count.mockResolvedValue(2);
    await expect(useCase.remove('categories', 'c-1', 't-1')).rejects.toThrow(/Conflict: Kategori CBS masih dipakai 2 proyek/);
    expect(prisma.costProjectCategory.count).toHaveBeenCalledWith({ where: { categoryId: 'c-1' } });
    expect(prisma.costCategory.delete).not.toHaveBeenCalled();
  });
});

describe('cost master validation', () => {
  it('reads category, vendor and item description input', async () => {
    const { validateCostMasterInput } = await import('../src/presentation/validation/costMaster.js');
    expect(validateCostMasterInput('categories', { name: ' Material ', costType: 'PER_ITEM', description: '' })).toEqual({
      name: 'Material', costType: 'PER_ITEM', description: null,
    });
    expect(validateCostMasterInput('vendors', { name: 'PT Baja', phone: ' +62 812-3456 ', email: 'a@b.id', contactPerson: '' })).toEqual({
      name: 'PT Baja', phone: '+62 812-3456', email: 'a@b.id', contactPerson: null,
    });
    expect(validateCostMasterInput('item-descriptions', { description: 'Semen 50kg' })).toEqual({ description: 'Semen 50kg' });
    expect(validateCostMasterInput('categories', { isActive: false }, true)).toEqual({ isActive: false });
  });

  it('rejects bad input', async () => {
    const { validateCostMasterInput } = await import('../src/presentation/validation/costMaster.js');
    expect(() => validateCostMasterInput('categories', { name: 'A' })).toThrow(/costType is required/);
    expect(() => validateCostMasterInput('categories', { name: 'A', costType: 'HARIAN' })).toThrow(/costType must be one of/);
    expect(() => validateCostMasterInput('categories', { name: '   ', costType: 'PER_ITEM' })).toThrow(/cannot be empty/);
    expect(() => validateCostMasterInput('vendors', { name: 'A', email: 'bukan' })).toThrow(/Invalid email/);
    expect(() => validateCostMasterInput('vendors', { name: 'A', phone: 'abc' })).toThrow(/Invalid phone/);
    expect(() => validateCostMasterInput('vendors', { name: 'A', tenantId: 't-2' })).toThrow(/Unsupported field/);
    expect(() => validateCostMasterInput('item-descriptions', {}, true)).toThrow(/At least one supported field/);
  });

  it('reads list queries and unknown kinds', async () => {
    const { validateCostMasterQuery, parseCostMasterKind } = await import('../src/presentation/validation/costMaster.js');
    expect(validateCostMasterQuery('categories', { page: '2', limit: '25', search: ' a ', isActive: 'false', costType: 'BORONGAN' })).toEqual({
      page: 2, limit: 25, search: 'a', isActive: false, costType: 'BORONGAN',
    });
    expect(validateCostMasterQuery('vendors', { costType: 'BORONGAN' }).costType).toBeUndefined();
    expect(() => validateCostMasterQuery('categories', { isActive: 'ya' })).toThrow(/isActive must be/);
    expect(() => validateCostMasterQuery('categories', { limit: '500' })).toThrow(/at most 100/);
    expect(() => parseCostMasterKind('users')).toThrow(/not found/);
  });
});
