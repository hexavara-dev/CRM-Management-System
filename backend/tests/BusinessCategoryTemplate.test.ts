import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MANAGED_COMPANY } from '../src/usecases/admin/SuperAdminUseCase.js';

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');

describe('company template kategori bisnis', () => {
  it('tidak termasuk company yang dikelola (daftar company, filter user, detail/edit)', () => {
    expect(MANAGED_COMPANY).toMatchObject({ isTemplate: false });
  });

  it('tidak bisa dipilih di Role & Permission per company', () => {
    const middleware = read('../src/presentation/middlewares/AuthMiddleware.ts');
    const managed = middleware.slice(middleware.indexOf('export const requireManagedCompany'), middleware.indexOf('export const requireRole'));
    expect(managed).toContain('isTemplate: false');
  });

  it('tidak bisa dibuka lewat Buka Company (act-as), hanya lewat Atur Template', () => {
    const middleware = read('../src/presentation/middlewares/AuthMiddleware.ts');
    const actAs = middleware.slice(middleware.indexOf('cookieValue(ACT_AS_COOKIE)'), middleware.indexOf('actingAs: company.id'));
    expect(actAs).toContain('isTemplate: false');
  });

  it('migrasi hanya menambah tabel & kolom, dengan FK yang benar', () => {
    const sql = read('../prisma/migrations/20261216090000_add_business_categories/migration.sql');
    // Aturan FK (ON DELETE/ON UPDATE) bukan perintah yang mengubah data.
    const statements = sql.replace(/ON (DELETE|UPDATE) (SET NULL|CASCADE)/g, '');
    expect(statements).not.toMatch(/\b(DROP|DELETE|UPDATE|TRUNCATE)\b/);
    expect(sql).toContain('ADD COLUMN `is_template` BOOLEAN NOT NULL DEFAULT false');
    expect(sql).toMatch(/company_business_category_id_fkey[^;]+ON DELETE SET NULL/);
    expect(sql).toMatch(/business_category_template_company_id_fkey[^;]+ON DELETE CASCADE/);
    expect(sql).toContain('COLLATE utf8mb4_unicode_ci');
  });
});
