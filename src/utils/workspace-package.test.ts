import { PluginRegistry } from '@/src/plugins-model';
import fs from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { installRegistryFiles } from './install-registry-files';

vi.mock('fs-extra', () => ({
  default: {
    readJson: vi.fn(),
    readFile: vi.fn(),
    readdir: vi.fn(),
    lstat: vi.fn(),
    pathExists: vi.fn(),
    ensureDir: vi.fn(),
    writeFile: vi.fn(),
  },
}));

const exportsMap = () => ({
  './button': './button.tsx',
  './dialog': './dialog.tsx',
  './select': './select.tsx',
});

const requirements = {
  kits: { 'next-supabase': [4], 'next-drizzle': [2], 'void-cloudflare': [1] },
  uiExports: ['button', 'dialog', 'select'],
};

function registry(id: string, policy: unknown, ...paths: string[]) {
  const pkg = {
    name: '@kit/' + id,
    exports: { '.': './src/index.ts' },
    peerDependencies: { react: '^19' },
  };
  const files = ['package.json', 'src/index.ts', ...paths].map((path) => ({
    target: 'packages/' + id + '/' + path,
    content: path === 'package.json' ? JSON.stringify(pkg) : 'fixture',
  }));
  vi.stubGlobal('fetch', async () =>
    Response.json({
      name: id,
      files,
      meta: { workspacePackage: policy },
    })
  );
}

describe('workspace package installation', () => {
  let ui: Record<string, string>;
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('MAKERKIT_PLUGINS_REGISTRY_URL', '');
    ui = exportsMap();
    vi.mocked(fs.readJson)
      .mockResolvedValueOnce({
        name: 'web',
        dependencies: { react: 'catalog:', 'react-dom': 'catalog:' },
      })
      .mockResolvedValueOnce({ name: '@kit/ui', exports: ui });
    vi.mocked(fs.readFile)
      .mockResolvedValueOnce('packages/*')
      .mockResolvedValueOnce('packages/*/src/');
    vi.mocked(fs.readdir).mockResolvedValue([]);
    vi.mocked(fs.lstat).mockResolvedValue({
      isSymbolicLink: () => false,
    } as Awaited<ReturnType<typeof fs.lstat>>);
    vi.mocked(fs.pathExists).mockResolvedValue(true);
    registry('board', requirements);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('bundles the supported variants and keeps the editable package path', async () => {
    const registry = await PluginRegistry.load();
    const plugin = registry.validatePlugin('kanban', 'next-supabase');
    expect(Object.keys(plugin.variants).sort()).toEqual([
      'internal-tools',
      'next-drizzle',
      'next-supabase',
      'tanstack-drizzle',
      'tanstack-prisma',
      'tanstack-supabase',
      'void-cloudflare',
    ]);
    for (const config of Object.values(plugin.variants)) {
      expect(config.path).toBe('packages/kanban');
    }
  });

  it.each(['tanstack-supabase', 'tanstack-drizzle', 'tanstack-prisma'])(
    'checks the TanStack stylesheet before installing Kanban on %s',
    async (variant) => {
      registry('kanban', { ...requirements, kits: { [variant]: [1] } });
      await installRegistryFiles(variant, 'kanban', 'test', 1);

      expect(fs.readFile).toHaveBeenCalledWith('apps/web/src/styles.css', 'utf8');
      expect(fs.writeFile).toHaveBeenCalledWith(
        expect.stringContaining('packages/kanban/src/index.ts'),
        'fixture',
        { flag: 'wx' }
      );
    }
  );

  it('uses exclusive writes for fresh workspace package files', async () => {
    await installRegistryFiles('next-supabase', 'board', 'test', 4);
    expect(fs.writeFile).toHaveBeenCalledTimes(2);
    expect(fs.writeFile).toHaveBeenCalledWith(
      expect.stringContaining('packages/board/src/index.ts'),
      'fixture',
      { flag: 'wx' }
    );
  });

  it.each(Object.keys(exportsMap()))(
    'requires %s before writing',
    async (name) => {
      delete ui[name];
      await expect(
        installRegistryFiles('next-drizzle', 'board', 'test', 2)
      ).rejects.toThrow(/Missing required UI export/);
      expect(fs.writeFile).not.toHaveBeenCalled();
    }
  );

  it.each(['src/index.ts', '../another-package/index.ts'])(
    'rejects invalid target %s before writing',
    async (path) => {
      registry('board', requirements, path);
      await expect(
        installRegistryFiles('next-supabase', 'board', 'test', 4)
      ).rejects.toThrow(/Invalid workspace package/);
      expect(fs.writeFile).not.toHaveBeenCalled();
    }
  );

  it('leaves an existing package alone', async () => {
    vi.mocked(fs.readdir).mockResolvedValueOnce(['board']);
    await expect(
      installRegistryFiles('next-supabase', 'board', 'test', 4)
    ).rejects.toThrow(/partial install/);
    expect(fs.writeFile).not.toHaveBeenCalled();
  });

  it('accepts an independent package with a different kit, exports and nested files', async () => {
    ui['./calendar'] = './calendar.tsx';
    delete ui['./button'];
    registry(
      'planner',
      { kits: { 'tanstack-prisma': [9] }, uiExports: ['calendar'] },
      'src/views/month.tsx'
    );
    await installRegistryFiles('tanstack-prisma', 'planner', 'test', 9);
    expect(fs.writeFile).toHaveBeenCalledWith(
      expect.stringContaining('packages/planner/src/views/month.tsx'),
      'fixture',
      { flag: 'wx' }
    );
  });

  it('keeps legacy writes when no workspace metadata is present', async () => {
    registry('legacy', undefined);
    await installRegistryFiles('legacy-kit', 'legacy', 'test');
    expect(fs.readJson).not.toHaveBeenCalled();
    expect(fs.writeFile).toHaveBeenCalledWith(
      expect.stringContaining('legacy/src/index.ts'),
      'fixture'
    );
  });

  it('rejects malformed requirements instead of falling back to legacy writes', async () => {
    registry('board', { kits: 'all' });
    await expect(
      installRegistryFiles('next-supabase', 'board', 'test', 4)
    ).rejects.toThrow();
    expect(fs.writeFile).not.toHaveBeenCalled();
  });

  it('rejects a kit major outside the declared set', async () => {
    await expect(
      installRegistryFiles('next-supabase', 'board', 'test', 3)
    ).rejects.toThrow(/Unsupported kit/);
    expect(fs.writeFile).not.toHaveBeenCalled();
  });
});
