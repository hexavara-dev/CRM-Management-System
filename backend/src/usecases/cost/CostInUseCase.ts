import { Prisma, type CostTerminCategory, type PrismaClient } from '@prisma/client';
import { localStorage } from '../../infrastructure/storage/localStorage.js';

/** canCreate = cost.in.create; seeAll = cost.projects.manage (melihat semua proyek company). */
export type CostInActor = { tenantId: string; userId: string; seeAll: boolean; canCreate: boolean };
export type CostInCreateInput = {
  category: CostTerminCategory;
  transactionDate: Date;
  description: string;
  amount: number;
};
export type CostInProof = { originalname: string; mimetype: string; buffer: Buffer };
export type CostTerminPaymentStatus = 'PAID' | 'PARTIAL' | 'UNPAID';

type Tx = Prisma.TransactionClient;
type Db = Tx | PrismaClient;
type TerminRow = { id: string; category: CostTerminCategory; sequence: number; nominal: Prisma.Decimal | string; received: Prisma.Decimal };

const D = (value: Prisma.Decimal | string | number) => new Prisma.Decimal(value);
const money = (value: Prisma.Decimal) => value.toDecimalPlaces(2).toFixed(2);
const LABEL: Record<CostTerminCategory, string> = { TERMIN: 'Termin', ADENDUM: 'Adendum' };
const CATEGORY_ORDER: CostTerminCategory[] = ['TERMIN', 'ADENDUM'];

export const paymentStatus = (nominal: Prisma.Decimal, received: Prisma.Decimal): CostTerminPaymentStatus =>
  received.gte(nominal) && nominal.gt(0) ? 'PAID' : received.gt(0) ? 'PARTIAL' : 'UNPAID';

/**
 * Membagi nominal ke termin yang belum lunas, berurutan. Termin harus sudah diurutkan.
 * Mengembalikan null bila nominal melebihi total sisa tagihan.
 */
export function splitAmount(amount: Prisma.Decimal, termins: TerminRow[]) {
  let left = amount;
  const parts: { terminId: string; amount: Prisma.Decimal }[] = [];
  for (const termin of termins) {
    if (left.lte(0)) break;
    const remaining = D(termin.nominal).sub(termin.received);
    if (remaining.lte(0)) continue;
    const part = Prisma.Decimal.min(left, remaining);
    parts.push({ terminId: termin.id, amount: part });
    left = left.sub(part);
  }
  return left.gt(0) ? null : parts;
}

/**
 * Pemasukan proyek dari pemberi kerja. Nominal dibagi otomatis ke termin kategori yang dipilih;
 * jumlah diterima dan status lunas termin dihitung dari rincian pembagian.
 */
export class CostInUseCase {
  constructor(private prisma: PrismaClient, private storage: typeof localStorage = localStorage) {}

  async overview(actor: CostInActor, projectId: string) {
    const project = await this.findProject(this.prisma, actor, projectId);
    const [termins, costIns] = await Promise.all([
      this.terminsWithReceived(this.prisma, projectId),
      this.prisma.costIn.findMany({
        where: { projectId },
        orderBy: [{ transactionDate: 'desc' }, { createdAt: 'desc' }],
        select: {
          id: true,
          category: true,
          transactionDate: true,
          description: true,
          amount: true,
          proofFileName: true,
          proofFileUrl: true,
          proofFileType: true,
          createdAt: true,
          createdBy: { select: { id: true, name: true } },
          allocations: { select: { terminId: true, amount: true } },
        },
      }),
    ]);

    const terminRows = this.numbered(termins).map(({ termin, number }) => {
      const nominal = D(termin.nominal);
      return {
        id: termin.id,
        category: termin.category,
        number,
        label: `${LABEL[termin.category]} ${number}`,
        nominal: money(nominal),
        received: money(termin.received),
        remaining: money(Prisma.Decimal.max(nominal.sub(termin.received), 0)),
        status: paymentStatus(nominal, termin.received),
      };
    });
    const labelById = new Map(terminRows.map((row) => [row.id, row.label]));

    const sumOf = (category: CostTerminCategory, key: 'nominal' | 'received') =>
      terminRows.filter((row) => row.category === category).reduce((total, row) => total.add(D(row[key])), D(0));
    const budget = D(project.budget);
    const totalAdendum = sumOf('ADENDUM', 'nominal');
    const totalReceived = costIns.reduce((total, costIn) => total.add(D(costIn.amount)), D(0));
    const outstanding = (category: CostTerminCategory) => sumOf(category, 'nominal').sub(sumOf(category, 'received'));

    return {
      project: { id: project.id, name: project.name },
      termins: terminRows,
      costIns: costIns.map((costIn) => ({
        id: costIn.id,
        category: costIn.category,
        transactionDate: costIn.transactionDate.toISOString().slice(0, 10),
        description: costIn.description,
        amount: money(D(costIn.amount)),
        proofFileName: costIn.proofFileName,
        proofFileUrl: costIn.proofFileUrl,
        proofFileType: costIn.proofFileType,
        createdAt: costIn.createdAt,
        createdBy: costIn.createdBy,
        allocations: costIn.allocations.map((allocation) => ({
          terminId: allocation.terminId,
          label: labelById.get(allocation.terminId) ?? '-',
          amount: money(D(allocation.amount)),
        })),
      })),
      summary: {
        contractValue: money(budget.add(totalAdendum)),
        totalReceived: money(totalReceived),
        /** Sisa tagihan per kategori; dipakai dialog catat untuk batas nominal. */
        outstanding: { TERMIN: money(outstanding('TERMIN')), ADENDUM: money(outstanding('ADENDUM')) },
        paidTermins: terminRows.filter((row) => row.status === 'PAID').length,
        terminCount: terminRows.length,
      },
    };
  }

  async create(actor: CostInActor, projectId: string, input: CostInCreateInput, proof: CostInProof) {
    this.assertCreator(actor);
    await this.findProject(this.prisma, actor, projectId);

    const safeName = proof.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    const filePath = `${actor.tenantId}/cost/${projectId}/cost-in/${Date.now()}_${safeName}`;
    await this.storage.upload(filePath, proof.buffer);
    const { publicUrl } = this.storage.getPublicUrl(filePath);

    try {
      await this.prisma.$transaction(async (tx) => {
        await this.findProject(tx, actor, projectId);
        const termins = (await this.terminsWithReceived(tx, projectId)).filter((termin) => termin.category === input.category);
        if (termins.length === 0) throw new Error(`Conflict: belum ada ${LABEL[input.category].toLowerCase()} untuk menerima pemasukan`);
        const parts = splitAmount(D(input.amount), termins);
        if (!parts) {
          const left = termins.reduce((total, termin) => total.add(D(termin.nominal).sub(termin.received)), D(0));
          throw new Error(`Invalid amount: melebihi sisa tagihan ${LABEL[input.category].toLowerCase()} ${money(Prisma.Decimal.max(left, 0))}`);
        }
        await tx.costIn.create({
          data: {
            projectId,
            category: input.category,
            transactionDate: input.transactionDate,
            description: input.description,
            amount: input.amount,
            proofFileName: proof.originalname,
            proofFileUrl: publicUrl,
            proofFileType: proof.mimetype,
            createdById: actor.userId,
            allocations: { create: parts.map((part) => ({ terminId: part.terminId, amount: part.amount })) },
          },
        });
      });
    } catch (error) {
      await this.removeFile(publicUrl);
      throw error;
    }
    return this.overview(actor, projectId);
  }

  /** Koreksi: pemasukan, pembagiannya (cascade), dan file bukti dihapus. */
  async remove(actor: CostInActor, projectId: string, costInId: string) {
    this.assertCreator(actor);
    await this.findProject(this.prisma, actor, projectId);
    const costIn = await this.prisma.costIn.findFirst({ where: { id: costInId, projectId }, select: { id: true, proofFileUrl: true } });
    if (!costIn) throw new Error('Pemasukan not found');
    await this.prisma.costIn.delete({ where: { id: costInId } });
    await this.removeFile(costIn.proofFileUrl);
    return this.overview(actor, projectId);
  }

  private assertCreator(actor: CostInActor) {
    if (!actor.canCreate) throw new Error('Unauthorized: tidak boleh mencatat pemasukan');
  }

  private async findProject(db: Db, actor: CostInActor, projectId: string) {
    const project = await db.costProject.findFirst({
      where: { id: projectId, tenantId: actor.tenantId, ...(actor.seeAll ? {} : { members: { some: { userId: actor.userId } } }) },
      select: { id: true, name: true, budget: true },
    });
    if (!project) throw new Error('Proyek not found');
    return project;
  }

  private async terminsWithReceived(db: Db, projectId: string): Promise<TerminRow[]> {
    const termins = await db.costTermin.findMany({
      where: { projectId },
      orderBy: [{ sequence: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, category: true, sequence: true, nominal: true, costInAllocations: { select: { amount: true } } },
    });
    const rows = termins.map(({ costInAllocations, ...termin }) => ({
      ...termin,
      received: costInAllocations.reduce((total, allocation) => total.add(D(allocation.amount)), D(0)),
    }));
    return rows.sort((a, b) => CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category));
  }

  private numbered(termins: TerminRow[]) {
    const numbers: Record<CostTerminCategory, number> = { TERMIN: 0, ADENDUM: 0 };
    return termins.map((termin) => ({ termin, number: ++numbers[termin.category] }));
  }

  private async removeFile(publicUrl: string) {
    try {
      await this.storage.remove([this.storage.getFilePathFromPublicUrl(publicUrl)]);
    } catch (error) {
      console.error('Failed to remove cost in proof:', error);
    }
  }
}
