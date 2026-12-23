import { Prisma, type CostCategoryType, type PrismaClient } from '@prisma/client';

export const MAX_WBS_DEPTH = 5;

export type CostWbsCostInput = { categoryId: string; unitCost: number };
export type CostWbsCreateInput = {
  parentId?: string | null;
  description: string;
  volume?: number;
  unit?: string | null;
  costs?: CostWbsCostInput[];
};
export type CostWbsUpdateInput = Partial<Omit<CostWbsCreateInput, 'parentId'>>;

/**
 * `seeAll` (cost.projects.manage) melihat semua proyek company; selain itu hanya proyek tempat user menjadi anggota.
 * `canManage` (cost.planning.manage) boleh mengubah WBS & RAB.
 */
export type CostWbsActor = { tenantId: string; userId: string; seeAll: boolean; canManage: boolean };

type Tx = Prisma.TransactionClient;
type ItemRow = {
  id: string;
  parentId: string | null;
  description: string;
  volume: Prisma.Decimal | string | number;
  unit: string | null;
  sortOrder: number;
  createdAt: Date;
  costs: { categoryId: string; unitCost: Prisma.Decimal | string | number; category: { costType: CostCategoryType } }[];
};

const D = (value: Prisma.Decimal | string | number) => new Prisma.Decimal(value);
const money = (value: Prisma.Decimal) => value.toDecimalPlaces(2).toFixed(2);
const bySiblingOrder = (a: ItemRow, b: ItemRow) => a.sortOrder - b.sortOrder || a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id);

/** Biaya leaf per kategori: Per Item = harga × volume, Borongan = nilai borongan. */
export function lineCost(costType: CostCategoryType, unitCost: Prisma.Decimal | string | number, volume: Prisma.Decimal | string | number) {
  return costType === 'BORONGAN' ? D(unitCost) : D(unitCost).mul(D(volume));
}

/**
 * WBS (pohon pekerjaan) dan RAB (biaya per kategori CBS pada leaf) proyek konstruksi.
 * Kode, level, leaf, dan total dihitung saat dibaca dari baris datar, sehingga tidak pernah tidak sinkron.
 */
/** Batas biaya aktual dari nilai WBS: dipotong margin (%) untuk proyek RAB; RAP memakai margin 0. */
export const costLimitOf = (value: Prisma.Decimal, marginPercent: Prisma.Decimal) =>
  value.mul(D(100).sub(marginPercent)).div(100).toDecimalPlaces(2);

export class CostWbsUseCase {
  constructor(private prisma: PrismaClient) {}

  /** stats: tambahkan realisasi biaya dan progres ke ringkasan (halaman WBS); modul lain cukup pohonnya. */
  async tree(actor: CostWbsActor, projectId: string, { stats = false }: { stats?: boolean } = {}) {
    const project = await this.findProject(this.prisma, actor, projectId);
    const [items, selections] = await Promise.all([
      this.loadItems(this.prisma, projectId),
      this.prisma.costProjectCategory.findMany({
        where: { projectId },
        orderBy: [{ selectedAt: 'asc' }, { category: { name: 'asc' } }],
        select: { category: { select: { id: true, name: true, costType: true, isActive: true } } },
      }),
    ]);

    const children = this.childrenMap(items);
    const rows: {
      id: string;
      parentId: string | null;
      code: string;
      level: number;
      isLeaf: boolean;
      description: string;
      volume: string;
      unit: string | null;
      costs: { categoryId: string; unitCost: string; total: string }[];
      total: string;
    }[] = [];
    const categoryTotals = new Map<string, Prisma.Decimal>();

    // Urutan pre-order: induk lalu anak-anaknya, sesuai tampilan tabel.
    const walk = (parentId: string | null, prefix: string, level: number): Prisma.Decimal => {
      let sum = D(0);
      (children.get(parentId) ?? []).forEach((item, index) => {
        const code = prefix ? `${prefix}.${index + 1}` : String(index + 1);
        const isLeaf = !children.has(item.id);
        // Baris induk dimasukkan sebelum anak-anaknya; totalnya diisi setelah anak dihitung.
        const row = {
          id: item.id,
          parentId: item.parentId,
          code,
          level,
          isLeaf,
          description: item.description,
          volume: D(item.volume).toFixed(3),
          unit: item.unit,
          costs: [] as { categoryId: string; unitCost: string; total: string }[],
          total: '0.00',
        };
        rows.push(row);
        let total = D(0);
        if (isLeaf) {
          for (const cost of item.costs) {
            const value = lineCost(cost.category.costType, cost.unitCost, item.volume);
            total = total.add(value);
            categoryTotals.set(cost.categoryId, (categoryTotals.get(cost.categoryId) ?? D(0)).add(value));
            row.costs.push({ categoryId: cost.categoryId, unitCost: money(D(cost.unitCost)), total: money(value) });
          }
        } else {
          total = walk(item.id, code, level + 1);
        }
        row.total = money(total);
        sum = sum.add(total);
      });
      return sum;
    };
    const totalRab = walk(null, '', 1);
    const budget = D(project.budget);
    const margin = project.budgetType === 'RAB' ? D(project.marginPercent) : D(0);
    const costLimit = costLimitOf(totalRab, margin);
    const approved = stats ? await this.prisma.costOut.aggregate({ where: { projectId, status: 'APPROVED' }, _sum: { totalAmount: true } }) : null;

    return {
      project: { id: project.id, name: project.name, budget: money(budget), budgetType: project.budgetType, marginPercent: money(margin) },
      categories: selections.map(({ category }) => ({ ...category, total: money(categoryTotals.get(category.id) ?? D(0)) })),
      items: rows,
      summary: {
        totalRab: money(totalRab),
        budget: money(budget),
        difference: money(budget.sub(totalRab)),
        /** Batas biaya aktual: RAP = total WBS; RAB = total WBS × (100% − margin). */
        costLimit: money(costLimit),
        /** Margin RAB dalam rupiah (RAP selalu 0). */
        marginAmount: money(totalRab.sub(costLimit)),
        itemCount: rows.length,
        /** Pekerjaan paling bawah (work item). */
        leafCount: rows.filter((row) => row.isLeaf).length,
        /** Pengeluaran disetujui (biaya aktual) dan progres fisik proyek (%); hanya bila stats. */
        realization: approved ? money(D(approved._sum.totalAmount ?? 0)) : null,
        progress: stats ? D(project.progress ?? 0).toDecimalPlaces(2).toFixed(2) : null,
      },
    };
  }

  async create(actor: CostWbsActor, projectId: string, input: CostWbsCreateInput) {
    this.assertManager(actor);
    await this.prisma.$transaction(async (tx) => {
      await this.findProject(tx, actor, projectId);
      const items = await this.loadItems(tx, projectId);
      const parentId = input.parentId ?? null;
      if (parentId) {
        const parent = items.find((item) => item.id === parentId);
        if (!parent) throw new Error('Pekerjaan induk not found');
        if (this.depth(items, parentId) >= MAX_WBS_DEPTH) {
          throw new Error(`Invalid parent: WBS maksimal ${MAX_WBS_DEPTH} tingkat`);
        }
        if (!items.some((item) => item.parentId === parentId)) await this.makeParent(tx, parent);
      }
      if (input.costs?.length) await this.assertProjectCategories(tx, projectId, input.costs);
      const siblings = items.filter((item) => item.parentId === parentId);
      const sortOrder = siblings.reduce((max, item) => Math.max(max, item.sortOrder), -1) + 1;
      // Parent paling atas langsung dibuat bersama child pertamanya (mis. 3 → 3.1) agar volume dan harga
      // bisa segera diisi; volume, satuan, dan biaya dari input dipasang di child tersebut.
      const root = parentId === null
        ? await tx.costWbsItem.create({
            data: { projectId, parentId: null, description: input.description, volume: 0, unit: null, sortOrder, createdById: actor.userId },
            select: { id: true },
          })
        : null;
      const created = await tx.costWbsItem.create({
        data: {
          projectId,
          parentId: root?.id ?? parentId,
          description: input.description,
          volume: input.volume ?? 0,
          unit: input.unit ?? null,
          sortOrder: root ? 0 : sortOrder,
          createdById: actor.userId,
        },
        select: { id: true },
      });
      if (input.costs?.length) {
        await tx.costWbsCost.createMany({ data: input.costs.map((cost) => ({ wbsItemId: created.id, ...cost })) });
      }
    });
    return this.tree(actor, projectId, { stats: true });
  }

  async update(actor: CostWbsActor, projectId: string, itemId: string, input: CostWbsUpdateInput) {
    this.assertManager(actor);
    await this.prisma.$transaction(async (tx) => {
      await this.findProject(tx, actor, projectId);
      const items = await this.loadItems(tx, projectId);
      if (!items.some((item) => item.id === itemId)) throw new Error('Pekerjaan not found');
      const isParent = items.some((item) => item.parentId === itemId);
      if (isParent && (input.costs !== undefined || input.volume !== undefined || input.unit !== undefined)) {
        throw new Error('Invalid item: volume, satuan, dan biaya hanya untuk pekerjaan paling bawah');
      }
      if (input.costs?.length) await this.assertProjectCategories(tx, projectId, input.costs);
      if (input.volume !== undefined) {
        const { _sum } = await tx.costTerminAllocation.aggregate({ where: { wbsItemId: itemId }, _sum: { volume: true } });
        const allocated = D(_sum.volume ?? 0);
        if (D(input.volume).lt(allocated)) {
          throw new Error(`Invalid volume: sudah dialokasikan ${allocated.toFixed(3)} ke termin, volume tidak boleh lebih kecil`);
        }
        const progress = await tx.costProgressReport.aggregate({ where: { wbsItemId: itemId }, _sum: { volume: true } });
        const reported = D(progress._sum.volume ?? 0);
        if (D(input.volume).lt(reported)) {
          throw new Error(`Invalid volume: sudah dilaporkan ${reported.toFixed(3)} di progres, volume tidak boleh lebih kecil`);
        }
      }
      const { costs, ...fields } = input;
      if (Object.keys(fields).length > 0) await tx.costWbsItem.update({ where: { id: itemId }, data: fields });
      if (costs !== undefined) {
        await tx.costWbsCost.deleteMany({ where: { wbsItemId: itemId } });
        if (costs.length) await tx.costWbsCost.createMany({ data: costs.map((cost) => ({ wbsItemId: itemId, ...cost })) });
      }
    });
    return this.tree(actor, projectId, { stats: true });
  }

  /** Anak-anak dan biayanya ikut terhapus (cascade). */
  async remove(actor: CostWbsActor, projectId: string, itemId: string) {
    this.assertManager(actor);
    await this.findProject(this.prisma, actor, projectId);
    const item = await this.prisma.costWbsItem.findFirst({ where: { id: itemId, projectId }, select: { id: true } });
    if (!item) throw new Error('Pekerjaan not found');
    // Sub-pekerjaan ikut terhapus (cascade), jadi pengeluaran di seluruh cabang diperiksa.
    const items = await this.loadItems(this.prisma, projectId);
    const branch = [itemId];
    for (let index = 0; index < branch.length; index++) {
      for (const child of items) if (child.parentId === branch[index]) branch.push(child.id);
    }
    const spent = await this.prisma.costOut.count({ where: { wbsItemId: { in: branch } } });
    if (spent > 0) throw new Error(`Conflict: pekerjaan ini sudah memiliki ${spent} pengeluaran, tidak bisa dihapus`);
    const reported = await this.prisma.costProgressReport.count({ where: { wbsItemId: { in: branch } } });
    if (reported > 0) throw new Error(`Conflict: pekerjaan ini sudah memiliki ${reported} laporan progres, tidak bisa dihapus`);
    await this.prisma.costWbsItem.delete({ where: { id: itemId } });
    return this.tree(actor, projectId, { stats: true });
  }

  /** Tukar posisi dengan saudara di atas/bawahnya; urutan saudara dinomori ulang 0..n. */
  async move(actor: CostWbsActor, projectId: string, itemId: string, direction: 'up' | 'down') {
    this.assertManager(actor);
    await this.prisma.$transaction(async (tx) => {
      await this.findProject(tx, actor, projectId);
      const items = await this.loadItems(tx, projectId);
      const item = items.find((row) => row.id === itemId);
      if (!item) throw new Error('Pekerjaan not found');
      const siblings = items.filter((row) => row.parentId === item.parentId).sort(bySiblingOrder);
      const index = siblings.findIndex((row) => row.id === itemId);
      const target = direction === 'up' ? index - 1 : index + 1;
      if (target < 0 || target >= siblings.length) throw new Error('Invalid move: pekerjaan sudah di posisi paling ' + (direction === 'up' ? 'atas' : 'bawah'));
      [siblings[index], siblings[target]] = [siblings[target]!, siblings[index]!];
      for (const [order, row] of siblings.entries()) {
        if (row.sortOrder !== order) await tx.costWbsItem.update({ where: { id: row.id }, data: { sortOrder: order } });
      }
    });
    return this.tree(actor, projectId, { stats: true });
  }

  /**
   * Pindahkan pekerjaan (beserta seluruh sub-pekerjaannya) ke induk lain atau ke tingkat paling atas (parentId null).
   * Diletakkan paling akhir di induk baru. Kedalaman total tetap maksimal MAX_WBS_DEPTH.
   */
  async reparent(actor: CostWbsActor, projectId: string, itemId: string, parentId: string | null) {
    this.assertManager(actor);
    await this.prisma.$transaction(async (tx) => {
      await this.findProject(tx, actor, projectId);
      const items = await this.loadItems(tx, projectId);
      const item = items.find((row) => row.id === itemId);
      if (!item) throw new Error('Pekerjaan not found');
      if (item.parentId === parentId) throw new Error('Invalid parent: pekerjaan sudah berada di induk tersebut');
      const children = this.childrenMap(items);
      const branch = new Set([itemId]);
      const height = (id: string): number => 1 + Math.max(0, ...(children.get(id) ?? []).map((child) => (branch.add(child.id), height(child.id))));
      const branchHeight = height(itemId);
      let parent: ItemRow | undefined;
      if (parentId) {
        parent = items.find((row) => row.id === parentId);
        if (!parent) throw new Error('Pekerjaan induk not found');
        if (branch.has(parentId)) throw new Error('Invalid parent: tidak bisa dipindah ke dirinya sendiri atau sub-pekerjaannya');
      }
      const parentDepth = parentId ? this.depth(items, parentId) : 0;
      if (parentDepth + branchHeight > MAX_WBS_DEPTH) throw new Error(`Invalid parent: WBS maksimal ${MAX_WBS_DEPTH} tingkat`);
      if (parent && !children.has(parent.id)) await this.makeParent(tx, parent);
      const siblings = items.filter((row) => row.parentId === parentId);
      await tx.costWbsItem.update({
        where: { id: itemId },
        data: { parentId, sortOrder: siblings.reduce((max, row) => Math.max(max, row.sortOrder), -1) + 1 },
      });
    });
    return this.tree(actor, projectId, { stats: true });
  }

  /**
   * Drag & drop: letakkan pekerjaan (beserta sub-pekerjaannya) di induk `parentId` (null = paling atas) pada urutan `index`.
   * Induk sama = hanya mengubah urutan. Aturan kedalaman dan induk baru sama dengan reparent.
   */
  async place(actor: CostWbsActor, projectId: string, itemId: string, parentId: string | null, index: number) {
    this.assertManager(actor);
    await this.prisma.$transaction(async (tx) => {
      await this.findProject(tx, actor, projectId);
      const items = await this.loadItems(tx, projectId);
      const item = items.find((row) => row.id === itemId);
      if (!item) throw new Error('Pekerjaan not found');
      if (item.parentId !== parentId) {
        const children = this.childrenMap(items);
        const branch = new Set([itemId]);
        const height = (id: string): number => 1 + Math.max(0, ...(children.get(id) ?? []).map((child) => (branch.add(child.id), height(child.id))));
        const branchHeight = height(itemId);
        if (parentId) {
          const parent = items.find((row) => row.id === parentId);
          if (!parent) throw new Error('Pekerjaan induk not found');
          if (branch.has(parentId)) throw new Error('Invalid parent: tidak bisa dipindah ke dirinya sendiri atau sub-pekerjaannya');
          if (this.depth(items, parentId) + branchHeight > MAX_WBS_DEPTH) throw new Error(`Invalid parent: WBS maksimal ${MAX_WBS_DEPTH} tingkat`);
          if (!children.has(parent.id)) await this.makeParent(tx, parent);
        } else if (branchHeight > MAX_WBS_DEPTH) {
          throw new Error(`Invalid parent: WBS maksimal ${MAX_WBS_DEPTH} tingkat`);
        }
      }
      const siblings = items.filter((row) => row.parentId === parentId && row.id !== itemId).sort(bySiblingOrder);
      siblings.splice(Math.min(Math.max(index, 0), siblings.length), 0, item);
      for (const [order, row] of siblings.entries()) {
        if (row.id === itemId) await tx.costWbsItem.update({ where: { id: row.id }, data: { parentId, sortOrder: order } });
        else if (row.sortOrder !== order) await tx.costWbsItem.update({ where: { id: row.id }, data: { sortOrder: order } });
      }
    });
    return this.tree(actor, projectId, { stats: true });
  }

  /** Leaf yang mendapat anak menjadi induk: volume, biaya, dan jadwalnya tidak berlaku lagi, jadi tidak boleh sudah dipakai. */
  private async makeParent(tx: Tx, parent: ItemRow) {
    const allocated = await tx.costTerminAllocation.count({ where: { wbsItemId: parent.id } });
    if (allocated > 0) {
      throw new Error(`Conflict: "${parent.description}" sudah dialokasikan ke ${allocated} termin, hapus alokasinya terlebih dahulu`);
    }
    const spent = await tx.costOut.count({ where: { wbsItemId: parent.id } });
    if (spent > 0) {
      throw new Error(`Conflict: "${parent.description}" sudah memiliki ${spent} pengeluaran, tidak bisa diberi sub-pekerjaan`);
    }
    const reported = await tx.costProgressReport.count({ where: { wbsItemId: parent.id } });
    if (reported > 0) {
      throw new Error(`Conflict: "${parent.description}" sudah memiliki ${reported} laporan progres, tidak bisa diberi sub-pekerjaan`);
    }
    await tx.costWbsCost.deleteMany({ where: { wbsItemId: parent.id } });
    await tx.costScheduleWeek.deleteMany({ where: { wbsItemId: parent.id } });
    await tx.costScheduleMonth.deleteMany({ where: { wbsItemId: parent.id } });
    await tx.costWbsItem.update({ where: { id: parent.id }, data: { volume: 0, unit: null } });
  }

  private assertManager(actor: CostWbsActor) {
    if (!actor.canManage) throw new Error('Unauthorized: tidak boleh mengubah WBS & RAB');
  }

  /** Proyek company sendiri yang boleh dilihat actor; selain itu dianggap tidak ada. */
  private async findProject(db: Tx | PrismaClient, actor: CostWbsActor, projectId: string) {
    const project = await db.costProject.findFirst({
      where: {
        id: projectId,
        tenantId: actor.tenantId,
        ...(actor.seeAll ? {} : { members: { some: { userId: actor.userId } } }),
      },
      select: { id: true, name: true, budget: true, progress: true, budgetType: true, marginPercent: true },
    });
    if (!project) throw new Error('Proyek not found');
    return project;
  }

  private loadItems(db: Tx | PrismaClient, projectId: string): Promise<ItemRow[]> {
    return db.costWbsItem.findMany({
      where: { projectId },
      select: {
        id: true,
        parentId: true,
        description: true,
        volume: true,
        unit: true,
        sortOrder: true,
        createdAt: true,
        costs: { select: { categoryId: true, unitCost: true, category: { select: { costType: true } } } },
      },
    });
  }

  private childrenMap(items: ItemRow[]) {
    const map = new Map<string | null, ItemRow[]>();
    for (const item of items) map.set(item.parentId, [...(map.get(item.parentId) ?? []), item]);
    for (const list of map.values()) list.sort(bySiblingOrder);
    return map;
  }

  /** Level sebuah baris (pekerjaan utama = 1). */
  private depth(items: ItemRow[], id: string) {
    const byId = new Map(items.map((item) => [item.id, item]));
    let level = 0;
    for (let current = byId.get(id); current && level <= MAX_WBS_DEPTH; current = current.parentId ? byId.get(current.parentId) : undefined) level++;
    return level;
  }

  /** Biaya hanya untuk kategori CBS yang dipilih proyek ini. */
  private async assertProjectCategories(tx: Tx, projectId: string, costs: CostWbsCostInput[]) {
    const ids = [...new Set(costs.map((cost) => cost.categoryId))];
    if (ids.length !== costs.length) throw new Error('Invalid costs: kategori CBS tidak boleh ganda');
    const found = await tx.costProjectCategory.count({ where: { projectId, categoryId: { in: ids } } });
    if (found !== ids.length) throw new Error('Invalid costs: pilih kategori CBS yang dipakai proyek ini');
  }
}
