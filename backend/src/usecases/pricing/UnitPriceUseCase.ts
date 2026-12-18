import type { PriceAdjustmentStatus, Prisma, PrismaClient, ProductUnitStatus } from '@prisma/client';
import { categoryWithDescendants } from '../product/catalogRules.js';
import {
  PRICE_APPROVAL_ENABLED,
  needsApproval,
  toDateValue,
  todayInPriceZone,
} from './priceRules.js';
import { loadLocationPaths } from '../product/locationPaths.js';
import { computeUnitPrices, loadCategoryParents, loadPriceLogs } from './unitPrices.js';

export type UnitPriceFilters = {
  page: number;
  limit: number;
  search?: string | undefined;
  productId?: string;
  variantId?: string;
  categoryId?: string;
  status?: ProductUnitStatus;
  date?: string;
};

/** `price` adalah harga jual final yang diinginkan, bukan selisih. */
export type AdjustmentInput = { price: number; reason: string; effectiveDate: string };

export type Actor = { tenantId: string; userId: string };

const ZERO = BigInt(0);
const userSelect = { select: { id: true, name: true } } as const;

const unitInclude = (tenantId: string) =>
  ({
    variant: {
      select: {
        id: true,
        name: true,
        product: { select: { id: true, name: true } },
      },
    },
    typeVariant: {
      select: {
        id: true,
        name: true,
        basePrice: true,
        minPrice: true,
        priceAdditions: {
          where: { tenantId },
          orderBy: { sortOrder: 'asc' },
          select: { type: true, value: true },
        },
      },
    },
    category: { select: { id: true, name: true, type: true } },
  }) satisfies Prisma.ProductUnitInclude;

type UnitWithVariant = Prisma.ProductUnitGetPayload<{ include: ReturnType<typeof unitInclude> }>;

function pricingVariant(unit: UnitWithVariant) {
  return unit.typeVariant ?? (unit.variant as unknown as UnitWithVariant['typeVariant']);
}

/** Harga dasar resmi (harga dasar varian + penyesuaian tipe/lokasi) adalah batas bawah harga dasar baru. */
/** Harga jual resmi (tanpa penyesuaian unit): harga dasar resmi + biaya tambahan varian. */
const officialSellingPrice = (row: { officialBase: bigint; additionTotal: bigint }) => row.officialBase + row.additionTotal;

function assertAtLeastOfficialPrice(priced: { unit: { code: string }; officialBase: bigint; additionTotal: bigint }[], price: number) {
  const below = priced.filter((row) => BigInt(price) < officialSellingPrice(row));
  if (!below.length) return;
  const lowest = below.reduce((max, row) => (officialSellingPrice(row) > max ? officialSellingPrice(row) : max), BigInt(0));
  throw new Error(
    `Harga jual tidak boleh lebih rendah dari harga jual resmi (${below.map((row) => row.unit.code).slice(0, 5).join(', ')}${below.length > 5 ? `, dan ${below.length - 5} lainnya` : ''}): minimal Rp ${new Intl.NumberFormat('id-ID').format(lowest)}.`
  );
}

export class UnitPriceUseCase {
  constructor(private prisma: PrismaClient) {}

  private async approvedAdjustments(tenantId: string, unitIds: string[], day: string) {
    if (unitIds.length === 0) return [];
    return this.prisma.unitPriceAdjustment.findMany({
      where: {
        tenantId,
        unitId: { in: unitIds },
        status: 'APPROVED',
        effectiveDate: { lte: toDateValue(day) },
      },
      include: { requestedBy: userSelect, approvedBy: userSelect },
    });
  }

  /** Price breakdown of loaded units on the given day, using a few batched queries. */
  private async price(tenantId: string, units: UnitWithVariant[], day: string) {
    // Harga dibaca dari varian; data lama tanpa varian memakai tipenya.
    const priceable = units.map((unit) => ({
      ...unit,
      typeVariant: pricingVariant(unit),
      typeVariantId: unit.typeVariantId ?? unit.variantId,
    }));
    const [parents, logs, adjustments] = await Promise.all([
      loadCategoryParents(this.prisma, tenantId),
      loadPriceLogs(this.prisma, tenantId, priceable),
      this.approvedAdjustments(tenantId, units.map((u) => u.id), day),
    ]);
    return computeUnitPrices(priceable, parents, logs, adjustments, day);
  }

  private async findUnit(unitId: string, tenantId: string) {
    const unit = await this.prisma.productUnit.findFirst({
      where: { id: unitId, tenantId },
      include: unitInclude(tenantId),
    });
    if (!unit) throw new Error('Unit not found');
    return unit;
  }

  async list(tenantId: string, filters: UnitPriceFilters) {
    const day = filters.date ?? todayInPriceZone();
    const where: Prisma.ProductUnitWhereInput = { tenantId };
    if (filters.search) where.code = { contains: filters.search };
    if (filters.productId) where.variant = { productId: filters.productId, tenantId };
    if (filters.variantId) where.variantId = filters.variantId;
    if (filters.status) where.status = filters.status;
    if (filters.categoryId) {
      where.categoryId = {
        in: await categoryWithDescendants(this.prisma, tenantId, filters.categoryId),
      };
    }

    // Semua unit yang cocok dengan filter dihitung harganya sekali, agar ringkasan
    // (jumlah project, status, dan nilai harga jual) mencakup seluruh hasil filter,
    // lalu dipotong per halaman untuk tabel.
    const [allUnits, pendingAdjustments] = await Promise.all([
      this.prisma.productUnit.findMany({ where, include: unitInclude(tenantId), orderBy: [{ code: 'asc' }, { id: 'asc' }] }),
      this.prisma.unitPriceAdjustment.count({ where: { tenantId, status: 'PENDING' } }),
    ]);
    const total = allUnits.length;
    const pricedAll = await this.price(tenantId, allUnits, day);
    const start = (filters.page - 1) * filters.limit;
    const priced = pricedAll.slice(start, start + filters.limit);

    const pendingUnits = new Set(
      (
        await this.prisma.unitPriceAdjustment.findMany({
          where: { tenantId, status: 'PENDING', unitId: { in: priced.map((p) => p.unit.id) } },
          select: { unitId: true },
        })
      ).map((row) => row.unitId)
    );

    const byStatus: Record<ProductUnitStatus, number> = {
      AVAILABLE: 0,
      RESERVED: 0,
      BOOKED: 0,
      SOLD: 0,
      BLOCKED: 0,
    };
    let unsoldValue = ZERO;
    const projects = new Set<string>();
    for (const { unit, price } of pricedAll) {
      byStatus[unit.status] += 1;
      projects.add(unit.variant.product.id);
      if (unit.status !== 'SOLD') unsoldValue += price;
    }

    const paths = await loadLocationPaths(this.prisma, tenantId, priced.map(({ unit }) => unit.categoryId));
    const data = priced.map(({ unit, basePrice, logTotal, amount, adjustedBasePrice, additionTotal, price }) => ({
      unitId: unit.id,
      code: unit.code,
      name: unit.name,
      status: unit.status,
      product: unit.variant.product,
      variant: { id: unit.variant.id, name: unit.variant.name, minPrice: pricingVariant(unit).minPrice },
      typeVariant: { id: pricingVariant(unit).id, name: pricingVariant(unit).name },
      location: { ...unit.category, path: paths.get(unit.categoryId) ?? '' },
      basePrice,
      adjustedBasePrice,
      priceAdditionTotal: additionTotal,
      priceLogTotal: logTotal,
      adjustment: amount,
      sellingPrice: price,
      hasPendingAdjustment: pendingUnits.has(unit.id),
    }));

    return {
      data,
      meta: {
        total,
        page: filters.page,
        limit: filters.limit,
        totalPages: Math.ceil(total / filters.limit),
      },
      summary: {
        totalUnits: total,
        totalProjects: projects.size,
        byStatus,
        /** Jumlah harga jual unit yang belum terjual (status selain SOLD). */
        unsoldValue,
        pendingAdjustments,
        date: day,
      },
    };
  }

  async detail(unitId: string, tenantId: string, date?: string) {
    const day = date ?? todayInPriceZone();
    const unit = await this.findUnit(unitId, tenantId);
    const [priced] = await this.price(tenantId, [unit], day);
    const pending = await this.prisma.unitPriceAdjustment.findFirst({
      where: { tenantId, unitId, status: 'PENDING' },
      include: { requestedBy: userSelect },
    });
    const { activeLogs, adjustment, basePrice, logTotal, amount, adjustedBasePrice, additionTotal, price } = priced!;
    return {
      unitId: unit.id,
      code: unit.code,
      status: unit.status,
      product: unit.variant.product,
      variant: { id: unit.variant.id, name: unit.variant.name, minPrice: pricingVariant(unit).minPrice },
      typeVariant: { id: pricingVariant(unit).id, name: pricingVariant(unit).name },
      location: unit.category,
      date: day,
      basePrice,
      adjustedBasePrice,
      priceAdditionTotal: additionTotal,
      priceLogs: activeLogs,
      priceLogTotal: logTotal,
      activeAdjustment: adjustment,
      adjustment: amount,
      sellingPrice: price,
      pendingAdjustment: pending,
    };
  }

  async history(unitId: string, tenantId: string, page: number, limit: number) {
    await this.findUnit(unitId, tenantId);
    const where = { tenantId, unitId };
    const [data, total] = await Promise.all([
      this.prisma.unitPriceAdjustment.findMany({
        where,
        include: { requestedBy: userSelect, approvedBy: userSelect },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.unitPriceAdjustment.count({ where }),
    ]);
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async createAdjustment(unitId: string, actor: Actor, input: AdjustmentInput) {
    const today = todayInPriceZone();
    if (input.effectiveDate < today) throw new Error('effectiveDate must be today or later');

    const unit = await this.findUnit(unitId, actor.tenantId);
    if (unit.status === 'SOLD') throw new Error('Price of a sold unit cannot be adjusted (conflict)');

    const [priced] = await this.price(actor.tenantId, [unit], input.effectiveDate);
    assertAtLeastOfficialPrice([priced!], input.price);
    const data = this.adjustmentData(priced!, actor, input);
    if (data.priceAfter === data.priceBefore) throw new Error('price must differ from the current selling price');

    return this.prisma.$transaction(async (tx) => {
      const pending = await tx.unitPriceAdjustment.count({
        where: { tenantId: actor.tenantId, unitId, status: 'PENDING' },
      });
      if (pending > 0) {
        throw new Error('This unit already has a pending adjustment (conflict)');
      }
      return tx.unitPriceAdjustment.create({
        data,
        include: { requestedBy: userSelect, approvedBy: userSelect },
      });
    });
  }

  /**
   * Baris penyesuaian untuk satu unit yang sudah dihitung harganya.
   * input.price adalah harga jual final unit pada tanggal efektif (sudah termasuk biaya tambahan).
   * Yang disimpan adalah total penyesuaian unit terhadap harga jual resmi
   * (harga jual baru - harga dasar varian - kenaikan tipe/blok aktif - biaya tambahan).
   */
  private adjustmentData(
    priced: Awaited<ReturnType<UnitPriceUseCase['price']>>[number],
    actor: Actor,
    input: AdjustmentInput
  ) {
    const { unit, price } = priced;
    const priceAfter = BigInt(input.price);
    // Penyesuaian unit menggantikan yang lama, jadi dihitung dari harga jual resmi.
    const amount = priceAfter - officialSellingPrice(priced);
    const minPrice = pricingVariant(unit).minPrice;
    const status: PriceAdjustmentStatus = needsApproval(priceAfter, minPrice) ? 'PENDING' : 'APPROVED';
    return {
      tenantId: actor.tenantId,
      unitId: unit.id,
      amount,
      priceBefore: price,
      priceAfter,
      minPrice,
      reason: input.reason,
      effectiveDate: toDateValue(input.effectiveDate),
      status,
      requestedById: actor.userId,
      ...(status === 'APPROVED' && PRICE_APPROVAL_ENABLED
        ? { approvedById: actor.userId, approvedAt: new Date() }
        : {}),
    };
  }

  /**
   * Menetapkan harga jual final yang sama untuk banyak unit dari satu project
   * sekaligus, dalam satu transaksi. Unit yang harganya sudah sama dilewati.
   */
  async createBulkAdjustment(unitIds: string[], actor: Actor, input: AdjustmentInput) {
    const today = todayInPriceZone();
    if (input.effectiveDate < today) throw new Error('effectiveDate must be today or later');

    const units = await this.prisma.productUnit.findMany({
      where: { id: { in: unitIds }, tenantId: actor.tenantId },
      include: unitInclude(actor.tenantId),
      orderBy: [{ code: 'asc' }, { id: 'asc' }],
    });
    const found = new Set(units.map((u) => u.id));
    const missing = unitIds.filter((id) => !found.has(id));
    if (missing.length > 0) throw new Error(`Units not found: ${missing.join(', ')}`);

    if (new Set(units.map((u) => u.variant.product.id)).size > 1) {
      throw new Error('All units must be from the same project');
    }
    const sold = units.filter((u) => u.status === 'SOLD').map((u) => u.code);
    if (sold.length > 0) {
      throw new Error(`Price of a sold unit cannot be adjusted (conflict): ${sold.join(', ')}`);
    }

    const priced = await this.price(actor.tenantId, units, input.effectiveDate);
    assertAtLeastOfficialPrice(priced, input.price);
    const rows = priced
      .map((p) => this.adjustmentData(p, actor, input))
      .filter((r) => r.priceAfter !== r.priceBefore);
    if (rows.length === 0) throw new Error('price must differ from the current selling price of at least one unit');

    const created = await this.prisma.$transaction(async (tx) => {
      const pending = await tx.unitPriceAdjustment.findMany({
        where: { tenantId: actor.tenantId, unitId: { in: unitIds }, status: 'PENDING' },
        select: { unitId: true },
      });
      if (pending.length > 0) {
        const codes = units.filter((u) => pending.some((p) => p.unitId === u.id)).map((u) => u.code);
        throw new Error(`Units already have a pending adjustment (conflict): ${codes.join(', ')}`);
      }
      return Promise.all(rows.map((data) => tx.unitPriceAdjustment.create({ data })));
    });

    const codeOf = new Map(units.map((u) => [u.id, u.code]));
    return {
      count: created.length,
      data: created.map((row) => ({
        id: row.id,
        unitId: row.unitId,
        code: codeOf.get(row.unitId)!,
        priceBefore: row.priceBefore,
        priceAfter: row.priceAfter,
        minPrice: row.minPrice,
        status: row.status,
      })),
    };
  }

  async listAdjustments(
    tenantId: string,
    filters: { status?: PriceAdjustmentStatus; page: number; limit: number }
  ) {
    const where: Prisma.UnitPriceAdjustmentWhereInput = { tenantId };
    if (filters.status) where.status = filters.status;
    const [data, total] = await Promise.all([
      this.prisma.unitPriceAdjustment.findMany({
        where,
        include: {
          requestedBy: userSelect,
          approvedBy: userSelect,
          unit: {
            select: {
              id: true,
              code: true,
              variant: { select: { id: true, name: true, product: { select: { id: true, name: true } } } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
      }),
      this.prisma.unitPriceAdjustment.count({ where }),
    ]);
    return {
      data,
      meta: {
        total,
        page: filters.page,
        limit: filters.limit,
        totalPages: Math.ceil(total / filters.limit),
      },
    };
  }

  /** Approves or rejects a pending adjustment exactly once. */
  async review(id: string, actor: Actor, decision: 'APPROVED' | 'REJECTED', note?: string) {
    if (decision === 'REJECTED' && !note?.trim()) throw new Error('note is required to reject');
    const result = await this.prisma.unitPriceAdjustment.updateMany({
      where: { id, tenantId: actor.tenantId, status: 'PENDING' },
      data: {
        status: decision,
        approvedById: actor.userId,
        approvedAt: new Date(),
        reviewNote: note?.trim() || null,
      },
    });
    if (result.count === 0) {
      const exists = await this.prisma.unitPriceAdjustment.findFirst({
        where: { id, tenantId: actor.tenantId },
        select: { id: true },
      });
      if (!exists) throw new Error('Adjustment not found');
      throw new Error('Only pending adjustments can be reviewed (conflict)');
    }
    return this.prisma.unitPriceAdjustment.findFirst({
      where: { id, tenantId: actor.tenantId },
      include: { requestedBy: userSelect, approvedBy: userSelect },
    });
  }
}
