import { Prisma, type PrismaClient } from '@prisma/client';
import { createTenantDefaults } from '../auth/tenantDefaults.js';

export type BusinessCategoryInput = { name: string; description?: string | null };

const NOT_FOUND = 'Kategori bisnis tidak ditemukan (not found).';
const DUPLICATE = 'Conflict: Nama kategori bisnis sudah dipakai.';

const templateName = (name: string) => `Template – ${name}`.slice(0, 150);

const CATEGORY_SELECT = {
  id: true,
  name: true,
  description: true,
  templateCompanyId: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { companies: true } },
} satisfies Prisma.BusinessCategorySelect;

type CategoryRow = Prisma.BusinessCategoryGetPayload<{ select: typeof CATEGORY_SELECT }>;

const present = ({ _count, ...row }: CategoryRow) => ({ ...row, companyCount: _count.companies });

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/**
 * Kategori bisnis Super Admin. Setiap kategori punya company template (tanpa user, tersembunyi) yang
 * konfigurasinya diatur lewat menu yang sudah ada dan disalin ke company baru berkategori tersebut.
 */
export class BusinessCategoryUseCase {
  constructor(private prisma: PrismaClient) {}

  async list() {
    const rows = await this.prisma.businessCategory.findMany({ orderBy: { name: 'asc' }, select: CATEGORY_SELECT });
    return rows.map(present);
  }

  async get(id: string) {
    const row = await this.prisma.businessCategory.findUnique({ where: { id }, select: CATEGORY_SELECT });
    if (!row) throw new Error(NOT_FOUND);
    return present(row);
  }

  /** Kategori baru beserta company template yang langsung berisi data bawaan company baru. */
  async create(input: BusinessCategoryInput) {
    try {
      const id = await this.prisma.$transaction(async (tx) => {
        const template = await tx.company.create({ data: { name: templateName(input.name), isTemplate: true }, select: { id: true } });
        await createTenantDefaults(tx, template.id);
        const category = await tx.businessCategory.create({
          data: { name: input.name, description: input.description ?? null, templateCompanyId: template.id },
          select: { id: true },
        });
        return category.id;
      });
      return this.get(id);
    } catch (error) {
      if (isUniqueViolation(error)) throw new Error(DUPLICATE);
      throw error;
    }
  }

  async update(id: string, input: Partial<BusinessCategoryInput>) {
    const current = await this.get(id);
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.businessCategory.update({
          where: { id },
          data: {
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.description !== undefined ? { description: input.description } : {}),
          },
        });
        // Nama company template mengikuti nama kategori agar mudah dikenali saat dibuka.
        if (input.name !== undefined && input.name !== current.name) {
          await tx.company.update({ where: { id: current.templateCompanyId }, data: { name: templateName(input.name) } });
        }
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new Error(DUPLICATE);
      throw error;
    }
    return this.get(id);
  }

  /**
   * Hapus kategori: company template dihapus (seluruh konfigurasinya ikut terhapus), kategori terhapus lewat
   * FK cascade, dan company pemakai menjadi tanpa kategori lewat FK set null. Company pemakai tidak berubah.
   */
  async remove(id: string) {
    const current = await this.get(id);
    try {
      await this.prisma.company.delete({ where: { id: current.templateCompanyId } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === 'P2003' || error.code === 'P2014')) {
        throw new Error('Conflict: Template masih berisi data (mis. produk/unit) yang mencegah penghapusan. Hapus data tersebut dari template terlebih dahulu.');
      }
      throw error;
    }
    return { id, companyCount: current.companyCount };
  }

  /** Company template kategori; dipakai saat membuat company baru. */
  async templateCompanyId(id: string) {
    const row = await this.prisma.businessCategory.findUnique({ where: { id }, select: { templateCompanyId: true } });
    if (!row) throw new Error(NOT_FOUND);
    return row.templateCompanyId;
  }
}
