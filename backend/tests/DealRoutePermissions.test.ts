import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Route Deal harus memasang permission yang tepat; tes ini menjaga wiring di src/index.ts.
const source = readFileSync(fileURLToPath(new URL('../src/index.ts', import.meta.url)), 'utf8');

function routeLine(method: string, path: string) {
  const line = source.split('\n').find((item) => item.includes(`app.${method}('${path}'`));
  if (!line) throw new Error(`Route ${method.toUpperCase()} ${path} not found`);
  return line;
}

describe('Deal route permissions', () => {
  it.each([
    ['get', '/api/deal/:id/history', 'deals.view'],
    ['get', '/api/deal/:id/payments', 'deals.view'],
    ['get', '/api/deal-lost-requests', 'deals.lost.view'],
    ['post', '/api/deal/:id/upload', 'deals.update'],
    ['get', '/api/deal/:id/lost-requests', 'deals.view'],
    ['post', '/api/deal/:id/payments', 'deals.update'],
    ['put', '/api/deal/:id/payments/:paymentId', 'deals.update'],
    ['delete', '/api/deal/:id/payments/:paymentId', 'deals.update'],
    ['post', '/api/deal/:id/payments/:paymentId/evidence', 'deals.update'],
    ['post', '/api/deal/:id/lost-requests', 'deals.update'],
    ['post', '/api/deal/:id/lost-requests/:requestId/approve', 'deals.approve'],
    ['post', '/api/deal/:id/lost-requests/:requestId/reject', 'deals.approve'],
    ['delete', '/api/deal/:id', 'deals.update'],
  ])('%s %s requires %s', (method, path, permission) => {
    expect(routeLine(method, path)).toContain(`requirePermission('${permission}')`);
  });

  it('limits permanent Deal deletion to owners', () => {
    expect(routeLine('delete', '/api/deal/:id')).toContain("requireRole('owner')");
  });

  it('checks permission before accepting payment evidence uploads', () => {
    const line = routeLine('post', '/api/deal/:id/payments/:paymentId/evidence');
    expect(line.indexOf('requirePermission')).toBeLessThan(line.indexOf('upload.single'));
  });
});
