import { dirname, join } from 'path';
import { isTrackable, PluginRegistry } from '@/src/plugins-model';
import { saveBaseVersions } from '@/src/utils/base-store';
import { fetchRegistryItem } from '@/src/utils/install-registry-files';
import { cacheUsername, getCachedUsername } from '@/src/utils/username-cache';
import { validateProject } from '@/src/utils/workspace';
import fs from 'fs-extra';

import { installUiDependencies } from './ui-component';

export interface ApplyPluginUpdateOptions {
  projectPath: string;
  pluginId: string;
  files: {
    path: string;
    content?: string;
    action: 'write' | 'skip' | 'delete';
  }[];
  installDependencies?: boolean;
  githubUsername?: string;
}

export type ApplyPluginUpdateResult =
  | {
      success: true;
      pluginId: string;
      variant: string;
      written: string[];
      skipped: string[];
      deleted: string[];
    }
  | { success: false; reason: string };

export async function applyPluginUpdate(
  options: ApplyPluginUpdateOptions
): Promise<ApplyPluginUpdateResult> {
  const { variant, majorVersion } = await validateProject();

  const username = options.githubUsername?.trim() || getCachedUsername();

  if (!username) {
    return {
      success: false,
      reason:
        'No GitHub username cached and none provided. Call makerkit_init_registry first or pass githubUsername.',
    };
  }

  cacheUsername(username);

  const registry = await PluginRegistry.load();
  const plugin = registry.validatePlugin(options.pluginId, variant);

  if (!isTrackable(plugin)) {
    return {
      success: false,
      reason: `Plugin "${plugin.name}" ships its own files and is not tracked by the registry, so there is nothing to apply. Re-run its codemod to pull a newer version.`,
    };
  }

  const item = await fetchRegistryItem(
    variant,
    options.pluginId,
    username,
    majorVersion
  );
  const remoteByPath = new Map(item.files.map((f) => [f.target, f]));

  if (item.uiComponent) {
    // A shared manifest/config may have changed since the preview. Never
    // replace it with an older copy or accept a delete for another component.
    for (const file of options.files) {
      if (file.action === 'skip') continue;
      const remote = remoteByPath.get(file.path);
      if (
        !remote ||
        (remote.type === 'makerkit:shared' &&
          (file.action !== 'write' || file.content !== remote.content))
      ) {
        return {
          success: false,
          reason:
            'UI files changed. Check the plugin update again before applying it.',
        };
      }
    }
  }
  const cwd = process.cwd();
  const written: string[] = [];
  const skipped: string[] = [];
  const deleted: string[] = [];

  for (const file of options.files) {
    const targetPath = join(cwd, file.path);

    switch (file.action) {
      case 'write': {
        if (file.content === undefined) {
          return {
            success: false,
            reason: `File "${file.path}" has action "write" but no content provided.`,
          };
        }

        await fs.ensureDir(dirname(targetPath));
        await fs.writeFile(targetPath, file.content);
        written.push(file.path);
        break;
      }
      case 'skip': {
        skipped.push(file.path);
        break;
      }
      case 'delete': {
        if (await fs.pathExists(targetPath)) {
          await fs.remove(targetPath);
        }

        deleted.push(file.path);
        break;
      }
    }

    if (file.action !== 'delete') {
      const remote = remoteByPath.get(file.path);
      if (remote && remote.type !== 'makerkit:shared') {
        await saveBaseVersions(options.pluginId, [
          { path: '', content: remote.content, type: '', target: file.path },
        ]);
      }
    }
  }

  if (
    item.uiComponent &&
    options.installDependencies !== false &&
    written.includes('packages/ui/package.json')
  ) {
    await installUiDependencies();
  }

  return {
    success: true,
    pluginId: options.pluginId,
    variant,
    written,
    skipped,
    deleted,
  };
}
