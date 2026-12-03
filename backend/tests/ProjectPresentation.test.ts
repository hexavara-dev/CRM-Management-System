import { jest } from '@jest/globals';
import { ProductUseCase } from '../src/usecases/product/ProductUseCase.js';
import { validatePresentationFile } from '../src/usecases/product/presentationFile.js';

type Mock = jest.Mock<(...args: any[]) => any>;
const fn = (value?: unknown): Mock => jest.fn<(...args: any[]) => any>().mockResolvedValue(value);

const PDF = Buffer.from('%PDF-1.7 sample');
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);

const file = (mimetype: string, buffer: Buffer, originalname = 'Brosur Project.pdf') =>
  ({ mimetype, buffer, originalname, size: buffer.length }) as Express.Multer.File;

describe('validatePresentationFile', () => {
  it('accepts PDF and images whose content matches the declared type', () => {
    expect(validatePresentationFile(file('application/pdf', PDF))).toEqual({
      extension: 'pdf',
      mimeType: 'application/pdf',
      name: 'Brosur Project.pdf',
    });
    expect(validatePresentationFile(file('image/png', PNG, 'denah.png')).extension).toBe('png');
  });

  it('accepts PowerPoint files by their container signature', () => {
    const pptx = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14]);
    const ppt = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    expect(validatePresentationFile(file('application/vnd.openxmlformats-officedocument.presentationml.presentation', pptx, 'a.pptx')).extension).toBe('pptx');
    expect(validatePresentationFile(file('application/vnd.ms-powerpoint', ppt, 'a.ppt')).extension).toBe('ppt');
  });

  it('rejects a declared type that does not match the content or is not allowed', () => {
    expect(() => validatePresentationFile(file('application/pdf', PNG))).toThrow('Unsupported file type');
    expect(() => validatePresentationFile(file('text/html', Buffer.from('<script>')))).toThrow('Unsupported file type');
    expect(() => validatePresentationFile(file('application/pdf', Buffer.alloc(0)))).toThrow('Unsupported file type');
  });

  it('rejects files above 10 MB', () => {
    const big = Buffer.concat([PDF, Buffer.alloc(10 * 1024 * 1024)]);
    expect(() => validatePresentationFile(file('application/pdf', big))).toThrow('File too large');
  });

  it('keeps only the base name and never trusts path segments', () => {
    expect(validatePresentationFile(file('application/pdf', PDF, '..\..\etc/passwd.pdf')).name).toBe('passwd.pdf');
  });
});

describe('project presentation persistence', () => {
  const project = (presentationUrl: string | null) => ({
    id: 'p-1',
    categoryId: 'root',
    variants: [],
    media: [],
    category: { id: 'root', type: 'PROJECT', siteplanImg: null },
    presentationUrl,
  });

  function fixture(presentationUrl: string | null) {
    const tx = { product: { update: fn() }, productCategory: { update: fn() }, productMedia: { updateMany: fn(), update: fn(), findFirst: fn(null) } };
    const prisma = {
      product: { findFirst: fn(project(presentationUrl)) },
      $transaction: jest.fn(async (callback: (client: unknown) => unknown) => callback(tx)),
    };
    const storage = {
      upload: fn(),
      remove: fn(),
      getPublicUrl: (path: string) => ({ publicUrl: `http://api/uploads/${path}` }),
      getFilePathFromPublicUrl: (url: string) => url.replace('http://api/uploads/', ''),
    };
    return { tx, prisma, storage };
  }

  it('stores a new presentation, saves its metadata and removes the previous file', async () => {
    const { tx, prisma, storage } = fixture('http://api/uploads/t-1/product/p-1/presentation-old.pdf');
    await new ProductUseCase(prisma as never, storage as never).update(
      'p-1', 't-1', {}, [], [], undefined, [], [], file('application/pdf', PDF),
    );

    const uploadedPath = storage.upload.mock.calls[0]![0] as string;
    expect(uploadedPath).toMatch(/^t-1\/product\/p-1\/presentation-[0-9a-f-]+\.pdf$/);
    expect(tx.product.update).toHaveBeenCalledWith({
      where: { id: 'p-1' },
      data: expect.objectContaining({
        presentationUrl: `http://api/uploads/${uploadedPath}`,
        presentationName: 'Brosur Project.pdf',
        presentationType: 'application/pdf',
      }),
    });
    expect(storage.remove).toHaveBeenCalledWith(['t-1/product/p-1/presentation-old.pdf']);
  });

  it('clears the presentation columns and deletes the stored file on removePresentation', async () => {
    const { tx, prisma, storage } = fixture('http://api/uploads/t-1/product/p-1/presentation-old.pdf');
    await new ProductUseCase(prisma as never, storage as never).update('p-1', 't-1', { removePresentation: true });

    expect(storage.upload).not.toHaveBeenCalled();
    expect(tx.product.update).toHaveBeenCalledWith({
      where: { id: 'p-1' },
      data: expect.objectContaining({ presentationUrl: null, presentationName: null, presentationType: null }),
    });
    expect(storage.remove).toHaveBeenCalledWith(['t-1/product/p-1/presentation-old.pdf']);
  });

  it('leaves the presentation untouched when the update does not mention it', async () => {
    const { tx, prisma, storage } = fixture('http://api/uploads/t-1/product/p-1/presentation-old.pdf');
    await new ProductUseCase(prisma as never, storage as never).update('p-1', 't-1', { name: 'Baru' });

    const data = tx.product.update.mock.calls[0]![0].data;
    expect(data).not.toHaveProperty('presentationUrl');
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it('rejects an invalid presentation before anything is stored', async () => {
    const { prisma, storage } = fixture(null);
    await expect(
      new ProductUseCase(prisma as never, storage as never).update('p-1', 't-1', {}, [], [], undefined, [], [], file('application/pdf', PNG)),
    ).rejects.toThrow('Unsupported file type');
    expect(storage.upload).not.toHaveBeenCalled();
  });
});
