import { jest } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  assignFieldKeys,
  LeadFormTemplateUseCase,
  systemField,
  withStandardFields,
  type FormField,
} from '../src/usecases/crm/LeadFormTemplateUseCase.js';
import { DealFormUseCase, STANDARD_DEAL_FORM } from '../src/usecases/crm/DealFormUseCase.js';
import { CreateDealUseCase } from '../src/usecases/deal/CreateDealUseCase.js';
import { parseFormTemplateFilters, validateFormTemplateCreate } from '../src/presentation/validation/crm/leadFormTemplate.js';
import { parseCreateDeal } from '../src/presentation/validation/crm/createDeal.js';

type Mock = jest.Mock<(...args: any[]) => any>;
const fn = (value?: unknown): Mock => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');

const ALWAYS = ['deal_lead', 'deal_project', 'deal_unit', 'deal_amount', 'deal_payment', 'deal_closing', 'deal_stage'];
const custom = (label: string, extra: Partial<FormField> = {}) => ({
  label,
  type: 'TEXT' as const,
  required: false,
  placeholder: null,
  helpText: null,
  options: null,
  ...extra,
});

describe('katalog field form Deal', () => {
  it('field Deal yang selalu ada ditambahkan bila tidak dikirim; Catatan boleh dihapus', () => {
    const keys = assignFieldKeys([custom('Nomor SPK')], 'deal').map((field) => field.key);
    expect(keys).toEqual([...ALWAYS, 'nomor_spk']);
    expect(keys).not.toContain('deal_notes');
  });

  it('field sistem Deal tetap wajib; label dan urutan yang dikirim mengikuti klien', () => {
    const fields = assignFieldKeys(
      [{ ...systemField('deal_amount'), label: 'Harga Jual', required: false }, { ...systemField('deal_lead') }],
      'deal',
    );
    const sent = fields.filter((f) => f.key === 'deal_amount' || f.key === 'deal_lead');
    expect(sent.map((f) => [f.key, f.label, f.required])).toEqual([
      ['deal_amount', 'Harga Jual', true],
      ['deal_lead', 'Lead', true],
    ]);
  });

  it('kunci field Lead dan Deal tidak bisa saling dipakai', () => {
    expect(() => assignFieldKeys([{ ...custom('Nama'), key: 'name' }], 'deal')).toThrow('reserved');
    expect(() => assignFieldKeys([{ ...custom('Harga'), key: 'deal_amount' }], 'lead')).toThrow('reserved');
    expect(() => assignFieldKeys([custom('Unit Lain', { type: 'UNIT' })], 'deal')).toThrow('only available for system fields');
  });

  it('versi lama tanpa field Deal wajib dilengkapi saat dibaca; Lead tidak terpengaruh', () => {
    expect(withStandardFields([], 'deal').map((f) => f.key)).toEqual(ALWAYS);
    expect(withStandardFields([]).map((f) => f.key)).toEqual(['name', 'phone', 'email', 'lead_source', 'assigned_sales']);
  });

  it('template standar sama dengan form Tambah Deal sekarang', () => {
    const keys = assignFieldKeys(STANDARD_DEAL_FORM, 'deal').filter((f) => f.type !== 'SECTION').map((f) => f.key);
    expect(keys).toEqual([...ALWAYS, 'deal_notes']);
  });
});

function formDb(over: { template?: unknown; version?: unknown; count?: number } = {}) {
  const tx = {
    leadFormTemplate: { create: fn({ id: 'dt-1' }), update: fn({}) },
    leadFormTemplateVersion: { create: fn({ id: 'dv-1' }) },
  };
  const db = {
    leadFormTemplate: {
      count: fn(over.count ?? 0),
      findFirst: fn('template' in over ? over.template : { id: 'dt-1', name: 'Form Deal', currentVersionId: 'dv-1' }),
    },
    leadFormTemplateVersion: {
      findFirst: fn('version' in over ? over.version : { id: 'dv-1', version: 1, fields: assignFieldKeys(STANDARD_DEAL_FORM, 'deal') }),
      updateMany: fn({ count: 1 }),
    },
    lead: { findFirst: fn({ dealFormTemplateVersionId: null }) },
    $transaction: jest.fn(async (action: any) => action(tx)),
  };
  return { db, tx, forms: new DealFormUseCase(db as never) };
}

describe('DealFormUseCase', () => {
  it('membuat template Deal standar saat company belum punya, lalu memakainya', async () => {
    const { db, tx, forms } = formDb();
    db.leadFormTemplate.findFirst.mockResolvedValueOnce(null);
    const form = await forms.defaultForm('t-1', 'u-1');
    expect(db.leadFormTemplate.count).toHaveBeenCalledWith({ where: { tenantId: 't-1', entityType: 'deal' } });
    expect(tx.leadFormTemplate.create.mock.calls[0]![0].data).toMatchObject({ entityType: 'deal', isDefault: true, defaultGuard: 'default' });
    expect(db.leadFormTemplate.findFirst).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { tenantId: 't-1', entityType: 'deal', isDefault: true, isActive: true } }),
    );
    expect(form.versionId).toBe('dv-1');
  });

  it('tidak membuat template standar bila company sudah punya template Deal', async () => {
    const { db, tx, forms } = formDb({ count: 2 });
    db.leadFormTemplate.findFirst.mockResolvedValue(null);
    await expect(forms.defaultForm('t-1', 'u-1')).rejects.toThrow('Default deal form template not found');
    expect(tx.leadFormTemplate.create).not.toHaveBeenCalled();
  });

  it('menolak form usang dan memvalidasi custom field', async () => {
    const fields = assignFieldKeys([...STANDARD_DEAL_FORM, custom('Nomor SPK', { required: true })], 'deal');
    const { forms } = formDb({ version: { id: 'dv-2', version: 2, fields } });
    const creator = { tenantId: 't-1', userId: 'u-1' };
    await expect(forms.valuesForCreate(creator, { templateVersionId: 'dv-1' })).rejects.toThrow('(conflict)');
    await expect(forms.valuesForCreate(creator, { customValues: {} })).rejects.toThrow('Nomor SPK is required');
    await expect(forms.valuesForCreate(creator, { customValues: { nomor_spk: 'A', lain: 1 } })).rejects.toThrow('Unsupported field');
    expect(await forms.valuesForCreate(creator, { templateVersionId: 'dv-2', customValues: { nomor_spk: ' SPK-1 ' }, notes: ' ok ' })).toEqual({
      versionId: 'dv-2',
      customValues: { nomor_spk: 'SPK-1' },
      notes: 'ok',
    });
  });

  it('Catatan mengikuti template: dihapus = tidak disimpan, wajib = harus diisi', async () => {
    const creator = { tenantId: 't-1', userId: 'u-1' };
    const without = formDb({ version: { id: 'dv-1', version: 1, fields: assignFieldKeys([], 'deal') } });
    expect((await without.forms.valuesForCreate(creator, { notes: 'abaikan' })).notes).toBeNull();
    const required = assignFieldKeys([{ ...systemField('deal_notes'), required: true }], 'deal');
    const withRequired = formDb({ version: { id: 'dv-1', version: 1, fields: required } });
    await expect(withRequired.forms.valuesForCreate(creator, { notes: '  ' })).rejects.toThrow('Catatan is required');
  });

  it('edit Deal memakai versi saat Deal dibuat dan menguncinya; Catatan dibiarkan bila template tanpa Catatan', async () => {
    const { db, forms } = formDb({ version: { id: 'dv-old', version: 1, fields: assignFieldKeys([custom('Nomor SPK')], 'deal') } });
    const result = await forms.valuesForUpdate('t-1', { dealFormTemplateVersionId: 'dv-old' }, { customValues: { nomor_spk: 'X' }, notes: 'baru' });
    expect(result).toEqual({ versionId: 'dv-old', customValues: { nomor_spk: 'X' } });
    expect(db.leadFormTemplateVersion.updateMany).toHaveBeenCalledWith({ where: { id: 'dv-old', tenantId: 't-1', isLocked: false }, data: { isLocked: true } });
  });

  it('form edit hanya untuk Deal milik company', async () => {
    const { db, forms } = formDb();
    db.lead.findFirst.mockResolvedValue(null);
    await expect(forms.formForDeal('t-1', 'deal-x')).rejects.toThrow('Deal not found');
    expect(db.lead.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'deal-x', tenantId: 't-1', isDeal: true, isDeleted: false } }));
  });
});

describe('template form per entity', () => {
  function templateDb() {
    const tx = {
      leadFormTemplate: { create: fn({ id: 'f-1' }), update: fn({}), updateMany: fn({}) },
      leadFormTemplateVersion: { create: fn({ id: 'v-1' }) },
    };
    const db = {
      leadFormTemplate: {
        findFirst: jest.fn<(...args: any[]) => any>().mockResolvedValueOnce(null).mockResolvedValue({ id: 'f-1', entityType: 'deal', name: 'Form Deal KPR', currentVersionId: 'v-1', updatedBy: null }),
        findMany: fn([]),
        count: fn(0),
      },
      leadFormTemplateVersion: { findMany: fn([{ id: 'v-1', version: 1, isLocked: false, fields: [] }]) },
      $transaction: jest.fn(async (action: any) => action(tx)),
    };
    return { db, tx, useCase: new LeadFormTemplateUseCase(db as never) };
  }

  it('template Deal: nama dan default dicek per entity, opsi buat Deal selalu mati', async () => {
    const { db, tx, useCase } = templateDb();
    const created = await useCase.create(
      { tenantId: 't-1', userId: 'u-1' },
      { entityType: 'deal', name: 'Form Deal KPR', icon: 'home', color: '#0b63f6', isDefault: true, showDealCreationOption: true, fields: [] },
    );
    expect(db.leadFormTemplate.findFirst.mock.calls[0]![0].where).toMatchObject({ tenantId: 't-1', entityType: 'deal', name: 'Form Deal KPR' });
    expect(tx.leadFormTemplate.updateMany.mock.calls[0]![0].where).toMatchObject({ tenantId: 't-1', entityType: 'deal', isDefault: true });
    expect(tx.leadFormTemplate.create.mock.calls[0]![0].data).toMatchObject({ entityType: 'deal', showDealCreationOption: false });
    expect(tx.leadFormTemplateVersion.create.mock.calls[0]![0].data.fields.map((f: FormField) => f.key)).toEqual(ALWAYS);
    expect(created).toMatchObject({ entityType: 'deal' });
  });

  it('daftar template disaring per entity (default lead)', async () => {
    const { db, useCase } = templateDb();
    await useCase.list('t-1', { entity: 'deal', page: 1, limit: 10 });
    await useCase.list('t-1', { page: 1, limit: 10 });
    expect(db.leadFormTemplate.findMany.mock.calls.map((call) => call[0].where.entityType)).toEqual(['deal', 'lead']);
  });

  it('validasi request: entity hanya lead/deal', () => {
    const base = { name: 'Form', icon: 'home', color: '#3B82F6' };
    expect(validateFormTemplateCreate(base).entityType).toBe('lead');
    expect(validateFormTemplateCreate({ ...base, entityType: 'deal' }).entityType).toBe('deal');
    expect(() => validateFormTemplateCreate({ ...base, entityType: 'viewing' })).toThrow();
    expect(parseFormTemplateFilters({ entity: 'deal' })).toEqual({ entity: 'deal' });
    expect(() => parseFormTemplateFilters({ entity: 'x' })).toThrow('entity must be lead or deal');
  });
});

describe('Tambah/Edit Deal dengan template', () => {
  const body = {
    leadId: 'l-1',
    unitId: 'u-1',
    amount: 100,
    paymentMethod: 'CASH',
    expectedClosingDate: '2099-01-01',
    documents: [],
  };

  it('payload membawa versi template dan custom field', () => {
    expect(parseCreateDeal({ ...body, templateVersionId: 'dv-1', customValues: { nomor_spk: 'A' } })).toMatchObject({
      templateVersionId: 'dv-1',
      customValues: { nomor_spk: 'A' },
    });
    expect(parseCreateDeal(body)).not.toHaveProperty('customValues');
    expect(() => parseCreateDeal({ ...body, customValues: ['x'] })).toThrow('customValues must be an object');
  });

  it('Deal baru menyimpan versi template, custom field, dan mengunci versinya', async () => {
    const tx: Record<string, any> = {
      lead: { updateMany: fn({ count: 1 }), findUniqueOrThrow: fn({ id: 'l-1' }) },
      productUnit: { findFirst: fn({ id: 'u-1', status: 'AVAILABLE', product: { isActive: true } }), updateMany: fn({ count: 1 }) },
      reservation: { findFirst: fn(null), create: fn({}), findMany: fn([]), updateMany: fn({}) },
      attachment: { createMany: fn({}) },
      leadActivity: { create: fn({}) },
      auditLog: { create: fn({}) },
    };
    const prisma = {
      lead: { findFirst: fn({ id: 'l-1', customerId: 'c-1', assignedUserId: 's-1', sourceId: null, stageId: null, statusId: null, type: null, evidenceGrandfatheredStageIds: null }) },
      stage: { findFirst: fn({ id: 'st-1', evidences: [] }) },
      status: { findFirst: fn({ id: 'open' }) },
      financingBank: { findFirst: fn(null) },
      reservation: { findMany: fn([]) },
      $transaction: jest.fn(async (action: any) => action(tx)),
    };
    const dealForm = { valuesForCreate: fn({ versionId: 'dv-3', customValues: { nomor_spk: 'A' }, notes: null }), lockVersion: fn({ count: 1 }) };
    const useCase = new CreateDealUseCase(prisma as never, { upload: fn(), remove: fn(), getPublicUrl: () => ({ publicUrl: '' }) } as never, dealForm as never);
    await useCase.create({ tenantId: 't-1', userId: 's-1', role: 'owner' }, { ...parseCreateDeal(body), customValues: { nomor_spk: 'A' } }).catch(() => undefined);
    expect(dealForm.valuesForCreate).toHaveBeenCalledWith({ tenantId: 't-1', userId: 's-1', role: 'owner' }, expect.objectContaining({ customValues: { nomor_spk: 'A' } }));
    expect(tx.lead.updateMany.mock.calls[0]![0].data).toMatchObject({ dealFormTemplateVersionId: 'dv-3', dealCustomValues: { nomor_spk: 'A' }, dealNotes: null });
  });

  it('route form Deal butuh izin melihat Deal', () => {
    const index = read('../src/index.ts');
    expect(index).toContain("app.get('/api/deal-form', authMiddleware, requirePermission('deals.view'), dealForm.defaultForm);");
    expect(index).toContain("app.get('/api/deal/:id/form', authMiddleware, requirePermission('deals.view'), dealForm.dealForm);");
  });

  it('migrasi hanya menambah kolom/index dan membuat index baru sebelum melepas yang lama', () => {
    const sql = read('../prisma/migrations/20261217090000_add_deal_form_templates/migration.sql');
    const statements = sql.replace(/ON (DELETE|UPDATE) (SET NULL|CASCADE)/g, '');
    expect(statements).not.toMatch(/\b(DROP TABLE|DROP COLUMN|DELETE|UPDATE|TRUNCATE)\b/);
    expect(sql.indexOf('CREATE UNIQUE INDEX `lead_form_templates_company_id_entity_type_name_key`')).toBeLessThan(
      sql.indexOf('DROP INDEX `lead_form_templates_company_id_name_key`'),
    );
    expect(sql).toContain("ADD COLUMN `entity_type` VARCHAR(10) NOT NULL DEFAULT 'lead'");
  });
});
