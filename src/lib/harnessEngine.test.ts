import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExecutionPlan,
  buildLocalRunnerScript,
  buildSubscriptionHandoffPacket,
  buildSubscriptionManifest,
  createRelayRunSession,
  estimateTokens,
  formatRunAsMarkdown,
  parseImportedRunJson,
  submitRelayStepOutput,
  validateHarnessBeforeRun,
} from './harnessEngine';
import {
  DEFAULT_CONTEXT_DOCS,
  DEFAULT_SUBSCRIBED_PLANS,
  HARNESS_PRESETS,
  SEEDED_RUN_HISTORY,
} from '../data/presets';

test('buildExecutionPlan creates ordered stages across all four topologies', () => {
  const seq = buildExecutionPlan(HARNESS_PRESETS[0].agents, 'sequential', 1);
  assert.equal(seq.length, 3);
  assert.deepEqual(
    seq.map((s) => s.agentIds),
    [['agent-architect'], ['agent-critic'], ['agent-synthesizer']]
  );

  const council = buildExecutionPlan(HARNESS_PRESETS[1].agents, 'parallel_council', 1);
  assert.equal(council.length, 2);
  assert.equal(council[0].parallel, true);
  assert.equal(council[0].agentIds.length, 3);
  assert.deepEqual(council[1].agentIds, ['agent-c-judge']);

  const debate = buildExecutionPlan(HARNESS_PRESETS[2].agents, 'debate', 2);
  assert.equal(debate.length, 5);

  const router = buildExecutionPlan(HARNESS_PRESETS[3].agents, 'router', 1);
  assert.equal(router.length, 3);
  assert.equal(router[1].parallel, true);
});

test('createRelayRunSession and submitRelayStepOutput advance sequential stages and assemble handoffs', () => {
  const preset = HARNESS_PRESETS[0];
  let run = createRelayRunSession(
    preset,
    'Design a zero-downtime webhook queue',
    DEFAULT_CONTEXT_DOCS,
    DEFAULT_SUBSCRIBED_PLANS
  );

  assert.equal(run.status, 'in_progress');
  assert.equal(run.steps[0].status, 'awaiting_input');
  assert.equal(run.steps[1].status, 'pending');
  assert.match(run.steps[0].handoffPrompt, /Production Engineering Guardrails/);
  assert.doesNotMatch(run.steps[0].handoffPrompt, /API Latency & Reliability Targets/);

  // Complete Stage 1 (Gemini Systems Architect)
  run = submitRelayStepOutput(
    run,
    run.steps[0].stepId,
    'Use a transactional inbox table with SKIP LOCKED.',
    DEFAULT_CONTEXT_DOCS
  );
  assert.equal(run.steps[0].status, 'completed');
  assert.equal(run.steps[1].status, 'awaiting_input');
  assert.match(run.steps[1].handoffPrompt, /PREVIOUS STAGE HANDOFF/);
  assert.match(run.steps[1].handoffPrompt, /SKIP LOCKED/);

  // Complete Stage 2 (Claude Adversarial Reviewer)
  run = submitRelayStepOutput(
    run,
    run.steps[1].stepId,
    'Handle out-of-order deliveries with deferred retries.',
    DEFAULT_CONTEXT_DOCS
  );
  assert.equal(run.steps[2].status, 'awaiting_input');
  assert.match(run.steps[2].handoffPrompt, /PRIOR HARNESS TRACE/);
  assert.match(run.steps[2].handoffPrompt, /SKIP LOCKED/);
  assert.match(run.steps[2].handoffPrompt, /out-of-order deliveries/);

  // Complete Stage 3 (ChatGPT Final Synthesizer)
  run = submitRelayStepOutput(
    run,
    run.steps[2].stepId,
    'Final spec: transactional inbox + deferred retry queue.',
    DEFAULT_CONTEXT_DOCS
  );
  assert.equal(run.status, 'completed');
  assert.equal(run.finalOutput, 'Final spec: transactional inbox + deferred retry queue.');
});

test('parallel council waits until all parallel panelists complete before unlocking the Judge stage', () => {
  const preset = HARNESS_PRESETS[1];
  let run = createRelayRunSession(
    preset,
    'Compare SQLite vs Postgres',
    DEFAULT_CONTEXT_DOCS,
    DEFAULT_SUBSCRIBED_PLANS
  );

  // All 3 panelists start in awaiting_input simultaneously; judge is pending
  assert.equal(run.steps[0].status, 'awaiting_input');
  assert.equal(run.steps[1].status, 'awaiting_input');
  assert.equal(run.steps[2].status, 'awaiting_input');
  assert.equal(run.steps[3].status, 'pending');

  run = submitRelayStepOutput(run, run.steps[0].stepId, 'SQLite is simplest.', DEFAULT_CONTEXT_DOCS);
  assert.equal(run.steps[3].status, 'pending');

  run = submitRelayStepOutput(run, run.steps[1].stepId, 'Postgres wins for migrations.', DEFAULT_CONTEXT_DOCS);
  assert.equal(run.steps[3].status, 'pending');

  // Skip third panelist (e.g., hit message cap) -> Judge should now unlock with first two outputs
  run = submitRelayStepOutput(run, run.steps[2].stepId, '', DEFAULT_CONTEXT_DOCS, { skipped: true });
  assert.equal(run.steps[2].status, 'skipped');
  assert.equal(run.steps[3].status, 'awaiting_input');
  assert.match(run.steps[3].handoffPrompt, /SQLite is simplest/);
  assert.match(run.steps[3].handoffPrompt, /Postgres wins for migrations/);
});

test('buildSubscriptionManifest, buildLocalRunnerScript, and parseImportedRunJson work cleanly with zero API keys', () => {
  const manifest = buildSubscriptionManifest(
    DEFAULT_SUBSCRIBED_PLANS,
    HARNESS_PRESETS[0],
    DEFAULT_CONTEXT_DOCS,
    'Build a multi-agent subscription workflow'
  );
  const parsed = JSON.parse(manifest);
  assert.equal(parsed.mode, 'subscription-only-no-api-keys');
  assert.equal(parsed.agents.length, 3);
  assert.doesNotMatch(manifest, /OPENAI_API_KEY|ANTHROPIC_API_KEY|GEMINI_API_KEY/);

  const script = buildLocalRunnerScript();
  assert.match(script, /execFile/);
  assert.match(script, /127\.0\.0\.1/);
  assert.doesNotMatch(script, /API_KEY/);

  const imported = parseImportedRunJson(JSON.stringify(SEEDED_RUN_HISTORY[0]));
  assert.equal(imported.id, SEEDED_RUN_HISTORY[0].id);
  assert.equal(imported.steps.length, 3);

  const md = formatRunAsMarkdown(imported);
  assert.match(md, /Local Subscription CLI Bridge/);
  assert.ok(estimateTokens(md) > 100);
});

test('validateHarnessBeforeRun rejects empty brief or insufficient agents', () => {
  const empty = validateHarnessBeforeRun('   ', HARNESS_PRESETS[0].agents, 'sequential');
  assert.equal(empty.valid, false);
  const packet = buildSubscriptionHandoffPacket({
    taskBrief: 'Audit auth flow',
    agent: HARNESS_PRESETS[0].agents[0],
    topology: 'sequential',
    stageLabel: '1. Systems Architect',
    round: 1,
    contextDocs: DEFAULT_CONTEXT_DOCS,
    completedSteps: [],
  });
  assert.match(packet, /\[TASK BRIEF\]/);
});
