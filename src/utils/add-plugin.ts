import { getEnvVars, isInstalled, PluginRegistry } from '@/src/plugins-model';
import { saveBaseVersions } from '@/src/utils/base-store';
import { isGitClean } from '@/src/utils/git';
import { installRegistryFiles } from '@/src/utils/install-registry-files';
import { runCodemod } from '@/src/utils/run-codemod';
import { cacheUsername, getCachedUsername } from '@/src/utils/username-cache';
import { validateProject } from '@/src/utils/workspace';
import { MissingWorkspaceDependencyError } from '@/src/utils/workspace-package';

import { installUiDependencies } from './ui-component';

export interface AddPluginOptions {
  projectPath: string;
  pluginId: string;
  githubUsername?: string;
  skipGitCheck?: boolean;
  deferUiInstall?: boolean;
  onBeforeCodemod?: () => void;
  onAfterCodemod?: () => void;
}

export type AddPluginResult =
  | {
      success: true;
      pluginName: string;
      pluginId: string;
      variant: string;
      envVars: { key: string; description: string }[];
      postInstallMessage: string | null;
      codemodOutput: string;
      needsUiInstall?: boolean;
      codemodWarning?: string;
    }
  | { success: false; reason: string };

export async function addPlugin(
  options: AddPluginOptions
): Promise<AddPluginResult> {
  if (!options.skipGitCheck) {
    const gitClean = await isGitClean();

    if (!gitClean) {
      return {
        success: false,
        reason:
          'Git working directory has uncommitted changes. Please commit or stash them before adding a plugin.',
      };
    }
  }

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

  if (await isInstalled(plugin, variant)) {
    return {
      success: false,
      reason: `Plugin "${plugin.name}" is already installed.`,
    };
  }

  // A self-distributing plugin has no registry entry — its codemod brings the
  // files. Downloading first would throw before the codemod ever ran.
  let codemodVersion: string | undefined;

  if (!plugin.selfDistributing) {
    let item;
    try {
      item = await installRegistryFiles(
        variant,
        options.pluginId,
        username,
        majorVersion
      );
    } catch (error) {
      // A different GitHub username cannot fix missing local packages.
      if (error instanceof MissingWorkspaceDependencyError) {
        return { success: false, reason: error.message };
      }
      throw error;
    }

    await saveBaseVersions(options.pluginId, item.files);

    if (item.uiComponent) {
      const needed = item.files.some(
        (file) => file.target === 'packages/ui/package.json'
      );
      if (needed && !options.deferUiInstall) {
        try {
          await installUiDependencies();
        } catch {
          return {
            success: false,
            reason:
              'Component files were written. Run pnpm install --no-frozen-lockfile to finish installing UI dependencies.',
          };
        }
      }
      return {
        success: true,
        pluginName: plugin.name,
        pluginId: plugin.id,
        variant,
        envVars: [],
        postInstallMessage: 'Import from @kit/ui/plugins/' + plugin.id + '.',
        codemodOutput: '',
        needsUiInstall: needed && options.deferUiInstall,
      };
    }

    codemodVersion = item.codemodVersion;
  }

  options.onBeforeCodemod?.();
  const codemodResult = await runCodemod(
    variant,
    options.pluginId,
    codemodVersion
  );
  options.onAfterCodemod?.();

  const envVars = getEnvVars(plugin, variant);

  return {
    success: true,
    pluginName: plugin.name,
    pluginId: plugin.id,
    variant,
    envVars: envVars.map((e) => ({ key: e.key, description: e.description })),
    postInstallMessage: plugin.postInstallMessage ?? null,
    codemodOutput: codemodResult.output,
    codemodWarning: codemodResult.success
      ? undefined
      : `The automated codemod did not complete successfully. Plugin files were installed but some wiring steps may have failed.\n${codemodResult.output}`,
  };
}
