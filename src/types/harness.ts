export type ProviderId =
  | 'claude'
  | 'chatgpt'
  | 'gemini'
  | 'perplexity'
  | 'copilot'
  | 'ollama';

export type TopologyMode = 'sequential' | 'parallel_council' | 'debate' | 'router';

export type HandoffPolicy = 'full_trace' | 'previous_output' | 'shared_context_only';

export type ThinkingDepth = 'low' | 'medium' | 'high';

export type SubscriptionConnectionMode = 'web_relay' | 'local_cli';

export type ExecutionMode = 'web_relay' | 'local_cli';

export type PlanTier = 'plus_pro' | 'max_ultra' | 'team_workspace' | 'local_free';

export interface ModelOption {
  id: string;
  label: string;
  contextWindow: string;
  roleHint: string;
}

export interface SubscribedPlan {
  id: ProviderId;
  name: string;
  planLabel: string;
  subscribed: boolean;
  tier: PlanTier;
  connectionMode: SubscriptionConnectionMode;
  webAppUrl: string;
  cliBinary: string;
  cliLoginCommand: string;
  cliExecArgs: string[];
  supportsLocalCli: boolean;
  defaultModel: string;
  availableModels: ModelOption[];
  monthlyPlanCostUsd: number;
  windowMessageLimit: number;
  windowHours: number;
  notes: string;
}

export type AutomationChannel =
  | 'auto'
  | 'local_cli'
  | 'browser_extension'
  | 'manual_relay';

export type ResolvedAutomationChannel =
  | 'local_cli'
  | 'browser_extension'
  | 'manual_relay';

export interface ProviderAutomationStatus {
  providerId: ProviderId;
  cliBinary: string;
  cliDetected: boolean;
  webTabReady: boolean;
  webTabUrl?: string;
  activeChannel: ResolvedAutomationChannel;
}

export interface AutomationStatusSnapshot {
  checkedAt: string;
  localServerCliReachable: boolean;
  localDaemonReachable: boolean;
  extensionInstalled: boolean;
  extensionVersion?: string;
  detectedClis: Partial<Record<ProviderId, boolean>>;
  detectedWebTabs: Partial<Record<ProviderId, boolean>>;
  providers: Partial<Record<ProviderId, ProviderAutomationStatus>>;
}

export interface LocalBridgeHealth {
  reachable: boolean;
  checkedAt: string;
  detectedClis: Partial<Record<ProviderId, boolean>>;
  source?: 'host_server' | 'local_daemon' | 'none';
  error?: string;
}

export interface HarnessAgent {
  id: string;
  name: string;
  role: string;
  providerId: ProviderId;
  modelId: string;
  systemPrompt: string;
  handoffPolicy: HandoffPolicy;
  thinkingDepth: ThinkingDepth;
  enabled: boolean;
  isJudge?: boolean;
}

export interface ContextDocument {
  id: string;
  title: string;
  category: 'architecture' | 'constraints' | 'code_snippet' | 'rubric';
  content: string;
  includedInRuns: boolean;
  updatedAt: string;
}

export interface HarnessPreset {
  id: string;
  name: string;
  summary: string;
  topology: TopologyMode;
  maxRounds: number;
  defaultPrompt: string;
  agents: HarnessAgent[];
}

export interface ExecutionStage {
  stageIndex: number;
  label: string;
  parallel: boolean;
  round: number;
  agentIds: string[];
}

export type StepStatus =
  | 'pending'
  | 'awaiting_input'
  | 'running'
  | 'completed'
  | 'error'
  | 'skipped';

export interface StepExecution {
  stepId: string;
  agentId: string;
  agentName: string;
  role: string;
  stageIndex: number;
  stageLabel: string;
  round: number;
  providerId: ProviderId;
  modelId: string;
  handoffPolicy: HandoffPolicy;
  systemPrompt: string;
  connectionMode: SubscriptionConnectionMode;
  handoffPrompt: string;
  status: StepStatus;
  output: string;
  error?: string;
  startedAt?: string;
  completedAt?: string;
  durationMs?: number;
  estimatedTokens: number;
}

export interface HarnessRun {
  id: string;
  projectId?: string;
  presetName: string;
  topology: TopologyMode;
  executionMode: ExecutionMode;
  prompt: string;
  contextDocTitles: string[];
  status: 'in_progress' | 'completed' | 'error' | 'stopped';
  startedAt: string;
  completedAt?: string;
  totalDurationMs: number;
  steps: StepExecution[];
  finalOutput: string;
}

// --- New Workspace Architecture Types (Chat, Projects Beta, Antigravity Review Board, Skills, Connectors) ---

export type ChatAttachmentKind = 'image' | 'file' | 'link';

export interface ChatAttachment {
  id: string;
  kind: ChatAttachmentKind;
  name: string;
  mimeType?: string;
  sizeBytes?: number;
  previewUrl?: string; // Data URL for uploaded photos
  previewStripped?: boolean; // Set when oversized preview data was omitted during storage compaction
  textContent?: string; // Extracted text for uploaded code/markdown/text files
  url?: string; // Reference URL for links
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  providerId: ProviderId;
  modelId: string;
  agentId?: string;
  agentName?: string;
  content: string;
  attachments: ChatAttachment[];
  compiledPrompt?: string;
  awaitingReply?: boolean;
  durationMs?: number;
  createdAt: string;
}

export interface ChatSession {
  id: string;
  title: string;
  providerId: ProviderId;
  modelId: string;
  activeSkillIds: string[];
  activeConnectorIds: string[];
  messages: ChatMessage[];
  updatedAt: string;
}

export type ReviewTaskStatus = 'draft' | 'in_progress' | 'in_review' | 'completed';

export type ReviewTaskKind = 'choice' | 'test' | 'confirm';

export interface ReviewChoiceOption {
  id: string;
  label: string;
  description?: string;
  recommended?: boolean;
}

export interface ReviewTestItem {
  id: string;
  label: string;
  checked: boolean;
}

export interface ProjectReviewTask {
  id: string;
  title: string;
  summary: string;
  kind?: ReviewTaskKind;
  questionPrompt?: string;
  options?: ReviewChoiceOption[];
  selectedOptionId?: string;
  customAnswer?: string;
  testChecklist?: ReviewTestItem[];
  assignedProviderId: ProviderId;
  assignedAgentName: string;
  status: ReviewTaskStatus;
  artifactTitle?: string;
  artifactContent?: string;
  reviewNote?: string;
  updatedAt: string;
}

export interface ProjectChatThread {
  id: string;
  title: string;
  kind: 'main' | 'planning';
  agentId?: string;
  messages: ChatMessage[];
  updatedAt: string;
}

export interface ProjectKnowledgeItem {
  id: string;
  title: string;
  kind: 'file' | 'note' | 'link' | 'artifact';
  content: string;
  url?: string;
  includedInRuns: boolean;
  updatedAt: string;
}

export interface ProjectWorkspace {
  id: string;
  name: string;
  description: string;
  topology: TopologyMode;
  maxRounds: number;
  sharedInstructions: string;
  brief: string;
  agents: HarnessAgent[];
  knowledgeItems: ProjectKnowledgeItem[];
  reviewTasks: ProjectReviewTask[];
  enabledSkillIds: string[];
  enabledConnectorIds: string[];
  chatAgentId?: string;
  chatProviderId?: ProviderId;
  chatModelId?: string;
  chatMessages?: ChatMessage[];
  threads?: ProjectChatThread[];
  activeThreadId?: string;
  autoSwitchAgents?: boolean;
  updatedAt: string;
}

export type SkillSource = 'github' | 'ai_created' | 'builtin';

export interface WorkspaceSkill {
  id: string;
  name: string;
  description: string;
  category: 'coding' | 'design' | 'review' | 'research' | 'workflow';
  source: SkillSource;
  sourceUrl?: string;
  author: string;
  enabled: boolean;
  instructions: string;
  updatedAt: string;
}

export type ConnectorCategory = 'code' | 'database' | 'design' | 'docs' | 'deploy' | 'custom';

export interface WorkspaceConnector {
  id: string;
  name: string;
  slug: string;
  category: ConnectorCategory;
  description: string;
  capabilities: string[];
  connected: boolean;
  accountLabel?: string;
  endpointOrRepo?: string;
  permissionScope: 'read' | 'read_write';
  docsUrl: string;
  isCustom?: boolean;
  updatedAt: string;
}

export type WorkspaceTab =
  | 'chat'
  | 'project'
  | 'skills'
  | 'connectors'
  | 'plans'
  | 'traces';

export type ProjectSubTab = 'board' | 'workflow' | 'knowledge' | 'history';

export type UiMode = 'easy' | 'pro';

export type EasyWorkflowId =
  | 'build_from_scratch'
  | 'add_feature'
  | 'fix_bug'
  | 'polish_ui';

export type SubscriptionUsageMap = Partial<Record<ProviderId, number>>;
