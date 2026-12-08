import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Menu, Plus, Square, Terminal, X } from 'lucide-react';
import {
  buildExecutionPlan,
  buildLocalRunnerScript,
  buildSubscriptionManifest,
  createRelayRunSession,
  LOCAL_BRIDGE_URL,
  submitRelayStepOutput,
  validateHarnessBeforeRun,
} from './lib/harnessEngine';
import { detectAutomationStatus } from './lib/automationBridge';
import {
  computeNextPollDelayMs,
  hasActiveAutomationTransport,
} from './lib/automationPolling';
import { createId } from './lib/id';
import {
  STORAGE_KEYS,
  loadStored,
  safeWriteStorage,
} from './lib/persistence';
import { buildProjectExecutionContext } from './lib/workspaceLogic';
import { useWorkspace } from './store/WorkspaceProvider';
import type {
  AutomationChannel,
  AutomationStatusSnapshot,
  ChatAttachment,
  ExecutionMode,
  HarnessRun,
  LocalBridgeHealth,
  ProjectWorkspace,
  StepExecution,
  WorkspaceTab,
} from './types/harness';
import { SidebarNav } from './components/SidebarNav';
import { ProjectWorkspaceView } from './components/ProjectWorkspaceView';
import { LanguageSwitcher } from './components/LanguageSwitcher';
import { ThemeToggle } from './components/ThemeToggle';
import { useLanguage } from './lib/LanguageContext';
import { useWorkspaceText } from './lib/workspaceI18n';

const ChatWorkspace = lazy(() =>
  import('./components/ChatWorkspace').then((m) => ({ default: m.ChatWorkspace }))
);

const NewProjectModal = lazy(() =>
  import('./components/NewProjectModal').then((m) => ({ default: m.NewProjectModal }))
);
const SkillsView = lazy(() =>
  import('./components/SkillsView').then((m) => ({ default: m.SkillsView }))
);
const ConnectorsView = lazy(() =>
  import('./components/ConnectorsView').then((m) => ({ default: m.ConnectorsView }))
);
const SubscribedPlansView = lazy(() =>
  import('./components/SubscribedPlansView').then((m) => ({
    default: m.SubscribedPlansView,
  }))
);
const RunTracesView = lazy(() =>
  import('./components/RunTracesView').then((m) => ({ default: m.RunTracesView }))
);
const ExportManifestModal = lazy(() =>
  import('./components/ExportManifestModal').then((m) => ({
    default: m.ExportManifestModal,
  }))
);

export default function App() {
  const { t, replyLanguageDirective } = useLanguage();
  const wt = useWorkspaceText();
  const {
    plans,
    skills,
    connectors,
    projects,
    activeProject,
    chats,
    activeChat,
    runs,
    selectedTraceRunId,
    storageWarning,
    storageBackend,
    dismissStorageWarning,
    createNewChat,
    selectChat,
    deleteChat,
    updateActiveChat,
    sendChatMessage,
    submitChatAssistantReply,
    createProject,
    selectProject,
    deleteProject,
    updateActiveProject,
    appendProjectArtifact,
    toggleSkill,
    addSkill,
    deleteSkill,
    updateConnector,
    addCustomConnector,
    deleteConnector,
    updatePlan,
    upsertRun,
    selectTraceRun,
  } = useWorkspace();

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('project');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [newProjectModalOpen, setNewProjectModalOpen] = useState(false);
  const [bridgeModalOpen, setBridgeModalOpen] = useState(false);
  const [selectedTaskRequest, setSelectedTaskRequest] = useState<{
    projectId: string;
    taskId: string;
    nonce: number;
  } | null>(null);

  const [executionMode, setExecutionMode] = useState<ExecutionMode>('web_relay');
  const [preferredChannel, setPreferredChannel] = useState<AutomationChannel>(() =>
    loadStored<AutomationChannel>(STORAGE_KEYS.preferredChannel, 'auto')
  );
  const [automationStatus, setAutomationStatus] =
    useState<AutomationStatusSnapshot | null>(null);
  const [checkingAutomation, setCheckingAutomation] = useState(false);
  const [bridgeHealth, setBridgeHealth] = useState<LocalBridgeHealth | null>(null);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [activeRun, setActiveRun] = useState<HarnessRun | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const consecutiveIdlePollsRef = useRef(0);

  const activeProjectContext = useMemo(
    () => buildProjectExecutionContext(activeProject, skills, connectors),
    [activeProject, skills, connectors]
  );

  useEffect(() => {
    safeWriteStorage(STORAGE_KEYS.preferredChannel, preferredChannel);
  }, [preferredChannel]);

  const checkLocalBridge = useCallback(
    async (includeLocalDaemon = false) => {
      setCheckingAutomation(true);
      try {
        const snap = await detectAutomationStatus(preferredChannel, {
          includeLocalDaemon,
        });
        consecutiveIdlePollsRef.current = hasActiveAutomationTransport(snap)
          ? 0
          : consecutiveIdlePollsRef.current + 1;
        setAutomationStatus(snap);
        setBridgeHealth({
          reachable: snap.localDaemonReachable || snap.localServerCliReachable,
          checkedAt: snap.checkedAt,
          detectedClis: snap.detectedClis,
          source: snap.localDaemonReachable
            ? 'local_daemon'
            : snap.localServerCliReachable
              ? 'host_server'
              : 'none',
        });
      } finally {
        setCheckingAutomation(false);
      }
    },
    [preferredChannel]
  );

  // Visibility-aware + exponential backoff polling (12s active, up to 48s when idle, paused when hidden)
  useEffect(() => {
    let timerId: number | null = null;
    let disposed = false;

    const scheduleNext = () => {
      if (disposed) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      const delay = computeNextPollDelayMs({
        consecutiveIdleCount: consecutiveIdlePollsRef.current,
      });
      timerId = window.setTimeout(() => {
        void runCycle();
      }, delay);
    };

    const runCycle = async () => {
      if (disposed) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      await checkLocalBridge(false);
      scheduleNext();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (timerId !== null) {
          window.clearTimeout(timerId);
          timerId = null;
        }
      } else {
        consecutiveIdlePollsRef.current = 0;
        if (timerId !== null) {
          window.clearTimeout(timerId);
          timerId = null;
        }
        void runCycle();
      }
    };

    consecutiveIdlePollsRef.current = 0;
    void runCycle();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      disposed = true;
      if (timerId !== null) window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [checkLocalBridge]);

  const autoReadyProviderCount = useMemo(() => {
    if (!automationStatus) return 0;
    return Object.values(automationStatus.providers).filter(
      (p) => p && p.activeChannel !== 'manual_relay'
    ).length;
  }, [automationStatus]);

  const openBridgeModal = useCallback(() => {
    consecutiveIdlePollsRef.current = 0;
    setBridgeModalOpen(true);
  }, []);

  const closeBridgeModal = useCallback(() => {
    setBridgeModalOpen(false);
  }, []);

  const openNewProjectModal = useCallback(() => {
    setNewProjectModalOpen(true);
  }, []);

  const closeNewProjectModal = useCallback(() => {
    setNewProjectModalOpen(false);
  }, []);

  const closeMobileMenu = useCallback(() => {
    setMobileMenuOpen(false);
  }, []);

  const navigateToPlans = useCallback(() => {
    setActiveTab('plans');
  }, []);

  // --- Chat Handlers ---
  const handleNewChat = useCallback(() => {
    createNewChat(wt('newChat'));
    setActiveTab('chat');
  }, [createNewChat, wt]);

  const handleSelectChat = useCallback(
    (chatId: string) => {
      selectChat(chatId);
      setActiveTab('chat');
    },
    [selectChat]
  );

  const handleSendChatMessage = useCallback(
    (
      content: string,
      attachments: ChatAttachment[],
      compiledPrompt: string
    ) => {
      sendChatMessage(content, attachments, compiledPrompt);
    },
    [sendChatMessage]
  );

  const handleSubmitChatAssistantReply = useCallback(
    (userMessageId: string, replyText: string, durationMs?: number) => {
      submitChatAssistantReply(userMessageId, replyText, durationMs);
    },
    [submitChatAssistantReply]
  );

  // --- Project Handlers ---
  const handleCreateProject = useCallback(
    (project: ProjectWorkspace) => {
      createProject(project);
      setActiveTab('project');
      setActiveRun(null);
      setIsRunning(false);
      setValidationErrors([]);
    },
    [createProject]
  );

  const handleSelectProject = useCallback(
    (projectId: string) => {
      selectProject(projectId);
      setActiveTab('project');
      setValidationErrors([]);
    },
    [selectProject]
  );

  const handleSelectProjectTask = (projectId: string, taskId: string) => {
    selectProject(projectId);
    setActiveTab('project');
    setValidationErrors([]);
    setSelectedTaskRequest((prev) => ({
      projectId,
      taskId,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  };

  // --- Multi-AI Project Relay & Local CLI Execution ---
  const handleStopHarness = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsRunning(false);
    setActiveRun((prev) => (prev ? { ...prev, status: 'stopped' } : null));
  };

  const localizeValidationError = (msg: string): string => {
    if (msg.includes('Enter a task brief')) return t('errBriefEmpty');
    if (msg.includes('at least 8 characters')) return t('errBriefShort');
    if (msg.includes('Enable at least one agent')) return t('errNoEnabledAgent');
    if (msg.includes('Debate & Critique')) return t('errDebateMin');
    if (msg.includes('Parallel Council')) return t('errCouncilMin');
    if (msg.includes('Router & Specialists')) return t('errRouterMin');
    return msg;
  };

  const handleSubmitRelayStep = (
    stepId: string,
    output: string,
    skipped = false
  ) => {
    if (!activeRun) return;
    const updated = submitRelayStepOutput(
      activeRun,
      stepId,
      output,
      activeProjectContext.contextDocs,
      {
        skipped,
        replyLanguageDirective,
      }
    );
    setActiveRun(updated);
    if (updated.status === 'completed') {
      setIsRunning(false);
      const stamped: HarnessRun = {
        ...updated,
        projectId: activeProject.id,
      };
      upsertRun(stamped);
      if (stamped.finalOutput.trim()) {
        const artifactTitle = `${activeProject.name} · Run ${stamped.id.slice(-4)}.md`;
        appendProjectArtifact(
          activeProject.id,
          artifactTitle,
          stamped.finalOutput
        );
      }
    }
  };

  const handleRunViaLocalCliBridge = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsRunning(true);

    const { preset, contextDocs } = activeProjectContext;
    const stages = buildExecutionPlan(
      preset.agents,
      preset.topology,
      preset.maxRounds
    );
    const startedAt = new Date().toISOString();

    let workingRun: HarnessRun = {
      id: createId('cli'),
      projectId: activeProject.id,
      presetName: preset.name,
      topology: preset.topology,
      executionMode: 'local_cli',
      prompt: activeProject.brief.trim(),
      contextDocTitles: contextDocs.map((d) => d.title),
      status: 'in_progress',
      startedAt,
      totalDurationMs: 0,
      steps: [],
      finalOutput: '',
    };
    setActiveRun(workingRun);

    try {
      const response = await fetch(`${LOCAL_BRIDGE_URL}/run`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Tandem-Client': 'web-app',
        },
        body: JSON.stringify({
          prompt: activeProject.brief.trim(),
          topology: preset.topology,
          stages,
          agents: preset.agents.filter((a) => a.enabled),
          contextDocs,
          replyLanguageDirective,
        }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        throw new Error('Local CLI bridge returned an error response.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      const applyEvent = (event: Record<string, unknown>) => {
        const type = String(event.type ?? '');
        if (type === 'run_start') {
          workingRun = { ...workingRun, id: String(event.runId || workingRun.id) };
          setActiveRun({ ...workingRun });
        } else if (type === 'step_start' && event.step) {
          workingRun = {
            ...workingRun,
            steps: [...workingRun.steps, event.step as StepExecution],
          };
          setActiveRun({ ...workingRun });
        } else if (
          (type === 'step_complete' || type === 'step_error') &&
          event.step
        ) {
          const updatedStep = event.step as StepExecution;
          workingRun = {
            ...workingRun,
            steps: workingRun.steps.map((s) =>
              s.stepId === updatedStep.stepId ? updatedStep : s
            ),
          };
          setActiveRun({ ...workingRun });
        } else if (type === 'run_complete') {
          workingRun = {
            ...workingRun,
            status: (event.status as HarnessRun['status']) || 'completed',
            completedAt: String(event.completedAt || new Date().toISOString()),
            totalDurationMs: Number(event.totalDurationMs ?? 0),
            finalOutput: String(event.finalOutput ?? ''),
          };
          setActiveRun({ ...workingRun });
          upsertRun(workingRun);
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            applyEvent(JSON.parse(line) as Record<string, unknown>);
          } catch {
            // Skip fragment
          }
        }
      }
    } catch {
      if (!controller.signal.aborted) {
        setValidationErrors([t('errBridgeUnreachable')]);
        setActiveRun(null);
      }
    } finally {
      setIsRunning(false);
      abortRef.current = null;
    }
  };

  const handleStartProjectRelay = async () => {
    setActiveTab('project');
    const { preset, contextDocs } = activeProjectContext;
    const validation = validateHarnessBeforeRun(
      activeProject.brief,
      preset.agents,
      preset.topology
    );
    if (!validation.valid) {
      setValidationErrors(validation.errors.map(localizeValidationError));
      return;
    }

    setValidationErrors([]);

    if (executionMode === 'web_relay') {
      const session = createRelayRunSession(
        preset,
        activeProject.brief,
        contextDocs,
        plans,
        { replyLanguageDirective }
      );
      setActiveRun({ ...session, projectId: activeProject.id });
      setIsRunning(true);
      return;
    }

    await handleRunViaLocalCliBridge();
  };

  const handleChangeExecutionMode = useCallback(
    (mode: ExecutionMode) => {
      setExecutionMode(mode);
      setValidationErrors([]);
      if (mode === 'local_cli' && !bridgeHealth) {
        void checkLocalBridge();
      }
    },
    [bridgeHealth, checkLocalBridge]
  );

  const handleRedetectAutomation = useCallback(
    (includeDaemon = false) => {
      consecutiveIdlePollsRef.current = 0;
      void checkLocalBridge(includeDaemon);
    },
    [checkLocalBridge]
  );

  const handlePinRepoKnowledge = useCallback(
    (title: string, content: string) => {
      appendProjectArtifact(activeProject.id, title, content);
    },
    [appendProjectArtifact, activeProject.id]
  );

  const manifestJson = useMemo(() => {
    if (!bridgeModalOpen) return '';
    return buildSubscriptionManifest(
      plans,
      activeProjectContext.preset,
      activeProjectContext.contextDocs,
      activeProject.brief,
      { replyLanguageDirective }
    );
  }, [
    bridgeModalOpen,
    plans,
    activeProjectContext,
    activeProject.brief,
    replyLanguageDirective,
  ]);

  const runnerScript = useMemo(
    () => (bridgeModalOpen ? buildLocalRunnerScript() : ''),
    [bridgeModalOpen]
  );

  const currentTabBreadcrumb = useMemo(() => {
    switch (activeTab) {
      case 'chat':
        return activeChat?.title ?? wt('newChat');
      case 'project':
        return activeProject.name;
      case 'skills':
        return wt('navSkills');
      case 'connectors':
        return wt('navConnectors');
      case 'plans':
        return wt('navSubscriptions');
      case 'traces':
        return wt('navTraces');
    }
  }, [activeTab, activeChat, activeProject, wt]);

  const activeProjectRuns = useMemo(
    () =>
      runs.filter(
        (r) => !r.projectId || r.projectId === activeProject.id
      ),
    [runs, activeProject.id]
  );

  const lazyFallback = (
    <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-400">
      Loading view…
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      <SidebarNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        chats={chats}
        activeChatId={activeChat?.id ?? null}
        onNewChat={handleNewChat}
        onSelectChat={handleSelectChat}
        onDeleteChat={deleteChat}
        projects={projects}
        activeProjectId={activeProject.id}
        activeFocusedTaskId={
          selectedTaskRequest?.projectId === activeProject.id
            ? selectedTaskRequest.taskId
            : null
        }
        onOpenNewProjectModal={openNewProjectModal}
        onSelectProject={handleSelectProject}
        onSelectProjectTask={handleSelectProjectTask}
        onDeleteProject={deleteProject}
        skills={skills}
        connectors={connectors}
        plans={plans}
        runCount={runs.length}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={closeMobileMenu}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Single-Row Top Header */}
        <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={t('openNavMenu')}
              className="lg:hidden rounded-md p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              <Menu className="h-4 w-4" />
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-medium text-slate-500 whitespace-nowrap hidden sm:inline">
                {t('workspacePersonal')}
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">
                {currentTabBreadcrumb}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              data-testid="storage-backend-badge"
              title={
                storageBackend === 'sqlite'
                  ? 'Workspace persisted in local SQLite database'
                  : 'Workspace persisted in browser localStorage'
              }
              className={`hidden md:inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium ${
                storageBackend === 'sqlite'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600'
                  : 'border-slate-200 bg-slate-50 text-slate-600'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  storageBackend === 'sqlite' ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
              {storageBackend === 'sqlite' ? 'SQLite' : 'Local'}
            </span>

            <ThemeToggle />
            <LanguageSwitcher />

            <button
              type="button"
              data-testid="header-auto-bridge-btn"
              onClick={openBridgeModal}
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                autoReadyProviderCount > 0
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full shrink-0 ${
                  autoReadyProviderCount > 0
                    ? 'bg-emerald-500'
                    : automationStatus?.extensionInstalled ||
                        automationStatus?.localDaemonReachable
                      ? 'bg-amber-500'
                      : 'bg-slate-300'
                }`}
                aria-hidden="true"
              />
              <Terminal className="h-3.5 w-3.5" />
              <span>
                {autoReadyProviderCount > 0
                  ? wt('autoBridgeReadyBadge', { count: autoReadyProviderCount })
                  : wt('autoBridgeButton')}
              </span>
            </button>

            {isRunning ? (
              <button
                type="button"
                onClick={handleStopHarness}
                className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 whitespace-nowrap shrink-0"
              >
                <Square className="h-3.5 w-3.5" />
                <span>{t('stopSession')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleNewChat}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{wt('newChat')}</span>
              </button>
            )}
          </div>
        </header>

        {storageWarning && (
          <div
            role="alert"
            className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-900"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
              <span className="truncate">{storageWarning}</span>
            </div>
            <button
              type="button"
              onClick={dismissStorageWarning}
              aria-label="Dismiss storage warning"
              className="rounded p-1 text-amber-700 hover:bg-amber-100 shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-5">
          {activeTab === 'chat' && (
            activeChat ? (
              <Suspense fallback={lazyFallback}>
                <ChatWorkspace
                  chat={activeChat}
                  plans={plans}
                  skills={skills}
                  connectors={connectors}
                  onChangeProviderModel={(providerId, modelId) =>
                    updateActiveChat((c) => ({ ...c, providerId, modelId }))
                  }
                  onToggleChatSkill={(skillId) =>
                    updateActiveChat((c) => ({
                      ...c,
                      activeSkillIds: c.activeSkillIds.includes(skillId)
                        ? c.activeSkillIds.filter((id) => id !== skillId)
                        : [...c.activeSkillIds, skillId],
                    }))
                  }
                  onToggleChatConnector={(connectorId) =>
                    updateActiveChat((c) => ({
                      ...c,
                      activeConnectorIds: c.activeConnectorIds.includes(connectorId)
                        ? c.activeConnectorIds.filter((id) => id !== connectorId)
                        : [...c.activeConnectorIds, connectorId],
                    }))
                  }
                  onSendMessage={handleSendChatMessage}
                  onSubmitAssistantReply={handleSubmitChatAssistantReply}
                  automationStatus={automationStatus}
                  preferredChannel={preferredChannel}
                  onOpenBridgeModal={openBridgeModal}
                />
              </Suspense>
            ) : (
              <div className="py-20 text-center space-y-3">
                <p className="text-sm text-slate-500">{wt('noChatsYet')}</p>
                <button
                  type="button"
                  onClick={handleNewChat}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{wt('newChat')}</span>
                </button>
              </div>
            )
          )}

          {activeTab === 'project' && (
            <ProjectWorkspaceView
              project={activeProject}
              plans={plans}
              skills={skills}
              connectors={connectors}
              projectRuns={activeProjectRuns}
              activeRun={
                activeRun?.projectId === activeProject.id ? activeRun : null
              }
              isRunning={isRunning && activeRun?.projectId === activeProject.id}
              executionMode={executionMode}
              onChangeExecutionMode={handleChangeExecutionMode}
              bridgeHealth={bridgeHealth}
              automationStatus={automationStatus}
              preferredChannel={preferredChannel}
              onCheckLocalBridge={checkLocalBridge}
              onOpenBridgeModal={openBridgeModal}
              validationErrors={validationErrors}
              onUpdateProject={updateActiveProject}
              onStartProjectRelay={() => void handleStartProjectRelay()}
              onStopHarness={handleStopHarness}
              onSubmitRelayStep={handleSubmitRelayStep}
              onImportRun={upsertRun}
              onNavigatePlans={navigateToPlans}
              externalFocusedTaskId={
                selectedTaskRequest?.projectId === activeProject.id
                  ? selectedTaskRequest.taskId
                  : null
              }
              externalFocusNonce={
                selectedTaskRequest?.projectId === activeProject.id
                  ? selectedTaskRequest.nonce
                  : 0
              }
            />
          )}

          {activeTab === 'skills' && (
            <Suspense fallback={lazyFallback}>
              <SkillsView
                skills={skills}
                onToggleSkill={toggleSkill}
                onAddSkill={addSkill}
                onDeleteSkill={deleteSkill}
              />
            </Suspense>
          )}

          {activeTab === 'connectors' && (
            <Suspense fallback={lazyFallback}>
              <ConnectorsView
                connectors={connectors}
                onUpdateConnector={updateConnector}
                onAddCustomConnector={addCustomConnector}
                onDeleteConnector={deleteConnector}
                onPinRepoKnowledge={handlePinRepoKnowledge}
              />
            </Suspense>
          )}

          {activeTab === 'plans' && (
            <Suspense fallback={lazyFallback}>
              <SubscribedPlansView
                plans={plans}
                bridgeHealth={bridgeHealth}
                onUpdatePlan={updatePlan}
                onCheckLocalBridge={checkLocalBridge}
                onOpenBridgeModal={openBridgeModal}
              />
            </Suspense>
          )}

          {activeTab === 'traces' && (
            <Suspense fallback={lazyFallback}>
              <RunTracesView
                runs={runs}
                selectedRunId={selectedTraceRunId}
                onSelectRun={selectTraceRun}
                onImportRun={upsertRun}
              />
            </Suspense>
          )}
        </main>
      </div>

      {newProjectModalOpen && (
        <Suspense fallback={null}>
          <NewProjectModal
            open={newProjectModalOpen}
            onClose={closeNewProjectModal}
            plans={plans}
            skills={skills}
            connectors={connectors}
            onCreateProject={handleCreateProject}
          />
        </Suspense>
      )}

      {bridgeModalOpen && (
        <Suspense fallback={null}>
          <ExportManifestModal
            open={bridgeModalOpen}
            onClose={closeBridgeModal}
            manifestJson={manifestJson}
            runnerScript={runnerScript}
            presetName={activeProject.name}
            plans={plans}
            automationStatus={automationStatus}
            checkingAutomation={checkingAutomation}
            preferredChannel={preferredChannel}
            onChangePreferredChannel={setPreferredChannel}
            onRedetectAutomation={handleRedetectAutomation}
          />
        </Suspense>
      )}
    </div>
  );
}
