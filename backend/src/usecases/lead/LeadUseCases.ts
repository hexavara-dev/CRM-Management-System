import type { Lead, LeadActivity, Status, Stage, Prisma, PrismaClient } from '@prisma/client';
import type { PrismaGenericRepository } from '../../infrastructure/repositories/PrismaGenericRepository.js';
import type { CreateLeadDTO, UpdateLeadDTO } from '../../presentation/dtos/LeadDTO.js';
import { grandfatheredStageIds, isEvidenceGrandfathered } from '../crm/evidenceGrandfathering.js';
import { assertNoDuplicateLeadEmail, assertNoDuplicateLeadPhone } from './leadPhoneDuplicate.js';
import { validateCustomValues } from '../crm/LeadFormSubmissionUseCase.js';
import type { FormField } from '../crm/LeadFormTemplateUseCase.js';

const USER_PUBLIC_FIELDS = {
  id: true,
  name: true,
  email: true,
  role: true,
  createdAt: true,
};

export class LeadUseCases {
  constructor(
    private leadRepository: PrismaGenericRepository<Lead, Prisma.LeadDelegate>,
    private _dealRepository: PrismaGenericRepository<Lead, Prisma.LeadDelegate>,
    private leadActivityRepository?: PrismaGenericRepository<
      LeadActivity,
      Prisma.LeadActivityDelegate
    >,
    private statusRepository?: PrismaGenericRepository<Status, Prisma.StatusDelegate>,
    private stageRepository?: PrismaGenericRepository<Stage, Prisma.StageDelegate>,
    private customerRepository?: PrismaGenericRepository<any, any>,
    private auditLogRepository?: PrismaGenericRepository<any, any>,
    private prisma?: PrismaClient
  ) {}

  private async validateRelations(dto: CreateLeadDTO | UpdateLeadDTO, tenantId: string) {
    if (!this.prisma) return;

    const [
      assignedUser,
      sourceUser,
      stage,
      status,
      source,
      location,
      project,
      productVariant,
      campaign,
      labels,
    ] = await Promise.all([
      dto.assignedUserId
        ? this.prisma.user.findFirst({
            where: { id: dto.assignedUserId, tenantId },
            select: { id: true },
          })
        : undefined,
      'sourceUserId' in dto && dto.sourceUserId
        ? this.prisma.user.findFirst({
            where: { id: dto.sourceUserId, tenantId },
            select: { id: true },
          })
        : undefined,
      'stageId' in dto && dto.stageId
        ? this.prisma.stage.findFirst({
            where: { id: dto.stageId, tenantId, entityType: 'lead' },
            select: { id: true },
          })
        : undefined,
      dto.statusId
        ? this.prisma.status.findFirst({
            where: { id: dto.statusId, tenantId, type: 'lead' },
            select: { id: true },
          })
        : undefined,
      dto.sourceId
        ? this.prisma.source.findFirst({
            where: { id: dto.sourceId, tenantId, type: 'lead' },
            select: { id: true },
          })
        : undefined,
      dto.locationId
        ? this.prisma.location.findFirst({
            where: { id: dto.locationId, tenantId },
            select: { id: true },
          })
        : undefined,
      dto.projectId
        ? this.prisma.product.findFirst({
            where: { id: dto.projectId, tenantId, isActive: true },
            select: { id: true },
          })
        : undefined,
      dto.productVariantId
        ? this.prisma.productVariant.findFirst({
            where: {
              id: dto.productVariantId,
              tenantId,
              ...(dto.projectId ? { productId: dto.projectId } : {}),
            },
            select: { id: true },
          })
        : undefined,
      dto.campaignId
        ? this.prisma.leadCampaign.findFirst({
            where: {
              id: dto.campaignId,
              tenantId,
              isActive: true,
              ...(dto.sourceId ? { sourceId: dto.sourceId } : {}),
            },
            select: { id: true },
          })
        : undefined,
      dto.labelIds !== undefined
        ? this.prisma.leadLabel.findMany({
            where: {
              id: { in: dto.labelIds },
              tenantId,
              isActive: true,
            },
            select: { id: true, type: true },
          })
        : undefined,
    ]);

    if (dto.assignedUserId && !assignedUser) throw new Error('Assigned user not found');
    if ('sourceUserId' in dto && dto.sourceUserId && !sourceUser) {
      throw new Error('Source user not found');
    }
    if ('stageId' in dto && dto.stageId && !stage) throw new Error('Stage not found');
    if (dto.statusId && !status) throw new Error('Status not found');
    if (dto.sourceId && !source) throw new Error('Source not found');
    if (dto.locationId && !location) throw new Error('Location not found');
    if (dto.projectId && !project) throw new Error('Project not found');
    if (dto.productVariantId && !productVariant) {
      throw new Error('Product variant not found for the selected project');
    }
    if (dto.campaignId && !campaign) {
      throw new Error('Campaign not found for the selected source');
    }
    if (dto.labelIds !== undefined) {
      if (new Set(dto.labelIds).size !== dto.labelIds.length) {
        throw new Error('labelIds must not contain duplicates');
      }
      if ((labels?.length ?? 0) !== dto.labelIds.length) {
        throw new Error('One or more active Lead labels were not found');
      }
      if ((labels ?? []).filter((label) => label.type === 'TEMPERATURE').length > 1) {
        throw new Error('A Lead can only have one Temperature label');
      }
    }
  }

  private async logAudit(params: {
    tenantId: string;
    entityId: string;
    entityType: string;
    actorId: string | undefined;
    action: string;
    changes?: any;
  }) {
    if (!this.auditLogRepository) return;
    try {
      await this.auditLogRepository.create({
        tenant: { connect: { id: params.tenantId } },
        entityId: params.entityId,
        entityType: params.entityType,
        actor: params.actorId ? { connect: { id: params.actorId } } : undefined,
        action: params.action,
        changes: params.changes,
      });
    } catch (error) {
      console.error('Audit Log Error:', error);
      // Don't throw to avoid breaking the main flow
    }
  }

  async createLead(dto: CreateLeadDTO, currentUserId?: string) {
    if (!dto.tenantId || !dto.firstName) {
      throw new Error('Missing required fields: tenantId or firstName');
    }

    await this.validateRelations(dto, dto.tenantId);
    if (this.prisma) {
      await Promise.all([
        assertNoDuplicateLeadPhone(this.prisma, dto.tenantId, dto.phone),
        assertNoDuplicateLeadEmail(this.prisma, dto.tenantId, dto.email),
      ]);
    }

    const defaultStage = this.prisma
      ? await this.prisma.stage.findFirst({
          where: {
            tenantId: dto.tenantId,
            entityType: 'lead',
            isDefaultStage: true,
            isActive: true,
          },
          select: { id: true },
        })
      : undefined;

    const assigneeId = dto.assignedUserId || currentUserId;
    const data: any = {
      tenant: { connect: { id: dto.tenantId } },
      type: dto.type,
      budget: dto.budget,
      priority: dto.priority ?? 'MEDIUM',
      converted: false,
      assignedUser: assigneeId ? { connect: { id: assigneeId } } : undefined,
      sourceUser: dto.sourceUserId ? { connect: { id: dto.sourceUserId } } : undefined,
      source: dto.sourceId ? { connect: { id: dto.sourceId } } : undefined,
      location: dto.locationId ? { connect: { id: dto.locationId } } : undefined,
      project: dto.projectId ? { connect: { id: dto.projectId } } : undefined,
      productVariant: dto.productVariantId ? { connect: { id: dto.productVariantId } } : undefined,
      campaign: dto.campaignId ? { connect: { id: dto.campaignId } } : undefined,
      labelAssignments: dto.labelIds?.length
        ? {
            create: dto.labelIds.map((labelId) => ({
              tenant: { connect: { id: dto.tenantId } },
              label: { connect: { id: labelId } },
            })),
          }
        : undefined,
      stage: dto.stageId
        ? { connect: { id: dto.stageId } }
        : defaultStage
          ? { connect: { id: defaultStage.id } }
          : undefined,
      customer: {
        create: {
          tenant: { connect: { id: dto.tenantId } },
          firstName: dto.firstName,
          lastName: dto.lastName,
          email: dto.email,
          phoneNumber: dto.phone,
          age: dto.age,
          gender: dto.gender,
          salutation: dto.salutation,
          location: dto.location,
          ...(dto.organizationName
            ? {
                organization: {
                  create: {
                    tenant: { connect: { id: dto.tenantId } },
                    name: dto.organizationName,
                    location: dto.organizationLocation,
                  },
                },
              }
            : {}),
        },
      },
      status: dto.statusId ? { connect: { id: dto.statusId } } : undefined,
      ...(dto.notes
        ? {
            activities: {
              create: {
                tenant: { connect: { id: dto.tenantId } },
                activityType: 'registration',
                notes: {
                  create: {
                    content: dto.notes,
                  },
                },
              },
            },
          }
        : {}),
    };

    return this.leadRepository.create(data);
  }

  async getLead(id: string, tenantId?: string, role?: string, currentUserId?: string) {
    if (!tenantId) throw new Error('Tenant context missing');
    const lead = await this.leadRepository.findOne(
      { id, tenantId, isDeleted: false },
      {
        customer: {
          include: {
            organization: true,
            // Viewing terhubung ke Customer, bukan langsung ke Lead.
            viewings: {
              include: {
                status: true,
                location: true,
                unit: {
                  select: {
                    id: true,
                    code: true,
                    name: true,
                    variant: { select: { product: { select: { id: true, name: true, code: true } } } },
                  },
                },
                source: true,
                actor: { select: USER_PUBLIC_FIELDS },
                attachments: true,
                slot: true,
              },
              orderBy: { scheduledAt: 'desc' },
            },
          },
        },
        // Label custom field dari versi template yang dipakai saat Lead dibuat.
        formTemplateVersion: { select: { fields: true } },
        status: true,
        stage: true,
        activities: {
          include: {
            notes: true,
            tasks: {
              include: {
                assignedUser: { select: USER_PUBLIC_FIELDS },
              },
            },
            callLogs: true,
            actor: { select: USER_PUBLIC_FIELDS },
          },
        },
        attachments: {
          include: { uploadedBy: { select: { id: true, name: true } } },
          orderBy: { createdAt: 'desc' },
        },
        location: true,
        assignedUser: { select: USER_PUBLIC_FIELDS },
        sourceUser: { select: USER_PUBLIC_FIELDS },
        source: true,
        project: true,
        productVariant: {
          include: {
            // Foto tipe rumah (gambar utama) untuk Informasi Survey di Detail Lead.
            media: {
              where: { mediaType: 'IMAGE' },
              orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
              take: 1,
              select: { id: true, fileUrl: true, title: true },
            },
          },
        },
        campaign: true,
        labelAssignments: {
          include: { label: true },
          orderBy: { createdAt: 'asc' },
        },
      }
    );
    if (!lead) {
      throw new Error('Lead not found');
    }
    if (role && role !== 'owner' && (lead as any).assignedUserId !== currentUserId) {
      throw new Error('Unauthorized to access this Lead');
    }
    const history = this.prisma
      ? await this.prisma.auditLog.findMany({
          where: { tenantId, entityId: id, entityType: 'lead' },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            action: true,
            changes: true,
            createdAt: true,
            actor: { select: USER_PUBLIC_FIELDS },
          },
        })
      : [];
    const { labelAssignments, customer, ...leadData } = lead as any;
    const { viewings, ...customerData } = customer ?? {};
    return {
      ...leadData,
      customer: customer ? customerData : customer,
      viewings: viewings ?? [],
      labels: (labelAssignments ?? []).map((assignment: any) => assignment.label),
      history,
    };
  }

  async updateLead(
    id: string,
    dto: UpdateLeadDTO,
    role: string,
    currentUserId?: string,
    tenantId?: string
  ) {
    if (role !== 'owner') {
      delete dto.assignedUserId;
    }

    const lead: any = await this.getLead(id, tenantId, role, currentUserId);

    if (lead.isDeal && [dto.statusId, dto.stageId, dto.assignedUserId, dto.sourceId, dto.type].some((value) => value !== undefined)) {
      throw new Error('Deal pipeline fields must be updated from Deal Management');
    }

    // Fase & status punya aturan transisi (evidence fase tujuan, survey); update biasa tidak boleh melewatinya.
    if ((dto.stageId && dto.stageId !== lead.stageId) || (dto.statusId && dto.statusId !== lead.statusId)) {
      throw new Error('Conflict: Fase dan status Lead hanya dapat diubah melalui panel Ubah Fase atau Pipeline.');
    }
    delete dto.stageId;
    delete dto.statusId;

    if (!tenantId) throw new Error('Tenant context missing');
    await this.validateRelations(dto, tenantId);
    if (this.prisma) {
      await Promise.all([
        dto.phone !== undefined
          ? assertNoDuplicateLeadPhone(this.prisma, tenantId, dto.phone, lead.customerId)
          : undefined,
        dto.email !== undefined
          ? assertNoDuplicateLeadEmail(this.prisma, tenantId, dto.email, lead.customerId)
          : undefined,
      ]);
    }

    const updateData: any = {};
    const auditChanges: any = {};

    if (dto.customValues !== undefined) {
      const form = await this.customFieldForm(tenantId, lead.formTemplateVersionId, !lead.formTemplateVersionId);
      updateData.customValues = validateCustomValues(form.fields, dto.customValues);
      // Lead lama tanpa versi template mengikuti template default saat ini.
      if (!lead.formTemplateVersionId) updateData.formTemplateVersion = { connect: { id: form.versionId } };
      auditChanges.customValues = { old: lead.customValues ?? {}, new: updateData.customValues };
    }

    if (dto.statusId) {
      updateData.status = { connect: { id: dto.statusId } };
      auditChanges.statusId = { old: lead.statusId, new: dto.statusId };
    }
    if (dto.assignedUserId) {
      updateData.assignedUser = { connect: { id: dto.assignedUserId } };
      auditChanges.assignedUserId = { old: lead.assignedUserId, new: dto.assignedUserId };
    } else if (dto.assignedUserId === '') {
      updateData.assignedUser = { disconnect: true };
      auditChanges.assignedUserId = { old: lead.assignedUserId, new: null };
    }

    if (dto.stageId) {
      updateData.stage = { connect: { id: dto.stageId } };
      auditChanges.stageId = { old: lead.stageId, new: dto.stageId };
    }

    if (dto.locationId) {
      updateData.location = { connect: { id: dto.locationId } };
      auditChanges.locationId = { old: lead.locationId, new: dto.locationId };
    }

    if (dto.projectId) {
      updateData.project = { connect: { id: dto.projectId } };
    } else if (dto.projectId === '') {
      updateData.project = { disconnect: true };
    }
    if (dto.productVariantId) {
      updateData.productVariant = { connect: { id: dto.productVariantId } };
    } else if (dto.productVariantId === '') {
      updateData.productVariant = { disconnect: true };
    }
    if (dto.campaignId) {
      updateData.campaign = { connect: { id: dto.campaignId } };
    } else if (dto.campaignId === '') {
      updateData.campaign = { disconnect: true };
    }
    if (dto.budget !== undefined) updateData.budget = dto.budget;
    if (dto.needsNotes !== undefined) updateData.needsNotes = dto.needsNotes.trim() || null;
    if (dto.priority !== undefined) {
      updateData.priority = dto.priority;
      auditChanges.priority = { old: lead.priority, new: dto.priority };
    }

    if (dto.labelIds !== undefined) {
      updateData.labelAssignments = {
        deleteMany: {},
        create: dto.labelIds.map((labelId) => ({
          tenant: { connect: { id: tenantId } },
          label: { connect: { id: labelId } },
        })),
      };
      auditChanges.labelIds = {
        old: lead.labels.map((label: { id: string }) => label.id),
        new: dto.labelIds,
      };
    }

    if (dto.type) {
      updateData.type = dto.type;
    }
    if (dto.converted !== undefined) {
      updateData.converted = dto.converted;
    }
    if (dto.convertedDate) {
      updateData.convertedDate = dto.convertedDate;
    }

    if (dto.sourceId) {
      updateData.source = { connect: { id: dto.sourceId } };
    } else if (dto.sourceId === '') {
      updateData.source = { disconnect: true };
    }

    const customerData: any = {};
    if (dto.firstName) customerData.firstName = dto.firstName;
    if (dto.lastName !== undefined) customerData.lastName = dto.lastName;
    if (dto.email !== undefined) customerData.email = dto.email;
    if (dto.phone !== undefined) customerData.phoneNumber = dto.phone;
    if (dto.age !== undefined) customerData.age = dto.age;
    if (dto.gender !== undefined) customerData.gender = dto.gender;
    if (dto.salutation !== undefined) customerData.salutation = dto.salutation;
    if (dto.location !== undefined) customerData.location = dto.location;

    if (dto.organizationName || dto.organizationLocation) {
      if (lead.customer.organizationId) {
        customerData.organization = {
          update: {
            ...(dto.organizationName && { name: dto.organizationName }),
            ...(dto.organizationLocation && { location: dto.organizationLocation }),
          },
        };
      } else {
        customerData.organization = {
          create: {
            tenant: { connect: { id: lead.tenantId } },
            name: dto.organizationName || 'Unknown',
            location: dto.organizationLocation,
          },
        };
      }
    }

    if (Object.keys(customerData).length > 0 && this.customerRepository) {
      await this.customerRepository.update(lead.customerId, customerData);
    }

    const updatedLead = await this.leadRepository.update(id, updateData);

    if (Object.keys(auditChanges).length > 0) {
      await this.logAudit({
        tenantId: lead.tenantId,
        entityId: id,
        entityType: 'lead',
        actorId: currentUserId,
        action: 'update',
        changes: auditChanges,
      });
    }

    return updatedLead;
  }

  /**
   * Field template untuk edit custom field: versi saat Lead dibuat, atau template default bila belum ada.
   * `lockBeforeRead`: versi dikunci SEBELUM field dibaca, sehingga edit template yang berjalan bersamaan
   * membuat versi baru alih-alih menimpa field yang sedang dipakai untuk validasi Lead ini.
   */
  private async customFieldForm(tenantId: string, versionId?: string | null, lockBeforeRead = false) {
    if (!this.prisma) throw new Error('Default form template not found');
    let id = versionId;
    if (!id) {
      const template = await this.prisma.leadFormTemplate.findFirst({
        where: { tenantId, entityType: 'lead', isDefault: true, isActive: true },
        select: { currentVersionId: true },
      });
      id = template?.currentVersionId;
    }
    if (id && lockBeforeRead) {
      await this.prisma.leadFormTemplateVersion.updateMany({ where: { id, tenantId, isLocked: false }, data: { isLocked: true } });
    }
    const version = id
      ? await this.prisma.leadFormTemplateVersion.findFirst({ where: { id, tenantId }, select: { id: true, fields: true } })
      : null;
    if (!version) throw new Error('Default form template not found');
    return {
      versionId: version.id,
      fields: (Array.isArray(version.fields) ? version.fields : []) as unknown as FormField[],
    };
  }

  async deleteLead(id: string, tenantId?: string, role?: string, currentUserId?: string) {
    const lead = await this.getLead(id, tenantId, role, currentUserId);
    if ((lead as { isDeal?: boolean }).isDeal) throw new Error('Deal status must be updated from Deal Management');
    throw new Error('Conflict: Lead harus diarsipkan dengan kategori melalui aksi Arsipkan Lead.');
  }

  async getAllLeads(
    tenantId: string,
    page: number = 1,
    limit: number = 10,
    filters: any = {},
    search?: string,
    role?: string,
    currentUserId?: string,
    includeSummary = false
  ) {
    const skip = (page - 1) * limit;
    const take = limit;
    const { labelId, createdFrom, createdTo, ...directFilters } = filters;
    // Periode Lead (tanggal dibuat); frontend mengirim batas awal/akhir hari dalam zona waktu user.
    const parseBound = (value: unknown, name: string) => {
      if (value === undefined || value === null || value === '') return undefined;
      const date = value instanceof Date ? value : new Date(String(value));
      if (Number.isNaN(date.getTime())) throw new Error(`${name} must be a valid date`);
      return date;
    };
    const createdGte = parseBound(createdFrom, 'createdFrom');
    const createdLte = parseBound(createdTo, 'createdTo');
    if (
      labelId !== undefined &&
      (typeof labelId !== 'string' || !/^[0-9a-f-]{36}$/i.test(labelId))
    ) {
      throw new Error('labelId must be a valid ID');
    }
    const where: Prisma.LeadWhereInput = {
      ...directFilters,
      tenantId,
      isDeleted: false,
      archivedAt: null,
      ...(createdGte || createdLte
        ? { createdAt: { ...(createdGte ? { gte: createdGte } : {}), ...(createdLte ? { lte: createdLte } : {}) } }
        : {}),
      ...(labelId
        ? {
            labelAssignments: {
              some: { tenantId, labelId },
            },
          }
        : {}),
      ...(search
        ? {
            OR: [
              { customer: { is: { firstName: { contains: search } } } },
              { customer: { is: { lastName: { contains: search } } } },
              { customer: { is: { email: { contains: search } } } },
              { customer: { is: { phoneNumber: { contains: search } } } },
            ],
          }
        : {}),
      ...(role && role !== 'owner' ? { assignedUserId: currentUserId } : {}),
    };

    // Ringkasan KPI mengikuti filter & cakupan yang sama dengan daftar (tenant + sales untuk member).
    const DAY = 86_400_000;
    const newSince = new Date(Date.now() - 30 * DAY);
    const staleBefore = new Date(Date.now() - 7 * DAY);
    const countWith = (extra: Prisma.LeadWhereInput) => this.leadRepository.count({ AND: [where, extra] });
    // Daftar Leads menyaring Lead yang belum dikonversi; konversi dihitung tanpa saringan itu.
    const conversionScope: Prisma.LeadWhereInput = { ...where };
    delete conversionScope.converted;
    delete conversionScope.isDeal;
    // Hanya dihitung bila diminta: 4 COUNT (termasuk subquery aktivitas) mahal untuk setiap halaman tabel.
    const summaryCounts = includeSummary ? Promise.all([
      countWith({ createdAt: { gte: newSince } }),
      countWith({ isDeal: false, labelAssignments: { some: { tenantId, label: { name: 'Hot' } } } }),
      this.leadRepository.count({ AND: [conversionScope, { isDeal: true }] }),
      countWith({
        isDeal: false,
        createdAt: { lt: staleBefore },
        activities: { none: { createdAt: { gte: staleBefore } } },
      }),
    ]) : Promise.resolve(null);

    const [data, total, counts] = await Promise.all([
      this.leadRepository.findAll({
        where,
        skip,
        take,
        include: {
          customer: {
            include: {
              organization: true,
            },
          },
          status: true,
          stage: true,
          location: true,
          assignedUser: { select: USER_PUBLIC_FIELDS },
          sourceUser: { select: USER_PUBLIC_FIELDS },
          source: true,
          project: true,
          productVariant: true,
          campaign: true,
          labelAssignments: {
            include: { label: true },
            orderBy: { createdAt: 'asc' },
          },
          activities: {
            select: {
              id: true,
              activityType: true,
              activityDate: true,
              createdAt: true,
              // Ringkasan aktivitas terakhir di quick action mobile.
              actor: { select: { id: true, name: true } },
              notes: { select: { content: true }, take: 1 },
              tasks: {
                select: {
                  id: true,
                  dueDate: true,
                },
              },
            },
            orderBy: { createdAt: 'desc' },
          },
          // Dipakai Kanban untuk menandai evidence fase yang sudah dipenuhi saat Lead kembali maju.
          attachments: {
            select: { id: true, documentName: true, documentStageId: true, fileName: true, fileUrl: true, fileType: true, fileSize: true, createdAt: true },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
      this.leadRepository.count(where),
      summaryCounts,
    ]);

    const mappedData = data.map((lead: any) => {
      const { labelAssignments, ...leadData } = lead;
      return {
        ...leadData,
        labels: (labelAssignments ?? []).map((assignment: any) => assignment.label),
      };
    });

    return {
      data: mappedData,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
      ...(counts
        ? (() => {
            const [newLeads, hotLeads, convertedLeads, staleLeads] = counts;
            return {
              summary: {
                totalLeads: total,
                newLeads,
                hotLeads,
                convertedLeads,
                conversionRate: total + convertedLeads > 0 ? Math.round((convertedLeads / (total + convertedLeads)) * 1000) / 10 : 0,
                staleLeads,
              },
            };
          })()
        : {}),
    };
  }

  async setStatus(
    id: string,
    statusName: string,
    tenantId: string,
    role?: string,
    currentUserId?: string
  ) {
    if (!this.statusRepository) {
      throw new Error('Status repository not initialized');
    }

    const status = await this.statusRepository.findOne({
      tenantId: tenantId,
      name: statusName,
    });

    if (!status) {
      throw new Error(
        `Status "${statusName}" not found in your organization. Please create it first in the Statuses configuration.`
      );
    }

    await this.getLead(id, tenantId, role, currentUserId);

    return this.leadRepository.update(id, {
      statusId: status.id,
    });
  }

  async setStage(
    id: string,
    stageName: string,
    tenantId: string,
    evidenceAttachmentIds: string[] = [],
    role?: string,
    currentUserId?: string
  ) {
    if (!this.stageRepository) {
      throw new Error('Stage repository not initialized');
    }

    const stage: any = this.prisma
      ? await this.prisma.stage.findFirst({
          where: { tenantId, name: stageName, entityType: 'lead', isActive: true },
          include: { evidences: { orderBy: { sortOrder: 'asc' } } },
        })
      : await this.stageRepository.findOne({ tenantId, name: stageName, entityType: 'lead' });

    if (!stage) {
      throw new Error(
        `Stage "${stageName}" not found in your organization. Please create it first in the Stages configuration.`
      );
    }

    const lead: any = await this.getLead(id, tenantId, role, currentUserId);
    if (lead.isDeal) throw new Error('Deal stage must be updated from Deal Management');

    const grandfatheredForStage = this.prisma
      ? await isEvidenceGrandfathered(this.prisma, tenantId, 'lead', lead, stage)
      : grandfatheredStageIds(lead).includes(stage.id);
    const requiredEvidence = grandfatheredForStage ? [] : (stage.evidences ?? []).filter(
      (evidence: { isRequired: boolean }) => evidence.isRequired
    );
    if (requiredEvidence.length > 0) {
      if (!this.prisma || evidenceAttachmentIds.length !== requiredEvidence.length) {
        throw new Error('Required stage evidence is missing');
      }
      const uniqueIds = [...new Set(evidenceAttachmentIds)];
      if (uniqueIds.length !== evidenceAttachmentIds.length) {
        throw new Error('Evidence attachments must be unique');
      }
      const attachments = await this.prisma.attachment.findMany({
        where: { id: { in: evidenceAttachmentIds }, tenantId, leadId: id },
        select: { id: true, fileType: true },
      });
      const byId = new Map(attachments.map((attachment) => [attachment.id, attachment]));
      const matchesType = (mime: string, allowed: unknown) => {
        const types = Array.isArray(allowed) ? allowed : [];
        return types.some((type) => {
          if (type === 'PDF') return mime === 'application/pdf';
          if (type === 'IMAGE') return mime.startsWith('image/');
          if (type === 'DOC') {
            return [
              'application/msword',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            ].includes(mime);
          }
          if (type === 'SHEET') {
            return [
              'application/vnd.ms-excel',
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            ].includes(mime);
          }
          return false;
        });
      };
      requiredEvidence.forEach(
        (requirement: { name: string; fileTypes: unknown }, index: number) => {
          const attachmentId = evidenceAttachmentIds[index];
          if (!attachmentId) throw new Error(`Required evidence "${requirement.name}" is missing`);
          const attachment = byId.get(attachmentId);
          if (!attachment) throw new Error(`Required evidence "${requirement.name}" is missing`);
          if (!matchesType(attachment.fileType ?? '', requirement.fileTypes)) {
            throw new Error(`Evidence "${requirement.name}" has an unsupported file type`);
          }
        }
      );
    }

    // Jalur lama (Detail Lead) mengunggah attachment lebih dahulu. Tandai attachment
    // tersebut sebagai evidence fase ini agar saat Lead mundur lalu maju lagi bukti
    // yang sama dapat dipakai ulang oleh workflow pipeline baru.
    if (this.prisma && evidenceAttachmentIds.length) {
      await Promise.all(
        evidenceAttachmentIds.map((attachmentId, index) =>
          this.prisma!.attachment.updateMany({
            where: { id: attachmentId, tenantId, leadId: id },
            data: {
              documentStageId: stage.id,
              documentName: requiredEvidence[index]?.name ?? null,
            },
          })
        )
      );
    }

    const updated = await this.leadRepository.update(id, {
      stageId: stage.id,
    });
    await this.logAudit({
      tenantId,
      entityId: id,
      entityType: 'lead',
      actorId: currentUserId,
      action: 'stage-change',
      changes: { stageId: { old: lead.stageId, new: stage.id } },
    });
    return updated;
  }

  async logActivity(
    leadId: string,
    activityType: string,
    actorId?: string,
    details?: {
      notes?: string;
      task?: {
        title: string;
        description?: string;
        dueDate?: Date;
        priority?: string;
        assignedUserId?: string;
      };
      call?: {
        title?: string;
        description?: string;
        duration?: number;
        callingNumber?: string;
        receivingNumber?: string;
      };
    }
  ) {
    if (!this.leadActivityRepository) {
      throw new Error('Lead activity repository not initialized');
    }

    const lead = await this.leadRepository.findById(leadId);
    if (!lead) throw new Error('Lead not found');

    const activityData: any = {
      tenant: { connect: { id: lead.tenantId } },
      lead: { connect: { id: lead.id } },
      customer: { connect: { id: lead.customerId } },
      activityType,
      actor: actorId ? { connect: { id: actorId } } : undefined,
    };

    if (details?.notes) {
      activityData.notes = {
        create: {
          content: details.notes,
        },
      };
    }

    if (details?.task) {
      activityData.tasks = {
        create: {
          title: details.task.title,
          description: details.task.description,
          dueDate: details.task.dueDate,
          priority: details.task.priority || 'normal',
          assignedUser: details.task.assignedUserId
            ? { connect: { id: details.task.assignedUserId } }
            : undefined,
        },
      };
    }

    if (details?.call) {
      activityData.callLogs = {
        create: {
          title: details.call.title,
          description: details.call.description,
          duration: details.call.duration,
          callingNumber: details.call.callingNumber,
          receivingNumber: details.call.receivingNumber,
        },
      };
    }

    return this.leadActivityRepository.create(activityData);
  }
}
