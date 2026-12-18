import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';

type Tx = Prisma.TransactionClient;

/** Jumlah baris yang disalin per area, untuk log dan test. */
export type TemplateCloneSummary = Record<string, number>;

/** Peta ID baris template → ID baris baru di company target. */
function idMap<T extends { id: string }>(rows: T[]) {
  return new Map(rows.map((row) => [row.id, randomUUID()]));
}

function mapped(map: Map<string, string>, id: string, label: string) {
  const next = map.get(id);
  // Relasi menunjuk baris di luar template → data template rusak; batalkan agar tidak ada baris yang menunjuk company lain.
  if (!next) throw new Error(`Invalid template: ${label} tidak ditemukan pada template`);
  return next;
}

/**
 * Menyalin konfigurasi company template ke company target (snapshot sekali, di transaksi pemanggil).
 *
 * Disalin: status, pipeline + syarat evidence, label, form template + versinya, sumber + campaign,
 * jenis aktivitas, atribut, karakteristik, fasilitas, bank pembiayaan, kategori pengeluaran Finance,
 * kategori & deskripsi item Cost, dan permission role.
 *
 * Tidak disalin: data transaksi/isi (lead, deal, customer, produk, lokasi/siteplan, unit, proyek,
 * transaksi, rekening, vendor, user, override permission user). Kolom pembuat/pengubah (user template) dikosongkan.
 */
export async function cloneTenantTemplate(tx: Tx, templateId: string, targetId: string): Promise<TemplateCloneSummary> {
  const from = { tenantId: templateId };
  const summary: TemplateCloneSummary = {};

  // Status (guard default/closing ikut disalin; company target masih kosong sehingga tidak bentrok).
  const statuses = await tx.status.findMany({ where: from });
  if (statuses.length) {
    await tx.status.createMany({ data: statuses.map(({ id: _id, tenantId: _t, ...row }) => ({ ...row, tenantId: targetId })) });
  }
  summary.statuses = statuses.length;

  // Pipeline + syarat evidence per fase.
  const stages = await tx.stage.findMany({ where: from });
  const stageIds = idMap(stages);
  if (stages.length) {
    await tx.stage.createMany({ data: stages.map(({ id, tenantId: _t, ...row }) => ({ ...row, id: stageIds.get(id)!, tenantId: targetId })) });
  }
  const evidences = await tx.stageEvidenceRequirement.findMany({ where: from });
  if (evidences.length) {
    await tx.stageEvidenceRequirement.createMany({
      data: evidences.map(({ id: _id, tenantId: _t, stageId, fileTypes, paymentMethods, ...row }) => ({
        ...row,
        tenantId: targetId,
        stageId: mapped(stageIds, stageId, 'fase pipeline'),
        fileTypes: fileTypes as Prisma.InputJsonValue,
        paymentMethods: paymentMethods === null ? Prisma.DbNull : (paymentMethods as Prisma.InputJsonValue),
      })),
    });
  }
  summary.stages = stages.length;
  summary.stageEvidences = evidences.length;

  // Label leads/deals.
  const labels = await tx.leadLabel.findMany({ where: from });
  if (labels.length) {
    await tx.leadLabel.createMany({ data: labels.map(({ id: _id, tenantId: _t, createdAt: _c, updatedAt: _u, ...row }) => ({ ...row, tenantId: targetId })) });
  }
  summary.labels = labels.length;

  // Form template + versi; currentVersionId dipetakan setelah versi dibuat.
  const templates = await tx.leadFormTemplate.findMany({ where: from });
  const templateIds = idMap(templates);
  if (templates.length) {
    await tx.leadFormTemplate.createMany({
      data: templates.map(({ id, tenantId: _t, currentVersionId: _v, updatedById: _u, createdAt: _c, updatedAt: _ua, ...row }) => ({
        ...row,
        id: templateIds.get(id)!,
        tenantId: targetId,
        currentVersionId: null,
        updatedById: null,
      })),
    });
  }
  const versions = await tx.leadFormTemplateVersion.findMany({ where: from });
  const versionIds = idMap(versions);
  if (versions.length) {
    await tx.leadFormTemplateVersion.createMany({
      data: versions.map(({ id, tenantId: _t, templateId: parent, createdById: _u, createdAt: _c, fields, ...row }) => ({
        ...row,
        id: versionIds.get(id)!,
        tenantId: targetId,
        templateId: mapped(templateIds, parent, 'form template'),
        createdById: null,
        fields: fields as Prisma.InputJsonValue,
      })),
    });
  }
  for (const template of templates) {
    if (!template.currentVersionId) continue;
    await tx.leadFormTemplate.update({
      where: { id: templateIds.get(template.id)! },
      data: { currentVersionId: mapped(versionIds, template.currentVersionId, 'versi form template') },
    });
  }
  summary.formTemplates = templates.length;
  summary.formTemplateVersions = versions.length;

  // Sumber leads + campaign.
  const sources = await tx.source.findMany({ where: from });
  const sourceIds = idMap(sources);
  if (sources.length) {
    await tx.source.createMany({ data: sources.map(({ id, tenantId: _t, createdAt: _c, ...row }) => ({ ...row, id: sourceIds.get(id)!, tenantId: targetId })) });
  }
  const campaigns = await tx.leadCampaign.findMany({ where: from });
  if (campaigns.length) {
    await tx.leadCampaign.createMany({
      data: campaigns.map(({ id: _id, tenantId: _t, sourceId, createdAt: _c, updatedAt: _u, ...row }) => ({
        ...row,
        tenantId: targetId,
        sourceId: mapped(sourceIds, sourceId, 'sumber leads'),
      })),
    });
  }
  summary.sources = sources.length;
  summary.campaigns = campaigns.length;

  // Konfigurasi tanpa relasi ke baris lain.
  const activityTypes = await tx.leadActivityType.findMany({ where: from });
  if (activityTypes.length) {
    await tx.leadActivityType.createMany({ data: activityTypes.map(({ id: _id, tenantId: _t, createdAt: _c, updatedAt: _u, ...row }) => ({ ...row, tenantId: targetId })) });
  }
  summary.activityTypes = activityTypes.length;

  // Kategori arsip (Deal Lost dibuat otomatis saat pertama dibutuhkan bila template tidak punya).
  const archiveCategories = await tx.leadArchiveCategory.findMany({ where: from });
  if (archiveCategories.length) {
    await tx.leadArchiveCategory.createMany({ data: archiveCategories.map(({ id: _id, tenantId: _t, createdAt: _c, updatedAt: _u, ...row }) => ({ ...row, tenantId: targetId })) });
  }
  summary.archiveCategories = archiveCategories.length;

  const attributes = await tx.attribute.findMany({ where: from });
  if (attributes.length) {
    await tx.attribute.createMany({ data: attributes.map(({ id: _id, tenantId: _t, createdAt: _c, updatedAt: _u, ...row }) => ({ ...row, tenantId: targetId })) });
  }
  summary.attributes = attributes.length;

  const characteristics = await tx.characteristic.findMany({ where: from });
  if (characteristics.length) {
    await tx.characteristic.createMany({ data: characteristics.map(({ id: _id, tenantId: _t, createdAt: _c, updatedAt: _u, ...row }) => ({ ...row, tenantId: targetId })) });
  }
  summary.characteristics = characteristics.length;

  const facilities = await tx.projectFacility.findMany({ where: from });
  if (facilities.length) {
    await tx.projectFacility.createMany({ data: facilities.map(({ id: _id, tenantId: _t, createdAt: _c, updatedAt: _u, ...row }) => ({ ...row, tenantId: targetId })) });
  }
  summary.facilities = facilities.length;

  const banks = await tx.financingBank.findMany({ where: from });
  if (banks.length) {
    await tx.financingBank.createMany({ data: banks.map(({ id: _id, tenantId: _t, createdAt: _c, updatedAt: _u, ...row }) => ({ ...row, tenantId: targetId })) });
  }
  summary.financingBanks = banks.length;

  const expenseCategories = await tx.financeExpenseCategory.findMany({ where: from });
  if (expenseCategories.length) {
    await tx.financeExpenseCategory.createMany({ data: expenseCategories.map(({ id: _id, tenantId: _t, createdAt: _c, updatedAt: _u, ...row }) => ({ ...row, tenantId: targetId })) });
  }
  summary.expenseCategories = expenseCategories.length;

  const costCategories = await tx.costCategory.findMany({ where: from });
  if (costCategories.length) {
    await tx.costCategory.createMany({
      data: costCategories.map(({ id: _id, tenantId: _t, createdById: _u, createdAt: _c, updatedAt: _ua, ...row }) => ({ ...row, tenantId: targetId, createdById: null })),
    });
  }
  summary.costCategories = costCategories.length;

  const itemDescriptions = await tx.costItemDescription.findMany({ where: from });
  if (itemDescriptions.length) {
    await tx.costItemDescription.createMany({ data: itemDescriptions.map(({ id: _id, tenantId: _t, createdAt: _c, updatedAt: _u, ...row }) => ({ ...row, tenantId: targetId })) });
  }
  summary.costItemDescriptions = itemDescriptions.length;

  // Permission role (role bersifat global; role custom ikut terbawa lewat barisnya).
  const rolePermissions = await tx.rolePermission.findMany({ where: { companyId: templateId }, select: { roleId: true, permissionId: true } });
  if (rolePermissions.length) {
    await tx.rolePermission.createMany({ data: rolePermissions.map((row) => ({ ...row, companyId: targetId })), skipDuplicates: true });
  }
  summary.rolePermissions = rolePermissions.length;

  return summary;
}
