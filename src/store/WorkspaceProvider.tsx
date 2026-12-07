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
  submitChatAssistantReply: (userMessageId: string, replyText: string) => void;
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

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      ...state,
      activeProject,
      activeChat,
      storageWarning,
      dismissStorageWarning,
      dispatch,
      createNewChat: (title) => dispatch({ type: 'NEW_CHAT', title }),
      selectChat: (chatId) => dispatch({ type: 'SELECT_CHAT', chatId }),
      deleteChat: (chatId) => dispatch({ type: 'DELETE_CHAT', chatId }),
      updateActiveChat: (updater) =>
        dispatch({ type: 'UPDATE_ACTIVE_CHAT', updater }),
      sendChatMessage: (content, attachments, compiledPrompt) =>
        dispatch({
          type: 'SEND_CHAT_MESSAGE',
          content,
          attachments,
          compiledPrompt,
        }),
      submitChatAssistantReply: (userMessageId, replyText) =>
        dispatch({ type: 'SUBMIT_CHAT_REPLY', userMessageId, replyText }),
      createProject: (project) => dispatch({ type: 'CREATE_PROJECT', project }),
      selectProject: (projectId) =>
        dispatch({ type: 'SELECT_PROJECT', projectId }),
      deleteProject: (projectId) =>
        dispatch({ type: 'DELETE_PROJECT', projectId }),
      updateActiveProject: (updates) =>
        dispatch({ type: 'UPDATE_ACTIVE_PROJECT', updates }),
      appendProjectArtifact: (projectId, title, content) =>
        dispatch({
          type: 'APPEND_PROJECT_ARTIFACT',
          projectId,
          title,
          content,
        }),
      toggleSkill: (skillId) => dispatch({ type: 'TOGGLE_SKILL', skillId }),
      addSkill: (skill) => dispatch({ type: 'ADD_SKILL', skill }),
      deleteSkill: (skillId) => dispatch({ type: 'DELETE_SKILL', skillId }),
      updateConnector: (connectorId, updates) =>
        dispatch({ type: 'UPDATE_CONNECTOR', connectorId, updates }),
      addCustomConnector: (connector) =>
        dispatch({ type: 'ADD_CONNECTOR', connector }),
      deleteConnector: (connectorId) =>
        dispatch({ type: 'DELETE_CONNECTOR', connectorId }),
      updatePlan: (providerId, updates) =>
        dispatch({ type: 'UPDATE_PLAN', providerId, updates }),
      upsertRun: (run) => dispatch({ type: 'UPSERT_RUN', run }),
      selectTraceRun: (runId) =>
        dispatch({ type: 'SELECT_TRACE_RUN', runId }),
    }),
    [state, activeProject, activeChat, storageWarning, dismissStorageWarning]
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
