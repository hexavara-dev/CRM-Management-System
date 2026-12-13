import { jest } from '@jest/globals';
import { ProductUseCase } from '../src/usecases/product/ProductUseCase.js';
import { ProductCategoryUseCase } from '../src/usecases/product/ProductCategoryUseCase.js';
import { ProductMediaUseCase } from '../src/usecases/product/ProductMediaUseCase.js';
import { AttributeUseCase } from '../src/usecases/product/AttributeUseCase.js';
import {
  parseCategoryFilters,
  validateAttribute,
  validateAttributeDefinition,
  validateCategory,
  validateProduct,
  validateUploadFields,
} from '../src/presentation/validation/ProductRequestValidation.js';

type Mock = jest.Mock<(...args: any[]) => any>;
const fn = (value?: unknown): Mock => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);

const baseProduct = {
  categoryId: 'cat-1',
  name: 'Perumahan Green',
  code: 'GREEN',
  variants: [{ name: 'Type 36', basePrice: 350000000 }],
};

function productPrisma(overrides: Record<string, unknown> = {}) {
  return {
    productCategory: { findFirst: fn({ id: 'cat-1', type: 'BLOCK' }) },
    product: { findFirst: fn(null), create: fn({ id: 'p-1' }) },
    productVariant: { createMany: fn({ count: 1 }), findFirst: fn(null), count: fn(1) },
    productAttribute: { findFirst: fn(null), create: fn({}) },
    $transaction: jest.fn(async (cb: (tx: unknown) => unknown) => cb(overrides.tx ?? {})),
    ...overrides,
  };
}

describe('ProductUseCase', () => {
  it('requires at least one variant', async () => {
    const useCase = new ProductUseCase(productPrisma() as never);
    await expect(useCase.create('t-1', { ...baseProduct, variants: [] })).rejects.toThrow(
      'variants must contain at least one variant'
    );
  });

  it('rejects duplicate housing-type names before writing the project', async () => {
    const prisma = productPrisma();
    const useCase = new ProductUseCase(prisma as never);

    await expect(
      useCase.create('t-1', {
        ...baseProduct,
        variants: [
          { name: 'Type 36', basePrice: 350000000 },
          { name: ' type 36 ', basePrice: 400000000 },
        ],
      })
    ).rejects.toThrow(/Nama tipe rumah tidak boleh kosong atau duplikat/i);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('looks up the category inside the authenticated tenant only', async () => {
    const prisma = productPrisma({ productCategory: { findFirst: fn(null) } });
    const useCase = new ProductUseCase(prisma as never);
    await expect(useCase.create('t-1', baseProduct)).rejects.toThrow('Category not found');
    expect(prisma.productCategory.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'cat-1', tenantId: 't-1' } })
    );
  });

  it('creates the product and its variants in one transaction', async () => {
    const tx = {
      product: { findFirst: fn(null), create: fn({ id: 'p-1' }) },
      productCategory: { findFirst: fn(null) },
      productVariant: { create: fn({ id: 'v-1' }) },
      productTypeVariant: { create: fn({ id: 'tv-1' }) },
    };
    const prisma = productPrisma({ tx, product: { findFirst: fn({ id: 'p-1', media: [] }) } });
    const useCase = new ProductUseCase(prisma as never);
    await useCase.create('t-1', baseProduct);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.productVariant.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tenantId: 't-1',
        productId: 'p-1',
      }),
    });
    expect(tx.productTypeVariant.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ basePrice: 350000000, currentPrice: 350000000, stock: 0 }),
    });
  });

  it('generates a unique lowercase project code from the product name', async () => {
    const tx = {
      product: {
        findFirst: jest
          .fn<(...args: any[]) => any>()
          .mockImplementation(async ({ where }) =>
            where.code === 'perumahan-green' ? { id: 'existing' } : null
          ),
        create: fn({ id: 'p-1' }),
      },
      productCategory: { findFirst: fn(null) },
      productVariant: { create: fn({ id: 'v-1' }) },
      productTypeVariant: { create: fn({ id: 'tv-1' }) },
    };
    const prisma = productPrisma({ tx, product: { findFirst: fn({ id: 'p-1', media: [] }) } });
    await new ProductUseCase(prisma as never).create('t-1', baseProduct);
    expect(tx.product.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ code: 'perumahan-green-1' }) })
    );
  });

  it('ignores a client-supplied project code', async () => {
    const tx = {
      product: { findFirst: fn(null), create: fn({ id: 'p-1' }) },
      productCategory: { findFirst: fn(null) },
      productVariant: { create: fn({ id: 'v-1' }) },
      productTypeVariant: { create: fn({ id: 'tv-1' }) },
    };
    const prisma = productPrisma({ tx, product: { findFirst: fn({ id: 'p-1', media: [] }) } });
    const payload = validateProduct({ ...baseProduct, code: 'manual-code' });

    await new ProductUseCase(prisma as never).create('t-1', payload);

    expect(tx.product.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ code: 'perumahan-green' }) })
    );
  });

  it('keeps at least one variant', async () => {
    const prisma = productPrisma({
      productVariant: { findFirst: fn({ id: 'v-1' }), count: fn(1) },
    });
    const useCase = new ProductUseCase(prisma as never);
    await expect(useCase.removeVariant('p-1', 'v-1', 't-1')).rejects.toThrow(
      /at least one variant/
    );
  });

  it('rejects a specification for a type variant of another product', async () => {
    const prisma = productPrisma({
      product: { findFirst: fn({ id: 'p-1', media: [] }) },
      productTypeVariant: { findFirst: fn(null) },
    });
    const useCase = new ProductUseCase(prisma as never);
    await expect(
      useCase.addAttribute('p-1', 't-1', {
        typeVariantId: 'tv-other',
        attributeId: 'a-1',
        value: 72,
      })
    ).rejects.toThrow('Type variant not found');
    expect(prisma.productTypeVariant.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'tv-other',
          tenantId: 't-1',
          productVariant: { productId: 'p-1', tenantId: 't-1' },
        },
      })
    );
  });
});

describe('attribute request validation', () => {
  const attribute = { attributeId: 'a-1', value: 72 };

  it('accepts an integer value for a master attribute', () => {
    expect(validateAttribute(attribute)).toEqual(attribute);
  });

  it('accepts decimals but rejects other values and definition fields on the pivot', () => {
    expect(() => validateAttribute({ ...attribute, value: 'abc' })).toThrow(
      /value must be a finite number/
    );
    expect(validateAttribute({ ...attribute, value: 1.5 }).value).toBe(1.5);
    expect(() => validateAttribute({ ...attribute, code: 'LT' })).toThrow(/Unsupported field/);
  });

  it('validates the master definition and rejects the removed BOOLEAN type', () => {
    const definition = { name: 'Luas Tanah', code: 'LT', dataType: 'NUMBER', unit: 'm2' };
    expect(validateAttributeDefinition(definition)).toEqual(definition);
    expect(() => validateAttributeDefinition({ ...definition, dataType: 'BOOLEAN' })).toThrow(
      /dataType must be one of/
    );
  });
});

describe('AttributeUseCase master specifications', () => {
  const input = { name: 'Luas Bangunan', code: 'manual_code', dataType: 'NUMBER' as const };

  it('generates code from the name instead of accepting client code', async () => {
    const db = {
      attribute: {
        findFirst: fn(null),
        create: jest.fn(async ({ data }: { data: unknown }) => data),
      },
    };
    const result = await new AttributeUseCase(db as never).create('t-1', input);
    expect(result).toMatchObject({
      name: 'Luas Bangunan',
      code: 'luas_bangunan',
    });
  });

  it('rejects a duplicate name or generated code', async () => {
    const db = { attribute: { findFirst: fn({ id: 'existing' }) } };
    await expect(new AttributeUseCase(db as never).create('t-1', input)).rejects.toThrow(
      'Nama spesifikasi sudah digunakan'
    );
  });

  it('updates the active status of a specification', async () => {
    const db = {
      attribute: {
        findFirst: fn({ id: 'a-1', dataType: 'NUMBER' }),
        update: fn({ id: 'a-1', isActive: false }),
      },
    };
    await new AttributeUseCase(db as never).update('a-1', 't-1', { isActive: false });
    expect(db.attribute.update).toHaveBeenCalledWith({
      where: { id: 'a-1' },
      data: { isActive: false },
    });
  });

  it('returns the usage count for each specification', async () => {
    const db = {
      attribute: {
        findMany: fn([
          {
            id: 'a-1',
            name: 'Kamar Tidur',
            _count: { values: 3 },
          },
        ]),
      },
    };
    await expect(new AttributeUseCase(db as never).list('t-1')).resolves.toEqual({
      data: [
        {
          id: 'a-1',
          name: 'Kamar Tidur',
          usageCount: 3,
        },
      ],
    });
    expect(db.attribute.findMany).toHaveBeenCalledWith({
      where: { tenantId: 't-1', code: { not: { startsWith: 'facility_' } } },
      include: { _count: { select: { values: true } } },
      orderBy: { name: 'asc' },
    });
  });

  it('does not delete a specification that is still used by a unit type', async () => {
    const db = {
      attribute: {
        findFirst: fn({ id: 'a-1' }),
        delete: fn(),
      },
      productAttribute: { count: fn(2) },
    };
    await expect(new AttributeUseCase(db as never).remove('a-1', 't-1')).rejects.toThrow(
      'Spesifikasi ini tidak dapat dihapus karena masih digunakan oleh tipe unit'
    );
    expect(db.attribute.delete).not.toHaveBeenCalled();
  });

  it('deletes an unused specification', async () => {
    const db = {
      attribute: {
        findFirst: fn({ id: 'a-1' }),
        delete: fn(),
      },
      productAttribute: { count: fn(0) },
    };
    await new AttributeUseCase(db as never).remove('a-1', 't-1');
    expect(db.attribute.delete).toHaveBeenCalledWith({ where: { id: 'a-1' } });
  });
});

describe('ProductUseCase.list cover image', () => {
  const listPrisma = (media: { fileUrl: string }[]) => ({
    product: {
      findMany: fn([{ id: 'p-1', name: 'Rukasa', variants: [{ id: 'v-1', basePrice: 1 }], media }]),
      count: fn(1),
    },
    productUnit: { groupBy: fn([]) },
  });
  const filters = { page: 1, limit: 10 };

  it('only picks project-level images (not unit-type or unit images) as the cover', async () => {
    const prisma = listPrisma([]);
    await new ProductUseCase(prisma as never).list('t-1', filters as never);
    const args = prisma.product.findMany.mock.calls[0]?.[0] as {
      include: { media: { where: unknown } };
    };
    expect(args.include.media.where).toEqual({ mediaType: 'IMAGE', variantId: null, unitId: null });
  });

  it('returns a null coverUrl when the project has no project-level image', async () => {
    const result = await new ProductUseCase(listPrisma([]) as never).list('t-1', filters as never);
    expect(result.data[0]?.coverUrl).toBeNull();
  });
});

describe('ProductCategoryUseCase', () => {
  it('rejects moving a category under its own descendant', async () => {
    const rows = [
      { id: 'a', parentId: null },
      { id: 'b', parentId: 'a' },
    ];
    const prisma = {
      product: { findMany: fn([]) },
      productCategory: {
        findFirst: fn({ id: 'a', parentId: null }),
        findMany: fn(rows),
      },
    };
    const useCase = new ProductCategoryUseCase(prisma as never);
    await expect(useCase.update('a', 't-1', { parentId: 'b' })).rejects.toThrow(/descendants/);
  });

  it('rejects reparenting a project root or changing its PROJECT type', async () => {
    const prisma = {
      product: { findMany: fn([{ categoryId: 'root-a' }]) },
      productCategory: {
        findFirst: fn({ id: 'root-a', parentId: null }),
        findMany: fn([
          { id: 'root-a', parentId: null },
          { id: 'detached', parentId: null },
        ]),
        update: fn(),
      },
    };
    const useCase = new ProductCategoryUseCase(prisma as never);

    await expect(useCase.update('root-a', 't-1', { parentId: 'detached' })).rejects.toThrow(
      /project root/i
    );
    await expect(useCase.update('root-a', 't-1', { type: 'BLOCK' })).rejects.toThrow(
      /PROJECT type/i
    );
    expect(prisma.productCategory.update).not.toHaveBeenCalled();
  });

  it('rejects moving a project subtree into another project tree', async () => {
    const rows = [
      { id: 'root-a', parentId: null },
      { id: 'block-a', parentId: 'root-a' },
      { id: 'root-b', parentId: null },
    ];
    const prisma = {
      product: { findMany: fn([{ categoryId: 'root-a' }, { categoryId: 'root-b' }]) },
      productCategory: {
        findFirst: fn({ id: 'block-a', parentId: 'root-a' }),
        findMany: fn(rows),
        update: fn(),
      },
    };
    const useCase = new ProductCategoryUseCase(prisma as never);

    await expect(useCase.update('block-a', 't-1', { parentId: 'root-b' })).rejects.toThrow(
      /another project tree/i
    );
    expect(prisma.productCategory.update).not.toHaveBeenCalled();
  });

  it('refuses to delete a category that is still in use', async () => {
    const prisma = {
      productCategory: {
        findFirst: fn({ id: 'a', _count: { children: 0, products: 2 } }),
        delete: fn(),
      },
    };
    const useCase = new ProductCategoryUseCase(prisma as never);
    await expect(useCase.remove('a', 't-1')).rejects.toThrow(/in use/);
    expect(prisma.productCategory.delete).not.toHaveBeenCalled();
  });
});

describe('ProductMediaUseCase', () => {
  const prisma = {
    product: { findFirst: fn({ id: 'p-1' }) },
    productVariant: { findFirst: fn({ id: 'v-1' }) },
    $transaction: fn(),
  };

  it('accepts only https video links', async () => {
    const useCase = new ProductMediaUseCase(prisma as never);
    await expect(
      useCase.addLink('p-1', 't-1', { fileUrl: 'http://example.com/video' })
    ).rejects.toThrow(/https/);
  });

  it('rejects unsupported file types before storing anything', async () => {
    const storage = { upload: fn(), getPublicUrl: jest.fn(), remove: fn() };
    const useCase = new ProductMediaUseCase(prisma as never, storage as never);
    const file = {
      mimetype: 'text/plain',
      originalname: 'a.txt',
      buffer: Buffer.from(''),
      size: 1,
    };
    await expect(useCase.upload('p-1', 't-1', file as never, {})).rejects.toThrow(
      'Unsupported file type'
    );
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('promotes the next photo of the same group when the primary photo is deleted', async () => {
    const media = { id: 'm-1', productId: 'p-1', variantId: 'v-1', typeVariantId: null, unitId: null, mediaType: 'IMAGE', isPrimary: true, fileUrl: 'https://x/a.jpg' };
    const tx = { productMedia: { delete: fn(), findFirst: fn({ id: 'm-2' }), update: fn() } };
    const db = {
      productMedia: { findFirst: fn(media) },
      $transaction: jest.fn(async (cb: (t: unknown) => unknown) => cb(tx)),
    };
    const storage = { getFilePathFromPublicUrl: jest.fn(() => 'a.jpg'), remove: fn() };
    await new ProductMediaUseCase(db as never, storage as never).remove('m-1', 't-1');
    expect(tx.productMedia.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ tenantId: 't-1', productId: 'p-1', variantId: 'v-1', mediaType: 'IMAGE' }),
    }));
    expect(tx.productMedia.update).toHaveBeenCalledWith({ where: { id: 'm-2' }, data: { isPrimary: true } });

    tx.productMedia.update.mockClear();
    db.productMedia.findFirst.mockResolvedValue({ ...media, isPrimary: false });
    await new ProductMediaUseCase(db as never, storage as never).remove('m-1', 't-1');
    expect(tx.productMedia.update).not.toHaveBeenCalled();
  });
});

describe('category request validation', () => {
  it('reads the type filter case-insensitively', () => {
    expect(parseCategoryFilters({ type: 'project' })).toEqual({ type: 'PROJECT' });
    expect(() => parseCategoryFilters({ type: 'room' })).toThrow(/type must be one of/);
  });

  it('accepts the hierarchy levels and rejects unknown types', () => {
    for (const type of ['PROJECT', 'CLUSTER', 'ZONE', 'BLOCK', 'TOWER', 'FLOOR']) {
      expect(() => validateCategory({ name: 'A', code: 'A', type })).not.toThrow();
    }
    expect(() => validateCategory({ name: 'A', code: 'A', type: 'ROOM' })).toThrow(
      /type must be one of/
    );
  });
});

describe('product request validation', () => {
  it('accepts Google Maps https links and an empty mapsUrl', () => {
    for (const mapsUrl of [
      'https://www.google.com/maps?q=Malang',
      'https://maps.google.co.id/maps/place/X',
      'https://www.google.com/maps/embed?pb=!1m18',
      '',
    ]) {
      expect(validateProduct({ mapsUrl }, true).mapsUrl).toBe(mapsUrl);
    }
  });

  it('rejects mapsUrl outside the Google Maps allowlist', () => {
    for (const mapsUrl of [
      'https://google.evil.com/maps/embed',
      'https://www.google.com.evil.io/maps?q=a',
      'http://www.google.com/maps?q=a',
      'https://www.google.com/search?q=a',
      'javascript:alert(1)',
      '<iframe src="https://www.google.com/maps/embed"></iframe>',
    ]) {
      expect(() => validateProduct({ mapsUrl }, true)).toThrow(/Invalid mapsUrl/);
    }
  });

  it('accepts variants on a partial update for the edit wizard', () => {
    expect(validateProduct({ variants: [] }, true).variants).toEqual([]);
  });

  it('rejects a negative base price', () => {
    expect(() =>
      validateProduct({ ...baseProduct, variants: [{ name: 'A', basePrice: -1 }] })
    ).toThrow(/basePrice must be at least 0/);
  });

  it('accepts a price above 2.1 billion but rejects one above the JSON-safe range', () => {
    expect(() =>
      validateProduct({ ...baseProduct, variants: [{ name: 'A', basePrice: 3500000000 }] })
    ).not.toThrow();
    expect(() =>
      validateProduct({
        ...baseProduct,
        variants: [{ name: 'A', basePrice: Number.MAX_SAFE_INTEGER + 2 }],
      })
    ).toThrow(/basePrice must be at most/);
  });

  it('no longer accepts the removed tracking, project, slug and variant code fields', () => {
    expect(() => validateProduct({ ...baseProduct, trackingType: 'UNIT' })).toThrow(
      /Unsupported field/
    );
    expect(() => validateProduct({ ...baseProduct, projectCategoryId: 'p' })).toThrow(
      /Unsupported field/
    );
    expect(() =>
      validateProduct({ ...baseProduct, variants: [{ name: 'A', code: 'A', basePrice: 1 }] })
    ).toThrow(/Unsupported field/);
  });

  it('converts multipart upload fields', () => {
    expect(validateUploadFields({ title: 'Denah', isPrimary: 'true', sortOrder: '2' })).toEqual({
      title: 'Denah',
      isPrimary: true,
      sortOrder: 2,
    });
  });
});
