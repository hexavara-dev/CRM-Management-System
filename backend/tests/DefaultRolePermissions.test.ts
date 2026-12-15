import {
  ALL_PERMISSIONS,
  COST_PERMISSION_CODES,
  COST_PERMISSIONS,
  COST_ROLES,
  DEFAULT_ROLE_PERMISSIONS,
  isCostOnlyRole,
} from '../src/usecases/auth/defaultRolePermissions.js';

const list = (role: string) => {
  const value = DEFAULT_ROLE_PERMISSIONS[role];
  if (!value || value === ALL_PERMISSIONS) throw new Error(`${role} is not a list`);
  return value;
};

describe('default role permissions', () => {
  it('defines 16 unique Cost Management permissions and two unique roles', () => {
    expect(COST_PERMISSIONS).toHaveLength(16);
    expect(new Set(COST_PERMISSIONS.map((p) => p.code)).size).toBe(16);
    expect(new Set(COST_PERMISSIONS.map((p) => p.id)).size).toBe(16);
    expect(COST_PERMISSION_CODES.every((code) => code.startsWith('cost.'))).toBe(true);
    expect(COST_ROLES.map((r) => r.code)).toEqual(['project_manager', 'mandor']);
  });

  it('keeps Sales away from Cost Management and the admin roles on everything', () => {
    expect(list('member').some((code) => code.startsWith('cost.'))).toBe(false);
    expect(DEFAULT_ROLE_PERMISSIONS.owner).toBe(ALL_PERMISSIONS);
    expect(DEFAULT_ROLE_PERMISSIONS.super_admin).toBe(ALL_PERMISSIONS);
  });

  it('gives the project manager every Cost Management permission and nothing from the CRM', () => {
    expect([...list('project_manager')].sort()).toEqual([...COST_PERMISSION_CODES].sort());
  });

  it('limits the mandor to viewing and recording work', () => {
    const mandor = list('mandor');
    expect(mandor.every((code) => COST_PERMISSION_CODES.includes(code))).toBe(true);
    expect(mandor).not.toContain('cost.out.approve');
    expect(mandor.some((code) => code.endsWith('.manage'))).toBe(false);
    expect(mandor).toEqual(expect.arrayContaining(['cost.out.create', 'cost.progress.create']));
  });

  it('recognizes only the Cost Management roles as cost-only', () => {
    expect(isCostOnlyRole('project_manager')).toBe(true);
    expect(isCostOnlyRole('mandor')).toBe(true);
    for (const role of ['owner', 'member', 'super_admin', undefined, 1]) expect(isCostOnlyRole(role)).toBe(false);
  });
});

describe('createDefaultRolePermissions', () => {
  it('grants each role its default permissions in the new company', async () => {
    const { createDefaultRolePermissions } = await import('../src/usecases/auth/tenantDefaults.js');
    const { jest } = await import('@jest/globals');
    const permissions = [
      { id: 'p-lead', code: 'leads.view' },
      { id: 'p-cost-view', code: 'cost.projects.view' },
      { id: 'p-cost-approve', code: 'cost.out.approve' },
    ];
    const createMany = jest.fn<(args: any) => Promise<unknown>>().mockResolvedValue({});
    const tx = {
      role: {
        findMany: jest.fn<() => Promise<unknown>>().mockResolvedValue([
          { id: 'r-owner', code: 'owner' },
          { id: 'r-member', code: 'member' },
          { id: 'r-mandor', code: 'mandor' },
        ]),
      },
      permission: { findMany: jest.fn<() => Promise<unknown>>().mockResolvedValue(permissions) },
      rolePermission: { createMany },
    };
    await createDefaultRolePermissions(tx as never, 'c-new');
    const { data, skipDuplicates } = createMany.mock.calls[0]![0];
    const granted = (roleId: string) => data.filter((row: any) => row.roleId === roleId).map((row: any) => row.permissionId).sort();
    expect(skipDuplicates).toBe(true);
    expect(data.every((row: any) => row.companyId === 'c-new')).toBe(true);
    expect(granted('r-owner')).toEqual(['p-cost-approve', 'p-cost-view', 'p-lead']);
    expect(granted('r-member')).toEqual(['p-lead']);
    expect(granted('r-mandor')).toEqual(['p-cost-view']);
  });
});

describe('menu permissions', () => {
  it('gives each default role the menu permissions whose source permission it already has', async () => {
    const { MENU_PERMISSION_SOURCES } = await import('../src/usecases/auth/defaultRolePermissions.js');
    for (const role of ['member', 'project_manager', 'mandor']) {
      const granted = list(role);
      for (const [code, source] of Object.entries(MENU_PERMISSION_SOURCES)) {
        expect([role, code, granted.includes(code)]).toEqual([role, code, granted.includes(source)]);
      }
      expect(granted).not.toContain('dashboard.view');
    }
  });
});
