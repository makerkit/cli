import { githubAccess, type GithubAccess } from '@/src/utils/github-access';
import { getVariantInfo } from '@/src/utils/list-variants';
import type { Variant } from '@/src/utils/workspace';
import type { HandoffResult, NextStep, StepResult } from '@makerkit/handoff';
import { humanStep } from '@makerkit/handoff';
import { execa } from 'execa';
import semver from 'semver';

export interface PrerequisitesOptions {
  variant: Variant;
  // the Node that will run the kit: the one running this CLI
  nodeVersion?: string;
}

// a step, and what the owner does about it when it isn't done
type Check = { step: StepResult; next?: NextStep };

/**
 * What this computer needs before a kit can be created: Node in the kit's
 * range, pnpm, Git, and GitHub access to the kit's private repository. Reads
 * only; a missing item is a step for the owner with a link.
 */
export async function checkPrerequisites({
  variant,
  nodeVersion = process.version,
}: PrerequisitesOptions): Promise<HandoffResult> {
  const kit = getVariantInfo(variant);
  const resumeWith = `makerkit_prerequisites {"variant":"${variant}"}`;
  const [pnpm, git, access] = await Promise.all([
    versionOf('pnpm'),
    versionOf('git'),
    githubAccess(kit.repo),
  ]);
  const checks = [
    nodeCheck(nodeVersion, kit.node, resumeWith),
    toolCheck({
      id: 'pnpm',
      title: 'pnpm',
      version: pnpm,
      url: 'https://pnpm.io/installation',
      resumeWith,
    }),
    toolCheck({
      id: 'git',
      title: 'Git',
      version: git,
      url: 'https://git-scm.com/downloads',
      resumeWith,
    }),
    githubCheck(access, kit.repo, resumeWith),
  ];
  const nextSteps = checks.flatMap((check) => check.next ?? []);
  const steps = checks.map((check) => check.step);

  if (nextSteps.length === 0) {
    return {
      status: 'done',
      steps,
      nextSteps,
      summary: `This computer is ready to create a ${kit.name} project.`,
    };
  }

  return {
    status: 'needs-human',
    steps,
    nextSteps,
    summary: `${nextSteps.length} thing(s) to set up on this computer first.`,
  };
}

async function versionOf(command: string) {
  try {
    const { stdout } = await execa(command, ['--version'], { timeout: 8_000 });

    // `git version 2.53.0` → 2.53.0
    return /\d+\.\d+(\.\d+)?/.exec(stdout)?.[0] ?? stdout.trim();
  } catch {
    return undefined;
  }
}

function done(id: string, title: string, message: string): Check {
  return { step: { id, title, state: 'done', message } };
}

function missing(step: {
  id: string;
  title: string;
  message: string;
  fix: string;
  url: string;
  resumeWith: string;
}): Check {
  const { resumeWith, ...rest } = step;

  return {
    step: { ...rest, state: 'waiting', actor: 'human' },
    next: humanStep({ instructions: step.fix, url: step.url, resumeWith }),
  };
}

function nodeCheck(
  version: string,
  range: string | undefined,
  resumeWith: string
) {
  if (!range || semver.satisfies(version, range)) {
    return done('node', 'Node.js', `Node ${version}`);
  }

  return missing({
    id: 'node',
    title: 'Node.js',
    message: `Node ${version}; this kit needs ${range}.`,
    fix: `Install Node.js ${range} (the LTS download works), then check again.`,
    url: 'https://nodejs.org/en/download',
    resumeWith,
  });
}

function toolCheck({
  id,
  title,
  version,
  url,
  resumeWith,
}: {
  id: string;
  title: string;
  version: string | undefined;
  url: string;
  resumeWith: string;
}) {
  if (version) {
    return done(id, title, `${title} ${version}`);
  }

  return missing({
    id,
    title,
    message: `${title} isn't installed.`,
    fix: `Install ${title}, then check again.`,
    url,
    resumeWith,
  });
}

function githubCheck(access: GithubAccess, repo: string, resumeWith: string) {
  const base = { id: 'github', title: 'GitHub access', resumeWith };

  switch (access.via) {
    case 'ssh':
    case 'gh':
      return done(base.id, base.title, `Can open ${repo} (${access.via}).`);
    case 'denied':
      return missing({
        ...base,
        message: `Your GitHub account can't open ${repo}.`,
        fix: 'Sign in to makerkit.dev with the account that bought the kit and connect the GitHub account you use on this computer, then check again.',
        url: 'https://makerkit.dev',
      });
    case 'none':
      return missing({
        ...base,
        message: "This computer isn't signed in to GitHub.",
        fix: 'Install the GitHub CLI and run `gh auth login` in a terminal (or add an SSH key to GitHub), then check again.',
        url: 'https://cli.github.com',
      });
  }
}
