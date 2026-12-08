import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronDown,
  Chrome,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Link2,
  Loader2,
  MessageCircleQuestion,
  Pin,
  Play,
  Plug,
  Plus,
  SlidersHorizontal,
  Terminal,
  Upload,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import {
  dispatchAutomatedPrompt,
  resolveProviderChannel,
} from '../lib/automationBridge';
import {
  classifyChatReplyStage,
  estimateTokenCount,
  formatCardDurationSec,
  summarizePromptSnippet,
} from '../lib/chatCardMeta';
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
  onSubmitAssistantReply: (
    userMessageId: string,
    replyText: string,
    durationMs?: number
  ) => void;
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

const MAX_ATTACHMENT_MB = 10;
const MAX_ATTACHMENT_BYTES = MAX_ATTACHMENT_MB * 1024 * 1024;
const MAX_ATTACHMENTS_PER_MESSAGE = 10;
const MAX_TEXT_READ_BYTES = 24_000;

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
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkDraft, setLinkDraft] = useState('');
  const [linkError, setLinkError] = useState('');
  const [showContextDrawer, setShowContextDrawer] = useState(false);
  const [showDropZone, setShowDropZone] = useState(false);
  const [showModelPicker, setShowModelPicker] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [savedDeliverableIds, setSavedDeliverableIds] = useState<
    Record<string, boolean>
  >({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyErrors, setReplyErrors] = useState<Record<string, string>>({});
  const [dispatchingMsgId, setDispatchingMsgId] = useState<string | null>(null);
  const [dispatchElapsedMs, setDispatchElapsedMs] = useState<number>(0);
  const [replyDurationsByUserMsgId, setReplyDurationsByUserMsgId] = useState<
    Record<string, number>
  >({});
  const [streamingPreview, setStreamingPreview] = useState<string>('');
  const [autoDispatchErrors, setAutoDispatchErrors] = useState<Record<string, string>>({});
  const attemptedAutoIdsRef = useRef<Set<string>>(new Set());
  const dragDepthRef = useRef(0);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const composerInputRef = useRef<HTMLTextAreaElement | null>(null);
  const modelPickerRef = useRef<HTMLDivElement | null>(null);
  const modelTriggerRef = useRef<HTMLButtonElement | null>(null);
  const modelMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!showModelPicker) return;
    const focusTimer = window.requestAnimationFrame(() => {
      const selectedOption =
        modelMenuRef.current?.querySelector<HTMLButtonElement>(
          '[role="option"][aria-selected="true"]'
        ) ??
        modelMenuRef.current?.querySelector<HTMLButtonElement>('[role="option"]');
      selectedOption?.focus();
    });
    const handlePointerDown = (e: MouseEvent) => {
      if (
        modelPickerRef.current &&
        !modelPickerRef.current.contains(e.target as Node)
      ) {
        setShowModelPicker(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowModelPicker(false);
        modelTriggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(focusTimer);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showModelPicker]);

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

  const processIncomingFiles = (files: File[]) => {
    if (files.length === 0) return;
    let nextCount = attachments.length;
    let encounteredError: string | null = null;

    for (const file of files) {
      if (nextCount >= MAX_ATTACHMENTS_PER_MESSAGE) {
        encounteredError = wt('uploadMaxCountError', {
          max: MAX_ATTACHMENTS_PER_MESSAGE,
        });
        break;
      }

      if (file.size > MAX_ATTACHMENT_BYTES) {
        encounteredError = wt('uploadTooLargeError', {
          name: file.name || 'file',
          maxMb: MAX_ATTACHMENT_MB,
        });
        continue;
      }

      nextCount += 1;

      const isImage =
        file.type.startsWith('image/') ||
        /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(file.name);

      if (isImage) {
        const reader = new FileReader();
        reader.onload = () => {
          const rawPreviewUrl =
            typeof reader.result === 'string' ? reader.result : undefined;
          void (async () => {
            const previewUrl = rawPreviewUrl
              ? await compressImageDataUrl(rawPreviewUrl, file.type)
              : undefined;
            setAttachments((prev) =>
              prev.length >= MAX_ATTACHMENTS_PER_MESSAGE
                ? prev
                : [
                    ...prev,
                    {
                      id: createId('img'),
                      kind: 'image',
                      name: file.name || 'pasted-image.png',
                      mimeType: file.type,
                      sizeBytes: file.size,
                      previewUrl,
                    },
                  ]
            );
          })();
        };
        reader.readAsDataURL(file);
        continue;
      }

      const isTextLike =
        file.type.startsWith('text/') ||
        /\.(md|txt|json|csv|ts|tsx|js|jsx|py|sql|html|css|yml|yaml)$/i.test(
          file.name
        );

      if (isTextLike) {
        const reader = new FileReader();
        reader.onload = () => {
          setAttachments((prev) =>
            prev.length >= MAX_ATTACHMENTS_PER_MESSAGE
              ? prev
              : [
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
                ]
          );
        };
        reader.readAsText(file.slice(0, MAX_TEXT_READ_BYTES));
      } else {
        setAttachments((prev) =>
          prev.length >= MAX_ATTACHMENTS_PER_MESSAGE
            ? prev
            : [
                ...prev,
                {
                  id: createId('file'),
                  kind: 'file',
                  name: file.name,
                  mimeType: file.type,
                  sizeBytes: file.size,
                },
              ]
        );
      }
    }

    setUploadError(encounteredError);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    processIncomingFiles(files);
    setShowDropZone(false);
    e.target.value = '';
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    processIncomingFiles(files);
    setShowDropZone(false);
    e.target.value = '';
  };

  const handleDragEnter = (e: React.DragEvent) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsDraggingOver(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDraggingOver(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    if (!e.dataTransfer?.files?.length) {
      dragDepthRef.current = 0;
      setIsDraggingOver(false);
      return;
    }
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDraggingOver(false);
    setShowDropZone(false);
    processIncomingFiles(Array.from(e.dataTransfer.files));
  };

  const handleComposerPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(e.clipboardData?.files ?? []);
    if (files.length > 0) {
      e.preventDefault();
      processIncomingFiles(files);
    }
  };

  const handleAddLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (attachments.length >= MAX_ATTACHMENTS_PER_MESSAGE) {
      setLinkError(
        wt('uploadMaxCountError', { max: MAX_ATTACHMENTS_PER_MESSAGE })
      );
      return;
    }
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
    setUploadError(null);
    setShowLinkInput(false);
    setShowDropZone(false);
  };

  const removeAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
    setUploadError(null);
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
    setUploadError(null);
    setShowLinkInput(false);
    setShowDropZone(false);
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
    const userMsg = chat.messages.find((m) => m.id === msgId);
    const sentAtMs = userMsg ? Date.parse(userMsg.createdAt) : NaN;
    const rawElapsed = Number.isFinite(sentAtMs)
      ? Date.now() - sentAtMs
      : undefined;
    const durationMs =
      typeof rawElapsed === 'number' &&
      rawElapsed >= 0 &&
      rawElapsed <= 30 * 60 * 1000
        ? rawElapsed
        : undefined;
    onSubmitAssistantReply(msgId, draft, durationMs);
  };

  useEffect(() => {
    if (!dispatchingMsgId) {
      setDispatchElapsedMs(0);
      return;
    }
    const startedAt = Date.now();
    setDispatchElapsedMs(0);
    const timer = window.setInterval(() => {
      setDispatchElapsedMs(Date.now() - startedAt);
    }, 100);
    return () => window.clearInterval(timer);
  }, [dispatchingMsgId]);

  const runAutoDispatchForMessage = async (
    msgId: string,
    providerId: ProviderId,
    modelId: string,
    prompt: string
  ) => {
    const startedAt = Date.now();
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
    const elapsedMs = Date.now() - startedAt;
    setDispatchingMsgId((cur) => (cur === msgId ? null : cur));
    setStreamingPreview('');
    if (result.ok && result.output) {
      setReplyDurationsByUserMsgId((prev) => ({
        ...prev,
        [msgId]: elapsedMs,
      }));
      onSubmitAssistantReply(msgId, result.output, elapsedMs);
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
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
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

      {/* Messages Feed OR Empty Welcome State */}
      <div
        className={
          chat.messages.length > 0
            ? 'flex-1 rounded-2xl border border-slate-200/80 workflow-dots-light px-3.5 py-5 sm:px-5 space-y-6 mb-4'
            : 'flex-1 space-y-4 pb-6'
        }
      >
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
          chat.messages.map((msg, idx) => {
            const msgPlan =
              plans.find((p) => p.id === msg.providerId) ?? currentPlan;
            const msgTheme =
              PROVIDER_SHORT[msg.providerId] ?? PROVIDER_SHORT.claude;

            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="space-y-5">
                  <div className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl bg-slate-900 text-white px-4 py-3 space-y-2.5 shadow-xs">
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

                  {/* Fig 1 Step Card: Live Dispatching OR Request You Manual Backup */}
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
                        const liveTokens = estimateTokenCount(streamingPreview);
                        const channelLabel =
                          msgChannel === 'local_cli'
                            ? wt('autoRouteCli')
                            : wt('autoRouteExt');
                        return (
                          <article
                            data-testid="chat-auto-dispatching-card"
                            className="relative mt-3 rounded-xl border border-blue-200/90 bg-white px-4 pt-4 pb-3 shadow-xs space-y-3"
                          >
                            <span className="absolute -top-2.5 left-3.5 z-10 inline-flex items-center gap-1 rounded-full border border-blue-700 bg-blue-600 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-xs">
                              <Play className="h-2.5 w-2.5 fill-current" />
                              <span>{wt('cardBadgeAction')}</span>
                            </span>

                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-[10px] font-bold shrink-0 ${msgTheme.cls}`}
                                >
                                  {msgTheme.short}
                                </span>
                                <span className="text-sm font-semibold text-slate-900 truncate">
                                  {msg.agentName ?? msgPlan.name}
                                </span>
                              </div>
                              <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-blue-700">
                                <Loader2 className="h-3 w-3 animate-spin" />
                                <span>{channelLabel}</span>
                              </div>
                            </div>

                            <p className="text-xs text-slate-600">
                              {streamingPreview.trim()
                                ? wt('cardStatusStreaming', {
                                    plan: msg.agentName ?? msgPlan.name,
                                    channel: channelLabel,
                                  })
                                : wt('cardStatusRunning', {
                                    plan: msg.agentName ?? msgPlan.name,
                                    channel: channelLabel,
                                  })}
                            </p>

                            <div className="rounded-lg border border-slate-200/80 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                              {summarizePromptSnippet(msg.content)}
                            </div>

                            {streamingPreview.trim() && (
                              <div
                                data-testid="chat-streaming-preview"
                                className="rounded-lg border border-blue-100 bg-slate-50/50 px-3.5 py-2.5 text-slate-800 max-h-72 overflow-y-auto"
                              >
                                <MarkdownOutput content={streamingPreview} />
                              </div>
                            )}

                            <footer className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                              <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-700">
                                <span
                                  className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded text-[9px] font-bold ${msgTheme.cls}`}
                                >
                                  {msgTheme.short}
                                </span>
                                <span className="font-mono">{msg.modelId}</span>
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 tabular-nums">
                                <Clock className="h-3 w-3 text-slate-400" />
                                <span>{formatCardDurationSec(dispatchElapsedMs)}</span>
                              </span>
                              {liveTokens > 0 && (
                                <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 tabular-nums">
                                  {wt('cardTokensCount', { count: liveTokens })}
                                </span>
                              )}
                            </footer>
                          </article>
                        );
                      }

                      return (
                        <article
                          data-testid="chat-manual-backup-card"
                          className="relative mt-3 rounded-xl border border-amber-200/90 bg-white px-4 pt-4 pb-3 shadow-xs space-y-3"
                        >
                          <span className="absolute -top-2.5 left-3.5 z-10 inline-flex items-center gap-1 rounded-full border border-amber-700 bg-amber-600 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-xs">
                            <MessageCircleQuestion className="h-3 w-3" />
                            <span>{wt('cardBadgeRequestYou')}</span>
                          </span>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-[10px] font-bold shrink-0 ${msgTheme.cls}`}
                              >
                                {msgTheme.short}
                              </span>
                              <span className="text-sm font-semibold text-slate-900 truncate">
                                {msg.agentName ?? msgPlan.name}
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

                          <p className="text-xs text-slate-600">
                            {wt('cardStatusNeedsYouManual', { plan: msgPlan.name })}
                          </p>

                          {autoDispatchErrors[msg.id] && (
                            <div
                              role="alert"
                              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700"
                            >
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              <span>{autoDispatchErrors[msg.id]}</span>
                            </div>
                          )}

                          <div className="rounded-lg border border-slate-200/80 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                            {summarizePromptSnippet(msg.content)}
                          </div>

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

                          <footer className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-700">
                                <span
                                  className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded text-[9px] font-bold ${msgTheme.cls}`}
                                >
                                  {msgTheme.short}
                                </span>
                                <span className="font-mono">{msg.modelId}</span>
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 tabular-nums">
                                <Clock className="h-3 w-3 text-slate-400" />
                                <span>0.0 sec</span>
                              </span>
                            </div>
                            <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 font-medium text-rose-700">
                              <AlertTriangle className="h-3 w-3" />
                              <span>{wt('cardBadgeRequestYou')}</span>
                            </span>
                          </footer>
                        </article>
                      );
                    })()}
                </div>
              );
            }

            // Fig 1 Assistant Card: Output vs Request You
            const isLastMessage =
              chat.messages[chat.messages.length - 1]?.id === msg.id;
            const isSavedArtifact = Boolean(savedDeliverableIds[msg.id]);
            const stage = classifyChatReplyStage({ content: msg.content });
            const isRequestYou = stage === 'request_you';
            const prevUserMsg =
              idx > 0 && chat.messages[idx - 1]?.role === 'user'
                ? chat.messages[idx - 1]
                : undefined;
            const durationMs =
              msg.durationMs ??
              (prevUserMsg ? replyDurationsByUserMsgId[prevUserMsg.id] : undefined);
            const tokenEstimate = estimateTokenCount(msg.content);

            return (
              <article
                key={msg.id}
                data-testid="chat-assistant-card"
                data-card-stage={stage}
                className={`relative mt-3 rounded-xl border bg-white px-4 pt-4 pb-3 shadow-xs space-y-2.5 ${
                  isRequestYou
                    ? 'border-violet-200/90'
                    : 'border-slate-200'
                }`}
              >
                <span
                  data-testid="chat-card-stage-badge"
                  className={`absolute -top-2.5 left-3.5 z-10 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-xs ${
                    isRequestYou
                      ? 'border-violet-700 bg-violet-600'
                      : 'border-emerald-700 bg-emerald-600'
                  }`}
                >
                  {isRequestYou ? (
                    <MessageCircleQuestion className="h-3 w-3" />
                  ) : (
                    <CheckCircle2 className="h-3 w-3" />
                  )}
                  <span>
                    {isRequestYou
                      ? wt('cardBadgeRequestYou')
                      : wt('cardBadgeOutput')}
                  </span>
                </span>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-[10px] font-bold shrink-0 ${msgTheme.cls}`}
                    >
                      {msgTheme.short}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {msg.agentName
                          ? `${msg.agentName} · ${msgPlan.name}`
                          : msgPlan.name}
                      </div>
                      <div
                        className={`text-[11px] ${
                          isRequestYou ? 'text-violet-700 font-medium' : 'text-slate-500'
                        }`}
                      >
                        {isRequestYou
                          ? wt('cardStatusNeedsYouQuestion', { plan: msgPlan.name })
                          : wt('cardStatusCompleted', { plan: msgPlan.name })}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCopyDispatch(msg.id, msg.content)}
                    aria-label={wt('copyPromptOnly')}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                  >
                    {copiedMsgId === msg.id ? (
                      <Check className="h-3 w-3 text-emerald-600" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                  </button>
                </div>

                <div className="pt-0.5">
                  <MarkdownOutput content={msg.content} />
                </div>

                <footer className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-700">
                      <span
                        className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded text-[9px] font-bold ${msgTheme.cls}`}
                      >
                        {msgTheme.short}
                      </span>
                      <span className="font-mono">{msg.modelId}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 tabular-nums">
                      <Clock className="h-3 w-3 text-slate-400" />
                      <span>{formatCardDurationSec(durationMs)}</span>
                    </span>
                    <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 tabular-nums">
                      {wt('cardTokensCount', { count: tokenEstimate })}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {isRequestYou && (
                      <button
                        type="button"
                        data-testid="chat-answer-question-btn"
                        onClick={() => composerInputRef.current?.focus()}
                        className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-700 hover:bg-violet-100 whitespace-nowrap"
                      >
                        <MessageCircleQuestion className="h-3.5 w-3.5" />
                        <span>{wt('cardQuickReplyBtn')}</span>
                      </button>
                    )}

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
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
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
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
                        >
                          <Zap className="h-3.5 w-3.5" />
                          <span>{nextAutoRelayLabel}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                  </div>
                </footer>
              </article>
            );
          })
        )}
      </div>

      {/* Fig 2 Bottom Multimodal Composer (Embedded Model Pill + Drag-Drop Zone) */}
      <div className="sticky bottom-3 mt-auto space-y-2">
        {/* Skills & Connectors Popover Drawer */}
        {showContextDrawer && (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-md grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Wand2 className="h-3.5 w-3.5 text-blue-600" />
                  <span>{wt('navSkills')}</span>
                </div>
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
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
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Plug className="h-3.5 w-3.5 text-emerald-600" />
                  <span>{wt('navConnectors')}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowContextDrawer(false)}
                  aria-label="Close context drawer"
                  className="rounded p-0.5 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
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

        <div
          className={`rounded-2xl border bg-white shadow-sm overflow-visible transition-colors ${
            isDraggingOver
              ? 'border-indigo-400 ring-2 ring-indigo-200'
              : 'border-slate-300'
          }`}
        >
          {/* Fig 2 Dashed Drag-and-Drop & Browse Panel */}
          {(isDraggingOver || showDropZone) && (
            <div
              data-testid="chat-dropzone"
              className="mx-3 mt-3 rounded-xl border-2 border-dashed border-indigo-400/80 bg-gradient-to-b from-indigo-50/70 via-indigo-50/30 to-white px-4 py-5 text-center space-y-3 relative"
            >
              {!isDraggingOver && (
                <button
                  type="button"
                  onClick={() => setShowDropZone(false)}
                  aria-label="Close drop zone"
                  className="absolute top-2 right-2 rounded-full p-1 text-indigo-400 hover:bg-indigo-100 hover:text-indigo-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-indigo-700">
                  {wt('dropZoneTitle')}
                </p>
                <p className="text-xs text-indigo-500/90">
                  {wt('dropZoneSubtitle')}
                </p>
              </div>
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label={wt('attachFile')}
                  title={wt('attachFile')}
                  className="h-10 w-10 rounded-full bg-indigo-600 text-white hover:bg-indigo-700 shadow-xs inline-flex items-center justify-center transition-transform hover:scale-105"
                >
                  <Upload className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  aria-label={wt('attachPhoto')}
                  title={wt('attachPhoto')}
                  className="h-10 w-10 rounded-full bg-indigo-600 text-white hover:bg-indigo-700 shadow-xs inline-flex items-center justify-center transition-transform hover:scale-105"
                >
                  <ImageIcon className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowDropZone(false);
                    setShowLinkInput(true);
                  }}
                  aria-label={wt('attachLink')}
                  title={wt('attachLink')}
                  className="h-10 w-10 rounded-full bg-indigo-600 text-white hover:bg-indigo-700 shadow-xs inline-flex items-center justify-center transition-transform hover:scale-105"
                >
                  <Link2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowDropZone(false);
                    setShowContextDrawer((prev) => !prev);
                  }}
                  aria-label={wt('chatToggleContext')}
                  title={wt('chatToggleContext')}
                  className="h-10 w-10 rounded-full bg-indigo-600 text-white hover:bg-indigo-700 shadow-xs inline-flex items-center justify-center transition-transform hover:scale-105"
                >
                  <SlidersHorizontal className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {uploadError && (
            <div
              role="alert"
              data-testid="chat-upload-error"
              className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-700"
            >
              <span>{uploadError}</span>
              <button
                type="button"
                onClick={() => setUploadError(null)}
                aria-label="Dismiss upload error"
                className="rounded p-0.5 text-red-500 hover:bg-red-100 hover:text-red-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Fig 2 Top Inline Attachment Chips */}
          {attachments.length > 0 && (
            <div className="px-4 pt-3 flex flex-wrap gap-2">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700"
                >
                  {att.kind === 'image' && att.previewUrl ? (
                    <img
                      src={att.previewUrl}
                      alt={att.name}
                      referrerPolicy="no-referrer"
                      className="h-6 w-6 rounded object-cover"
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
                  className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap"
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

          {/* Message Input + Fig 2 Toolbar with Embedded Model Pill */}
          <form onSubmit={handleSend} className="p-3 space-y-2">
            <textarea
              ref={composerInputRef}
              rows={2}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onPaste={handleComposerPaste}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={customPlaceholder ?? wt('composerPlaceholderDrop')}
              aria-label={customPlaceholder ?? wt('composerPlaceholderDrop')}
              className="w-full resize-none bg-transparent px-1.5 py-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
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

                {/* + Toggle Dropzone / Browse Panel */}
                <button
                  type="button"
                  data-testid="composer-dropzone-toggle-btn"
                  onClick={() => setShowDropZone((prev) => !prev)}
                  aria-expanded={showDropZone}
                  aria-label={wt('dropZoneTitle')}
                  title={wt('dropZoneTitle')}
                  className={`h-7 w-7 rounded-full inline-flex items-center justify-center transition-colors ${
                    showDropZone
                      ? 'bg-indigo-100 text-indigo-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {showDropZone ? (
                    <X className="h-4 w-4" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                </button>

                {/* Fig 2 Unified Model / Agent Pill + Upward Popover */}
                <div ref={modelPickerRef} className="relative">
                  <button
                    ref={modelTriggerRef}
                    type="button"
                    data-testid="composer-model-pill"
                    aria-haspopup="listbox"
                    aria-expanded={showModelPicker}
                    onClick={() => setShowModelPicker((prev) => !prev)}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                        e.preventDefault();
                        setShowModelPicker(true);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50/90 hover:bg-slate-100/80 px-2.5 py-1 text-xs transition-colors max-w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  >
                    <span
                      className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold shrink-0 ${badge.cls}`}
                    >
                      {badge.short}
                    </span>

                    {projectAgents &&
                    projectAgents.length > 0 &&
                    selectedProjectAgent &&
                    onSelectProjectAgent ? (
                      <span
                        data-testid="project-chat-agent-select"
                        className="font-semibold text-slate-800 truncate max-w-[230px]"
                      >
                        {selectedProjectAgent.name}:{' '}
                        <span className="font-medium text-slate-600">
                          {selectedProjectAgent.modelId}
                        </span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 min-w-0">
                        <span className="font-semibold text-slate-900">
                          {currentPlan.planLabel.replace(/\s*Subscription$/i, '')}
                        </span>
                        <span className="text-slate-400 font-medium">:</span>
                        <span className="font-medium text-slate-700 truncate max-w-[165px]">
                          {currentPlan.availableModels.find((m) => m.id === chat.modelId)
                            ?.label ?? chat.modelId}
                        </span>
                      </span>
                    )}
                    <ChevronDown
                      className={`h-3 w-3 text-slate-400 shrink-0 transition-transform ${
                        showModelPicker ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {showModelPicker && (
                    <div
                      ref={modelMenuRef}
                      role="listbox"
                      aria-label={wt('chatModelLabel')}
                      data-testid="composer-model-menu"
                      onKeyDown={(e) => {
                        const options = Array.from(
                          modelMenuRef.current?.querySelectorAll<HTMLButtonElement>(
                            '[role="option"]'
                          ) ?? []
                        );
                        if (options.length === 0) return;
                        const activeIdx = options.indexOf(
                          document.activeElement as HTMLButtonElement
                        );
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          const next =
                            options[(activeIdx + 1) % options.length] ?? options[0];
                          next.focus();
                          next.scrollIntoView({ block: 'nearest' });
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          const prev =
                            options[
                              (activeIdx - 1 + options.length) % options.length
                            ] ?? options[options.length - 1];
                          prev.focus();
                          prev.scrollIntoView({ block: 'nearest' });
                        } else if (e.key === 'Home') {
                          e.preventDefault();
                          options[0].focus();
                          options[0].scrollIntoView({ block: 'nearest' });
                        } else if (e.key === 'End') {
                          e.preventDefault();
                          const last = options[options.length - 1];
                          last.focus();
                          last.scrollIntoView({ block: 'nearest' });
                        } else if (e.key === 'Tab') {
                          setShowModelPicker(false);
                        }
                      }}
                      className="absolute bottom-full left-0 mb-2 w-72 max-w-[calc(100vw-2rem)] max-h-[min(20rem,45vh)] overflow-y-auto rounded-xl border border-slate-200 bg-white text-slate-900 shadow-lg p-1.5 z-50 space-y-1"
                    >
                      {projectAgents &&
                      projectAgents.length > 0 &&
                      selectedProjectAgent &&
                      onSelectProjectAgent
                        ? projectAgents.map((agent) => {
                            const agentPlan = plans.find((p) => p.id === agent.providerId);
                            const agentBadge =
                              PROVIDER_SHORT[agent.providerId] ?? PROVIDER_SHORT.claude;
                            const isSelected = agent.id === selectedProjectAgent.id;
                            return (
                              <button
                                key={agent.id}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                onClick={() => {
                                  onSelectProjectAgent(agent.id);
                                  setShowModelPicker(false);
                                  modelTriggerRef.current?.focus();
                                }}
                                className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                                  isSelected
                                    ? 'bg-indigo-50 text-indigo-700 font-semibold'
                                    : 'text-slate-800 hover:bg-slate-50 focus:bg-slate-50'
                                }`}
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <span
                                    className={`inline-flex h-4 w-4 items-center justify-center rounded text-[9px] font-bold shrink-0 ${agentBadge.cls}`}
                                  >
                                    {agentBadge.short}
                                  </span>
                                  <span className="truncate">
                                    {agent.name} ·{' '}
                                    <span className="font-mono text-[11px] text-slate-500">
                                      {agentPlan?.name ?? agent.providerId} / {agent.modelId}
                                    </span>
                                    {!agent.enabled ? ` [${wt('mindmapPausedTag')}]` : ''}
                                  </span>
                                </span>
                                {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                              </button>
                            );
                          })
                        : subscribedPlans.map((plan) => {
                            const planBadge =
                              PROVIDER_SHORT[plan.id] ?? PROVIDER_SHORT.claude;
                            return (
                              <div key={plan.id} className="py-1">
                                <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                                  <span
                                    className={`inline-flex h-4 w-4 items-center justify-center rounded text-[9px] font-bold ${planBadge.cls}`}
                                  >
                                    {planBadge.short}
                                  </span>
                                  <span>
                                    {plan.planLabel.replace(/\s*Subscription$/i, '')}
                                  </span>
                                </div>
                                <div className="space-y-0.5 mt-0.5">
                                  {plan.availableModels.map((model) => {
                                    const isSelected =
                                      chat.providerId === plan.id &&
                                      chat.modelId === model.id;
                                    return (
                                      <button
                                        key={model.id}
                                        type="button"
                                        role="option"
                                        aria-selected={isSelected}
                                        onClick={() => {
                                          onChangeProviderModel(plan.id, model.id);
                                          setShowModelPicker(false);
                                          modelTriggerRef.current?.focus();
                                        }}
                                        className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                                          isSelected
                                            ? 'bg-indigo-50 text-indigo-700 font-semibold'
                                            : 'text-slate-800 hover:bg-slate-50 focus:bg-slate-50'
                                        }`}
                                      >
                                        <span className="truncate">{model.label}</span>
                                        {isSelected && (
                                          <Check className="h-3.5 w-3.5 shrink-0" />
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowContextDrawer((prev) => !prev)}
                  aria-expanded={showContextDrawer}
                  title={wt('chatContextActive', {
                    skills: activeSkills.length,
                    connectors: activeConnectors.length,
                  })}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    showContextDrawer
                      ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  <span>{activeSkills.length + activeConnectors.length}</span>
                </button>

                {onOpenBridgeModal && (
                  <button
                    type="button"
                    data-testid="chat-route-status-btn"
                    onClick={onOpenBridgeModal}
                    className={`hidden sm:inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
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
              </div>

              <button
                type="submit"
                data-testid="composer-send-btn"
                disabled={!inputText.trim() && attachments.length === 0}
                aria-label={wt('sendToAi')}
                title={wt('sendToAi')}
                className="h-8 w-8 rounded-full bg-indigo-600 text-white hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 inline-flex items-center justify-center transition-colors shrink-0"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
