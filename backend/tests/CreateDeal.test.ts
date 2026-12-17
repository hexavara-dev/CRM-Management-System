import { jest } from '@jest/globals';
import { parseCreateDeal, parseCreateDealFromLeadForm } from '../src/presentation/validation/crm/createDeal.js';
import { CreateDealUseCase } from '../src/usecases/deal/CreateDealUseCase.js';
import { checkDealDocuments } from '../src/usecases/deal/dealDocuments.js';

type Mock = jest.Mock<(...args: any[]) => any>;
const fn = (value?: unknown): Mock => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);

const pdf = { mimetype: 'application/pdf', buffer: Buffer.from('%PDF-1.4'), originalname: 'ktp.pdf', size: 8 } as Express.Multer.File;
const fake = { ...pdf, buffer: Buffer.from('<html>') } as Express.Multer.File;
const requirement = (name: string, over = {}) => ({ name, fileTypes: ['PDF'], isRequired: true, paymentMethods: null, ...over });
const input = {
  leadId: 'l-1', unitId: 'u-1', amount: 500, paymentMethod: 'CASH' as const, expectedClosingDate: '2999-01-01',
  documents: [{ name: 'KTP', fileIndex: 0 }],
};
const owner = { tenantId: 't-1', userId: 'o-1', role: 'owner' };

function setup(over: { lead?: unknown; stage?: unknown; status?: unknown; leadClaim?: number; unitClaim?: number; bank?: unknown; unit?: unknown } = {}) {
  const savedDeal = {
    id: 'l-1', tenantId: 't-1', customerId: 'c-1', assignedUserId: 's-1', sourceId: null,
    stageId: 'st-1', statusId: 'open-status', refCode: 'DEAL-TEST', dealType: null,
    expectedAmount: 500, amount: 500, currency: 'IDR', expectedClosingDate: new Date('2999-01-01'),
    closingDate: null, lostReason: null, lostNotes: null, unitId: 'u-1', unitClaimed: true,
    paymentMethod: 'CASH', bankName: null, dealNotes: null, financingBankId: null,
    dealCreatedAt: new Date(), updatedAt: new Date(), confirmedAt: null,
    dealEvidenceGrandfatheredStageIds: null, converted: true, convertedDate: new Date(), createdAt: new Date(),
    projectId: null, productVariantId: null, priority: 'MEDIUM', type: null, budget: null, needsNotes: null,
    customer: {}, source: null, stage: {}, status: {}, assignedUser: {}, unit: {}, financingBank: null,
  };
  const tx = {
    lead: { updateMany: fn({ count: over.leadClaim ?? 1 }), findUniqueOrThrow: fn(savedDeal), findFirst: fn({ assignedUserId: 's-1', customer: { firstName: 'Budi', lastName: null, email: null, phoneNumber: null } }) },
    reservation: { findFirst: jest.fn<(...args: any[]) => any>().mockResolvedValue(null), create: jest.fn<(...args: any[]) => any>().mockResolvedValue({ id: 'r-1' }), update: jest.fn<(...args: any[]) => any>().mockResolvedValue({}), updateMany: jest.fn<(...args: any[]) => any>().mockResolvedValue({ count: 0 }) },
    productUnit: {
      findFirst: fn('unit' in over ? over.unit : { id: 'u-1', code: 'A-01', categoryId: 'c', typeVariantId: 'tv', typeVariant: { basePrice: 500n }, variant: { product: { name: 'Griya', isActive: true } } }),
      updateMany: fn({ count: over.unitClaim ?? 1 }),
    },
    productCategory: { findMany: fn([]) },
    productVariantPriceLog: { findMany: fn([]) },
    unitPriceAdjustment: { findMany: fn([]) },
    attachment: { createMany: fn({}) },
    leadActivity: { create: fn({}) },
    dealActivity: { create: fn({}) },
    auditLog: { create: fn({}) },
  };
  const prisma = {
    lead: {
      findFirst: fn('lead' in over ? over.lead : { id: 'l-1', customerId: 'c-1', assignedUserId: 's-1', sourceId: null, stageId: 'lead-stage', statusId: 'lead-status', type: null, evidenceGrandfatheredStageIds: null }),
      findMany: fn([]),
      count: fn(0),
    },
    stage: { findFirst: fn('stage' in over ? over.stage : { id: 'st-1', evidences: [requirement('KTP')] }) },
    status: { findFirst: fn('status' in over ? over.status : { id: 'open-status' }) },
    financingBank: { findFirst: fn(over.bank ?? null) },
    reservation: { findMany: fn([]) },
    $transaction: jest.fn(async (action: any) => action(tx)),
  };
  const storage = { upload: fn(), remove: fn(), getPublicUrl: (path: string) => ({ publicUrl: `http://x/${path}` }) };
  // Template form Deal diuji tersendiri (DealForm.test.ts); di sini cukup versi default tanpa custom field.
  const dealForm = {
    valuesForCreate: jest.fn(async (_creator: unknown, input: { notes?: string | null }) => ({ versionId: 'dv-1', customValues: {}, notes: input.notes?.trim() || null })),
    lockVersion: fn({ count: 1 }),
  };
  return { tx, prisma, storage, dealForm, useCase: new CreateDealUseCase(prisma as never, storage as never, dealForm as never) };
}

describe('CreateDealUseCase', () => {
  it('claims the lead and unit and saves the deal with its documents', async () => {
    const { tx, storage, useCase } = setup();
    const deal = (await useCase.create(owner, input, [pdf])) as any;
    expect(deal).toMatchObject({
      tenantId: 't-1', leadId: 'l-1', unitId: 'u-1', unitClaimed: true, stageId: 'st-1', statusId: 'open-status', assignedUserId: 's-1',
      amount: 500, currency: 'IDR', bankName: null,
    });
    expect(tx.lead.updateMany.mock.calls[0]![0].where).toEqual({
      id: 'l-1', tenantId: 't-1', isDeleted: false, archivedAt: null, converted: false, isDeal: false,
    });
    expect(tx.productUnit.updateMany).toHaveBeenCalledWith({
      where: { id: 'u-1', tenantId: 't-1', status: 'AVAILABLE' }, data: { status: 'RESERVED' },
    });
    expect(tx.attachment.createMany.mock.calls[0]![0].data[0]).toMatchObject({
      tenantId: 't-1', dealId: deal.id, documentName: 'KTP', documentStageId: 'st-1', uploadedById: 'o-1',
    });
    expect(storage.upload.mock.calls[0]![0]).toMatch(/^t-1\/deal\/.+\.pdf$/);
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it('creates a reservation so the unit shows the buyer and the deal appears in Reservations', async () => {
    const { tx, useCase } = setup();
    await useCase.create(owner, input, [pdf]);
    expect(tx.reservation.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ tenantId: 't-1', unitId: 'u-1', leadId: 'l-1', salesId: 's-1', status: 'ACTIVE', expiresAt: null }) }),
    );
  });

  it('continues the lead own active reservation on the same unit instead of failing', async () => {
    const { tx, useCase } = setup();
    tx.reservation.findFirst.mockResolvedValue({ id: 'r-own', status: 'ACTIVE' });
    await useCase.create(owner, input, [pdf]);
    expect(tx.productUnit.updateMany).toHaveBeenCalledWith({
      where: { id: 'u-1', tenantId: 't-1', status: { in: ['RESERVED', 'BOOKED'] } }, data: { status: 'RESERVED' },
    });
    expect(tx.reservation.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'r-own' }, data: expect.objectContaining({ status: 'ACTIVE', expiresAt: null }) }));
    expect(tx.reservation.create).not.toHaveBeenCalled();
  });

  it.each([
    ['lead already taken', { leadClaim: 0 }, {}, /already converted/],
    ['lead with an older deal', { leadClaim: 0 }, {}, /already converted/],
    ['unit already taken', { unitClaim: 0 }, {}, /Unit is not available/],
    ['unit of another tenant', { unit: null }, {}, /Unit not found/],
    ['unit of an inactive project', { unit: { code: 'A-01', variant: { product: { name: 'Griya', isActive: false } } } }, {}, /Invalid unit: project Griya sedang nonaktif/],
    ['price below the official price', {}, { amount: 499 }, /tidak boleh lebih rendah/],
  ])('removes uploaded files when the transaction fails: %s', async (_name, over, change, message) => {
    const { tx, storage, useCase } = setup(over);
    await expect(useCase.create(owner, { ...input, ...change }, [pdf])).rejects.toThrow(message);
    expect(tx.lead.findUniqueOrThrow).not.toHaveBeenCalled();
    expect(storage.remove.mock.calls[0]![0]).toEqual([storage.upload.mock.calls[0]![0]]);
  });

  it.each([
    ['inaccessible lead', { lead: null }, {}, /Lead not found/],
    ['no default stage', { stage: null }, {}, /^No default Deal stage configured/],
    ['no default status', { status: null }, {}, /^No default Deal status configured/],
    ['missing document', {}, { documents: [] }, /missing: KTP/],
    ['past closing date', {}, { expectedClosingDate: '2020-01-01' }, /Invalid expectedClosingDate/],
    ['KPR without bank', {}, { paymentMethod: 'KPR' as const }, /Bank is required/],
    ['bank of another tenant', {}, { paymentMethod: 'KPR' as const, financingBankId: 'b' }, /Financing bank not found/],
    ['cash with bank', {}, { financingBankId: 'b' }, /must be empty/],
  ])('rejects before uploading: %s', async (_name, over, change, message) => {
    const { prisma, storage, useCase } = setup(over);
    const data = { ...input, ...change };
    await expect(useCase.create(owner, data, data.documents.length ? [pdf] : [])).rejects.toThrow(message);
    expect(storage.upload).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it.each([
    ['only optional evidence', { id: 'st-1', evidences: [requirement('Foto', { fileTypes: ['IMAGE'], isRequired: false })] }],
    ['no evidence configured', { id: 'st-1', evidences: [] }],
  ])('creates the deal without any file when the first stage has %s', async (_name, stage) => {
    const { tx, storage, useCase } = setup({ stage });
    const deal = await useCase.create(owner, { ...input, documents: [] }, []);
    expect(deal).toBeDefined();
    expect(tx.lead.updateMany).toHaveBeenCalledTimes(1);
    expect(storage.upload).not.toHaveBeenCalled();
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it('limits sales to their own leads', async () => {
    const { prisma, tx, useCase } = setup();
    const sales = { tenantId: 't-1', userId: 's-1', role: 'member' };
    await useCase.create(sales, input, [pdf]);
    expect(prisma.lead.findFirst.mock.calls[0]![0].where).toMatchObject({ tenantId: 't-1', assignedUserId: 's-1' });
    expect(tx.lead.updateMany.mock.calls[0]![0].where).toMatchObject({ assignedUserId: 's-1' });
    await useCase.leadOptions(sales, { page: 1, limit: 10, search: 'siti' });
    expect(prisma.lead.findMany.mock.calls[0]![0].where).toMatchObject({
      tenantId: 't-1', assignedUserId: 's-1', converted: false, archivedAt: null, isDeal: false,
    });
  });
});

describe('checkDealDocuments', () => {
  const rows = [requirement('KTP'), requirement('Slip Gaji', { paymentMethods: ['KPR'] }), requirement('Foto', { fileTypes: ['IMAGE'], isRequired: false })];
  const doc = (name: string, fileIndex = 0) => ({ name, fileIndex });

  it('follows the payment method', () => {
    expect(checkDealDocuments(rows, 'CASH', [doc('KTP')], [pdf])).toHaveLength(1);
    expect(() => checkDealDocuments(rows, 'KPR', [doc('KTP')], [pdf])).toThrow(/missing: Slip Gaji/);
    expect(() => checkDealDocuments(rows, 'CASH', [doc('KTP'), doc('Slip Gaji', 1)], [pdf, pdf])).toThrow(/Invalid deal document/);
  });

  it('accepts the extra document and rejects bad files', () => {
    expect(checkDealDocuments(rows, 'CASH', [doc('KTP'), doc('Dokumen Tambahan', 1)], [pdf, pdf])).toHaveLength(2);
    expect(() => checkDealDocuments(rows, 'CASH', [doc('KTP'), doc('Foto', 1)], [pdf, pdf])).toThrow(/Unsupported file type: Foto/);
    expect(() => checkDealDocuments(rows, 'CASH', [doc('KTP')], [fake])).toThrow(/Unsupported file type/);
    expect(() => checkDealDocuments(rows, 'CASH', [doc('KTP')], [pdf, pdf])).toThrow(/Invalid deal documents/);
    expect(() => checkDealDocuments(rows, 'CASH', [doc('KTP'), doc('Dokumen Tambahan')], [pdf, pdf])).toThrow(/Invalid deal documents/);
  });
});

describe('parseCreateDeal', () => {
  const { documents, ...fields } = input;
  it('reads multipart payloads', () => {
    expect(parseCreateDeal({ payload: JSON.stringify({ ...fields, documents }) })).toEqual(input);
    expect(parseCreateDeal(fields).documents).toEqual([]);
  });

  it('rejects invalid input', () => {
    expect(() => parseCreateDeal({ payload: '{' })).toThrow(/Invalid deal payload/);
    expect(() => parseCreateDeal({ payload: 'null' })).toThrow();
    expect(() => parseCreateDeal({ ...fields, expectedClosingDate: '2026-02-31' })).toThrow(/valid date/);
    expect(() => parseCreateDeal({ ...fields, amount: 1.5 })).toThrow(/integer/);
    expect(() => parseCreateDeal({ ...fields, tenantId: 't-2' })).toThrow(/Unsupported field/);
    expect(() => parseCreateDeal({ ...fields, documents: [{ name: 'A', fileIndex: 99 }] })).toThrow(/fileIndex/);
  });
});

describe('parseCreateDealFromLeadForm', () => {
  const { leadId: _leadId, ...deal } = input;
  const lead = { templateVersionId: 'form-v1', values: { name: 'Siti', phone: '0812345678', lead_source: 'src-1' } };

  it('reads a multipart Lead draft and Deal payload without accepting a browser-provided lead id', () => {
    expect(parseCreateDealFromLeadForm({ payload: JSON.stringify({ lead, deal }) })).toEqual({ lead, deal });
  });

  it('requires both payloads', () => {
    expect(() => parseCreateDealFromLeadForm({ deal })).toThrow(/Lead form payload is required/);
    expect(() => parseCreateDealFromLeadForm({ lead })).toThrow(/Deal payload is required/);
  });
});
