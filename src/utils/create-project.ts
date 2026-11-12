import { join } from 'path';
import { getErrorOutput } from '@/src/utils/git';
import { githubAccess } from '@/src/utils/github-access';
import { writeMarkerFile } from '@/src/utils/marker-file';
import { httpsUrl, sshUrl, VARIANT_REPO_MAP } from '@/src/utils/upstream';
import type { Variant } from '@/src/utils/workspace';
import { execa } from 'execa';
import fs from 'fs-extra';

export const CREATE_STAGES = [
  { id: 'folder', title: 'Check the folder' },
  { id: 'clone', title: 'Download the kit' },
  { id: 'install', title: 'Install its packages' },
  { id: 'marker', title: 'Mark it as a Makerkit project' },
] as const;

export type CreateStage = (typeof CREATE_STAGES)[number]['id'];

export interface CreateProgress {
  index: number;
  total: number;
  title: string;
}

export interface CreateProjectOptions {
  variant: Variant;
  name: string;
  directory: string;
  githubToken?: string;
  onProgress?: (progress: CreateProgress) => void;
  // cancelling kills the running git or pnpm; what's on disk stays
  signal?: AbortSignal;
}

export interface CreateProjectResult {
  success: boolean;
  projectPath: string;
  variant: Variant;
  kitRepo: string;
  message: string;
}

// which stage failed, so callers can say what's left on disk
export class CreateProjectError extends Error {
  constructor(
    message: string,
    readonly stage: CreateStage,
    readonly projectPath: string
  ) {
    super(message);
  }
}

type Run = (command: string, args: string[], cwd: string) => Promise<unknown>;

export async function createProject(
  options: CreateProjectOptions
): Promise<CreateProjectResult> {
  const { variant, name, directory, githubToken, signal } = options;
  const projectPath = join(directory, name);
  const repo = VARIANT_REPO_MAP[variant];
  const run: Run = (command, args, cwd) =>
    execa(command, args, { cwd, cancelSignal: signal });

  const stage = async (index: number, work: () => Promise<unknown>) => {
    const { id, title } = CREATE_STAGES[index]!;

    options.onProgress?.({ index, total: CREATE_STAGES.length, title });

    try {
      await work();
    } catch (error) {
      throw new CreateProjectError(
        getErrorOutput(error).trim(),
        id,
        projectPath
      );
    }
  };

  await stage(0, () => checkFolder({ projectPath, directory }));
  await stage(1, () =>
    cloneKit({ repo, name, directory, githubToken, signal, run })
  );
  await stage(2, () => run('pnpm', ['install'], projectPath));
  await stage(3, () => writeMarkerFile(projectPath, variant, repo));

  return {
    success: true,
    projectPath,
    variant,
    kitRepo: repo,
    message: `Project "${name}" created successfully with variant "${variant}".`,
  };
}

async function checkFolder({
  projectPath,
  directory,
}: {
  projectPath: string;
  directory: string;
}) {
  if (await fs.pathExists(projectPath)) {
    throw new Error(
      `Target directory "${projectPath}" already exists. Choose a different name or remove it first.`
    );
  }

  if (!(await fs.pathExists(directory))) {
    throw new Error(`Parent directory "${directory}" does not exist.`);
  }
}

async function cloneKit({
  repo,
  name,
  directory,
  githubToken,
  signal,
  run,
}: {
  repo: string;
  name: string;
  directory: string;
  githubToken?: string;
  signal?: AbortSignal;
  run: Run;
}) {
  if (githubToken) {
    await run(
      'git',
      ['clone', `https://${githubToken}@github.com/${repo}`, name],
      directory
    );
    // the token never stays in the project's remote
    await run(
      'git',
      ['remote', 'set-url', 'origin', httpsUrl(repo)],
      join(directory, name)
    );

    return;
  }

  const access = await githubAccess(repo, signal);

  if (access.via === 'ssh') {
    await run('git', ['clone', sshUrl(repo), name], directory);

    return;
  }

  // the GitHub CLI brings its own sign-in; plain HTTPS needs a credential helper
  if (access.via === 'gh') {
    await run('gh', ['repo', 'clone', repo, name], directory);

    return;
  }

  // no access found: git's own error says why (or a credential helper works)
  await run('git', ['clone', httpsUrl(repo), name], directory);
}
