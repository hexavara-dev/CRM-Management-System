import { jest } from '@jest/globals';
import { AccessControlUseCase } from '../src/usecases/access-control/AccessControlUseCase.js';

const fn = () => jest.fn<(...args: any[]) => Promise<any>>();

function accessPrisma(role: string) {
  return {
    user: { findFirst: fn().mockResolvedValue({ id: 'user-1', name: 'A', email: 'a@x.id', role, isActive: true }) },
    permission: { findMany: fn().mockResolvedValue([{ id: 'p1', code: 'leads.view' }]) },
    role: { findUnique: fn().mockResolvedValue({ id: 'role-1', code: role, name: role }) },
    rolePermission: { findMany: fn().mockResolvedValue([{ permissionId: 'p1' }]) },
    userPermission: { findMany: fn().mockResolvedValue([]), deleteMany: fn().mockResolvedValue({ count: 2 }), upsert: fn() },
    $transaction: fn().mockImplementation(async (callback: any) => callback({ userPermission: { deleteMany: fn(), upsert: fn() } })),
  };
}

describe('Access Control: kembali ke role', () => {
  it('reset override menghapus semua override user di company itu saja', async () => {
    const prisma = accessPrisma('member');
    const useCase = new AccessControlUseCase(prisma as never);
    const result = await useCase.resetUserAccess('c1', 'user-1');
    expect(prisma.user.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ id: 'user-1', tenantId: 'c1' }) }));
    expect(prisma.userPermission.deleteMany).toHaveBeenCalledWith({ where: { companyId: 'c1', userId: 'user-1' } });
    expect(result.effectivePermissionIds).toEqual(['p1']);
  });

  it('Admin Perusahaan boleh mengatur akses akun Admin Perusahaan', async () => {
    const prisma = accessPrisma('owner');
    const useCase = new AccessControlUseCase(prisma as never);
    await useCase.updateUserAccess('c1', 'user-1', []);
    expect(prisma.$transaction).toHaveBeenCalled();
  });
});
