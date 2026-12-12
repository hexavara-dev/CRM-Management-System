import { jest } from '@jest/globals';
import { LeadStageTransitionUseCase } from '../src/usecases/lead/LeadStageTransitionUseCase.js';

type Mock = jest.Mock<(...args: any[]) => any>;
const fn = (value?: unknown): Mock => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);
const actor = { tenantId: 't-1', userId: 'u-1', role: 'owner' };
const input = { targetStageId: 's-2', expectedSourceStageId: 's-1', documents: [] };

// Fase aktif tenant: s-0 (0) < s-1 (1) < s-2 (2) < s-3 (3).
const stageTable = [0, 1, 2, 3].map((position) => ({ id: `s-${position}`, position }));
const countStages = () => jest.fn(async ({ where }: any) => stageTable.filter((stage) =>
  where.id.in.includes(stage.id) && stage.position >= where.position.gte
).length);

function setup(over: { target?: unknown; existing?: unknown[]; grandfathered?: string[] } = {}) {
  const target = 'target' in over ? over.target : { id: 's-2', position: 2, evidences: [] };
  const tx = {
    lead: { findFirst: fn({ id: 'l-1', customerId: 'c-1', stageId: 's-1', evidenceGrandfatheredStageIds: over.grandfathered ?? [], stage: { id: 's-1', name: 'New', position: 1 } }), update: fn({ id: 'l-1', stageId: 's-2' }) },
    stage: { findFirst: fn({ ...(target as object), name: 'Qualified' }), count: countStages() },
    customer: { findFirst: fn({ id: 'c-1' }) },
    productUnit: { findFirst: fn({ id: 'unit-1' }) },
    user: { findFirst: fn({ id: 'u-1' }) },
    status: { findFirst: fn({ id: 'viewing-status-1', name: 'Terjadwal', type: 'viewing' }) },
    viewing: { upsert: fn({ id: 'v-1' }), findFirst: fn(null) },
    attachment: { findMany: fn(over.existing ?? []), createMany: fn({ count: 0 }) },
    leadActivity: { create: fn({}) },
    auditLog: { create: fn({}) },
  };
  const prisma = {
    lead: { findFirst: fn({ stageId: 's-1', evidenceGrandfatheredStageIds: over.grandfathered ?? [], stage: { id: 's-1', position: 1 } }) },
    stage: { findFirst: fn(target), count: countStages() },
    attachment: { findMany: fn(over.existing ?? []) },
    viewing: { findFirst: fn(null) },
    $transaction: jest.fn(async (work: (value: typeof tx) => unknown) => work(tx)),
  };
  const storage = { upload: fn(), remove: fn(), getPublicUrl: (path: string) => ({ publicUrl: `http://files/${path}` }) };
  return { prisma, tx, storage, useCase: new LeadStageTransitionUseCase(prisma as never, storage as never) };
}

describe('LeadStageTransitionUseCase', () => {
  it('requires only the target stage evidence when jumping forward over a Lead stage', async () => {
    const { useCase, storage } = setup({ target: { id: 's-3', position: 3, evidences: [{ name: 'SPK', fileTypes: ['PDF'], isRequired: true, paymentMethods: null }] } });
    await expect(useCase.transition('l-1', actor, { ...input, targetStageId: 's-3' })).rejects.toThrow(/Required documents are missing: SPK$/);
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('requires configured evidence before a forward transition', async () => {
    const { useCase, storage, prisma } = setup({ target: { id: 's-2', position: 2, evidences: [{ name: 'KTP', fileTypes: ['PDF'], isRequired: true, paymentMethods: null }] } });
    await expect(useCase.transition('l-1', actor, input)).rejects.toThrow(/Required documents are missing: KTP/);
    expect(storage.upload).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('reuses evidence already completed for the destination stage after moving backward', async () => {
    const { useCase, storage, tx } = setup({
      target: { id: 's-2', position: 2, evidences: [{ name: 'KTP', fileTypes: ['PDF'], isRequired: true, paymentMethods: null }] },
      existing: [{ documentName: 'KTP' }],
    });
    await expect(useCase.transition('l-1', actor, input)).resolves.toEqual({ id: 'l-1', stageId: 's-2' });
    expect(storage.upload).not.toHaveBeenCalled();
    expect(tx.attachment.createMany).not.toHaveBeenCalled();
  });

  it('does not apply newly configured evidence retroactively to a reached stage', async () => {
    const { useCase, storage, tx } = setup({
      target: { id: 's-2', position: 2, evidences: [{ name: 'KTP', fileTypes: ['PDF'], isRequired: true, paymentMethods: null }] },
      grandfathered: ['s-2'],
    });
    await expect(useCase.transition('l-1', actor, input)).resolves.toEqual({ id: 'l-1', stageId: 's-2' });
    expect(storage.upload).not.toHaveBeenCalled();
    expect(tx.attachment.createMany).not.toHaveBeenCalled();
  });

  it('lets a grandfathered Lead climb back through lower stages up to its original stage', async () => {
    // Lead pernah di s-3 sebelum evidence diwajibkan, turun ke s-1, lalu naik ke s-2.
    const { useCase, storage, tx } = setup({
      target: { id: 's-2', position: 2, evidences: [{ name: 'KTP', fileTypes: ['PDF'], isRequired: true, paymentMethods: null }] },
      grandfathered: ['s-3', 's-1'],
    });
    await expect(useCase.transition('l-1', actor, input)).resolves.toEqual({ id: 'l-1', stageId: 's-2' });
    expect(storage.upload).not.toHaveBeenCalled();
    expect(tx.attachment.createMany).not.toHaveBeenCalled();
  });

  it('still requires evidence above the highest Lead stage reached before the rule', async () => {
    const { useCase, prisma } = setup({
      target: { id: 's-2', position: 2, evidences: [{ name: 'KTP', fileTypes: ['PDF'], isRequired: true, paymentMethods: null }] },
      grandfathered: ['s-1', 's-0'],
    });
    await expect(useCase.transition('l-1', actor, input)).rejects.toThrow(/Required documents are missing: KTP/);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('allows a backward transition without an evidence dialog or upload', async () => {
    const { useCase, tx, storage } = setup({ target: { id: 's-0', position: 0, evidences: [{ name: 'KTP', fileTypes: ['PDF'], isRequired: true, paymentMethods: null }] } });
    await expect(useCase.transition('l-1', actor, { ...input, targetStageId: 's-0' })).resolves.toEqual({ id: 'l-1', stageId: 's-2' });
    expect(storage.upload).not.toHaveBeenCalled();
    expect(tx.attachment.createMany).not.toHaveBeenCalled();
  });

  it('creates the Visit before moving a Lead into a survey stage', async () => {
    const { useCase, tx } = setup({ target: { id: 's-2', position: 2, isSurveyPlan: true, evidences: [] } });

    await expect(useCase.transitionWithViewing('l-1', actor, {
      ...input,
      viewing: {
        customerId: 'c-1',
        unitId: 'unit-1',
        scheduledAt: new Date('2026-12-05T10:00:00.000Z'),
        durationMinutes: 60,
      },
    })).resolves.toEqual({ id: 'l-1', stageId: 's-2', viewingId: 'v-1' });

    expect(tx.viewing.upsert.mock.invocationCallOrder[0]).toBeLessThan(tx.lead.update.mock.invocationCallOrder[0]);
    expect(tx.viewing.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { leadId_surveyStageId: { leadId: 'l-1', surveyStageId: 's-2' } },
    }));
    expect(tx.lead.update).toHaveBeenCalledWith({ where: { id: 'l-1' }, data: { stageId: 's-2' }, select: { id: true, stageId: true } });
  });

  it('does not move the Lead when the Visit is invalid', async () => {
    const { useCase, tx } = setup({ target: { id: 's-2', position: 2, isSurveyPlan: true, evidences: [] } });
    tx.status.findFirst.mockResolvedValueOnce({ id: 'legacy-status', name: 'Menunggu', type: 'viewing' });

    await expect(useCase.transitionWithViewing('l-1', actor, {
      ...input,
      viewing: {
        customerId: 'c-1',
        unitId: 'unit-1',
        scheduledAt: new Date('2026-12-05T10:00:00.000Z'),
        durationMinutes: 60,
      },
    })).rejects.toThrow(/supported manual status/);

    expect(tx.viewing.upsert).not.toHaveBeenCalled();
    expect(tx.lead.update).not.toHaveBeenCalled();
  });

  it('rejects a Visit when the destination stage is not marked as a survey plan', async () => {
    const { useCase, tx } = setup({ target: { id: 's-2', position: 2, isSurveyPlan: false, evidences: [] } });

    await expect(useCase.transitionWithViewing('l-1', actor, {
      ...input,
      viewing: {
        customerId: 'c-1',
        unitId: 'unit-1',
        scheduledAt: new Date('2026-12-05T10:00:00.000Z'),
        durationMinutes: 60,
      },
    })).rejects.toThrow(/only valid for a survey plan stage/);

    expect(tx.lead.update).not.toHaveBeenCalled();
  });

  it('rejects a Visit assigned to a different customer before moving the Lead', async () => {
    const { useCase, tx } = setup({ target: { id: 's-2', position: 2, isSurveyPlan: true, evidences: [] } });

    await expect(useCase.transitionWithViewing('l-1', actor, {
      ...input,
      viewing: {
        customerId: 'c-2',
        unitId: 'unit-1',
        scheduledAt: new Date('2026-12-05T10:00:00.000Z'),
        durationMinutes: 60,
      },
    })).rejects.toThrow(/must match the Lead customer/);

    expect(tx.viewing.upsert).not.toHaveBeenCalled();
    expect(tx.lead.update).not.toHaveBeenCalled();
  });

  it('reuses the same Visit identity when the Lead returns to a survey stage', async () => {
    const { useCase, tx } = setup({ target: { id: 's-2', position: 2, isSurveyPlan: true, evidences: [] } });

    await useCase.transitionWithViewing('l-1', actor, {
      ...input,
      viewing: {
        customerId: 'c-1',
        unitId: 'unit-1',
        scheduledAt: new Date('2026-12-06T10:00:00.000Z'),
        durationMinutes: 90,
        notes: 'Jadwal diperbarui',
      },
    });

    expect(tx.viewing.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { leadId_surveyStageId: { leadId: 'l-1', surveyStageId: 's-2' } },
      update: expect.objectContaining({ durationMinutes: 90, notes: 'Jadwal diperbarui' }),
    }));
  });

  it('returns the existing Visit for a Lead survey stage', async () => {
    const { useCase, prisma } = setup({ target: { id: 's-2', position: 2, isSurveyPlan: true, evidences: [] } });
    prisma.lead.findFirst.mockResolvedValueOnce({ id: 'l-1' });
    prisma.viewing.findFirst.mockResolvedValueOnce({ id: 'v-1', leadId: 'l-1', surveyStageId: 's-2' });

    await expect(useCase.getSurveyViewing('l-1', actor, 's-2')).resolves.toEqual({ id: 'v-1', leadId: 'l-1', surveyStageId: 's-2' });
    expect(prisma.viewing.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { tenantId: 't-1', leadId: 'l-1', surveyStageId: 's-2' },
    }));
  });
});
