import { getErrorOutput } from '@/src/utils/git';
import { sshUrl } from '@/src/utils/upstream';
import { execa } from 'execa';

// how this computer reaches a kit's private repository: the owner's SSH key
// or the GitHub CLI. `denied`: signed in, but that account can't open the repo
export type GithubAccess =
  | { via: 'ssh' | 'gh' | 'none' }
  | { via: 'denied'; account: 'ssh' | 'gh' };

// for a process nobody can answer (the MCP server): a git, gh or ssh that
// would ask for a password or a host key fails fast instead
export const NO_PROMPTS = {
  GIT_TERMINAL_PROMPT: '0',
  GIT_SSH_COMMAND:
    'ssh -o BatchMode=yes -o ConnectTimeout=5 -o StrictHostKeyChecking=accept-new',
  GH_PROMPT_DISABLED: '1',
};

export async function githubAccess(
  repo: string,
  signal?: AbortSignal
): Promise<GithubAccess> {
  const ssh = await attempt('git', ['ls-remote', sshUrl(repo), 'HEAD'], signal);

  if (ssh.ok) {
    return { via: 'ssh' };
  }

  // the key works, but its account can't see the repository
  if (/repository not found|ERROR: Repository/i.test(ssh.output)) {
    return { via: 'denied', account: 'ssh' };
  }

  if (
    (await attempt('gh', ['repo', 'view', repo, '--json', 'name'], signal)).ok
  ) {
    return { via: 'gh' };
  }

  if ((await attempt('gh', ['auth', 'status'], signal)).ok) {
    return { via: 'denied', account: 'gh' };
  }

  return { via: 'none' };
}

async function attempt(command: string, args: string[], signal?: AbortSignal) {
  try {
    await execa(command, args, { timeout: 8_000, cancelSignal: signal });

    return { ok: true, output: '' };
  } catch (error) {
    return { ok: false, output: getErrorOutput(error) };
  }
}
