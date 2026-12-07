import { memo, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  FolderPlus,
  Hexagon,
  History,
  MessageSquare,
  Plug,
  Plus,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { useLanguage } from '../lib/LanguageContext';
import { useWorkspaceText } from '../lib/workspaceI18n';
import {
  deriveReviewTaskProgress,
  type VisualStatusKind,
} from '../lib/workflowCanvasLayout';
import { resolveAutoActiveAgent } from '../lib/workspaceLogic';
import type {
  ChatSession,
  ProjectWorkspace,
  ProviderId,
  ReviewTaskKind,
  SubscribedPlan,
  WorkspaceConnector,
  WorkspaceSkill,
  WorkspaceTab,
} from '../types/harness';
import { WorkflowStatusBadge, WorkflowStatusGlyph } from './WorkflowStatusBadge';

interface SidebarNavProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  chats: ChatSession[];
  activeChatId: string | null;
  onNewChat: () => void;
  onSelectChat: (chatId: string) => void;
  onDeleteChat: (chatId: string) => void;
  projects: ProjectWorkspace[];
  activeProjectId: string;
  activeFocusedTaskId?: string | null;
  onOpenNewProjectModal: () => void;
  onSelectProject: (projectId: string) => void;
  onSelectProjectTask: (projectId: string, taskId: string) => void;
  onDeleteProject: (projectId: string) => void;
  skills: WorkspaceSkill[];
  connectors: WorkspaceConnector[];
  plans: SubscribedPlan[];
  runCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const PROVIDER_CHIP: Record<ProviderId, { short: string; avatarBg: string }> = {
  gemini: { short: 'G', avatarBg: 'bg-blue-600 text-white' },
  chatgpt: { short: 'GP', avatarBg: 'bg-emerald-600 text-white' },
  claude: { short: 'C', avatarBg: 'bg-amber-600 text-white' },
  perplexity: { short: 'Px', avatarBg: 'bg-cyan-600 text-white' },
  copilot: { short: 'GH', avatarBg: 'bg-slate-800 text-white' },
  ollama: { short: 'OL', avatarBg: 'bg-zinc-700 text-white' },
};

export const SidebarNav = memo(function SidebarNav({
  activeTab,
  onSelectTab,
  chats,
  activeChatId,
  onNewChat,
  onSelectChat,
  onDeleteChat,
  projects,
  activeProjectId,
  activeFocusedTaskId,
  onOpenNewProjectModal,
  onSelectProject,
  onSelectProjectTask,
  onDeleteProject,
  skills,
  connectors,
  plans,
  runCount,
  mobileOpen,
  onCloseMobile,
}: SidebarNavProps) {
  const { t } = useLanguage();
  const wt = useWorkspaceText();

  // Collapsed by default — only clicking the chevron arrow expands/collapses a project's progress list
  const [expandedProjectIds, setExpandedProjectIds] = useState<
    Record<string, boolean>
  >({});

  const toggleProjectExpanded = (projectId: string) => {
    setExpandedProjectIds((prev) => ({
      ...prev,
      [projectId]: !prev[projectId],
    }));
  };

  const planById = useMemo(
    () => new Map(plans.map((p) => [p.id, p])),
    [plans]
  );

  const activeSkillsCount = skills.filter((s) => s.enabled).length;
  const connectedToolsCount = connectors.filter((c) => c.connected).length;
  const activePlansCount = plans.filter((p) => p.subscribed).length;

  const providerName = (id: string) =>
    planById.get(id as ProviderId)?.name ?? id;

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

  const content = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      {/* Top Brand Header */}
      <div className="flex h-14 items-center justify-between px-4 border-b border-slate-200 shrink-0">
        <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
          {t('appName')}
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label={t('closeNavMenu')}
          className="lg:hidden rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Primary Actions: New Chat & New Project */}
      <div className="px-3 pt-3 pb-2 space-y-1.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          data-testid="sidebar-new-chat"
          className="flex w-full items-center gap-2.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span>{wt('newChat')}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenNewProjectModal();
            onCloseMobile();
          }}
          data-testid="sidebar-new-project"
          className="flex w-full items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <FolderPlus className="h-4 w-4 shrink-0 text-blue-600" />
          <span>{wt('newProject')}</span>
        </button>
      </div>

      {/* Primary Workspace Tools: Skills & Connectors */}
      <nav
        aria-label="Workspace tools"
        className="px-3 py-1.5 space-y-0.5 border-b border-slate-100 shrink-0"
      >
        <button
          type="button"
          onClick={() => {
            onSelectTab('skills');
            onCloseMobile();
          }}
          aria-current={activeTab === 'skills' ? 'page' : undefined}
          data-testid="sidebar-nav-skills"
          className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-blue-600 ${
            activeTab === 'skills'
              ? 'bg-blue-50 text-blue-700'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <span className="flex items-center gap-2.5">
            <Wand2 className="h-4 w-4 shrink-0" />
            <span>{wt('navSkills')}</span>
          </span>
          <span className="font-mono text-xs tabular-nums text-slate-400">
            {activeSkillsCount}/{skills.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectTab('connectors');
            onCloseMobile();
          }}
          aria-current={activeTab === 'connectors' ? 'page' : undefined}
          data-testid="sidebar-nav-connectors"
          className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-blue-600 ${
            activeTab === 'connectors'
              ? 'bg-blue-50 text-blue-700'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <span className="flex items-center gap-2.5">
            <Plug className="h-4 w-4 shrink-0" />
            <span>{wt('navConnectors')}</span>
          </span>
          <span className="font-mono text-xs tabular-nums text-slate-400">
            {connectedToolsCount}/{connectors.length}
          </span>
        </button>
      </nav>

      {/* Scrollable History Lists: Projects (with collapsible Progress Flow) + Recent Chats */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
        {/* Projects with Collapsible Task Progress Flow */}
        <section aria-label={wt('sectionProjects')}>
          <div className="flex items-center justify-between px-2 mb-1.5">
            <span className="text-xs font-semibold text-slate-500">
              {wt('sectionProjects')}
            </span>
            <span className="font-mono text-[11px] tabular-nums text-slate-400">
              {projects.length}
            </span>
          </div>

          {projects.length === 0 ? (
            <p className="px-2 text-xs text-slate-400">{wt('noProjectsYet')}</p>
          ) : (
            <div className="space-y-2">
              {projects.map((project) => {
                const isSelected =
                  activeTab === 'project' && project.id === activeProjectId;
                const isExpanded = Boolean(expandedProjectIds[project.id]);
                const progress = deriveReviewTaskProgress(project.reviewTasks);
                const enabledAgents = project.agents.filter((a) => a.enabled);
                const effectiveAgents =
                  enabledAgents.length > 0 ? enabledAgents : project.agents;
                const autoRes = resolveAutoActiveAgent(project);
                const activeAgent =
                  project.autoSwitchAgents === false
                    ? project.agents.find((a) => a.id === project.chatAgentId) ??
                      autoRes.agent ??
                      effectiveAgents[0]
                    : autoRes.agent ?? effectiveAgents[0];

                // Deduplicated Assigned AI Team chips
                const seenProviders = new Set<ProviderId>();
                const teamMembers: Array<{
                  providerId: ProviderId;
                  name: string;
                  isActive: boolean;
                  allDone: boolean;
                }> = [];
                for (const agent of effectiveAgents) {
                  if (seenProviders.has(agent.providerId)) continue;
                  seenProviders.add(agent.providerId);
                  const tasksForProvider = project.reviewTasks.filter(
                    (rt) => rt.assignedProviderId === agent.providerId
                  );
                  const isCurrentActive =
                    activeAgent?.providerId === agent.providerId;
                  const isTaskActive = tasksForProvider.some(
                    (rt) =>
                      rt.status === 'in_progress' || rt.status === 'in_review'
                  );
                  const allDone =
                    tasksForProvider.length > 0 &&
                    tasksForProvider.every((rt) => rt.status === 'completed');
                  teamMembers.push({
                    providerId: agent.providerId,
                    name: planById.get(agent.providerId)?.name ?? agent.providerId,
                    isActive: isCurrentActive || isTaskActive,
                    allDone: allDone && !isCurrentActive,
                  });
                }

                return (
                  <div
                    key={project.id}
                    data-testid={`sidebar-project-item-${project.id}`}
                    className={`rounded-xl border transition-colors ${
                      isExpanded
                        ? isSelected
                          ? 'border-blue-200/90 bg-white shadow-2xs'
                          : 'border-slate-200 bg-white'
                        : isSelected
                          ? 'border-blue-200/70 bg-blue-50/70'
                          : 'border-transparent hover:bg-slate-100/80'
                    }`}
                  >
                    {/* Project Header Row */}
                    <div className="group flex items-center gap-1 px-1.5 py-1.5">
                      <button
                        type="button"
                        data-testid={`sidebar-project-toggle-${project.id}`}
                        onClick={() => toggleProjectExpanded(project.id)}
                        aria-expanded={isExpanded}
                        aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${project.name}`}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600"
                      >
                        {isExpanded ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        data-testid={`sidebar-project-select-${project.id}`}
                        onClick={() => {
                          onSelectProject(project.id);
                          onCloseMobile();
                        }}
                        className="flex-1 min-w-0 flex items-center gap-2 py-0.5 text-left focus-visible:outline-2 focus-visible:outline-blue-600 rounded-md"
                      >
                        <span
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border shrink-0 ${
                            isSelected
                              ? 'border-blue-200 bg-blue-50 text-blue-700'
                              : 'border-slate-200 bg-slate-50 text-slate-600'
                          }`}
                        >
                          <Hexagon className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div
                            className={`text-[13px] font-semibold truncate leading-tight ${
                              isSelected ? 'text-blue-950' : 'text-slate-900'
                            }`}
                          >
                            {project.name}
                          </div>
                          {/* Inline Progress Bar Pill directly under Project Title */}
                          <div
                            role="progressbar"
                            aria-valuenow={progress.progressPercent}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-label={`${project.name} ${wt('progressFlowTitle')}`}
                            data-testid={`sidebar-project-progress-pill-${project.id}`}
                            className="mt-1 rounded-full border border-slate-200 bg-white/95 px-2 py-0.5 flex items-center gap-1.5"
                          >
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-700 whitespace-nowrap shrink-0 font-mono tabular-nums">
                              <CheckCircle2
                                className={`h-3 w-3 shrink-0 ${
                                  progress.progressPercent === 100
                                    ? 'text-emerald-600'
                                    : 'text-slate-400'
                                }`}
                              />
                              <span>
                                {t('progressCardOf', {
                                  done: progress.completedCount,
                                  total: progress.totalCount,
                                })}
                              </span>
                            </span>

                            <div className="flex-1 min-w-[28px] h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                                style={{ width: `${progress.progressPercent}%` }}
                              />
                            </div>

                            <span className="font-mono text-[10px] font-semibold tabular-nums text-slate-600 shrink-0">
                              {progress.progressPercent}%
                            </span>
                          </div>
                        </div>
                      </button>

                      {projects.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteProject(project.id)}
                          aria-label={`${wt('deleteProject')} '${project.name}'`}
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-opacity shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Collapsible Project Progress Flow Body */}
                    {isExpanded && (
                      <div
                        data-testid={`sidebar-project-progress-${project.id}`}
                        className="px-3 pb-3 pt-2 space-y-3 border-t border-slate-100"
                      >
                        {/* Tree-Branched Task List */}
                        {project.reviewTasks.length > 0 && (
                          <div className="pl-2">
                            <ul className="relative space-y-0.5">
                              {project.reviewTasks.map((task, idx) => {
                                const isLast =
                                  idx === project.reviewTasks.length - 1;
                                const visualStatus: VisualStatusKind =
                                  task.status;
                                const isFocused =
                                  isSelected && activeFocusedTaskId === task.id;
                                const isActiveTask =
                                  visualStatus === 'in_progress' ||
                                  visualStatus === 'in_review';
                                const taskProviderName =
                                  planById.get(task.assignedProviderId)?.name ??
                                  task.assignedProviderId;

                                return (
                                  <li
                                    key={task.id}
                                    data-testid={`sidebar-progress-task-${task.id}`}
                                    className="relative pl-4"
                                  >
                                    {!isLast && (
                                      <span
                                        aria-hidden="true"
                                        className="absolute left-0 top-0 bottom-0 w-px bg-slate-200"
                                      />
                                    )}
                                    <span
                                      aria-hidden="true"
                                      className="absolute left-0 top-0 h-3.5 w-3 rounded-bl-md border-l border-b border-slate-200"
                                    />

                                    <button
                                      type="button"
                                      onClick={() => {
                                        onSelectProjectTask(project.id, task.id);
                                        onCloseMobile();
                                      }}
                                      className={`w-full rounded-lg px-1.5 py-1 text-left flex items-start gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                                        isFocused
                                          ? 'bg-blue-50 ring-1 ring-blue-200'
                                          : isActiveTask
                                            ? 'bg-slate-50/90 hover:bg-blue-50/50'
                                            : 'hover:bg-slate-50'
                                      }`}
                                    >
                                      <span className="mt-0.5 shrink-0">
                                        <WorkflowStatusGlyph
                                          status={visualStatus}
                                          size={14}
                                        />
                                      </span>
                                      <div className="min-w-0 flex-1">
                                        <div
                                          className={`text-xs font-medium truncate leading-snug ${
                                            visualStatus === 'completed'
                                              ? 'text-slate-900'
                                              : isActiveTask
                                                ? 'text-blue-950 font-semibold'
                                                : 'text-slate-600'
                                          }`}
                                        >
                                          {task.title}
                                        </div>
                                        <div className="text-[10px] text-slate-500 truncate">
                                          {taskKindLabel(task.kind)} ·{' '}
                                          {taskProviderName} ·{' '}
                                          {task.assignedAgentName}
                                        </div>
                                      </div>
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        )}

                        {/* Status & Active AI Metadata */}
                        <div className="pt-2.5 border-t border-slate-100 space-y-1.5 text-[11px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-slate-500">
                              {t('progressCardStatusLabel')}
                            </span>
                            <WorkflowStatusBadge
                              status={progress.overallStatus}
                              label={visualStatusLabel(progress.overallStatus)}
                              compact
                            />
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-slate-500 shrink-0">
                              {t('progressCardCurrentAiLabel')}
                            </span>
                            <span className="font-medium text-slate-800 truncate text-right">
                              {activeAgent
                                ? `${activeAgent.name} (${
                                    planById.get(activeAgent.providerId)
                                      ?.name ?? activeAgent.providerId
                                  })`
                                : t('progressCardNoneActive')}
                            </span>
                          </div>
                        </div>

                        {/* Assigned AI Team Chips */}
                        <div className="pt-2.5 border-t border-slate-100">
                          <div className="text-[10px] font-medium text-slate-400 mb-1.5">
                            {t('progressCardTeamLabel')}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {teamMembers.map((member) => {
                              const chip =
                                PROVIDER_CHIP[member.providerId] ??
                                PROVIDER_CHIP.claude;
                              return (
                                <span
                                  key={member.providerId}
                                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                                    member.isActive
                                      ? 'border-blue-500 bg-blue-50/70 text-blue-900'
                                      : member.allDone
                                        ? 'border-emerald-300 bg-emerald-50/50 text-emerald-900'
                                        : 'border-slate-200 bg-white text-slate-700'
                                  }`}
                                >
                                  <span
                                    className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[8px] font-bold shrink-0 ${chip.avatarBg}`}
                                  >
                                    {chip.short}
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
                );
              })}
            </div>
          )}
        </section>

        {/* Recent Single Chats */}
        <section aria-label={wt('sectionRecentChats')}>
          <div className="flex items-center justify-between px-2 mb-1.5">
            <span className="text-xs font-semibold text-slate-500">
              {wt('sectionRecentChats')}
            </span>
            <span className="font-mono text-[11px] tabular-nums text-slate-400">
              {chats.length}
            </span>
          </div>

          {chats.length === 0 ? (
            <p className="px-2 text-xs text-slate-400">{wt('noChatsYet')}</p>
          ) : (
            <div className="space-y-0.5">
              {chats.map((chat) => {
                const isSelected =
                  activeTab === 'chat' && chat.id === activeChatId;
                return (
                  <div
                    key={chat.id}
                    className={`group flex items-center gap-1 rounded-md transition-colors ${
                      isSelected
                        ? 'bg-slate-100 text-slate-900'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectChat(chat.id);
                        onCloseMobile();
                      }}
                      className="flex-1 min-w-0 px-2.5 py-2 text-left focus-visible:outline-2 focus-visible:outline-blue-600 rounded-md"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <MessageSquare className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="text-[13px] font-medium truncate">
                          {chat.title}
                        </span>
                      </div>
                      <div className="mt-0.5 pl-5.5 text-[11px] text-slate-400 truncate">
                        {providerName(chat.providerId)} · {chat.messages.length}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteChat(chat.id)}
                      aria-label={`${wt('deleteChat')} '${chat.title}'`}
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 mr-1 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-opacity"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Bottom Utility Footer: Plans & Run History */}
      <div className="border-t border-slate-200 px-3 py-3 shrink-0 bg-slate-50/50">
        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => {
              onSelectTab('plans');
              onCloseMobile();
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'plans'
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
            }`}
          >
            <Cpu className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{wt('navSubscriptions')}</span>
            <span className="font-mono text-[11px] tabular-nums text-slate-400">
              {activePlansCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectTab('traces');
              onCloseMobile();
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'traces'
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
            }`}
          >
            <History className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{wt('navTraces')}</span>
            <span className="font-mono text-[11px] tabular-nums text-slate-400">
              {runCount}
            </span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-80 shrink-0 h-screen sticky top-0">
        {content}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-80 max-w-[88vw] h-full shadow-xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
});
