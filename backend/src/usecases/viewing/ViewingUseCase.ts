import type { Viewing, Status, Prisma, Attachment, PrismaClient } from '@prisma/client';
import type { PrismaGenericRepository } from '../../infrastructure/repositories/PrismaGenericRepository.js';
import type { CreateViewingDTO, UpdateViewingDTO } from '../../presentation/dtos/ViewingDTO.js';
import { localStorage } from '../../infrastructure/storage/localStorage.js';

export class ViewingUseCase {
  constructor(
    private viewingRepository: PrismaGenericRepository<Viewing, Prisma.ViewingDelegate>,
    private statusRepository: PrismaGenericRepository<Status, Prisma.StatusDelegate>,
    private attachmentRepository: PrismaGenericRepository<Attachment, Prisma.AttachmentDelegate>,
    private prisma: PrismaClient
  ) {}

  private readonly viewingInclude = {
    status: true,
    slot: true,
    lead: { include: { customer: true, project: true } },
    location: true,
    productUnit: {
      include: {
        variant: { select: { id: true, name: true } },
        typeVariant: { select: { id: true, name: true } },
      },
    },
    source: true,
    actor: {
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
      },
    },
  };

  private async validateRelations(
    dto: CreateViewingDTO | UpdateViewingDTO,
    tenantId: string
  ) {
    const [slot, lead, location, productUnit, source, actor, status] = await Promise.all([
      dto.slotId
        ? this.prisma.inventorySlot.findFirst({
            where: { id: dto.slotId, tenantId },
            select: { id: true },
          })
        : undefined,
      dto.leadId
        ? this.prisma.lead.findFirst({
            where: { id: dto.leadId, tenantId, isDeleted: false },
            select: { id: true, projectId: true },
          })
        : undefined,
      dto.locationId
        ? this.prisma.location.findFirst({
            where: { id: dto.locationId, tenantId },
            select: { id: true },
          })
        : undefined,
      dto.productUnitId
        ? this.prisma.productUnit.findFirst({
            where: { id: dto.productUnitId, tenantId },
            select: { id: true, variant: { select: { productId: true } } },
          })
        : undefined,
      dto.sourceId
        ? this.prisma.source.findFirst({
            where: { id: dto.sourceId, tenantId, type: 'viewing' },
            select: { id: true },
          })
        : undefined,
      dto.actorId
        ? this.prisma.user.findFirst({ where: { id: dto.actorId, tenantId }, select: { id: true } })
        : undefined,
      dto.statusId
        ? this.prisma.status.findFirst({
            where: { id: dto.statusId, tenantId, type: 'viewing' },
            select: { id: true },
          })
        : undefined,
    ]);

    if (dto.slotId && !slot) throw new Error('Inventory slot not found');
    if (dto.leadId && !lead) throw new Error('Lead not found');
    if (dto.locationId && !location) throw new Error('Location not found');
    if (dto.productUnitId && !productUnit) throw new Error('Product unit not found');
    if (lead && productUnit && lead.projectId && productUnit.variant.productId !== lead.projectId) {
      throw new Error('Product unit does not belong to the Lead project');
    }
    if (dto.sourceId && !source) throw new Error('Source not found');
    if (dto.actorId && !actor) throw new Error('Actor not found');
    if (dto.statusId && !status) throw new Error('Status not found');
  }

  async createViewing(dto: CreateViewingDTO, createdById?: string) {
    if (!dto.tenantId || !dto.scheduledAt) {
      throw new Error('Missing required fields: tenantId or scheduledAt');
    }

    await this.validateRelations(dto, dto.tenantId);

    const defaultStatus = await this.statusRepository.findOne({
      tenantId: dto.tenantId,
      type: 'viewing',
      isDefaultStatus: true,
    });

    const data: Prisma.ViewingCreateInput = {
      tenant: { connect: { id: dto.tenantId } },
      scheduledAt: dto.scheduledAt,
    };

    if (dto.name !== undefined) data.name = dto.name;
    if (dto.email !== undefined) data.email = dto.email;
    if (dto.notes !== undefined) data.notes = dto.notes;
    if (dto.slotId) data.slot = { connect: { id: dto.slotId } };
    if (dto.leadId) data.lead = { connect: { id: dto.leadId } };
    if (dto.locationId) data.location = { connect: { id: dto.locationId } };
    if (dto.productUnitId) data.productUnit = { connect: { id: dto.productUnitId } };
    if (dto.sourceId) data.source = { connect: { id: dto.sourceId } };
    if (dto.actorId) data.actor = { connect: { id: dto.actorId } };

    if (dto.statusId) {
      data.status = { connect: { id: dto.statusId } };
    } else if (defaultStatus) {
      data.status = { connect: { id: defaultStatus.id } };
    }

    return this.prisma.$transaction(async (tx) => {
      const viewing = await tx.viewing.create({ data, include: this.viewingInclude });

      if (dto.leadId) {
        const unitName = viewing.productUnit
          ? `${viewing.productUnit.code}${viewing.productUnit.name ? ` - ${viewing.productUnit.name}` : ''}`
          : undefined;
        const summary = [
          `Survey ${viewing.status?.name ?? 'Terjadwal'} dijadwalkan pada ${viewing.scheduledAt.toLocaleString('id-ID')}.`,
          unitName ? `Unit: ${unitName}.` : undefined,
          dto.notes?.trim() ? `Catatan: ${dto.notes.trim()}` : undefined,
        ]
          .filter(Boolean)
          .join(' ');

        await tx.leadActivity.create({
          data: {
            tenantId: dto.tenantId,
            leadId: dto.leadId,
            customerId: viewing.lead?.customerId ?? null,
            actorId: createdById ?? null,
            activityType: 'visit',
            notes: { create: { tenantId: dto.tenantId, title: 'Jadwal Survey', content: summary } },
          },
        });
      }

      return viewing;
    });
  }

  async getViewing(id: string, tenantId: string) {
    const viewing = await this.viewingRepository.findOne(
      { id, tenantId },
      this.viewingInclude
    );
    if (!viewing) {
      throw new Error('Viewing not found');
    }
    return viewing;
  }

  async getAllViewings(tenantId: string, page: number = 1, limit: number = 10, filters: any = {}) {
    const skip = (page - 1) * limit;
    const take = limit;

    const { startDate, endDate, ...otherFilters } = filters;
    const where: any = { tenantId, ...otherFilters };

    if (startDate || endDate) {
      where.scheduledAt = {};
      if (startDate) {
        where.scheduledAt.gte = new Date(startDate);
      }
      if (endDate) {
        where.scheduledAt.lte = new Date(endDate);
      }
    }

    const [data, total] = await Promise.all([
      this.viewingRepository.findAll({
        where,
        skip,
        take,
        include: this.viewingInclude,
        orderBy: { scheduledAt: 'desc' },
      }),
      this.viewingRepository.count(where),
    ]);

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async updateViewing(id: string, tenantId: string, dto: UpdateViewingDTO) {
    await this.getViewing(id, tenantId);
    await this.validateRelations(dto, tenantId);

    if (dto.statusId) {
      const status = await this.statusRepository.findById(dto.statusId);
      if (status && status.isClosingStatus && status.type === 'viewing') {
        throw new Error(
          'Cannot manually set viewing to a closing status. Please use the evidence upload flow.'
        );
      }
    }

    const data: Prisma.ViewingUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.email !== undefined) data.email = dto.email;
    if (dto.scheduledAt !== undefined) data.scheduledAt = dto.scheduledAt;
    if (dto.notes !== undefined) data.notes = dto.notes;

    if (dto.slotId) data.slot = { connect: { id: dto.slotId } };
    else if (dto.slotId === null) data.slot = { disconnect: true };

    if (dto.leadId) data.lead = { connect: { id: dto.leadId } };
    else if (dto.leadId === null) data.lead = { disconnect: true };

    if (dto.locationId) data.location = { connect: { id: dto.locationId } };
    else if (dto.locationId === null) data.location = { disconnect: true };

    if (dto.productUnitId) data.productUnit = { connect: { id: dto.productUnitId } };
    else if (dto.productUnitId === null) data.productUnit = { disconnect: true };

    if (dto.sourceId) data.source = { connect: { id: dto.sourceId } };
    else if (dto.sourceId === null) data.source = { disconnect: true };

    if (dto.actorId) data.actor = { connect: { id: dto.actorId } };
    else if (dto.actorId === null) data.actor = { disconnect: true };

    if (dto.statusId) data.status = { connect: { id: dto.statusId } };
    else if (dto.statusId === null) data.status = { disconnect: true };

    return this.viewingRepository.update(id, data);
  }

  async deleteViewing(id: string, tenantId: string) {
    await this.getViewing(id, tenantId);
    return this.viewingRepository.delete(id);
  }

  async uploadEvidence(
    viewingId: string,
    tenantId: string,
    file: Express.Multer.File,
    payload: UpdateViewingDTO
  ) {
    await this.getViewing(viewingId, tenantId);

    const closingStatus = await this.statusRepository.findOne({
      tenantId: tenantId,
      type: 'viewing',
      isClosingStatus: true,
    });

    if (!closingStatus) {
      throw new Error('No closing status defined for viewing in this tenant');
    }

    // 1. Upload to Supabase
    const fileExt = file.originalname.split('.').pop() || '';
    const now = new Date();
    const datePart = now.toISOString().split('T')[0] || '';
    const yyyyMMdd = datePart.replace(/-/g, '');
    const timePart = now.toTimeString().split(' ')[0] || '';
    const hhmmss = timePart.replace(/:/g, '');
    const fileName = `bukti_visit_${yyyyMMdd}_${hhmmss}.${fileExt}`;
    const filePath = `${tenantId}/viewing/${viewingId}/${fileName}`;

    await localStorage.upload(filePath, file.buffer);
    const { publicUrl } = localStorage.getPublicUrl(filePath);

    // 2. Wrap DB writes in a transaction for atomicity
    try {
      await this.prisma.$transaction(async (tx) => {
        // 2a. Create Attachment record
        await tx.attachment.create({
          data: {
            tenant: { connect: { id: tenantId } },
            Viewing: { connect: { id: viewingId } },
            fileName: file.originalname,
            fileUrl: publicUrl,
            fileType: file.mimetype,
            fileSize: file.size,
          },
        });

        // 2b. Update Viewing status and other details
        const dataUpdate: Prisma.ViewingUpdateInput = {
          status: { connect: { id: closingStatus.id } },
        };

        if (payload.name !== undefined) dataUpdate.name = payload.name;
        if (payload.email !== undefined) dataUpdate.email = payload.email;
        if (payload.scheduledAt !== undefined) dataUpdate.scheduledAt = payload.scheduledAt;
        if (payload.notes !== undefined) dataUpdate.notes = payload.notes;

        return tx.viewing.update({ where: { id: viewingId }, data: dataUpdate });
      });
    } catch (dbError) {
      // Compensating action: remove the already-uploaded file from Supabase
      // to prevent ghost files when the DB transaction rolls back.
      await localStorage.remove([filePath]);
      throw dbError;
    }

    return this.viewingRepository.findOne({ id: viewingId, tenantId });
  }

  async failViewing(viewingId: string, tenantId: string, reason?: string) {
    await this.getViewing(viewingId, tenantId);

    const failedStatus = await this.statusRepository.findOne({
      tenantId: tenantId,
      type: 'viewing',
      isFailedStatus: true,
    });

    if (!failedStatus) {
      throw new Error('No failed status defined for viewing in this tenant');
    }

    const dataUpdate: Prisma.ViewingUpdateInput = {
      status: { connect: { id: failedStatus.id } },
    };

    if (reason) {
      // If there are existing notes, we append the reason or just overwrite?
      // Let's just overwrite for now or prepend. Overwriting is simpler.
      dataUpdate.notes = reason;
    }

    return this.viewingRepository.update(viewingId, dataUpdate);
  }
}
