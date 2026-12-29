import { Prisma, type PrismaClient } from '@prisma/client';
import { localStorage } from '../../infrastructure/storage/localStorage.js';
import { contractValueOf } from './costContract.js';
import type { CostWbsActor } from './CostWbsUseCase.js';

export type CostAddendumInput = { number: string; date: Date; changes: string[]; contractValue: number };
export type CostAddendumDocument = { originalname: string; mimetype: string; buffer: Buffer };

type Db = Prisma.TransactionClient | PrismaClient;

const D = (value: Prisma.Decimal | string | number) => new Prisma.Decimal(value);
const money = (value: Prisma.Decimal) => value.toDecimalPlaces(2).toFixed(2);
const dateOnly = (value: Date) => value.toISOString().slice(0, 10);

/**
 * Adendum kontrak: riwayat perubahan kontrak dan nilai kontrak setelah tiap adendum.
 * Perubahan nilai dihitung dari adendum sebelumnya (urut tanggal, lalu urutan input), atau dari anggaran untuk adendum pertama.
 * Hak akses sama dengan Termin (lihat: anggota/pengelola proyek, ubah: cost.planning.manage).
 */
export class CostAddendumUseCase {
  constructor(private prisma: PrismaClient, private storage: typeof localStorage = localStorage) {}

  async list(actor: CostWbsActor, projectId: string) {
    const project = await this.findProject(this.prisma, actor, projectId);
    const [rows, contractValue] = await Promise.all([
      this.prisma.costAddendum.findMany({
        where: { projectId },
        orderBy: [{ date: 'asc' }, { sequence: 'asc' }],
        select: {
          id: true,
          number: true,
          date: true,
          changes: true,
          contractValue: true,
          documentFileName: true,
          documentFileUrl: true,
          documentFileType: true,
        },
      }),
      contractValueOf(this.prisma, projectId, project.budget),
    ]);

    const budget = D(project.budget);
    let previous = budget;
    const addendums = rows.map((row, index) => {
      const value = D(row.contractValue);
      const change = value.sub(previous);
      const percent = previous.gt(0) ? change.div(previous).mul(100).toDecimalPlaces(2).toFixed(2) : null;
      previous = value;
      return {
        id: row.id,
        no: index + 1,
        number: row.number,
        date: dateOnly(row.date),
        changes: Array.isArray(row.changes) ? row.changes.map(String) : [],
        contractValue: money(value),
        change: money(change),
        changePercent: percent,
        document: row.documentFileUrl
          ? { name: row.documentFileName ?? 'Dokumen', url: row.documentFileUrl, type: row.documentFileType ?? '' }
          : null,
      };
    });

    return {
      project: { id: project.id, name: project.name },
      addendums,
      summary: {
        budget: money(budget),
        contractValue: money(contractValue),
        /** Selisih nilai kontrak saat ini terhadap anggaran. */
        totalChange: money(contractValue.sub(budget)),
      },
    };
  }

  async create(actor: CostWbsActor, projectId: string, input: CostAddendumInput, document?: CostAddendumDocument) {
    this.assertManager(actor);
    await this.findProject(this.prisma, actor, projectId);
    await this.assertNumberFree(projectId, input.number, null);
    const url = document ? await this.storeDocument(actor, projectId, document) : null;
    try {
      const last = await this.prisma.costAddendum.aggregate({ where: { projectId }, _max: { sequence: true } });
      await this.prisma.costAddendum.create({
        data: {
          projectId,
          sequence: (last._max.sequence ?? 0) + 1,
          number: input.number,
          date: input.date,
          changes: input.changes,
          contractValue: input.contractValue,
          ...(document && url ? { documentFileName: document.originalname.slice(0, 255), documentFileUrl: url, documentFileType: document.mimetype } : {}),
          createdById: actor.userId,
        },
      });
    } catch (error) {
      if (url) await this.removeFile(url);
      throw this.duplicateNumber(error, input.number);
    }
    return this.list(actor, projectId);
  }

  /** `document` mengganti dokumen lama; `removeDocument` menghapusnya tanpa pengganti. */
  async update(actor: CostWbsActor, projectId: string, addendumId: string, input: CostAddendumInput, document?: CostAddendumDocument, removeDocument = false) {
    this.assertManager(actor);
    await this.findProject(this.prisma, actor, projectId);
    const existing = await this.findAddendum(projectId, addendumId);
    await this.assertNumberFree(projectId, input.number, addendumId);
    const url = document ? await this.storeDocument(actor, projectId, document) : null;
    const clear = !document && removeDocument;
    try {
      await this.prisma.costAddendum.update({
        where: { id: addendumId },
        data: {
          number: input.number,
          date: input.date,
          changes: input.changes,
          contractValue: input.contractValue,
          ...(document && url ? { documentFileName: document.originalname.slice(0, 255), documentFileUrl: url, documentFileType: document.mimetype } : {}),
          ...(clear ? { documentFileName: null, documentFileUrl: null, documentFileType: null } : {}),
        },
      });
    } catch (error) {
      if (url) await this.removeFile(url);
      throw this.duplicateNumber(error, input.number);
    }
    if ((url || clear) && existing.documentFileUrl) await this.removeFile(existing.documentFileUrl);
    return this.list(actor, projectId);
  }

  async remove(actor: CostWbsActor, projectId: string, addendumId: string) {
    this.assertManager(actor);
    await this.findProject(this.prisma, actor, projectId);
    const existing = await this.findAddendum(projectId, addendumId);
    await this.prisma.costAddendum.delete({ where: { id: addendumId } });
    if (existing.documentFileUrl) await this.removeFile(existing.documentFileUrl);
    return this.list(actor, projectId);
  }

  private assertManager(actor: CostWbsActor) {
    if (!actor.canManage) throw new Error('Unauthorized: tidak boleh mengubah adendum');
  }

  /** Proyek company sendiri yang boleh dilihat actor; selain itu dianggap tidak ada. */
  private async findProject(db: Db, actor: CostWbsActor, projectId: string) {
    const project = await db.costProject.findFirst({
      where: { id: projectId, tenantId: actor.tenantId, ...(actor.seeAll ? {} : { members: { some: { userId: actor.userId } } }) },
      select: { id: true, name: true, budget: true },
    });
    if (!project) throw new Error('Proyek not found');
    return project;
  }

  private async findAddendum(projectId: string, addendumId: string) {
    const addendum = await this.prisma.costAddendum.findFirst({ where: { id: addendumId, projectId }, select: { id: true, documentFileUrl: true } });
    if (!addendum) throw new Error('Adendum not found');
    return addendum;
  }

  private async assertNumberFree(projectId: string, number: string, selfId: string | null) {
    const taken = await this.prisma.costAddendum.findFirst({ where: { projectId, number, ...(selfId ? { id: { not: selfId } } : {}) }, select: { id: true } });
    if (taken) throw new Error(`Conflict: nomor adendum ${number} sudah dipakai di proyek ini`);
  }

  /** Nomor ganda yang lolos pengecekan (simpan bersamaan) tetap dilaporkan sebagai konflik. */
  private duplicateNumber(error: unknown, number: string) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return new Error(`Conflict: nomor adendum ${number} sudah dipakai di proyek ini`);
    }
    return error;
  }

  private async storeDocument(actor: CostWbsActor, projectId: string, document: CostAddendumDocument) {
    const safeName = document.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    const filePath = `${actor.tenantId}/cost/${projectId}/addendum/${Date.now()}_${safeName}`;
    await this.storage.upload(filePath, document.buffer);
    return this.storage.getPublicUrl(filePath).publicUrl;
  }

  private async removeFile(publicUrl: string) {
    try {
      await this.storage.remove([this.storage.getFilePathFromPublicUrl(publicUrl)]);
    } catch (error) {
      console.error('Failed to remove addendum document:', error);
    }
  }
}
