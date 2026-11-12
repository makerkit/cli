import { createProject, CreateProjectError } from '@/src/utils/create-project';
import { createProjectHandoff } from '@/src/utils/create-project-handoff';
import { HandoffResultSchema } from '@makerkit/handoff';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/src/utils/create-project', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/src/utils/create-project')>()),
  createProject: vi.fn(),
}));

const OPTIONS = {
  variant: 'void-cloudflare' as const,
  name: 'my-app',
  directory: '/code',
};

function created(variant: 'void-cloudflare' | 'next-supabase') {
  vi.mocked(createProject).mockResolvedValue({
    success: true,
    projectPath: '/code/my-app',
    variant,
    kitRepo: `makerkit/${variant}`,
    message: 'ok',
  });
}

function failsAt(stage: 'folder' | 'clone' | 'install', message: string) {
  vi.mocked(createProject).mockRejectedValue(
    new CreateProjectError(message, stage, '/code/my-app')
  );
}

describe('createProjectHandoff', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('done: every step done, then the kit setup for the agent', async () => {
    created('void-cloudflare');

    const result = HandoffResultSchema.parse(
      await createProjectHandoff(OPTIONS)
    );

    expect(result.status).toBe('done');
    expect(result.steps.map((step) => [step.id, step.state])).toEqual([
      ['folder', 'done'],
      ['clone', 'done'],
      ['install', 'done'],
      ['marker', 'done'],
    ]);
    expect(result.nextSteps).toEqual([
      expect.objectContaining({ actor: 'agent', resumeWith: 'pnpm kit:setup' }),
    ]);
  });

  it('refused: a folder problem changes nothing', async () => {
    failsAt('folder', 'Target directory "/code/my-app" already exists.');

    const result = HandoffResultSchema.parse(
      await createProjectHandoff(OPTIONS)
    );

    expect(result).toMatchObject({ status: 'refused', nextSteps: [] });
    expect(result.steps[0]).toMatchObject({ id: 'folder', state: 'failed' });
  });

  it('failed: names the stage and the folder left on disk', async () => {
    failsAt('install', 'pnpm: lockfile broken');

    const result = HandoffResultSchema.parse(
      await createProjectHandoff(OPTIONS)
    );

    expect(result.status).toBe('failed');
    expect(result.summary).toBe(
      "Couldn't install its packages: pnpm: lockfile broken"
    );
    expect(result.steps.map((step) => step.state)).toEqual([
      'done',
      'done',
      'failed',
      'todo',
    ]);
    expect(result.nextSteps[0]!.instructions).toContain('/code/my-app');
  });

  it('cancelled: the stage is skipped and the summary says what is on disk', async () => {
    const controller = new AbortController();

    controller.abort();
    failsAt('clone', 'aborted');

    const result = HandoffResultSchema.parse(
      await createProjectHandoff({ ...OPTIONS, signal: controller.signal })
    );

    expect(result.summary).toBe(
      'Cancelled. What was downloaded so far is in /code/my-app.'
    );
    expect(result.steps[1]).toMatchObject({ id: 'clone', state: 'skipped' });
  });

  it('a kit without its own setup points at its README', async () => {
    created('next-supabase');

    const result = await createProjectHandoff({
      ...OPTIONS,
      variant: 'next-supabase',
    });

    expect(result.nextSteps[0]).toMatchObject({ actor: 'agent' });
    expect(result.nextSteps[0]!.resumeWith).toBeUndefined();
  });
});
