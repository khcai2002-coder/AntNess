export type LocaleCode = 'en' | 'zh-CN' | 'zh-TW' | 'ja' | 'ko' | 'es';

export type ReplyLanguageMode = 'match_ui' | 'follow_brief';

export interface LocaleOption {
  code: LocaleCode;
  nativeName: string;
  englishName: string;
  shortLabel: string;
}

export const LOCALE_OPTIONS: LocaleOption[] = [
  { code: 'en', nativeName: 'English', englishName: 'English', shortLabel: 'EN' },
  { code: 'zh-CN', nativeName: '简体中文', englishName: 'Simplified Chinese', shortLabel: '简中' },
  { code: 'zh-TW', nativeName: '繁體中文', englishName: 'Traditional Chinese', shortLabel: '繁中' },
  { code: 'ja', nativeName: '日本語', englishName: 'Japanese', shortLabel: '日本語' },
  { code: 'ko', nativeName: '한국어', englishName: 'Korean', shortLabel: '한국어' },
  { code: 'es', nativeName: 'Español', englishName: 'Spanish', shortLabel: 'ES' },
];

export const VALID_LOCALES = new Set<LocaleCode>(LOCALE_OPTIONS.map((o) => o.code));

const EN_MESSAGES = {
  // Brand & Shell
  appName: 'AntNess',
  workspacePersonal: 'Personal',
  personalWorkspace: 'Personal Workspace',
  openNavMenu: 'Open navigation menu',
  closeNavMenu: 'Close navigation menu',
  navStudio: 'Harness Studio',
  navPlans: 'My Subscriptions',
  navContext: 'Shared Context',
  navTraces: 'Run Traces',
  harnessTemplates: 'Harness Templates',
  agentsCount: '{count} agents',
  activePlansSummary: '{count} active plans · {bridge}',
  cliBridgeLive: 'CLI bridge live',
  webRelayReady: 'Web relay ready',
  localCliBridge: 'Local CLI Bridge',
  stopSession: 'Stop Session',
  startRelay: 'Start Relay',

  // Language Setting
  languageSettingLabel: 'Language',
  languageMenuTitle: 'Language Settings',
  interfaceLanguage: 'Interface Language',
  aiReplyLanguage: 'AI Handoff Reply Language',
  aiReplyMatchUi: 'Instruct AIs to reply in {language}',
  aiReplyMatchUiDesc: 'Adds a language directive to compiled handoff prompts.',
  aiReplyFollowBrief: 'Follow task brief language',
  aiReplyFollowBriefDesc: 'Let each AI respond in whatever language you write your brief.',

  // Topologies
  topologySequential: 'Sequential',
  topologySequentialDesc: 'Each subscribed AI builds on and critiques the previous model handoff in strict order.',
  topologyParallelCouncil: 'Parallel Council',
  topologyParallelCouncilDesc: 'Query multiple AI subscriptions in parallel, then feed all answers to a Judge for synthesis.',
  topologyDebate: 'Debate',
  topologyDebateDesc: 'Two subscriptions trade structured rebuttals across rounds before an Arbitrator issues a verdict.',
  topologyRouter: 'Router',
  topologyRouterDesc: 'A triage model splits the brief into specialist streams that run in parallel before final integration.',
  topologyAll: 'All Topologies',
  rounds: 'Rounds',

  // Harness Studio
  executionGraphSummary: 'Execution Graph · {stages} {stageUnit} · {agents} active agents',
  stageSingular: 'stage',
  stagePlural: 'stages',
  modeWebRelay: 'Web Tab Relay',
  modeLocalCli: 'Local CLI Bridge',
  enableAgentPrompt: 'Enable at least one agent below to assemble the execution graph.',
  stageParallel: 'parallel',
  stageSerial: 'serial',
  statusReady: 'ready',
  statusCompleted: 'completed',
  statusRunning: 'running',
  statusPending: 'pending',
  statusSkipped: 'skipped',
  statusError: 'error',
  statusStopped: 'stopped',
  taskBriefLabel: 'Task Brief for Your Subscribed AIs',
  tokensApprox: '~{count} tokens',
  sharedDocsAttached: '{count} shared context {docUnit} attached',
  docSingular: 'doc',
  docPlural: 'docs',
  mySubscriptionsLink: 'My subscriptions',
  taskBriefPlaceholder:
    'Describe the engineering specification, code review, research question, or decision you want your subscribed AIs to collaborate on...',
  bridgeConnectedTitle: 'Local Subscription CLI Bridge Connected (127.0.0.1:4177)',
  bridgeDisconnectedTitle: 'Local Subscription CLI Bridge Not Detected',
  bridgeConnectedDesc:
    'Your signed-in local CLIs (claude, codex, gemini, gh, ollama) will run automatically with zero API bills.',
  bridgeDisconnectedDesc:
    'Start node antness-runner.mjs --serve on your computer, or switch to Web Tab Relay to run immediately in browser tabs.',
  recheckBridge: 'Re-check Bridge',
  getRunnerBtn: 'Get Runner (.mjs)',
  loadTemplateBrief: 'Load Template Brief',
  startWebRelayBtn: 'Start Web Tab Relay',
  runLocalCliBtn: 'Run via Local CLI Bridge',
  handoffStepsTab: 'Handoff Steps ({done}/{total})',
  finalDeliverableTab: 'Final Deliverable',
  relayInProgressBanner: 'Relay in progress — copy prompt & paste response',
  runningLocalClisBanner: 'Running local subscription CLIs...',
  completedBanner: 'Completed',
  copied: 'Copied',
  copyMarkdown: 'Copy Markdown',
  exportReport: 'Export Report',
  deliverableEmpty:
    'Complete the relay stages in Handoff Steps to assemble the final synthesized deliverable.',
  stepMeta: '{role} · Stage {stage} · Round {round}',
  awaitingResponse: 'Awaiting your subscription response',
  waitingPreviousStage: 'Waiting for previous stage',
  step1CopyInstruction: '1. Copy compiled handoff packet (~{tokens} tokens) and send to {plan}',
  promptCopied: 'Prompt Copied',
  copyPrompt: 'Copy Prompt',
  openPlanWeb: 'Open {plan}',
  step2PasteLabel: '2. Paste response from {plan} ({model})',
  step2PastePlaceholder: 'Paste the reply from your {plan} subscription tab here...',
  pasteRequiredError:
    'Paste the response from your AI subscription before advancing, or choose Skip Step.',
  skipStepBtn: 'Skip Step (e.g., cap reached)',
  completeAndHandoffBtn: 'Complete & Handoff',
  skippedDuringRun: 'Skipped during this run.',
  rosterTitle: 'Harness Agent Roster',
  rosterSubtitle: 'Assign your personal AI subscriptions and handoff rules to each role.',
  closeForm: 'Close Form',
  addAgent: 'Add Agent',
  judgeBadge: '· Judge',
  addAgentTitle: 'Add Subscription Agent',
  addAgentSubtitle: 'Attach another AI subscription role to this harness pipeline.',
  addAgentError: 'Provide both an agent name and role.',
  agentNameLabel: 'Agent Name',
  agentNamePlaceholder: 'e.g., Security Auditor',
  roleLabel: 'Role',
  rolePlaceholder: 'e.g., Threat Modeler',
  subscribedPlanLabel: 'Subscribed Plan',
  planActiveTag: '(Active)',
  planInactiveTag: '(Inactive)',
  modelLabel: 'Model',
  systemInstructionsLabel: 'System Instructions',
  systemInstructionsPlaceholder:
    "Define this agent's analytical lens, deliverable format, and critique criteria...",
  cancel: 'Cancel',
  saveAgent: 'Save Agent',
  agentInspectorTitle: 'Agent Inspector',
  editingAgent: 'Editing {name}',
  handoffPolicyLabel: 'Handoff Context Policy',
  handoffFullTrace: 'Full Prior Trace',
  handoffPreviousOutput: 'Immediate Previous Stage Only',
  handoffSharedOnly: 'Shared Context Only (Independent)',
  promptDepthLabel: 'Prompt Depth Hint',
  depthLow: 'Concise Triage',
  depthMedium: 'Balanced Spec',
  depthHigh: 'Deep Critique',
  designateJudge: 'Designate as Final Synthesizer / Judge in Council & Debate topologies',

  // Subscriptions View
  subsTitle: 'My Personal AI Subscriptions',
  subsSubtitle:
    'Use the consumer AI subscriptions you already pay for — zero API keys and zero pay-per-token bills.',
  checkingBridge: 'Checking...',
  checkLocalCliBridge: 'Check Local CLI Bridge',
  getLocalCliRunner: 'Get Local CLI Runner',
  twoWaysTitle: 'Two Zero-API Ways to Run Your Subscriptions Together',
  twoWaysBodyWeb:
    '1. Web Tab Relay works immediately in your browser — AntNess compiles each AI handoff prompt for you to paste into Claude.ai, ChatGPT.com, Gemini, or Perplexity and feeds answers cleanly to the next stage.',
  twoWaysBodyCli:
    '2. Local CLI Bridge (node antness-runner.mjs --serve) runs on your own computer to automate your signed-in claude, codex, gemini, or ollama CLIs hands-free.',
  bridgeDetectedLine: 'Local CLI bridge detected on 127.0.0.1:4177',
  bridgeNotRunningLine: 'Local CLI bridge not running (Web Tab Relay works without it)',
  checkedAt: 'checked {time}',
  activeSubscriptionsStat: 'Active Subscriptions',
  monthlyPlansStat: 'Monthly Plans',
  perMonthUnit: '/mo',
  subscriptionRosterTitle: 'Subscription Roster',
  subscriptionRosterHint: 'Toggle the plans you personally own',
  colActive: 'Active',
  colSubscriptionPlan: 'Subscription Plan',
  colConnectionMode: 'Connection Mode',
  colQuotaCap: 'Quota Cap',
  colCliDetected: 'CLI Detected',
  unlimited: 'Unlimited',
  webOnly: 'Web only',
  cliSignedInReady: 'Signed-in CLI ready',
  cliNotInstalled: 'CLI not installed',
  subscribedStatus: 'Subscribed',
  notSubscribedStatus: 'Not subscribed',
  openWebApp: 'Open Web App',
  howPlanConnects: 'How this plan connects without an API',
  oauthSignIn: 'OAuth sign-in:',
  preferredModeLabel: 'Preferred Mode',
  subscriptionTierLabel: 'Subscription Tier',
  tierPlusPro: 'Personal Plus / Pro',
  tierMaxUltra: 'Personal Max / Ultra',
  tierWorkspace: 'Personal Workspace',
  tierLocalFree: 'Free Local Runtime',
  defaultModelLabel: 'Default Model in Plan',
  monthlySubCostLabel: 'Monthly Subscription ($/mo)',
  rollingCapLabel: 'Rolling Cap (msgs / {hours}h)',
  modelsIncludedTitle: 'Models Included in Subscription',

  // Shared Context View
  contextTitle: 'Shared Workspace Context',
  contextSubtitle:
    'Documents marked active are automatically injected into every agent handoff inside the harness environment.',
  addContextDoc: 'Add Context Document',
  totalDocsStat: 'Total Documents',
  injectedIntoRunsStat: 'Injected Into Runs',
  activeContextPayloadStat: 'Active Context Payload',
  tokensUnit: 'tokens',
  newContextDocTitle: 'New Shared Context Document',
  contextFormError: 'Provide both a document title and context content.',
  docTitleLabel: 'Document Title',
  docTitlePlaceholder: 'e.g., Database Migration Constraints',
  categoryLabel: 'Category',
  catAll: 'All',
  catArchitecture: 'Architecture',
  catConstraints: 'Constraints',
  catCodeSnippet: 'Code Snippet',
  catRubric: 'Rubric',
  contextBodyLabel: 'Context Body',
  contextBodyPlaceholder:
    'Write shared architectural guidelines, API schemas, or review criteria every AI agent should honor...',
  saveContextDoc: 'Save Context Document',
  filterDocsPlaceholder: 'Filter documents by title or text...',
  noMatchingDocs: 'No matching context documents',
  noMatchingDocsHint:
    'Clear your filters or add a shared architecture brief so every AI model works from the same specification.',
  clearFilters: 'Clear Filters',
  includedInRuns: 'Included in runs',
  excludedFromRuns: 'Excluded',
  injectLabel: 'Inject',

  // Run Traces View
  tracesTitle: 'Run Traces & Agent Comparison',
  tracesSubtitle:
    'Review past subscription relay sessions, import local CLI run files, and compare any two models side by side.',
  importCliRun: 'Import CLI Run (.json)',
  searchRunsPlaceholder: 'Search runs by template or task brief...',
  noMatchingRuns: 'No harness runs match your filter',
  noMatchingRunsHint:
    'Clear filters, complete a Web Tab Relay in Harness Studio, or import a local CLI result JSON.',
  colHarnessBrief: 'Harness & Brief',
  colMode: 'Mode',
  colTopology: 'Topology',
  colSteps: 'Steps',
  colStatus: 'Status',
  modeLocalCliShort: 'Local CLI',
  modeWebRelayShort: 'Web Relay',
  handoffTraceTab: 'Handoff Trace',
  compareAgentsTab: 'Compare Agents',
  reportMdBtn: 'Report (.md)',
  taskBriefHeading: 'Task Brief',
  stepSkipped: 'Step skipped.',
  leftAgentOutput: 'Left Agent Output',
  rightAgentOutput: 'Right Agent Output',
  selectStepCompare: 'Select an agent step to compare.',

  // Export / Bridge Modal
  bridgeModalTitle: 'Personal Local CLI Bridge & Manifest',
  bridgeModalSubtitle:
    'Run your logged-in personal subscription CLIs (Claude Code, Codex, Gemini CLI, Copilot, Ollama) on your own machine with zero API keys.',
  closeDialog: 'Close local CLI bridge dialog',
  tabLocalRunner: 'Local Runner (antness-runner.mjs)',
  tabHarnessManifest: 'Harness Manifest (JSON)',
  quickStartPrefix: 'Quick start on your computer:',
  quickStartBody:
    'Download antness-runner.mjs, sign in once with your subscription CLI (claude login, codex login, or gemini auth login), then start node antness-runner.mjs --serve to connect 127.0.0.1:4177 directly to this browser.',
  bridgeModalFooterNote: 'Personal local use only · Binds strictly to 127.0.0.1 · Zero API keys required',
  copy: 'Copy',
  downloadRunnerBtn: 'Download Runner (.mjs)',
  downloadManifestBtn: 'Download Manifest (.json)',

  // Errors & Validation
  errBriefEmpty: 'Enter a task brief before starting the harness.',
  errBriefShort: 'Task brief must be at least 8 characters so agents have actionable scope.',
  errNoEnabledAgent: 'Enable at least one agent in the harness.',
  errDebateMin: 'Debate & Critique requires at least 2 enabled agents (Proposer and Critic).',
  errCouncilMin: 'Parallel Council requires at least 2 enabled agents.',
  errRouterMin: 'Router & Specialists requires a router agent plus at least 1 specialist.',
  errBridgeUnreachable:
    'Could not connect to your Local CLI Bridge on 127.0.0.1:4177. Download antness-runner.mjs and run "node antness-runner.mjs --serve" on your computer, or switch to Web Tab Relay to run right in your browser.',

  // Live AI Activity Visual Monitor
  activityBoardTitle: 'Live AI Activity',
  activityBoardSubtitle:
    'Real-time view of what each subscribed AI is working on and which handoffs are ongoing.',
  activityIdleBadge: 'Standby',
  activityActiveBadge: 'In Progress · Stage {current}/{total}',
  activityCompletedBadge: 'All Stages Complete',
  activityStoppedBadge: 'Session Paused',
  activityErrorBadge: 'Attention Needed',
  activityProgressSummary: '{done} of {total} tasks completed ({percent}%)',
  activityStateStandby: 'Standby · Stage {stage}',
  activityStateReady: 'Ready to send prompt to {plan}',
  activityStateWorkingTab: 'Working in {plan} tab — awaiting reply',
  activityStateRunningCli: 'Running via {plan} CLI...',
  activityStateQueued: 'Queued for upstream handoff',
  activityStateCompleted: 'Completed',
  activityStateSkipped: 'Skipped',
  activityStateError: 'Error',
  activityOngoingTaskLabel: 'Current Ongoing Task',
  activityAssignedTaskLabel: 'Assigned Stage Task',
  activityWaitingOn: 'Waiting on: {names}',
  activityReceivedFrom: 'Building on: {names}',
  activityOutputSummaryLabel: 'Output Summary',
  activityGoToStepBtn: 'Jump to Handoff Box',
  activityStartHint: 'Start the relay to watch live progress and ongoing tasks for each AI.',
  activityElapsedLabel: 'Elapsed',

  // Easy Mode & Pro Mode
  uiModeLabel: 'Workspace Mode',
  modeEasy: 'Easy Mode',
  modeEasyShort: 'Easy',
  modePro: 'Pro Mode',
  modeProShort: 'Pro',
  modeEasyTagline: 'Beginner-friendly 3-AI builder (Gemini Pro + ChatGPT Plus + Claude Pro)',
  modeProTagline: 'Full developer workbench with topologies, agent roster & local CLI bridge',
  easyHeroTitle: 'Build Apps & Websites with Your 3 Subscribed AIs',
  easyHeroSubtitle:
    'No coding or terminal setup needed. Pick what you want to build, write your idea in plain words, and let Gemini Pro, ChatGPT Plus, and Claude Pro pass the baton step by step.',
  easyStep1Heading: '1. What do you want your 3 AIs to help with?',
  easyStep2Heading: '2. Describe your idea in plain words',
  easyIdeaPlaceholder:
    'Tell the AI team what you want to build, change, or fix — just write naturally like chatting with a friend...',
  easyTryExampleLabel: 'Quick ideas:',
  easyStartTeamBtn: 'Start 3-AI Collaboration',
  easyRestartBtn: 'Start New Task',
  easyTeamOrderLabel: 'How your 3 AIs divide the work',
  easyQuotaTitle: 'Subscription Quota Pace (No Wasted Plans)',
  easyQuotaSubtitle:
    'Tracks how many messages you used in the current window across your 3 subscriptions so none hit limits too early.',
  easyQuotaUsedOf: '{used} / {limit} msgs ({hours}h window)',
  easyQuotaComfortable: 'Plenty left',
  easyQuotaModerate: 'Steady pace',
  easyQuotaNearLimit: 'Near cap',
  easyQuotaTipNear:
    '{tight} is running low on quota — let {rec} handle extra brainstorming or long notes first.',
  easyQuotaTipBalanced:
    '{rec} currently has the most headroom for extra follow-up questions.',
  easyQuotaResetBtn: 'Reset counts',
  easyGuidedActiveTitle: 'Current Step ({step} of {total}): {agent}',
  easyGuidedAction1: 'Step 1 · Copy ready-made instructions',
  easyGuidedAction2: 'Step 2 · Open {plan} & paste',
  easyGuidedAction3: 'Step 3 · Paste {plan} reply here',
  easyGuidedNextBtn: 'Save & Hand Off to Next AI',
  easyGuidedFinishBtn: 'Save & Finish Project Plan',
  easyGuidedDoneTitle: 'All 3 AIs Finished Your Task',
  easyGuidedDoneSubtitle:
    'Your final combined result is ready below and automatically saved in Run Traces.',
  easyGuidedShowPrompt: 'Preview prompt packet',
  easyGuidedHidePrompt: 'Hide prompt packet',
  easyGuidedPrevDone: 'Completed steps ({count})',
  easyGuidedComingUp: 'Coming up next',
  easyNavHome: 'AI Team Builder',
  easyNavHistory: 'Saved Results',
  easyNavPlans: 'My 3 Plans',
  easyNavNotes: 'Project Notes',
  easySwitchToProHint: 'Need topologies, custom agents, or CLI automation?',

  // Visual Workflow Canvas (n8n-style) & Progress Card (Img 2 + Img 3)
  visualStatusDraft: 'Draft',
  visualStatusInProgress: 'In-progress',
  visualStatusInReview: 'In-review',
  visualStatusCompleted: 'Completed',
  visualStatusError: 'Error',
  canvasTriggerTitle: 'Task Brief',
  canvasTriggerSub: 'Start workflow',
  canvasDeliverableTitle: 'Final Output',
  canvasDeliverableSub: 'Combined result',
  canvasSubModelLabel: 'Model',
  canvasThemeDark: 'Dark Canvas',
  canvasThemeLight: 'Light Canvas',
  canvasScrollHint: 'Click any AI node to inspect or jump to its handoff step',
  progressCardOf: '{done} of {total}',
  progressCardStatusLabel: 'Status',
  progressCardCurrentAiLabel: 'Active AI',
  progressCardNoneActive: 'Ready to start',
  progressCardTeamLabel: 'Assigned AI Team',
} as const;

export type TranslationKey = keyof typeof EN_MESSAGES;
export type TranslationDict = Record<TranslationKey, string>;

export const TRANSLATIONS: Partial<Record<LocaleCode, TranslationDict>> & {
  en: TranslationDict;
} = {
  en: EN_MESSAGES,
};

export function isLocaleLoaded(locale: LocaleCode): boolean {
  return Boolean(TRANSLATIONS[locale]);
}

export function registerLocaleMessages(
  locale: LocaleCode,
  dict: TranslationDict
): void {
  TRANSLATIONS[locale] = dict;
}

export function resolveLocale(raw?: string | null): LocaleCode {
  if (!raw) return 'en';
  if (VALID_LOCALES.has(raw as LocaleCode)) {
    return raw as LocaleCode;
  }
  const lower = raw.toLowerCase();
  if (lower.startsWith('zh-tw') || lower.startsWith('zh-hk') || lower.startsWith('zh-hant')) {
    return 'zh-TW';
  }
  if (lower.startsWith('zh')) return 'zh-CN';
  if (lower.startsWith('ja')) return 'ja';
  if (lower.startsWith('ko')) return 'ko';
  if (lower.startsWith('es')) return 'es';
  return 'en';
}

export function getLocaleOption(locale: LocaleCode): LocaleOption {
  return LOCALE_OPTIONS.find((item) => item.code === locale) ?? LOCALE_OPTIONS[0];
}

export function translate(
  locale: LocaleCode,
  key: TranslationKey,
  params?: Record<string, string | number>
): string {
  const dict = TRANSLATIONS[locale] ?? EN_MESSAGES;
  let template: string = dict[key] ?? EN_MESSAGES[key];
  if (!params) return template;
  for (const [paramKey, value] of Object.entries(params)) {
    template = template.replaceAll(`{${paramKey}}`, String(value));
  }
  return template;
}

export function getReplyLanguageDirective(
  locale: LocaleCode,
  mode: ReplyLanguageMode
): string | undefined {
  if (mode === 'follow_brief') return undefined;
  const option = getLocaleOption(locale);
  if (locale === 'en') {
    return 'Write your response in English.';
  }
  return `Write your response in ${option.nativeName} (${option.englishName}).`;
}
