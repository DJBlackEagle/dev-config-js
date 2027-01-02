import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

interface TsConfigJson {
  $schema?: string;
  extends?: string;
  compilerOptions?: Record<string, unknown>;
}

describe('TypeScript App Configuration Preset (app.json)', () => {
  it('should extend base.json, enable source maps, and disable declarations', () => {
    const filePath = path.join(import.meta.dirname, 'app.json');
    /** JSON.parse returns any; safe to assert to TsConfigJson structure for spec assertions. */
    const config = JSON.parse(readFileSync(filePath, 'utf8')) as TsConfigJson;

    expect(config.$schema).toBe('https://json.schemastore.org/tsconfig');
    expect(config.extends).toBe('./base.json');
    expect(config.compilerOptions).toMatchObject({
      types: ['node'],
      declaration: false,
      declarationMap: false,
      sourceMap: true,
      outDir: './dist',
    });
  });
});
