import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { isInstalled, PluginRegistry } from '../plugins-model';
import {
  fetchRegistryItem,
  installRegistryFiles,
} from './install-registry-files';

const root = process.cwd();
let dir: string;
const ui = 'packages/ui/package.json';
const css = 'apps/web/styles/globals.css';
const vite = 'apps/web/vite.config.ts';
const file = (path: string) => readFile(path, 'utf8');
const manifest = () => file(ui).then(JSON.parse);
const variant = 'void-cloudflare';
const install = (id: string) => installRegistryFiles(variant, id, 'test', 1);
const entry = (id: string) => './src/plugins/' + id + '/index.ts';
function item(id: string) {
  const deps = id === 'inbox' ? ['editor'] : [];
  const contents = {
    'package.json': JSON.stringify({
      name: '@kit/' + id,
      exports: { '.': './src/index.ts', './model': './src/model.ts' },
      dependencies: {
        '@kit/ui': 'workspace:*',
        ...Object.fromEntries(
          deps.map((dep) => ['@kit/' + dep, 'workspace:*'])
        ),
        library: '1.0.0',
      },
    }),
    'src/index.ts':
      id === 'inbox'
        ? "export * from '@kit/editor/model';"
        : "export * from '@kit/ui/button';",
    'src/model.ts': 'export const x = 1;',
    'README.md': 'Use @kit/' + id + '/model',
  };
  return {
    name: id,
    registryDependencies: deps,
    meta: {
      workspacePackage: {
        kits: { [variant]: [1] },
        uiExports: ['button'],
        optimizeDeps: { [variant]: ['library'] },
      },
    },
    files: Object.entries(contents).map(([path, content]) => ({
      target: 'packages/' + id + '/' + path,
      path,
      type: 'registry:file',
      content,
    })),
  };
}
describe('UI components in the host UI library', () => {
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'makerkit-ui-test-'));
    process.chdir(dir);
    vi.stubEnv('MAKERKIT_PLUGINS_REGISTRY_URL', '');
    vi.stubGlobal('fetch', async (url: string) =>
      Response.json(item(url.split('/').at(-1)!.split('.')[0]))
    );
    for (const path of ['packages/ui/src', 'apps/web/styles'])
      await mkdir(join(dir, path), { recursive: true });
    for (const [path, content] of Object.entries({
      [ui]: JSON.stringify({
        name: '@kit/ui',
        exports: {
          './calendar': './src/calendar.tsx',
          './button': './src/button.tsx',
        },
        dependencies: { other: 'catalog:' },
      }),
      'packages/ui/src/button.tsx': 'export {};',
      'apps/web/package.json': JSON.stringify({
        name: 'web',
        dependencies: { '@kit/ui': 'workspace:*' },
      }),
      'pnpm-workspace.yaml': 'packages:\n - packages/*',
      [css]: "@source '../../../packages/*/src/';",
      [vite]: "const compilerRuntime = ['react/compiler-runtime'];",
    }))
      await writeFile(join(dir, path), content);
  });
  afterEach(async () => {
    process.chdir(root);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    await rm(dir, { recursive: true, force: true });
  });
  it('installs nested public exports without replacing host controls or adding a package', async () => {
    const before = await file('apps/web/package.json');
    await install('calendar');
    const pkg = await manifest();
    expect(pkg.exports).toMatchObject({
      './calendar': './src/calendar.tsx',
      './plugins/calendar': entry('calendar'),
      './plugins/calendar/model': './src/plugins/calendar/model.ts',
    });
    expect(pkg.dependencies).toEqual({ other: 'catalog:', library: '1.0.0' });
    expect(await file('apps/web/package.json')).toBe(before);
    await expect(file('packages/calendar/package.json')).rejects.toMatchObject({
      code: 'ENOENT',
    });
    expect(await file('packages/ui/src/plugins/calendar/README.md')).toContain(
      '@kit/ui/plugins/calendar/model'
    );
    expect(await file(css)).toContain('packages/ui/src/plugins');
    expect(await file(vite)).toContain('@kit/ui > library');
    const plugin = (await PluginRegistry.load()).validatePlugin(
      'calendar',
      variant
    );
    expect(await isInstalled(plugin, variant)).toBe(true);
    const next = await fetchRegistryItem(variant, 'calendar', 'test', 1);
    expect(next.files.map((f) => f.target)).toEqual(
      ['index.ts', 'model.ts', 'README.md'].map(
        (path) => 'packages/ui/src/plugins/calendar/' + path
      )
    );
    for (const f of next.files) expect(await file(f.target)).toBe(f.content);
  });
  it('links sibling components through their subpath exports and deduplicates shared changes', async () => {
    await expect(install('inbox')).rejects.toThrow(/editor/);
    await install('editor');
    await install('inbox');
    expect(await file('packages/ui/src/plugins/inbox/index.ts')).toContain(
      '@kit/ui/plugins/editor/model'
    );
    expect((await manifest()).dependencies).toEqual({
      other: 'catalog:',
      library: '1.0.0',
    });
    expect((await file(vite)).match(/@kit\/ui > library/g)).toHaveLength(1);
    expect((await file(css)).match(/packages\/ui\/src\/plugins/g)).toHaveLength(
      1
    );
  });
  it('retains the original layout for an installed workspace', async () => {
    await mkdir('packages/kanban', { recursive: true });
    await writeFile(
      'packages/kanban/package.json',
      JSON.stringify({
        name: '@kit/kanban',
        exports: { '.': './src/index.ts' },
      })
    );
    const plugin = (await PluginRegistry.load()).validatePlugin(
      'kanban',
      variant
    );
    expect(await isInstalled(plugin, variant)).toBe(true);
    const next = await fetchRegistryItem(variant, 'kanban', 'test', 1);
    expect(next.files[0].target).toBe('packages/kanban/package.json');
  });
  it('refuses an occupied export before writing any files', async () => {
    const pkg = await manifest();
    pkg.exports['./plugins/calendar/model'] = './src/custom.ts';
    await writeFile(ui, JSON.stringify(pkg));
    await expect(install('calendar')).rejects.toThrow(/export/i);
    expect(await manifest()).toEqual(pkg);
    await expect(
      file('packages/ui/src/plugins/calendar/index.ts')
    ).rejects.toMatchObject({ code: 'ENOENT' });
  });
  it('rejects dependency conflicts and unsupported Vite configs before writing', async () => {
    const pkg = await manifest();
    pkg.dependencies.library = '2.0.0';
    await writeFile(ui, JSON.stringify(pkg));
    await expect(install('kanban')).rejects.toThrow(/Conflicting/);
    expect(await manifest()).toEqual(pkg);
    delete pkg.dependencies.library;
    await writeFile(ui, JSON.stringify(pkg));
    await writeFile(vite, 'export default {}');
    await expect(install('kanban')).rejects.toThrow(/optimizeDeps/);
    await expect(
      file('packages/ui/src/plugins/kanban/index.ts')
    ).rejects.toMatchObject({ code: 'ENOENT' });
    expect(await manifest()).toEqual(pkg);
  });

  it('does not propose removing another plugin on an update', async () => {
    await install('kanban');
    await install('calendar');
    const next = item('kanban');
    const pkg = JSON.parse(next.files[0].content);
    pkg.exports['./new'] = './src/model.ts';
    next.files[0].content = JSON.stringify(pkg);
    vi.stubGlobal('fetch', async () => Response.json(next));
    const update = await fetchRegistryItem(variant, 'kanban', 'test', 1);
    const shared = update.files.find((f) => f.target === ui)!;
    expect(shared.type).toBe('makerkit:shared');
    expect(JSON.parse(shared.content).exports).toMatchObject({
      './plugins/calendar': entry('calendar'),
      './plugins/kanban/new': './src/plugins/kanban/model.ts',
    });
    expect((await manifest()).exports['./plugins/kanban/new']).toBeUndefined();
  });

  it('refuses symlinked plugin roots', async () => {
    await symlink(join(dir, 'apps/web'), 'packages/ui/src/plugins');
    await expect(install('kanban')).rejects.toThrow(/symlink/i);
  });
});
