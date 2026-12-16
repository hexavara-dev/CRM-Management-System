import type { Prisma, PrismaClient } from '@prisma/client';
import {
  assignFieldKeys,
  fieldsOf,
  systemField,
  withStandardFields,
  type FormField,
  type FormFieldInput,
} from './LeadFormTemplateUseCase.js';
import { validateCustomValues } from './LeadFormSubmissionUseCase.js';

const section = (label: string, icon: string): FormFieldInput => ({
  label,
  type: 'SECTION',
  required: false,
  placeholder: null,
  helpText: null,
  options: null,
  icon,
});

/** Susunan form Tambah Deal standar (sama dengan dialog sebelum memakai template). */
export const STANDARD_DEAL_FORM: FormFieldInput[] = [
  section('Pilih Lead', 'user'),
  systemField('deal_lead'),
  section('Informasi Deal', 'file-text'),
  systemField('deal_project'),
  systemField('deal_unit'),
  systemField('deal_amount'),
  systemField('deal_payment'),
  systemField('deal_closing'),
  systemField('deal_stage'),
  systemField('deal_notes'),
];

const STANDARD_TEMPLATE_NAME = 'Form Deal Standar';

const isUniqueViolation = (error: unknown) =>
  typeof error === 'object' && error !== null && (error as { code?: string }).code === 'P2002';

type Db = PrismaClient | Prisma.TransactionClient;

export type DealFormValues = {
  /** Versi template yang dipakai form; kosong = versi default saat ini. */
  templateVersionId?: string | null | undefined;
  customValues?: Record<string, unknown> | undefined;
  notes?: string | null | undefined;
};

/** Field Catatan: kosong bila template tidak memakainya, wajib bila diatur wajib. */
function notesOf(fields: FormField[], notes: string | null | undefined) {
  const field = fields.find((item) => item.key === 'deal_notes');
  if (!field) return null;
  const value = notes?.trim() || null;
  if (!value && field.required) throw new Error(`${field.label} is required`);
  return value;
}

/** Form Tambah/Edit Deal sesuai template Deal company (CRM Configuration → Form Template → Deals). */
export class DealFormUseCase {
  constructor(private prisma: PrismaClient) {}

  /**
   * Company yang belum memiliki template Deal mendapat template standar sebagai default,
   * agar Tambah Deal langsung dapat dipakai. Company yang sudah memiliki template tidak diubah.
   */
  private async createStandardTemplate(tenantId: string, userId: string) {
    if ((await this.prisma.leadFormTemplate.count({ where: { tenantId, entityType: 'deal' } })) > 0) return;
    const fields = assignFieldKeys(STANDARD_DEAL_FORM, 'deal');
    try {
      await this.prisma.$transaction(async (tx) => {
        const template = await tx.leadFormTemplate.create({
          data: {
            tenantId,
            entityType: 'deal',
            name: STANDARD_TEMPLATE_NAME,
            description: 'Dibuat otomatis dari susunan form Tambah Deal standar.',
            icon: 'file-text',
            color: '#0B63F6',
            isActive: true,
            isDefault: true,
            defaultGuard: 'default',
            updatedById: userId,
          },
        });
        const version = await tx.leadFormTemplateVersion.create({
          data: { tenantId, templateId: template.id, version: 1, fields: fields as unknown as Prisma.InputJsonValue, createdById: userId },
        });
        await tx.leadFormTemplate.update({ where: { id: template.id }, data: { currentVersionId: version.id } });
      });
    } catch (error) {
      // Permintaan bersamaan sudah membuatnya.
      if (!isUniqueViolation(error)) throw error;
    }
  }

  private findDefaultTemplate(tenantId: string) {
    return this.prisma.leadFormTemplate.findFirst({
      where: { tenantId, entityType: 'deal', isDefault: true, isActive: true },
      select: { id: true, name: true, currentVersionId: true },
    });
  }

  /** Template default Deal beserta versi terbarunya; dipakai form Tambah Deal. */
  async defaultForm(tenantId: string, userId?: string) {
    let template = await this.findDefaultTemplate(tenantId);
    if (!template && userId) {
      await this.createStandardTemplate(tenantId, userId);
      template = await this.findDefaultTemplate(tenantId);
    }
    if (!template?.currentVersionId) throw new Error('Default deal form template not found');
    const version = await this.prisma.leadFormTemplateVersion.findFirst({
      where: { id: template.currentVersionId, tenantId },
      select: { id: true, version: true, fields: true },
    });
    if (!version) throw new Error('Default deal form template not found');
    return {
      templateId: template.id,
      name: template.name,
      versionId: version.id,
      version: version.version,
      fields: withStandardFields(fieldsOf(version.fields), 'deal'),
    };
  }

  /**
   * Isian template untuk Deal baru: versi harus sama dengan template default saat ini (form yang dibuka
   * sudah usang bila berbeda), custom field divalidasi, dan Catatan mengikuti field template.
   */
  async valuesForCreate(creator: { tenantId: string; userId: string }, input: DealFormValues) {
    const form = await this.defaultForm(creator.tenantId, creator.userId);
    if (input.templateVersionId && input.templateVersionId !== form.versionId) {
      throw new Error('The deal form has changed; reload the form and try again (conflict)');
    }
    return {
      versionId: form.versionId,
      customValues: validateCustomValues(form.fields, input.customValues ?? {}),
      notes: notesOf(form.fields, input.notes),
    };
  }

  /** Versi sudah dipakai Deal: perubahan field berikutnya membuat versi baru. */
  lockVersion(db: Db, tenantId: string, versionId: string) {
    return db.leadFormTemplateVersion.updateMany({ where: { id: versionId, tenantId, isLocked: false }, data: { isLocked: true } });
  }

  /**
   * Field form edit Deal: versi saat Deal dibuat, atau template default bila Deal lama belum punya versi.
   * `lockBeforeRead`: versi dikunci sebelum dibaca agar edit template bersamaan membuat versi baru.
   */
  async formOfDeal(tenantId: string, versionId: string | null | undefined, userId?: string, lockBeforeRead = false) {
    let id = versionId;
    if (!id) id = (await this.defaultForm(tenantId, userId)).versionId;
    if (lockBeforeRead) await this.lockVersion(this.prisma, tenantId, id);
    const version = await this.prisma.leadFormTemplateVersion.findFirst({
      where: { id, tenantId },
      select: { id: true, version: true, fields: true },
    });
    if (!version) throw new Error('Deal form template not found');
    return { versionId: version.id, version: version.version, fields: withStandardFields(fieldsOf(version.fields), 'deal') };
  }

  /** Isian custom field dan Catatan untuk edit Deal, divalidasi terhadap versi template Deal tersebut. */
  async valuesForUpdate(
    tenantId: string,
    deal: { dealFormTemplateVersionId: string | null },
    input: { customValues?: Record<string, unknown> | undefined; notes?: string | null | undefined },
    userId?: string
  ) {
    const form = await this.formOfDeal(tenantId, deal.dealFormTemplateVersionId, userId, true);
    return {
      versionId: form.versionId,
      ...(input.customValues !== undefined ? { customValues: validateCustomValues(form.fields, input.customValues) } : {}),
      // Template tanpa field Catatan: catatan lama dibiarkan.
      ...(input.notes !== undefined && form.fields.some((field) => field.key === 'deal_notes')
        ? { notes: notesOf(form.fields, input.notes) }
        : {}),
    };
  }

  /** Form edit satu Deal milik company (versi template saat Deal dibuat). */
  async formForDeal(tenantId: string, dealId: string, userId?: string) {
    const deal = await this.prisma.lead.findFirst({
      where: { id: dealId, tenantId, isDeal: true, isDeleted: false },
      select: { dealFormTemplateVersionId: true },
    });
    if (!deal) throw new Error('Deal not found');
    return this.formOfDeal(tenantId, deal.dealFormTemplateVersionId, userId);
  }
}
