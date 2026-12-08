import { Suspense, lazy, memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  FileText,
  History,
  Kanban,
  Link2,
  Pin,
  Plug,
  Plus,
  Trash2,
  Upload,
  Wand2,
  Workflow,
  X,
} from 'lucide-react';
import { createId } from '../lib/id';
import { useLanguage } from '../lib/LanguageContext';
import { useWorkspaceText } from '../lib/workspaceI18n';
import {
  buildProjectExecutionContext,
  computeProjectKnowledgeUsage,
  normalizeLinkUrl,
  summarizeReviewBoard,
} from '../lib/workspaceLogic';
import type {
  AutomationChannel,
  AutomationStatusSnapshot,
  ExecutionMode,
  HarnessAgent,
  HarnessRun,
  LocalBridgeHealth,
  ProjectKnowledgeItem,
  ProjectSubTab,
  ProjectWorkspace,
  SubscribedPlan,
  TopologyMode,
  WorkspaceConnector,
  WorkspaceSkill,
} from '../types/harness';
import { ReviewBoardWorkspace } from './ReviewBoardWorkspace';
import { WorkflowStatusBadge } from './WorkflowStatusBadge';

const MarkdownOutput = lazy(() =>
  import('./MarkdownOutput').then((m) => ({ default: m.MarkdownOutput }))
);
const HarnessStudio = lazy(() =>
  import('./HarnessStudio').then((m) => ({ default: m.HarnessStudio }))
);
const RunTracesView = lazy(() =>
  import('./RunTracesView').then((m) => ({ default: m.RunTracesView }))
);

interface ProjectWorkspaceViewProps {
  project: ProjectWorkspace;
  plans: SubscribedPlan[];
  skills: WorkspaceSkill[];
  connectors: WorkspaceConnector[];
  projectRuns: HarnessRun[];
  activeRun: HarnessRun | null;
  isRunning: boolean;
  executionMode: ExecutionMode;
  onChangeExecutionMode: (mode: ExecutionMode) => void;
  bridgeHealth: LocalBridgeHealth | null;
  automationStatus: AutomationStatusSnapshot | null;
  preferredChannel: AutomationChannel;
  onCheckLocalBridge: () => Promise<void>;
  onOpenBridgeModal: () => void;
  validationErrors: string[];
  onUpdateProject: (updates: Partial<ProjectWorkspace>) => void;
  onStartProjectRelay: () => void;
  onStopHarness: () => void;
  onSubmitRelayStep: (stepId: string, output: string, skipped?: boolean) => void;
  onImportRun: (run: HarnessRun) => void;
  onNavigatePlans: () => void;
  externalFocusedTaskId?: string | null;
  externalFocusNonce?: number;
}

export const ProjectWorkspaceView = memo(function ProjectWorkspaceView({
  project,
  plans,
  skills,
  connectors,
  projectRuns,
  activeRun,
  isRunning,
  executionMode,
  onChangeExecutionMode,
  bridgeHealth,
  automationStatus,
  preferredChannel,
  onCheckLocalBridge,
  onOpenBridgeModal,
  validationErrors,
  onUpdateProject,
  onStartProjectRelay,
  onStopHarness,
  onSubmitRelayStep,
  onImportRun,
  onNavigatePlans,
  externalFocusedTaskId,
  externalFocusNonce = 0,
}: ProjectWorkspaceViewProps) {
  const { t } = useLanguage();
  const wt = useWorkspaceText();

  const [subTab, setSubTab] = useState<ProjectSubTab>('board');
  const [selectedTraceRunId, setSelectedTraceRunId] = useState<string | null>(
    projectRuns[0]?.id ?? null
  );

  useEffect(() => {
    if (externalFocusedTaskId && externalFocusNonce > 0) {
      setSubTab('board');
    }
  }, [externalFocusedTaskId, externalFocusNonce]);

  // Project Beta Knowledge state
  const [showAddKnowledge, setShowAddKnowledge] = useState<'note' | 'link' | null>(null);
  const [knTitle, setKnTitle] = useState('');
  const [knContent, setKnContent] = useState('');
  const [knUrl, setKnUrl] = useState('');
  const [knError, setKnError] = useState('');
  const [copiedArtifactId, setCopiedArtifactId] = useState<string | null>(null);
  const fileUploadRef = useRef<HTMLInputElement | null>(null);

  const { preset, contextDocs } = useMemo(
    () => buildProjectExecutionContext(project, skills, connectors),
    [project, skills, connectors]
  );

  const boardSummary = useMemo(
    () => summarizeReviewBoard(project.reviewTasks),
    [project.reviewTasks]
  );

  const knowledgeUsage = useMemo(
    () => computeProjectKnowledgeUsage(project),
    [project]
  );

  // Agent CRUD helpers wired to project.agents
  const handleAddAgent = (agentInput: Omit<HarnessAgent, 'id'>) => {
    const nextAgent: HarnessAgent = {
      ...agentInput,
      id: createId('ag'),
    };
    onUpdateProject({ agents: [...project.agents, nextAgent] });
  };

  const handleUpdateAgent = (agentId: string, updates: Partial<HarnessAgent>) => {
    onUpdateProject({
      agents: project.agents.map((a) => (a.id === agentId ? { ...a, ...updates } : a)),
    });
  };

  const handleDeleteAgent = (agentId: string) => {
    if (project.agents.length <= 1) return;
    onUpdateProject({
      agents: project.agents.filter((a) => a.id !== agentId),
    });
  };

  const handleMoveAgent = (agentId: string, direction: 'up' | 'down') => {
    const idx = project.agents.findIndex((a) => a.id === agentId);
    if (idx === -1) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= project.agents.length) return;
    const next = [...project.agents];
    const tmp = next[idx];
    next[idx] = next[swapIdx];
    next[swapIdx] = tmp;
    onUpdateProject({ agents: next });
  };

  // Project Knowledge handlers (Claude Project Beta style)
  const handleUploadKnowledgeFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    for (const file of files) {
      const reader = new FileReader();
      reader.onload = () => {
        const text =
          typeof reader.result === 'string'
            ? reader.result.slice(0, 12000)
            : `Uploaded binary reference file: ${file.name}`;
        const item: ProjectKnowledgeItem = {
          id: createId('kn'),
          title: file.name,
          kind: 'file',
          content: text,
          includedInRuns: true,
          updatedAt: new Date().toISOString(),
        };
        onUpdateProject({
          knowledgeItems: [item, ...project.knowledgeItems],
        });
      };
      reader.readAsText(file);
    }
    e.target.value = '';
  };

  const handleSaveKnowledgeForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!showAddKnowledge) return;

    if (showAddKnowledge === 'link') {
      const normalized = normalizeLinkUrl(knUrl);
      if (!normalized.valid) {
        setKnError(wt('invalidLinkError'));
        return;
      }
      const item: ProjectKnowledgeItem = {
        id: createId('kn'),
        title: knTitle.trim() || normalized.label,
        kind: 'link',
        url: normalized.url,
        content: knContent.trim() || `Reference URL: ${normalized.url}`,
        includedInRuns: true,
        updatedAt: new Date().toISOString(),
      };
      onUpdateProject({ knowledgeItems: [item, ...project.knowledgeItems] });
    } else {
      if (!knTitle.trim() || !knContent.trim()) {
        setKnError(t('addAgentError'));
        return;
      }
      const item: ProjectKnowledgeItem = {
        id: createId('kn'),
        title: knTitle.trim(),
        kind: 'note',
        content: knContent.trim(),
        includedInRuns: true,
        updatedAt: new Date().toISOString(),
      };
      onUpdateProject({ knowledgeItems: [item, ...project.knowledgeItems] });
    }

    setKnTitle('');
    setKnContent('');
    setKnUrl('');
    setKnError('');
    setShowAddKnowledge(null);
  };

  const handleToggleKnowledgeItem = (itemId: string) => {
    onUpdateProject({
      knowledgeItems: project.knowledgeItems.map((k) =>
        k.id === itemId ? { ...k, includedInRuns: !k.includedInRuns } : k
      ),
    });
  };

  const handleDeleteKnowledgeItem = (itemId: string) => {
    onUpdateProject({
      knowledgeItems: project.knowledgeItems.filter((k) => k.id !== itemId),
    });
  };

  const handleToggleProjectSkill = (skillId: string) => {
    const exists = project.enabledSkillIds.includes(skillId);
    onUpdateProject({
      enabledSkillIds: exists
        ? project.enabledSkillIds.filter((id) => id !== skillId)
        : [...project.enabledSkillIds, skillId],
    });
  };

  const handleToggleProjectConnector = (connectorId: string) => {
    const exists = project.enabledConnectorIds.includes(connectorId);
    onUpdateProject({
      enabledConnectorIds: exists
        ? project.enabledConnectorIds.filter((id) => id !== connectorId)
        : [...project.enabledConnectorIds, connectorId],
    });
  };

  const handleCopyArtifact = async (id: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedArtifactId(id);
      setTimeout(() => setCopiedArtifactId(null), 1600);
    } catch {
      setCopiedArtifactId(null);
    }
  };

  // Combine saved artifacts + completed runs final outputs
  const projectArtifacts = useMemo(() => {
    const list: Array<{
      id: string;
      title: string;
      source: string;
      content: string;
      pinned: boolean;
    }> = [];

    for (const k of project.knowledgeItems) {
      if (k.kind === 'artifact') {
        list.push({
          id: k.id,
          title: k.title,
          source: 'Pinned Artifact',
          content: k.content,
          pinned: true,
        });
      }
    }

    for (const task of project.reviewTasks) {
      if (
        task.artifactTitle &&
        task.artifactContent &&
        !list.some((item) => item.title === task.artifactTitle)
      ) {
        list.push({
          id: `task-art-${task.id}`,
          title: task.artifactTitle,
          source: task.assignedAgentName,
          content: task.artifactContent,
          pinned: false,
        });
      }
    }

    for (const run of projectRuns) {
      if (run.finalOutput.trim()) {
        list.push({
          id: `run-art-${run.id}`,
          title: `${run.presetName} · Deliverable`,
          source: run.topology,
          content: run.finalOutput,
          pinned: false,
        });
      }
    }

    return list;
  }, [project.knowledgeItems, project.reviewTasks, projectRuns]);

  const handlePinArtifactToKnowledge = (title: string, content: string) => {
    if (project.knowledgeItems.some((k) => k.title === title)) return;
    onUpdateProject({
      knowledgeItems: [
        {
          id: createId('art'),
          title,
          kind: 'artifact',
          content,
          includedInRuns: true,
          updatedAt: new Date().toISOString(),
        },
        ...project.knowledgeItems,
      ],
    });
  };

  return (
    <div data-testid="project-workspace" className="space-y-5">
      {/* Project Header & Sub-Navigation Tabs */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-bold text-slate-900 truncate">
                {project.name}
              </h1>
              <span className="text-xs font-mono text-slate-500">
                {project.agents.filter((a) => a.enabled).length} AI ·{' '}
                {wt('reviewBoardSummary', {
                  done: boardSummary.byStatus.completed,
                  total: boardSummary.total,
                  review: boardSummary.pendingReviewCount,
                })}
              </span>
            </div>
            <p className="text-sm text-slate-600 line-clamp-2">
              {project.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label htmlFor="project-topology-quick" className="sr-only">
              {wt('projectModeLabel')}
            </label>
            <select
              id="project-topology-quick"
              value={project.topology}
              onChange={(e) =>
                onUpdateProject({ topology: e.target.value as TopologyMode })
              }
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value="sequential">{t('topologySequential')}</option>
              <option value="parallel_council">{t('topologyParallelCouncil')}</option>
              <option value="debate">{t('topologyDebate')}</option>
              <option value="router">{t('topologyRouter')}</option>
            </select>
          </div>
        </div>

        {/* 4 Clean Workspace Sub-Tabs */}
        <div
          role="tablist"
          aria-label="Project sections"
          className="px-4 py-2 bg-slate-50/70 flex items-center gap-1 overflow-x-auto"
        >
          {(
            [
              { id: 'board', label: wt('tabReviewBoard'), icon: Kanban },
              { id: 'workflow', label: wt('tabWorkflowAgents'), icon: Workflow },
              { id: 'knowledge', label: wt('tabProjectKnowledge'), icon: BookOpen },
              { id: 'history', label: wt('tabProjectHistory'), icon: History },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`project-tab-${item.id}`}
                onClick={() => setSubTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* SUB-TAB 1: Review Board — Auto-Switching Agent Chat, Lead Planning Threads, Nuphos Confirmation Cards & Marked Progress Flow Card */}
      {subTab === 'board' && (
        <ReviewBoardWorkspace
          project={project}
          plans={plans}
          skills={skills}
          connectors={connectors}
          automationStatus={automationStatus}
          preferredChannel={preferredChannel}
          onOpenBridgeModal={onOpenBridgeModal}
          onSaveDeliverable={handlePinArtifactToKnowledge}
          onUpdateProject={onUpdateProject}
          onToggleProjectSkill={handleToggleProjectSkill}
          onToggleProjectConnector={handleToggleProjectConnector}
          externalFocusedTaskId={externalFocusedTaskId}
          externalFocusNonce={externalFocusNonce}
        />
      )}

      {/* SUB-TAB 2: Interactive Workflow Mindmap (with Click-to-Edit AI Nodes), Runner, & Shared Instructions */}
      {subTab === 'workflow' && (
        <div className="space-y-6">
          {/* Interactive Workflow Mindmap + Embedded Roster/Inspector + Subscription Relay Workbench */}
          <Suspense
            fallback={
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-400">
                Loading workflow studio…
              </div>
            }
          >
            <HarnessStudio
              preset={preset}
              plans={plans}
              contextDocs={contextDocs}
              prompt={project.brief}
              onChangePrompt={(val) => onUpdateProject({ brief: val })}
              sharedInstructions={project.sharedInstructions}
              onChangeSharedInstructions={(val) =>
                onUpdateProject({ sharedInstructions: val })
              }
              executionMode={executionMode}
              onChangeExecutionMode={onChangeExecutionMode}
              bridgeHealth={bridgeHealth}
              onCheckLocalBridge={onCheckLocalBridge}
              onOpenBridgeModal={onOpenBridgeModal}
              onUpdatePreset={(updates) => {
                const mapped: Partial<ProjectWorkspace> = {};
                if (updates.topology) mapped.topology = updates.topology;
                if (updates.maxRounds !== undefined)
                  mapped.maxRounds = updates.maxRounds;
                if (updates.name) mapped.name = updates.name;
                onUpdateProject(mapped);
              }}
              onAddAgent={handleAddAgent}
              onUpdateAgent={handleUpdateAgent}
              onDeleteAgent={handleDeleteAgent}
              onMoveAgent={handleMoveAgent}
              onStartHarness={onStartProjectRelay}
              onStopHarness={onStopHarness}
              onSubmitRelayStep={onSubmitRelayStep}
              isRunning={isRunning}
              activeRun={activeRun}
              validationErrors={validationErrors}
              onNavigateContext={() => setSubTab('knowledge')}
              onNavigatePlans={onNavigatePlans}
            />
          </Suspense>

          {/* Shared Project Instructions (Claude Project Beta Style) */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  {wt('sharedInstructionsCardTitle')}
                </h2>
                <p className="text-xs text-slate-500">
                  {wt('sharedInstructionsCardDesc')}
                </p>
              </div>
              <WorkflowStatusBadge
                status="in_review"
                label={`${project.agents.filter((a) => a.enabled).length} AI`}
                compact
              />
            </div>

            <textarea
              id="project-shared-instructions"
              aria-label={wt('sharedInstructionsCardTitle')}
              rows={3}
              value={project.sharedInstructions}
              onChange={(e) =>
                onUpdateProject({ sharedInstructions: e.target.value })
              }
              placeholder={wt('projectSharedInstrPlaceholder')}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </section>
        </div>
      )}

      {/* SUB-TAB 3: Claude Project Beta — Project Knowledge, Artifacts, and Bound Skills/Connectors */}
      {subTab === 'knowledge' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left (7 cols): Project Knowledge & Context Capacity */}
          <div className="xl:col-span-7 space-y-5">
            <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {wt('knowledgeTitle')}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {wt('knowledgeDesc')}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    ref={fileUploadRef}
                    type="file"
                    multiple
                    onChange={handleUploadKnowledgeFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileUploadRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{wt('uploadKnowledgeFile')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setShowAddKnowledge(
                        showAddKnowledge === 'note' ? null : 'note'
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{wt('addKnowledgeNote')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setShowAddKnowledge(
                        showAddKnowledge === 'link' ? null : 'link'
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    <span>{wt('addKnowledgeLink')}</span>
                  </button>
                </div>
              </div>

              {/* Claude Project Beta Context Meter */}
              <div className="px-5 py-3 bg-slate-50/80 border-b border-slate-200 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-600">
                    {wt('contextUsageLabel')}
                  </span>
                  <span className="font-mono tabular-nums text-slate-700">
                    ~{knowledgeUsage.totalTokens.toLocaleString()} tokens ·{' '}
                    {knowledgeUsage.percentUsed}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-blue-600 transition-all"
                    style={{ width: `${knowledgeUsage.percentUsed}%` }}
                  />
                </div>
              </div>

              {/* Inline Add Note / Link Form */}
              {showAddKnowledge && (
                <form
                  onSubmit={handleSaveKnowledgeForm}
                  className="p-4 bg-blue-50/30 border-b border-slate-200 space-y-3"
                >
                  {knError && (
                    <p role="alert" className="text-xs font-medium text-red-700">
                      {knError}
                    </p>
                  )}
                  <input
                    type="text"
                    value={knTitle}
                    onChange={(e) => setKnTitle(e.target.value)}
                    placeholder={wt('knowledgeTitlePlaceholder')}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                  {showAddKnowledge === 'link' && (
                    <input
                      type="text"
                      value={knUrl}
                      onChange={(e) => setKnUrl(e.target.value)}
                      placeholder={wt('addLinkPlaceholder')}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  )}
                  <textarea
                    rows={3}
                    value={knContent}
                    onChange={(e) => setKnContent(e.target.value)}
                    placeholder={wt('knowledgeContentPlaceholder')}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddKnowledge(null);
                        setKnError('');
                      }}
                      className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {t('cancel')}
                    </button>
                    <button
                      type="submit"
                      className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                    >
                      {wt('knowledgeSaveBtn')}
                    </button>
                  </div>
                </form>
              )}

              {/* Knowledge Items List */}
              <div className="divide-y divide-slate-200">
                {project.knowledgeItems.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-400">
                    {wt('knowledgeDesc')}
                  </p>
                ) : (
                  project.knowledgeItems.map((item) => (
                    <div
                      key={item.id}
                      className="px-5 py-3.5 flex items-start justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <input
                          type="checkbox"
                          checked={item.includedInRuns}
                          onChange={() => handleToggleKnowledgeItem(item.id)}
                          aria-label={`Include ${item.title}`}
                          className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            {item.kind === 'link' ? (
                              <Link2 className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                            ) : (
                              <FileText className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                            )}
                            <span className="text-sm font-semibold text-slate-900 truncate">
                              {item.title}
                            </span>
                            <span className="text-[11px] font-mono text-slate-400">
                              · {item.kind}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-600 line-clamp-2 whitespace-pre-wrap">
                            {item.content}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteKnowledgeItem(item.id)}
                        aria-label={`Delete '${item.title}'`}
                        className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Bound Skills & Connectors inside Project */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-900">
                {wt('projectBindingsTitle')}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                    <Wand2 className="h-3.5 w-3.5 text-blue-600" />
                    <span>{wt('navSkills')}</span>
                  </div>
                  {skills
                    .filter((s) => s.enabled)
                    .map((skill) => (
                      <label
                        key={skill.id}
                        className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={project.enabledSkillIds.includes(skill.id)}
                          onChange={() => handleToggleProjectSkill(skill.id)}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                        />
                        <span className="font-medium">{skill.name}</span>
                      </label>
                    ))}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                    <Plug className="h-3.5 w-3.5 text-emerald-600" />
                    <span>{wt('navConnectors')}</span>
                  </div>
                  {connectors
                    .filter((c) => c.connected)
                    .map((conn) => (
                      <label
                        key={conn.id}
                        className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={project.enabledConnectorIds.includes(conn.id)}
                          onChange={() => handleToggleProjectConnector(conn.id)}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                        />
                        <span className="font-medium">{conn.name}</span>
                      </label>
                    ))}
                </div>
              </div>
            </section>
          </div>

          {/* Right (5 cols): Project Artifacts Showcase */}
          <section className="xl:col-span-5 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-base font-bold text-slate-900">
                {wt('artifactsTitle')}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {wt('artifactsDesc')}
              </p>
            </div>

            {projectArtifacts.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-400">
                {wt('noArtifactsYet')}
              </p>
            ) : (
              <div className="divide-y divide-slate-200">
                {projectArtifacts.map((art) => (
                  <div key={art.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {art.title}
                        </div>
                        <div className="text-xs text-slate-500">
                          {art.source}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!art.pinned && (
                          <button
                            type="button"
                            onClick={() =>
                              handlePinArtifactToKnowledge(art.title, art.content)
                            }
                            aria-label={`Pin ${art.title} to knowledge`}
                            className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                          >
                            <Pin className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleCopyArtifact(art.id, art.content)}
                          aria-label={`Copy ${art.title}`}
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                        >
                          {copiedArtifactId === art.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 max-h-48 overflow-y-auto text-xs">
                      <Suspense
                        fallback={
                          <pre className="whitespace-pre-wrap font-mono text-slate-600">
                            {art.content}
                          </pre>
                        }
                      >
                        <MarkdownOutput content={art.content} />
                      </Suspense>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUB-TAB 4: Project Run History */}
      {subTab === 'history' && (
        <Suspense
          fallback={
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-400">
              Loading run history…
            </div>
          }
        >
          <RunTracesView
            runs={projectRuns}
            selectedRunId={selectedTraceRunId ?? projectRuns[0]?.id ?? null}
            onSelectRun={setSelectedTraceRunId}
            onImportRun={onImportRun}
          />
        </Suspense>
      )}
    </div>
  );
});
