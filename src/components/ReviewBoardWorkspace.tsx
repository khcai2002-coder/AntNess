import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  CircleDot,
  FileCode2,
  GitBranch,
  ListChecks,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { createId } from '../lib/id';
import { useLanguage } from '../lib/LanguageContext';
import { useWorkspaceText } from '../lib/workspaceI18n';
import {
  advanceProjectTaskWorkflow,
  compileLeadPlanningPrompt,
  compileProjectChatPrompt,
  resolveAutoActiveAgent,
} from '../lib/workspaceLogic';
import {
  deriveReviewTaskProgress,
  type VisualStatusKind,
} from '../lib/workflowCanvasLayout';
import type {
  AutomationChannel,
  AutomationStatusSnapshot,
  ChatAttachment,
  ChatMessage,
  ChatSession,
  HarnessAgent,
  ProjectChatThread,
  ProjectReviewTask,
  ProjectWorkspace,
  ProviderId,
  ReviewTaskKind,
  SubscribedPlan,
  WorkspaceConnector,
  WorkspaceSkill,
} from '../types/harness';
import { WorkflowStatusBadge } from './WorkflowStatusBadge';

const ChatWorkspace = lazy(() =>
  import('./ChatWorkspace').then((m) => ({ default: m.ChatWorkspace }))
);

interface ReviewBoardWorkspaceProps {
  project: ProjectWorkspace;
  plans: SubscribedPlan[];
  skills: WorkspaceSkill[];
  connectors: WorkspaceConnector[];
  automationStatus: AutomationStatusSnapshot | null;
  preferredChannel: AutomationChannel;
  onOpenBridgeModal: () => void;
  onUpdateProject: (updates: Partial<ProjectWorkspace>) => void;
  onToggleProjectSkill: (skillId: string) => void;
  onToggleProjectConnector: (connectorId: string) => void;
  onSaveDeliverable?: (title: string, content: string) => void;
  externalFocusedTaskId?: string | null;
  externalFocusNonce?: number;
}

const PROVIDER_CHIP: Record<ProviderId, { short: string; avatarBg: string }> = {
  gemini: { short: 'G', avatarBg: 'bg-blue-600 text-white' },
  chatgpt: { short: 'GP', avatarBg: 'bg-emerald-600 text-white' },
  claude: { short: 'C', avatarBg: 'bg-amber-600 text-white' },
  perplexity: { short: 'Px', avatarBg: 'bg-cyan-600 text-white' },
  copilot: { short: 'GH', avatarBg: 'bg-slate-800 text-white' },
  ollama: { short: 'OL', avatarBg: 'bg-zinc-700 text-white' },
};

export function ReviewBoardWorkspace({
  project,
  plans,
  skills,
  connectors,
  automationStatus,
  preferredChannel,
  onOpenBridgeModal,
  onUpdateProject,
  onToggleProjectSkill,
  onToggleProjectConnector,
  onSaveDeliverable,
  externalFocusedTaskId,
  externalFocusNonce = 0,
}: ReviewBoardWorkspaceProps) {
  const { t } = useLanguage();
  const wt = useWorkspaceText();

  const [leftTab, setLeftTab] = useState<'chat' | 'confirm'>('chat');
  const [focusedTaskId, setFocusedTaskId] = useState<string | null>(null);
  const [inlineCardCollapsed, setInlineCardCollapsed] = useState(false);
  const [expandedArtifactTaskId, setExpandedArtifactTaskId] = useState<string | null>(null);

  // Sync focus when user clicks a task inside the Sidebar Project Progress Flow
  useEffect(() => {
    if (!externalFocusedTaskId || externalFocusNonce <= 0) return;
    setFocusedTaskId(externalFocusedTaskId);
    setInlineCardCollapsed(false);
    const target = project.reviewTasks.find(
      (task) => task.id === externalFocusedTaskId
    );
    if (target?.status === 'completed') {
      setLeftTab('confirm');
    } else {
      setLeftTab('chat');
    }
  }, [externalFocusedTaskId, externalFocusNonce, project.reviewTasks]);

  // Per-card transient selection & notes before user clicks Confirm
  const [draftOptionByTask, setDraftOptionByTask] = useState<Record<string, string>>({});
  const [draftNoteByTask, setDraftNoteByTask] = useState<Record<string, string>>({});

  // Inline Create New Confirmation / Test Card (from Confirm & Test tab or Lead Planning Thread)
  const [showCreateCard, setShowCreateCard] = useState(false);
  const [newCardTitle, setNewCardTitle] = useState('');
  const [newCardPrompt, setNewCardPrompt] = useState('');
  const [newCardKind, setNewCardKind] = useState<ReviewTaskKind>('choice');
  const [newCardAgentId, setNewCardAgentId] = useState<string>(
    project.agents[0]?.id ?? ''
  );
  const [newCardLines, setNewCardLines] = useState('');

  const planById = useMemo(
    () => new Map(plans.map((p) => [p.id, p])),
    [plans]
  );

  const defaultPlan = useMemo(
    () => plans.find((p) => p.subscribed) ?? plans[0],
    [plans]
  );

  const enabledAgents = useMemo(() => {
    const enabled = project.agents.filter((a) => a.enabled);
    return enabled.length > 0 ? enabled : project.agents;
  }, [project.agents]);

  const leadAgent = enabledAgents[0];

  // Normalize threads: ensure a Main Execution Flow thread always exists
  const threads: ProjectChatThread[] = useMemo(() => {
    if (project.threads && project.threads.length > 0) {
      return project.threads;
    }
    return [
      {
        id: 'thread-main',
        title: wt('reviewThreadMain'),
        kind: 'main',
        messages: project.chatMessages ?? [],
        updatedAt: project.updatedAt,
      },
    ];
  }, [project.threads, project.chatMessages, project.updatedAt, wt]);

  const activeThread = useMemo(() => {
    return (
      threads.find((th) => th.id === project.activeThreadId) ?? threads[0]
    );
  }, [threads, project.activeThreadId]);

  const isPlanningThread = activeThread.kind === 'planning';
  const autoSwitchEnabled = project.autoSwitchAgents !== false;

  // Mode + task progress driven auto-switching
  const autoResolution = useMemo(
    () => resolveAutoActiveAgent(project),
    [project]
  );

  const activeAgent: HarnessAgent | undefined = useMemo(() => {
    if (isPlanningThread) {
      return (
        project.agents.find((a) => a.id === activeThread.agentId) ?? leadAgent
      );
    }
    if (autoSwitchEnabled && autoResolution.agent) {
      return autoResolution.agent;
    }
    return (
      project.agents.find((a) => a.id === project.chatAgentId) ??
      autoResolution.agent ??
      leadAgent
    );
  }, [
    isPlanningThread,
    activeThread.agentId,
    leadAgent,
    autoSwitchEnabled,
    autoResolution.agent,
    project.agents,
    project.chatAgentId,
  ]);

  const progressSummary = useMemo(
    () => deriveReviewTaskProgress(project.reviewTasks),
    [project.reviewTasks]
  );

  const pendingTasks = useMemo(
    () => project.reviewTasks.filter((task) => task.status !== 'completed'),
    [project.reviewTasks]
  );

  const completedTasks = useMemo(
    () => project.reviewTasks.filter((task) => task.status === 'completed'),
    [project.reviewTasks]
  );

  const spotlightTask: ProjectReviewTask | undefined = useMemo(() => {
    if (focusedTaskId) {
      const match = pendingTasks.find((t) => t.id === focusedTaskId);
      if (match) return match;
    }
    return (
      pendingTasks.find((t) => t.status === 'in_review') ??
      pendingTasks.find((t) => t.status === 'in_progress') ??
      pendingTasks[0]
    );
  }, [focusedTaskId, pendingTasks]);

  const chatSession: ChatSession = useMemo(
    () => ({
      id: `${project.id}-${activeThread.id}`,
      title: activeThread.title,
      providerId: activeAgent?.providerId ?? project.chatProviderId ?? defaultPlan.id,
      modelId: activeAgent?.modelId ?? project.chatModelId ?? defaultPlan.defaultModel,
      activeSkillIds: project.enabledSkillIds,
      activeConnectorIds: project.enabledConnectorIds,
      messages: activeThread.messages,
      updatedAt: activeThread.updatedAt,
    }),
    [project, activeThread, activeAgent, defaultPlan]
  );

  const topologyLabel = useMemo(() => {
    switch (project.topology) {
      case 'parallel_council':
        return t('topologyParallelCouncil');
      case 'debate':
        return t('topologyDebate');
      case 'router':
        return t('topologyRouter');
      default:
        return t('topologySequential');
    }
  }, [project.topology, t]);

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

  const taskKindLabel = (kind?: ReviewTaskKind): string => {
    if (kind === 'test') return wt('nuphosTestTag');
    if (kind === 'confirm') return wt('nuphosConfirmTag');
    return wt('nuphosChoiceTag');
  };

  const updateActiveThreadMessages = (
    updater: (prev: ChatMessage[]) => ChatMessage[],
    extraProjectUpdates?: Partial<ProjectWorkspace>
  ) => {
    const now = new Date().toISOString();
    const nextThreads = threads.map((th) =>
      th.id === activeThread.id
        ? { ...th, messages: updater(th.messages), updatedAt: now }
        : th
    );
    const mainThread = nextThreads.find((th) => th.kind === 'main') ?? nextThreads[0];
    onUpdateProject({
      threads: nextThreads,
      activeThreadId: activeThread.id,
      chatMessages: mainThread.messages,
      ...extraProjectUpdates,
    });
  };

  const appendMainFlowSystemNote = (
    content: string,
    agent: HarnessAgent | undefined,
    extraUpdates: Partial<ProjectWorkspace>
  ) => {
    const now = new Date().toISOString();
    const targetAgent = agent ?? activeAgent ?? leadAgent;
    const providerId = targetAgent?.providerId ?? defaultPlan.id;
    const modelId = targetAgent?.modelId ?? defaultPlan.defaultModel;
    const msg: ChatMessage = {
      id: createId('pmsg-confirm'),
      role: 'user',
      providerId,
      modelId,
      agentId: targetAgent?.id,
      agentName: targetAgent?.name,
      content,
      attachments: [],
      createdAt: now,
    };
    const mainId = threads.find((th) => th.kind === 'main')?.id ?? threads[0].id;
    const nextThreads = threads.map((th) =>
      th.id === mainId
        ? { ...th, messages: [...th.messages, msg], updatedAt: now }
        : th
    );
    const mainThread = nextThreads.find((th) => th.id === mainId) ?? nextThreads[0];
    onUpdateProject({
      threads: nextThreads,
      chatMessages: mainThread.messages,
      ...extraUpdates,
    });
  };

  const handleSelectAgentManually = (agentId: string) => {
    const chosen = project.agents.find((a) => a.id === agentId);
    if (!chosen) return;
    if (isPlanningThread) {
      const nextThreads = threads.map((th) =>
        th.id === activeThread.id ? { ...th, agentId: chosen.id } : th
      );
      onUpdateProject({ threads: nextThreads });
      return;
    }
    onUpdateProject({
      autoSwitchAgents: false,
      chatAgentId: chosen.id,
      chatProviderId: chosen.providerId,
      chatModelId: chosen.modelId,
    });
  };

  const handleToggleAutoSwitch = () => {
    const nextVal = !autoSwitchEnabled;
    if (nextVal && autoResolution.agent) {
      onUpdateProject({
        autoSwitchAgents: true,
        chatAgentId: autoResolution.agent.id,
        chatProviderId: autoResolution.agent.providerId,
        chatModelId: autoResolution.agent.modelId,
      });
    } else {
      onUpdateProject({ autoSwitchAgents: nextVal });
    }
  };

  const handleCreateLeadPlanningThread = () => {
    const now = new Date().toISOString();
    const planningCount = threads.filter((th) => th.kind === 'planning').length + 1;
    const newThread: ProjectChatThread = {
      id: createId('thread-plan'),
      title: `Lead Plan #${planningCount}`,
      kind: 'planning',
      agentId: leadAgent?.id,
      messages: [],
      updatedAt: now,
    };
    onUpdateProject({
      threads: [...threads, newThread],
      activeThreadId: newThread.id,
    });
    setLeftTab('chat');
  };

  const handleDeletePlanningThread = (threadId: string) => {
    const remaining = threads.filter((th) => th.id !== threadId);
    if (remaining.length === 0) return;
    onUpdateProject({
      threads: remaining,
      activeThreadId:
        activeThread.id === threadId ? remaining[0].id : activeThread.id,
    });
  };

  const handleSendChat = (
    content: string,
    attachments: ChatAttachment[],
    compiledPrompt: string
  ) => {
    const now = new Date().toISOString();
    const providerId = activeAgent?.providerId ?? defaultPlan.id;
    const modelId = activeAgent?.modelId ?? defaultPlan.defaultModel;
    updateActiveThreadMessages(
      (prev) => [
        ...prev,
        {
          id: createId('pmsg'),
          role: 'user',
          providerId,
          modelId,
          agentId: activeAgent?.id,
          agentName: activeAgent?.name,
          content,
          attachments,
          compiledPrompt,
          awaitingReply: true,
          createdAt: now,
        },
      ],
      {
        chatAgentId: activeAgent?.id,
        chatProviderId: providerId,
        chatModelId: modelId,
      }
    );
  };

  const handleSubmitReply = (
    userMessageId: string,
    replyText: string,
    durationMs?: number
  ) => {
    const now = new Date().toISOString();
    const targetMsg = activeThread.messages.find((m) => m.id === userMessageId);
    const providerId =
      targetMsg?.providerId ?? activeAgent?.providerId ?? defaultPlan.id;
    const modelId =
      targetMsg?.modelId ?? activeAgent?.modelId ?? defaultPlan.defaultModel;

    updateActiveThreadMessages((prev) => [
      ...prev.map((m) =>
        m.id === userMessageId ? { ...m, awaitingReply: false } : m
      ),
      {
        id: createId('preply'),
        role: 'assistant',
        providerId,
        modelId,
        agentId: targetMsg?.agentId ?? activeAgent?.id,
        agentName: targetMsg?.agentName ?? activeAgent?.name,
        content: replyText,
        attachments: [],
        createdAt: now,
        ...(typeof durationMs === 'number' ? { durationMs } : {}),
      },
    ]);
  };

  const nextAgentInFlow = useMemo(() => {
    if (isPlanningThread || enabledAgents.length < 2) return undefined;
    const currentIdx = enabledAgents.findIndex((a) => a.id === activeAgent?.id);
    if (currentIdx === -1) return enabledAgents[0];
    return enabledAgents[(currentIdx + 1) % enabledAgents.length];
  }, [isPlanningThread, enabledAgents, activeAgent]);

  const handleAutoRelayToNextAgent = (previousOutput: string) => {
    if (!nextAgentInFlow) return;
    const now = new Date().toISOString();
    const handoffMessage = `Continue from ${activeAgent?.name ?? 'previous agent'}'s output below and take over your stage (${nextAgentInFlow.role}):\n\n${previousOutput.slice(0, 2200)}`;
    const compiled = compileProjectChatPrompt({
      project,
      targetAgent: nextAgentInFlow,
      message: handoffMessage,
      attachments: [],
      priorMessages: activeThread.messages,
      activeSkills: skills.filter(
        (s) => s.enabled && project.enabledSkillIds.includes(s.id)
      ),
      activeConnectors: connectors.filter(
        (c) => c.connected && project.enabledConnectorIds.includes(c.id)
      ),
    });

    updateActiveThreadMessages(
      (prev) => [
        ...prev,
        {
          id: createId('pmsg-handoff'),
          role: 'user',
          providerId: nextAgentInFlow.providerId,
          modelId: nextAgentInFlow.modelId,
          agentId: nextAgentInFlow.id,
          agentName: nextAgentInFlow.name,
          content: `Auto-handoff → ${nextAgentInFlow.name} (${nextAgentInFlow.role})`,
          attachments: [],
          compiledPrompt: compiled,
          awaitingReply: true,
          createdAt: now,
        },
      ],
      {
        autoSwitchAgents: false,
        chatAgentId: nextAgentInFlow.id,
        chatProviderId: nextAgentInFlow.providerId,
        chatModelId: nextAgentInFlow.modelId,
      }
    );
  };

  const handleToggleChecklistItem = (taskId: string, itemId: string) => {
    const nextTasks = project.reviewTasks.map((task) => {
      if (task.id !== taskId || !task.testChecklist) return task;
      return {
        ...task,
        testChecklist: task.testChecklist.map((chk) =>
          chk.id === itemId ? { ...chk, checked: !chk.checked } : chk
        ),
        updatedAt: new Date().toISOString(),
      };
    });
    onUpdateProject({ reviewTasks: nextTasks });
  };

  const handleConfirmAndAdvance = (task: ProjectReviewTask) => {
    const chosenOptionId =
      draftOptionByTask[task.id] ??
      task.selectedOptionId ??
      task.options?.find((o) => o.recommended)?.id ??
      task.options?.[0]?.id;
    const chosenOption = task.options?.find((o) => o.id === chosenOptionId);
    const customNote = (draftNoteByTask[task.id] ?? '').trim();

    const summaryNote =
      task.kind === 'test'
        ? `Passed all test checks for "${task.title}"${customNote ? ` — Note: ${customNote}` : ''}.`
        : chosenOption
          ? `Confirmed "${chosenOption.label}" for "${task.title}"${customNote ? ` — Note: ${customNote}` : ''}.`
          : `Confirmed "${task.title}"${customNote ? ` — Note: ${customNote}` : ''}.`;

    const result = advanceProjectTaskWorkflow({
      tasks: project.reviewTasks,
      agents: project.agents,
      completedTaskId: task.id,
      selectedOptionId: chosenOptionId,
      customAnswer: customNote || undefined,
      reviewNote: summaryNote,
    });

    // Pin approved artifact into project knowledge if not already present
    let nextKnowledge = project.knowledgeItems;
    if (
      task.artifactTitle &&
      task.artifactContent &&
      !project.knowledgeItems.some((k) => k.title === task.artifactTitle)
    ) {
      nextKnowledge = [
        {
          id: createId('art'),
          title: task.artifactTitle,
          kind: 'artifact',
          content: task.artifactContent,
          includedInRuns: true,
          updatedAt: new Date().toISOString(),
        },
        ...project.knowledgeItems,
      ];
    }

    const handoffLine = result.nextAgent
      ? `${summaryNote}\n\n→ Auto-switched to **${result.nextAgent.name}** (${
          planById.get(result.nextAgent.providerId)?.name ?? result.nextAgent.providerId
        }) for: ${result.nextTask?.title ?? 'Next milestone'}.`
      : summaryNote;

    appendMainFlowSystemNote(handoffLine, result.nextAgent, {
      reviewTasks: result.tasks,
      knowledgeItems: nextKnowledge,
      autoSwitchAgents: true,
      chatAgentId: result.nextAgent?.id ?? project.chatAgentId,
      chatProviderId: result.nextAgent?.providerId ?? project.chatProviderId,
      chatModelId: result.nextAgent?.modelId ?? project.chatModelId,
    });

    setFocusedTaskId(result.nextTask?.id ?? null);
    setInlineCardCollapsed(false);
  };

  const handleReportIssueToAgent = (task: ProjectReviewTask) => {
    const customNote = (draftNoteByTask[task.id] ?? '').trim();
    const unchecked = (task.testChecklist ?? [])
      .filter((item) => !item.checked)
      .map((item) => `- ${item.label}`)
      .join('\n');
    const issuePrompt = [
      `Issue reported during "${task.title}":`,
      customNote || 'Please help investigate and fix the failing check below.',
      unchecked ? `Unchecked test items:\n${unchecked}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const responsible =
      project.agents.find(
        (a) => a.name.toLowerCase() === task.assignedAgentName.toLowerCase()
      ) ??
      project.agents.find((a) => a.providerId === task.assignedProviderId) ??
      activeAgent;

    const compiled = compileProjectChatPrompt({
      project,
      targetAgent: responsible,
      message: issuePrompt,
      attachments: [],
      priorMessages: activeThread.messages,
      activeSkills: skills.filter(
        (s) => s.enabled && project.enabledSkillIds.includes(s.id)
      ),
      activeConnectors: connectors.filter(
        (c) => c.connected && project.enabledConnectorIds.includes(c.id)
      ),
    });

    const now = new Date().toISOString();
    const mainId = threads.find((th) => th.kind === 'main')?.id ?? threads[0].id;
    const providerId = responsible?.providerId ?? defaultPlan.id;
    const modelId = responsible?.modelId ?? defaultPlan.defaultModel;

    const nextThreads = threads.map((th) =>
      th.id === mainId
        ? {
            ...th,
            messages: [
              ...th.messages,
              {
                id: createId('pmsg-issue'),
                role: 'user' as const,
                providerId,
                modelId,
                agentId: responsible?.id,
                agentName: responsible?.name,
                content: issuePrompt,
                attachments: [],
                compiledPrompt: compiled,
                awaitingReply: true,
                createdAt: now,
              },
            ],
            updatedAt: now,
          }
        : th
    );

    const nextTasks = project.reviewTasks.map((rt) =>
      rt.id === task.id ? { ...rt, status: 'in_progress' as const, updatedAt: now } : rt
    );

    onUpdateProject({
      reviewTasks: nextTasks,
      threads: nextThreads,
      activeThreadId: mainId,
      chatMessages:
        nextThreads.find((th) => th.id === mainId)?.messages ?? project.chatMessages,
      chatAgentId: responsible?.id,
      chatProviderId: providerId,
      chatModelId: modelId,
    });
    setLeftTab('chat');
  };

  const handleCreateCustomCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCardTitle.trim()) return;
    const assigned =
      project.agents.find((a) => a.id === newCardAgentId) ??
      enabledAgents[0] ??
      project.agents[0];
    const parsedLines = newCardLines
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const hasActiveTask = project.reviewTasks.some(
      (rt) => rt.status === 'in_review' || rt.status === 'in_progress'
    );
    const initialStatus = hasActiveTask
      ? ('draft' as const)
      : newCardKind === 'test'
        ? ('in_progress' as const)
        : ('in_review' as const);

    const newTask: ProjectReviewTask = {
      id: createId('rt'),
      title: newCardTitle.trim(),
      summary:
        newCardPrompt.trim() ||
        'Planned confirmation / test item queued from Review Board.',
      kind: newCardKind,
      questionPrompt:
        newCardPrompt.trim() || `Please review and confirm "${newCardTitle.trim()}".`,
      options:
        newCardKind === 'choice'
          ? (parsedLines.length > 0
              ? parsedLines
              : ['Approve recommended approach', 'Keep current setup']
            ).map((label, idx) => ({
              id: createId(`opt-${idx}`),
              label,
              recommended: idx === 0,
            }))
          : undefined,
      testChecklist:
        newCardKind === 'test'
          ? (parsedLines.length > 0
              ? parsedLines
              : ['Core user flow works without console errors', 'Responsive mobile layout fits cleanly']
            ).map((label, idx) => ({
              id: createId(`chk-${idx}`),
              label,
              checked: false,
            }))
          : undefined,
      assignedProviderId: assigned?.providerId ?? 'claude',
      assignedAgentName: assigned?.name ?? 'AI Agent',
      status: initialStatus,
      updatedAt: new Date().toISOString(),
    };

    onUpdateProject({
      reviewTasks: [...project.reviewTasks, newTask],
      autoSwitchAgents: true,
    });
    setFocusedTaskId(newTask.id);
    setNewCardTitle('');
    setNewCardPrompt('');
    setNewCardLines('');
    setShowCreateCard(false);
  };

  const handleDeleteTask = (taskId: string) => {
    onUpdateProject({
      reviewTasks: project.reviewTasks.filter((t) => t.id !== taskId),
    });
  };

  const renderNuphosCard = (task: ProjectReviewTask, compactInline = false) => {
    const chip = PROVIDER_CHIP[task.assignedProviderId] ?? PROVIDER_CHIP.claude;
    const providerName =
      planById.get(task.assignedProviderId)?.name ?? task.assignedProviderId;
    const selectedOptId =
      draftOptionByTask[task.id] ??
      task.selectedOptionId ??
      task.options?.find((o) => o.recommended)?.id ??
      task.options?.[0]?.id ??
      '';
    const isCompleted = task.status === 'completed';
    const isArtifactExpanded = expandedArtifactTaskId === task.id;
    const checkedCount = (task.testChecklist ?? []).filter((c) => c.checked).length;
    const totalChecks = task.testChecklist?.length ?? 0;

    return (
      <div
        key={task.id}
        data-testid={compactInline ? 'inline-nuphos-card' : `nuphos-card-${task.id}`}
        className={`rounded-xl border transition-colors ${
          isCompleted
            ? 'border-slate-200 bg-slate-50/70'
            : compactInline
              ? 'border-blue-200 bg-blue-50/30 shadow-2xs'
              : 'border-slate-200 bg-white shadow-2xs'
        }`}
      >
        <div
          className={`flex items-start justify-between gap-3 border-b border-slate-100 ${
            compactInline ? 'px-3.5 py-2.5' : 'px-4 py-3'
          }`}
        >
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                  task.kind === 'test'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-blue-100 text-blue-800'
                }`}
              >
                {task.kind === 'test' ? (
                  <ListChecks className="h-3 w-3" />
                ) : (
                  <CircleDot className="h-3 w-3" />
                )}
                <span>{taskKindLabel(task.kind)}</span>
              </span>

              <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                <span
                  className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold shrink-0 ${chip.avatarBg}`}
                >
                  {chip.short}
                </span>
                <span className="font-medium text-slate-800 truncate">
                  {task.assignedAgentName}
                </span>
                <span className="text-slate-400">· {providerName}</span>
              </span>

              <WorkflowStatusBadge
                status={task.status}
                label={visualStatusLabel(task.status)}
                compact
              />
            </div>

            <h3 className="text-sm font-bold text-slate-900 leading-snug">
              {task.title}
            </h3>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {compactInline ? (
              <button
                type="button"
                onClick={() => setInlineCardCollapsed((prev) => !prev)}
                aria-label="Toggle confirmation card"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
              >
                {inlineCardCollapsed ? (
                  <ChevronRight className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleDeleteTask(task.id)}
                aria-label={`Delete '${task.title}'`}
                className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {!(compactInline && inlineCardCollapsed) && (
          <div className={compactInline ? 'px-3.5 py-2.5 space-y-2' : 'p-4 space-y-3'}>
            <p className="text-xs text-slate-700 leading-relaxed">
              {task.questionPrompt ?? task.summary}
            </p>

            {/* Nuphos Choice Options */}
            {task.options && task.options.length > 0 && (
              <div
                className={compactInline ? 'space-y-1.5' : 'space-y-2'}
                role="radiogroup"
                aria-label={task.title}
              >
                {task.options.map((opt) => {
                  const isPicked = selectedOptId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isCompleted}
                      data-testid={`nuphos-option-${opt.id}`}
                      onClick={() =>
                        setDraftOptionByTask((prev) => ({
                          ...prev,
                          [task.id]: opt.id,
                        }))
                      }
                      className={`w-full rounded-lg border text-left flex items-start gap-2.5 transition-colors ${
                        compactInline ? 'px-2.5 py-1.5' : 'px-3 py-2.5'
                      } ${
                        isPicked
                          ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-500/20'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      } ${isCompleted ? 'cursor-default opacity-90' : 'cursor-pointer'}`}
                    >
                      <span
                        className={`mt-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full border shrink-0 ${
                          isPicked
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {isPicked && <Check className="h-2.5 w-2.5" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-slate-900">
                            {opt.label}
                          </span>
                          {opt.recommended && (
                            <span className="rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                              {wt('nuphosRecommendedTag')}
                            </span>
                          )}
                        </div>
                        {opt.description && (
                          <p className="text-[11px] text-slate-500 leading-snug">
                            {opt.description}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Manual Test Checklist */}
            {task.testChecklist && task.testChecklist.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                  <span>{wt('nuphosTestTag')}</span>
                  <span>
                    {checkedCount}/{totalChecks}
                  </span>
                </div>
                {task.testChecklist.map((chk) => (
                  <button
                    key={chk.id}
                    type="button"
                    disabled={isCompleted}
                    data-testid={`nuphos-check-${chk.id}`}
                    onClick={() => handleToggleChecklistItem(task.id, chk.id)}
                    className={`w-full rounded-lg border px-3 py-2 text-left flex items-start gap-2.5 text-xs transition-colors ${
                      chk.checked
                        ? 'border-emerald-200 bg-emerald-50/50 text-slate-800'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {chk.checked ? (
                      <CheckSquare className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <Square className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                    )}
                    <span className={chk.checked ? 'line-through text-slate-500' : ''}>
                      {chk.label}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Expandable Artifact Preview */}
            {task.artifactTitle && (
              <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedArtifactTaskId(isArtifactExpanded ? null : task.id)
                  }
                  className="w-full flex items-center justify-between gap-2 text-xs font-medium text-blue-700 hover:underline text-left"
                >
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <FileCode2 className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{task.artifactTitle}</span>
                  </span>
                  <span className="text-[11px] text-slate-400 shrink-0">
                    {isArtifactExpanded ? '−' : '+'}
                  </span>
                </button>
                {isArtifactExpanded && task.artifactContent && (
                  <p className="mt-2 pt-2 border-t border-slate-100 text-xs text-slate-600 whitespace-pre-wrap">
                    {task.artifactContent}
                  </p>
                )}
              </div>
            )}

            {/* Action Bar */}
            {isCompleted ? (
              <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50/70 border border-emerald-200/80 rounded-lg px-3 py-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span className="font-medium">
                  {task.reviewNote ?? wt('nuphosConfirmedLabel')}
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <input
                  type="text"
                  value={draftNoteByTask[task.id] ?? ''}
                  onChange={(e) =>
                    setDraftNoteByTask((prev) => ({
                      ...prev,
                      [task.id]: e.target.value,
                    }))
                  }
                  placeholder={wt('nuphosCustomNotePlaceholder')}
                  className="flex-1 min-w-[180px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="button"
                  data-testid={
                    compactInline
                      ? 'confirm-and-advance-btn'
                      : `confirm-card-${task.id}`
                  }
                  onClick={() => handleConfirmAndAdvance(task)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>
                    {task.kind === 'test'
                      ? wt('nuphosPassTestBtn')
                      : wt('nuphosConfirmAdvanceBtn')}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleReportIssueToAgent(task)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Send className="h-3 w-3" />
                  <span>{wt('nuphosReportIssueBtn')}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <section
      aria-label={wt('reviewBoardTitle')}
      data-testid="antigravity-review-board"
      className="w-full"
    >
      {/* Full-Width Auto-Switching Agent Chat, Lead Planning Threads & Nuphos Confirmation Cards */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col">
        {/* Top Bar: Thread Switcher + View Tabs (Single Clean Row on Desktop) */}
        <div className="px-3.5 py-2.5 border-b border-slate-200 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2">
          {/* Threads: Main Flow + Lead Agent Planning Threads */}
          <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto pb-0.5 lg:pb-0">
            {threads.map((th) => {
              const active = th.id === activeThread.id;
              return (
                <div
                  key={th.id}
                  className={`inline-flex items-center rounded-lg border text-xs shrink-0 transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-50 text-blue-800 font-semibold'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <button
                    type="button"
                    data-testid={`review-thread-${th.id}`}
                    onClick={() => {
                      onUpdateProject({ activeThreadId: th.id });
                      setLeftTab('chat');
                    }}
                    className="inline-flex items-center gap-1.5 px-2 py-1 whitespace-nowrap"
                  >
                    {th.kind === 'planning' ? (
                      <GitBranch className="h-3 w-3 text-blue-600 shrink-0" />
                    ) : (
                      <MessageSquare className="h-3 w-3 shrink-0" />
                    )}
                    <span className="max-w-[115px] truncate">
                      {th.kind === 'main' ? wt('reviewThreadMain') : th.title}
                    </span>
                  </button>
                  {th.kind === 'planning' && (
                    <button
                      type="button"
                      onClick={() => handleDeletePlanningThread(th.id)}
                      aria-label={`Delete thread ${th.title}`}
                      className="pr-1.5 pl-0.5 py-1 text-slate-400 hover:text-red-600"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}

            <button
              type="button"
              data-testid="new-lead-thread-btn"
              onClick={handleCreateLeadPlanningThread}
              className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:border-blue-500 hover:text-blue-700 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{wt('reviewNewPlanThreadBtn')}</span>
            </button>
          </div>

          {/* 2-Tab Switcher: Agent Chat | Confirm & Test */}
          <div
            role="tablist"
            aria-label="Review board workspace tabs"
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={leftTab === 'chat'}
              data-testid="review-board-tab-chat"
              onClick={() => setLeftTab('chat')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                leftTab === 'chat'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>{wt('reviewBoardTabChat')}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={leftTab === 'confirm'}
              data-testid="review-board-tab-confirm"
              onClick={() => setLeftTab('confirm')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                leftTab === 'confirm'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ListChecks className="h-3.5 w-3.5" />
              <span>{wt('reviewBoardTabTasks')}</span>
              {pendingTasks.length > 0 && (
                <span className="rounded-full bg-blue-600 px-1.5 py-0.5 font-mono text-[10px] leading-none text-white tabular-nums">
                  {pendingTasks.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Mode-Driven Auto-Switch Agent Bar OR Lead Agent Planning Bar (Chat Tab Only) */}
        {leftTab === 'chat' &&
          (isPlanningThread ? (
            <div
              data-testid="lead-planning-banner"
              className="px-3.5 py-2 border-b border-blue-200 bg-blue-50/60 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-1.5 text-xs text-blue-900 min-w-0">
                <Sparkles className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                <span className="truncate">
                  {wt('reviewLeadThreadBanner', {
                    agent: leadAgent?.name ?? 'Lead Planner',
                  })}
                </span>
              </div>
              <button
                type="button"
                data-testid="lead-queue-task-btn"
                onClick={() => setShowCreateCard((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{wt('reviewLeadQueueTaskBtn')}</span>
              </button>
            </div>
          ) : (
            <div
              data-testid="auto-switch-bar"
              className="px-3.5 py-2 border-b border-slate-200 bg-slate-50/75 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto">
                <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 whitespace-nowrap shrink-0">
                  {topologyLabel}
                </span>
                {enabledAgents.map((ag, idx) => {
                  const isCurrent = activeAgent?.id === ag.id;
                  const chip = PROVIDER_CHIP[ag.providerId] ?? PROVIDER_CHIP.claude;
                  const agentStatus =
                    progressSummary.agentStatusByName[ag.name.trim().toLowerCase()];
                  return (
                    <div key={ag.id} className="inline-flex items-center gap-1 shrink-0">
                      {idx > 0 && (
                        <span className="text-slate-300 text-xs" aria-hidden="true">
                          →
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleSelectAgentManually(ag.id)}
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] transition-colors whitespace-nowrap ${
                          isCurrent
                            ? 'border-blue-600 bg-white text-blue-900 font-semibold shadow-2xs'
                            : agentStatus === 'completed'
                              ? 'border-emerald-200 bg-emerald-50/60 text-emerald-800 hover:bg-emerald-50'
                              : 'border-slate-200 bg-white/70 text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <span
                          className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold shrink-0 ${chip.avatarBg}`}
                        >
                          {chip.short}
                        </span>
                        <span className="max-w-[100px] truncate">{ag.name}</span>
                        {agentStatus === 'completed' && (
                          <Check className="h-3 w-3 text-emerald-600 shrink-0" />
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                data-testid="auto-switch-toggle"
                onClick={handleToggleAutoSwitch}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                  autoSwitchEnabled
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-slate-300 bg-white text-slate-600'
                }`}
              >
                <Sparkles className="h-3 w-3" />
                <span>
                  {autoSwitchEnabled
                    ? wt('reviewAutoSwitchOn')
                    : wt('reviewAutoSwitchOff')}
                </span>
              </button>
            </div>
          ))}

        {/* Inline Create Nuphos Confirmation / Test Card Form */}
        {showCreateCard && (
          <form
            onSubmit={handleCreateCustomCard}
            data-testid="create-nuphos-card-form"
            className="p-4 bg-slate-50 border-b border-slate-200 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-900">
                {wt('nuphosAddCardTitle')}
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateCard(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={newCardTitle}
                onChange={(e) => setNewCardTitle(e.target.value)}
                placeholder={wt('addTaskTitlePlaceholder')}
                className="md:col-span-5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              <select
                value={newCardKind}
                onChange={(e) => setNewCardKind(e.target.value as ReviewTaskKind)}
                className="md:col-span-3 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="choice">{wt('nuphosCardKindChoice')}</option>
                <option value="test">{wt('nuphosCardKindTest')}</option>
                <option value="confirm">{wt('nuphosCardKindConfirm')}</option>
              </select>
              <select
                value={newCardAgentId}
                onChange={(e) => setNewCardAgentId(e.target.value)}
                className="md:col-span-4 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {project.agents.map((ag) => (
                  <option key={ag.id} value={ag.id}>
                    {ag.name}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              value={newCardPrompt}
              onChange={(e) => setNewCardPrompt(e.target.value)}
              placeholder={wt('addTaskSummaryPlaceholder')}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            {newCardKind !== 'confirm' && (
              <textarea
                rows={2}
                value={newCardLines}
                onChange={(e) => setNewCardLines(e.target.value)}
                placeholder={
                  newCardKind === 'choice'
                    ? wt('nuphosOptionsPlaceholder')
                    : wt('nuphosChecklistPlaceholder')
                }
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateCard(false)}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                className="rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
              >
                {wt('addTaskSubmit')}
              </button>
            </div>
          </form>
        )}

        {/* LEFT BODY: Agent Chat (default) OR Confirm & Test Cards List */}
        {leftTab === 'chat' ? (
          <div className="flex flex-col flex-1">
            {/* Inline Nuphos Confirmation / Test Card Spotlight in Main Flow */}
            {!isPlanningThread && spotlightTask && (
              <div className="px-3.5 pt-3">
                {renderNuphosCard(spotlightTask, true)}
              </div>
            )}

            <Suspense
              fallback={
                <div className="p-8 text-center text-xs text-slate-400">
                  Loading chat…
                </div>
              }
            >
              <ChatWorkspace
                embedded
                chat={chatSession}
                plans={plans}
                skills={skills}
                connectors={connectors}
                projectAgents={project.agents}
                selectedAgentId={activeAgent?.id}
                onSelectProjectAgent={handleSelectAgentManually}
                automationStatus={automationStatus}
                preferredChannel={preferredChannel}
                onOpenBridgeModal={onOpenBridgeModal}
                nextAutoRelayLabel={
                  nextAgentInFlow
                    ? wt('autoRelayNextBtn', { agent: nextAgentInFlow.name })
                    : undefined
                }
                onTriggerNextAutoRelay={
                  nextAgentInFlow ? handleAutoRelayToNextAgent : undefined
                }
                customPlaceholder={wt('reviewBoardChatPlaceholder')}
                compilePromptOverride={(args) =>
                  isPlanningThread
                    ? compileLeadPlanningPrompt({
                        project,
                        leadAgent: activeAgent ?? leadAgent,
                        ...args,
                      })
                    : compileProjectChatPrompt({
                        project,
                        targetAgent: activeAgent,
                        ...args,
                      })
                }
                onChangeProviderModel={(providerId, modelId) =>
                  onUpdateProject({ chatProviderId: providerId, chatModelId: modelId })
                }
                onToggleChatSkill={onToggleProjectSkill}
                onToggleChatConnector={onToggleProjectConnector}
                onSendMessage={handleSendChat}
                onSubmitAssistantReply={handleSubmitReply}
                onSaveDeliverable={onSaveDeliverable}
              />
            </Suspense>
          </div>
        ) : (
          <div
            data-testid="confirm-test-panel"
            className="p-4 space-y-5 bg-slate-50/40 min-h-[480px]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                {wt('nuphosPendingSection')} ({pendingTasks.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateCard((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{wt('nuphosAddCardTitle')}</span>
              </button>
            </div>

            {pendingTasks.length === 0 ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-5 text-center space-y-2.5">
                <CheckCircle2 className="h-6 w-6 text-emerald-600 mx-auto" />
                <p className="text-xs text-emerald-900 font-medium">
                  {wt('nuphosAllDoneMsg')}
                </p>
                <button
                  type="button"
                  onClick={handleCreateLeadPlanningThread}
                  className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                >
                  <GitBranch className="h-3.5 w-3.5" />
                  <span>{wt('reviewNewPlanThreadBtn')}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {pendingTasks.map((task) => renderNuphosCard(task, false))}
              </div>
            )}

            {completedTasks.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-slate-200">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  {wt('nuphosCompletedSection')} ({completedTasks.length})
                </h3>
                <div className="space-y-2.5">
                  {completedTasks.map((task) => renderNuphosCard(task, false))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
