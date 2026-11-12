import { githubAccess } from '@/src/utils/github-access';
import { execa } from 'execa';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('execa', () => ({ execa: vi.fn() }));

const REPO = 'makerkit/void-cloudflare-saas-kit';
const LS_REMOTE = `git ls-remote git@github.com:${REPO} HEAD`;
const GH_VIEW = `gh repo view ${REPO} --json name`;

// commands that succeed, by their joined arguments; the rest fail with `stderr`
function allow(
  commands: string[],
  stderr = 'git@github.com: Permission denied (publickey).'
) {
  vi.mocked(execa).mockImplementation((async (
    command: string,
    args: string[]
  ) => {
    if (!commands.includes([command, ...args].join(' '))) {
      throw Object.assign(new Error('exit 1'), { stderr });
    }

    return { stdout: '' };
  }) as never);
}

describe('githubAccess', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('uses SSH when the key can open the repo, with no other probe', async () => {
    allow([LS_REMOTE]);

    await expect(githubAccess(REPO)).resolves.toEqual({ via: 'ssh' });
    expect(execa).toHaveBeenCalledTimes(1);
  });

  it('says denied when the SSH account has no access to the repo', async () => {
    allow([], 'ERROR: Repository not found.');

    await expect(githubAccess(REPO)).resolves.toEqual({
      via: 'denied',
      account: 'ssh',
    });
  });

  it('falls back to the GitHub CLI', async () => {
    allow([GH_VIEW]);

    await expect(githubAccess(REPO)).resolves.toEqual({ via: 'gh' });
  });

  it('says denied when gh is signed in without repo access', async () => {
    allow(['gh auth status']);

    await expect(githubAccess(REPO)).resolves.toEqual({
      via: 'denied',
      account: 'gh',
    });
  });

  it('says none without SSH or gh', async () => {
    allow([]);

    await expect(githubAccess(REPO)).resolves.toEqual({ via: 'none' });
  });

  it('passes the cancel signal to every probe', async () => {
    allow([]);
    const signal = new AbortController().signal;

    await githubAccess(REPO, signal);

    for (const [, , options] of vi.mocked(execa).mock.calls as unknown[][]) {
      expect(options).toMatchObject({ cancelSignal: signal });
    }
  });
});
