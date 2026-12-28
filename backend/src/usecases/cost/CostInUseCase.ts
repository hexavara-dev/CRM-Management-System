import { Prisma, type CostTerminCategory, type PrismaClient } from '@prisma/client';
import { contractValueOf } from './costContract.js';
import { localStorage } from '../../infrastructure/storage/localStorage.js';
import { assertActiveAccount, assertNotNegative, nextTransactionNumber, retryOnNumberConflict } from '../finance/financeAutoTransactions.js';

/** canCreate = cost.in.create; seeAll = cost.projects.manage (melihat semua proyek company). */
export type CostInActor = { tenantId: string; userId: string; seeAll: boolean; canCreate: boolean };
/** terminId wajib untuk proyek terikat termin dan harus kosong untuk proyek flexible. */
export type CostInCreateInput = {
  terminId: string | null;
  transactionDate: Date;
  description: string;
  amount: number;
  /** Rekening kas/bank penerima; pemasukan otomatis tercatat sebagai penerimaan Finance yang sudah dikonfirmasi. */
  accountId: string;
};
export type CostInProof = { originalname: string; mimetype: string; buffer: Buffer };
export type CostTerminPaymentStatus = 'PAID' | 'PARTIAL' | 'UNPAID';

type Tx = Prisma.TransactionClient;
type Db = Tx | PrismaClient;
type ProofFile = { fileName: string; fileUrl: string; fileType: string; fileSize: number };
type TerminRow = { id: string; category: CostTerminCategory; sequence: number; nominal: Prisma.Decimal | string; received: Prisma.Decimal };

const D = (value: Prisma.Decimal | string | number) => new Prisma.Decimal(value);
const money = (value: Prisma.Decimal) => value.toDecimalPlaces(2).toFixed(2);
const LABEL: Record<CostTerminCategory, string> = { TERMIN: 'Termin', ADENDUM: 'Adendum' };
const CATEGORY_ORDER: CostTerminCategory[] = ['TERMIN', 'ADENDUM'];

export const paymentStatus = (nominal: Prisma.Decimal, received: Prisma.Decimal): CostTerminPaymentStatus =>
  received.gte(nominal) && nominal.gt(0) ? 'PAID' : received.gt(0) ? 'PARTIAL' : 'UNPAID';

/**
 * Pemasukan proyek dari pemberi kerja. Proyek terikat termin (isTerminByProgress): tiap pemasukan masuk ke satu
 * termin dan tidak boleh melebihi sisa tagihannya. Proyek flexible: pemasukan langsung ke proyek tanpa termin.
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

    const finance = await this.prisma.financeTransaction.findMany({
      where: { tenantId: actor.tenantId, source: 'COST_IN', sourceId: { in: costIns.map((costIn) => costIn.id) } },
      select: { id: true, sourceId: true, number: true, account: { select: { id: true, code: true, name: true } } },
    });
    const financeBySource = new Map(finance.map((row) => [row.sourceId, row]));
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
    const totalReceived = costIns.reduce((total, costIn) => total.add(D(costIn.amount)), D(0));
    const outstanding = (category: CostTerminCategory) => sumOf(category, 'nominal').sub(sumOf(category, 'received'));

    return {
      project: { id: project.id, name: project.name, budget: money(budget), isTerminByProgress: project.isTerminByProgress },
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
        /** Penerimaan Finance hasil pemasukan ini; null untuk pemasukan lama sebelum modul Finance. */
        financeTransaction: (() => {
          const link = financeBySource.get(costIn.id);
          return link ? { id: link.id, number: link.number, account: link.account } : null;
        })(),
        allocations: costIn.allocations.map((allocation) => ({
          terminId: allocation.terminId,
          label: labelById.get(allocation.terminId) ?? '-',
          amount: money(D(allocation.amount)),
        })),
      })),
      summary: {
        contractValue: money(await contractValueOf(this.prisma, projectId, budget)),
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
    const publicUrl = await this.storeProof(actor, projectId, proof);

    try {
      await retryOnNumberConflict(() => this.prisma.$transaction(async (tx) => {
        const project = await this.findProject(tx, actor, projectId);
        const target = await this.resolveTermin(tx, project, input);
        const costIn = await tx.costIn.create({
          data: {
            projectId,
            category: target?.category ?? 'TERMIN',
            transactionDate: input.transactionDate,
            description: input.description,
            amount: input.amount,
            proofFileName: proof.originalname,
            proofFileUrl: publicUrl,
            proofFileType: proof.mimetype,
            createdById: actor.userId,
            ...(target ? { allocations: { create: [{ terminId: target.id, amount: input.amount }] } } : {}),
          },
          select: { id: true },
        });
        await this.syncIncome(tx, actor, projectId, costIn.id, input, this.proofFile(proof, publicUrl));
      }));
    } catch (error) {
      await this.removeFile(publicUrl);
      throw error;
    }
    return this.overview(actor, projectId);
  }

  /** Ubah pemasukan; pembagian lama diganti. File bukti hanya diganti bila dikirim. */
  async update(actor: CostInActor, projectId: string, costInId: string, input: CostInCreateInput, proof?: CostInProof) {
    this.assertCreator(actor);
    await this.findProject(this.prisma, actor, projectId);
    const existing = await this.prisma.costIn.findFirst({ where: { id: costInId, projectId }, select: { id: true, proofFileUrl: true } });
    if (!existing) throw new Error('Pemasukan not found');
    const publicUrl = proof ? await this.storeProof(actor, projectId, proof) : null;

    try {
      await retryOnNumberConflict(() => this.prisma.$transaction(async (tx) => {
        const project = await this.findProject(tx, actor, projectId);
        const target = await this.resolveTermin(tx, project, input, costInId);
        await tx.costInAllocation.deleteMany({ where: { costInId } });
        await tx.costIn.update({
          where: { id: costInId },
          data: {
            category: target?.category ?? 'TERMIN',
            transactionDate: input.transactionDate,
            description: input.description,
            amount: input.amount,
            ...(proof && publicUrl ? { proofFileName: proof.originalname, proofFileUrl: publicUrl, proofFileType: proof.mimetype } : {}),
            ...(target ? { allocations: { create: [{ terminId: target.id, amount: input.amount }] } } : {}),
          },
        });
        await this.syncIncome(tx, actor, projectId, costInId, input, proof && publicUrl ? this.proofFile(proof, publicUrl) : undefined);
      }));
    } catch (error) {
      if (publicUrl) await this.removeFile(publicUrl);
      throw error;
    }
    if (publicUrl) await this.removeFile(existing.proofFileUrl);
    return this.overview(actor, projectId);
  }

  /** Koreksi: pemasukan, pembagiannya (cascade), dan file bukti dihapus. */
  async remove(actor: CostInActor, projectId: string, costInId: string) {
    this.assertCreator(actor);
    await this.findProject(this.prisma, actor, projectId);
    const costIn = await this.prisma.costIn.findFirst({ where: { id: costInId, projectId }, select: { id: true, proofFileUrl: true } });
    if (!costIn) throw new Error('Pemasukan not found');
    await this.prisma.$transaction(async (tx) => {
      const link = await tx.financeTransaction.findFirst({ where: { tenantId: actor.tenantId, source: 'COST_IN', sourceId: costInId }, select: { id: true, accountId: true } });
      await tx.costIn.delete({ where: { id: costInId } });
      if (link) {
        await tx.financeTransaction.delete({ where: { id: link.id } });
        await assertNotNegative(tx, actor.tenantId, link.accountId);
      }
    });
    await this.removeFile(costIn.proofFileUrl);
    return this.overview(actor, projectId);
  }

  /**
   * Penerimaan Finance (CONFIRMED, sumber COST_IN) yang mengikuti pemasukan. Bukti pemasukan dipakai sebagai lampirannya.
   * Pemasukan lama tanpa penerimaan dibuatkan saat pertama kali diubah. Rekening lama tidak boleh menjadi minus
   * bila nominal diturunkan atau rekening dipindah.
   */
  private async syncIncome(tx: Tx, actor: CostInActor, projectId: string, costInId: string, input: CostInCreateInput, proof?: ProofFile) {
    const existing = await tx.financeTransaction.findFirst({
      where: { tenantId: actor.tenantId, source: 'COST_IN', sourceId: costInId },
      select: { id: true, accountId: true, amount: true },
    });
    if (!existing || existing.accountId !== input.accountId) await assertActiveAccount(tx, actor.tenantId, input.accountId);
    const data = {
      transactionDate: input.transactionDate,
      amount: D(input.amount),
      description: input.description.slice(0, 255),
      accountId: input.accountId,
      projectId,
    };
    if (existing) {
      await tx.financeTransaction.update({ where: { id: existing.id }, data });
      if (proof) {
        await tx.financeTransactionAttachment.deleteMany({ where: { transactionId: existing.id } });
        await tx.financeTransactionAttachment.create({ data: { ...proof, transactionId: existing.id } });
      }
      if (existing.accountId !== input.accountId || D(input.amount).lt(existing.amount)) await assertNotNegative(tx, actor.tenantId, existing.accountId);
      return;
    }
    const file = proof ?? (await this.currentProof(tx, costInId));
    await tx.financeTransaction.create({
      data: {
        ...data,
        tenantId: actor.tenantId,
        number: await nextTransactionNumber(tx, actor.tenantId, input.transactionDate),
        type: 'INCOME',
        status: 'CONFIRMED',
        source: 'COST_IN',
        sourceId: costInId,
        createdById: actor.userId,
        confirmedById: actor.userId,
        confirmedAt: new Date(),
        attachments: { create: [file] },
      },
    });
  }

  private proofFile(proof: CostInProof, fileUrl: string): ProofFile {
    return { fileName: proof.originalname.slice(0, 255), fileUrl, fileType: proof.mimetype, fileSize: proof.buffer.length };
  }

  private async currentProof(tx: Tx, costInId: string): Promise<ProofFile> {
    const row = await tx.costIn.findUniqueOrThrow({ where: { id: costInId }, select: { proofFileName: true, proofFileUrl: true, proofFileType: true } });
    return { fileName: row.proofFileName, fileUrl: row.proofFileUrl, fileType: row.proofFileType, fileSize: 0 };
  }

  private assertCreator(actor: CostInActor) {
    if (!actor.canCreate) throw new Error('Unauthorized: tidak boleh mencatat pemasukan');
  }

  private async findProject(db: Db, actor: CostInActor, projectId: string) {
    const project = await db.costProject.findFirst({
      where: { id: projectId, tenantId: actor.tenantId, ...(actor.seeAll ? {} : { members: { some: { userId: actor.userId } } }) },
      select: { id: true, name: true, budget: true, isTerminByProgress: true },
    });
    if (!project) throw new Error('Proyek not found');
    return project;
  }

  /**
   * Termin tujuan pemasukan sesuai mode proyek. excludeCostInId: pemasukan yang sedang diubah tidak dihitung
   * sebagai pembayaran termin agar nominalnya boleh dipindah atau diganti.
   */
  private async resolveTermin(db: Db, project: { id: string; isTerminByProgress: boolean }, input: CostInCreateInput, excludeCostInId?: string) {
    if (!project.isTerminByProgress) {
      if (input.terminId) throw new Error('Invalid terminId: proyek ini tidak memakai termin untuk pemasukan');
      return null;
    }
    if (!input.terminId) throw new Error('Invalid terminId: pilih termin untuk pemasukan ini');
    const termin = await db.costTermin.findFirst({
      where: { id: input.terminId, projectId: project.id },
      select: {
        id: true,
        category: true,
        nominal: true,
        costInAllocations: { where: excludeCostInId ? { costInId: { not: excludeCostInId } } : {}, select: { amount: true } },
      },
    });
    if (!termin) throw new Error('Termin not found');
    const received = termin.costInAllocations.reduce((total, allocation) => total.add(D(allocation.amount)), D(0));
    const remaining = Prisma.Decimal.max(D(termin.nominal).sub(received), 0);
    if (D(input.amount).gt(remaining)) throw new Error(`Invalid amount: melebihi sisa tagihan termin ${money(remaining)}`);
    return { id: termin.id, category: termin.category };
  }

  private async storeProof(actor: CostInActor, projectId: string, proof: CostInProof) {
    const safeName = proof.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    const filePath = `${actor.tenantId}/cost/${projectId}/cost-in/${Date.now()}_${safeName}`;
    await this.storage.upload(filePath, proof.buffer);
    return this.storage.getPublicUrl(filePath).publicUrl;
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
