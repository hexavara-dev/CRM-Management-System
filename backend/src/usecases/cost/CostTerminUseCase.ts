import { Prisma, type CostTerminCategory, type PrismaClient } from '@prisma/client';
import { contractValueOf } from './costContract.js';
import { paymentStatus } from './CostInUseCase.js';
import { CostWbsUseCase, type CostWbsActor } from './CostWbsUseCase.js';

export type CostTerminCreateInput = {
  category: CostTerminCategory;
  description?: string | null;
  nominal: number;
  progressPercent?: number | null;
};
export type CostTerminUpdateInput = Partial<Omit<CostTerminCreateInput, 'category'>>;
export type CostTerminAllocationInput = { wbsItemId: string; volume: number };

type Tx = Prisma.TransactionClient;
type Db = Tx | PrismaClient;

const D = (value: Prisma.Decimal | string | number) => new Prisma.Decimal(value);
const money = (value: Prisma.Decimal) => value.toDecimalPlaces(2).toFixed(2);
const LABEL: Record<CostTerminCategory, string> = { TERMIN: 'Termin', ADENDUM: 'Adendum' };

/**
 * Termin penagihan, adendum, dan alokasi volume pekerjaan WBS per termin.
 * Nomor termin, nilai rencana pekerjaan, dan sisa volume dihitung saat dibaca.
 * Hak akses sama dengan WBS & RAB (lihat: anggota/pengelola proyek, ubah: cost.planning.manage).
 */
export class CostTerminUseCase {
  private wbs: CostWbsUseCase;

  constructor(private prisma: PrismaClient) {
    this.wbs = new CostWbsUseCase(prisma);
  }

  async overview(actor: CostWbsActor, projectId: string) {
    const project = await this.findProject(this.prisma, actor, projectId);
    const [tree, termins] = await Promise.all([
      this.wbs.tree(actor, projectId),
      this.prisma.costTermin.findMany({
        where: { projectId },
        orderBy: [{ category: 'asc' }, { sequence: 'asc' }, { createdAt: 'asc' }],
        select: {
          id: true,
          category: true,
          sequence: true,
          description: true,
          nominal: true,
          progressPercent: true,
          allocations: { select: { wbsItemId: true, volume: true } },
          costInAllocations: { select: { amount: true } },
        },
      }),
    ]);

    const leaves = tree.items.filter((item) => item.isLeaf);
    const leafById = new Map(leaves.map((leaf) => [leaf.id, leaf]));
    const allocated = new Map<string, Prisma.Decimal>();
    const numbers: Record<CostTerminCategory, number> = { TERMIN: 0, ADENDUM: 0 };

    const received = (termin: (typeof termins)[number]) =>
      (termin.costInAllocations ?? []).reduce((total, allocation) => total.add(D(allocation.amount)), D(0));

    const terminRows = termins.map((termin) => {
      const number = ++numbers[termin.category];
      let plannedValue = D(0);
      for (const allocation of termin.allocations) {
        allocated.set(allocation.wbsItemId, (allocated.get(allocation.wbsItemId) ?? D(0)).add(D(allocation.volume)));
        const leaf = leafById.get(allocation.wbsItemId);
        if (leaf && D(leaf.volume).gt(0)) plannedValue = plannedValue.add(D(allocation.volume).div(D(leaf.volume)).mul(D(leaf.total)));
      }
      return {
        id: termin.id,
        category: termin.category,
        number,
        label: `${LABEL[termin.category]} ${number}`,
        description: termin.description,
        nominal: money(D(termin.nominal)),
        progressPercent: termin.progressPercent === null ? null : D(termin.progressPercent).toFixed(2),
        plannedValue: money(plannedValue),
        received: money(received(termin)),
        status: paymentStatus(D(termin.nominal), received(termin)),
        allocations: termin.allocations.map((allocation) => ({ wbsItemId: allocation.wbsItemId, volume: D(allocation.volume).toFixed(3) })),
      };
    });

    const leafRows = leaves.map((leaf) => {
      const used = allocated.get(leaf.id) ?? D(0);
      return {
        id: leaf.id,
        code: leaf.code,
        description: leaf.description,
        volume: leaf.volume,
        unit: leaf.unit,
        total: leaf.total,
        allocated: used.toFixed(3),
        remaining: D(leaf.volume).sub(used).toFixed(3),
      };
    });

    const sum = (category: CostTerminCategory) =>
      termins.filter((termin) => termin.category === category).reduce((total, termin) => total.add(D(termin.nominal)), D(0));
    const budget = D(project.budget);
    const totalTermin = sum('TERMIN');
    const contractValue = await contractValueOf(this.prisma, projectId, budget);
    // Perubahan nilai kontrak dari adendum terhadap anggaran.
    const totalAdendum = contractValue.sub(budget);

    return {
      project: { id: project.id, name: project.name, budget: money(budget), isTerminByProgress: project.isTerminByProgress },
      termins: terminRows,
      leaves: leafRows,
      summary: {
        budget: money(budget),
        totalTermin: money(totalTermin),
        totalAdendum: money(totalAdendum),
        contractValue: money(contractValue),
        /** Nilai kontrak dikurangi total termin; bukan nol berarti pembagian termin belum sama dengan nilai kontrak. */
        // Adendum lama yang masih berupa termin ditagih sendiri, jadi ikut mengurangi selisih.
        terminDifference: money(contractValue.sub(totalTermin).sub(sum('ADENDUM'))),
        unallocatedItems: leafRows.filter((leaf) => D(leaf.remaining).gt(0)).length,
      },
    };
  }

  async create(actor: CostWbsActor, projectId: string, input: CostTerminCreateInput) {
    this.assertManager(actor);
    await this.prisma.$transaction(async (tx) => {
      const project = await this.findProject(tx, actor, projectId);
      const siblings = await this.terminsOf(tx, projectId, input.category);
      const percent = this.checkPercent(project.isTerminByProgress, input.category, input.progressPercent, siblings, null);
      await tx.costTermin.create({
        data: {
          projectId,
          category: input.category,
          sequence: siblings.reduce((max, termin) => Math.max(max, termin.sequence), 0) + 1,
          description: input.description ?? null,
          nominal: input.nominal,
          progressPercent: percent,
          createdById: actor.userId,
        },
      });
    });
    return this.overview(actor, projectId);
  }

  async update(actor: CostWbsActor, projectId: string, terminId: string, input: CostTerminUpdateInput) {
    this.assertManager(actor);
    await this.prisma.$transaction(async (tx) => {
      const project = await this.findProject(tx, actor, projectId);
      const termin = await this.findTermin(tx, projectId, terminId);
      const data: Prisma.CostTerminUpdateInput = {};
      if (input.description !== undefined) data.description = input.description;
      if (input.nominal !== undefined) {
        const received = await this.receivedOf(tx, terminId);
        if (D(input.nominal).lt(received)) {
          throw new Error(`Conflict: nominal tidak boleh kurang dari pemasukan yang sudah diterima (${money(received)})`);
        }
        data.nominal = input.nominal;
      }
      if (input.progressPercent !== undefined) {
        const siblings = await this.terminsOf(tx, projectId, termin.category);
        data.progressPercent = this.checkPercent(project.isTerminByProgress, termin.category, input.progressPercent, siblings, terminId);
      }
      await tx.costTermin.update({ where: { id: terminId }, data });
    });
    return this.overview(actor, projectId);
  }

  /** Alokasinya ikut terhapus; termin yang sudah menerima pemasukan tidak bisa dihapus; nomor termin setelahnya bergeser karena nomor dihitung dari urutan. */
  async remove(actor: CostWbsActor, projectId: string, terminId: string) {
    this.assertManager(actor);
    await this.findProject(this.prisma, actor, projectId);
    await this.findTermin(this.prisma, projectId, terminId);
    const paid = await this.prisma.costInAllocation.count({ where: { terminId } });
    if (paid > 0) throw new Error('Conflict: termin sudah menerima pemasukan, hapus pemasukannya terlebih dahulu');
    await this.prisma.costTermin.delete({ where: { id: terminId } });
    return this.overview(actor, projectId);
  }

  /** Mengganti seluruh alokasi satu termin. Total alokasi sebuah pekerjaan di semua termin tidak boleh melebihi volumenya. */
  async setAllocations(actor: CostWbsActor, projectId: string, terminId: string, allocations: CostTerminAllocationInput[]) {
    this.assertManager(actor);
    await this.prisma.$transaction(async (tx) => {
      await this.findProject(tx, actor, projectId);
      await this.findTermin(tx, projectId, terminId);
      const ids = [...new Set(allocations.map((allocation) => allocation.wbsItemId))];
      if (ids.length !== allocations.length) throw new Error('Invalid allocations: pekerjaan tidak boleh ganda');
      if (ids.length > 0) {
        const items = await tx.costWbsItem.findMany({
          where: { id: { in: ids }, projectId },
          select: {
            id: true,
            description: true,
            volume: true,
            _count: { select: { children: true } },
            allocations: { where: { terminId: { not: terminId } }, select: { volume: true } },
          },
        });
        if (items.length !== ids.length) throw new Error('Invalid allocations: pilih pekerjaan WBS proyek ini');
        for (const item of items) {
          if (item._count.children > 0) throw new Error(`Invalid allocations: "${item.description}" bukan pekerjaan paling bawah`);
          const requested = D(allocations.find((allocation) => allocation.wbsItemId === item.id)!.volume);
          const elsewhere = item.allocations.reduce((total, allocation) => total.add(D(allocation.volume)), D(0));
          const available = D(item.volume).sub(elsewhere);
          if (requested.gt(available)) {
            throw new Error(`Invalid allocations: volume "${item.description}" melebihi sisa ${available.toFixed(3)}`);
          }
        }
      }
      await tx.costTerminAllocation.deleteMany({ where: { terminId } });
      if (allocations.length > 0) {
        await tx.costTerminAllocation.createMany({ data: allocations.map((allocation) => ({ terminId, ...allocation })) });
      }
    });
    return this.overview(actor, projectId);
  }

  private assertManager(actor: CostWbsActor) {
    if (!actor.canManage) throw new Error('Unauthorized: tidak boleh mengubah termin');
  }

  private async findProject(db: Db, actor: CostWbsActor, projectId: string) {
    const project = await db.costProject.findFirst({
      where: { id: projectId, tenantId: actor.tenantId, ...(actor.seeAll ? {} : { members: { some: { userId: actor.userId } } }) },
      select: { id: true, name: true, budget: true, isTerminByProgress: true },
    });
    if (!project) throw new Error('Proyek not found');
    return project;
  }

  private async findTermin(db: Db, projectId: string, terminId: string) {
    const termin = await db.costTermin.findFirst({ where: { id: terminId, projectId }, select: { id: true, category: true } });
    if (!termin) throw new Error('Termin not found');
    return termin;
  }

  private async receivedOf(db: Db, terminId: string) {
    const result = await db.costInAllocation.aggregate({ where: { terminId }, _sum: { amount: true } });
    return D(result._sum.amount ?? 0);
  }

  private terminsOf(db: Db, projectId: string, category: CostTerminCategory) {
    return db.costTermin.findMany({
      where: { projectId, category },
      orderBy: [{ sequence: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, sequence: true, progressPercent: true },
    });
  }

  /**
   * Persentase hanya untuk termin (bukan adendum) di proyek berbasis progress, wajib 0–100 dan
   * lebih besar dari termin sebelumnya serta lebih kecil dari termin sesudahnya.
   */
  private checkPercent(
    byProgress: boolean,
    category: CostTerminCategory,
    value: number | null | undefined,
    siblings: { id: string; progressPercent: Prisma.Decimal | null }[],
    selfId: string | null
  ) {
    if (!byProgress || category === 'ADENDUM') {
      if (value !== undefined && value !== null) {
        throw new Error('Invalid progressPercent: persentase hanya untuk termin di proyek berbasis progress');
      }
      return null;
    }
    if (value === undefined || value === null) throw new Error('Invalid progressPercent: persentase progress wajib diisi');
    if (value < 0 || value > 100) throw new Error('Invalid progressPercent: persentase harus 0–100');
    const index = selfId ? siblings.findIndex((termin) => termin.id === selfId) : siblings.length;
    const before = siblings.slice(0, index).at(-1)?.progressPercent;
    const after = selfId ? siblings[index + 1]?.progressPercent : undefined;
    if (before != null && !D(value).gt(D(before))) {
      throw new Error(`Invalid progressPercent: harus lebih besar dari termin sebelumnya (${D(before).toFixed(2)}%)`);
    }
    if (after != null && !D(value).lt(D(after))) {
      throw new Error(`Invalid progressPercent: harus lebih kecil dari termin sesudahnya (${D(after).toFixed(2)}%)`);
    }
    return value;
  }
}
