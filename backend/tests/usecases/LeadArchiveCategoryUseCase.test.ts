import { jest } from '@jest/globals';
import { dealLostCategoryId, LeadArchiveCategoryUseCase } from '../../src/usecases/crm/LeadArchiveCategoryUseCase.js';

const fn = (value?: unknown) => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);

function prisma(category: unknown) {
  const db: any = {
    leadArchiveCategory: {
      findFirst: fn(category),
      findMany: fn([{ id: 'a', isSystem: false, _count: { leads: 0 } }, { id: 'b', isSystem: false, _count: { leads: 0 } }, { id: 'lost', isSystem: true, _count: { leads: 0 } }]),
      count: fn(0),
      aggregate: fn({ _max: { sortOrder: 3 } }),
      create: fn({ id: 'new', _count: { leads: 0 } }),
      update: fn({ id: 'a', _count: { leads: 0 } }),
      delete: fn({}),
    },
  };
  db.$transaction = jest.fn(async (ops: unknown[]) => Promise.all(ops));
  return db;
}

describe('LeadArchiveCategoryUseCase', () => {
  it('scopes lookups to the tenant and appends new categories at the end', async () => {
    const db = prisma(null);
    await new LeadArchiveCategoryUseCase(db).create('tenant-1', { name: 'Double Data', color: 'blue' });
    expect(db.leadArchiveCategory.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { tenantId: 'tenant-1', name: 'Double Data' } }));
    expect(db.leadArchiveCategory.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ tenantId: 'tenant-1', sortOrder: 4 }) }));
  });

  it('hides the system category and refuses to delete used categories', async () => {
    const hidden = prisma(null);
    await expect(new LeadArchiveCategoryUseCase(hidden).update('lost', 'tenant-1', { name: 'X' })).rejects.toThrow(/not found/);
    expect(hidden.leadArchiveCategory.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'lost', tenantId: 'tenant-1', isSystem: false } }));
    await new LeadArchiveCategoryUseCase(hidden).list('tenant-1', { page: 1, limit: 10 });
    expect(hidden.leadArchiveCategory.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { tenantId: 'tenant-1', isSystem: false } }));
    await expect(new LeadArchiveCategoryUseCase(prisma({ id: 'x', isSystem: false, _count: { leads: 2 } })).remove('x', 'tenant-1')).rejects.toThrow(/deactivate it instead/);
    const db = prisma({ id: 'x', isSystem: false, _count: { leads: 0 } });
    await new LeadArchiveCategoryUseCase(db).remove('x', 'tenant-1');
    expect(db.leadArchiveCategory.delete).toHaveBeenCalledWith({ where: { id: 'x' } });
  });

  it('reorders only when every category of the tenant is listed', async () => {
    const db = prisma(null);
    await expect(new LeadArchiveCategoryUseCase(db).reorder('tenant-1', ['a', 'other-tenant'])).rejects.toThrow(/every archive category/);
    await new LeadArchiveCategoryUseCase(db).reorder('tenant-1', ['b', 'a']);
    expect(db.leadArchiveCategory.update).toHaveBeenCalledWith({ where: { id: 'b' }, data: { sortOrder: 0 } });
    // Deal Lost selalu di urutan terakhir.
    expect(db.leadArchiveCategory.update).toHaveBeenCalledWith({ where: { id: 'lost' }, data: { sortOrder: 2 } });
  });

  it('creates the Deal Lost system category on demand', async () => {
    const db = prisma(null);
    await expect(dealLostCategoryId(db, 'tenant-1')).resolves.toBe('new');
    expect(db.leadArchiveCategory.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ tenantId: 'tenant-1', code: 'DEAL_LOST', isSystem: true }) }));
  });
});
