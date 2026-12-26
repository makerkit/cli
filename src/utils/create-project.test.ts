import { createProject, CreateProjectError } from '@/src/utils/create-project';
import { githubAccess } from '@/src/utils/github-access';
import { writeMarkerFile } from '@/src/utils/marker-file';
import { execa } from 'execa';
import fs from 'fs-extra';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('fs-extra', () => ({
  default: {
    pathExists: vi.fn(),
  },
}));

vi.mock('execa', () => ({
  execa: vi.fn(),
}));

vi.mock('@/src/utils/github-access', () => ({
  githubAccess: vi.fn(),
}));

vi.mock('@/src/utils/marker-file', () => ({
  writeMarkerFile: vi.fn(),
}));

const OPTIONS = {
  variant: 'next-supabase' as const,
  name: 'my-app',
  directory: '/code',
};

// the target is free and its parent exists
function freshTarget() {
  vi.mocked(fs.pathExists)
    .mockResolvedValueOnce(false as never)
    .mockResolvedValueOnce(true as never);
}

function clonedWith(command: string, args: string[]) {
  expect(execa).toHaveBeenCalledWith(
    command,
    args,
    expect.objectContaining({ cwd: '/code' })
  );
}

describe('createProject', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(githubAccess).mockResolvedValue({ via: 'ssh' });
  });

  it('throws when target directory already exists', async () => {
    vi.mocked(fs.pathExists).mockResolvedValueOnce(true as never);

    await expect(createProject(OPTIONS)).rejects.toThrow('already exists');
  });

  it('throws when parent directory does not exist', async () => {
    vi.mocked(fs.pathExists)
      .mockResolvedValueOnce(false as never)
      .mockResolvedValueOnce(false as never);

    await expect(
      createProject({ ...OPTIONS, directory: '/nonexistent' })
    ).rejects.toThrow('does not exist');
  });

  it('uses HTTPS with token and strips it from remote after clone', async () => {
    freshTarget();

    const result = await createProject({ ...OPTIONS, githubToken: 'ghp_123' });

    clonedWith('git', [
      'clone',
      'https://ghp_123@github.com/makerkit/next-supabase-saas-kit-turbo',
      'my-app',
    ]);
    expect(execa).toHaveBeenCalledWith(
      'git',
      [
        'remote',
        'set-url',
        'origin',
        'https://github.com/makerkit/next-supabase-saas-kit-turbo',
      ],
      expect.objectContaining({ cwd: '/code/my-app' })
    );
    expect(githubAccess).not.toHaveBeenCalled();
    expect(result.success).toBe(true);
  });

  it('uses SSH when the key can open the repo', async () => {
    freshTarget();

    await createProject(OPTIONS);

    clonedWith('git', [
      'clone',
      'git@github.com:makerkit/next-supabase-saas-kit-turbo',
      'my-app',
    ]);
  });

  it('clones with the GitHub CLI when gh can open the repo', async () => {
    freshTarget();
    vi.mocked(githubAccess).mockResolvedValue({ via: 'gh' });

    await createProject({ ...OPTIONS, variant: 'void-cloudflare' });

    clonedWith('gh', [
      'repo',
      'clone',
      'makerkit/void-cloudflare-saas-kit',
      'my-app',
    ]);
  });

  it('clones and records the Internal Tools repository', async () => {
    freshTarget();
    vi.mocked(githubAccess).mockResolvedValue({ via: 'ssh' });

    await createProject({ ...OPTIONS, variant: 'internal-tools' });

    const repo = 'makerkit/void-internal-tools-kit';
    clonedWith('git', ['clone', `git@github.com:${repo}`, 'my-app']);
    expect(writeMarkerFile).toHaveBeenCalledWith('/code/my-app', 'internal-tools', repo);
  });

  it('falls back to HTTPS when no access was found', async () => {
    freshTarget();
    vi.mocked(githubAccess).mockResolvedValue({ via: 'none' });

    await createProject(OPTIONS);

    clonedWith('git', [
      'clone',
      'https://github.com/makerkit/next-supabase-saas-kit-turbo',
      'my-app',
    ]);
  });

  it('returns success result on happy path', async () => {
    freshTarget();

    const result = await createProject({
      ...OPTIONS,
      variant: 'next-drizzle',
      name: 'my-project',
    });

    expect(result).toEqual({
      success: true,
      projectPath: '/code/my-project',
      variant: 'next-drizzle',
      kitRepo: 'makerkit/next-drizzle-saas-kit-turbo',
      message:
        'Project "my-project" created successfully with variant "next-drizzle".',
    });
    expect(writeMarkerFile).toHaveBeenCalledWith(
      '/code/my-project',
      'next-drizzle',
      'makerkit/next-drizzle-saas-kit-turbo'
    );
  });

  it('passes the cancel signal to git, pnpm and the access check', async () => {
    freshTarget();
    const signal = new AbortController().signal;

    await createProject({ ...OPTIONS, signal });

    expect(githubAccess).toHaveBeenCalledWith(
      'makerkit/next-supabase-saas-kit-turbo',
      signal
    );

    for (const [, , options] of vi.mocked(execa).mock.calls as unknown[][]) {
      expect(options).toMatchObject({ cancelSignal: signal });
    }
  });

  it('reports each stage in order', async () => {
    freshTarget();
    const onProgress = vi.fn();

    await createProject({ ...OPTIONS, onProgress });

    expect(onProgress.mock.calls.map(([progress]) => progress)).toEqual([
      { index: 0, total: 4, title: 'Check the folder' },
      { index: 1, total: 4, title: 'Download the kit' },
      { index: 2, total: 4, title: 'Install its packages' },
      { index: 3, total: 4, title: 'Mark it as a Makerkit project' },
    ]);
  });

  it("names the stage that failed, with the command's own output", async () => {
    freshTarget();
    vi.mocked(execa)
      .mockResolvedValueOnce({} as never)
      .mockRejectedValueOnce(
        Object.assign(new Error('exit 1'), { stderr: 'lockfile broken\n' })
      );

    const error = await createProject(OPTIONS).catch(
      (caught: unknown) => caught
    );

    expect(error).toBeInstanceOf(CreateProjectError);
    expect(error).toMatchObject({
      stage: 'install',
      message: 'lockfile broken',
      projectPath: '/code/my-app',
    });
  });

  it('a folder problem is the folder stage', async () => {
    vi.mocked(fs.pathExists).mockResolvedValueOnce(true as never);

    await expect(createProject(OPTIONS)).rejects.toMatchObject({
      stage: 'folder',
    });
  });
});
