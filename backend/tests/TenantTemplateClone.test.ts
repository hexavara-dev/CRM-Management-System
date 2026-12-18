import { jest } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Prisma } from '@prisma/client';
import { cloneTenantTemplate } from '../src/usecases/admin/tenantTemplate.js';
import { BusinessCategoryUseCase } from '../src/usecases/admin/BusinessCategoryUseCase.js';
import { SuperAdminUseCase } from '../src/usecases/admin/SuperAdminUseCase.js';
import { validateBusinessCategory, validateCompanyCreate } from '../src/presentation/validation/superAdmin.js';

type Mock = jest.Mock<(...args: any[]) => any>;
const fn = (value?: unknown): Mock => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);

const T = 'template-1';
const TARGET = 'target-1';
const now = new Date();

/** Isi company template: setiap model punya baris dengan relasi antarbaris. */
function templateRows() {
  return {
    status: [{ id: 'st-1', tenantId: T, name: 'Open', type: 'deal', isDefaultStatus: true, defaultGuard: 'deal' }],
    stage: [
      { id: 'sg-1', tenantId: T, name: 'ITJ', entityType: 'deal', isDefaultStage: true, defaultGuard: 'deal' },
      { id: 'sg-2', tenantId: T, name: 'DP', entityType: 'deal', isWonStage: true, wonGuard: 'deal' },
    ],
    stageEvidenceRequirement: [
      { id: 'ev-1', tenantId: T, stageId: 'sg-2', name: 'Bukti DP', fileTypes: ['PDF'], paymentMethods: null, isRequired: true },
    ],
    leadLabel: [{ id: 'lb-1', tenantId: T, name: 'Hot', createdAt: now, updatedAt: now }],
    leadFormTemplate: [
      { id: 'ft-1', tenantId: T, name: 'Form Properti', currentVersionId: 'fv-2', updatedById: 'user-template', createdAt: now, updatedAt: now },
    ],
    leadFormTemplateVersion: [
      { id: 'fv-1', tenantId: T, templateId: 'ft-1', version: 1, fields: [{ key: 'a' }], createdById: 'user-template', createdAt: now },
      { id: 'fv-2', tenantId: T, templateId: 'ft-1', version: 2, fields: [{ key: 'b' }], createdById: 'user-template', createdAt: now },
    ],
    source: [{ id: 'sr-1', tenantId: T, name: 'Instagram', createdAt: now }],
    leadCampaign: [{ id: 'cp-1', tenantId: T, sourceId: 'sr-1', name: 'Promo Desember', createdAt: now, updatedAt: now }],
    leadActivityType: [{ id: 'at-1', tenantId: T, name: 'Telepon', createdAt: now, updatedAt: now }],
    leadArchiveCategory: [{ id: 'ac-1', tenantId: T, code: 'DEAL_LOST', name: 'Deal Lost', isSystem: true, createdAt: now, updatedAt: now }],
    attribute: [{ id: 'a-1', tenantId: T, code: 'LT', name: 'Luas Tanah', createdAt: now, updatedAt: now }],
    characteristic: [{ id: 'c-1', tenantId: T, code: 'HOOK', name: 'Hook', createdAt: now, updatedAt: now }],
    projectFacility: [{ id: 'pf-1', tenantId: T, code: 'POOL', name: 'Kolam', createdAt: now, updatedAt: now }],
    financingBank: [{ id: 'fb-1', tenantId: T, name: 'BTN', createdAt: now, updatedAt: now }],
    financeExpenseCategory: [{ id: 'fe-1', tenantId: T, code: 'HPP', name: 'HPP', createdAt: now, updatedAt: now }],
    costCategory: [{ id: 'cc-1', tenantId: T, name: 'Material', createdById: 'user-template', createdAt: now, updatedAt: now }],
    costItemDescription: [{ id: 'ci-1', tenantId: T, description: 'Semen', createdAt: now, updatedAt: now }],
    rolePermission: [{ roleId: 'role-owner', permissionId: 'p-1' }, { roleId: 'role-custom', permissionId: 'p-2' }],
  } as Record<string, any[]>;
}

function tx(rows = templateRows()) {
  const db: Record<string, any> = {};
  for (const [model, data] of Object.entries(rows)) {
    db[model] = { findMany: fn(data), createMany: fn({ count: data.length }), update: fn({}) };
  }
  return db;
}

const created = (db: any, model: string) => db[model].createMany.mock.calls[0]?.[0].data as any[];

describe('cloneTenantTemplate', () => {
  it('menyalin semua konfigurasi ke company target dan hanya membaca baris template', async () => {
    const db = tx();
    const summary = await cloneTenantTemplate(db as never, T, TARGET);
    for (const model of Object.keys(templateRows())) {
      const where = db[model].findMany.mock.calls[0][0].where;
      expect(model === 'rolePermission' ? where : where).toEqual(model === 'rolePermission' ? { companyId: T } : { tenantId: T });
      for (const row of created(db, model)) {
        expect(row.tenantId ?? row.companyId).toBe(TARGET);
      }
    }
    expect(summary).toMatchObject({ stages: 2, stageEvidences: 1, formTemplates: 1, formTemplateVersions: 2, campaigns: 1, rolePermissions: 2 });
  });

  it('tidak ada baris baru yang masih menunjuk ID template', async () => {
    const db = tx();
    await cloneTenantTemplate(db as never, T, TARGET);
    const templateIds = new Set(Object.values(templateRows()).flat().map((row: any) => row.id).filter(Boolean));
    const written = JSON.stringify(Object.keys(templateRows()).flatMap((model) => created(db, model) ?? []));
    for (const id of templateIds) expect(written).not.toContain(`"${id}"`);
    expect(written).not.toContain(T);
  });

  it('memetakan relasi: fase → evidence, sumber → campaign, form → versi & currentVersionId', async () => {
    const db = tx();
    await cloneTenantTemplate(db as never, T, TARGET);
    const stages = created(db, 'stage');
    const won = stages.find((row) => row.name === 'DP');
    expect(created(db, 'stageEvidenceRequirement')[0].stageId).toBe(won.id);
    expect(created(db, 'stageEvidenceRequirement')[0].paymentMethods).toBe(Prisma.DbNull);

    expect(created(db, 'leadCampaign')[0].sourceId).toBe(created(db, 'source')[0].id);

    const form = created(db, 'leadFormTemplate')[0];
    const versions = created(db, 'leadFormTemplateVersion');
    expect(versions.every((row) => row.templateId === form.id)).toBe(true);
    expect(form.currentVersionId).toBeNull();
    const v2 = versions.find((row) => row.version === 2);
    expect(db.leadFormTemplate.update).toHaveBeenCalledWith({ where: { id: form.id }, data: { currentVersionId: v2.id } });
  });

  it('mengosongkan kolom user template dan membiarkan timestamp diisi database', async () => {
    const db = tx();
    await cloneTenantTemplate(db as never, T, TARGET);
    expect(created(db, 'leadFormTemplate')[0].updatedById).toBeNull();
    expect(created(db, 'leadFormTemplateVersion').every((row) => row.createdById === null)).toBe(true);
    expect(created(db, 'costCategory')[0].createdById).toBeNull();
    expect(created(db, 'leadLabel')[0]).not.toHaveProperty('createdAt');
    expect(created(db, 'status')[0]).toMatchObject({ isDefaultStatus: true, defaultGuard: 'deal' });
  });

  it('membatalkan salinan bila relasi template menunjuk baris di luar template', async () => {
    const rows = templateRows();
    rows.leadCampaign = [{ id: 'cp-1', tenantId: T, sourceId: 'source-company-lain', name: 'X' }];
    await expect(cloneTenantTemplate(tx(rows) as never, T, TARGET)).rejects.toThrow('Invalid template');
  });

  it('template kosong tidak menulis apa pun', async () => {
    const empty = Object.fromEntries(Object.keys(templateRows()).map((model) => [model, []]));
    const db = tx(empty);
    await cloneTenantTemplate(db as never, T, TARGET);
    for (const model of Object.keys(empty)) expect(db[model].createMany).not.toHaveBeenCalled();
  });

  it('tidak menyentuh data isi: lokasi/produk/unit/lead/deal', () => {
    const source = readFileSync(fileURLToPath(new URL('../src/usecases/admin/tenantTemplate.ts', import.meta.url)), 'utf8');
    for (const model of ['productCategory', 'product.', 'productUnit', 'lead.', 'customer', 'financeAccount', 'userPermission']) {
      expect(source).not.toContain(`tx.${model}`);
    }
  });
});

describe('BusinessCategoryUseCase', () => {
  function categoryDb() {
    const category = { id: 'cat-1', name: 'Properti', description: null, templateCompanyId: 'tpl-1', createdAt: now, updatedAt: now, _count: { companies: 2 } };
    const inner = {
      company: { create: fn({ id: 'tpl-1' }), update: fn({}) },
      businessCategory: { create: fn({ id: 'cat-1' }), update: fn({}) },
      status: { createMany: fn({}) },
      leadActivityType: { createMany: fn({}) },
      leadArchiveCategory: { createMany: fn({}) },
      projectFacility: { createMany: fn({}) },
      financingBank: { createMany: fn({}) },
      role: { findMany: fn([]) },
      permission: { findMany: fn([]) },
      rolePermission: { createMany: fn({}) },
    };
    const prisma = {
      businessCategory: { findUnique: fn(category), findMany: fn([category]) },
      company: { delete: fn({}) },
      $transaction: jest.fn(async (action: any) => action(inner)),
    };
    return { prisma, inner, useCase: new BusinessCategoryUseCase(prisma as never) };
  }

  it('membuat kategori bersama company template berisi data bawaan', async () => {
    const { inner, useCase } = categoryDb();
    const result = await useCase.create({ name: 'Properti', description: null });
    expect(inner.company.create).toHaveBeenCalledWith({ data: { name: 'Template – Properti', isTemplate: true }, select: { id: true } });
    expect(inner.status.createMany).toHaveBeenCalled();
    expect(inner.businessCategory.create).toHaveBeenCalledWith(expect.objectContaining({ data: { name: 'Properti', description: null, templateCompanyId: 'tpl-1' } }));
    expect(result).toMatchObject({ id: 'cat-1', companyCount: 2 });
    expect(result).not.toHaveProperty('_count');
  });

  it('nama kategori dobel → conflict', async () => {
    const { prisma, useCase } = categoryDb();
    prisma.$transaction.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' }));
    await expect(useCase.create({ name: 'Properti' })).rejects.toThrow('Conflict: Nama kategori bisnis sudah dipakai');
  });

  it('ganti nama kategori ikut mengganti nama company template', async () => {
    const { inner, useCase } = categoryDb();
    await useCase.update('cat-1', { name: 'Kontraktor' });
    expect(inner.company.update).toHaveBeenCalledWith({ where: { id: 'tpl-1' }, data: { name: 'Template – Kontraktor' } });
  });

  it('hapus kategori = hapus company template (kategori & relasi company lewat FK)', async () => {
    const { prisma, useCase } = categoryDb();
    expect(await useCase.remove('cat-1')).toEqual({ id: 'cat-1', companyCount: 2 });
    expect(prisma.company.delete).toHaveBeenCalledWith({ where: { id: 'tpl-1' } });
  });

  it('kategori tidak ada → not found', async () => {
    const { prisma, useCase } = categoryDb();
    prisma.businessCategory.findUnique.mockResolvedValue(null);
    await expect(useCase.remove('x')).rejects.toThrow('not found');
  });
});

describe('createCompany dengan kategori bisnis', () => {
  function companyDb(category: unknown) {
    const inner: Record<string, any> = {
      businessCategory: { findUnique: fn(category) },
      company: { create: fn({ id: 'new-co', name: 'PT Baru' }) },
      user: { create: fn({ id: 'owner-1' }) },
      status: { createMany: fn({}), findMany: fn([]) },
      leadActivityType: { createMany: fn({}), findMany: fn([]) },
      leadArchiveCategory: { createMany: fn({}), findMany: fn([]) },
      projectFacility: { createMany: fn({}), findMany: fn([]) },
      financingBank: { createMany: fn({}), findMany: fn([]) },
      role: { findMany: fn([]) },
      permission: { findMany: fn([]) },
      rolePermission: { createMany: fn({}), findMany: fn([]) },
    };
    for (const model of ['stage', 'stageEvidenceRequirement', 'leadLabel', 'leadFormTemplate', 'leadFormTemplateVersion', 'source', 'leadCampaign', 'attribute', 'characteristic', 'financeExpenseCategory', 'costCategory', 'costItemDescription']) {
      inner[model] = { findMany: fn([]), createMany: fn({}) };
    }
    const prisma = { user: { findUnique: fn(null), findFirst: fn(null) }, $transaction: jest.fn(async (action: any) => action(inner)) };
    return { inner, useCase: new SuperAdminUseCase(prisma as never) };
  }
  const admin = { name: 'Admin', email: 'admin@baru.id', password: 'rahasia123' };

  it('menyalin dari template kategori, bukan data bawaan', async () => {
    const { inner, useCase } = companyDb({ id: 'cat-1', templateCompanyId: 'tpl-1' });
    await useCase.createCompany('PT Baru', admin, {}, 'cat-1');
    expect(inner.company.create.mock.calls[0][0].data).toMatchObject({ name: 'PT Baru', businessCategoryId: 'cat-1' });
    expect(inner.status.findMany).toHaveBeenCalledWith({ where: { tenantId: 'tpl-1' } });
    expect(inner.leadActivityType.createMany).not.toHaveBeenCalled();
  });

  it('tanpa kategori tetap memakai data bawaan', async () => {
    const { inner, useCase } = companyDb(null);
    await useCase.createCompany('PT Baru', admin);
    expect(inner.businessCategory.findUnique).not.toHaveBeenCalled();
    expect(inner.leadActivityType.createMany).toHaveBeenCalled();
    expect(inner.company.create.mock.calls[0][0].data).not.toHaveProperty('businessCategoryId');
  });

  it('kategori tidak ada → not found, company tidak dibuat', async () => {
    const { inner, useCase } = companyDb(null);
    await expect(useCase.createCompany('PT Baru', admin, {}, '00000000-0000-4000-8000-000000000000')).rejects.toThrow('not found');
    expect(inner.company.create).not.toHaveBeenCalled();
  });
});

describe('validasi kategori bisnis', () => {
  it('nama wajib saat membuat, opsional saat mengubah', () => {
    expect(validateBusinessCategory({ name: '  Properti ', description: '' })).toEqual({ name: 'Properti', description: null });
    expect(() => validateBusinessCategory({ description: 'x' })).toThrow('name is required');
    expect(validateBusinessCategory({ description: 'Bisnis properti' }, { partial: true })).toEqual({ description: 'Bisnis properti' });
    expect(() => validateBusinessCategory({ name: '   ' }, { partial: true })).toThrow('name cannot be empty');
  });

  it('businessCategoryId pada pembuatan company harus UUID atau kosong', () => {
    const base = { name: 'PT Baru', adminName: 'Admin', adminEmail: 'a@b.id', adminPassword: 'rahasia123' };
    expect(validateCompanyCreate(base).businessCategoryId).toBeNull();
    expect(validateCompanyCreate({ ...base, businessCategoryId: '' }).businessCategoryId).toBeNull();
    expect(validateCompanyCreate({ ...base, businessCategoryId: '00000000-0000-4000-8000-000000000001' }).businessCategoryId).toBe('00000000-0000-4000-8000-000000000001');
    expect(() => validateCompanyCreate({ ...base, businessCategoryId: 'bukan-uuid' })).toThrow('Invalid businessCategoryId');
  });
});

describe('route kategori bisnis', () => {
  it('semua endpoint hanya untuk super admin', () => {
    const source = readFileSync(fileURLToPath(new URL('../src/index.ts', import.meta.url)), 'utf8');
    const lines = source.split('\n').filter((line) => line.includes("'/api/admin/business-categories"));
    expect(lines).toHaveLength(4);
    for (const line of lines) expect(line).toContain('authMiddleware, superAdminOnly');
  });
});
