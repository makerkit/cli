import { githubAccess } from '@/src/utils/github-access';
import { checkPrerequisites } from '@/src/utils/prerequisites';
import { HandoffResultSchema } from '@makerkit/handoff';
import { execa } from 'execa';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('execa', () => ({ execa: vi.fn() }));
vi.mock('@/src/utils/github-access', () => ({ githubAccess: vi.fn() }));

function installed(...commands: string[]) {
  vi.mocked(execa).mockImplementation((async (command: string) => {
    if (!commands.includes(command)) {
      throw new Error('ENOENT');
    }

    return { stdout: '12.18.0\n' };
  }) as never);
}

function check(
  nodeVersion = 'v24.22.0',
  variant: 'void-cloudflare' | 'next-supabase' = 'void-cloudflare'
) {
  return checkPrerequisites({ variant, nodeVersion });
}

describe('checkPrerequisites', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(githubAccess).mockResolvedValue({ via: 'ssh' });
  });

  it('is done when everything is there', async () => {
    installed('pnpm', 'git');

    const result = await check('v24.22.0');

    expect(HandoffResultSchema.parse(result).status).toBe('done');
    expect(result.steps.map((step) => step.state)).toEqual([
      'done',
      'done',
      'done',
      'done',
    ]);
    expect(result.nextSteps).toEqual([]);
  });

  it("asks for Node in the kit's range", async () => {
    installed('pnpm', 'git');

    const result = await check('v22.18.0');

    expect(result.status).toBe('needs-human');
    expect(result.steps[0]).toMatchObject({
      id: 'node',
      state: 'waiting',
      actor: 'human',
      url: 'https://nodejs.org/en/download',
    });
    expect(result.nextSteps).toHaveLength(1);
  });

  it('accepts any Node for a kit without a range', async () => {
    installed('pnpm', 'git');

    const result = await check('v18.0.0', 'next-supabase');

    expect(result.steps[0]!.state).toBe('done');
  });

  it('asks for pnpm and Git when missing, each with its link', async () => {
    installed();

    const result = await check('v26.12.0');

    expect(HandoffResultSchema.parse(result).status).toBe('needs-human');
    expect(result.nextSteps.map((next) => next.url)).toEqual([
      'https://pnpm.io/installation',
      'https://git-scm.com/downloads',
    ]);
    expect(result.nextSteps[0]!.resumeWith).toBe(
      'makerkit_prerequisites {"variant":"void-cloudflare"}'
    );
  });

  it.each([
    [{ via: 'none' } as const, 'https://cli.github.com'],
    [{ via: 'denied', account: 'gh' } as const, 'https://makerkit.dev'],
  ])('asks for GitHub access (%o)', async (access, url) => {
    installed('pnpm', 'git');
    vi.mocked(githubAccess).mockResolvedValue(access);

    const result = await check('v24.22.0');

    expect(result.steps[3]).toMatchObject({
      id: 'github',
      state: 'waiting',
      url,
    });
    expect(githubAccess).toHaveBeenCalledWith(
      'makerkit/void-cloudflare-saas-kit'
    );
  });
});
