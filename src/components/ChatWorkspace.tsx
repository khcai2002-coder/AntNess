import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Chrome,
  Copy,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Link2,
  Loader2,
  Pin,
  Plug,
  Send,
  SlidersHorizontal,
  Terminal,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import {
  dispatchAutomatedPrompt,
  resolveProviderChannel,
} from '../lib/automationBridge';
import { createId } from '../lib/id';
import { compressImageDataUrl } from '../lib/persistence';
import { useLanguage } from '../lib/LanguageContext';
import { useWorkspaceText } from '../lib/workspaceI18n';
import {
  compileChatSubscriptionPrompt,
  normalizeLinkUrl,
} from '../lib/workspaceLogic';
import type {
  AutomationChannel,
  AutomationStatusSnapshot,
  ChatAttachment,
  ChatSession,
  HarnessAgent,
  ProviderId,
  SubscribedPlan,
  WorkspaceConnector,
  WorkspaceSkill,
} from '../types/harness';
import { MarkdownOutput } from './MarkdownOutput';

interface ChatWorkspaceProps {
  chat: ChatSession;
  plans: SubscribedPlan[];
  skills: WorkspaceSkill[];
  connectors: WorkspaceConnector[];
  onChangeProviderModel: (providerId: ProviderId, modelId: string) => void;
  onToggleChatSkill: (skillId: string) => void;
  onToggleChatConnector: (connectorId: string) => void;
  onSendMessage: (
    content: string,
    attachments: ChatAttachment[],
    compiledPrompt: string
  ) => void;
  onSubmitAssistantReply: (userMessageId: string, replyText: string) => void;
  embedded?: boolean;
  contextNotice?: string;
  customPlaceholder?: string;
  projectAgents?: HarnessAgent[];
  selectedAgentId?: string;
  onSelectProjectAgent?: (agentId: string) => void;
  automationStatus?: AutomationStatusSnapshot | null;
  preferredChannel?: AutomationChannel;
  onOpenBridgeModal?: () => void;
  nextAutoRelayLabel?: string;
  onTriggerNextAutoRelay?: (lastAssistantContent: string) => void;
  onSaveDeliverable?: (title: string, content: string) => void;
  compilePromptOverride?: (args: {
    message: string;
    attachments: ChatAttachment[];
    priorMessages: Array<{ role: 'user' | 'assistant'; content: string }>;
    activeSkills: WorkspaceSkill[];
    activeConnectors: WorkspaceConnector[];
    replyLanguageDirective?: string;
  }) => string;
}

const PROVIDER_SHORT: Record<ProviderId, { short: string; cls: string }> = {
  claude: { short: 'C', cls: 'bg-amber-600 text-white' },
  chatgpt: { short: 'GP', cls: 'bg-emerald-600 text-white' },
  gemini: { short: 'G', cls: 'bg-blue-600 text-white' },
  perplexity: { short: 'Px', cls: 'bg-cyan-600 text-white' },
  copilot: { short: 'GH', cls: 'bg-slate-800 text-white' },
  ollama: { short: 'OL', cls: 'bg-zinc-700 text-white' },
};

export function ChatWorkspace({
  chat,
  plans,
  skills,
  connectors,
  onChangeProviderModel,
  onToggleChatSkill,
  onToggleChatConnector,
  onSendMessage,
  onSubmitAssistantReply,
  embedded = false,
  contextNotice,
  customPlaceholder,
  projectAgents,
  selectedAgentId,
  onSelectProjectAgent,
  automationStatus,
  preferredChannel = 'auto',
  onOpenBridgeModal,
  nextAutoRelayLabel,
  onTriggerNextAutoRelay,
  onSaveDeliverable,
  compilePromptOverride,
}: ChatWorkspaceProps) {
  const { replyLanguageDirective } = useLanguage();
  const wt = useWorkspaceText();

  const [inputText, setInputText] = useState('');
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkDraft, setLinkDraft] = useState('');
  const [linkError, setLinkError] = useState('');
  const [showContextDrawer, setShowContextDrawer] = useState(false);

  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [savedDeliverableIds, setSavedDeliverableIds] = useState<
    Record<string, boolean>
  >({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyErrors, setReplyErrors] = useState<Record<string, string>>({});
  const [dispatchingMsgId, setDispatchingMsgId] = useState<string | null>(null);
  const [streamingPreview, setStreamingPreview] = useState<string>('');
  const [autoDispatchErrors, setAutoDispatchErrors] = useState<Record<string, string>>({});
  const attemptedAutoIdsRef = useRef<Set<string>>(new Set());

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const subscribedPlans = useMemo(() => {
    const active = plans.filter((p) => p.subscribed);
    return active.length > 0 ? active : plans;
  }, [plans]);

  const selectedProjectAgent = useMemo(() => {
    if (!projectAgents || projectAgents.length === 0) return null;
    return (
      projectAgents.find((a) => a.id === selectedAgentId) ??
      projectAgents.find((a) => a.enabled) ??
      projectAgents[0]
    );
  }, [projectAgents, selectedAgentId]);

  const currentPlan = useMemo(() => {
    const targetProviderId = selectedProjectAgent?.providerId ?? chat.providerId;
    return (
      plans.find((p) => p.id === targetProviderId) ??
      subscribedPlans[0] ??
      plans[0]
    );
  }, [plans, subscribedPlans, chat.providerId, selectedProjectAgent]);

  const activeSkills = useMemo(
    () =>
      skills.filter(
        (s) => s.enabled && chat.activeSkillIds.includes(s.id)
      ),
    [skills, chat.activeSkillIds]
  );

  const activeConnectors = useMemo(
    () =>
      connectors.filter(
        (c) => c.connected && chat.activeConnectorIds.includes(c.id)
      ),
    [connectors, chat.activeConnectorIds]
  );

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    for (const file of files) {
      const reader = new FileReader();
      reader.onload = () => {
        const rawPreviewUrl =
          typeof reader.result === 'string' ? reader.result : undefined;
        void (async () => {
          const previewUrl = rawPreviewUrl
            ? await compressImageDataUrl(rawPreviewUrl, file.type)
            : undefined;
          setAttachments((prev) => [
            ...prev,
            {
              id: createId('img'),
              kind: 'image',
              name: file.name,
              mimeType: file.type,
              sizeBytes: file.size,
              previewUrl,
            },
          ]);
        })();
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    for (const file of files) {
      const isTextLike =
        file.type.startsWith('text/') ||
        /\.(md|txt|json|csv|ts|tsx|js|jsx|py|sql|html|css|yml|yaml)$/i.test(
          file.name
        );

      if (isTextLike) {
        const reader = new FileReader();
        reader.onload = () => {
          setAttachments((prev) => [
            ...prev,
            {
              id: createId('file'),
              kind: 'file',
              name: file.name,
              mimeType: file.type,
              sizeBytes: file.size,
              textContent:
                typeof reader.result === 'string'
                  ? reader.result.slice(0, 6000)
                  : undefined,
            },
          ]);
        };
        reader.readAsText(file);
      } else {
        setAttachments((prev) => [
          ...prev,
          {
            id: createId('file'),
            kind: 'file',
            name: file.name,
            mimeType: file.type,
            sizeBytes: file.size,
          },
        ]);
      }
    }
    e.target.value = '';
  };

  const handleAddLink = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeLinkUrl(linkDraft);
    if (!normalized.valid) {
      setLinkError(wt('invalidLinkError'));
      return;
    }
    setAttachments((prev) => [
      ...prev,
      {
        id: createId('link'),
        kind: 'link',
        name: normalized.label,
        url: normalized.url,
      },
    ]);
    setLinkDraft('');
    setLinkError('');
    setShowLinkInput(false);
  };

  const removeAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  const handleSend = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed && attachments.length === 0) return;

    const effectiveContent =
      trimmed ||
      `Analyze attached items (${attachments.map((a) => a.name).join(', ')}).`;

    const promptArgs = {
      message: effectiveContent,
      attachments,
      priorMessages: chat.messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
      activeSkills,
      activeConnectors,
      replyLanguageDirective,
    };

    const compiledPrompt = compilePromptOverride
      ? compilePromptOverride(promptArgs)
      : compileChatSubscriptionPrompt(promptArgs);

    onSendMessage(effectiveContent, attachments, compiledPrompt);
    setInputText('');
    setAttachments([]);
    setShowLinkInput(false);
  };

  const handleCopyDispatch = async (msgId: string, promptText: string) => {
    try {
      await navigator.clipboard.writeText(promptText);
      setCopiedMsgId(msgId);
      setTimeout(() => setCopiedMsgId(null), 1800);
    } catch {
      setCopiedMsgId(null);
    }
  };

  const handleCommitReply = (msgId: string) => {
    const draft = (replyDrafts[msgId] ?? '').trim();
    if (!draft) {
      setReplyErrors((prev) => ({
        ...prev,
        [msgId]: wt('pasteReplyRequired'),
      }));
      return;
    }
    setReplyErrors((prev) => {
      const next = { ...prev };
      delete next[msgId];
      return next;
    });
    setReplyDrafts((prev) => {
      const next = { ...prev };
      delete next[msgId];
      return next;
    });
    onSubmitAssistantReply(msgId, draft);
  };

  const runAutoDispatchForMessage = async (
    msgId: string,
    providerId: ProviderId,
    modelId: string,
    prompt: string
  ) => {
    setDispatchingMsgId(msgId);
    setStreamingPreview('');
    setAutoDispatchErrors((prev) => {
      const next = { ...prev };
      delete next[msgId];
      return next;
    });
    const result = await dispatchAutomatedPrompt({
      providerId,
      modelId,
      prompt,
      status: automationStatus ?? null,
      preferredChannel,
      onStreamChunk: (accumulated) => {
        setStreamingPreview(accumulated);
      },
    });
    setDispatchingMsgId((cur) => (cur === msgId ? null : cur));
    setStreamingPreview('');
    if (result.ok && result.output) {
      onSubmitAssistantReply(msgId, result.output);
    } else if (result.error) {
      setAutoDispatchErrors((prev) => ({
        ...prev,
        [msgId]: result.error ?? 'Auto-dispatch failed.',
      }));
    }
  };

  // Automatically dispatch newly sent awaiting messages when Local CLI or Chrome Extension is connected
  useEffect(() => {
    if (!automationStatus) return;
    const latestAwaiting = [...chat.messages]
      .reverse()
      .find((m) => m.role === 'user' && m.awaitingReply && m.compiledPrompt);
    if (!latestAwaiting || attemptedAutoIdsRef.current.has(latestAwaiting.id)) {
      return;
    }
    const provStatus = automationStatus.providers[latestAwaiting.providerId];
    const resolved = resolveProviderChannel({
      providerId: latestAwaiting.providerId,
      preferred: preferredChannel,
      cliDetected: Boolean(provStatus?.cliDetected),
      webTabReady: Boolean(provStatus?.webTabReady),
    });
    if (resolved === 'manual_relay') return;

    attemptedAutoIdsRef.current.add(latestAwaiting.id);
    void runAutoDispatchForMessage(
      latestAwaiting.id,
      latestAwaiting.providerId,
      latestAwaiting.modelId,
      latestAwaiting.compiledPrompt!
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat.messages, automationStatus, preferredChannel]);

  const activeProviderRoute = useMemo(() => {
    const provStatus = automationStatus?.providers[currentPlan.id];
    return resolveProviderChannel({
      providerId: currentPlan.id,
      preferred: preferredChannel,
      cliDetected: Boolean(provStatus?.cliDetected),
      webTabReady: Boolean(provStatus?.webTabReady),
    });
  }, [automationStatus, currentPlan.id, preferredChannel]);

  const starters = [
    wt('chatStarter1'),
    wt('chatStarter2'),
    wt('chatStarter3'),
    wt('chatStarter4'),
  ];

  const badge = PROVIDER_SHORT[currentPlan.id] ?? PROVIDER_SHORT.claude;

  return (
    <div
      data-testid={embedded ? 'project-review-chat' : 'chat-workspace'}
      className={
        embedded
          ? 'flex flex-col p-3.5 bg-slate-50/40'
          : 'flex flex-col min-h-[calc(100vh-8.5rem)] max-w-4xl mx-auto'
      }
    >
      {contextNotice && (
        <div className="mb-3 rounded-lg border border-blue-200/80 bg-blue-50/60 px-3.5 py-2 text-xs text-blue-900">
          {contextNotice}
        </div>
      )}

      {/* Top Connected AI / Project Agent Picker & Context Strip */}
      <div
        className={`rounded-xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 ${
          embedded ? 'px-3 py-2 mb-3' : 'px-4 py-3 mb-4 gap-3'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span
            className={`inline-flex items-center justify-center rounded-lg text-xs font-bold shrink-0 ${
              embedded ? 'h-6 w-6 text-[11px]' : 'h-7 w-7'
            } ${badge.cls}`}
          >
            {badge.short}
          </span>

          {projectAgents && projectAgents.length > 0 && selectedProjectAgent && onSelectProjectAgent ? (
            <>
              <label htmlFor="project-chat-agent-select" className="sr-only">
                {wt('projectChatAgentLabel')}
              </label>
              <select
                id="project-chat-agent-select"
                data-testid="project-chat-agent-select"
                value={selectedProjectAgent.id}
                onChange={(e) => onSelectProjectAgent(e.target.value)}
                className={`rounded-md border border-slate-200 bg-slate-50 font-semibold text-slate-900 focus:border-blue-600 focus:outline-none min-w-0 ${
                  embedded
                    ? 'px-2 py-1 text-xs max-w-[260px]'
                    : 'px-2.5 py-1.5 text-sm max-w-full'
                }`}
              >
                {projectAgents.map((agent) => {
                  const agentPlan = plans.find((p) => p.id === agent.providerId);
                  return (
                    <option key={agent.id} value={agent.id}>
                      {agent.name} ({agentPlan?.name ?? agent.providerId} · {agent.modelId})
                      {!agent.enabled ? ` [${wt('mindmapPausedTag')}]` : ''}
                    </option>
                  );
                })}
              </select>

              <span className="hidden xl:inline-block rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-mono text-slate-600 truncate max-w-[140px]">
                {selectedProjectAgent.role}
              </span>
            </>
          ) : (
            <>
              <label htmlFor="chat-provider-select" className="sr-only">
                {wt('chatModelLabel')}
              </label>
              <select
                id="chat-provider-select"
                value={chat.providerId}
                onChange={(e) => {
                  const nextProvider = e.target.value as ProviderId;
                  const nextPlan = plans.find((p) => p.id === nextProvider);
                  onChangeProviderModel(
                    nextProvider,
                    nextPlan?.defaultModel ?? chat.modelId
                  );
                }}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {subscribedPlans.map((plan) => (
                  <option key={plan.id} value={plan.id}>
                    {plan.planLabel.replace(/\s*Subscription$/i, '')}
                  </option>
                ))}
              </select>

              <label htmlFor="chat-model-select" className="sr-only">
                Model
              </label>
              <select
                id="chat-model-select"
                value={chat.modelId}
                onChange={(e) => onChangeProviderModel(chat.providerId, e.target.value)}
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-700 focus:border-blue-600 focus:outline-none"
              >
                {currentPlan.availableModels.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.label}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenBridgeModal && (
            <button
              type="button"
              data-testid="chat-route-status-btn"
              onClick={onOpenBridgeModal}
              className={`inline-flex items-center gap-1 rounded-md border font-medium whitespace-nowrap transition-colors ${
                embedded ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
              } ${
                activeProviderRoute === 'local_cli'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100/70'
                  : activeProviderRoute === 'browser_extension'
                    ? 'border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100/70'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {activeProviderRoute === 'local_cli' ? (
                <Terminal className="h-3 w-3" />
              ) : activeProviderRoute === 'browser_extension' ? (
                <Chrome className="h-3 w-3" />
              ) : (
                <Zap className="h-3 w-3 text-slate-400" />
              )}
              <span>
                {activeProviderRoute === 'local_cli'
                  ? wt('autoRouteCli')
                  : activeProviderRoute === 'browser_extension'
                    ? wt('autoRouteExt')
                    : wt('autoRouteManual')}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowContextDrawer((prev) => !prev)}
            aria-expanded={showContextDrawer}
            className={`inline-flex items-center gap-1.5 rounded-md border font-medium transition-colors whitespace-nowrap shrink-0 ${
              embedded ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
            } ${
              showContextDrawer
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>
              {wt('chatContextActive', {
                skills: activeSkills.length,
                connectors: activeConnectors.length,
              })}
            </span>
          </button>
        </div>
      </div>

      {/* Expandable Chat Skills & Connectors Selector */}
      {showContextDrawer && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 mb-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-2">
              <Wand2 className="h-3.5 w-3.5 text-blue-600" />
              <span>{wt('navSkills')}</span>
            </div>
            <div className="space-y-1.5">
              {skills.filter((s) => s.enabled).map((skill) => {
                const checked = chat.activeSkillIds.includes(skill.id);
                return (
                  <label
                    key={skill.id}
                    className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleChatSkill(skill.id)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                    />
                    <span className="font-medium">{skill.name}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-2">
              <Plug className="h-3.5 w-3.5 text-emerald-600" />
              <span>{wt('navConnectors')}</span>
            </div>
            <div className="space-y-1.5">
              {connectors.filter((c) => c.connected).map((conn) => {
                const checked = chat.activeConnectorIds.includes(conn.id);
                return (
                  <label
                    key={conn.id}
                    className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleChatConnector(conn.id)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                    />
                    <span className="font-medium">{conn.name}</span>
                    {conn.endpointOrRepo && (
                      <span className="font-mono text-[11px] text-slate-400 truncate">
                        · {conn.endpointOrRepo}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Messages Feed OR Empty Welcome State */}
      <div className="flex-1 space-y-4 pb-6">
        {chat.messages.length === 0 ? (
          <div className="py-10 sm:py-16 text-center space-y-6">
            <div className="space-y-2 max-w-xl mx-auto">
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
                {wt('chatEmptyTitle')}
              </h1>
              <p className="text-sm text-slate-600">
                {wt('chatEmptySubtitle')}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-2xl mx-auto text-left">
              {starters.map((text, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setInputText(text)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 hover:border-slate-300 hover:bg-slate-50 transition-colors text-left"
                >
                  {text}
                </button>
              ))}
            </div>
          </div>
        ) : (
          chat.messages.map((msg) => {
            const msgPlan =
              plans.find((p) => p.id === msg.providerId) ?? currentPlan;
            const msgTheme =
              PROVIDER_SHORT[msg.providerId] ?? PROVIDER_SHORT.claude;

            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="space-y-3">
                  <div className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl bg-slate-900 text-white px-4 py-3 space-y-2.5">
                      {msg.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {msg.attachments.map((att) => (
                            <div
                              key={att.id}
                              className="rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-xs flex items-center gap-2"
                            >
                              {att.kind === 'image' && att.previewUrl ? (
                                <img
                                  src={att.previewUrl}
                                  alt={att.name}
                                  referrerPolicy="no-referrer"
                                  className="h-10 w-10 rounded object-cover"
                                />
                              ) : att.kind === 'link' ? (
                                <Link2 className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                              ) : (
                                <FileText className="h-3.5 w-3.5 text-slate-300 shrink-0" />
                              )}
                              <span className="truncate max-w-[180px]">
                                {att.name}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                      <p className="text-sm leading-relaxed whitespace-pre-wrap">
                        {msg.content}
                      </p>
                    </div>
                  </div>

                  {/* Automation-First Live Dispatch OR Inline Manual Backup Fallback */}
                  {msg.awaitingReply &&
                    msg.compiledPrompt &&
                    (() => {
                      const msgProvStatus =
                        automationStatus?.providers[msg.providerId];
                      const msgChannel = resolveProviderChannel({
                        providerId: msg.providerId,
                        preferred: preferredChannel,
                        cliDetected: Boolean(msgProvStatus?.cliDetected),
                        webTabReady: Boolean(msgProvStatus?.webTabReady),
                      });

                      if (dispatchingMsgId === msg.id) {
                        return (
                          <div
                            data-testid="chat-auto-dispatching-card"
                            className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 space-y-2.5 text-xs text-emerald-900"
                          >
                            <div className="flex items-center gap-3">
                              <span
                                className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-[10px] font-bold shrink-0 ${msgTheme.cls}`}
                              >
                                {msgTheme.short}
                              </span>
                              <Loader2 className="h-4 w-4 animate-spin text-emerald-600 shrink-0" />
                              <span className="font-medium">
                                {wt('autoDispatchingStatus', {
                                  plan: msg.agentName ?? msgPlan.name,
                                  channel:
                                    msgChannel === 'local_cli'
                                      ? wt('autoRouteCli')
                                      : wt('autoRouteExt'),
                                })}
                              </span>
                            </div>
                            {streamingPreview.trim() && (
                              <div
                                data-testid="chat-streaming-preview"
                                className="rounded-lg border border-emerald-200/80 bg-white px-3.5 py-2.5 text-slate-800 max-h-72 overflow-y-auto"
                              >
                                <MarkdownOutput content={streamingPreview} />
                              </div>
                            )}
                          </div>
                        );
                      }

                      return (
                        <div
                          data-testid="chat-manual-backup-card"
                          className="rounded-xl border border-amber-200/90 bg-white overflow-hidden"
                        >
                          <div className="px-4 py-2.5 bg-amber-50/70 border-b border-amber-200/70 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-900 min-w-0">
                              <span
                                className={`inline-flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold shrink-0 ${msgTheme.cls}`}
                              >
                                {msgTheme.short}
                              </span>
                              <span className="rounded bg-amber-100 border border-amber-300/80 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-900 whitespace-nowrap">
                                {wt('chatManualBackupBadge')}
                              </span>
                              <span className="truncate text-slate-700">
                                {msg.agentName ?? msgPlan.name} ·{' '}
                                <span className="font-mono text-[11px] text-slate-500">
                                  {msg.modelId}
                                </span>
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {msgChannel !== 'manual_relay' ? (
                                <button
                                  type="button"
                                  data-testid="auto-retry-dispatch-btn"
                                  onClick={() =>
                                    void runAutoDispatchForMessage(
                                      msg.id,
                                      msg.providerId,
                                      msg.modelId,
                                      msg.compiledPrompt!
                                    )
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700 whitespace-nowrap"
                                >
                                  <Zap className="h-3.5 w-3.5" />
                                  <span>{wt('autoRetryDispatchBtn')}</span>
                                </button>
                              ) : onOpenBridgeModal ? (
                                <button
                                  type="button"
                                  onClick={onOpenBridgeModal}
                                  className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100 whitespace-nowrap"
                                >
                                  <Zap className="h-3 w-3" />
                                  <span>{wt('autoSetupBridgeLink')}</span>
                                </button>
                              ) : null}

                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyDispatch(msg.id, msg.compiledPrompt!)
                                }
                                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                              >
                                {copiedMsgId === msg.id ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                                <span>{wt('copyPromptOnly')}</span>
                              </button>

                              <a
                                href={msgPlan.webAppUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() =>
                                  void handleCopyDispatch(
                                    msg.id,
                                    msg.compiledPrompt!
                                  )
                                }
                                className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
                              >
                                <span>
                                  {wt('copyAndOpenPlan', { plan: msgPlan.name })}
                                </span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </div>
                          </div>

                          <div className="p-3.5 space-y-2.5">
                            {autoDispatchErrors[msg.id] ? (
                              <div
                                role="alert"
                                className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
                              >
                                {autoDispatchErrors[msg.id]}
                              </div>
                            ) : (
                              <p className="text-xs text-slate-600">
                                {wt('chatManualBackupHint', {
                                  plan: msgPlan.name,
                                })}
                              </p>
                            )}

                            <details className="rounded-lg border border-slate-200 bg-slate-50/70">
                              <summary className="cursor-pointer select-none px-3 py-1.5 text-[11px] font-medium text-slate-600 hover:text-slate-900">
                                {wt('compiledDispatchTitle', {
                                  plan: msg.agentName ?? msgPlan.name,
                                  model: msg.modelId,
                                })}
                              </summary>
                              <pre className="px-3 pb-3 pt-1 text-xs font-mono text-slate-700 whitespace-pre-wrap max-h-36 overflow-y-auto border-t border-slate-200/70">
                                {msg.compiledPrompt}
                              </pre>
                            </details>

                            <div className="space-y-1.5">
                              <label
                                htmlFor={`chat-reply-${msg.id}`}
                                className="block text-xs font-medium text-slate-700"
                              >
                                {wt('pasteReplyLabel', { plan: msgPlan.name })}
                              </label>
                              <textarea
                                id={`chat-reply-${msg.id}`}
                                rows={2}
                                value={replyDrafts[msg.id] ?? ''}
                                onChange={(e) =>
                                  setReplyDrafts((prev) => ({
                                    ...prev,
                                    [msg.id]: e.target.value,
                                  }))
                                }
                                placeholder={wt('pasteReplyPlaceholder')}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                              />
                              {replyErrors[msg.id] && (
                                <p
                                  role="alert"
                                  className="text-xs font-medium text-red-700"
                                >
                                  {replyErrors[msg.id]}
                                </p>
                              )}
                              <div className="flex justify-end">
                                <button
                                  type="button"
                                  onClick={() => handleCommitReply(msg.id)}
                                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>{wt('saveReplyBtn')}</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                </div>
              );
            }

            // Assistant reply message
            const isLastMessage =
              chat.messages[chat.messages.length - 1]?.id === msg.id;
            const isSavedArtifact = Boolean(savedDeliverableIds[msg.id]);
            const showActionFooter =
              Boolean(onSaveDeliverable) ||
              (isLastMessage &&
                Boolean(nextAutoRelayLabel) &&
                Boolean(onTriggerNextAutoRelay));

            return (
              <div key={msg.id} className="flex items-start gap-3">
                <span
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold shrink-0 mt-0.5 ${msgTheme.cls}`}
                >
                  {msgTheme.short}
                </span>
                <div className="flex-1 min-w-0 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 space-y-2">
                  <div className="text-xs font-medium text-slate-500">
                    {msg.agentName ? `${msg.agentName} · ${msgPlan.name}` : msgPlan.name} ·{' '}
                    <span className="font-mono text-slate-600">{msg.modelId}</span>
                  </div>
                  <MarkdownOutput content={msg.content} />
                  {showActionFooter && (
                    <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2">
                      {onSaveDeliverable && (
                        <button
                          type="button"
                          data-testid="save-deliverable-btn"
                          onClick={() => {
                            onSaveDeliverable(
                              `${msg.agentName ?? msgPlan.name} · Deliverable.md`,
                              msg.content
                            );
                            setSavedDeliverableIds((prev) => ({
                              ...prev,
                              [msg.id]: true,
                            }));
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            isSavedArtifact
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                          }`}
                        >
                          {isSavedArtifact ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Pin className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {isSavedArtifact
                              ? wt('chatSavedDeliverableBtn')
                              : wt('chatSaveDeliverableBtn')}
                          </span>
                        </button>
                      )}
                      {isLastMessage &&
                        nextAutoRelayLabel &&
                        onTriggerNextAutoRelay && (
                          <button
                            type="button"
                            data-testid="auto-relay-next-ai-btn"
                            onClick={() => onTriggerNextAutoRelay(msg.content)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
                          >
                            <Zap className="h-3.5 w-3.5" />
                            <span>{nextAutoRelayLabel}</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Bottom Multimodal Chat Composer (Photo, File, Link, Send) */}
      <div className="sticky bottom-3 mt-auto">
        <div className="rounded-2xl border border-slate-300 bg-white shadow-sm overflow-hidden">
          {/* Attachment Previews */}
          {attachments.length > 0 && (
            <div className="px-4 pt-3 flex flex-wrap gap-2">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700"
                >
                  {att.kind === 'image' && att.previewUrl ? (
                    <img
                      src={att.previewUrl}
                      alt={att.name}
                      referrerPolicy="no-referrer"
                      className="h-8 w-8 rounded object-cover"
                    />
                  ) : att.kind === 'link' ? (
                    <Link2 className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                  ) : (
                    <FileText className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                  )}
                  <span className="truncate max-w-[180px] font-medium">
                    {att.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeAttachment(att.id)}
                    aria-label={`Remove ${att.name}`}
                    className="rounded p-0.5 text-slate-400 hover:text-red-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Inline Link Input Popover */}
          {showLinkInput && (
            <form
              onSubmit={handleAddLink}
              className="px-4 pt-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
            >
              <input
                type="text"
                value={linkDraft}
                onChange={(e) => {
                  setLinkDraft(e.target.value);
                  if (linkError) setLinkError('');
                }}
                placeholder={wt('addLinkPlaceholder')}
                aria-label={wt('attachLink')}
                className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              <div className="flex items-center gap-1.5">
                <button
                  type="submit"
                  className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
                >
                  {wt('addLinkBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowLinkInput(false);
                    setLinkError('');
                  }}
                  aria-label="Close link input"
                  className="rounded-md border border-slate-200 px-2 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              {linkError && (
                <p role="alert" className="text-xs text-red-700 w-full">
                  {linkError}
                </p>
              )}
            </form>
          )}

          {/* Message Input */}
          <form onSubmit={handleSend} className="p-3 space-y-2.5">
            <textarea
              rows={2}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={customPlaceholder ?? wt('chatPlaceholder')}
              aria-label={customPlaceholder ?? wt('chatPlaceholder')}
              className="w-full resize-none bg-transparent px-1.5 py-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
              {/* Attachment Triggers: Photo, File, Link */}
              <div className="flex items-center gap-1">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  onChange={handleFileUpload}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  <span>{wt('attachPhoto')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>{wt('attachFile')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowLinkInput((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                    showLinkInput
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span>{wt('attachLink')}</span>
                </button>
              </div>

              <button
                type="submit"
                disabled={!inputText.trim() && attachments.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-40 whitespace-nowrap"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{wt('sendToAi')}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
