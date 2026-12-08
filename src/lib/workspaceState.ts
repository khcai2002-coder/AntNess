import type {
  ChatAttachment,
  ChatSession,
  HarnessRun,
  ProjectWorkspace,
  ProviderId,
  SubscribedPlan,
  WorkspaceConnector,
  WorkspaceSkill,
} from '../types/harness';
import { createId } from './id';

export interface WorkspaceState {
  plans: SubscribedPlan[];
  skills: WorkspaceSkill[];
  connectors: WorkspaceConnector[];
  projects: ProjectWorkspace[];
  activeProjectId: string;
  chats: ChatSession[];
  activeChatId: string | null;
  runs: HarnessRun[];
  selectedTraceRunId: string | null;
}

export type WorkspaceAction =
  | { type: 'NEW_CHAT'; title: string }
  | { type: 'SELECT_CHAT'; chatId: string }
  | { type: 'DELETE_CHAT'; chatId: string }
  | { type: 'UPDATE_ACTIVE_CHAT'; updater: (chat: ChatSession) => ChatSession }
  | {
      type: 'SEND_CHAT_MESSAGE';
      content: string;
      attachments: ChatAttachment[];
      compiledPrompt: string;
    }
  | {
      type: 'SUBMIT_CHAT_REPLY';
      userMessageId: string;
      replyText: string;
      durationMs?: number;
    }
  | { type: 'CREATE_PROJECT'; project: ProjectWorkspace }
  | { type: 'SELECT_PROJECT'; projectId: string }
  | { type: 'DELETE_PROJECT'; projectId: string }
  | { type: 'UPDATE_ACTIVE_PROJECT'; updates: Partial<ProjectWorkspace> }
  | {
      type: 'APPEND_PROJECT_ARTIFACT';
      projectId: string;
      title: string;
      content: string;
    }
  | { type: 'TOGGLE_SKILL'; skillId: string }
  | { type: 'ADD_SKILL'; skill: WorkspaceSkill }
  | { type: 'DELETE_SKILL'; skillId: string }
  | {
      type: 'UPDATE_CONNECTOR';
      connectorId: string;
      updates: Partial<WorkspaceConnector>;
    }
  | { type: 'ADD_CONNECTOR'; connector: WorkspaceConnector }
  | { type: 'DELETE_CONNECTOR'; connectorId: string }
  | {
      type: 'UPDATE_PLAN';
      providerId: ProviderId;
      updates: Partial<SubscribedPlan>;
    }
  | { type: 'UPSERT_RUN'; run: HarnessRun }
  | { type: 'SELECT_TRACE_RUN'; runId: string | null }
  | { type: 'HYDRATE_FROM_SERVER'; state: Partial<WorkspaceState> };

export function createInitialWorkspaceState(input: {
  plans: SubscribedPlan[];
  skills: WorkspaceSkill[];
  connectors: WorkspaceConnector[];
  projects: ProjectWorkspace[];
  chats: ChatSession[];
  runs: HarnessRun[];
}): WorkspaceState {
  const safeProjects = input.projects;
  return {
    plans: input.plans,
    skills: input.skills,
    connectors: input.connectors,
    projects: safeProjects,
    activeProjectId: safeProjects[0]?.id ?? '',
    chats: input.chats,
    activeChatId: input.chats[0]?.id ?? null,
    runs: input.runs,
    selectedTraceRunId: input.runs[0]?.id ?? null,
  };
}

export function workspaceReducer(
  state: WorkspaceState,
  action: WorkspaceAction
): WorkspaceState {
  const now = new Date().toISOString();

  switch (action.type) {
    case 'NEW_CHAT': {
      const defaultPlan = state.plans.find((p) => p.subscribed) ?? state.plans[0];
      const freshChat: ChatSession = {
        id: createId('chat'),
        title: action.title,
        providerId: defaultPlan.id,
        modelId: defaultPlan.defaultModel,
        activeSkillIds: state.skills.filter((s) => s.enabled).map((s) => s.id),
        activeConnectorIds: state.connectors
          .filter((c) => c.connected)
          .map((c) => c.id),
        messages: [],
        updatedAt: now,
      };
      return {
        ...state,
        chats: [freshChat, ...state.chats].slice(0, 40),
        activeChatId: freshChat.id,
      };
    }

    case 'SELECT_CHAT':
      return { ...state, activeChatId: action.chatId };

    case 'DELETE_CHAT': {
      const remaining = state.chats.filter((c) => c.id !== action.chatId);
      return {
        ...state,
        chats: remaining,
        activeChatId:
          state.activeChatId === action.chatId
            ? (remaining[0]?.id ?? null)
            : state.activeChatId,
      };
    }

    case 'UPDATE_ACTIVE_CHAT': {
      const targetId = state.activeChatId ?? state.chats[0]?.id ?? null;
      if (!targetId) return state;
      return {
        ...state,
        chats: state.chats.map((c) =>
          c.id === targetId ? action.updater(c) : c
        ),
      };
    }

    case 'SEND_CHAT_MESSAGE': {
      const targetId = state.activeChatId ?? state.chats[0]?.id ?? null;
      if (!targetId) return state;
      const userMsgId = createId('msg');
      return {
        ...state,
        chats: state.chats.map((c) => {
          if (c.id !== targetId) return c;
          const isFirst = c.messages.length === 0;
          const derivedTitle =
            isFirst && action.content.trim()
              ? action.content.trim().slice(0, 48)
              : c.title;
          return {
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
                content: action.content,
                attachments: action.attachments,
                compiledPrompt: action.compiledPrompt,
                awaitingReply: true,
                createdAt: now,
              },
            ],
          };
        }),
      };
    }

    case 'SUBMIT_CHAT_REPLY': {
      const targetId = state.activeChatId ?? state.chats[0]?.id ?? null;
      if (!targetId) return state;
      const replyId = createId('reply');
      return {
        ...state,
        chats: state.chats.map((c) => {
          if (c.id !== targetId) return c;
          return {
            ...c,
            updatedAt: now,
            messages: [
              ...c.messages.map((m) =>
                m.id === action.userMessageId ? { ...m, awaitingReply: false } : m
              ),
              {
                id: replyId,
                role: 'assistant',
                providerId: c.providerId,
                modelId: c.modelId,
                content: action.replyText,
                attachments: [],
                createdAt: now,
                ...(typeof action.durationMs === 'number'
                  ? { durationMs: action.durationMs }
                  : {}),
              },
            ],
          };
        }),
      };
    }

    case 'CREATE_PROJECT':
      return {
        ...state,
        projects: [action.project, ...state.projects],
        activeProjectId: action.project.id,
      };

    case 'SELECT_PROJECT':
      return { ...state, activeProjectId: action.projectId };

    case 'DELETE_PROJECT': {
      if (state.projects.length <= 1) return state;
      const remaining = state.projects.filter((p) => p.id !== action.projectId);
      return {
        ...state,
        projects: remaining,
        activeProjectId:
          state.activeProjectId === action.projectId
            ? remaining[0].id
            : state.activeProjectId,
      };
    }

    case 'UPDATE_ACTIVE_PROJECT': {
      const activeId =
        state.projects.find((p) => p.id === state.activeProjectId)?.id ??
        state.projects[0]?.id;
      if (!activeId) return state;
      return {
        ...state,
        projects: state.projects.map((p) =>
          p.id === activeId ? { ...p, ...action.updates, updatedAt: now } : p
        ),
      };
    }

    case 'APPEND_PROJECT_ARTIFACT': {
      const artifactId = createId('art');
      return {
        ...state,
        projects: state.projects.map((p) =>
          p.id === action.projectId
            ? {
                ...p,
                updatedAt: now,
                knowledgeItems: [
                  {
                    id: artifactId,
                    title: action.title,
                    kind: 'artifact',
                    content: action.content,
                    includedInRuns: true,
                    updatedAt: now,
                  },
                  ...p.knowledgeItems,
                ],
              }
            : p
        ),
      };
    }

    case 'TOGGLE_SKILL':
      return {
        ...state,
        skills: state.skills.map((s) =>
          s.id === action.skillId ? { ...s, enabled: !s.enabled } : s
        ),
      };

    case 'ADD_SKILL': {
      const nextSkills = [action.skill, ...state.skills];
      const nextProjects = action.skill.enabled
        ? state.projects.map((p) =>
            p.id === state.activeProjectId
              ? {
                  ...p,
                  enabledSkillIds: [...p.enabledSkillIds, action.skill.id],
                }
              : p
          )
        : state.projects;
      return {
        ...state,
        skills: nextSkills,
        projects: nextProjects,
      };
    }

    case 'DELETE_SKILL':
      return {
        ...state,
        skills: state.skills.filter((s) => s.id !== action.skillId),
        projects: state.projects.map((p) => ({
          ...p,
          enabledSkillIds: p.enabledSkillIds.filter(
            (id) => id !== action.skillId
          ),
        })),
        chats: state.chats.map((c) => ({
          ...c,
          activeSkillIds: c.activeSkillIds.filter((id) => id !== action.skillId),
        })),
      };

    case 'UPDATE_CONNECTOR':
      return {
        ...state,
        connectors: state.connectors.map((c) =>
          c.id === action.connectorId ? { ...c, ...action.updates } : c
        ),
      };

    case 'ADD_CONNECTOR':
      return {
        ...state,
        connectors: [action.connector, ...state.connectors],
      };

    case 'DELETE_CONNECTOR':
      return {
        ...state,
        connectors: state.connectors.filter((c) => c.id !== action.connectorId),
      };

    case 'UPDATE_PLAN':
      return {
        ...state,
        plans: state.plans.map((plan) =>
          plan.id === action.providerId ? { ...plan, ...action.updates } : plan
        ),
      };

    case 'UPSERT_RUN':
      return {
        ...state,
        runs: [
          action.run,
          ...state.runs.filter((r) => r.id !== action.run.id),
        ].slice(0, 30),
        selectedTraceRunId: action.run.id,
      };

    case 'SELECT_TRACE_RUN':
      return { ...state, selectedTraceRunId: action.runId };

    case 'HYDRATE_FROM_SERVER': {
      const incoming = action.state;
      const projects =
        Array.isArray(incoming.projects) && incoming.projects.length > 0
          ? incoming.projects
          : state.projects;
      const activeProjectId =
        incoming.activeProjectId &&
        projects.some((p) => p.id === incoming.activeProjectId)
          ? incoming.activeProjectId
          : projects.some((p) => p.id === state.activeProjectId)
            ? state.activeProjectId
            : projects[0]?.id ?? state.activeProjectId;

      const chats =
        Array.isArray(incoming.chats) && incoming.chats.length > 0
          ? incoming.chats
          : state.chats;
      const activeChatId =
        incoming.activeChatId && chats.some((c) => c.id === incoming.activeChatId)
          ? incoming.activeChatId
          : chats.some((c) => c.id === state.activeChatId)
            ? state.activeChatId
            : chats[0]?.id ?? state.activeChatId;

      const runs = Array.isArray(incoming.runs) ? incoming.runs : state.runs;
      const selectedTraceRunId =
        incoming.selectedTraceRunId &&
        runs.some((r) => r.id === incoming.selectedTraceRunId)
          ? incoming.selectedTraceRunId
          : runs.some((r) => r.id === state.selectedTraceRunId)
            ? state.selectedTraceRunId
            : runs[0]?.id ?? null;

      return {
        ...state,
        plans:
          Array.isArray(incoming.plans) && incoming.plans.length > 0
            ? incoming.plans
            : state.plans,
        skills:
          Array.isArray(incoming.skills) && incoming.skills.length > 0
            ? incoming.skills
            : state.skills,
        connectors:
          Array.isArray(incoming.connectors) && incoming.connectors.length > 0
            ? incoming.connectors
            : state.connectors,
        projects,
        activeProjectId,
        chats,
        activeChatId,
        runs,
        selectedTraceRunId,
      };
    }
  }
}
