import { randomUUID } from 'crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import { localStorage } from '../../infrastructure/storage/localStorage.js';
import { MAX_TYPE_IMAGES } from './typeImages.js';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const DOCUMENT_TYPES = ['application/pdf'];

// Extension comes from the validated MIME type, never from the client-supplied filename.
const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

// The declared MIME type is client-controlled, so confirm the content really matches it.
function matchesSignature(mime: string, buf: Buffer): boolean {
  const startsWith = (sig: number[], offset = 0) => sig.every((b, i) => buf[offset + i] === b);
  switch (mime) {
    case 'image/jpeg':
      return startsWith([0xff, 0xd8, 0xff]);
    case 'image/png':
      return startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case 'image/webp':
      return startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8); // RIFF....WEBP
    case 'application/pdf':
      return startsWith([0x25, 0x50, 0x44, 0x46]); // %PDF
    default:
      return false;
  }
}

/** Validates a product image independently of the HTTP upload middleware. */
export function validateProductImage(file: Express.Multer.File): string {
  if (!IMAGE_TYPES.includes(file.mimetype) || !file.buffer?.length || !matchesSignature(file.mimetype, file.buffer)) {
    throw new Error('Unsupported file type');
  }
  if (file.buffer.length > 10 * 1024 * 1024) throw new Error('File too large');
  return EXT_BY_MIME[file.mimetype] as string;
}

export type MediaMetaInput = {
  title?: string | null;
  variantId?: string | null;
  unitId?: string | null;
  sortOrder?: number;
  isPrimary?: boolean;
};

export type MediaLinkInput = MediaMetaInput & { fileUrl?: string };

export class ProductMediaUseCase {
  constructor(
    private prisma: PrismaClient,
    private storage: typeof localStorage = localStorage
  ) {}

  private async assertProduct(productId: string, tenantId: string) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, tenantId },
      select: { id: true },
    });
    if (!product) throw new Error('Product not found');
  }

  private async assertVariant(productId: string, variantId: string, tenantId: string) {
    const variant = await this.prisma.productVariant.findFirst({
      where: { id: variantId, productId, tenantId },
      select: { id: true },
    });
    if (!variant) throw new Error('Variant not found');
  }

  private async assertUnit(productId: string, unitId: string, tenantId: string) {
    const unit = await this.prisma.productUnit.findFirst({
      where: { id: unitId, tenantId, variant: { productId, tenantId } },
      select: { id: true },
    });
    if (!unit) throw new Error('Unit not found');
  }

  /** Clears the primary flag of the other media of the same product/variant. */
  private async clearPrimary(
    tx: Prisma.TransactionClient,
    tenantId: string,
    productId: string,
    variantId: string | null,
    unitId: string | null,
    exceptId?: string,
    typeVariantId: string | null = null
  ) {
    await tx.productMedia.updateMany({
      where: { tenantId, productId, variantId, typeVariantId, unitId, isPrimary: true, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
      data: { isPrimary: false },
    });
  }

  async list(productId: string, tenantId: string) {
    await this.assertProduct(productId, tenantId);
    const data = await this.prisma.productMedia.findMany({
      where: { productId, tenantId },
      orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    return { data };
  }

  async upload(
    productId: string,
    tenantId: string,
    file: Express.Multer.File,
    meta: MediaMetaInput
  ) {
    await this.assertProduct(productId, tenantId);
    const variantId = meta.variantId ?? null;
    const unitId = meta.unitId ?? null;
    if (variantId && unitId) throw new Error('Media cannot target both a variant and a unit');
    if (variantId) await this.assertVariant(productId, variantId, tenantId);
    if (unitId) await this.assertUnit(productId, unitId, tenantId);

    let mediaType: 'IMAGE' | 'DOCUMENT';
    if (IMAGE_TYPES.includes(file.mimetype)) mediaType = 'IMAGE';
    else if (DOCUMENT_TYPES.includes(file.mimetype)) mediaType = 'DOCUMENT';
    else throw new Error('Unsupported file type');

    if (!matchesSignature(file.mimetype, file.buffer)) throw new Error('Unsupported file type');
    if (variantId && mediaType === 'IMAGE') {
      const count = await this.prisma.productMedia.count({
        where: { tenantId, productId, variantId, typeVariantId: null, unitId: null, mediaType: 'IMAGE' },
      });
      if (count >= MAX_TYPE_IMAGES) {
        throw new Error(`Invalid photos: at most ${MAX_TYPE_IMAGES} photos are allowed per type or variant`);
      }
    }

    const ext = EXT_BY_MIME[file.mimetype];
    const filePath = `${tenantId}/product/${productId}/${randomUUID()}.${ext}`;
    await this.storage.upload(filePath, file.buffer);
    const { publicUrl } = this.storage.getPublicUrl(filePath);

    try {
      return await this.prisma.$transaction(async (tx) => {
        if (meta.isPrimary) await this.clearPrimary(tx, tenantId, productId, variantId, unitId);
        return tx.productMedia.create({
          data: {
            tenantId,
            productId,
            variantId,
            unitId,
            title: meta.title ?? null,
            mediaType,
            fileName: file.originalname.slice(0, 255),
            fileUrl: publicUrl,
            fileType: file.mimetype,
            fileSize: file.size,
            sortOrder: meta.sortOrder ?? 0,
            isPrimary: meta.isPrimary ?? false,
          },
        });
      });
    } catch (error) {
      await this.storage.remove([filePath]);
      throw error;
    }
  }

  async addLink(productId: string, tenantId: string, input: MediaLinkInput) {
    await this.assertProduct(productId, tenantId);
    const variantId = input.variantId ?? null;
    const unitId = input.unitId ?? null;
    if (variantId && unitId) throw new Error('Media cannot target both a variant and a unit');
    if (variantId) await this.assertVariant(productId, variantId, tenantId);
    if (unitId) await this.assertUnit(productId, unitId, tenantId);
    let url: URL;
    try {
      url = new URL(input.fileUrl ?? '');
    } catch {
      throw new Error('fileUrl must be a valid https URL');
    }
    if (url.protocol !== 'https:') throw new Error('fileUrl must be a valid https URL');

    return this.prisma.$transaction(async (tx) => {
      if (input.isPrimary) await this.clearPrimary(tx, tenantId, productId, variantId, unitId);
      return tx.productMedia.create({
        data: {
          tenantId,
          productId,
          variantId,
          unitId,
          title: input.title ?? null,
          mediaType: 'VIDEO_LINK',
          fileUrl: url.toString(),
          sortOrder: input.sortOrder ?? 0,
          isPrimary: input.isPrimary ?? false,
        },
      });
    });
  }

  private async find(id: string, tenantId: string) {
    const media = await this.prisma.productMedia.findFirst({ where: { id, tenantId } });
    if (!media) throw new Error('Media not found');
    return media;
  }

  async update(id: string, tenantId: string, input: MediaMetaInput) {
    const media = await this.find(id, tenantId);
    const variantId = input.variantId !== undefined ? input.variantId : media.variantId;
    const unitId = input.unitId !== undefined ? input.unitId : media.unitId;
    if (media.typeVariantId && (variantId !== media.variantId || unitId)) {
      throw new Error('Invalid media target: a variant photo cannot move');
    }
    if (variantId && unitId) throw new Error('Media cannot target both a variant and a unit');
    if (variantId) await this.assertVariant(media.productId, variantId, tenantId);
    if (unitId) await this.assertUnit(media.productId, unitId, tenantId);

    return this.prisma.$transaction(async (tx) => {
      if (input.isPrimary) await this.clearPrimary(tx, tenantId, media.productId, variantId, unitId, id, media.typeVariantId);
      const data: Prisma.ProductMediaUncheckedUpdateInput = { variantId, unitId };
      if (input.title !== undefined) data.title = input.title;
      if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;
      if (input.isPrimary !== undefined) data.isPrimary = input.isPrimary;
      return tx.productMedia.update({ where: { id }, data });
    });
  }

  async remove(id: string, tenantId: string) {
    const media = await this.find(id, tenantId);
    await this.prisma.$transaction(async (tx) => {
      await tx.productMedia.delete({ where: { id } });
      if (!media.isPrimary) return;
      // Foto utama yang dihapus digantikan foto berikutnya pada kelompok yang sama.
      const next = await tx.productMedia.findFirst({
        where: {
          tenantId,
          productId: media.productId,
          variantId: media.variantId,
          typeVariantId: media.typeVariantId,
          unitId: media.unitId,
          mediaType: media.mediaType,
        },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        select: { id: true },
      });
      if (next) await tx.productMedia.update({ where: { id: next.id }, data: { isPrimary: true } });
    });
    if (media.mediaType !== 'VIDEO_LINK') await this.removeFiles([media.fileUrl]);
  }

  /** Best-effort removal of stored files; never throws. */
  async removeFiles(fileUrls: string[]) {
    const paths: string[] = [];
    for (const url of fileUrls) {
      try {
        paths.push(this.storage.getFilePathFromPublicUrl(url));
      } catch {
        // File URL is not managed by local storage.
      }
    }
    await this.storage.remove(paths);
  }
}
