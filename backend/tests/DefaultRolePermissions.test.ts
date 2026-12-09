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
  it('defines 14 unique Cost Management permissions and two unique roles', () => {
    expect(COST_PERMISSIONS).toHaveLength(14);
    expect(new Set(COST_PERMISSIONS.map((p) => p.code)).size).toBe(14);
    expect(new Set(COST_PERMISSIONS.map((p) => p.id)).size).toBe(14);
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
