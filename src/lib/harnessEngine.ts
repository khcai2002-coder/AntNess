import type {
  ContextDocument,
  ExecutionStage,
  HarnessAgent,
  HarnessPreset,
  HarnessRun,
  ProviderId,
  StepExecution,
  SubscribedPlan,
  TopologyMode,
} from '../types/harness';
import { createId } from './id';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export const LOCAL_BRIDGE_URL = 'http://127.0.0.1:4177';

export function estimateTokens(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const wordCount = trimmed.split(/\s+/).length;
  const charEstimate = Math.ceil(trimmed.length / 4);
  return Math.max(Math.ceil(wordCount * 1.33), charEstimate);
}

export function validateHarnessBeforeRun(
  prompt: string,
  agents: HarnessAgent[],
  topology: TopologyMode
): ValidationResult {
  const errors: string[] = [];
  const enabledAgents = agents.filter((agent) => agent.enabled);

  if (!prompt.trim()) {
    errors.push('Enter a task brief before starting the harness.');
  } else if (prompt.trim().length < 8) {
    errors.push('Task brief must be at least 8 characters so agents have actionable scope.');
  }

  if (enabledAgents.length === 0) {
    errors.push('Enable at least one agent in the harness.');
  }

  if (topology === 'debate' && enabledAgents.length < 2) {
    errors.push('Debate & Critique requires at least 2 enabled agents (Proposer and Critic).');
  }

  if (topology === 'parallel_council' && enabledAgents.length < 2) {
    errors.push('Parallel Council requires at least 2 enabled agents.');
  }

  if (topology === 'router' && enabledAgents.length < 2) {
    errors.push('Router & Specialists requires a router agent plus at least 1 specialist.');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function buildExecutionPlan(
  agents: HarnessAgent[],
  topology: TopologyMode,
  maxRounds = 2
): ExecutionStage[] {
  const enabled = agents.filter((agent) => agent.enabled);
  if (enabled.length === 0) return [];

  if (topology === 'sequential') {
    return enabled.map((agent, index) => ({
      stageIndex: index,
      label: `${index + 1}. ${agent.name}`,
      parallel: false,
      round: 1,
      agentIds: [agent.id],
    }));
  }

  if (topology === 'parallel_council') {
    if (enabled.length === 1) {
      return [
        {
          stageIndex: 0,
          label: `1. ${enabled[0].name}`,
          parallel: false,
          round: 1,
          agentIds: [enabled[0].id],
        },
      ];
    }

    const explicitJudge = enabled.find((agent) => agent.isJudge);
    const judge = explicitJudge ?? enabled[enabled.length - 1];
    const panelists = enabled.filter((agent) => agent.id !== judge.id);

    return [
      {
        stageIndex: 0,
        label: `1. Parallel Council (${panelists.length} subscriptions)`,
        parallel: true,
        round: 1,
        agentIds: panelists.map((agent) => agent.id),
      },
      {
        stageIndex: 1,
        label: `2. Consensus Synthesis (${judge.name})`,
        parallel: false,
        round: 1,
        agentIds: [judge.id],
      },
    ];
  }

  if (topology === 'debate') {
    const clampedRounds = Math.max(1, Math.min(3, Math.floor(maxRounds)));
    const proposer = enabled[0];
    const critic = enabled[1];
    const judge =
      enabled.find(
        (agent) => agent.isJudge && agent.id !== proposer.id && agent.id !== critic?.id
      ) ?? enabled[2];

    const stages: ExecutionStage[] = [];
    let stageIndex = 0;

    if (!critic) {
      return [
        {
          stageIndex: 0,
          label: `1. ${proposer.name}`,
          parallel: false,
          round: 1,
          agentIds: [proposer.id],
        },
      ];
    }

    for (let round = 1; round <= clampedRounds; round++) {
      stages.push({
        stageIndex: stageIndex++,
        label: `Round ${round} · ${proposer.name}`,
        parallel: false,
        round,
        agentIds: [proposer.id],
      });
      stages.push({
        stageIndex: stageIndex++,
        label: `Round ${round} · ${critic.name}`,
        parallel: false,
        round,
        agentIds: [critic.id],
      });
    }

    if (judge) {
      stages.push({
        stageIndex: stageIndex++,
        label: `Final Verdict · ${judge.name}`,
        parallel: false,
        round: clampedRounds,
        agentIds: [judge.id],
      });
    }

    return stages;
  }

  const routerAgent = enabled[0];
  if (enabled.length === 1) {
    return [
      {
        stageIndex: 0,
        label: `1. ${routerAgent.name}`,
        parallel: false,
        round: 1,
        agentIds: [routerAgent.id],
      },
    ];
  }

  const remaining = enabled.slice(1);
  if (remaining.length === 1) {
    return [
      {
        stageIndex: 0,
        label: `1. Triage Router (${routerAgent.name})`,
        parallel: false,
        round: 1,
        agentIds: [routerAgent.id],
      },
      {
        stageIndex: 1,
        label: `2. Specialist (${remaining[0].name})`,
        parallel: false,
        round: 1,
        agentIds: [remaining[0].id],
      },
    ];
  }

  const explicitJudge = remaining.find((agent) => agent.isJudge);
  const synthesizer = explicitJudge ?? remaining[remaining.length - 1];
  const specialists = remaining.filter((agent) => agent.id !== synthesizer.id);

  return [
    {
      stageIndex: 0,
      label: `1. Triage Router (${routerAgent.name})`,
      parallel: false,
      round: 1,
      agentIds: [routerAgent.id],
    },
    {
      stageIndex: 1,
      label: `2. Specialist Execution (${specialists.length} agents)`,
      parallel: true,
      round: 1,
      agentIds: specialists.map((agent) => agent.id),
    },
    {
      stageIndex: 2,
      label: `3. Final Integration (${synthesizer.name})`,
      parallel: false,
      round: 1,
      agentIds: [synthesizer.id],
    },
  ];
}

export interface AssembleHandoffPacketInput {
  taskBrief: string;
  agent: Pick<HarnessAgent, 'name' | 'role' | 'systemPrompt' | 'handoffPolicy'>;
  topology: TopologyMode;
  stageLabel: string;
  round: number;
  contextDocs: ContextDocument[];
  completedSteps: StepExecution[];
  replyLanguageDirective?: string;
}

export function buildSubscriptionHandoffPacket(
  input: AssembleHandoffPacketInput
): string {
  const {
    taskBrief,
    agent,
    topology,
    stageLabel,
    round,
    contextDocs,
    completedSteps,
  } = input;

  const activeDocs = contextDocs.filter((doc) => doc.includedInRuns);
  const sections: string[] = [];

  sections.push(
    `[ROLE & SYSTEM INSTRUCTIONS]\nYou are acting as "${agent.name}" (${agent.role}) inside a multi-AI ${topology.replace('_', ' ')} harness.\n${agent.systemPrompt.trim()}`
  );

  sections.push(`[TASK BRIEF]\n${taskBrief.trim()}`);

  if (activeDocs.length > 0) {
    const formattedDocs = activeDocs
      .map((doc) => `## ${doc.title} (${doc.category})\n${doc.content.trim()}`)
      .join('\n\n');
    sections.push(`[SHARED WORKSPACE CONTEXT]\n${formattedDocs}`);
  }

  const relevantSteps = completedSteps.filter(
    (step) => step.status === 'completed' && step.output.trim()
  );

  if (agent.handoffPolicy === 'previous_output' && relevantSteps.length > 0) {
    const lastStageIndex = Math.max(...relevantSteps.map((step) => step.stageIndex));
    const priorStageSteps = relevantSteps.filter(
      (step) => step.stageIndex === lastStageIndex
    );
    const formatted = priorStageSteps
      .map(
        (step) =>
          `### Handoff from ${step.agentName} (${step.role} · ${step.modelId})\n${step.output.trim()}`
      )
      .join('\n\n');
    sections.push(`[PREVIOUS STAGE HANDOFF]\n${formatted}`);
  } else if (agent.handoffPolicy === 'full_trace' && relevantSteps.length > 0) {
    const formatted = relevantSteps
      .map(
        (step) =>
          `### Stage ${step.stageIndex + 1} · Round ${step.round} · ${step.agentName} (${step.role} · ${step.modelId})\n${step.output.trim()}`
      )
      .join('\n\n');
    sections.push(`[PRIOR HARNESS TRACE]\n${formatted}`);
  }

  const languageLine = input.replyLanguageDirective
    ? `\n${input.replyLanguageDirective}`
    : '';
  sections.push(
    `[STAGE OBJECTIVE]\nCurrent Stage: ${stageLabel} (Round ${round}). Respond cleanly in structured Markdown ready to be handed off to the next AI model or final decision-maker.${languageLine}`
  );

  return sections.join('\n\n');
}

export function createRelayRunSession(
  preset: HarnessPreset,
  prompt: string,
  contextDocs: ContextDocument[],
  plans: SubscribedPlan[],
  options?: { replyLanguageDirective?: string }
): HarnessRun {
  const stages = buildExecutionPlan(preset.agents, preset.topology, preset.maxRounds);
  const agentById = new Map(preset.agents.map((a) => [a.id, a]));
  const planById = new Map(plans.map((p) => [p.id, p]));
  const runId = createId('relay');
  const startedAt = new Date().toISOString();

  const steps: StepExecution[] = [];
  for (const stage of stages) {
    for (const agentId of stage.agentIds) {
      const agent = agentById.get(agentId);
      if (!agent) continue;
      const plan = planById.get(agent.providerId);
      const isFirstStage = stage.stageIndex === 0;
      const handoffPrompt = isFirstStage
        ? buildSubscriptionHandoffPacket({
            taskBrief: prompt,
            agent,
            topology: preset.topology,
            stageLabel: stage.label,
            round: stage.round,
            contextDocs,
            completedSteps: [],
            replyLanguageDirective: options?.replyLanguageDirective,
          })
        : '';

      steps.push({
        stepId: `${runId}-s${stage.stageIndex}-r${stage.round}-${agent.id}`,
        agentId: agent.id,
        agentName: agent.name,
        role: agent.role,
        stageIndex: stage.stageIndex,
        stageLabel: stage.label,
        round: stage.round,
        providerId: agent.providerId,
        modelId: agent.modelId,
        handoffPolicy: agent.handoffPolicy,
        systemPrompt: agent.systemPrompt,
        connectionMode: plan?.connectionMode ?? 'web_relay',
        handoffPrompt,
        status: isFirstStage ? 'awaiting_input' : 'pending',
        output: '',
        startedAt: isFirstStage ? startedAt : undefined,
        estimatedTokens: 0,
      });
    }
  }

  return {
    id: runId,
    presetName: preset.name,
    topology: preset.topology,
    executionMode: 'web_relay',
    prompt: prompt.trim(),
    contextDocTitles: contextDocs.filter((d) => d.includedInRuns).map((d) => d.title),
    status: 'in_progress',
    startedAt,
    totalDurationMs: 0,
    steps,
    finalOutput: '',
  };
}

export function submitRelayStepOutput(
  run: HarnessRun,
  stepId: string,
  outputText: string,
  contextDocs: ContextDocument[],
  options?: { skipped?: boolean; replyLanguageDirective?: string }
): HarnessRun {
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const skipped = Boolean(options?.skipped);
  const trimmedOutput = skipped ? '' : outputText.trim();

  const targetStep = run.steps.find((s) => s.stepId === stepId);
  if (!targetStep) return run;

  const updatedSteps: StepExecution[] = run.steps.map((step) => {
    if (step.stepId !== stepId) return step;
    const stepStartMs = step.startedAt ? new Date(step.startedAt).getTime() : nowMs;
    return {
      ...step,
      status: skipped ? 'skipped' : 'completed',
      output: trimmedOutput,
      completedAt: nowIso,
      durationMs: Math.max(0, nowMs - stepStartMs),
      estimatedTokens: skipped ? 0 : estimateTokens(trimmedOutput),
    };
  });

  // Check if all steps in targetStep.stageIndex are now finished
  const currentStageSteps = updatedSteps.filter(
    (s) => s.stageIndex === targetStep.stageIndex
  );
  const currentStageDone = currentStageSteps.every(
    (s) => s.status === 'completed' || s.status === 'skipped'
  );

  let finalSteps = updatedSteps;
  if (currentStageDone) {
    const nextStageIndex = targetStep.stageIndex + 1;
    const completedSoFar = updatedSteps.filter((s) => s.status === 'completed');

    finalSteps = updatedSteps.map((step) => {
      if (step.stageIndex !== nextStageIndex || step.status !== 'pending') {
        return step;
      }
      const handoffPrompt = buildSubscriptionHandoffPacket({
        taskBrief: run.prompt,
        agent: {
          name: step.agentName,
          role: step.role,
          systemPrompt: step.systemPrompt,
          handoffPolicy: step.handoffPolicy,
        },
        topology: run.topology,
        stageLabel: step.stageLabel,
        round: step.round,
        contextDocs,
        completedSteps: completedSoFar,
        replyLanguageDirective: options?.replyLanguageDirective,
      });

      return {
        ...step,
        status: 'awaiting_input',
        startedAt: nowIso,
        handoffPrompt,
      };
    });
  }

  const allFinished = finalSteps.every(
    (s) => s.status === 'completed' || s.status === 'skipped'
  );
  const lastCompleted = [...finalSteps]
    .reverse()
    .find((s) => s.status === 'completed' && s.output.trim());

  const runStartMs = new Date(run.startedAt).getTime();

  return {
    ...run,
    steps: finalSteps,
    status: allFinished ? 'completed' : 'in_progress',
    completedAt: allFinished ? nowIso : undefined,
    totalDurationMs: Math.max(0, nowMs - runStartMs),
    finalOutput: allFinished ? (lastCompleted?.output ?? '') : run.finalOutput,
  };
}

export function buildSubscriptionManifest(
  plans: SubscribedPlan[],
  preset: HarnessPreset,
  contextDocs: ContextDocument[],
  prompt: string,
  options?: { replyLanguageDirective?: string }
): string {
  const stages = buildExecutionPlan(preset.agents, preset.topology, preset.maxRounds);
  const manifest = {
    schema: 'tandem-subscription-harness/v2',
    mode: 'subscription-only-no-api-keys',
    generatedAt: new Date().toISOString(),
    harness: {
      name: preset.name,
      topology: preset.topology,
      maxRounds: preset.maxRounds,
      prompt: prompt.trim() || preset.defaultPrompt,
      replyLanguageDirective: options?.replyLanguageDirective ?? null,
    },
    subscriptions: plans.map((plan) => ({
      id: plan.id,
      name: plan.name,
      planLabel: plan.planLabel,
      subscribed: plan.subscribed,
      connectionMode: plan.connectionMode,
      webAppUrl: plan.webAppUrl,
      cliBinary: plan.cliBinary,
      cliLoginCommand: plan.cliLoginCommand,
      cliExecArgs: plan.cliExecArgs,
      defaultModel: plan.defaultModel,
    })),
    stages,
    agents: preset.agents
      .filter((agent) => agent.enabled)
      .map((agent) => ({
        id: agent.id,
        name: agent.name,
        role: agent.role,
        providerId: agent.providerId,
        modelId: agent.modelId,
        handoffPolicy: agent.handoffPolicy,
        thinkingDepth: agent.thinkingDepth,
        isJudge: Boolean(agent.isJudge),
        systemPrompt: agent.systemPrompt,
      })),
    sharedContext: contextDocs
      .filter((doc) => doc.includedInRuns)
      .map((doc) => ({
        title: doc.title,
        category: doc.category,
        content: doc.content,
      })),
  };

  return JSON.stringify(manifest, null, 2);
}

export function buildLocalRunnerScript(): string {
  return `#!/usr/bin/env node
/**
 * AntNess — Local Subscription CLI Bridge (Zero API Keys)
 * Uses your locally signed-in consumer subscription CLIs:
 *   - Claude Pro / Max:   claude login   -> claude -p <prompt>
 *   - ChatGPT Plus / Pro: codex login    -> codex exec <prompt>
 *   - Google AI Pro:      gemini auth    -> gemini -p <prompt>
 *   - GitHub Copilot:     gh auth login  -> gh copilot explain <prompt>
 *   - Local Ollama:       ollama pull    -> ollama run <model> <prompt>
 *
 * Usage:
 *   1. Live bridge mode for AntNess web app:
 *        node antness-runner.mjs --serve
 *   2. Headless file mode with an exported manifest:
 *        node antness-runner.mjs --manifest ./antness-workflow.json
 */
import http from 'node:http';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const PORT = Number(process.env.ANTNESS_BRIDGE_PORT || 4177);
const MAX_BODY_BYTES = 512 * 1024;
const MAX_PROMPT_LENGTH = 120000;
const MODEL_ID_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,79}$/;

const CLI_MODEL_ALIASES = {
  'Claude Sonnet 4.5': 'sonnet',
  'Claude Opus 4.1': 'opus',
  'Claude Haiku 3.5': 'haiku',
  'GPT-4o': 'gpt-4o',
  'o3-mini High': 'o3-mini',
  'Gemini Pro (Web / CLI)': 'gemini-2.5-pro',
  'Gemini Flash (Web / CLI)': 'gemini-2.5-flash',
};
const NON_FLAG_DISPLAY_MODELS = new Set(['GPT-4.1 / o3', 'Copilot Workspace Agent']);

function isAcceptedModelInput(modelId) {
  const trimmed = String(modelId || '').trim();
  if (!trimmed) return true;
  if (trimmed in CLI_MODEL_ALIASES || NON_FLAG_DISPLAY_MODELS.has(trimmed)) return true;
  return MODEL_ID_REGEX.test(trimmed);
}

function resolveCliModelFlag(providerId, modelId) {
  const trimmed = String(modelId || '').trim();
  if (!trimmed) return undefined;
  if (trimmed in CLI_MODEL_ALIASES) return CLI_MODEL_ALIASES[trimmed];
  if (NON_FLAG_DISPLAY_MODELS.has(trimmed)) return undefined;
  if (!MODEL_ID_REGEX.test(trimmed) || providerId === 'copilot') return undefined;
  return trimmed;
}

const CLI_ADAPTERS = {
  claude: {
    bin: 'claude',
    buildArgs: (prompt, model) => {
      const m = resolveCliModelFlag('claude', model);
      return m ? ['-p', '--model', m, '--', prompt] : ['-p', '--', prompt];
    },
  },
  chatgpt: {
    bin: 'codex',
    buildArgs: (prompt, model) => {
      const m = resolveCliModelFlag('chatgpt', model);
      return m ? ['exec', '--model', m, '--', prompt] : ['exec', '--', prompt];
    },
  },
  gemini: {
    bin: 'gemini',
    buildArgs: (prompt, model) => {
      const m = resolveCliModelFlag('gemini', model);
      return m ? ['-m', m, '-p', '--', prompt] : ['-p', '--', prompt];
    },
  },
  copilot: { bin: 'gh', buildArgs: (prompt) => ['copilot', 'explain', '--', prompt] },
  ollama: {
    bin: 'ollama',
    buildArgs: (prompt, model) => [
      'run',
      resolveCliModelFlag('ollama', model) || 'qwen2.5-coder:32b',
      '--',
      prompt,
    ],
  },
};

async function isBinaryAvailable(bin) {
  try {
    await execFileAsync(process.platform === 'win32' ? 'where' : 'which', [bin], { timeout: 3000, shell: false });
    return true;
  } catch {
    return false;
  }
}

async function detectClis() {
  const results = {};
  for (const [providerId, adapter] of Object.entries(CLI_ADAPTERS)) {
    results[providerId] = await isBinaryAvailable(adapter.bin);
  }
  return results;
}

async function runSubscriptionCli(providerId, modelId, promptText) {
  const adapter = CLI_ADAPTERS[providerId];
  if (!adapter) {
    throw new Error(\`No local subscription CLI adapter for "\${providerId}". Use Web Tab Relay for this plan.\`);
  }
  const cleanModelId = typeof modelId === 'string' ? modelId.trim() : '';
  if (cleanModelId && !isAcceptedModelInput(cleanModelId)) {
    throw new Error('Invalid model identifier.');
  }
  const available = await isBinaryAvailable(adapter.bin);
  if (!available) {
    throw new Error(\`CLI "\${adapter.bin}" not found in PATH. Install and sign in with your subscription first.\`);
  }
  const args = adapter.buildArgs(promptText, cleanModelId || undefined);
  const { stdout } = await execFileAsync(adapter.bin, args, {
    timeout: 180000,
    maxBuffer: 10 * 1024 * 1024,
    shell: false,
  });
  const output = (stdout || '').trim();
  if (!output) {
    throw new Error(\`CLI "\${adapter.bin}" returned empty output.\`);
  }
  return output;
}

function assemblePrompt(taskBrief, agent, contextDocs, completedSteps, stageLabel, round, topology, replyLanguageDirective) {
  const parts = [
    \`[ROLE & SYSTEM INSTRUCTIONS]\\nYou are "\${agent.name}" (\${agent.role}) in a \${topology} harness.\\n\${agent.systemPrompt}\`,
    \`[TASK BRIEF]\\n\${taskBrief}\`,
  ];
  const activeDocs = (contextDocs || []).filter((d) => d.includedInRuns !== false);
  if (activeDocs.length > 0) {
    parts.push('[SHARED WORKSPACE CONTEXT]\\n' + activeDocs.map((d) => \`## \${d.title}\\n\${d.content}\`).join('\\n\\n'));
  }
  const prior = (completedSteps || []).filter((s) => s.status === 'completed' && s.output);
  if (agent.handoffPolicy === 'previous_output' && prior.length > 0) {
    const lastStage = Math.max(...prior.map((s) => s.stageIndex));
    parts.push('[PREVIOUS STAGE HANDOFF]\\n' + prior.filter((s) => s.stageIndex === lastStage).map((s) => \`### \${s.agentName}\\n\${s.output}\`).join('\\n\\n'));
  } else if (agent.handoffPolicy === 'full_trace' && prior.length > 0) {
    parts.push('[PRIOR HARNESS TRACE]\\n' + prior.map((s) => \`### Stage \${s.stageIndex + 1} · \${s.agentName}\\n\${s.output}\`).join('\\n\\n'));
  }
  const langSuffix = replyLanguageDirective ? \`\\n\${replyLanguageDirective}\` : '';
  parts.push(\`[STAGE OBJECTIVE]\\n\${stageLabel} (Round \${round}). Respond in concise structured Markdown.\${langSuffix}\`);
  return parts.join('\\n\\n');
}

function isAllowedOrigin(origin) {
  if (!origin) return false;
  return (
    /^https?:\\/\\/(localhost|127\\.0\\.0\\.1)(:\\d+)?$/i.test(origin) ||
    /^https:\\/\\/[a-z0-9-]+\\.run\\.app$/i.test(origin)
  );
}

function requireTrustedBrowserRequest(req, res) {
  const origin = String(req.headers.origin || '');
  if (!isAllowedOrigin(origin)) {
    res.writeHead(403, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Forbidden: untrusted or missing Origin.' }));
    return false;
  }
  if (req.headers['x-tandem-client'] !== 'web-app') {
    res.writeHead(403, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Forbidden: missing required X-Tandem-Client header.' }));
    return false;
  }
  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    res.writeHead(415, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Content-Type must be application/json.' }));
    return false;
  }
  return true;
}

function readJsonBody(req, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let settled = false;
    req.on('data', (chunk) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > maxBytes) {
        settled = true;
        chunks.length = 0;
        req.pause();
        const err = new Error('Request body exceeds 512 KB limit.');
        err.statusCode = 413;
        reject(err);
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(JSON.parse(raw || '{}'));
      } catch {
        const err = new Error('Invalid JSON payload.');
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function startBridgeServer() {
  const server = http.createServer(async (req, res) => {
    const origin = String(req.headers.origin || '');
    if (isAllowedOrigin(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Tandem-Client');

    if (req.method === 'OPTIONS') {
      if (origin && !isAllowedOrigin(origin)) {
        res.writeHead(403);
        res.end();
        return;
      }
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.method === 'GET' && req.url === '/health') {
      if (origin && !isAllowedOrigin(origin)) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Forbidden: untrusted Origin.' }));
        return;
      }
      const detectedClis = await detectClis();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, detectedClis, checkedAt: new Date().toISOString() }));
      return;
    }

    if (req.method === 'POST' && req.url === '/chat') {
      if (!requireTrustedBrowserRequest(req, res)) return;
      const startedAt = Date.now();
      let payload;
      try {
        payload = await readJsonBody(req);
      } catch (err) {
        const status = (err && typeof err === 'object' && 'statusCode' in err ? err.statusCode : 400) || 400;
        res.writeHead(status, {
          'Content-Type': 'application/json',
          ...(status === 413 ? { Connection: 'close' } : {}),
        });
        res.end(
          JSON.stringify({ ok: false, error: err instanceof Error ? err.message : 'Invalid request body.' }),
          () => {
            if (status === 413) req.destroy();
          }
        );
        return;
      }

      try {
        const providerId = typeof payload.providerId === 'string' ? payload.providerId : '';
        const modelId = typeof payload.modelId === 'string' ? payload.modelId : '';
        const promptText = typeof payload.prompt === 'string' ? payload.prompt.trim() : '';
        if (!promptText || promptText.length > MAX_PROMPT_LENGTH) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: 'Invalid prompt length.' }));
          return;
        }
        const output = await runSubscriptionCli(providerId, modelId, promptText);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, providerId, output, durationMs: Date.now() - startedAt }));
      } catch (err) {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (req.method === 'POST' && req.url === '/run') {
      if (!requireTrustedBrowserRequest(req, res)) return;
      let payload;
      try {
        payload = await readJsonBody(req);
      } catch (err) {
        const status = (err && typeof err === 'object' && 'statusCode' in err ? err.statusCode : 400) || 400;
        res.writeHead(status, {
          'Content-Type': 'application/json',
          ...(status === 413 ? { Connection: 'close' } : {}),
        });
        res.end(
          JSON.stringify({ ok: false, error: err instanceof Error ? err.message : 'Invalid request body.' }),
          () => {
            if (status === 413) req.destroy();
          }
        );
        return;
      }

      try {
        const { prompt, topology, stages, agents, contextDocs, replyLanguageDirective } = payload || {};
        if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > MAX_PROMPT_LENGTH || !Array.isArray(stages) || !Array.isArray(agents)) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: 'Invalid run payload.' }));
          return;
        }
        const agentById = new Map(agents.map((a) => [a.id, a]));
        const runId = 'cli-' + randomUUID().replace(/-/g, '').slice(0, 12);
        const startedAtMs = Date.now();

        res.writeHead(200, {
          'Content-Type': 'application/x-ndjson; charset=utf-8',
          'Cache-Control': 'no-cache',
        });
        const emit = (obj) => res.write(JSON.stringify(obj) + '\\n');
        emit({ type: 'run_start', runId, startedAt: new Date(startedAtMs).toISOString() });

        const completedSteps = [];
        for (const stage of stages) {
          const stageAgents = (stage.agentIds || []).map((id) => agentById.get(id)).filter(Boolean);
          const execAgent = async (agent) => {
            const stepId = \`\${runId}-s\${stage.stageIndex}-r\${stage.round}-\${agent.id}\`;
            const stepStart = Date.now();
            const handoffPrompt = assemblePrompt(prompt, agent, contextDocs, completedSteps, stage.label, stage.round, topology, replyLanguageDirective);
            const baseStep = {
              stepId,
              agentId: agent.id,
              agentName: agent.name,
              role: agent.role,
              stageIndex: stage.stageIndex,
              stageLabel: stage.label,
              round: stage.round,
              providerId: agent.providerId,
              modelId: agent.modelId,
              handoffPolicy: agent.handoffPolicy,
              systemPrompt: agent.systemPrompt,
              connectionMode: 'local_cli',
              handoffPrompt,
              status: 'running',
              output: '',
              startedAt: new Date(stepStart).toISOString(),
              estimatedTokens: 0,
            };
            emit({ type: 'step_start', step: baseStep });
            try {
              const output = await runSubscriptionCli(agent.providerId, agent.modelId, handoffPrompt);
              const finished = {
                ...baseStep,
                status: 'completed',
                output,
                completedAt: new Date().toISOString(),
                durationMs: Date.now() - stepStart,
                estimatedTokens: Math.ceil(output.length / 4),
              };
              emit({ type: 'step_complete', step: finished });
              return finished;
            } catch (err) {
              const errored = {
                ...baseStep,
                status: 'error',
                error: err instanceof Error ? err.message : String(err),
                completedAt: new Date().toISOString(),
                durationMs: Date.now() - stepStart,
              };
              emit({ type: 'step_error', step: errored });
              return errored;
            }
          };

          const results = stage.parallel
            ? await Promise.all(stageAgents.map(execAgent))
            : [];
          if (!stage.parallel) {
            for (const agent of stageAgents) results.push(await execAgent(agent));
          }
          completedSteps.push(...results);
        }

        const lastDone = [...completedSteps].reverse().find((s) => s.status === 'completed');
        emit({
          type: 'run_complete',
          runId,
          status: lastDone ? 'completed' : 'error',
          completedAt: new Date().toISOString(),
          totalDurationMs: Date.now() - startedAtMs,
          finalOutput: lastDone?.output || '',
        });
        res.end();
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
  });

  server.listen(PORT, '127.0.0.1', () => {
    console.log(\`AntNess Subscription CLI Bridge listening on http://127.0.0.1:\${PORT}\`);
    console.log('Zero API keys needed — uses your signed-in claude, codex, gemini, gh, and ollama CLIs.');
  });
}

async function runHeadlessManifest(filePath) {
  const manifest = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  const agentById = new Map(manifest.agents.map((a) => [a.id, a]));
  const completedSteps = [];
  const startedAt = new Date().toISOString();
  const startMs = Date.now();

  for (const stage of manifest.stages) {
    console.log(\`\\n==> Running \${stage.label}...\`);
    const stageAgents = stage.agentIds.map((id) => agentById.get(id)).filter(Boolean);
    const runOne = async (agent) => {
      const sStart = Date.now();
      const handoffPrompt = assemblePrompt(
        manifest.harness.prompt,
        agent,
        manifest.sharedContext,
        completedSteps,
        stage.label,
        stage.round,
        manifest.harness.topology,
        manifest.harness.replyLanguageDirective
      );
      const output = await runSubscriptionCli(agent.providerId, agent.modelId, handoffPrompt);
      return {
        stepId: \`cli-s\${stage.stageIndex}-\${agent.id}\`,
        agentId: agent.id,
        agentName: agent.name,
        role: agent.role,
        stageIndex: stage.stageIndex,
        stageLabel: stage.label,
        round: stage.round,
        providerId: agent.providerId,
        modelId: agent.modelId,
        handoffPolicy: agent.handoffPolicy,
        systemPrompt: agent.systemPrompt,
        connectionMode: 'local_cli',
        handoffPrompt,
        status: 'completed',
        output,
        completedAt: new Date().toISOString(),
        durationMs: Date.now() - sStart,
        estimatedTokens: Math.ceil(output.length / 4),
      };
    };
    const results = stage.parallel ? await Promise.all(stageAgents.map(runOne)) : [];
    if (!stage.parallel) {
      for (const a of stageAgents) results.push(await runOne(a));
    }
    completedSteps.push(...results);
  }

  const out = {
    id: 'cli-import-' + randomUUID().replace(/-/g, '').slice(0, 12),
    presetName: manifest.harness.name,
    topology: manifest.harness.topology,
    executionMode: 'local_cli',
    prompt: manifest.harness.prompt,
    contextDocTitles: (manifest.sharedContext || []).map((d) => d.title),
    status: 'completed',
    startedAt,
    completedAt: new Date().toISOString(),
    totalDurationMs: Date.now() - startMs,
    steps: completedSteps,
    finalOutput: completedSteps[completedSteps.length - 1]?.output || '',
  };
  fs.writeFileSync('antness-run-result.json', JSON.stringify(out, null, 2));
  console.log('\\nSaved antness-run-result.json — import it into AntNess > Run History.');
}

const args = process.argv.slice(2);
if (args.includes('--serve') || args.length === 0) {
  startBridgeServer();
} else if (args.includes('--manifest')) {
  const idx = args.indexOf('--manifest');
  const filePath = args[idx + 1];
  if (!filePath) {
    console.error('Provide a manifest path: node antness-runner.mjs --manifest ./antness-workflow.json');
    process.exit(1);
  }
  runHeadlessManifest(filePath).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
`;
}

export function parseImportedRunJson(rawJson: string): HarnessRun {
  const parsed = JSON.parse(rawJson) as Partial<HarnessRun>;
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.steps) || !parsed.prompt) {
    throw new Error('Invalid run JSON: expected an AntNess run file containing prompt and steps.');
  }
  return {
    id: String(parsed.id || createId('import')),
    presetName: String(parsed.presetName || 'Imported Subscription Run'),
    topology: parsed.topology || 'sequential',
    executionMode: parsed.executionMode || 'local_cli',
    prompt: String(parsed.prompt),
    contextDocTitles: Array.isArray(parsed.contextDocTitles) ? parsed.contextDocTitles : [],
    status: parsed.status === 'error' || parsed.status === 'stopped' ? parsed.status : 'completed',
    startedAt: String(parsed.startedAt || new Date().toISOString()),
    completedAt: parsed.completedAt ? String(parsed.completedAt) : new Date().toISOString(),
    totalDurationMs: Number(parsed.totalDurationMs || 0),
    steps: parsed.steps.map((s, idx) => ({
      stepId: String(s.stepId || `imp-s${idx}`),
      agentId: String(s.agentId || `agent-${idx}`),
      agentName: String(s.agentName || `Agent ${idx + 1}`),
      role: String(s.role || 'Specialist'),
      stageIndex: Number(s.stageIndex ?? idx),
      stageLabel: String(s.stageLabel || `Stage ${idx + 1}`),
      round: Number(s.round ?? 1),
      providerId: (s.providerId as ProviderId) || 'claude',
      modelId: String(s.modelId || 'Subscription Model'),
      handoffPolicy: s.handoffPolicy || 'full_trace',
      systemPrompt: String(s.systemPrompt || ''),
      connectionMode: s.connectionMode || 'local_cli',
      handoffPrompt: String(s.handoffPrompt || ''),
      status: s.status || 'completed',
      output: String(s.output || ''),
      durationMs: Number(s.durationMs || 0),
      estimatedTokens: Number(s.estimatedTokens || estimateTokens(String(s.output || ''))),
    })),
    finalOutput: String(parsed.finalOutput || ''),
  };
}

export function formatRunAsMarkdown(run: HarnessRun): string {
  const lines: string[] = [
    `# AntNess Run Report — ${run.presetName}`,
    '',
    `- **Run ID:** ${run.id}`,
    `- **Execution Mode:** ${run.executionMode === 'local_cli' ? 'Local Subscription CLI Bridge' : 'Web Subscription Relay'}`,
    `- **Topology:** ${run.topology.replace('_', ' ')}`,
    `- **Status:** ${run.status}`,
    `- **Started:** ${run.startedAt}`,
    `- **Total Duration:** ${(run.totalDurationMs / 1000).toFixed(1)}s`,
    `- **Shared Context Docs:** ${run.contextDocTitles.length > 0 ? run.contextDocTitles.join(', ') : 'None'}`,
    '',
    '## Task Brief',
    '',
    run.prompt,
    '',
    '## Subscription Agent Trace',
    '',
  ];

  for (const step of run.steps) {
    lines.push(
      `### Stage ${step.stageIndex + 1} · Round ${step.round} · ${step.agentName} — ${step.role} (${step.providerId} / ${step.modelId})`
    );
    lines.push('');
    if (step.status === 'skipped') {
      lines.push('_Step skipped._');
    } else if (step.status === 'error') {
      lines.push(`**Error:** ${step.error ?? 'Unknown error'}`);
    } else {
      lines.push(step.output || '_No output recorded._');
    }
    lines.push('');
  }

  if (run.finalOutput) {
    lines.push('## Final Synthesized Deliverable', '', run.finalOutput, '');
  }

  return lines.join('\n');
}
