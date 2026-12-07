import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SUBSCRIBED_PLANS, HARNESS_PRESETS } from '../data/presets';
import { createRelayRunSession, submitRelayStepOutput } from './harnessEngine';
import {
  deriveLiveActivitySnapshot,
  extractOutputPreview,
  formatElapsedClock,
} from './activityMonitor';

test('deriveLiveActivitySnapshot builds standby overview with upstream dependencies when idle', () => {
  const preset = HARNESS_PRESETS[0]; // Sequential 3-agent Architecture Review Board
  const snapshot = deriveLiveActivitySnapshot({
    preset,
    plans: DEFAULT_SUBSCRIBED_PLANS,
    prompt: preset.defaultPrompt,
    activeRun: null,
    dispatchedStepIds: new Set(),
  });

  assert.equal(snapshot.runState, 'idle');
  assert.equal(snapshot.totalSteps, 3);
  assert.equal(snapshot.completedSteps, 0);
  assert.equal(snapshot.items[0].state, 'standby');
  assert.deepEqual(snapshot.items[0].waitingOnNames, []);
  assert.deepEqual(snapshot.items[1].waitingOnNames, ['Systems Architect']);
  assert.deepEqual(snapshot.items[2].waitingOnNames, ['Adversarial Reviewer']);
});

test('deriveLiveActivitySnapshot tracks ready_to_send -> working_in_tab -> completed handoff progression', () => {
  const preset = HARNESS_PRESETS[0];
  const run = createRelayRunSession(preset, preset.defaultPrompt, [], DEFAULT_SUBSCRIBED_PLANS);
  const step1Id = run.steps[0].stepId;

  const beforeDispatch = deriveLiveActivitySnapshot({
    preset,
    plans: DEFAULT_SUBSCRIBED_PLANS,
    prompt: preset.defaultPrompt,
    activeRun: run,
    dispatchedStepIds: new Set(),
  });
  assert.equal(beforeDispatch.runState, 'active');
  assert.equal(beforeDispatch.items[0].state, 'ready_to_send');
  assert.equal(beforeDispatch.items[1].state, 'queued');
  assert.deepEqual(beforeDispatch.items[1].waitingOnNames, ['Systems Architect']);

  const afterDispatch = deriveLiveActivitySnapshot({
    preset,
    plans: DEFAULT_SUBSCRIBED_PLANS,
    prompt: preset.defaultPrompt,
    activeRun: run,
    dispatchedStepIds: new Set([step1Id]),
  });
  assert.equal(afterDispatch.items[0].state, 'working_in_tab');

  const afterStage1 = submitRelayStepOutput(
    run,
    step1Id,
    '# Architecture Proposal\nUse partitioned queues with idempotency keys.',
    []
  );
  const stage2Snap = deriveLiveActivitySnapshot({
    preset,
    plans: DEFAULT_SUBSCRIBED_PLANS,
    prompt: preset.defaultPrompt,
    activeRun: afterStage1,
    dispatchedStepIds: new Set([step1Id]),
  });

  assert.equal(stage2Snap.completedSteps, 1);
  assert.equal(stage2Snap.progressPercent, 33);
  assert.equal(stage2Snap.currentStageNumber, 2);
  assert.equal(stage2Snap.items[0].state, 'completed');
  assert.equal(
    stage2Snap.items[0].outputPreview,
    'Use partitioned queues with idempotency keys.'
  );
  assert.equal(stage2Snap.items[1].state, 'ready_to_send');
  assert.deepEqual(stage2Snap.items[1].handoffFromNames, ['Systems Architect']);
});

test('deriveLiveActivitySnapshot shows parallel council panelists running concurrently while judge queues on all', () => {
  const councilPreset = HARNESS_PRESETS[1];
  const run = createRelayRunSession(
    councilPreset,
    councilPreset.defaultPrompt,
    [],
    DEFAULT_SUBSCRIBED_PLANS
  );

  const snap = deriveLiveActivitySnapshot({
    preset: councilPreset,
    plans: DEFAULT_SUBSCRIBED_PLANS,
    prompt: councilPreset.defaultPrompt,
    activeRun: run,
    dispatchedStepIds: new Set([run.steps[0].stepId]),
  });

  assert.equal(snap.activeSteps, 3);
  assert.equal(snap.items[0].state, 'working_in_tab');
  assert.equal(snap.items[1].state, 'ready_to_send');
  assert.equal(snap.items[2].state, 'ready_to_send');
  const judgeItem = snap.items[3];
  assert.equal(judgeItem.state, 'queued');
  assert.equal(judgeItem.waitingOnNames.length, 3);
});

test('extractOutputPreview and formatElapsedClock format cleanly', () => {
  assert.equal(
    extractOutputPreview('## Summary\n- **Idempotency** via `Redis` locks.'),
    'Idempotency via Redis locks.'
  );
  assert.equal(formatElapsedClock(0), '00:00');
  assert.equal(formatElapsedClock(65_400), '01:05');
});
