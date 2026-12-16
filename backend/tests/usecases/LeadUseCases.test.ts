import { LeadUseCases } from '../../src/usecases/lead/LeadUseCases.js';
import type { IRepository } from '../../src/domain/repositories/IRepository.js';
import { jest } from '@jest/globals';

class MockLeadRepository implements IRepository<any> {
  private db: Record<string, any> = {};

  async create(data: any) {
    const id = 'mock-' + Math.random().toString(36).substr(2, 9);
    const newRecord = { id, isDeleted: false, ...data };
    this.db[id] = newRecord;
    return newRecord;
  }

  async findById(id: string) {
    return this.db[id] || null;
  }

  async findOne(where: any) {
    return (
      Object.values(this.db).find((record) => {
        return Object.entries(where).every(([key, value]) => record[key] === value);
      }) || null
    );
  }

  async update(id: string, data: any) {
    if (!this.db[id]) throw new Error('Not found');
    this.db[id] = { ...this.db[id], ...data };
    return this.db[id];
  }

  async delete(id: string) {
    if (!this.db[id]) throw new Error('Not found');
    const element = this.db[id];
    delete this.db[id];
    return element;
  }

  async findAll(_include?: any, _where?: any) {
    return Object.values(this.db);
  }

  async count() {
    return Object.keys(this.db).length;
  }
}

describe('LeadUseCases', () => {
  let mockRepo: MockLeadRepository;
  let leadUseCases: LeadUseCases;

  beforeEach(() => {
    mockRepo = new MockLeadRepository();
    leadUseCases = new LeadUseCases(mockRepo, mockRepo);
  });

  it('should create a lead successfully if required data is provided', async () => {
    const result = await leadUseCases.createLead({
      tenantId: 'tenant-1',
      firstName: 'John',
    });

    expect(result).toHaveProperty('id');
    // Result structure depends on create implementation which builds a complex Prisma object
    // But since it's a mock, it just returns what we passed + id
  });

  it('should throw error when missing tenantId or firstName', async () => {
    await expect(leadUseCases.createLead({ lastName: 'Doe' } as any)).rejects.toThrow();
  });

  it('should get a lead by id', async () => {
    const created = await mockRepo.create({ data: 'test', tenantId: 'tenant-1' });
    const lead = await leadUseCases.getLead(created.id, 'tenant-1');
    expect(lead).toBeDefined();
  });

  it('should get all leads', async () => {
    await mockRepo.create({ name: 'Lead 1' });
    await mockRepo.create({ name: 'Lead 2' });

    const leads = await leadUseCases.getAllLeads('tenant-1');
    expect(leads.data).toHaveLength(2);
    // Ringkasan KPI hanya dihitung bila diminta (?summary=1).
    expect((leads as { summary?: unknown }).summary).toBeUndefined();
  });

  it('returns a KPI summary scoped to the tenant and the member sales user', async () => {
    const countSpy = jest.spyOn(mockRepo, 'count').mockResolvedValueOnce(2 as never).mockResolvedValueOnce(1 as never).mockResolvedValueOnce(1 as never).mockResolvedValueOnce(0 as never).mockResolvedValueOnce(4 as never);
    const result = await leadUseCases.getAllLeads('tenant-1', 1, 10, { converted: false }, undefined, 'member', 'sales-1', true);
    expect(result.summary).toEqual({ totalLeads: 4, newLeads: 2, hotLeads: 1, convertedLeads: 1, conversionRate: 20, staleLeads: 0 });
    for (const [where] of countSpy.mock.calls as any[]) {
      const scope = where.AND ? where.AND[0] : where;
      expect(scope).toMatchObject({ tenantId: 'tenant-1', assignedUserId: 'sales-1', isDeleted: false, archivedAt: null });
    }
    // Hitungan konversi (panggilan ke-3) tidak ikut saringan converted: false.
    expect((countSpy.mock.calls[2] as any)[0].AND[0].converted).toBeUndefined();
    countSpy.mockRestore();
  });

describe('custom field edit', () => {
    const fields = [
      { key: 'name', label: 'Nama', type: 'TEXT', required: true, standard: true },
      { key: 'job', label: 'Pekerjaan', type: 'SELECT', required: true, options: ['PNS', 'Swasta'] },
      { key: 'note', label: 'Catatan', type: 'TEXT', required: false },
    ];
    const build = () => {
      const prisma = {
        auditLog: { findMany: async () => [] },
        leadFormTemplate: { findFirst: jest.fn(async () => ({ currentVersionId: 'version-default' })) },
        leadFormTemplateVersion: {
          findFirst: jest.fn(async ({ where }: any) => ({ id: where.id, fields })),
          updateMany: jest.fn(async () => ({ count: 1 })),
        },
      };
      const useCases = new LeadUseCases(mockRepo as any, mockRepo as any, undefined, undefined, undefined, undefined, undefined, prisma as any);
      return { prisma, useCases };
    };

    it('validates custom values against the version the lead was created with', async () => {
      const lead = await mockRepo.create({ tenantId: 'tenant-1', assignedUserId: 'sales-1', formTemplateVersionId: 'version-1' });
      const { prisma, useCases } = build();
      const updated: any = await useCases.updateLead(lead.id, { customValues: { job: 'PNS', note: '  ok  ' } }, 'member', 'sales-1', 'tenant-1');
      expect(updated.customValues).toEqual({ job: 'PNS', note: 'ok' });
      expect(prisma.leadFormTemplateVersion.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'version-1', tenantId: 'tenant-1' } }));
      expect(prisma.leadFormTemplate.findFirst).not.toHaveBeenCalled();
      expect(prisma.leadFormTemplateVersion.updateMany).not.toHaveBeenCalled();
    });

    it('uses the current default template for a lead without a template version', async () => {
      const lead = await mockRepo.create({ tenantId: 'tenant-1', assignedUserId: 'sales-1' });
      const { prisma, useCases } = build();
      const updated: any = await useCases.updateLead(lead.id, { customValues: { job: 'Swasta' } }, 'owner', 'owner-1', 'tenant-1');
      expect(prisma.leadFormTemplate.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { tenantId: 'tenant-1', entityType: 'lead', isDefault: true, isActive: true } }));
      expect(updated.formTemplateVersion).toEqual({ connect: { id: 'version-default' } });
      expect(prisma.leadFormTemplateVersion.updateMany).toHaveBeenCalledWith({
        where: { id: 'version-default', tenantId: 'tenant-1', isLocked: false },
        data: { isLocked: true },
      });
      // Versi dikunci sebelum field dibaca, agar edit template bersamaan membuat versi baru.
      expect(prisma.leadFormTemplateVersion.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
        prisma.leadFormTemplateVersion.findFirst.mock.invocationCallOrder[0]
      );
    });

    it('rejects missing required, invalid option, system and unknown keys', async () => {
      const lead = await mockRepo.create({ tenantId: 'tenant-1', assignedUserId: 'sales-1', formTemplateVersionId: 'version-1' });
      const { useCases } = build();
      const update = (customValues: Record<string, unknown>) => useCases.updateLead(lead.id, { customValues }, 'owner', 'owner-1', 'tenant-1');
      await expect(update({ note: 'x' })).rejects.toThrow(/Pekerjaan is required/);
      await expect(update({ job: 'Petani' })).rejects.toThrow(/available options/);
      await expect(update({ job: 'PNS', name: 'X' })).rejects.toThrow(/Unsupported field\(s\): name/);
      await expect(update({ job: 'PNS', other: 1 })).rejects.toThrow(/Unsupported field\(s\): other/);
    });
  });

  it('prevents a member from reading another sales user lead', async () => {
    const created = await mockRepo.create({ tenantId: 'tenant-1', assignedUserId: 'sales-1' });
    await expect(leadUseCases.getLead(created.id, 'tenant-1', 'member', 'sales-2')).rejects.toThrow(
      /Unauthorized/
    );
  });

  it('rejects the legacy delete action without changing the lead', async () => {
    const created = await mockRepo.create({
      tenantId: 'tenant-1',
      assignedUserId: 'sales-1',
    });

    await expect(
      leadUseCases.deleteLead(created.id, 'tenant-1', 'member', 'sales-1')
    ).rejects.toThrow(/harus diarsipkan dengan kategori/i);

    await expect(mockRepo.findById(created.id)).resolves.toMatchObject({
      id: created.id,
      isDeleted: false,
    });
  });

  it('requires matching tenant-owned evidence before entering a protected stage', async () => {
    const created = await mockRepo.create({ tenantId: 'tenant-1', assignedUserId: 'sales-1' });
    const prisma = {
      stage: {
        findFirst: async () => ({
          id: 'stage-qualified',
          name: 'Qualified',
          evidences: [{ name: 'Bukti KTP', isRequired: true, fileTypes: ['PDF'] }],
        }),
      },
      attachment: {
        findMany: async () => [
          {
            id: '11111111-1111-1111-1111-111111111111',
            fileType: 'application/pdf',
          },
        ],
        updateMany: jest.fn(async () => ({ count: 1 })),
      },
      auditLog: {
        findMany: async () => [],
      },
    };
    const useCases = new LeadUseCases(
      mockRepo as any,
      mockRepo as any,
      undefined,
      undefined,
      mockRepo as any,
      undefined,
      undefined,
      prisma as any
    );

    await expect(
      useCases.setStage(created.id, 'Qualified', 'tenant-1', [], 'member', 'sales-1')
    ).rejects.toThrow(/evidence is missing/i);

    const updated = await useCases.setStage(
      created.id,
      'Qualified',
      'tenant-1',
      ['11111111-1111-1111-1111-111111111111'],
      'member',
      'sales-1'
    );
    expect(updated.stageId).toBe('stage-qualified');
    expect(prisma.attachment.updateMany).toHaveBeenCalledWith({
      where: { id: '11111111-1111-1111-1111-111111111111', tenantId: 'tenant-1', leadId: created.id },
      data: { documentStageId: 'stage-qualified', documentName: 'Bukti KTP' },
    });
  });

  it('creates only a Lead from Add Lead even when a legacy createDeal flag is sent', async () => {
    const leadCreate = jest.fn(async ({ data }) => ({ id: 'lead-1', ...data }));
    const dealCreate = jest.fn(async ({ data }) => ({ id: 'deal-1', ...data }));
    const tx = {
      lead: { create: leadCreate },
      deal: { create: dealCreate },
    };
    const prisma = {
      user: { findFirst: jest.fn(async () => ({ id: 'user-1' })) },
      stage: { findFirst: jest.fn(async () => ({ id: 'stage-1' })) },
      status: { findFirst: jest.fn(async () => ({ id: 'status-1' })) },
      source: { findFirst: jest.fn(async () => ({ id: 'source-1' })) },
      location: { findFirst: jest.fn() },
      product: { findFirst: jest.fn(async () => ({ id: 'project-1' })) },
      productVariant: { findFirst: jest.fn(async () => ({ id: 'variant-1' })) },
      leadCampaign: { findFirst: jest.fn(async () => ({ id: 'campaign-1' })) },
      leadLabel: {
        findMany: jest.fn(async () => [{ id: 'label-1', type: 'TEMPERATURE' }]),
      },
      customer: { findMany: jest.fn(async () => []) },
      $transaction: jest.fn(async (callback) => callback(tx)),
    };
    const useCases = new LeadUseCases(
      mockRepo as any,
      mockRepo as any,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      prisma as any
    );

    const lead = await useCases.createLead({
      tenantId: 'tenant-1',
      firstName: 'Budi Santoso',
      phone: '+628123456789',
      age: 35,
      assignedUserId: 'user-1',
      statusId: 'status-1',
      sourceId: 'source-1',
      projectId: 'project-1',
      productVariantId: 'variant-1',
      campaignId: 'campaign-1',
      budget: 550_000_000,
      labelIds: ['label-1'],
      createDeal: true,
    });

    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(leadCreate).not.toHaveBeenCalled();
    expect(dealCreate).not.toHaveBeenCalled();
    expect(lead).toEqual(
      expect.objectContaining({
        budget: 550_000_000,
        converted: false,
        project: { connect: { id: 'project-1' } },
        productVariant: { connect: { id: 'variant-1' } },
        campaign: { connect: { id: 'campaign-1' } },
        customer: { create: expect.objectContaining({ age: 35 }) },
      })
    );
  });

  it('rejects a duplicate phone in the legacy Lead API within the same tenant', async () => {
    const prisma = {
      customer: {
        findMany: jest.fn(async () => [
          { id: 'customer-existing', phoneNumber: '+62 812 3456 7890' },
        ]),
      },
      stage: { findFirst: jest.fn(async () => ({ id: 'stage-1' })) },
    };
    const useCases = new LeadUseCases(
      mockRepo as any,
      mockRepo as any,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      prisma as any,
    );

    await expect(
      useCases.createLead({
        tenantId: 'tenant-1',
        firstName: 'Budi Santoso',
        phone: '0812-3456-7890',
      }),
    ).rejects.toThrow(/Nomor HP sudah terdaftar/i);
  });

  it('rejects a duplicate email in the legacy Lead API, ignoring case and outer spaces', async () => {
    const prisma = {
      customer: {
        findMany: jest.fn(async () => [
          { id: 'customer-existing', email: 'existing@example.com' },
        ]),
      },
      stage: { findFirst: jest.fn(async () => ({ id: 'stage-1' })) },
    };
    const useCases = new LeadUseCases(
      mockRepo as any,
      mockRepo as any,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      prisma as any,
    );

    await expect(
      useCases.createLead({
        tenantId: 'tenant-1',
        firstName: 'Budi Santoso',
        email: ' Existing@Example.com ',
      }),
    ).rejects.toThrow(/Email sudah terdaftar/i);
  });

  it('rejects a duplicate email when the legacy Lead API edits a Lead', async () => {
    const existing = await mockRepo.create({
      tenantId: 'tenant-1',
      customerId: 'customer-current',
      assignedUserId: 'user-1',
    });
    const prisma = {
      customer: {
        findMany: jest.fn(async () => [
          { id: 'customer-other', email: 'existing@example.com' },
        ]),
      },
      auditLog: { findMany: jest.fn(async () => []) },
    };
    const useCases = new LeadUseCases(
      mockRepo as any,
      mockRepo as any,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      prisma as any,
    );

    await expect(
      useCases.updateLead(existing.id, { email: 'EXISTING@example.com' }, 'owner', 'user-1', 'tenant-1'),
    ).rejects.toThrow(/Email sudah terdaftar/i);
  });

  it('rejects stage or status changes through the regular Lead update', async () => {
    const existing = await mockRepo.create({
      tenantId: 'tenant-1',
      customerId: 'customer-current',
      assignedUserId: 'user-1',
      stageId: 'stage-new',
      statusId: 'status-open',
    });
    const useCases = new LeadUseCases(mockRepo as any, mockRepo as any);

    await expect(
      useCases.updateLead(existing.id, { stageId: 'stage-closing' }, 'owner', 'user-1', 'tenant-1'),
    ).rejects.toThrow(/hanya dapat diubah melalui panel Ubah Fase/i);
    await expect(
      useCases.updateLead(existing.id, { statusId: 'status-won' }, 'owner', 'user-1', 'tenant-1'),
    ).rejects.toThrow(/hanya dapat diubah melalui panel Ubah Fase/i);
  });

  it('ignores an unchanged stage sent by an older edit form', async () => {
    const existing = await mockRepo.create({
      tenantId: 'tenant-1',
      customerId: 'customer-current',
      assignedUserId: 'user-1',
      stageId: 'stage-new',
    });
    const useCases = new LeadUseCases(mockRepo as any, mockRepo as any);

    await useCases.updateLead(existing.id, { stageId: 'stage-new', notes: 'Catatan baru' } as any, 'owner', 'user-1', 'tenant-1');
    const updated: any = await mockRepo.findOne({ id: existing.id });
    expect(updated.stageId).toBe('stage-new');
  });

  it('rejects a product variant or campaign outside the selected parent', async () => {
    const prisma = {
      user: { findFirst: jest.fn(async () => ({ id: 'user-1' })) },
      stage: { findFirst: jest.fn(async () => ({ id: 'stage-1' })) },
      status: { findFirst: jest.fn(async () => ({ id: 'status-1' })) },
      source: { findFirst: jest.fn(async () => ({ id: 'source-1' })) },
      location: { findFirst: jest.fn() },
      product: { findFirst: jest.fn(async () => ({ id: 'project-1' })) },
      productVariant: { findFirst: jest.fn(async () => null) },
      leadCampaign: { findFirst: jest.fn(async () => null) },
      leadLabel: { findMany: jest.fn(async () => []) },
    };
    const useCases = new LeadUseCases(
      mockRepo as any,
      mockRepo as any,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      prisma as any
    );

    await expect(
      useCases.createLead({
        tenantId: 'tenant-1',
        firstName: 'Budi',
        phone: '08123456789',
        assignedUserId: 'user-1',
        statusId: 'status-1',
        sourceId: 'source-1',
        projectId: 'project-1',
        productVariantId: 'variant-from-another-project',
        campaignId: 'campaign-from-another-source',
      })
    ).rejects.toThrow(/Product variant not found/i);
  });
});
