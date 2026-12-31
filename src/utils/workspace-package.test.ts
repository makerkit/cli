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
  const registryDependencies = id === 'inbox' ? ['editor'] : [];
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
      registryDependencies,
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
        dependencies: {
          '@kit/ui': 'workspace:*',
          react: 'catalog:',
          'react-dom': 'catalog:',
        },
      })
      .mockResolvedValueOnce({ name: '@kit/ui', exports: ui });
    vi.mocked(fs.readFile)
      .mockResolvedValueOnce('packages/*')
      .mockResolvedValueOnce('packages/*/src/');
    vi.mocked(fs.readdir).mockResolvedValue([]);

    vi.mocked(fs.pathExists).mockImplementation(
      async (path) => !String(path).endsWith('/package.json')
    );
    vi.mocked(fs.lstat).mockImplementation(async (path) => {
      if (String(path).startsWith('packages/ui/src/plugins/'))
        throw Object.assign(new Error(), { code: 'ENOENT' });
      return { isSymbolicLink: () => false } as Awaited<
        ReturnType<typeof fs.lstat>
      >;
    });
    registry('board', requirements);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('bundles the public UI catalog for all eight web kits', async () => {
    const registry = await PluginRegistry.load();
    const ids = [
      'kanban',
      'data-table',
      'filters',
      'entity-picker',
      'properties',
      'editor',
      'inbox',
      'file-manager',
      'logic-engine',
      'integration-center',
      'document-builder',
      'global-search',
      'agentic',
      'approvals',
      'custom-dashboard',
      'money-input',
      'timeline',
      'importer',
      'calendar',
      'metrics',
      'notification-center',
      'workflow-builder',
      'forms',
      'form-review',
    ];
    const variants = [
      'internal-tools',
      'next-drizzle',
      'next-prisma',
      'next-supabase',
      'tanstack-drizzle',
      'tanstack-prisma',
      'tanstack-supabase',
      'void-cloudflare',
    ] as const;
    expect(registry.getPluginById('form-builder')).toBeUndefined();
    expect(registry.getPluginById('form-studio')).toBeUndefined();
    for (const id of ids) {
      const plugin = registry.validatePlugin(id, 'next-supabase');
      expect(plugin.id).toBe(id);
      expect(Object.keys(plugin.variants).sort()).toEqual(variants);
      for (const variant of variants) {
        expect(plugin.variants[variant]).toEqual({
          path: 'packages/ui/src/plugins/' + id,
          envVars: [],
        });
      }
    }
  });

  it('checks the Next.js Prisma v2 stylesheet', async () => {
    registry('kanban', { ...requirements, kits: { 'next-prisma': [2] } });
    await installRegistryFiles('next-prisma', 'kanban', 'test', 2);
    expect(fs.readFile).toHaveBeenCalledWith(
      'apps/web/styles/globals.css',
      'utf8'
    );
    expect(fs.writeFile).toHaveBeenCalledTimes(3);
  });

  it.each(['tanstack-supabase', 'tanstack-drizzle', 'tanstack-prisma'])(
    'checks the TanStack stylesheet before installing Kanban on %s',
    async (variant) => {
      registry('kanban', { ...requirements, kits: { [variant]: [1] } });
      await installRegistryFiles(variant, 'kanban', 'test', 1);

      expect(fs.readFile).toHaveBeenCalledWith(
        'apps/web/src/styles.css',
        'utf8'
      );
      expect(fs.writeFile).toHaveBeenCalledWith(
        expect.stringContaining('packages/ui/src/plugins/kanban/index.ts'),
        'fixture',
        { flag: 'wx' }
      );
    }
  );

  it('checks sibling packages before writing Inbox', async () => {
    registry('inbox', requirements);
    vi.mocked(fs.readJson).mockResolvedValueOnce({
      name: '@kit/other',
      exports: { '.': './src/index.ts' },
    });
    await expect(
      installRegistryFiles('next-supabase', 'inbox', 'test', 4)
    ).rejects.toThrow('Missing UI component for inbox: editor');
    expect(fs.writeFile).not.toHaveBeenCalled();
  });

  it('accepts Inbox after Editor is installed', async () => {
    registry('inbox', requirements);
    vi.mocked(fs.readJson).mockResolvedValueOnce({
      name: '@kit/ui',
      exports: { './plugins/editor': './src/plugins/editor/index.ts' },
    });
    await installRegistryFiles('next-supabase', 'inbox', 'test', 4);
    expect(fs.writeFile).toHaveBeenCalledWith(
      expect.stringContaining('packages/ui/src/plugins/inbox/index.ts'),
      'fixture',
      { flag: 'wx' }
    );
  });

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
