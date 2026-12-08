import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import {
  DEFAULT_SUBSCRIBED_PLANS,
  SEEDED_RUN_HISTORY,
} from '../data/presets';
import {
  DEFAULT_CHATS,
  DEFAULT_CONNECTORS,
  DEFAULT_PROJECTS,
  DEFAULT_SKILLS,
} from '../data/workspaceSeeds';
import {
  STORAGE_KEYS,
  loadStored,
  safeWriteStorage,
  stripHeavyAttachmentPreviewsFromChats,
  stripHeavyAttachmentPreviewsFromProjects,
  type SafeWriteOptions,
} from '../lib/persistence';
import {
  createInitialWorkspaceState,
  workspaceReducer,
  type WorkspaceAction,
  type WorkspaceState,
} from '../lib/workspaceState';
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

interface WorkspaceContextValue extends WorkspaceState {
  activeProject: ProjectWorkspace;
  activeChat: ChatSession | null;
  storageWarning: string | null;
  storageBackend: 'sqlite' | 'local';
  dismissStorageWarning: () => void;
  dispatch: React.Dispatch<WorkspaceAction>;
  createNewChat: (title: string) => void;
  selectChat: (chatId: string) => void;
  deleteChat: (chatId: string) => void;
  updateActiveChat: (updater: (chat: ChatSession) => ChatSession) => void;
  sendChatMessage: (
    content: string,
    attachments: ChatAttachment[],
    compiledPrompt: string
  ) => void;
  submitChatAssistantReply: (
    userMessageId: string,
    replyText: string,
    durationMs?: number
  ) => void;
  createProject: (project: ProjectWorkspace) => void;
  selectProject: (projectId: string) => void;
  deleteProject: (projectId: string) => void;
  updateActiveProject: (updates: Partial<ProjectWorkspace>) => void;
  appendProjectArtifact: (
    projectId: string,
    title: string,
    content: string
  ) => void;
  toggleSkill: (skillId: string) => void;
  addSkill: (skill: WorkspaceSkill) => void;
  deleteSkill: (skillId: string) => void;
  updateConnector: (
    connectorId: string,
    updates: Partial<WorkspaceConnector>
  ) => void;
  addCustomConnector: (connector: WorkspaceConnector) => void;
  deleteConnector: (connectorId: string) => void;
  updatePlan: (id: ProviderId, updates: Partial<SubscribedPlan>) => void;
  upsertRun: (run: HarnessRun) => void;
  selectTraceRun: (runId: string | null) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function useDebouncedPersist<T>(
  key: string,
  value: T,
  options?: Omit<SafeWriteOptions<T>, 'storage'>
) {
  const latestRef = useRef({ key, value, options });
  latestRef.current = { key, value, options };
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      safeWriteStorage(key, value, options);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [key, value, options]);

  useEffect(() => {
    const flush = () => {
      const cur = latestRef.current;
      safeWriteStorage(cur.key, cur.value, cur.options);
    };
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, []);
}

function loadInitialState(): WorkspaceState {
  const loadedProjects = loadStored(STORAGE_KEYS.projects, DEFAULT_PROJECTS);
  return createInitialWorkspaceState({
    plans: loadStored(STORAGE_KEYS.plans, DEFAULT_SUBSCRIBED_PLANS),
    skills: loadStored(STORAGE_KEYS.skills, DEFAULT_SKILLS),
    connectors: loadStored(STORAGE_KEYS.connectors, DEFAULT_CONNECTORS),
    projects: loadedProjects.length > 0 ? loadedProjects : DEFAULT_PROJECTS,
    chats: loadStored(STORAGE_KEYS.chats, DEFAULT_CHATS),
    runs: loadStored(STORAGE_KEYS.runs, SEEDED_RUN_HISTORY),
  });
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(workspaceReducer, undefined, loadInitialState);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [storageBackend, setStorageBackend] = useState<'sqlite' | 'local'>('local');
  const serverReadyRef = useRef(false);
  const skipNextServerSyncRef = useRef(false);

  const handleStorageWarning = useCallback((msg: string) => {
    setStorageWarning(msg);
  }, []);

  const dismissStorageWarning = useCallback(() => {
    setStorageWarning(null);
  }, []);

  const chatPersistOpts = useMemo(
    () => ({
      compact: stripHeavyAttachmentPreviewsFromChats,
      onWarning: handleStorageWarning,
    }),
    [handleStorageWarning]
  );

  const projectPersistOpts = useMemo(
    () => ({
      compact: stripHeavyAttachmentPreviewsFromProjects,
      onWarning: handleStorageWarning,
    }),
    [handleStorageWarning]
  );

  const defaultPersistOpts = useMemo(
    () => ({
      onWarning: handleStorageWarning,
    }),
    [handleStorageWarning]
  );

  const slicedChats = useMemo(() => state.chats.slice(0, 40), [state.chats]);
  const slicedRuns = useMemo(() => state.runs.slice(0, 30), [state.runs]);

  useDebouncedPersist(STORAGE_KEYS.plans, state.plans, defaultPersistOpts);
  useDebouncedPersist(STORAGE_KEYS.skills, state.skills, defaultPersistOpts);
  useDebouncedPersist(STORAGE_KEYS.connectors, state.connectors, defaultPersistOpts);
  useDebouncedPersist(STORAGE_KEYS.projects, state.projects, projectPersistOpts);
  useDebouncedPersist(STORAGE_KEYS.chats, slicedChats, chatPersistOpts);
  useDebouncedPersist(STORAGE_KEYS.runs, slicedRuns, defaultPersistOpts);

  // Hydrate from server SQLite on mount or migrate initial local state
  const stateSnapshotRef = useRef({
    plans: state.plans,
    skills: state.skills,
    connectors: state.connectors,
    projects: state.projects,
    chats: slicedChats,
    runs: slicedRuns,
  });
  stateSnapshotRef.current = {
    plans: state.plans,
    skills: state.skills,
    connectors: state.connectors,
    projects: state.projects,
    chats: slicedChats,
    runs: slicedRuns,
  };

  useEffect(() => {
    let cancelled = false;
    const syncInitialWithSqlite = async () => {
      try {
        const res = await fetch('/api/workspace/state', {
          headers: { 'X-Tandem-Client': 'web-app' },
        });
        if (!res.ok) return;
        const json = (await res.json()) as {
          ok?: boolean;
          data?: Partial<WorkspaceState>;
        };
        if (!json.ok || cancelled) return;

        serverReadyRef.current = true;
        setStorageBackend('sqlite');

        const data = json.data ?? {};
        const hasServerData =
          Array.isArray(data.projects) && data.projects.length > 0;

        if (hasServerData) {
          skipNextServerSyncRef.current = true;
          dispatch({ type: 'HYDRATE_FROM_SERVER', state: data });
          if (data.plans) safeWriteStorage(STORAGE_KEYS.plans, data.plans);
          if (data.skills) safeWriteStorage(STORAGE_KEYS.skills, data.skills);
          if (data.connectors) safeWriteStorage(STORAGE_KEYS.connectors, data.connectors);
          if (data.projects) {
            safeWriteStorage(STORAGE_KEYS.projects, data.projects, projectPersistOpts);
          }
          if (data.chats) {
            safeWriteStorage(STORAGE_KEYS.chats, data.chats, chatPersistOpts);
          }
          if (data.runs) safeWriteStorage(STORAGE_KEYS.runs, data.runs);
        } else {
          await fetch('/api/workspace/state', {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              'X-Tandem-Client': 'web-app',
            },
            body: JSON.stringify({ entries: stateSnapshotRef.current }),
          });
        }
      } catch {
        // Stay gracefully in localStorage-only mode when server DB is unavailable
      }
    };
    void syncInitialWithSqlite();
    return () => {
      cancelled = true;
    };
  }, [chatPersistOpts, projectPersistOpts]);

  // Debounced sync to server SQLite when workspace state changes
  const isFirstServerEffect = useRef(true);
  useEffect(() => {
    if (isFirstServerEffect.current) {
      isFirstServerEffect.current = false;
      return;
    }
    if (!serverReadyRef.current) return;
    if (skipNextServerSyncRef.current) {
      skipNextServerSyncRef.current = false;
      return;
    }

    const timer = window.setTimeout(() => {
      void fetch('/api/workspace/state', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Tandem-Client': 'web-app',
        },
        body: JSON.stringify({
          entries: {
            plans: state.plans,
            skills: state.skills,
            connectors: state.connectors,
            projects: state.projects,
            chats: slicedChats,
            runs: slicedRuns,
          },
        }),
      }).catch(() => {
        // Non-fatal: localStorage retains latest copy
      });
    }, 500);

    return () => window.clearTimeout(timer);
  }, [state.plans, state.skills, state.connectors, state.projects, slicedChats, slicedRuns]);

  const activeProject = useMemo(
    () =>
      state.projects.find((p) => p.id === state.activeProjectId) ??
      state.projects[0],
    [state.projects, state.activeProjectId]
  );

  const activeChat = useMemo(
    () =>
      state.chats.find((c) => c.id === state.activeChatId) ??
      state.chats[0] ??
      null,
    [state.chats, state.activeChatId]
  );

  const actions = useMemo(
    () => ({
      createNewChat: (title: string) => dispatch({ type: 'NEW_CHAT', title }),
      selectChat: (chatId: string) => dispatch({ type: 'SELECT_CHAT', chatId }),
      deleteChat: (chatId: string) => dispatch({ type: 'DELETE_CHAT', chatId }),
      updateActiveChat: (updater: (chat: ChatSession) => ChatSession) =>
        dispatch({ type: 'UPDATE_ACTIVE_CHAT', updater }),
      sendChatMessage: (
        content: string,
        attachments: ChatAttachment[],
        compiledPrompt: string
      ) =>
        dispatch({
          type: 'SEND_CHAT_MESSAGE',
          content,
          attachments,
          compiledPrompt,
        }),
      submitChatAssistantReply: (
        userMessageId: string,
        replyText: string,
        durationMs?: number
      ) =>
        dispatch({
          type: 'SUBMIT_CHAT_REPLY',
          userMessageId,
          replyText,
          durationMs,
        }),
      createProject: (project: ProjectWorkspace) =>
        dispatch({ type: 'CREATE_PROJECT', project }),
      selectProject: (projectId: string) =>
        dispatch({ type: 'SELECT_PROJECT', projectId }),
      deleteProject: (projectId: string) =>
        dispatch({ type: 'DELETE_PROJECT', projectId }),
      updateActiveProject: (updates: Partial<ProjectWorkspace>) =>
        dispatch({ type: 'UPDATE_ACTIVE_PROJECT', updates }),
      appendProjectArtifact: (
        projectId: string,
        title: string,
        content: string
      ) =>
        dispatch({
          type: 'APPEND_PROJECT_ARTIFACT',
          projectId,
          title,
          content,
        }),
      toggleSkill: (skillId: string) => dispatch({ type: 'TOGGLE_SKILL', skillId }),
      addSkill: (skill: WorkspaceSkill) => dispatch({ type: 'ADD_SKILL', skill }),
      deleteSkill: (skillId: string) => dispatch({ type: 'DELETE_SKILL', skillId }),
      updateConnector: (
        connectorId: string,
        updates: Partial<WorkspaceConnector>
      ) => dispatch({ type: 'UPDATE_CONNECTOR', connectorId, updates }),
      addCustomConnector: (connector: WorkspaceConnector) =>
        dispatch({ type: 'ADD_CONNECTOR', connector }),
      deleteConnector: (connectorId: string) =>
        dispatch({ type: 'DELETE_CONNECTOR', connectorId }),
      updatePlan: (providerId: ProviderId, updates: Partial<SubscribedPlan>) =>
        dispatch({ type: 'UPDATE_PLAN', providerId, updates }),
      upsertRun: (run: HarnessRun) => dispatch({ type: 'UPSERT_RUN', run }),
      selectTraceRun: (runId: string | null) =>
        dispatch({ type: 'SELECT_TRACE_RUN', runId }),
    }),
    []
  );

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      ...state,
      activeProject,
      activeChat,
      storageWarning,
      storageBackend,
      dismissStorageWarning,
      dispatch,
      ...actions,
    }),
    [
      state,
      activeProject,
      activeChat,
      storageWarning,
      storageBackend,
      dismissStorageWarning,
      actions,
    ]
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used inside WorkspaceProvider');
  }
  return ctx;
}
