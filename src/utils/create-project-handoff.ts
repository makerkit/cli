import {
  CREATE_STAGES,
  createProject,
  CreateProjectError,
  type CreateProjectOptions,
} from '@/src/utils/create-project';
import { getVariantInfo } from '@/src/utils/list-variants';
import type { HandoffResult, StepResult } from '@makerkit/handoff';
import { agentStep } from '@makerkit/handoff';

/**
 * createProject as a handoff result for MCP clients (the Console): a folder
 * problem is `refused` (nothing changed), a failed or cancelled stage is
 * `failed` and says what's left on disk. The CLI never deletes it.
 */
export async function createProjectHandoff(
  options: CreateProjectOptions
): Promise<HandoffResult> {
  const kit = getVariantInfo(options.variant);

  try {
    const { projectPath } = await createProject(options);

    return {
      status: 'done',
      steps: CREATE_STAGES.map((stage) => ({ ...stage, state: 'done' })),
      nextSteps: [nextStepAfterCreate(projectPath, kit.setup)],
      summary: `Created ${kit.name} in ${projectPath}.`,
    };
  } catch (error) {
    if (!(error instanceof CreateProjectError)) {
      throw error;
    }

    return failedResult(error, options.signal?.aborted ?? false);
  }
}

function nextStepAfterCreate(projectPath: string, setup: string | undefined) {
  if (setup) {
    return agentStep({
      instructions: `Set the project up: run its setup journey in ${projectPath}.`,
      resumeWith: setup,
    });
  }

  return agentStep({
    instructions: `Open ${projectPath} and follow its README to set it up.`,
  });
}

function failedResult(
  error: CreateProjectError,
  cancelled: boolean
): HandoffResult {
  const steps = stepsUntil(error, cancelled);

  if (error.stage === 'folder') {
    return { status: 'refused', steps, nextSteps: [], summary: error.message };
  }

  return {
    status: 'failed',
    steps,
    nextSteps: [
      agentStep({
        instructions: `${error.projectPath} may be partly created: remove it before trying again. If the download failed, check this computer with makerkit_prerequisites.`,
      }),
    ],
    summary: failedSummary(error, cancelled),
  };
}

function failedSummary(error: CreateProjectError, cancelled: boolean) {
  if (cancelled) {
    return `Cancelled. What was downloaded so far is in ${error.projectPath}.`;
  }

  const title = CREATE_STAGES.find((stage) => stage.id === error.stage)!.title;

  return `Couldn't ${title.toLowerCase()}: ${error.message}`;
}

// done before the failure, failed at it (skipped when cancelled), todo after
function stepsUntil(
  error: CreateProjectError,
  cancelled: boolean
): StepResult[] {
  const failedAt = CREATE_STAGES.findIndex((stage) => stage.id === error.stage);

  return CREATE_STAGES.map((stage, index) => {
    if (index < failedAt) {
      return { ...stage, state: 'done' };
    }

    if (index > failedAt) {
      return { ...stage, state: 'todo' };
    }

    if (cancelled) {
      return { ...stage, state: 'skipped', message: 'Cancelled.' };
    }

    return { ...stage, state: 'failed', message: error.message };
  });
}
