import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

describe('package metadata', () => {
  it('declares zod as a direct dependency because the runtime imports it', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

    expect(pkg.dependencies.zod).toBeTruthy();
  });

  it('guards package publishing and typechecks non-build TypeScript', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

    expect(pkg.scripts.prepack).toBe('npm run build');
    expect(pkg.scripts['typecheck:tests']).toBeTruthy();
    expect(pkg.scripts['typecheck:eval']).toBeTruthy();
  });
});
