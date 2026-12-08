import { useCallback } from 'react';
import { useLanguage } from './LanguageContext';
import type { LocaleCode } from './i18n';

const EN = {
  // Sidebar
  newChat: 'New Chat',
  newProject: 'New Project',
  navSkills: 'Skills',
  navConnectors: 'Connectors',
  navSubscriptions: 'Plans',
  navTraces: 'History',
  sectionProjects: 'Projects',
  sectionRecentChats: 'Recent Chats',
  noProjectsYet: 'No projects yet',
  noChatsYet: 'No chats yet',
  deleteChat: 'Delete chat',
  deleteProject: 'Delete project',

  // New Chat View
  chatEmptyTitle: 'What would you like to work on?',
  chatEmptySubtitle:
    'Choose any connected AI subscription, attach photos, files, or links, and include your active skills & connectors.',
  chatModelLabel: 'Connected AI',
  chatPlaceholder: 'Ask your connected AI anything, or attach a photo, file, or link...',
  attachPhoto: 'Photo',
  attachFile: 'File',
  attachLink: 'Link',
  addLinkPlaceholder: 'Paste URL (e.g. https://canva.com/... or github.com/...)',
  addLinkBtn: 'Add',
  invalidLinkError: 'Enter a valid URL (for example https://example.com).',
  sendToAi: 'Send',
  compiledDispatchTitle: 'Ready for {plan} ({model})',
  copyAndOpenPlan: 'Copy Prompt & Open {plan}',
  copyPromptOnly: 'Copy Prompt',
  pasteReplyLabel: 'Paste reply from {plan} to save into chat history',
  pasteReplyPlaceholder: 'Paste the AI response here...',
  saveReplyBtn: 'Save AI Reply',
  pasteReplyRequired: 'Paste the reply from your AI subscription before saving.',
  chatContextActive: '{skills} skills · {connectors} connectors active',
  chatToggleContext: 'Skills & Connectors',
  chatStarter1: 'Audit my landing page screenshot for mobile spacing & readability',
  chatStarter2: 'Draft a Supabase Postgres schema with Row Level Security policies',
  chatStarter3: 'Turn my Canva brand colors into a clean Tailwind theme config',
  chatStarter4: 'Explain this error log in plain language and suggest the exact fix',

  // New Project Modal & Multi-AI Project Workspace
  createProjectTitle: 'Create Multi-AI Project',
  createProjectSubtitle:
    'Combine Claude Project Beta knowledge & artifacts with Antigravity-style agent review boards and multi-AI workflows.',
  projectNameLabel: 'Project Name',
  projectNamePlaceholder: 'e.g., Personal Habit Tracker App',
  projectModeLabel: 'Multi-AI Workflow Mode',
  projectSharedInstrLabel: 'Shared Project Instructions (Applies to All AIs)',
  projectSharedInstrPlaceholder:
    'Global coding style, product rules, target user, or constraints every AI in this project must follow...',
  projectBriefLabel: 'Initial Project Goal / Brief',
  projectBriefPlaceholder: 'Describe the website, app, or complex task you want your AIs to build together...',
  projectTeamTemplateLabel: 'Starting AI Team',
  template3AiBuilder: '3-AI App Builder (Gemini Plan -> ChatGPT Build -> Claude Review)',
  templateDebateTeam: 'Debate Arena (ChatGPT vs Claude -> Gemini Verdict)',
  templateCouncilTeam: 'Parallel Council (Gemini + ChatGPT + Claude -> Judge)',
  createProjectBtn: 'Create Project',
  projectNameRequired: 'Please enter a project name.',
  defaultProjectDesc: 'Multi-AI collaborative project powered by your personal AI subscriptions.',

  // Project Sub-tabs
  tabReviewBoard: 'Review Board',
  tabWorkflowAgents: 'Workflow & Agents',
  tabProjectKnowledge: 'Project Beta · Knowledge & Artifacts',
  tabProjectHistory: 'Run History',

  // Antigravity Agent Review Board
  reviewBoardTitle: 'Antigravity Agent Review Board',
  reviewBoardSubtitle:
    'Track every AI subtask, inspect generated artifacts, approve deliverables, or request revisions.',
  addTaskBtn: 'Add Task',
  addTaskTitlePlaceholder: 'Task title (e.g., Build Supabase Auth modal)',
  addTaskSummaryPlaceholder: 'Short expected deliverable or acceptance check...',
  addTaskAssignLabel: 'Assign AI',
  addTaskSubmit: 'Save Task',
  approveArtifactBtn: 'Approve',
  requestChangesBtn: 'Request Changes',
  startWorkBtn: 'Start',
  moveToReviewBtn: 'Send to Review',
  reopenTaskBtn: 'Reopen',
  reviewBoardSummary: '{done} of {total} completed · {review} awaiting review',
  artifactPreviewLabel: 'Agent Artifact',
  noTasksInCol: 'No tasks',
  reviewBoardTabTasks: 'Confirm & Test',
  reviewBoardTabProgress: 'Progress Flow',
  reviewBoardTabChat: 'Agent Chat',
  progressFlowTitle: 'Task Progress Flow',
  projectChatAgentLabel: 'Project Agent',
  reviewBoardChatBanner:
    'Chat with your project agents — active AI switches automatically based on your workflow mode and task progress.',
  reviewBoardChatPlaceholder:
    'Chat with the active project agent, refine the current task, or attach screenshots, files, or links...',
  reviewThreadMain: 'Main Flow',
  reviewNewPlanThreadBtn: 'Plan with Lead AI',
  reviewLeadThreadBanner:
    'Lead Agent ({agent}) — plan remaining tasks & queue into Progress Flow',
  reviewLeadQueueTaskBtn: 'Queue Task & Advance',
  reviewAutoSwitchOn: 'Auto-switch ON',
  reviewAutoSwitchOff: 'Manual agent',
  reviewAutoAdvanceBtn: 'Advance Next Task',
  nuphosChoiceTag: 'Decision',
  nuphosTestTag: 'Test Check',
  nuphosConfirmTag: 'Confirm',
  nuphosRecommendedTag: 'Recommended',
  nuphosCustomNotePlaceholder: 'Optional note or custom preference...',
  nuphosConfirmAdvanceBtn: 'Confirm & Auto-Advance',
  nuphosPassTestBtn: 'Pass Test & Auto-Advance',
  nuphosReportIssueBtn: 'Report Issue in Chat',
  nuphosConfirmedLabel: 'Confirmed',
  nuphosPendingSection: 'Needs Your Confirmation or Test',
  nuphosCompletedSection: 'Confirmed & Passed',
  nuphosAllDoneMsg: 'All confirmation and test items are complete. Open a Lead AI planning thread to queue the next milestone.',
  nuphosAddCardTitle: 'Add Confirmation or Test Card',
  nuphosCardKindChoice: 'Choice Question Card',
  nuphosCardKindTest: 'Manual Test Checklist',
  nuphosCardKindConfirm: 'Deliverable Approval',
  nuphosOptionsPlaceholder: 'One choice per line (press Enter between options, e.g. Supabase Auth)',
  nuphosChecklistPlaceholder: 'One test check per line (press Enter between checks, e.g. Mobile layout fits 390px)',

  // Project Workflow & Interactive Mindmap Editor
  workflowMindmapTitle: 'Workflow Mindmap',
  workflowMindmapHint: 'Click any node on the mindmap to edit its role, model, or instructions',
  mindmapStartNodeTitle: 'Shared Rules',
  mindmapStartNodeSub: 'All project AIs',
  mindmapEditorTitle: 'Agent Node Settings',
  mindmapPausedTag: 'Paused',
  mindmapTabEditNode: 'Edit Node',
  mindmapTabProgress: 'Progress',
  mindmapNodeEnabled: 'Active in workflow',
  mindmapMoveEarlier: 'Move earlier',
  mindmapMoveLater: 'Move later',
  mindmapDeleteNode: 'Remove node',
  mindmapJumpToStep: 'Jump to Handoff Step',
  mindmapTriggerNodeEditTitle: 'Shared Project Instructions',
  mindmapTriggerNodeEditDesc:
    'Global rules automatically prepended to every AI node in this workflow.',
  mindmapDisabledNodesLabel: 'Paused nodes',
  sharedInstructionsCardTitle: 'Shared Project Instructions (Claude Project Beta)',
  sharedInstructionsCardDesc:
    'Automatically prepended to every AI in this workflow so all models follow the exact same rules.',
  perAiRolesTitle: 'Per-AI Role & Individual Instructions',
  perAiRolesDesc:
    'Assign each subscribed AI its specialty, custom instruction, and handoff rule.',

  // Project Knowledge & Artifacts
  knowledgeTitle: 'Project Knowledge',
  knowledgeDesc:
    'Upload files, add specs, or attach reference links shared across every AI run in this project.',
  contextUsageLabel: 'Project Context Capacity',
  uploadKnowledgeFile: 'Upload File',
  addKnowledgeNote: 'Add Note / Spec',
  addKnowledgeLink: 'Add Link',
  knowledgeTitlePlaceholder: 'Document or spec title',
  knowledgeContentPlaceholder: 'Paste architecture notes, brand rules, or code snippets...',
  knowledgeSaveBtn: 'Add to Project',
  artifactsTitle: 'Project Artifacts',
  artifactsDesc:
    'Deliverables saved from AI handoffs and approved review tasks — preview, copy, or pin into project knowledge.',
  noArtifactsYet: 'Completed AI deliverables and approved artifacts will appear here.',
  projectBindingsTitle: 'Active Skills & Connectors in This Project',

  // Skills View
  skillsTitle: 'Skills Library',
  skillsSubtitle:
    'Reusable instruction packs downloaded from GitHub or created with your AIs. Toggle any skill on/off or remove it anytime.',
  importFromGithubBtn: 'Import from GitHub',
  createWithAiBtn: 'Create Skill with AI',
  filterAll: 'All',
  filterActive: 'Enabled',
  filterGithub: 'GitHub',
  filterAiCreated: 'AI Created',
  skillSearchPlaceholder: 'Search skills by name or topic...',
  skillEnabledLabel: 'Enabled',
  skillDisabledLabel: 'Off',
  skillDeleteBtn: 'Delete',
  skillPreviewBtn: 'View SKILL.md',
  skillHideBtn: 'Hide SKILL.md',
  githubModalTitle: 'Import Skill from GitHub',
  githubModalDesc:
    'Paste a GitHub repository (owner/repo) or SKILL.md link, or pick a curated community skill below.',
  githubUrlLabel: 'GitHub Repo or SKILL.md URL',
  githubUrlPlaceholder: 'e.g. anthropics/skills/frontend-design or https://github.com/...',
  githubFetchBtn: 'Fetch from GitHub',
  githubFetching: 'Fetching...',
  githubInstallBtn: 'Install Skill',
  githubCuratedTitle: 'Popular GitHub Skills (1-Click Import)',
  githubFallbackNotice:
    'Direct fetch was unavailable (private repo or network limit). Review or paste the SKILL.md content below to install.',
  aiSkillModalTitle: 'Create Skill with AI',
  aiSkillModalDesc:
    'Describe what you want your AIs to follow. Generate a draft immediately or copy a prompt to refine it with Claude, ChatGPT, or Gemini.',
  skillNameLabel: 'Skill Name',
  skillNamePlaceholder: 'e.g., Mobile Tailwind Layout Checker',
  skillCategoryLabel: 'Category',
  skillGoalLabel: 'What should this Skill teach your AIs?',
  skillGoalPlaceholder: 'Describe rules, style standards, or checklists you want enforced...',
  generateDraftBtn: 'Generate SKILL.md Draft',
  copyCreatorPromptBtn: 'Copy Prompt for Subscribed AI',
  skillMarkdownLabel: 'SKILL.md Content (Editable)',
  saveSkillBtn: 'Save Skill',
  noSkillsMatch: 'No skills match your current filter.',

  // Connectors View
  connectorsTitle: 'Connectors & Tools',
  connectorsSubtitle:
    'Connect GitHub, Supabase, Canva, and other tools so both Single Chats and Multi-AI Projects share live tool context.',
  addCustomConnectorBtn: 'Add Custom Connector',
  connectorConnected: 'Connected',
  connectorDisconnected: 'Not Connected',
  configureBtn: 'Configure',
  connectBtn: 'Connect',
  disconnectBtn: 'Disconnect',
  connectorConfigTitle: 'Configure {name}',
  connectorAccountLabel: 'Workspace / Account Label',
  connectorAccountPlaceholder: 'e.g., Personal GitHub or Prod Workspace',
  connectorEndpointLabel: 'Repo, Project URL, or Folder Link',
  connectorEndpointPlaceholder: 'e.g., github.com/user/repo or https://xxx.supabase.co',
  connectorScopeLabel: 'Access Scope',
  scopeReadOnly: 'Read-only context',
  scopeReadWrite: 'Read & Write actions',
  saveConnectorBtn: 'Save Connection',
  customConnectorName: 'Tool / MCP Server Name',
  customConnectorDesc: 'What does this tool provide?',
  connectorsConnectedSummary: '{connected} of {total} tools connected',

  // Automation Bridge (Local CLI + Chrome Extension + Live Auto-Detection)
  autoBridgeButton: 'Auto Bridge',
  autoBridgeReadyBadge: '{count} AI Auto-Ready',
  autoBridgeStandbyBadge: 'Manual Relay',
  autoBridgeModalTitle: 'Automation Bridge & Live Detection',
  autoBridgeModalSubtitle:
    'Auto-detects locally installed subscription CLIs (Claude / Codex / Gemini) and the Chrome Auto-Fill Extension so AIs can relay tasks automatically.',
  autoBridgeRedetectBtn: 'Re-Detect Now',
  autoBridgeChecking: 'Scanning...',
  autoBridgePreferredLabel: 'Dispatch Channel',
  autoChannelAuto: 'Auto (CLI → Extension → Manual)',
  autoChannelCli: 'Local CLI Only',
  autoChannelExtension: 'Chrome Extension Only',
  autoChannelManual: 'Manual Web Relay',
  autoStatusCliServer: 'Local CLI Bridge',
  autoStatusExtBridge: 'Chrome Extension',
  autoStatusConnected: 'Connected',
  autoStatusOffline: 'Not Detected',
  autoStatusDetectedCount: '{count} detected',
  autoStatusReadyTabsCount: '{count} tabs ready',
  autoTableProvider: 'Subscribed AI',
  autoTableCli: 'Local CLI',
  autoTableExtension: 'Web Tab (Ext)',
  autoTableActiveRoute: 'Active Route',
  autoRouteCli: 'Local CLI Auto',
  autoRouteExt: 'Chrome Ext Auto',
  autoRouteManual: 'Manual Relay',
  autoCliTabLabel: 'Local CLI Auto-Relay',
  autoExtTabLabel: 'Chrome Extension (Auto-Fill)',
  autoManifestTabLabel: 'Workflow Manifest',
  autoExtDownloadZipBtn: 'Download Extension (.zip)',
  autoExtQuickStartTitle: '3-Step Chrome Install (Load Unpacked)',
  autoExtStep1: '1. Click "Download Extension (.zip)" and unzip the folder.',
  autoExtStep2: '2. Open chrome://extensions, turn ON Developer mode, click "Load unpacked", and select the folder.',
  autoExtStep3: '3. Keep Claude, ChatGPT, or Gemini signed in on browser tabs — AntNess auto-detects ready tabs immediately.',
  autoCliLoginHint: 'One-time CLI login commands on your laptop: claude login · codex login · gemini auth',
  autoDispatchingStatus: 'Auto-dispatching to {plan} via {channel}...',
  autoDispatchSuccessNote: 'Delivered automatically via {channel}',
  autoDispatchFallbackNote: 'Auto-bridge not connected for {plan} — use quick manual relay below or open Auto Bridge.',
  autoRetryDispatchBtn: 'Auto-Send Now',
  autoSetupBridgeLink: 'Connect Auto Bridge',
  autoRelayNextBtn: 'Auto-Relay to Next AI ({agent})',
  autoRelayChainToggle: 'Auto-Handoff Chain',
  chatManualBackupBadge: 'Manual Backup',
  chatManualBackupHint:
    'Auto Bridge is not connected for {plan}. Use this backup handoff or connect Local CLI / Chrome Extension.',
  chatSaveDeliverableBtn: 'Save to Artifacts',
  chatSavedDeliverableBtn: 'Saved to Artifacts',
  cardBadgeAction: 'Action',
  cardBadgeOutput: 'Output',
  cardBadgeRequestYou: 'Request You',
  cardStatusStreaming: 'Streaming live response from {plan} via {channel}...',
  cardStatusRunning: 'Running {plan} via {channel}...',
  cardStatusNeedsYouManual: 'Needs your reply or {plan} response to continue',
  cardStatusNeedsYouQuestion: '{plan} is waiting for your answer or confirmation',
  cardStatusCompleted: 'Completed by {plan}',
  cardTokensCount: '{count} Tokens',
  cardQuickReplyBtn: 'Answer this',
  dropZoneTitle: 'Drop anything here or browse',
  dropZoneSubtitle: 'Docs, images, code files, links & more',
  composerPlaceholderDrop: 'Ask anything, or drag & drop files and images here...',
  uploadTooLargeError: '"{name}" exceeds the {maxMb} MB per-file limit.',
  uploadMaxCountError: 'You can attach up to {max} items per message.',
} as const;

export type WorkspaceTextKey = keyof typeof EN;

const MAPS: Partial<
  Record<LocaleCode, Partial<Record<WorkspaceTextKey, string>>>
> = {
  en: EN,
};

export function registerWorkspaceMessages(
  locale: LocaleCode,
  dict: Partial<Record<WorkspaceTextKey, string>>
): void {
  MAPS[locale] = dict;
}

export function translateWorkspace(
  locale: LocaleCode,
  key: WorkspaceTextKey,
  vars?: Record<string, string | number>
): string {
  const template = MAPS[locale]?.[key] ?? EN[key] ?? key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, token: string) =>
    vars[token] !== undefined ? String(vars[token]) : `{${token}}`
  );
}

export function useWorkspaceText() {
  const { locale, dictVersion } = useLanguage();
  return useCallback(
    (key: WorkspaceTextKey, vars?: Record<string, string | number>) => {
      void dictVersion;
      return translateWorkspace(locale, key, vars);
    },
    [locale, dictVersion]
  );
}
