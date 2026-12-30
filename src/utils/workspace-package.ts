import fs from 'fs-extra';
import { z } from 'zod';

import type { RegistryItem } from './install-registry-files';

export class MissingWorkspaceDependencyError extends Error {}

export const requirements = z.strictObject({
  kits: z.record(z.string(), z.array(z.number().int().positive())),
  uiExports: z.array(z.string().regex(/^[a-z0-9-]+$/)).default([]),
  optimizeDeps: z.record(z.string(), z.array(z.string().min(1))).default({}),
});

const manifest = z.object({
  name: z.string().min(1),
  exports: z
    .object({ '.': z.string().startsWith('./src/') })
    .catchall(z.string()),
  dependencies: z.record(z.string(), z.string()).optional(),
  peerDependencies: z.record(z.string(), z.string()).optional(),
});

interface Options {
  pluginId: string;
  variant: string;
  majorVersion?: number;
  item: RegistryItem;
}

// The registry describes one source package. Validate every path before
// mapping UI components into the host package or writing separate packages.
export function readPackage(id: string, item: RegistryItem) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id) || item.name !== id) {
    throw new Error('Invalid workspace package id.');
  }

  const prefix = 'packages/' + id + '/';
  const files = new Map<string, string>();
  for (const { target, content } of item.files) {
    const path = target.slice(prefix.length);
    const valid =
      /^(package\.json|README\.md|src\/(?:[\w-]+\/)*[\w.-]+\.(?:tsx?|css|json))$/.test(
        path
      );
    if (
      !target.startsWith(prefix) ||
      !valid ||
      files.has(path) ||
      typeof content !== 'string' ||
      !content.trim()
    ) {
      throw new Error('Invalid workspace package target: ' + target);
    }
    files.set(path, content);
  }

  const pkg = manifest.parse(JSON.parse(files.get('package.json') ?? 'null'));
  if (!files.has(pkg.exports['.'].slice(2))) {
    throw new Error('Missing workspace package entry point.');
  }
  return pkg;
}

export async function checkWorkspacePackage({
  pluginId,
  variant,
  majorVersion,
  item,
}: Options) {
  const { kits, uiExports, optimizeDeps } = requirements.parse(
    item.meta?.workspacePackage
  );
  const pkg = readPackage(pluginId, item);
  if (!majorVersion || !kits[variant]?.includes(majorVersion)) {
    throw new Error(
      `Unsupported kit for ${pluginId}: ${variant} v${majorVersion}.`
    );
  }

  const web = await fs.readJson('apps/web/package.json');
  const deps = { ...web.devDependencies, ...web.dependencies };
  const workspace = await fs.readFile('pnpm-workspace.yaml', 'utf8');
  if (
    web.name !== 'web' ||
    !workspace.includes('packages/*') ||
    (await fs.lstat('packages')).isSymbolicLink()
  ) {
    throw new Error('Expected a web app and a packages/* workspace.');
  }
  for (const peer of Object.keys(pkg.peerDependencies ?? {})) {
    if (!deps[peer]) throw new Error(`Missing web peer dependency: ${peer}.`);
  }

  if (uiExports.length) {
    const ui = await fs.readJson('packages/ui/package.json');
    const stylesheet = variant.startsWith('tanstack-')
      ? 'apps/web/src/styles.css'
      : 'apps/web/styles/globals.css';
    const css = await fs.readFile(stylesheet, 'utf8');
    if (ui.name !== '@kit/ui' || !css.includes('packages/*/src/')) {
      throw new Error('Expected @kit/ui and workspace Tailwind sources.');
    }
    for (const key of uiExports) {
      const file = ui.exports?.['./' + key];
      if (
        typeof file !== 'string' ||
        !(await fs.pathExists('packages/ui/' + file))
      ) {
        throw new Error(`Missing required UI export: @kit/ui/${key}.`);
      }
    }
  }

  if (
    deps[pkg.name] ||
    (await fs.readdir('packages')).some(
      (name) => name.toLowerCase() === pluginId
    )
  ) {
    throw new Error(
      `Existing ${pkg.name} files or dependency. Review the partial install before retrying.`
    );
  }

  // A multi-plugin add runs in argument order. Check the actual packages
  // before creating a dependent package that pnpm would be unable to link.
  const siblings = z
    .array(z.string().regex(/^[a-z0-9][a-z0-9-]*$/))
    .parse(item.registryDependencies ?? []);
  const missing: string[] = [];
  for (const id of siblings) {
    const path = `packages/${id}/package.json`;
    const sibling = (await fs.pathExists(path))
      ? await fs.readJson(path)
      : null;
    if (sibling?.name !== '@kit/' + id || !sibling.exports?.['.']) {
      missing.push(id);
    }
  }
  if (missing.length) {
    throw new MissingWorkspaceDependencyError(
      `Missing workspace packages for ${pluginId}: ${missing.join(', ')}. ` +
        `Install dependencies first. See https://ui.makerkit.dev/docs/${pluginId}#with-makerkit`
    );
  }

  const optimized = optimizeDeps[variant];
  if (optimized?.length) {
    const vite = await fs.readFile('apps/web/vite.config.ts', 'utf8');
    const configured = optimized.every((dep) =>
      vite.includes(pkg.name + ' > ' + dep)
    );
    if (!configured && !/const (clientDeps|compilerRuntime) = \[/.test(vite)) {
      throw new Error(
        `Check the client and void_worker optimizeDeps lists before adding ${pkg.name}.`
      );
    }
  }
}
