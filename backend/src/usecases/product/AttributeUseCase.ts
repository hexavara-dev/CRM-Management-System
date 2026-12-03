import type { AttributeDataType, AttributeSource, Prisma, PrismaClient } from '@prisma/client';

export type AttributeDefinitionInput = {
  name?: string;
  /** Backward-compatible API input; server generates the stored code from name. */
  code?: string;
  dataType?: AttributeDataType;
  source?: AttributeSource;
  iconKey?: string | null;
  unit?: string | null;
  isActive?: boolean;
};

/** Master data of attribute definitions (name, code, data type, unit). Values live in product_attributes. */
export class AttributeUseCase {
  constructor(private prisma: PrismaClient) {}

  private codeOf(name: string) {
    return name
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('id-ID')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 100);
  }

  private async assertNameAvailable(tenantId: string, name: string, exceptId?: string) {
    const code = this.codeOf(name);
    if (!code) throw new Error('Invalid specification name');
    const exclude = exceptId ? { id: { not: exceptId } } : {};
    const existing = await this.prisma.attribute.findFirst({
      where: {
        tenantId,
        source: 'UNIT_TYPE',
        OR: [
          { name, ...exclude },
          { code, ...exclude },
        ],
      },
      select: { id: true },
    });
    if (existing)
      throw new Error('Conflict: Nama spesifikasi sudah digunakan. Gunakan nama yang berbeda.');
    return code;
  }

  async list(tenantId: string) {
    const rows = await this.prisma.attribute.findMany({
      where: { tenantId },
      include: { _count: { select: { values: true } } },
      orderBy: { name: 'asc' },
    });
    return {
      data: rows.map(({ _count, ...row }) => ({
        ...row,
        usageCount: _count.values,
      })),
    };
  }

  private async find(id: string, tenantId: string) {
    const row = await this.prisma.attribute.findFirst({
      where: { id, tenantId },
    });
    if (!row) throw new Error('Attribute not found');
    this.assertNotFacility(row.source);
    return row;
  }

  /** Fasilitas proyek hanya dikelola lewat ProjectFacilityUseCase. */
  private assertNotFacility(source: AttributeSource | undefined) {
    if (source === 'PROJECT')
      throw new Error(
        'Invalid source: project facilities must be managed through /api/project-facilities'
      );
  }

  async create(tenantId: string, input: AttributeDefinitionInput) {
    if (!input.name || !input.dataType) {
      throw new Error('name and dataType are required');
    }
    this.assertNotFacility(input.source);
    const name = input.name.trim();
    const code = await this.assertNameAvailable(tenantId, name);
    return this.prisma.attribute.create({
      data: {
        tenantId,
        name,
        code,
        dataType: input.dataType,
        source: 'UNIT_TYPE',
        iconKey: input.iconKey ?? null,
        unit: input.unit ?? null,
      },
    });
  }

  async update(id: string, tenantId: string, input: AttributeDefinitionInput) {
    const current = await this.find(id, tenantId);
    this.assertNotFacility(input.source);
    const data: Prisma.AttributeUpdateInput = {};
    if (input.name !== undefined) {
      const name = input.name.trim();
      await this.assertNameAvailable(tenantId, name, current.id);
      data.name = name;
    }
    if (input.dataType !== undefined && input.dataType !== current.dataType) {
      const used = await this.prisma.productAttribute.count({ where: { attributeId: id, tenantId } });
      if (used > 0) {
        throw new Error('Conflict: Tipe nilai tidak dapat diubah karena spesifikasi ini sudah digunakan.');
      }
      data.dataType = input.dataType;
    }
    if (input.iconKey !== undefined) data.iconKey = input.iconKey;
    if (input.unit !== undefined) data.unit = input.unit;
    if (input.isActive !== undefined) data.isActive = input.isActive;
    return this.prisma.attribute.update({ where: { id }, data });
  }

  /** Fails with a conflict while any product still holds a value for this attribute. */
  async remove(id: string, tenantId: string) {
    await this.find(id, tenantId);
    const used = await this.prisma.productAttribute.count({ where: { attributeId: id, tenantId } });
    if (used > 0) {
      throw new Error(
        'Spesifikasi ini tidak dapat dihapus karena masih digunakan oleh tipe unit. Nonaktifkan spesifikasi jika tidak ingin digunakan lagi. (conflict)'
      );
    }
    await this.prisma.attribute.delete({ where: { id } });
  }
}
