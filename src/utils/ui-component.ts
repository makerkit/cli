import { execa } from 'execa';
import fs from 'fs-extra';
import { intersects, validRange } from 'semver';

import { uiPlugins } from '../ui-plugins';
import type { RegistryFile, RegistryItem } from './install-registry-files';
import {
  MissingWorkspaceDependencyError,
  readPackage,
  requirements,
} from './workspace-package';

const uiPath = 'packages/ui/package.json';
const root = 'packages/ui/src/plugins';
const vitePath = 'apps/web/vite.config.ts';

export async function installUiDependencies() {
  await execa('pnpm', ['install', '--no-frozen-lockfile'], {
    timeout: 15 * 60 * 1000,
  });
}

export function isUiComponent(id: string) {
  return Object.hasOwn(uiPlugins, id);
}

export async function installedUiComponent(id: string) {
  const path = root + '/' + id;
  if (!(await fs.pathExists(path))) return false;
  const ui = await fs.readJson(uiPath);
  const target = ui.exports?.['./plugins/' + id];
  return (
    ui.name === '@kit/ui' &&
    typeof target === 'string' &&
    target.startsWith('./src/plugins/' + id + '/') &&
    (await fs.pathExists('packages/ui/' + target))
  );
}

async function checkPath(path: string) {
  const stat = await fs.lstat(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  if (stat?.isSymbolicLink()) throw new Error('Refusing a symlink at ' + path);
  return stat;
}

function pluginImports(content: string) {
  return content
    .replace(/@kit\/([a-z0-9-]+)\b/g, (name, id: string) =>
      isUiComponent(id) ? '@kit/ui/plugins/' + id : name
    )
    .replace(/\bpackages\/([a-z0-9-]+)\b(?:\/src\b)?/g, (name, id: string) =>
      isUiComponent(id) ? root + '/' + id : name
    );
}

function optimize(source: string, deps: string[]) {
  const missing = [
    ...new Set(
      deps.map((dep) => '@kit/ui > ' + dep.replace(/^@kit\/ui > /, ''))
    ),
  ].filter(
    (dep) =>
      !source.includes("'" + dep + "'") && !source.includes('"' + dep + '"')
  );
  if (!missing.length) return source;
  const list = /const (clientDeps|compilerRuntime) = \[([^\]]*)\]/;
  if (!list.test(source) || missing.some((dep) => !/^[\w@./ >-]+$/.test(dep)))
    throw new Error('Check client and void_worker optimizeDeps in ' + vitePath);
  return source.replace(list, (_, name: string, body: string) => {
    const tail = body.trim();
    return (
      'const ' +
      name +
      ' = [\n' +
      missing.map((dep) => "  '" + dep + "',").join('\n') +
      '\n' +
      (tail ? '  ' + tail + (tail.endsWith(',') ? '' : ',') + '\n' : '') +
      ']'
    );
  });
}

// The registry remains compatible with older CLIs. Only the component owns
// source files. Shared config is always computed from the current checkout.
export async function planUiComponent(
  item: RegistryItem,
  id: string,
  variant: string,
  major: number | undefined,
  adding: boolean
): Promise<RegistryItem> {
  const pkg = readPackage(id, item);
  const policy = requirements.parse(item.meta?.workspacePackage);
  if (
    pkg.name !== '@kit/' + id ||
    !major ||
    !policy.kits[variant]?.includes(major)
  )
    throw new Error('Unsupported kit or component for ' + id + '.');
  const dir = root + '/' + id;
  for (const path of [
    'packages',
    'packages/ui',
    uiPath,
    'packages/ui/src',
    root,
    dir,
  ]) {
    if ((await checkPath(path)) && adding && path === dir)
      throw new Error(
        'Existing component files in ' +
          dir +
          '. Review the partial install before retrying.'
      );
  }
  const web = await fs.readJson('apps/web/package.json');
  const ui = await fs.readJson(uiPath);
  const webDeps = { ...web.devDependencies, ...web.dependencies };
  if (
    ui.name !== '@kit/ui' ||
    !ui.exports ||
    web.name !== 'web' ||
    !webDeps['@kit/ui'] ||
    webDeps[pkg.name] ||
    !(await fs.readFile('pnpm-workspace.yaml', 'utf8')).includes('packages/*')
  )
    throw new Error(
      'Expected a web app using the @kit/ui workspace and no previous ' +
        pkg.name +
        ' install.'
    );
  for (const peer of Object.keys(pkg.peerDependencies ?? {})) {
    if (!webDeps[peer])
      throw new Error('Missing web peer dependency: ' + peer + '.');
  }
  for (const key of policy.uiExports) {
    const file = ui.exports['./' + key];
    if (
      typeof file !== 'string' ||
      !(await fs.pathExists('packages/ui/' + file))
    )
      throw new Error('Missing required UI export: @kit/ui/' + key + '.');
  }
  const siblings = new Set(item.registryDependencies ?? []);
  for (const name of Object.keys(pkg.dependencies ?? {})) {
    if (name.startsWith('@kit/') && name !== '@kit/ui')
      siblings.add(name.slice(5));
  }
  for (const sibling of siblings) {
    if (!isUiComponent(sibling) || !(await installedUiComponent(sibling))) {
      throw new MissingWorkspaceDependencyError(
        'Missing UI component for ' +
          id +
          ': ' +
          sibling +
          '. Install it in @kit/ui first.'
      );
    }
  }
  const files: RegistryFile[] = [];
  const seen = new Set<string>();
  for (const file of item.files) {
    const path = file.target.slice(('packages/' + id + '/').length);
    if (path === 'package.json') continue;
    const target = dir + '/' + path.replace(/^src\//, '');
    if (seen.has(target.toLowerCase()))
      throw new Error('Duplicate UI component file: ' + target);
    seen.add(target.toLowerCase());
    if (!adding) {
      let current = dir;
      for (const part of target.slice(dir.length + 1).split('/')) {
        current += '/' + part;
        await checkPath(current);
      }
    }
    let content = pluginImports(file.content);
    if (
      (variant === 'void-cloudflare' || variant === 'internal-tools') &&
      /\.tsx?$/.test(target)
    ) {
      content = content.replace(
        /^((?:\s*\/\/[^\n]*\n)*\s*)['"]use client['"];?[ \t]*(?:\r?\n|$)/,
        '$1'
      );
    }
    files.push({ type: 'registry:file', path: target, target, content });
  }
  function edit(target: string, content: string) {
    files.push({ path: target, target, content, type: 'makerkit:shared' });
  }
  const before = JSON.stringify(ui);
  for (const [key, value] of Object.entries(pkg.exports)) {
    if (
      !/^(?:\.|\.\/[\w-]+(?:\/[\w-]+)*)$/.test(key) ||
      !value.startsWith('./src/') ||
      !item.files.some(
        (f) => f.target === 'packages/' + id + '/' + value.slice(2)
      )
    )
      throw new Error('Invalid component export: ' + key);
    const subpath = './plugins/' + id + key.slice(1);
    const target = './src/plugins/' + id + '/' + value.slice(6);
    if (
      Object.hasOwn(ui.exports, subpath) &&
      (adding || ui.exports[subpath] !== target)
    )
      throw new Error('Existing UI export: ' + subpath);
    ui.exports[subpath] = target;
  }
  ui.dependencies ??= {};
  for (const [name, version] of Object.entries(pkg.dependencies ?? {})) {
    if (name.startsWith('@kit/')) continue;
    const current = ui.dependencies[name] ?? ui.devDependencies?.[name];
    if (current) {
      if (
        current !== version &&
        validRange(current) &&
        validRange(version) &&
        !intersects(current, version)
      )
        throw new Error('Conflicting @kit/ui dependency: ' + name + '.');
      continue;
    }
    ui.dependencies[name] = version;
  }
  if (before !== JSON.stringify(ui)) {
    ui.dependencies = Object.fromEntries(
      Object.entries(ui.dependencies).sort(([a], [b]) =>
        a.localeCompare(b, 'en')
      )
    );
    edit(uiPath, JSON.stringify(ui, null, 2) + '\n');
  }
  const css = variant.startsWith('tanstack-')
    ? 'apps/web/src/styles.css'
    : 'apps/web/styles/globals.css';
  for (const path of [
    'apps',
    'apps/web',
    css.slice(0, css.lastIndexOf('/')),
    css,
  ])
    await checkPath(path);
  const styles = await fs.readFile(css, 'utf8');
  if (
    !styles.includes('packages/*/src/') &&
    !styles.includes('packages/ui/src')
  )
    throw new Error('Expected a Tailwind source for @kit/ui.');
  const source = "@source '../../../packages/ui/src/plugins';";
  if (!styles.includes(source))
    edit(css, styles.trimEnd() + '\n' + source + '\n');
  const optimized = policy.optimizeDeps[variant];
  if (optimized?.length) {
    await checkPath(vitePath);
    const config = await fs.readFile(vitePath, 'utf8');
    const changed = optimize(config, optimized);
    if (changed !== config) edit(vitePath, changed);
  }
  return { ...item, files, uiComponent: true };
}
