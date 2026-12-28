import { jest } from '@jest/globals';
import { Prisma } from '@prisma/client';
import { validateCostAddendumDocument, validateCostAddendumInput } from '../src/presentation/validation/costAddendum.js';
import { validateCostTerminInput } from '../src/presentation/validation/costTermin.js';
import { CostAddendumUseCase } from '../src/usecases/cost/CostAddendumUseCase.js';
import type { CostWbsActor } from '../src/usecases/cost/CostWbsUseCase.js';
import { contractValueOf } from '../src/usecases/cost/costContract.js';

type Mock = jest.Mock<(...args: any[]) => any>;
const fn = (value?: unknown): Mock => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);

const PM: CostWbsActor = { tenantId: 't-1', userId: 'u-pm', seeAll: true, canManage: true };
const MANDOR: CostWbsActor = { tenantId: 't-1', userId: 'u-md', seeAll: false, canManage: false };

const row = (id: string, number: string, date: string, value: string, documentFileUrl: string | null = null) => ({
  id,
  number,
  date: new Date(`${date}T00:00:00Z`),
  changes: ['Penambahan area pekerjaan'],
  contractValue: value,
  documentFileName: documentFileUrl ? 'add.pdf' : null,
  documentFileUrl,
  documentFileType: documentFileUrl ? 'application/pdf' : null,
});
const INPUT = { number: 'ADD-003', date: new Date('2026-08-01T00:00:00Z'), changes: ['Perpanjangan waktu'], contractValue: 1_200_000 };
const DOC = { originalname: 'adendum 3.pdf', mimetype: 'application/pdf', buffer: Buffer.from('pdf') };

function setup(over: { project?: unknown; rows?: unknown[]; taken?: unknown; existing?: unknown; legacy?: string; createError?: unknown } = {}) {
  const rows = over.rows ?? [];
  const storage = {
    upload: fn({}),
    getPublicUrl: jest.fn((path: string) => ({ publicUrl: `/uploads/${path}` })),
    getFilePathFromPublicUrl: jest.fn((url: string) => url.replace('/uploads/', '')),
    remove: fn({}),
  };
  const prisma: any = {
    costProject: { findFirst: fn('project' in over ? over.project : { id: 'p-1', name: 'Gudang', budget: '1000000.00' }) },
    costAddendum: {
      findMany: fn(rows),
      // findFirst: nilai kontrak terbaru (orderBy), cek nomor (number), atau adendum yang diubah (id).
      findFirst: jest.fn(async (args: any) => {
        if (args.orderBy) return rows.at(-1) ?? null;
        if (args.where.number) return over.taken ?? null;
        return 'existing' in over ? over.existing : { id: 'a-1', documentFileUrl: null };
      }),
      aggregate: fn({ _max: { sequence: 2 } }),
      create: over.createError ? jest.fn<(...args: any[]) => any>().mockRejectedValue(over.createError) : fn({}),
      update: fn({}),
      delete: fn({}),
    },
    costTermin: { aggregate: fn({ _sum: { nominal: over.legacy ?? null } }) },
  };
  return { prisma, storage, useCase: new CostAddendumUseCase(prisma as never, storage as never) };
}

describe('CostAddendumUseCase', () => {
  it('lists addendums with the change from the previous contract value and the current contract value', async () => {
    const { useCase } = setup({ rows: [row('a-1', 'ADD-001', '2026-04-15', '1040000.00', '/uploads/a.pdf'), row('a-2', 'ADD-002', '2026-07-20', '1040000.00')] });
    const result = await useCase.list(PM, 'p-1');
    expect(result.addendums.map((item) => [item.no, item.number, item.date, item.contractValue, item.change, item.changePercent])).toEqual([
      [1, 'ADD-001', '2026-04-15', '1040000.00', '40000.00', '4.00'],
      [2, 'ADD-002', '2026-07-20', '1040000.00', '0.00', '0.00'],
    ]);
    expect(result.addendums[0]!.document).toEqual({ name: 'add.pdf', url: '/uploads/a.pdf', type: 'application/pdf' });
    expect(result.addendums[1]!.document).toBeNull();
    expect(result.summary).toEqual({ budget: '1000000.00', contractValue: '1040000.00', totalChange: '40000.00' });
  });

  it('falls back to the budget and keeps legacy addendum termins in the contract value', async () => {
    const { prisma } = setup({ legacy: '150000.00' });
    expect((await contractValueOf(prisma, 'p-1', '1000000.00')).toFixed(2)).toBe('1150000.00');
    const latest = setup({ rows: [row('a-1', 'ADD-001', '2026-04-15', '900000.00')] });
    expect((await contractValueOf(latest.prisma, 'p-1', '1000000.00')).toFixed(2)).toBe('900000.00');
  });

  it('creates an addendum at the end with its document', async () => {
    const { prisma, storage, useCase } = setup();
    await useCase.create(PM, 'p-1', INPUT, DOC);
    expect(storage.upload.mock.calls[0]![0]).toMatch(/^t-1\/cost\/p-1\/addendum\/\d+_adendum_3\.pdf$/);
    expect(prisma.costAddendum.create.mock.calls[0]![0].data).toMatchObject({
      projectId: 'p-1',
      sequence: 3,
      number: 'ADD-003',
      changes: ['Perpanjangan waktu'],
      contractValue: 1_200_000,
      documentFileName: 'adendum 3.pdf',
      documentFileType: 'application/pdf',
      createdById: 'u-pm',
    });
  });

  it('rejects a number already used in the project and removes the uploaded file on a race', async () => {
    const taken = setup({ taken: { id: 'a-9' } });
    await expect(taken.useCase.create(PM, 'p-1', INPUT, DOC)).rejects.toThrow(/Conflict: nomor adendum ADD-003/);
    expect(taken.storage.upload).not.toHaveBeenCalled();
    const race = setup({ createError: new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' }) });
    await expect(race.useCase.create(PM, 'p-1', INPUT, DOC)).rejects.toThrow(/Conflict: nomor adendum/);
    expect(race.storage.remove).toHaveBeenCalledTimes(1);
  });

  it('replaces or removes the document on update and deletes the old file', async () => {
    const replaced = setup({ existing: { id: 'a-1', documentFileUrl: '/uploads/old.pdf' } });
    await replaced.useCase.update(PM, 'p-1', 'a-1', INPUT, DOC);
    expect(replaced.prisma.costAddendum.update.mock.calls[0]![0].data.documentFileName).toBe('adendum 3.pdf');
    expect(replaced.storage.remove).toHaveBeenCalledWith(['old.pdf']);

    const cleared = setup({ existing: { id: 'a-1', documentFileUrl: '/uploads/old.pdf' } });
    await cleared.useCase.update(PM, 'p-1', 'a-1', INPUT, undefined, true);
    expect(cleared.prisma.costAddendum.update.mock.calls[0]![0].data).toMatchObject({ documentFileName: null, documentFileUrl: null, documentFileType: null });
    expect(cleared.storage.remove).toHaveBeenCalledWith(['old.pdf']);

    const kept = setup({ existing: { id: 'a-1', documentFileUrl: '/uploads/old.pdf' } });
    await kept.useCase.update(PM, 'p-1', 'a-1', INPUT);
    expect(kept.prisma.costAddendum.update.mock.calls[0]![0].data).not.toHaveProperty('documentFileUrl');
    expect(kept.storage.remove).not.toHaveBeenCalled();
  });

  it('deletes an addendum with its document', async () => {
    const { prisma, storage, useCase } = setup({ existing: { id: 'a-1', documentFileUrl: '/uploads/old.pdf' } });
    await useCase.remove(PM, 'p-1', 'a-1');
    expect(prisma.costAddendum.delete).toHaveBeenCalledWith({ where: { id: 'a-1' } });
    expect(storage.remove).toHaveBeenCalledWith(['old.pdf']);
  });

  it('scopes to the company and membership, requires the manage permission, and hides other projects', async () => {
    const { prisma, useCase } = setup();
    await useCase.list(MANDOR, 'p-1');
    expect(prisma.costProject.findFirst.mock.calls[0]![0].where).toEqual({ id: 'p-1', tenantId: 't-1', members: { some: { userId: 'u-md' } } });
    await expect(useCase.create(MANDOR, 'p-1', INPUT)).rejects.toThrow(/Unauthorized/);
    const hidden = setup({ project: null });
    await expect(hidden.useCase.list(PM, 'p-9')).rejects.toThrow(/Proyek not found/);
    const missing = setup({ existing: null });
    await expect(missing.useCase.remove(PM, 'p-1', 'a-x')).rejects.toThrow(/Adendum not found/);
  });
});

describe('validateCostAddendumInput', () => {
  const body = (over: Record<string, string> = {}) => ({ number: ' ADD-001 ', date: '2026-04-15', changes: '["Penambahan area", " ", "Penyesuaian jadwal"]', contractValue: '52000000000', ...over });

  it('trims fields, drops empty changes, and reads the remove flag', () => {
    expect(validateCostAddendumInput(body({ removeDocument: 'true' }))).toEqual({
      number: 'ADD-001',
      date: new Date('2026-04-15T00:00:00Z'),
      changes: ['Penambahan area', 'Penyesuaian jadwal'],
      contractValue: 52_000_000_000,
      removeDocument: true,
    });
  });

  it('rejects bad dates, changes, and contract values', () => {
    expect(() => validateCostAddendumInput(body({ date: '2026-02-30' }))).toThrow(/YYYY-MM-DD/);
    expect(() => validateCostAddendumInput(body({ changes: 'not json' }))).toThrow(/daftar perubahan/);
    expect(() => validateCostAddendumInput(body({ changes: '[" "]' }))).toThrow(/minimal satu/);
    expect(() => validateCostAddendumInput(body({ changes: JSON.stringify(['x'.repeat(256)]) }))).toThrow(/255 karakter/);
    expect(() => validateCostAddendumInput(body({ contractValue: '0' }))).toThrow(/lebih dari 0/);
    expect(() => validateCostAddendumInput(body({ contractValue: '1.234' }))).toThrow(/2 angka/);
    expect(() => validateCostAddendumInput(body({ number: '  ' }))).toThrow(/number cannot be empty/);
  });

  it('accepts only PDF or image documents', () => {
    expect(validateCostAddendumDocument(undefined)).toBeUndefined();
    expect(() => validateCostAddendumDocument({ originalname: 'a.docx', mimetype: 'application/msword', buffer: Buffer.from('') } as never)).toThrow(/PDF, JPG/);
  });

  it('no longer creates addendums as termins', () => {
    expect(() => validateCostTerminInput({ category: 'ADENDUM', nominal: 100 })).toThrow(/tab Adendum/);
  });
});
