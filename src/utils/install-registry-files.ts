import { dirname, join } from 'path';
import fs from 'fs-extra';

import { checkWorkspacePackage } from './workspace-package';

export interface RegistryFile {
  path: string;
  content: string;
  type: string;
  target: string;
}

export interface RegistryItem {
  name: string;
  files: RegistryFile[];
  dependencies?: Record<string, string>;
  codemodVersion?: string;
  meta?: { workspacePackage?: unknown };
}

export async function fetchRegistryItem(
  variant: string,
  pluginId: string,
  username: string,
  majorVersion?: number,
): Promise<RegistryItem> {
  const versionSuffix = majorVersion != null ? `/v${majorVersion}` : '';
  const url = `https://makerkit.dev/r/${variant}${versionSuffix}/${pluginId}.json?username=${username}`;

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(
      `Failed to fetch plugin registry for "${pluginId}" (${response.status}): ${response.statusText}`,
    );
  }

  const item: RegistryItem = await response.json();

  if (!item.files || item.files.length === 0) {
    throw new Error(`Plugin "${pluginId}" has no files in the registry.`);
  }

  return item;
}

export async function installRegistryFiles(
  variant: string,
  pluginId: string,
  username: string,
  majorVersion?: number,
): Promise<RegistryItem> {
  const item = await fetchRegistryItem(variant, pluginId, username, majorVersion);
  const cwd = process.cwd();
  const exclusive = item.meta?.workspacePackage !== undefined;
  if (exclusive) {
    await checkWorkspacePackage({ pluginId, variant, majorVersion, item });
  }

  for (const file of item.files) {
    const targetPath = join(cwd, file.target);

    await fs.ensureDir(dirname(targetPath));
    if (exclusive) {
      await fs.writeFile(targetPath, file.content, { flag: 'wx' });
    } else {
      await fs.writeFile(targetPath, file.content);
    }
  }

  return item;
}
