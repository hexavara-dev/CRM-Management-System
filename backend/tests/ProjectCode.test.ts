import { projectCodeFromName } from '../src/usecases/product/projectCode.js';

describe('projectCodeFromName', () => {
  it('creates a lowercase dash-separated code from a display name', () => {
    expect(projectCodeFromName('  Griya Rejo Asri  ')).toBe('griya-rejo-asri');
  });

  it('removes URL-unsafe punctuation and normalizes accented characters', () => {
    expect(projectCodeFromName('Résidence: Blok A/1')).toBe('residence-blok-a-1');
  });
});
