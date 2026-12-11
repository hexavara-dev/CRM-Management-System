import type { Prisma, PrismaClient } from '@prisma/client';
import {
  activeAdjustment,
  activeLogsForUnit,
  ancestorChain,
  additionTotal,
  sumLogs,
  toDateValue,
  todayInPriceZone,
  type AdjustmentRow,
  type PriceAdditionRow,
  type PriceLogRow,
} from './priceRules.js';

type Db = PrismaClient | Prisma.TransactionClient;
export type PricedUnit = {
  id: string;
  categoryId: string;
  typeVariantId: string;
  typeVariant: { basePrice: bigint; priceAdditions?: PriceAdditionRow[] };
};

/**
 * Satu-satunya perhitungan harga jual unit:
 * harga dasar disesuaikan (harga dasar varian + penyesuaian tipe/lokasi aktif + penyesuaian unit
 * terbaru) + komponen biaya tambahan varian (persentase dari harga dasar varian).
 * Harga yang ditetapkan di Pricing menggantikan harga dasar; biaya tambahan tetap ditambahkan.
 */
export function computeUnitPrices<U extends PricedUnit, A extends AdjustmentRow>(
  units: U[],
  parents: Map<string, string | null>,
  logs: PriceLogRow[],
  adjustments: A[],
  day: string
) {
  const adjustmentsByUnit = new Map<string, A[]>();
  for (const row of adjustments) {
    const rows = adjustmentsByUnit.get(row.unitId);
    if (rows) rows.push(row);
    else adjustmentsByUnit.set(row.unitId, [row]);
  }
  return units.map((unit) => {
    const { basePrice } = unit.typeVariant;
    const activeLogs = activeLogsForUnit(logs, unit.typeVariantId, ancestorChain(unit.categoryId, parents), day);
    const adjustment = activeAdjustment(adjustmentsByUnit.get(unit.id) ?? [], day);
    const logTotal = sumLogs(activeLogs);
    const amount = adjustment?.amount ?? BigInt(0);
    const additions = additionTotal(basePrice, unit.typeVariant.priceAdditions ?? []);
    const officialBase = basePrice + logTotal;
    const adjustedBasePrice = officialBase + amount;
    return {
      unit,
      activeLogs,
      adjustment,
      basePrice,
      logTotal,
      amount,
      additionTotal: additions,
      /** Harga dasar resmi tanpa penyesuaian unit; batas bawah harga dasar baru. */
      officialBase,
      /** Harga dasar setelah penyesuaian Pricing. */
      adjustedBasePrice,
      price: adjustedBasePrice + additions,
    };
  });
}

export async function loadCategoryParents(db: Db, tenantId: string) {
  const rows = await db.productCategory.findMany({ where: { tenantId }, select: { id: true, parentId: true } });
  return new Map(rows.map((row) => [row.id, row.parentId]));
}

export async function loadPriceLogs(db: Db, tenantId: string, units: PricedUnit[]): Promise<PriceLogRow[]> {
  const typeVariantIds = [...new Set(units.map((unit) => unit.typeVariantId))];
  if (typeVariantIds.length === 0) return [];
  return db.productVariantPriceLog.findMany({
    where: { tenantId, typeVariantId: { in: typeVariantIds } },
    select: {
      id: true,
      typeVariantId: true,
      categoryId: true,
      adjustmentPrice: true,
      effectiveStart: true,
      endDate: true,
      reason: true,
    },
  });
}

/** Rincian harga hari ini (zona waktu harga) per ID unit, dengan beberapa query sekaligus. */
export async function unitPriceBreakdowns(db: Db, tenantId: string, units: PricedUnit[], day = todayInPriceZone()) {
  if (units.length === 0) return new Map<string, { price: bigint; adjustedBasePrice: bigint; additionTotal: bigint }>();
  const [parents, logs, adjustments] = await Promise.all([
    loadCategoryParents(db, tenantId),
    loadPriceLogs(db, tenantId, units),
    db.unitPriceAdjustment.findMany({
      where: {
        tenantId,
        unitId: { in: units.map((unit) => unit.id) },
        status: 'APPROVED',
        effectiveDate: { lte: toDateValue(day) },
      },
      select: { unitId: true, amount: true, effectiveDate: true, approvedAt: true },
    }),
  ]);
  return new Map(
    computeUnitPrices(units, parents, logs, adjustments, day).map(({ unit, price, adjustedBasePrice, additionTotal }) => [
      unit.id,
      { price, adjustedBasePrice, additionTotal },
    ])
  );
}

/** Harga jual hari ini (zona waktu harga) per ID unit. */
export async function unitSellingPrices(db: Db, tenantId: string, units: PricedUnit[], day = todayInPriceZone()) {
  const breakdowns = await unitPriceBreakdowns(db, tenantId, units, day);
  return new Map([...breakdowns].map(([id, row]) => [id, row.price]));
}
