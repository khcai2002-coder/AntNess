import { buildExecutionPlan } from './harnessEngine';
import type {
  HarnessPreset,
  HarnessRun,
  ProviderId,
  StepExecution,
  SubscribedPlan,
} from '../types/harness';

export type AgentActivityState =
  | 'standby'
  | 'ready_to_send'
  | 'working_in_tab'
  | 'running_cli'
  | 'queued'
  | 'completed'
  | 'skipped'
  | 'error';

export interface AgentActivityItem {
  key: string;
  stepId?: string;
  agentId: string;
  agentName: string;
  role: string;
  providerId: ProviderId;
  providerName: string;
  modelId: string;
  webAppUrl?: string;
  stageIndex: number;
  stageLabel: string;
  round: number;
  parallelStage: boolean;
  state: AgentActivityState;
  waitingOnNames: string[];
  handoffFromNames: string[];
  taskSummary: string;
  outputPreview: string;
  startedAt?: string;
  durationMs?: number;
  estimatedTokens: number;
  error?: string;
}

export interface LiveActivitySnapshot {
  runState: 'idle' | 'active' | 'completed' | 'stopped' | 'error';
  totalSteps: number;
  completedSteps: number;
  activeSteps: number;
  progressPercent: number;
  currentStageNumber: number;
  totalStages: number;
  startedAt?: string;
  items: AgentActivityItem[];
}

export function extractOutputPreview(markdown: string, maxLength = 130): string {
  const lines = markdown
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('```'));

  if (lines.length === 0) return '';

  const firstContent =
    lines.find((line) => !line.startsWith('#')) ?? lines[0];

  const cleaned = firstContent
    .replace(/^#{1,6}\s+/, '')
    .replace(/^[-*+]\s+/, '')
    .replace(/^\d+\.\s+/, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();

  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, maxLength - 1).trimEnd()}…`;
}

export function formatElapsedClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function deriveLiveActivitySnapshot(params: {
  preset: HarnessPreset;
  plans: SubscribedPlan[];
  prompt: string;
  activeRun: HarnessRun | null;
  dispatchedStepIds: Set<string>;
}): LiveActivitySnapshot {
  const { preset, plans, prompt, activeRun, dispatchedStepIds } = params;
  const planById = new Map(plans.map((p) => [p.id, p]));
  const agentById = new Map(preset.agents.map((a) => [a.id, a]));
  const stages = buildExecutionPlan(preset.agents, preset.topology, preset.maxRounds);

  if (!activeRun) {
    const items: AgentActivityItem[] = [];
    for (const stage of stages) {
      const prevStage = stages.find((s) => s.stageIndex === stage.stageIndex - 1);
      const prevNames = (prevStage?.agentIds ?? [])
        .map((id) => agentById.get(id)?.name)
        .filter((name): name is string => Boolean(name));

      for (const agentId of stage.agentIds) {
        const agent = agentById.get(agentId);
        if (!agent) continue;
        const plan = planById.get(agent.providerId);
        const promptPreview = extractOutputPreview(prompt || preset.defaultPrompt, 95);

        items.push({
          key: `standby-s${stage.stageIndex}-r${stage.round}-${agent.id}`,
          agentId: agent.id,
          agentName: agent.name,
          role: agent.role,
          providerId: agent.providerId,
          providerName: plan?.name ?? agent.providerId,
          modelId: agent.modelId,
          webAppUrl: plan?.webAppUrl,
          stageIndex: stage.stageIndex,
          stageLabel: stage.label,
          round: stage.round,
          parallelStage: stage.parallel,
          state: 'standby',
          waitingOnNames: prevNames,
          handoffFromNames: prevNames,
          taskSummary: promptPreview || agent.systemPrompt,
          outputPreview: '',
          estimatedTokens: 0,
        });
      }
    }

    return {
      runState: 'idle',
      totalSteps: items.length,
      completedSteps: 0,
      activeSteps: 0,
      progressPercent: 0,
      currentStageNumber: stages.length > 0 ? 1 : 0,
      totalStages: stages.length,
      items,
    };
  }

  const stageNumbers = Array.from(new Set(activeRun.steps.map((s) => s.stageIndex))).sort(
    (a, b) => a - b
  );
  const stepsByStage = new Map<number, StepExecution[]>();
  for (const step of activeRun.steps) {
    const list = stepsByStage.get(step.stageIndex) ?? [];
    list.push(step);
    stepsByStage.set(step.stageIndex, list);
  }

  const items: AgentActivityItem[] = activeRun.steps.map((step) => {
    const plan = planById.get(step.providerId);
    const sameStageSteps = stepsByStage.get(step.stageIndex) ?? [];
    const prevStageSteps = stepsByStage.get(step.stageIndex - 1) ?? [];

    const waitingOnNames = prevStageSteps
      .filter((s) => s.status !== 'completed' && s.status !== 'skipped')
      .map((s) => s.agentName);

    const handoffFromNames = prevStageSteps
      .filter((s) => s.status === 'completed')
      .map((s) => s.agentName);

    let state: AgentActivityState = 'queued';
    if (step.status === 'completed') {
      state = 'completed';
    } else if (step.status === 'skipped') {
      state = 'skipped';
    } else if (step.status === 'error') {
      state = 'error';
    } else if (step.status === 'running') {
      state = 'running_cli';
    } else if (step.status === 'awaiting_input') {
      state = dispatchedStepIds.has(step.stepId) ? 'working_in_tab' : 'ready_to_send';
    } else {
      state = 'queued';
    }

    return {
      key: step.stepId,
      stepId: step.stepId,
      agentId: step.agentId,
      agentName: step.agentName,
      role: step.role,
      providerId: step.providerId,
      providerName: plan?.name ?? step.providerId,
      modelId: step.modelId,
      webAppUrl: plan?.webAppUrl,
      stageIndex: step.stageIndex,
      stageLabel: step.stageLabel,
      round: step.round,
      parallelStage: sameStageSteps.length > 1,
      state,
      waitingOnNames:
        waitingOnNames.length > 0
          ? waitingOnNames
          : prevStageSteps.map((s) => s.agentName),
      handoffFromNames,
      taskSummary: extractOutputPreview(activeRun.prompt, 110),
      outputPreview: step.output ? extractOutputPreview(step.output, 130) : '',
      startedAt: step.startedAt,
      durationMs: step.durationMs,
      estimatedTokens: step.estimatedTokens,
      error: step.error,
    };
  });

  const totalSteps = items.length;
  const completedSteps = items.filter(
    (item) => item.state === 'completed' || item.state === 'skipped'
  ).length;
  const activeItems = items.filter(
    (item) =>
      item.state === 'ready_to_send' ||
      item.state === 'working_in_tab' ||
      item.state === 'running_cli'
  );

  const firstActiveStage =
    activeItems.length > 0
      ? Math.min(...activeItems.map((item) => item.stageIndex)) + 1
      : stageNumbers.length;

  let runState: LiveActivitySnapshot['runState'] = 'active';
  if (activeRun.status === 'completed') runState = 'completed';
  else if (activeRun.status === 'stopped') runState = 'stopped';
  else if (activeRun.status === 'error') runState = 'error';

  return {
    runState,
    totalSteps,
    completedSteps,
    activeSteps: activeItems.length,
    progressPercent: totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 100) : 0,
    currentStageNumber: Math.max(1, firstActiveStage),
    totalStages: stageNumbers.length,
    startedAt: activeRun.startedAt,
    items,
  };
}
