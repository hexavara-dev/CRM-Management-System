import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Perubahan data konfigurasi CRM harus memakai settings.manage; tes ini menjaga wiring di src/index.ts.
const source = readFileSync(fileURLToPath(new URL('../src/index.ts', import.meta.url)), 'utf8');

function routeLine(snippet: string) {
  const line = source.split('\n').find((item) => item.includes(snippet));
  if (!line) throw new Error(`Route ${snippet} not found`);
  return line;
}

describe('CRM settings route permissions', () => {
  it.each([
    "app.post('/api/financing-banks'",
    "app.put('/api/financing-banks/:id'",
    "app.delete('/api/financing-banks/:id'",
    'app.put(`/api/${routeName}/reorder`',
  ])('%s requires settings.manage', (snippet) => {
    expect(routeLine(snippet)).toContain("requirePermission('settings.manage')");
  });

  it('keeps financing bank reads open to authenticated users', () => {
    expect(routeLine("app.get('/api/financing-banks'")).not.toContain('requirePermission');
  });

  it('guards generic writes for configuration models', () => {
    expect(source).toContain("const SETTINGS_MODELS = ['stage', 'status', 'source', 'location'];");
    expect(source).toMatch(/SETTINGS_MODELS\.includes\(modelName\)\s*\?\s*requirePermission\('settings\.manage'\)/);
    for (const kind of ['create', 'update', 'delete']) {
      expect(source).toMatch(new RegExp(`const ${kind}Permission = .*: settingsPermission;`));
    }
  });
});
