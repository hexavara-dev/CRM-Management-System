import { jest } from '@jest/globals';
import { mapHttpError, respondWithError } from '../src/infrastructure/utils/HttpErrorMapper.js';

describe('mapHttpError', () => {
  it.each([
    [new Error('firstName is required'), 400],
    [new Error('Invalid email or password'), 401],
    [new Error('Tenant context missing'), 401],
    [new Error('Unauthorized: Only owners can update accounts'), 403],
    [new Error('Lead not found'), 404],
    [new Error('Lead already converted'), 409],
    [{ code: 'P2002' }, 409],
    [{ code: 'P2025' }, 404],
    [{ code: 'P2003' }, 409],
    [{ code: 'P1000' }, 500],
    [{ code: 'P1001' }, 503],
    [{ name: 'DriverAdapterError', message: 'pool timeout: connect ECONNREFUSED 127.0.0.1:3306' }, 503],
    [{ name: 'MulterError', message: 'File too large' }, 400],
    [{ status: 400, message: 'Unexpected token in JSON request body' }, 400],
  ])('maps known errors to the expected HTTP status', (error, expectedStatus) => {
    expect(mapHttpError(error).status).toBe(expectedStatus);
  });

  it('does not expose unknown internal error messages', () => {
    expect(mapHttpError(new Error('secret internal implementation detail'))).toEqual({
      status: 500,
      message: 'An unexpected server error occurred.',
    });
  });

  it('explains schema mismatches without exposing raw Prisma details', () => {
    expect(
      mapHttpError({ name: 'PrismaClientValidationError', message: 'Invalid `delegate.create()`\nUnknown argument `province`' })
    ).toEqual({
      status: 500,
      message: 'Struktur database belum sesuai dengan aplikasi. Jalankan migrasi (prisma migrate deploy) lalu restart server.',
    });
  });

  it('names the missing field for null constraint violations', () => {
    expect(
      mapHttpError({ message: 'Invalid `prisma.product.create()` invocation\nNull constraint violation on the fields: (`code`)' })
    ).toEqual({ status: 400, message: 'Field "code" wajib diisi.' });
  });

  describe('unique constraint violations (P2002)', () => {
    // Bentuk asli error Prisma + adapter MariaDB (lihat meta.driverAdapterError.cause.constraint.index).
    const duplicate = (modelName: string, index: string) => ({
      code: 'P2002',
      meta: {
        modelName,
        driverAdapterError: {
          cause: {
            originalMessage: `Duplicate entry 'tenant-secret-id-CODE-1' for key 'x.${index}'`,
            kind: 'UniqueConstraintViolation',
            constraint: { index },
          },
        },
      },
    });

    it('tells the user a unit code is already used, in the same location', () => {
      const mapped = mapHttpError(duplicate('ProductUnit', 'product_units_category_id_code_key'));
      expect(mapped.status).toBe(409);
      expect(mapped.message).toMatch(/kode unit/i);
      expect(mapped.message).toMatch(/lokasi yang sama/i);
    });

    it('tells the user the project/location code is already used', () => {
      const mapped = mapHttpError(duplicate('ProductCategory', 'product_categories_company_id_code_key'));
      expect(mapped.status).toBe(409);
      expect(mapped.message).toMatch(/kode proyek/i);
    });

    it('never leaks the duplicated value or tenant id', () => {
      const text = JSON.stringify(mapHttpError(duplicate('ProductUnit', 'product_units_category_id_code_key')));
      expect(text).not.toMatch(/tenant-secret-id|CODE-1/);
    });

    it('keeps the generic message when the constraint is unknown', () => {
      expect(mapHttpError({ code: 'P2002' })).toEqual({
        status: 409,
        message: 'A record with the same unique value already exists.',
      });
    });
  });

  it('explains foreign key violations in plain words', () => {
    expect(
      mapHttpError({ message: 'Invalid `prisma.product.create()`\nForeign key constraint violated on the fields: (`category_id`)' })
    ).toEqual({ status: 409, message: 'Data terkait tidak ditemukan atau masih dipakai di tempat lain.' });
  });

  it('returns a visit-outcome instruction without HTTP details or request metadata', () => {
    const response = {
      locals: { requestId: '36b69a5e-b765-4ba0-99f9-3d1819dd03d3' },
      status: jest.fn(),
      json: jest.fn(),
    };
    response.status.mockReturnValue(response);

    respondWithError(
      response as never,
      new Error('Cannot manually set viewing to a final status. Please use the visit outcome flow.'),
    );

    expect(response.status).toHaveBeenCalledWith(403);
    expect(response.json).toHaveBeenCalledWith({
      error:
        'Status akhir kunjungan tidak dapat dipilih dari formulir ini. Buka Detail Lead untuk mengunggah bukti visit atau menandai kunjungan gagal.',
    });
  });

  it('returns a clear message when a used specification cannot be deleted', () => {
    const response = {
      locals: {},
      status: jest.fn(),
      json: jest.fn(),
    };
    response.status.mockReturnValue(response);

    respondWithError(
      response as never,
      new Error(
        'Spesifikasi ini tidak dapat dihapus karena masih digunakan oleh tipe unit. Nonaktifkan spesifikasi jika tidak ingin digunakan lagi. (conflict)'
      )
    );

    expect(response.status).toHaveBeenCalledWith(409);
    expect(response.json).toHaveBeenCalledWith({
      error:
        'Spesifikasi ini tidak dapat dihapus karena masih digunakan oleh tipe unit. Nonaktifkan spesifikasi jika tidak ingin digunakan lagi.',
    });
  });

  it.each([
    ['Conflict: Unit berikut tidak dapat dihapus: A-01 (punya reservasi). Muat ulang halaman lalu coba lagi.', 409, 'Unit berikut tidak dapat dihapus: A-01 (punya reservasi). Muat ulang halaman lalu coba lagi.'],
    ['Conflict: Unit sudah tidak tersedia. Pilih unit lain.', 409, 'Unit sudah tidak tersedia. Pilih unit lain.'],
    ['Reservasi tidak ditemukan (not found).', 404, 'Reservasi tidak ditemukan.'],
    ['Tanggal kedaluwarsa harus di masa depan (invalid).', 400, 'Tanggal kedaluwarsa harus di masa depan.'],
    ['Harga dasar tidak boleh lebih rendah dari harga dasar resmi (A-01): minimal Rp 1.', 400, 'Harga dasar tidak boleh lebih rendah dari harga dasar resmi (A-01): minimal Rp 1.'],
    ['Deal unit status conflict', 409, 'Status unit Deal tidak sesuai dengan data unit. Muat ulang halaman, lalu periksa status unit di Availability.'],
    ['Lead label is used by 3 leads and cannot be deleted; deactivate it instead (conflict)', 409, 'Label masih dipakai 3 Lead sehingga tidak dapat dihapus. Nonaktifkan saja.'],
    ['Lead source "Instagram" already exists', 409, 'Source "Instagram" sudah ada. Gunakan nama lain.'],
    ['Units already have a pending adjustment (conflict): A-01, A-02', 409, 'Unit masih punya pengajuan perubahan harga yang menunggu persetujuan: A-01, A-02.'],
    ['Conflict: proyek sudah memiliki 2 pemasukan, hapus pemasukan terlebih dahulu', 409, 'Proyek sudah memiliki 2 pemasukan, hapus pemasukan terlebih dahulu.'],
    ['Tahapan masih berisi 4 data. Pindahkan data tersebut sebelum menghapus tahapan. (conflict)', 409, 'Tahapan masih berisi 4 data. Pindahkan data tersebut sebelum menghapus tahapan.'],
  ])('passes the user message through: %s', (message, status, error) => {
    const response = { locals: {}, status: jest.fn(), json: jest.fn() };
    response.status.mockReturnValue(response);
    respondWithError(response as never, new Error(message));
    expect(response.status).toHaveBeenCalledWith(status);
    expect(response.json).toHaveBeenCalledWith({ error });
  });
});
