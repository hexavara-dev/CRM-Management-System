import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Setiap menu punya permission sendiri; tes ini menjaga wiring route di src/index.ts.
const source = readFileSync(fileURLToPath(new URL('../src/index.ts', import.meta.url)), 'utf8');

function routeLine(method: string, path: string) {
  const line = source.split('\n').find((item) => item.includes(`app.${method}('${path}'`));
  if (!line) throw new Error(`Route ${method.toUpperCase()} ${path} not found`);
  return line;
}

describe('menu route permissions', () => {
  it.each([
    ['get', '/api/statistics', 'dashboard.view'],
    ['get', '/api/roles', 'roles.view'],
    ['put', '/api/roles/:roleId', 'roles.manage'],
    ['get', '/api/access-control/users', 'access-control.view'],
    ['put', '/api/access-control/users/:userId', 'access-control.manage'],
    ['post', '/api/auth/register', 'users.create'],
    ['delete', '/api/user/:id', 'users.delete'],
    ['get', '/api/leads/archive', 'leads.archive.view'],
    ['post', '/api/leads/:id/reactivate', 'leads.archive.manage'],
    ['patch', '/api/leads/:id/archive-category', 'leads.archive.manage'],
    ['post', '/api/leads/archive/bulk-reactivate', 'leads.archive.manage'],
    ['patch', '/api/leads/archive/bulk-category', 'leads.archive.manage'],
    ['get', '/api/deal-lost-requests', 'deals.lost.view'],
    ['get', '/api/unit-prices', 'pricing.view'],
    ['get', '/api/unit-price-adjustments', 'pricing.view'],
    ['post', '/api/unit-prices/bulk-adjustments', 'pricing.manage'],
    ['post', '/api/unit-price-adjustments/:id/approve', 'pricing.manage'],
    ['post', '/api/lead-labels', 'crm-config.labels.manage'],
    ['delete', '/api/lead-sources/:id', 'crm-config.lead-sources.manage'],
    ['put', '/api/lead-campaigns/:id', 'crm-config.lead-sources.manage'],
    ['post', '/api/lead-activity-types', 'crm-config.lead-activities.manage'],
    ['put', '/api/lead-form-templates/:id', 'crm-config.form-templates.manage'],
  ])('%s %s requires %s', (method, path, permission) => {
    expect(routeLine(method, path)).toContain(`requirePermission('${permission}')`);
  });

  it.each([
    ['post', '/api/pipeline-stages'],
    ['put', '/api/pipeline-stages/reorder'],
    ['put', '/api/pipeline-stages/:id'],
    ['delete', '/api/pipeline-stages/:id'],
  ])('%s %s checks the lead/deal pipeline permission', (method, path) => {
    expect(routeLine(method, path)).toContain("requirePipelinePermission('manage')");
  });

  it('keeps configuration lookups readable for every authenticated user', () => {
    for (const path of ['/api/lead-labels', '/api/lead-sources', '/api/pipeline-stages', '/api/lead-activity-types']) {
      expect(routeLine('get', path)).not.toContain('requirePermission');
    }
  });

  it('guards Visit Schedule with viewings permissions', () => {
    expect(source).toMatch(/modelName === 'viewing' \? requirePermission\('viewings\.view'\)/);
    expect(source).toMatch(/modelName === 'viewing'\s*\?\s*requirePermission\('viewings\.manage'\)/);
  });

  it('protects every Super Admin company route with requireSuperAdmin and requireManagedCompany', () => {
    expect(source).toContain('const adminCompany = [authMiddleware, requireSuperAdmin, requireManagedCompany] as const;');
    const lines = source.split('\n').filter((line) => line.includes("'/api/admin/companies/:companyId/roles") || line.includes("'/api/admin/companies/:companyId/access-control"));
    expect(lines.length).toBe(8);
    for (const line of lines) expect(line).toContain('...adminCompany');
  });
});
