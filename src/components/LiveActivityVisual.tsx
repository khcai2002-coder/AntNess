import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileCheck2,
  Hexagon,
  ListChecks,
  Moon,
  Plus,
  SlidersHorizontal,
  Sun,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  deriveLiveActivitySnapshot,
  formatElapsedClock,
  type AgentActivityItem,
} from '../lib/activityMonitor';
import { buildExecutionPlan } from '../lib/harnessEngine';
import {
  buildWorkflowCanvasGraph,
  deriveReviewTaskProgress,
  type VisualStatusKind,
} from '../lib/workflowCanvasLayout';
import { useLanguage } from '../lib/LanguageContext';
import type { TranslationKey } from '../lib/i18n';
import { useWorkspaceText } from '../lib/workspaceI18n';
import type {
  ExecutionMode,
  HandoffPolicy,
  HarnessAgent,
  HarnessPreset,
  HarnessRun,
  ProjectReviewTask,
  ProviderId,
  SubscribedPlan,
  ThinkingDepth,
  TopologyMode,
  UiMode,
} from '../types/harness';
import { WorkflowStatusBadge, WorkflowStatusGlyph } from './WorkflowStatusBadge';

export interface MindmapTopologyControls {
  topology: TopologyMode;
  maxRounds: number;
  executionMode: ExecutionMode;
  onUpdatePreset: (updates: Partial<HarnessPreset>) => void;
  onChangeExecutionMode: (mode: ExecutionMode) => void;
}

interface LiveActivityVisualProps {
  preset: HarnessPreset;
  plans: SubscribedPlan[];
  prompt: string;
  activeRun: HarnessRun | null;
  dispatchedStepIds?: Set<string>;
  onFocusStep?: (stepId: string) => void;
  onSelectAgent: (agentId: string) => void;
  onMarkDispatched?: (stepId: string) => void;
  uiMode?: UiMode;
  selectedAgentId?: string;
  // Optional Review Board Task Progress Flow integration
  headerTitle?: string;
  reviewTasks?: ProjectReviewTask[];
  onSelectReviewTask?: (taskId: string) => void;
  // Interactive Workflow Mindmap Editor props (integrates Agent Roster + Agent Inspector)
  editable?: boolean;
  designOnly?: boolean;
  topologyControls?: MindmapTopologyControls;
  sharedInstructions?: string;
  onChangeSharedInstructions?: (value: string) => void;
  onChangePrompt?: (value: string) => void;
  onAddAgent?: (agent: Omit<HarnessAgent, 'id'>) => void;
  onUpdateAgent?: (agentId: string, updates: Partial<HarnessAgent>) => void;
  onDeleteAgent?: (agentId: string) => void;
  onMoveAgent?: (agentId: string, direction: 'up' | 'down') => void;
}

const TOPOLOGIES: Array<{
  id: TopologyMode;
  labelKey: TranslationKey;
}> = [
  { id: 'sequential', labelKey: 'topologySequential' },
  { id: 'parallel_council', labelKey: 'topologyParallelCouncil' },
  { id: 'debate', labelKey: 'topologyDebate' },
  { id: 'router', labelKey: 'topologyRouter' },
];

const PROVIDER_THEME: Record<
  ProviderId,
  { short: string; bgLight: string; bgDark: string; textLight: string; textDark: string; avatarBg: string }
> = {
  gemini: {
    short: 'G',
    bgLight: 'bg-blue-50 border-blue-200',
    bgDark: 'bg-blue-950/60 border-blue-700/60',
    textLight: 'text-blue-700',
    textDark: 'text-blue-300',
    avatarBg: 'bg-blue-600 text-white',
  },
  chatgpt: {
    short: 'GP',
    bgLight: 'bg-emerald-50 border-emerald-200',
    bgDark: 'bg-emerald-950/60 border-emerald-700/60',
    textLight: 'text-emerald-700',
    textDark: 'text-emerald-300',
    avatarBg: 'bg-emerald-600 text-white',
  },
  claude: {
    short: 'C',
    bgLight: 'bg-amber-50 border-amber-200',
    bgDark: 'bg-amber-950/60 border-amber-700/60',
    textLight: 'text-amber-700',
    textDark: 'text-amber-300',
    avatarBg: 'bg-amber-600 text-white',
  },
  perplexity: {
    short: 'Px',
    bgLight: 'bg-cyan-50 border-cyan-200',
    bgDark: 'bg-cyan-950/60 border-cyan-700/60',
    textLight: 'text-cyan-700',
    textDark: 'text-cyan-300',
    avatarBg: 'bg-cyan-600 text-white',
  },
  copilot: {
    short: 'GH',
    bgLight: 'bg-slate-100 border-slate-300',
    bgDark: 'bg-slate-800 border-slate-600',
    textLight: 'text-slate-700',
    textDark: 'text-slate-200',
    avatarBg: 'bg-slate-800 text-white',
  },
  ollama: {
    short: 'OL',
    bgLight: 'bg-zinc-100 border-zinc-300',
    bgDark: 'bg-zinc-800 border-zinc-600',
    textLight: 'text-zinc-700',
    textDark: 'text-zinc-200',
    avatarBg: 'bg-zinc-700 text-white',
  },
};

type PanelView = 'progress' | 'edit_agent' | 'add_agent' | 'edit_trigger';

const EMPTY_STEP_SET = new Set<string>();
const NOOP_STEP_FN = () => {};

export function LiveActivityVisual({
  preset,
  plans,
  prompt,
  activeRun,
  dispatchedStepIds = EMPTY_STEP_SET,
  onFocusStep = NOOP_STEP_FN,
  onSelectAgent,
  onMarkDispatched = NOOP_STEP_FN,
  uiMode = 'easy',
  selectedAgentId,
  headerTitle,
  reviewTasks,
  onSelectReviewTask,
  editable = false,
  designOnly = false,
  topologyControls,
  sharedInstructions,
  onChangeSharedInstructions,
  onChangePrompt,
  onAddAgent,
  onUpdateAgent,
  onDeleteAgent,
  onMoveAgent,
}: LiveActivityVisualProps) {
  const { t } = useLanguage();
  const wt = useWorkspaceText();
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [canvasTheme, setCanvasTheme] = useState<'dark' | 'light'>(() =>
    uiMode === 'pro' ? 'dark' : 'light'
  );
  const [userOverrodeTheme, setUserOverrodeTheme] = useState(false);

  // Interactive Mindmap Inspector State
  const [panelView, setPanelView] = useState<PanelView>(() =>
    designOnly ? 'edit_agent' : 'progress'
  );
  const [internalSelectedAgentId, setInternalSelectedAgentId] = useState<string>(
    selectedAgentId ?? preset.agents[0]?.id ?? ''
  );

  // Add AI Node Form State
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('');
  const [newProvider, setNewProvider] = useState<ProviderId>('claude');
  const [newModel, setNewModel] = useState('Claude Sonnet 4.5');
  const [newSystemPrompt, setNewSystemPrompt] = useState('');
  const [addError, setAddError] = useState('');

  useEffect(() => {
    if (!userOverrodeTheme) {
      setCanvasTheme(uiMode === 'pro' ? 'dark' : 'light');
    }
  }, [uiMode, userOverrodeTheme]);

  useEffect(() => {
    if (selectedAgentId) {
      setInternalSelectedAgentId(selectedAgentId);
    }
  }, [selectedAgentId]);

  useEffect(() => {
    setInternalSelectedAgentId(preset.agents[0]?.id ?? '');
    setPanelView(designOnly ? 'edit_agent' : 'progress');
  }, [preset.id, designOnly]);

  const planById = useMemo(
    () => new Map(plans.map((plan) => [plan.id, plan])),
    [plans]
  );

  const stages = useMemo(
    () => buildExecutionPlan(preset.agents, preset.topology, preset.maxRounds),
    [preset.agents, preset.topology, preset.maxRounds]
  );

  const snapshot = useMemo(
    () =>
      deriveLiveActivitySnapshot({
        preset,
        plans,
        prompt,
        activeRun,
        dispatchedStepIds,
      }),
    [preset, plans, prompt, activeRun, dispatchedStepIds]
  );

  const reviewProgress = useMemo(
    () =>
      !designOnly && !activeRun && reviewTasks && reviewTasks.length > 0
        ? deriveReviewTaskProgress(reviewTasks)
        : null,
    [designOnly, activeRun, reviewTasks]
  );

  const agentStatusOverrides = useMemo(() => {
    if (!reviewProgress) return undefined;
    const map: Record<string, VisualStatusKind> = {};
    for (const agent of preset.agents) {
      const byName =
        reviewProgress.agentStatusByName[agent.name.trim().toLowerCase()];
      if (byName) {
        map[agent.id] = byName;
      } else if (reviewTasks) {
        const providerTasks = reviewTasks.filter(
          (rt) => rt.assignedProviderId === agent.providerId
        );
        if (providerTasks.length > 0) {
          map[agent.id] = deriveReviewTaskProgress(providerTasks).overallStatus;
        }
      }
    }
    return map;
  }, [reviewProgress, preset.agents, reviewTasks]);

  const graph = useMemo(
    () =>
      buildWorkflowCanvasGraph({
        stages,
        items: snapshot.items,
        runState: snapshot.runState,
        agentStatusOverrides,
      }),
    [stages, snapshot.items, snapshot.runState, agentStatusOverrides]
  );

  useEffect(() => {
    if (snapshot.runState !== 'active') return;
    setNowMs(Date.now());
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [snapshot.runState, activeRun?.id]);

  const totalElapsedMs = useMemo(() => {
    if (!activeRun) return 0;
    if (activeRun.status === 'completed' || activeRun.status === 'stopped') {
      return activeRun.totalDurationMs;
    }
    const startMs = new Date(activeRun.startedAt).getTime();
    return Number.isNaN(startMs) ? 0 : Math.max(0, nowMs - startMs);
  }, [activeRun, nowMs]);

  const effectiveSelectedAgentId = selectedAgentId ?? internalSelectedAgentId;
  const selectedAgent =
    preset.agents.find((a) => a.id === effectiveSelectedAgentId) ??
    preset.agents[0] ??
    null;
  const selectedAgentIndex = selectedAgent
    ? preset.agents.findIndex((a) => a.id === selectedAgent.id)
    : -1;
  const selectedAgentActiveStep = useMemo(() => {
    if (!selectedAgent) return null;
    return (
      snapshot.items.find(
        (item) => item.agentId === selectedAgent.id && item.stepId
      ) ?? null
    );
  }, [snapshot.items, selectedAgent]);

  const disabledAgents = useMemo(
    () => preset.agents.filter((a) => !a.enabled),
    [preset.agents]
  );

  const visualStatusLabel = (status: VisualStatusKind): string => {
    switch (status) {
      case 'completed':
        return t('visualStatusCompleted');
      case 'in_progress':
        return t('visualStatusInProgress');
      case 'in_review':
        return t('visualStatusInReview');
      case 'error':
        return t('visualStatusError');
      default:
        return t('visualStatusDraft');
    }
  };

  const overallVisualStatus: VisualStatusKind = useMemo(() => {
    if (reviewProgress) return reviewProgress.overallStatus;
    if (snapshot.runState === 'completed') return 'completed';
    if (snapshot.runState === 'error') return 'error';
    if (snapshot.runState === 'idle') return 'draft';
    const hasWorking = snapshot.items.some(
      (i) => i.state === 'working_in_tab' || i.state === 'running_cli'
    );
    if (hasWorking) return 'in_progress';
    const hasReview = snapshot.items.some((i) => i.state === 'ready_to_send');
    if (hasReview) return 'in_review';
    return 'in_progress';
  }, [snapshot, reviewProgress]);

  const activeItems = snapshot.items.filter(
    (item) =>
      item.state === 'ready_to_send' ||
      item.state === 'working_in_tab' ||
      item.state === 'running_cli'
  );

  const activeProviderNames = useMemo(() => {
    if (activeItems.length > 0) {
      return Array.from(new Set(activeItems.map((a) => a.providerName)));
    }
    if (reviewProgress && reviewTasks) {
      const activeIds = new Set<ProviderId>();
      for (const task of reviewTasks) {
        if (task.status === 'in_progress' || task.status === 'in_review') {
          activeIds.add(task.assignedProviderId);
        }
      }
      return Array.from(activeIds).map(
        (pid) => planById.get(pid)?.name ?? pid
      );
    }
    return [];
  }, [activeItems, reviewProgress, reviewTasks, planById]);

  // Deduplicated AI team list for bottom avatar chips
  const teamMembers = useMemo(() => {
    const seen = new Set<ProviderId>();
    const result: Array<{
      providerId: ProviderId;
      name: string;
      isActive: boolean;
      allDone: boolean;
    }> = [];
    for (const item of snapshot.items) {
      if (seen.has(item.providerId)) continue;
      seen.add(item.providerId);
      if (reviewProgress && reviewTasks) {
        const providerTasks = reviewTasks.filter(
          (rt) => rt.assignedProviderId === item.providerId
        );
        const isActive = providerTasks.some(
          (rt) => rt.status === 'in_progress' || rt.status === 'in_review'
        );
        const allDone =
          providerTasks.length > 0 &&
          providerTasks.every((rt) => rt.status === 'completed');
        result.push({
          providerId: item.providerId,
          name: item.providerName,
          isActive,
          allDone,
        });
      } else {
        const matching = snapshot.items.filter((i) => i.providerId === item.providerId);
        const isActive = matching.some(
          (i) =>
            i.state === 'ready_to_send' ||
            i.state === 'working_in_tab' ||
            i.state === 'running_cli'
        );
        const allDone =
          matching.length > 0 && matching.every((i) => i.state === 'completed');
        result.push({
          providerId: item.providerId,
          name: item.providerName,
          isActive,
          allDone,
        });
      }
    }
    return result;
  }, [snapshot.items, reviewProgress, reviewTasks]);

  const getStepElapsedMs = (item: AgentActivityItem): number | null => {
    if (item.durationMs !== undefined && item.durationMs > 0) return item.durationMs;
    if (
      item.startedAt &&
      (item.state === 'ready_to_send' ||
        item.state === 'working_in_tab' ||
        item.state === 'running_cli')
    ) {
      const startMs = new Date(item.startedAt).getTime();
      return Number.isNaN(startMs) ? null : Math.max(0, nowMs - startMs);
    }
    return null;
  };

  const isDark = canvasTheme === 'dark';

  const handleToggleCanvasTheme = () => {
    setUserOverrodeTheme(true);
    setCanvasTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleClickAgentNode = (agentId: string, stepId?: string) => {
    setInternalSelectedAgentId(agentId);
    onSelectAgent(agentId);
    if (editable) {
      setPanelView('edit_agent');
    } else if (stepId) {
      onFocusStep(stepId);
    }
  };

  const handleNewProviderChange = (providerId: ProviderId) => {
    setNewProvider(providerId);
    const plan = planById.get(providerId);
    if (plan) {
      setNewModel(plan.defaultModel);
    }
  };

  const handleCreateAgent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddAgent) return;
    if (!newName.trim() || !newRole.trim()) {
      setAddError(t('addAgentError'));
      return;
    }
    onAddAgent({
      name: newName.trim(),
      role: newRole.trim(),
      providerId: newProvider,
      modelId: newModel,
      systemPrompt:
        newSystemPrompt.trim() ||
        `You are the ${newRole.trim()}. Deliver crisp, actionable analysis tailored to your specialty.`,
      handoffPolicy: 'full_trace',
      thinkingDepth: 'medium',
      enabled: true,
      isJudge: false,
    });
    setNewName('');
    setNewRole('');
    setNewSystemPrompt('');
    setAddError('');
    setPanelView(designOnly ? 'edit_agent' : 'progress');
  };

  const handoffPolicyShort = (policy: HandoffPolicy): string => {
    if (policy === 'full_trace') return t('handoffFullTrace');
    if (policy === 'previous_output') return t('handoffPreviousOutput');
    return t('handoffSharedOnly');
  };

  const isEditingAnyNode =
    panelView === 'edit_agent' ||
    panelView === 'add_agent' ||
    panelView === 'edit_trigger';

  return (
    <section
      aria-label={headerTitle ?? (editable ? wt('workflowMindmapTitle') : t('activityBoardTitle'))}
      data-testid="live-activity-visual"
      className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch"
    >
      {/* LEFT (8 cols): Interactive n8n-Style Workflow Mindmap Canvas */}
      <div className="xl:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col">
        {/* Canvas Toolbar */}
        <div className="px-4 py-3 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 whitespace-nowrap">
              {headerTitle ?? (editable ? wt('workflowMindmapTitle') : t('activityBoardTitle'))}
            </h2>
            {!designOnly && (
              <WorkflowStatusBadge
                status={overallVisualStatus}
                label={visualStatusLabel(overallVisualStatus)}
                compact
              />
            )}
            <span className="text-xs font-mono tabular-nums text-slate-400 whitespace-nowrap">
              {stages.length} {stages.length === 1 ? t('stageSingular') : t('stagePlural')} ·{' '}
              {preset.agents.filter((a) => a.enabled).length} AI
            </span>
            {!designOnly && activeRun && (
              <span className="font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                · {formatElapsedClock(totalElapsedMs)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {editable && onAddAgent && (
              <button
                type="button"
                data-testid="mindmap-add-agent-btn"
                onClick={() =>
                  setPanelView((prev) =>
                    prev === 'add_agent' ? 'edit_agent' : 'add_agent'
                  )
                }
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                  panelView === 'add_agent'
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t('addAgent')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleCanvasTheme}
              data-testid="canvas-theme-toggle"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              {isDark ? (
                <Sun className="h-3.5 w-3.5 text-amber-500" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-slate-600" />
              )}
              <span>{isDark ? t('canvasThemeLight') : t('canvasThemeDark')}</span>
            </button>
          </div>
        </div>

        {/* Integrated Topology & Subscription Execution Mode Controls */}
        {topologyControls && (
          <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/75 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Orchestration topology"
                className="flex flex-wrap items-center gap-1 p-0.5 bg-slate-200/70 rounded-md"
              >
                {TOPOLOGIES.map((topo) => (
                  <button
                    key={topo.id}
                    type="button"
                    onClick={() =>
                      topologyControls.onUpdatePreset({ topology: topo.id })
                    }
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                      topologyControls.topology === topo.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t(topo.labelKey)}
                  </button>
                ))}
              </div>

              {topologyControls.topology === 'debate' && (
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="debate-rounds"
                    className="text-xs font-medium text-slate-600 whitespace-nowrap"
                  >
                    {t('rounds')}
                  </label>
                  <select
                    id="debate-rounds"
                    value={topologyControls.maxRounds}
                    onChange={(e) =>
                      topologyControls.onUpdatePreset({
                        maxRounds: Number(e.target.value),
                      })
                    }
                    className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value={1}>1</option>
                    <option value={2}>2</option>
                    <option value={3}>3</option>
                  </select>
                </div>
              )}
            </div>

            <div
              role="group"
              aria-label="Subscription execution mode"
              className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-md"
            >
              <button
                type="button"
                onClick={() => topologyControls.onChangeExecutionMode('web_relay')}
                className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap transition-colors ${
                  topologyControls.executionMode === 'web_relay'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t('modeWebRelay')}
              </button>
              <button
                type="button"
                onClick={() => topologyControls.onChangeExecutionMode('local_cli')}
                className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap transition-colors ${
                  topologyControls.executionMode === 'local_cli'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t('modeLocalCli')}
              </button>
            </div>
          </div>
        )}

        {/* Dotted n8n Mindmap Canvas Viewport */}
        {snapshot.items.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-3 text-sm text-slate-500">
            <p>{t('enableAgentPrompt')}</p>
            {editable && onAddAgent && (
              <button
                type="button"
                onClick={() => setPanelView('add_agent')}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t('addAgent')}</span>
              </button>
            )}
          </div>
        ) : (
          <div
            data-testid="n8n-workflow-canvas"
            data-theme={canvasTheme}
            className={`relative flex-1 flex items-center overflow-x-auto ${
              isDark ? 'workflow-dots-dark' : 'workflow-dots-light'
            }`}
          >
            <div
              className="relative mx-auto shrink-0"
              style={{ width: `${graph.width}px`, height: `${graph.height}px` }}
            >
              {/* SVG Layer: Smooth Bezier Flow Edges + Sub-node Dashed Connectors */}
              <svg
                width={graph.width}
                height={graph.height}
                viewBox={`0 0 ${graph.width} ${graph.height}`}
                className="absolute inset-0 pointer-events-none"
                aria-hidden="true"
              >
                <defs>
                  <marker
                    id="arrow-idle-dark"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#64748B" />
                  </marker>
                  <marker
                    id="arrow-idle-light"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#94A3B8" />
                  </marker>
                  <marker
                    id="arrow-active"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6.5"
                    markerHeight="6.5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#3B82F6" />
                  </marker>
                  <marker
                    id="arrow-done"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6.5"
                    markerHeight="6.5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#16A34A" />
                  </marker>
                </defs>

                {/* Main Bezier Flow Wires */}
                {graph.edges.map((edge) => {
                  const strokeColor =
                    edge.status === 'completed'
                      ? '#16A34A'
                      : edge.status === 'active'
                        ? '#3B82F6'
                        : isDark
                          ? '#64748B'
                          : '#94A3B8';
                  const markerId =
                    edge.status === 'completed'
                      ? 'url(#arrow-done)'
                      : edge.status === 'active'
                        ? 'url(#arrow-active)'
                        : isDark
                          ? 'url(#arrow-idle-dark)'
                          : 'url(#arrow-idle-light)';

                  return (
                    <g key={edge.id}>
                      <path
                        d={edge.path}
                        fill="none"
                        stroke={strokeColor}
                        strokeOpacity={edge.status === 'active' ? 0.35 : 0.9}
                        strokeWidth={edge.status === 'idle' ? 1.8 : 2.3}
                        markerEnd={markerId}
                      />
                      {edge.status === 'active' && (
                        <path
                          d={edge.path}
                          fill="none"
                          stroke="#3B82F6"
                          strokeWidth="2.5"
                          className="workflow-edge-flowing"
                        />
                      )}
                      <circle
                        cx={edge.startX}
                        cy={edge.startY}
                        r="4"
                        fill={isDark ? '#1E222A' : '#FFFFFF'}
                        stroke={strokeColor}
                        strokeWidth="2"
                      />
                    </g>
                  );
                })}

                {/* Bottom n8n-Style Dashed Sub-Node Connectors */}
                {graph.subNodes.map((sub) => (
                  <g key={`${sub.id}-wire`}>
                    <path
                      d={sub.connectorPath}
                      fill="none"
                      stroke={isDark ? '#64748B' : '#94A3B8'}
                      strokeWidth="1.5"
                      strokeDasharray="4 4"
                    />
                    <rect
                      x={sub.portX - 4}
                      y={sub.portY - 4}
                      width="8"
                      height="8"
                      transform={`rotate(45 ${sub.portX} ${sub.portY})`}
                      fill={isDark ? '#272B36' : '#FFFFFF'}
                      stroke={isDark ? '#94A3B8' : '#64748B'}
                      strokeWidth="1.4"
                    />
                    <circle
                      cx={sub.cx}
                      cy={sub.cy - sub.radius}
                      r="3"
                      fill={isDark ? '#94A3B8' : '#64748B'}
                    />
                  </g>
                ))}
              </svg>

              {/* HTML Node Layer: Trigger, AI Agents, Sub-Nodes, Final Output */}
              {graph.nodes.map((node) => {
                if (node.kind === 'trigger') {
                  const triggerSelected = editable && panelView === 'edit_trigger';
                  return (
                    <button
                      key={node.id}
                      type="button"
                      data-testid="mindmap-trigger-node"
                      onClick={() => {
                        if (editable) setPanelView('edit_trigger');
                      }}
                      style={{
                        left: `${node.x}px`,
                        top: `${node.y}px`,
                        width: `${node.width}px`,
                        height: `${node.height}px`,
                      }}
                      className={`absolute rounded-l-3xl rounded-r-xl border px-3.5 py-2.5 flex flex-col justify-center gap-1 shadow-xs text-left transition-all ${
                        editable ? 'cursor-pointer' : 'cursor-default'
                      } ${
                        triggerSelected
                          ? 'border-blue-600 ring-2 ring-blue-500/25 ' +
                            (isDark ? 'bg-[#1D2534] text-slate-100' : 'bg-white text-slate-900')
                          : isDark
                            ? 'bg-[#22262F] border-slate-600 text-slate-100 hover:border-slate-400'
                            : 'bg-white border-slate-300 text-slate-900 hover:border-slate-400'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/15 text-amber-500 shrink-0">
                          <Zap className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">
                            {designOnly ? wt('mindmapStartNodeTitle') : t('canvasTriggerTitle')}
                          </div>
                          <div
                            className={`text-[11px] truncate ${
                              isDark ? 'text-slate-400' : 'text-slate-500'
                            }`}
                          >
                            {designOnly ? wt('mindmapStartNodeSub') : t('canvasTriggerSub')}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                }

                if (node.kind === 'deliverable') {
                  const isDone = node.visualStatus === 'completed';
                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => {
                        if (!designOnly) setPanelView('progress');
                      }}
                      style={{
                        left: `${node.x}px`,
                        top: `${node.y}px`,
                        width: `${node.width}px`,
                        height: `${node.height}px`,
                      }}
                      className={`absolute rounded-xl border px-3.5 py-2.5 flex flex-col justify-center gap-1 shadow-xs text-left transition-colors ${
                        designOnly ? 'cursor-default ' : ''
                      }${
                        !designOnly && isDone
                          ? isDark
                            ? 'bg-emerald-950/50 border-emerald-500 text-emerald-100'
                            : 'bg-emerald-50/70 border-emerald-400 text-emerald-950'
                          : isDark
                            ? 'bg-[#22262F] border-slate-600 text-slate-100 hover:border-slate-400'
                            : 'bg-white border-slate-300 text-slate-900 hover:border-slate-400'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-lg shrink-0 ${
                            isDone
                              ? 'bg-emerald-600 text-white'
                              : isDark
                                ? 'bg-slate-700 text-slate-300'
                                : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          <FileCheck2 className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">
                            {t('canvasDeliverableTitle')}
                          </div>
                          <div
                            className={`text-[11px] truncate ${
                              isDone
                                ? isDark
                                  ? 'text-emerald-300'
                                  : 'text-emerald-700'
                                : isDark
                                  ? 'text-slate-400'
                                  : 'text-slate-500'
                            }`}
                          >
                            {t('canvasDeliverableSub')}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                }

                // AI Agent Node (Click directly to inspect & edit!)
                const item = node.item!;
                const agentConfig = preset.agents.find((a) => a.id === item.agentId);
                const theme = PROVIDER_THEME[item.providerId] ?? PROVIDER_THEME.claude;
                const isSelected =
                  editable &&
                  selectedAgent?.id === item.agentId &&
                  panelView === 'edit_agent';
                const isActive =
                  !designOnly &&
                  (node.visualStatus === 'in_progress' ||
                    node.visualStatus === 'in_review');
                const stepElapsed = designOnly ? null : getStepElapsedMs(item);

                const borderClass = isSelected
                  ? isDark
                    ? 'border-blue-400 bg-[#1D2534] ring-2 ring-blue-500/35'
                    : 'border-blue-600 bg-white ring-2 ring-blue-500/20'
                  : !designOnly && node.visualStatus === 'completed'
                    ? isDark
                      ? 'border-emerald-500/80 bg-[#1D2824]'
                      : 'border-emerald-400 bg-white'
                    : !designOnly && node.visualStatus === 'in_progress'
                      ? isDark
                        ? 'border-amber-500 bg-[#2A241A] ring-2 ring-amber-500/25'
                        : 'border-amber-500 bg-white ring-2 ring-amber-500/20'
                      : !designOnly && node.visualStatus === 'in_review'
                        ? isDark
                          ? 'border-blue-500 bg-[#1B2433] ring-2 ring-blue-500/25'
                          : 'border-blue-500 bg-white ring-2 ring-blue-500/20'
                        : !designOnly && node.visualStatus === 'error'
                          ? isDark
                            ? 'border-red-500 bg-[#2C1D20]'
                            : 'border-red-400 bg-white'
                          : isDark
                            ? 'border-slate-600/90 bg-[#22262F] hover:border-slate-400'
                            : 'border-slate-300 bg-white hover:border-blue-400';

                return (
                  <div
                    key={node.id}
                    data-testid={`activity-card-${item.agentId}`}
                    data-state={item.state}
                    data-visual-status={node.visualStatus}
                    style={{
                      left: `${node.x}px`,
                      top: `${node.y}px`,
                      width: `${node.width}px`,
                      height: `${node.height}px`,
                    }}
                    className={`absolute rounded-xl border p-3 flex flex-col justify-between shadow-xs transition-all ${borderClass}`}
                  >
                    <button
                      type="button"
                      onClick={() => handleClickAgentNode(item.agentId, item.stepId)}
                      className="w-full text-left focus-visible:outline-2 focus-visible:outline-blue-500 rounded min-w-0 cursor-pointer space-y-2"
                    >
                      {/* Top: Agent Name & Role */}
                      <div className="flex items-start justify-between gap-1.5 min-w-0">
                        <div className="min-w-0 flex-1">
                          <div
                            className={`text-xs font-semibold truncate ${
                              isDark ? 'text-slate-100' : 'text-slate-900'
                            }`}
                          >
                            {item.agentName}
                          </div>
                          <div
                            className={`text-[11px] truncate ${
                              isDark ? 'text-slate-400' : 'text-slate-500'
                            }`}
                          >
                            {item.role}
                          </div>
                        </div>

                        {stepElapsed !== null ? (
                          <span
                            className={`font-mono text-[10px] tabular-nums shrink-0 ${
                              isDark ? 'text-slate-400' : 'text-slate-500'
                            }`}
                          >
                            {formatElapsedClock(stepElapsed)}
                          </span>
                        ) : editable ? (
                          <SlidersHorizontal
                            className={`h-3 w-3 shrink-0 mt-0.5 ${
                              isSelected
                                ? 'text-blue-500'
                                : isDark
                                  ? 'text-slate-500'
                                  : 'text-slate-400'
                            }`}
                          />
                        ) : null}
                      </div>

                      {/* Middle: Embedded Circular AI Model Badge inside the Agent Role rectangle */}
                      <div
                        data-testid={`embedded-model-${item.agentId}`}
                        className={`flex items-center gap-2 rounded-lg border px-2 py-1 min-w-0 ${
                          isDark
                            ? 'border-slate-700/90 bg-slate-900/55'
                            : 'border-slate-200/90 bg-slate-50/90'
                        }`}
                      >
                        <span
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-full border text-[10px] font-bold shrink-0 shadow-2xs ${
                            isDark
                              ? `${theme.bgDark} ${theme.textDark}`
                              : `${theme.bgLight} ${theme.textLight}`
                          }`}
                        >
                          {theme.short}
                        </span>
                        <div className="min-w-0 flex-1 leading-tight">
                          <div
                            className={`text-[11px] font-semibold truncate ${
                              isDark ? 'text-slate-200' : 'text-slate-800'
                            }`}
                          >
                            {item.providerName}
                          </div>
                          <div
                            className={`text-[10px] font-mono truncate ${
                              isDark ? 'text-slate-400' : 'text-slate-500'
                            }`}
                          >
                            {item.modelId}
                          </div>
                        </div>
                      </div>
                    </button>

                    {/* Node Footer: Design-time handoff metadata OR live status badge */}
                    <div className="flex items-center justify-between gap-1.5 pt-1">
                      {designOnly ? (
                        <div className="flex items-center justify-between gap-1.5 w-full min-w-0">
                          <span
                            className={`text-[10px] font-mono truncate ${
                              isDark ? 'text-slate-400' : 'text-slate-500'
                            }`}
                          >
                            {agentConfig ? handoffPolicyShort(agentConfig.handoffPolicy) : ''}
                          </span>
                          {agentConfig?.isJudge && (
                            <span
                              className={`text-[10px] font-semibold shrink-0 ${
                                isDark ? 'text-blue-300' : 'text-blue-700'
                              }`}
                            >
                              {t('judgeBadge')}
                            </span>
                          )}
                        </div>
                      ) : (
                        <>
                          <WorkflowStatusBadge
                            status={node.visualStatus}
                            label={visualStatusLabel(node.visualStatus)}
                            compact
                            darkSurface={isDark}
                          />

                          {isActive && item.webAppUrl && item.stepId && (
                            <a
                              href={item.webAppUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => onMarkDispatched(item.stepId!)}
                              aria-label={t('openPlanWeb', { plan: item.providerName })}
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-medium transition-colors whitespace-nowrap ${
                                isDark
                                  ? 'bg-slate-700 text-slate-100 hover:bg-slate-600'
                                  : 'bg-slate-900 text-white hover:bg-slate-800'
                              }`}
                            >
                              <span>{item.providerName}</span>
                              <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Circular Bottom n8n Sub-Nodes (Subscribed AI Model) */}
              {graph.subNodes.map((sub) => {
                const theme =
                  PROVIDER_THEME[sub.providerId as ProviderId] ?? PROVIDER_THEME.claude;
                return (
                  <div
                    key={sub.id}
                    style={{
                      left: `${sub.cx - 64}px`,
                      top: `${sub.cy - sub.radius}px`,
                      width: '128px',
                    }}
                    className="absolute flex flex-col items-center text-center pointer-events-none"
                  >
                    <div
                      style={{
                        width: `${sub.radius * 2}px`,
                        height: `${sub.radius * 2}px`,
                      }}
                      className={`rounded-full border flex items-center justify-center text-xs font-bold shadow-xs ${
                        isDark
                          ? `${theme.bgDark} ${theme.textDark}`
                          : `${theme.bgLight} ${theme.textLight}`
                      }`}
                    >
                      {theme.short}
                    </div>
                    <div
                      className={`mt-1 text-[11px] font-medium truncate max-w-full ${
                        isDark ? 'text-slate-300' : 'text-slate-700'
                      }`}
                    >
                      {sub.label}
                    </div>
                    <div className="text-[10px] font-mono truncate max-w-full text-slate-500">
                      {sub.sublabel}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Paused / Disabled Agents Bar (ensures disabled nodes stay accessible to click & re-enable) */}
        {editable && disabledAgents.length > 0 && (
          <div className="px-4 py-2 border-t border-slate-200 bg-amber-50/40 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-medium text-slate-500">
              {wt('mindmapDisabledNodesLabel')}:
            </span>
            {disabledAgents.map((agent) => (
              <button
                key={agent.id}
                type="button"
                onClick={() => handleClickAgentNode(agent.id)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs transition-colors ${
                  selectedAgent?.id === agent.id && panelView === 'edit_agent'
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-slate-300 bg-white text-slate-500 hover:text-slate-900'
                }`}
              >
                <span className="line-through">{agent.name}</span>
              </button>
            ))}
          </div>
        )}

        {/* Canvas Bottom Legend Bar (hidden in designOnly workflow editor mode) */}
        {!designOnly && (
          <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <WorkflowStatusGlyph status="draft" size={13} />
                <span>{t('visualStatusDraft')}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <WorkflowStatusGlyph status="in_progress" size={13} />
                <span>{t('visualStatusInProgress')}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <WorkflowStatusGlyph status="in_review" size={13} />
                <span>{t('visualStatusInReview')}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <WorkflowStatusGlyph status="completed" size={13} />
                <span>{t('visualStatusCompleted')}</span>
              </span>
            </div>
            <span className="hidden sm:inline text-slate-400">
              {editable ? wt('workflowMindmapHint') : t('canvasScrollHint')}
            </span>
          </div>
        )}
      </div>

      {/* RIGHT (4 cols): Docked Mindmap Node Inspector (Roster + Inspector) */}
      <div
        data-testid="workflow-progress-card"
        className="xl:col-span-4 rounded-xl border border-slate-200 bg-white flex flex-col overflow-hidden"
      >
        {/* Right Panel Header */}
        {editable && (
          <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/75 flex items-center justify-between gap-2">
            {designOnly ? (
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <SlidersHorizontal className="h-3.5 w-3.5 text-blue-600" />
                <span>
                  {panelView === 'add_agent'
                    ? t('addAgentTitle')
                    : panelView === 'edit_trigger'
                      ? wt('mindmapTriggerNodeEditTitle')
                      : wt('mindmapEditorTitle')}
                </span>
              </div>
            ) : (
              <div
                role="tablist"
                aria-label="Mindmap panel view"
                className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-md"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={panelView === 'progress'}
                  data-testid="mindmap-tab-progress"
                  onClick={() => setPanelView('progress')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap transition-colors ${
                    panelView === 'progress'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ListChecks className="h-3.5 w-3.5" />
                  <span>{wt('mindmapTabProgress')}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isEditingAnyNode}
                  data-testid="mindmap-tab-edit"
                  onClick={() => setPanelView('edit_agent')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap transition-colors ${
                    isEditingAnyNode
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>{wt('mindmapTabEditNode')}</span>
                </button>
              </div>
            )}

            {!designOnly && activeRun && (
              <span className="inline-flex items-center gap-1 font-mono text-xs tabular-nums text-slate-500 shrink-0">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                <span>{formatElapsedClock(totalElapsedMs)}</span>
              </span>
            )}
          </div>
        )}

        {/* PANEL VIEW A: Add New AI Node Form */}
        {editable && panelView === 'add_agent' && onAddAgent ? (
          <form
            onSubmit={handleCreateAgent}
            data-testid="mindmap-add-agent-form"
            className="p-4 space-y-3.5 flex-1 overflow-y-auto"
          >
            <div className="border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900">
                {t('addAgentTitle')}
              </h3>
              <p className="text-xs text-slate-500">{t('addAgentSubtitle')}</p>
            </div>

            {addError && (
              <p role="alert" className="text-xs font-medium text-red-700">
                {addError}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="mindmap-new-agent-name"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  {t('agentNameLabel')}
                </label>
                <input
                  id="mindmap-new-agent-name"
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder={t('agentNamePlaceholder')}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="mindmap-new-agent-role"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  {t('roleLabel')}
                </label>
                <input
                  id="mindmap-new-agent-role"
                  type="text"
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                  placeholder={t('rolePlaceholder')}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="mindmap-new-agent-provider"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  {t('subscribedPlanLabel')}
                </label>
                <select
                  id="mindmap-new-agent-provider"
                  value={newProvider}
                  onChange={(e) =>
                    handleNewProviderChange(e.target.value as ProviderId)
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {plans.map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name} {plan.subscribed ? t('planActiveTag') : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="mindmap-new-agent-model"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  {t('modelLabel')}
                </label>
                <select
                  id="mindmap-new-agent-model"
                  value={newModel}
                  onChange={(e) => setNewModel(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {(planById.get(newProvider)?.availableModels ?? []).map(
                    (model) => (
                      <option key={model.id} value={model.id}>
                        {model.label}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="mindmap-new-agent-prompt"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                {t('systemInstructionsLabel')}
              </label>
              <textarea
                id="mindmap-new-agent-prompt"
                rows={3}
                value={newSystemPrompt}
                onChange={(e) => setNewSystemPrompt(e.target.value)}
                placeholder={t('systemInstructionsPlaceholder')}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setPanelView(designOnly ? 'edit_agent' : 'progress');
                  setAddError('');
                }}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                className="rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
              >
                {t('saveAgent')}
              </button>
            </div>
          </form>
        ) : editable && panelView === 'edit_trigger' ? (
          /* PANEL VIEW B: Edit Start Node (Shared Project Rules) */
          <div
            data-testid="mindmap-trigger-editor"
            className="p-4 space-y-3.5 flex-1 overflow-y-auto"
          >
            <div className="border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-amber-500/15 text-amber-600 shrink-0">
                  <Zap className="h-3.5 w-3.5" />
                </span>
                <h3 className="text-sm font-bold text-slate-900">
                  {wt('mindmapTriggerNodeEditTitle')}
                </h3>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {wt('mindmapTriggerNodeEditDesc')}
              </p>
            </div>

            {onChangeSharedInstructions && (
              <div>
                <label
                  htmlFor="mindmap-shared-instructions"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  {wt('sharedInstructionsCardTitle')}
                </label>
                <textarea
                  id="mindmap-shared-instructions"
                  rows={7}
                  value={sharedInstructions ?? ''}
                  onChange={(e) => onChangeSharedInstructions(e.target.value)}
                  placeholder={wt('projectSharedInstrPlaceholder')}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs leading-relaxed text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            )}

            {!designOnly && onChangePrompt && (
              <div>
                <label
                  htmlFor="mindmap-task-brief"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  {t('taskBriefLabel')}
                </label>
                <textarea
                  id="mindmap-task-brief"
                  rows={4}
                  value={prompt}
                  onChange={(e) => onChangePrompt(e.target.value)}
                  placeholder={t('taskBriefPlaceholder')}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs leading-relaxed text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            )}
          </div>
        ) : editable && panelView === 'edit_agent' && selectedAgent && onUpdateAgent ? (
          /* PANEL VIEW C: Integrated Mindmap Node Inspector (replaces Roster + Agent Inspector) */
          <div
            data-testid="mindmap-node-inspector"
            className="p-4 space-y-3.5 flex-1 overflow-y-auto"
          >
            {/* Node Order, Enable, & Delete Header */}
            <div className="border-b border-slate-100 pb-3 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex h-5 w-5 items-center justify-center rounded text-[9px] font-bold shrink-0 ${
                        (PROVIDER_THEME[selectedAgent.providerId] ?? PROVIDER_THEME.claude)
                          .avatarBg
                      }`}
                    >
                      {(PROVIDER_THEME[selectedAgent.providerId] ?? PROVIDER_THEME.claude).short}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900 truncate">
                      {selectedAgent.name}
                    </h3>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {t('editingAgent', { name: selectedAgent.name })}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {onMoveAgent && (
                    <>
                      <button
                        type="button"
                        disabled={selectedAgentIndex <= 0}
                        onClick={() => onMoveAgent(selectedAgent.id, 'up')}
                        aria-label={wt('mindmapMoveEarlier')}
                        title={wt('mindmapMoveEarlier')}
                        className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={
                          selectedAgentIndex === -1 ||
                          selectedAgentIndex >= preset.agents.length - 1
                        }
                        onClick={() => onMoveAgent(selectedAgent.id, 'down')}
                        aria-label={wt('mindmapMoveLater')}
                        title={wt('mindmapMoveLater')}
                        className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"
                      >
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                  {onDeleteAgent && (
                    <button
                      type="button"
                      disabled={preset.agents.length <= 1}
                      onClick={() => onDeleteAgent(selectedAgent.id)}
                      aria-label={wt('mindmapDeleteNode')}
                      title={wt('mindmapDeleteNode')}
                      className="rounded border border-slate-200 p-1 text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedAgent.enabled}
                    onChange={(e) =>
                      onUpdateAgent(selectedAgent.id, { enabled: e.target.checked })
                    }
                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                  />
                  <span>{wt('mindmapNodeEnabled')}</span>
                </label>

                {selectedAgentActiveStep?.stepId && (
                  <button
                    type="button"
                    onClick={() => onFocusStep(selectedAgentActiveStep.stepId!)}
                    className="text-xs font-medium text-blue-600 hover:text-blue-700 hover:underline"
                  >
                    {wt('mindmapJumpToStep')} →
                  </button>
                )}
              </div>
            </div>

            {/* Editable Node Properties */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="edit-agent-name"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  {t('agentNameLabel')}
                </label>
                <input
                  id="edit-agent-name"
                  type="text"
                  value={selectedAgent.name}
                  onChange={(e) =>
                    onUpdateAgent(selectedAgent.id, { name: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="edit-agent-role"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  {t('roleLabel')}
                </label>
                <input
                  id="edit-agent-role"
                  type="text"
                  value={selectedAgent.role}
                  onChange={(e) =>
                    onUpdateAgent(selectedAgent.id, { role: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="edit-agent-provider"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  {t('subscribedPlanLabel')}
                </label>
                <select
                  id="edit-agent-provider"
                  value={selectedAgent.providerId}
                  onChange={(e) => {
                    const nextProvider = e.target.value as ProviderId;
                    const nextPlan = planById.get(nextProvider);
                    onUpdateAgent(selectedAgent.id, {
                      providerId: nextProvider,
                      modelId: nextPlan?.defaultModel ?? selectedAgent.modelId,
                    });
                  }}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {plans.map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name}{' '}
                      {plan.subscribed ? t('planActiveTag') : t('planInactiveTag')}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="edit-agent-model"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  {t('modelLabel')}
                </label>
                <select
                  id="edit-agent-model"
                  value={selectedAgent.modelId}
                  onChange={(e) =>
                    onUpdateAgent(selectedAgent.id, { modelId: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {(
                    planById.get(selectedAgent.providerId)?.availableModels ?? []
                  ).map((model) => (
                    <option key={model.id} value={model.id}>
                      {model.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="edit-agent-handoff"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  {t('handoffPolicyLabel')}
                </label>
                <select
                  id="edit-agent-handoff"
                  value={selectedAgent.handoffPolicy}
                  onChange={(e) =>
                    onUpdateAgent(selectedAgent.id, {
                      handoffPolicy: e.target.value as HandoffPolicy,
                    })
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="full_trace">{t('handoffFullTrace')}</option>
                  <option value="previous_output">
                    {t('handoffPreviousOutput')}
                  </option>
                  <option value="shared_context_only">
                    {t('handoffSharedOnly')}
                  </option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="edit-agent-thinking"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  {t('promptDepthLabel')}
                </label>
                <select
                  id="edit-agent-thinking"
                  value={selectedAgent.thinkingDepth}
                  onChange={(e) =>
                    onUpdateAgent(selectedAgent.id, {
                      thinkingDepth: e.target.value as ThinkingDepth,
                    })
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="low">{t('depthLow')}</option>
                  <option value="medium">{t('depthMedium')}</option>
                  <option value="high">{t('depthHigh')}</option>
                </select>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(selectedAgent.isJudge)}
                onChange={(e) =>
                  onUpdateAgent(selectedAgent.id, { isJudge: e.target.checked })
                }
                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              <span>{t('designateJudge')}</span>
            </label>

            <div>
              <label
                htmlFor="edit-agent-prompt"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                {t('systemInstructionsLabel')}
              </label>
              <textarea
                id="edit-agent-prompt"
                rows={4}
                value={selectedAgent.systemPrompt}
                onChange={(e) =>
                  onUpdateAgent(selectedAgent.id, { systemPrompt: e.target.value })
                }
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs leading-relaxed text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>
        ) : (
          /* PANEL VIEW D: Progress & Tree-Checklist Overview Card */
          <div className="p-5 flex-1 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              {/* Card Header */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 shrink-0 shadow-2xs">
                    <Hexagon className="h-4.5 w-4.5" />
                  </span>
                  <h3 className="text-base font-bold text-slate-900 truncate">
                    {preset.name}
                  </h3>
                </div>
                {!editable && activeRun && (
                  <span className="inline-flex items-center gap-1 font-mono text-xs tabular-nums text-slate-500 shrink-0">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    <span>{formatElapsedClock(totalElapsedMs)}</span>
                  </span>
                )}
              </div>

              {/* Progress Bar Pill */}
              <div
                role="progressbar"
                aria-valuenow={
                  reviewProgress
                    ? reviewProgress.progressPercent
                    : snapshot.progressPercent
                }
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={headerTitle ?? t('activityBoardTitle')}
                className="rounded-full border border-slate-200 bg-slate-50/70 px-3.5 py-2 flex items-center gap-3"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0 font-mono tabular-nums">
                  <CheckCircle2
                    className={`h-4 w-4 ${
                      (reviewProgress
                        ? reviewProgress.progressPercent
                        : snapshot.progressPercent) === 100
                        ? 'text-emerald-600'
                        : 'text-slate-400'
                    }`}
                  />
                  <span>
                    {t('progressCardOf', {
                      done: reviewProgress
                        ? reviewProgress.completedCount
                        : snapshot.completedSteps,
                      total: reviewProgress
                        ? reviewProgress.totalCount
                        : snapshot.totalSteps,
                    })}
                  </span>
                </span>

                <div className="flex-1 h-2 rounded-full bg-slate-200/80 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                    style={{
                      width: `${
                        reviewProgress
                          ? reviewProgress.progressPercent
                          : snapshot.runState === 'active'
                            ? Math.max(snapshot.progressPercent, 8)
                            : snapshot.progressPercent
                      }%`,
                    }}
                  />
                </div>

                <span className="font-mono text-xs font-semibold tabular-nums text-slate-600 shrink-0">
                  {reviewProgress
                    ? reviewProgress.progressPercent
                    : snapshot.progressPercent}
                  %
                </span>
              </div>

              {/* Tree-Branched Task / Subtask Checklist */}
              <div className="pl-3.5">
                <ul className="relative space-y-1">
                  {reviewProgress && reviewTasks ? (
                    reviewTasks.map((task, idx) => {
                      const isLast = idx === reviewTasks.length - 1;
                      const visualStatus: VisualStatusKind = task.status;
                      const isActive =
                        visualStatus === 'in_progress' ||
                        visualStatus === 'in_review';
                      const providerName =
                        planById.get(task.assignedProviderId)?.name ??
                        task.assignedProviderId;

                      return (
                        <li
                          key={task.id}
                          data-testid={`progress-task-${task.id}`}
                          className="relative pl-6"
                        >
                          {!isLast && (
                            <span
                              aria-hidden="true"
                              className="absolute left-0 top-0 bottom-0 w-px bg-slate-200"
                            />
                          )}
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-0 h-4 w-4 rounded-bl-lg border-l border-b border-slate-200"
                          />

                          <button
                            type="button"
                            onClick={() => onSelectReviewTask?.(task.id)}
                            className={`w-full rounded-lg px-2 py-1.5 text-left flex items-start gap-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                              isActive ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <span className="mt-0.5 shrink-0">
                              <WorkflowStatusGlyph status={visualStatus} size={16} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div
                                className={`text-sm font-medium truncate ${
                                  visualStatus === 'completed'
                                    ? 'text-slate-900'
                                    : isActive
                                      ? 'text-blue-950 font-semibold'
                                      : 'text-slate-600'
                                }`}
                              >
                                {task.title}
                              </div>
                              <div className="text-xs text-slate-500 truncate">
                                {providerName} · {task.assignedAgentName}
                              </div>
                            </div>
                          </button>
                        </li>
                      );
                    })
                  ) : (
                    snapshot.items.map((item, idx) => {
                      const isLast = idx === snapshot.items.length - 1;
                      const visualStatus: VisualStatusKind =
                        item.state === 'completed'
                          ? 'completed'
                          : item.state === 'working_in_tab' || item.state === 'running_cli'
                            ? 'in_progress'
                            : item.state === 'ready_to_send'
                              ? 'in_review'
                              : item.state === 'error'
                                ? 'error'
                                : 'draft';
                      const isActive =
                        visualStatus === 'in_progress' || visualStatus === 'in_review';

                      return (
                        <li key={item.key} className="relative pl-6">
                          {!isLast && (
                            <span
                              aria-hidden="true"
                              className="absolute left-0 top-0 bottom-0 w-px bg-slate-200"
                            />
                          )}
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-0 h-4 w-4 rounded-bl-lg border-l border-b border-slate-200"
                          />

                          <button
                            type="button"
                            onClick={() =>
                              handleClickAgentNode(item.agentId, item.stepId)
                            }
                            className={`w-full rounded-lg px-2 py-1.5 text-left flex items-start gap-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                              isActive ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <span className="mt-0.5 shrink-0">
                              <WorkflowStatusGlyph status={visualStatus} size={16} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div
                                className={`text-sm font-medium truncate ${
                                  visualStatus === 'completed'
                                    ? 'text-slate-900'
                                    : isActive
                                      ? 'text-blue-950 font-semibold'
                                      : 'text-slate-600'
                                }`}
                              >
                                {item.agentName}
                              </div>
                              <div className="text-xs text-slate-500 truncate">
                                {item.state === 'completed' && item.outputPreview
                                  ? item.outputPreview
                                  : `${item.providerName} · ${item.role}`}
                              </div>
                            </div>
                          </button>
                        </li>
                      );
                    })
                  )}
                </ul>
              </div>

              {/* Structured Metadata Rows */}
              <div className="pt-3 border-t border-slate-100 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium text-slate-500">
                    {t('progressCardStatusLabel')}
                  </span>
                  <WorkflowStatusBadge
                    status={overallVisualStatus}
                    label={visualStatusLabel(overallVisualStatus)}
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium text-slate-500 shrink-0">
                    {t('progressCardCurrentAiLabel')}
                  </span>
                  <span className="font-medium text-slate-800 truncate text-right">
                    {activeProviderNames.length > 0
                      ? activeProviderNames.join(', ')
                      : overallVisualStatus === 'completed'
                        ? t('visualStatusCompleted')
                        : t('progressCardNoneActive')}
                  </span>
                </div>
              </div>
            </div>

            {/* Bottom Team Avatar Chips */}
            <div className="pt-3 border-t border-slate-100">
              <div className="text-[11px] font-medium text-slate-400 mb-2">
                {t('progressCardTeamLabel')}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {teamMembers.map((member) => {
                  const theme =
                    PROVIDER_THEME[member.providerId] ?? PROVIDER_THEME.claude;
                  return (
                    <span
                      key={member.providerId}
                      className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                        member.isActive
                          ? 'border-blue-500 bg-blue-50/70 text-blue-900 ring-1 ring-blue-500/20'
                          : member.allDone
                            ? 'border-emerald-300 bg-emerald-50/50 text-emerald-900'
                            : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <span
                        className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-bold shrink-0 ${theme.avatarBg}`}
                      >
                        {theme.short}
                      </span>
                      <span>{member.name}</span>
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
