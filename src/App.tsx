import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Menu, Plus, Square, Terminal } from 'lucide-react';
import {
  DEFAULT_SUBSCRIBED_PLANS,
  SEEDED_RUN_HISTORY,
} from './data/presets';
import {
  DEFAULT_CHATS,
  DEFAULT_CONNECTORS,
  DEFAULT_PROJECTS,
  DEFAULT_SKILLS,
} from './data/workspaceSeeds';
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
import { buildProjectExecutionContext } from './lib/workspaceLogic';
import type {
  AutomationChannel,
  AutomationStatusSnapshot,
  ChatAttachment,
  ChatSession,
  ExecutionMode,
  HarnessRun,
  LocalBridgeHealth,
  ProjectWorkspace,
  ProviderId,
  StepExecution,
  SubscribedPlan,
  WorkspaceConnector,
  WorkspaceSkill,
  WorkspaceTab,
} from './types/harness';
import { SidebarNav } from './components/SidebarNav';
import { ChatWorkspace } from './components/ChatWorkspace';
import { ProjectWorkspaceView } from './components/ProjectWorkspaceView';
import { NewProjectModal } from './components/NewProjectModal';
import { SkillsView } from './components/SkillsView';
import { ConnectorsView } from './components/ConnectorsView';
import { SubscribedPlansView } from './components/SubscribedPlansView';
import { RunTracesView } from './components/RunTracesView';
import { ExportManifestModal } from './components/ExportManifestModal';
import { LanguageSwitcher } from './components/LanguageSwitcher';
import { useLanguage } from './lib/LanguageContext';
import { useWorkspaceText } from './lib/workspaceI18n';

const STORAGE_KEYS = {
  chats: 'tandem_personal_chats_v1',
  projects: 'tandem_personal_projects_v1',
  skills: 'tandem_personal_skills_v1',
  connectors: 'tandem_personal_connectors_v1',
  plans: 'tandem_personal_plans_v2',
  runs: 'tandem_personal_runs_v2',
} as const;

function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const { t, replyLanguageDirective } = useLanguage();
  const wt = useWorkspaceText();

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('project');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [newProjectModalOpen, setNewProjectModalOpen] = useState(false);
  const [bridgeModalOpen, setBridgeModalOpen] = useState(false);

  const [plans, setPlans] = useState<SubscribedPlan[]>(() =>
    loadStored(STORAGE_KEYS.plans, DEFAULT_SUBSCRIBED_PLANS)
  );
  const [skills, setSkills] = useState<WorkspaceSkill[]>(() =>
    loadStored(STORAGE_KEYS.skills, DEFAULT_SKILLS)
  );
  const [connectors, setConnectors] = useState<WorkspaceConnector[]>(() =>
    loadStored(STORAGE_KEYS.connectors, DEFAULT_CONNECTORS)
  );
  const [projects, setProjects] = useState<ProjectWorkspace[]>(() => {
    const loaded = loadStored(STORAGE_KEYS.projects, DEFAULT_PROJECTS);
    return loaded.length > 0 ? loaded : DEFAULT_PROJECTS;
  });
  const [activeProjectId, setActiveProjectId] = useState<string>(
    () =>
      loadStored(STORAGE_KEYS.projects, DEFAULT_PROJECTS)[0]?.id ??
      DEFAULT_PROJECTS[0].id
  );
  const [selectedTaskRequest, setSelectedTaskRequest] = useState<{
    projectId: string;
    taskId: string;
    nonce: number;
  } | null>(null);
  const [chats, setChats] = useState<ChatSession[]>(() =>
    loadStored(STORAGE_KEYS.chats, DEFAULT_CHATS)
  );
  const [activeChatId, setActiveChatId] = useState<string | null>(
    () => loadStored(STORAGE_KEYS.chats, DEFAULT_CHATS)[0]?.id ?? null
  );
  const [runs, setRuns] = useState<HarnessRun[]>(() =>
    loadStored(STORAGE_KEYS.runs, SEEDED_RUN_HISTORY)
  );
  const [selectedTraceRunId, setSelectedTraceRunId] = useState<string | null>(
    SEEDED_RUN_HISTORY[0]?.id ?? null
  );

  const [executionMode, setExecutionMode] = useState<ExecutionMode>('web_relay');
  const [preferredChannel, setPreferredChannel] = useState<AutomationChannel>(() =>
    loadStored<AutomationChannel>('tandem_preferred_channel_v1', 'auto')
  );
  const [automationStatus, setAutomationStatus] =
    useState<AutomationStatusSnapshot | null>(null);
  const [checkingAutomation, setCheckingAutomation] = useState(false);
  const [bridgeHealth, setBridgeHealth] = useState<LocalBridgeHealth | null>(null);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [activeRun, setActiveRun] = useState<HarnessRun | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0],
    [projects, activeProjectId]
  );

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) ?? chats[0] ?? null,
    [chats, activeChatId]
  );

  const activeProjectContext = useMemo(
    () => buildProjectExecutionContext(activeProject, skills, connectors),
    [activeProject, skills, connectors]
  );

  // Persist workspace state to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.plans, JSON.stringify(plans));
    } catch {
      // Ignore storage quota errors
    }
  }, [plans]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.skills, JSON.stringify(skills));
    } catch {
      // Ignore storage quota errors
    }
  }, [skills]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.connectors,
        JSON.stringify(connectors)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [connectors]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.projects,
        JSON.stringify(projects)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [projects]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.chats,
        JSON.stringify(chats.slice(0, 40))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [chats]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.runs,
        JSON.stringify(runs.slice(0, 30))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [runs]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        'tandem_preferred_channel_v1',
        JSON.stringify(preferredChannel)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [preferredChannel]);

  const checkLocalBridge = useCallback(
    async (includeLocalDaemon = false) => {
      setCheckingAutomation(true);
      try {
        const snap = await detectAutomationStatus(preferredChannel, {
          includeLocalDaemon,
        });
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

  // Automatically detect Host Server CLI + Chrome Extension status on mount and every 12s
  useEffect(() => {
    void checkLocalBridge(false);
    const interval = window.setInterval(() => {
      void checkLocalBridge(false);
    }, 12000);
    return () => window.clearInterval(interval);
  }, [checkLocalBridge]);

  const autoReadyProviderCount = useMemo(() => {
    if (!automationStatus) return 0;
    return Object.values(automationStatus.providers).filter(
      (p) => p && p.activeChannel !== 'manual_relay'
    ).length;
  }, [automationStatus]);

  // --- Chat Handlers ---
  const handleNewChat = () => {
    const defaultPlan = plans.find((p) => p.subscribed) ?? plans[0];
    const freshChat: ChatSession = {
      id: `chat-${Date.now().toString(36)}`,
      title: wt('newChat'),
      providerId: defaultPlan.id,
      modelId: defaultPlan.defaultModel,
      activeSkillIds: skills.filter((s) => s.enabled).map((s) => s.id),
      activeConnectorIds: connectors.filter((c) => c.connected).map((c) => c.id),
      messages: [],
      updatedAt: new Date().toISOString(),
    };
    setChats((prev) => [freshChat, ...prev]);
    setActiveChatId(freshChat.id);
    setActiveTab('chat');
  };

  const handleSelectChat = (chatId: string) => {
    setActiveChatId(chatId);
    setActiveTab('chat');
  };

  const handleDeleteChat = (chatId: string) => {
    setChats((prev) => {
      const remaining = prev.filter((c) => c.id !== chatId);
      if (activeChatId === chatId) {
        setActiveChatId(remaining[0]?.id ?? null);
      }
      return remaining;
    });
  };

  const updateActiveChat = (updater: (chat: ChatSession) => ChatSession) => {
    if (!activeChat) return;
    setChats((prev) =>
      prev.map((c) => (c.id === activeChat.id ? updater(c) : c))
    );
  };

  const handleSendChatMessage = (
    content: string,
    attachments: ChatAttachment[],
    compiledPrompt: string
  ) => {
    if (!activeChat) return;
    const now = new Date().toISOString();
    const userMsgId = `msg-${Date.now().toString(36)}`;
    const isFirstMessage = activeChat.messages.length === 0;
    const derivedTitle =
      isFirstMessage && content.trim()
        ? content.trim().slice(0, 48)
        : activeChat.title;

    updateActiveChat((c) => ({
      ...c,
      title: derivedTitle,
      updatedAt: now,
      messages: [
        ...c.messages,
        {
          id: userMsgId,
          role: 'user',
          providerId: c.providerId,
          modelId: c.modelId,
          content,
          attachments,
          compiledPrompt,
          awaitingReply: true,
          createdAt: now,
        },
      ],
    }));
  };

  const handleSubmitChatAssistantReply = (
    userMessageId: string,
    replyText: string
  ) => {
    if (!activeChat) return;
    const now = new Date().toISOString();
    updateActiveChat((c) => ({
      ...c,
      updatedAt: now,
      messages: [
        ...c.messages.map((m) =>
          m.id === userMessageId ? { ...m, awaitingReply: false } : m
        ),
        {
          id: `reply-${Date.now().toString(36)}`,
          role: 'assistant',
          providerId: c.providerId,
          modelId: c.modelId,
          content: replyText,
          attachments: [],
          createdAt: now,
        },
      ],
    }));
  };

  // --- Project Handlers ---
  const handleCreateProject = (project: ProjectWorkspace) => {
    setProjects((prev) => [project, ...prev]);
    setActiveProjectId(project.id);
    setActiveTab('project');
    setActiveRun(null);
    setIsRunning(false);
    setValidationErrors([]);
  };

  const handleSelectProject = (projectId: string) => {
    setActiveProjectId(projectId);
    setActiveTab('project');
    setValidationErrors([]);
  };

  const handleSelectProjectTask = (projectId: string, taskId: string) => {
    setActiveProjectId(projectId);
    setActiveTab('project');
    setValidationErrors([]);
    setSelectedTaskRequest((prev) => ({
      projectId,
      taskId,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  };

  const handleDeleteProject = (projectId: string) => {
    setProjects((prev) => {
      if (prev.length <= 1) return prev;
      const remaining = prev.filter((p) => p.id !== projectId);
      if (activeProjectId === projectId) {
        setActiveProjectId(remaining[0].id);
      }
      return remaining;
    });
  };

  const handleUpdateActiveProject = (updates: Partial<ProjectWorkspace>) => {
    const now = new Date().toISOString();
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id ? { ...p, ...updates, updatedAt: now } : p
      )
    );
  };

  // --- Skills & Connectors Handlers ---
  const handleToggleSkill = (skillId: string) => {
    setSkills((prev) =>
      prev.map((s) => (s.id === skillId ? { ...s, enabled: !s.enabled } : s))
    );
  };

  const handleAddSkill = (skill: WorkspaceSkill) => {
    setSkills((prev) => [skill, ...prev]);
    // Automatically enable in active project if enabled
    if (skill.enabled) {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === activeProject.id
            ? { ...p, enabledSkillIds: [...p.enabledSkillIds, skill.id] }
            : p
        )
      );
    }
  };

  const handleDeleteSkill = (skillId: string) => {
    setSkills((prev) => prev.filter((s) => s.id !== skillId));
    setProjects((prev) =>
      prev.map((p) => ({
        ...p,
        enabledSkillIds: p.enabledSkillIds.filter((id) => id !== skillId),
      }))
    );
    setChats((prev) =>
      prev.map((c) => ({
        ...c,
        activeSkillIds: c.activeSkillIds.filter((id) => id !== skillId),
      }))
    );
  };

  const handleUpdateConnector = (
    connectorId: string,
    updates: Partial<WorkspaceConnector>
  ) => {
    setConnectors((prev) =>
      prev.map((c) => (c.id === connectorId ? { ...c, ...updates } : c))
    );
  };

  const handleAddCustomConnector = (connector: WorkspaceConnector) => {
    setConnectors((prev) => [connector, ...prev]);
  };

  const handleDeleteConnector = (connectorId: string) => {
    setConnectors((prev) => prev.filter((c) => c.id !== connectorId));
  };

  const handleUpdatePlan = (id: ProviderId, updates: Partial<SubscribedPlan>) => {
    setPlans((prev) =>
      prev.map((plan) => (plan.id === id ? { ...plan, ...updates } : plan))
    );
  };

  const handleImportRun = (imported: HarnessRun) => {
    setRuns((prev) => [imported, ...prev.filter((r) => r.id !== imported.id)]);
    setSelectedTraceRunId(imported.id);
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
    setActiveRun((prev) => {
      if (!prev) return prev;
      const updated = submitRelayStepOutput(
        prev,
        stepId,
        output,
        activeProjectContext.contextDocs,
        {
          skipped,
          replyLanguageDirective,
        }
      );
      if (updated.status === 'completed') {
        setIsRunning(false);
        const stamped: HarnessRun = {
          ...updated,
          projectId: activeProject.id,
        };
        setRuns((existing) => [
          stamped,
          ...existing.filter((r) => r.id !== stamped.id),
        ]);
        setSelectedTraceRunId(stamped.id);
        // Save final deliverable into Project Beta Artifacts automatically
        if (stamped.finalOutput.trim()) {
          const artifactTitle = `${activeProject.name} · Run ${stamped.id.slice(-4)}.md`;
          setProjects((projList) =>
            projList.map((p) =>
              p.id === activeProject.id
                ? {
                    ...p,
                    knowledgeItems: [
                      {
                        id: `art-${Date.now().toString(36)}`,
                        title: artifactTitle,
                        kind: 'artifact',
                        content: stamped.finalOutput,
                        includedInRuns: true,
                        updatedAt: new Date().toISOString(),
                      },
                      ...p.knowledgeItems,
                    ],
                  }
                : p
            )
          );
        }
      }
      return updated;
    });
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
      id: `cli-${Date.now().toString(36)}`,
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
        headers: { 'Content-Type': 'application/json' },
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
          setRuns((prev) => [
            workingRun,
            ...prev.filter((r) => r.id !== workingRun.id),
          ]);
          setSelectedTraceRunId(workingRun.id);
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

  const manifestJson = useMemo(
    () =>
      buildSubscriptionManifest(
        plans,
        activeProjectContext.preset,
        activeProjectContext.contextDocs,
        activeProject.brief,
        { replyLanguageDirective }
      ),
    [plans, activeProjectContext, activeProject.brief, replyLanguageDirective]
  );

  const runnerScript = useMemo(() => buildLocalRunnerScript(), []);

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

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      <SidebarNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        chats={chats}
        activeChatId={activeChat?.id ?? null}
        onNewChat={handleNewChat}
        onSelectChat={handleSelectChat}
        onDeleteChat={handleDeleteChat}
        projects={projects}
        activeProjectId={activeProject.id}
        activeFocusedTaskId={
          selectedTaskRequest?.projectId === activeProject.id
            ? selectedTaskRequest.taskId
            : null
        }
        onOpenNewProjectModal={() => setNewProjectModalOpen(true)}
        onSelectProject={handleSelectProject}
        onSelectProjectTask={handleSelectProjectTask}
        onDeleteProject={handleDeleteProject}
        skills={skills}
        connectors={connectors}
        plans={plans}
        runCount={runs.length}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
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
            <LanguageSwitcher />

            <button
              type="button"
              data-testid="header-auto-bridge-btn"
              onClick={() => setBridgeModalOpen(true)}
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                autoReadyProviderCount > 0
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100/70'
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

        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-5">
          {activeTab === 'chat' && (
            activeChat ? (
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
                onOpenBridgeModal={() => setBridgeModalOpen(true)}
              />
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
              onChangeExecutionMode={(mode) => {
                setExecutionMode(mode);
                setValidationErrors([]);
                if (mode === 'local_cli' && !bridgeHealth) {
                  void checkLocalBridge();
                }
              }}
              bridgeHealth={bridgeHealth}
              automationStatus={automationStatus}
              preferredChannel={preferredChannel}
              onCheckLocalBridge={checkLocalBridge}
              onOpenBridgeModal={() => setBridgeModalOpen(true)}
              validationErrors={validationErrors}
              onUpdateProject={handleUpdateActiveProject}
              onStartProjectRelay={() => void handleStartProjectRelay()}
              onStopHarness={handleStopHarness}
              onSubmitRelayStep={handleSubmitRelayStep}
              onImportRun={handleImportRun}
              onNavigatePlans={() => setActiveTab('plans')}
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
            <SkillsView
              skills={skills}
              onToggleSkill={handleToggleSkill}
              onAddSkill={handleAddSkill}
              onDeleteSkill={handleDeleteSkill}
            />
          )}

          {activeTab === 'connectors' && (
            <ConnectorsView
              connectors={connectors}
              onUpdateConnector={handleUpdateConnector}
              onAddCustomConnector={handleAddCustomConnector}
              onDeleteConnector={handleDeleteConnector}
            />
          )}

          {activeTab === 'plans' && (
            <SubscribedPlansView
              plans={plans}
              bridgeHealth={bridgeHealth}
              onUpdatePlan={handleUpdatePlan}
              onCheckLocalBridge={checkLocalBridge}
              onOpenBridgeModal={() => setBridgeModalOpen(true)}
            />
          )}

          {activeTab === 'traces' && (
            <RunTracesView
              runs={runs}
              selectedRunId={selectedTraceRunId}
              onSelectRun={setSelectedTraceRunId}
              onImportRun={handleImportRun}
            />
          )}
        </main>
      </div>

      <NewProjectModal
        open={newProjectModalOpen}
        onClose={() => setNewProjectModalOpen(false)}
        plans={plans}
        skills={skills}
        connectors={connectors}
        onCreateProject={handleCreateProject}
      />

      <ExportManifestModal
        open={bridgeModalOpen}
        onClose={() => setBridgeModalOpen(false)}
        manifestJson={manifestJson}
        runnerScript={runnerScript}
        presetName={activeProject.name}
        plans={plans}
        automationStatus={automationStatus}
        checkingAutomation={checkingAutomation}
        preferredChannel={preferredChannel}
        onChangePreferredChannel={setPreferredChannel}
        onRedetectAutomation={(includeDaemon = false) =>
          void checkLocalBridge(includeDaemon)
        }
      />
    </div>
  );
}
