import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import fs from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { detectVariant } from './workspace';

let root: string;
let cwd: string;

function writePkg(path: string, deps: Record<string, string>) {
  fs.outputJsonSync(join(root, path, 'package.json'), { dependencies: deps });
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'mk-variant-'));
  cwd = process.cwd();
  process.chdir(root);
});

afterEach(() => {
  process.chdir(cwd);
  rmSync(root, { recursive: true, force: true });
});

describe('detectVariant', () => {
  it('detects the Void kit, which has no turbo', async () => {
    writePkg('.', { 'vite-plus': '1.5.0' });
    writePkg('apps/web', { void: '1.3.0', '@void/react': '1.3.0' });

    await expect(detectVariant()).resolves.toBe('void-cloudflare');
  });

  it('recognizes Internal Tools without relying on the project name', async () => {
    writePkg('.', { 'vite-plus': 'catalog:' });
    fs.outputJsonSync(join(root, 'apps/web/package.json'), {
      dependencies: { '@kit/access': 'workspace:*' },
      devDependencies: { void: 'catalog:' },
    });

    await expect(detectVariant()).resolves.toBe('internal-tools');
  });

  it('still requires turbo for the other kits', async () => {
    writePkg('.', {});
    writePkg('apps/web', { 'drizzle-orm': '1.0.0' });

    await expect(detectVariant()).rejects.toThrow(/turbo/);
  });

  it('detects a Turbo kit as before', async () => {
    writePkg('.', { turbo: '2.0.0' });
    writePkg('apps/web', { 'drizzle-orm': '1.0.0' });

    await expect(detectVariant()).resolves.toBe('next-drizzle');
  });
});
