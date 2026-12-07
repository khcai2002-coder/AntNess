import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SUBSCRIBED_PLANS, HARNESS_PRESETS } from '../data/presets';
import { deriveLiveActivitySnapshot } from './activityMonitor';
import { buildExecutionPlan, createRelayRunSession, submitRelayStepOutput } from './harnessEngine';
import {
  buildWorkflowCanvasGraph,
  deriveReviewTaskProgress,
  mapActivityStateToVisualStatus,
} from './workflowCanvasLayout';

test('mapActivityStateToVisualStatus maps every live state to Image 2 canonical status', () => {
  assert.equal(mapActivityStateToVisualStatus('standby'), 'draft');
  assert.equal(mapActivityStateToVisualStatus('queued'), 'draft');
  assert.equal(mapActivityStateToVisualStatus('ready_to_send'), 'in_review');
  assert.equal(mapActivityStateToVisualStatus('working_in_tab'), 'in_progress');
  assert.equal(mapActivityStateToVisualStatus('running_cli'), 'in_progress');
  assert.equal(mapActivityStateToVisualStatus('completed'), 'completed');
  assert.equal(mapActivityStateToVisualStatus('error'), 'error');
});

test('buildWorkflowCanvasGraph builds sequential nodes with embedded models and active Bezier edges', () => {
  const preset = HARNESS_PRESETS[0]; // 3 sequential stages
  const stages = buildExecutionPlan(preset.agents, preset.topology, preset.maxRounds);
  let run = createRelayRunSession(preset, 'Build webhook queue', [], DEFAULT_SUBSCRIBED_PLANS);
  run = submitRelayStepOutput(run, run.steps[0].stepId, 'Stage 1 blueprint', []);

  const snapshot = deriveLiveActivitySnapshot({
    preset,
    plans: DEFAULT_SUBSCRIBED_PLANS,
    prompt: run.prompt,
    activeRun: run,
    dispatchedStepIds: new Set([run.steps[1].stepId]),
  });

  const graph = buildWorkflowCanvasGraph({
    stages,
    items: snapshot.items,
    runState: snapshot.runState,
  });

  // Trigger + 3 agents + Deliverable = 5 nodes; model badges are embedded inside agent cards
  assert.equal(graph.nodes.length, 5);
  assert.equal(graph.subNodes.length, 0);
  // 4 sequential edges: trigger->s1, s1->s2, s2->s3, s3->deliverable
  assert.equal(graph.edges.length, 4);
  assert.equal(graph.edges[0].status, 'completed');
  assert.equal(graph.edges[1].status, 'active');
  assert.ok(graph.edges[1].path.startsWith('M '));
  assert.ok(graph.width > 800);
  assert.ok(graph.height >= 180);
});

test('buildWorkflowCanvasGraph creates fan-out and fan-in Bezier edges for parallel council', () => {
  const preset = HARNESS_PRESETS[1]; // Parallel council (3 panelists -> 1 judge)
  const stages = buildExecutionPlan(preset.agents, preset.topology, preset.maxRounds);
  const snapshot = deriveLiveActivitySnapshot({
    preset,
    plans: DEFAULT_SUBSCRIBED_PLANS,
    prompt: preset.defaultPrompt,
    activeRun: null,
    dispatchedStepIds: new Set(),
  });

  const graph = buildWorkflowCanvasGraph({
    stages,
    items: snapshot.items,
    runState: snapshot.runState,
  });

  // Trigger + 3 parallel panelists + 1 judge + Deliverable = 6 nodes
  assert.equal(graph.nodes.length, 6);
  // Edges: trigger->3 panelists (3) + 3 panelists->judge (3) + judge->deliverable (1) = 7
  assert.equal(graph.edges.length, 7);
  // Parallel panelists share identical X coordinate and distinct Y coordinates
  const panelNodes = graph.nodes.filter((n) => n.kind === 'agent' && n.stageIndex === 0);
  assert.equal(panelNodes.length, 3);
  assert.equal(panelNodes[0].x, panelNodes[1].x);
  assert.ok(panelNodes[1].y > panelNodes[0].y);
  assert.ok(panelNodes[2].y > panelNodes[1].y);
});

test('deriveReviewTaskProgress summarizes task states and drives idle canvas overrides', () => {
  const summary = deriveReviewTaskProgress([
    { status: 'completed', assignedAgentName: 'Product & Architecture Planner' },
    { status: 'in_review', assignedAgentName: 'Full-Stack Code Builder' },
    { status: 'in_progress', assignedAgentName: 'UX & Code Review Judge' },
    { status: 'draft', assignedAgentName: 'UX & Code Review Judge' },
  ]);

  assert.equal(summary.completedCount, 1);
  assert.equal(summary.totalCount, 4);
  assert.equal(summary.progressPercent, 25);
  assert.equal(summary.overallStatus, 'in_progress');
  assert.equal(summary.agentStatusByName['product & architecture planner'], 'completed');
  assert.equal(summary.agentStatusByName['full-stack code builder'], 'in_review');
  assert.equal(summary.agentStatusByName['ux & code review judge'], 'in_progress');
});
