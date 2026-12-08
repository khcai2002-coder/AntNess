import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Chrome,
  FileText,
  Link2,
  Plug,
  Plus,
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
import {
  MAX_ATTACHMENTS_PER_MESSAGE,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENT_MB,
  MAX_TEXT_READ_BYTES,
} from './chat/chatConstants';
import { ChatStepCard } from './chat/ChatStepCard';
import { ComposerDropZone } from './chat/ComposerDropZone';
import { ComposerModelPicker } from './chat/ComposerModelPicker';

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
  const [autoDispatchErrors, setAutoDispatchErrors] = useState<
    Record<string, string>
  >({});
  const attemptedAutoIdsRef = useRef<Set<string>>(new Set());
  const dragDepthRef = useRef(0);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const composerInputRef = useRef<HTMLTextAreaElement | null>(null);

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
        <div className="mb-3 rounded-lg border border-blue-400/40 bg-blue-500/10 px-3.5 py-2 text-xs text-blue-700">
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
              <p className="text-sm text-slate-600">{wt('chatEmptySubtitle')}</p>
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
            const prevUserMsg =
              idx > 0 && chat.messages[idx - 1]?.role === 'user'
                ? chat.messages[idx - 1]
                : undefined;
            const durationMs =
              msg.durationMs ??
              (prevUserMsg ? replyDurationsByUserMsgId[prevUserMsg.id] : undefined);
            const isLastMessage =
              chat.messages[chat.messages.length - 1]?.id === msg.id;

            return (
              <ChatStepCard
                key={msg.id}
                msg={msg}
                msgPlan={msgPlan}
                isLastMessage={isLastMessage}
                durationMs={durationMs}
                automationStatus={automationStatus}
                preferredChannel={preferredChannel}
                dispatchingMsgId={dispatchingMsgId}
                dispatchElapsedMs={dispatchElapsedMs}
                streamingPreview={streamingPreview}
                autoDispatchError={autoDispatchErrors[msg.id]}
                copiedMsgId={copiedMsgId}
                replyDraft={replyDrafts[msg.id] ?? ''}
                replyError={replyErrors[msg.id]}
                isSavedArtifact={Boolean(savedDeliverableIds[msg.id])}
                nextAutoRelayLabel={nextAutoRelayLabel}
                onOpenBridgeModal={onOpenBridgeModal}
                onCopyText={(id, text) => void handleCopyDispatch(id, text)}
                onRetryAutoDispatch={(id, prov, mod, prompt) =>
                  void runAutoDispatchForMessage(id, prov, mod, prompt)
                }
                onReplyDraftChange={(id, val) =>
                  setReplyDrafts((prev) => ({ ...prev, [id]: val }))
                }
                onCommitManualReply={handleCommitReply}
                onFocusComposer={() => composerInputRef.current?.focus()}
                onSaveDeliverable={
                  onSaveDeliverable
                    ? (id, title, content) => {
                        onSaveDeliverable(title, content);
                        setSavedDeliverableIds((prev) => ({
                          ...prev,
                          [id]: true,
                        }));
                      }
                    : undefined
                }
                onTriggerNextAutoRelay={onTriggerNextAutoRelay}
              />
            );
          })
        )}
      </div>

      {/* Fig 2 Bottom Multimodal Composer (Embedded Model Pill + Drag-Drop Zone) */}
      <div className="sticky bottom-3 z-20 mt-auto space-y-2">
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
                {skills
                  .filter((s) => s.enabled)
                  .map((skill) => {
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
                {connectors
                  .filter((c) => c.connected)
                  .map((conn) => {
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
              ? 'border-indigo-400 ring-2 ring-indigo-500/30'
              : 'border-slate-300'
          }`}
        >
          {(isDraggingOver || showDropZone) && (
            <ComposerDropZone
              isDraggingOver={isDraggingOver}
              onClose={() => setShowDropZone(false)}
              onBrowseFiles={() => fileInputRef.current?.click()}
              onBrowsePhotos={() => photoInputRef.current?.click()}
              onOpenLinkInput={() => {
                setShowDropZone(false);
                setShowLinkInput(true);
              }}
              onToggleContextDrawer={() => {
                setShowDropZone(false);
                setShowContextDrawer((prev) => !prev);
              }}
            />
          )}

          {uploadError && (
            <div
              role="alert"
              data-testid="chat-upload-error"
              className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs text-red-600"
            >
              <span>{uploadError}</span>
              <button
                type="button"
                onClick={() => setUploadError(null)}
                aria-label="Dismiss upload error"
                className="rounded p-0.5 text-red-500 hover:bg-red-500/15"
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
                <p role="alert" className="text-xs text-red-600 w-full">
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
                      ? 'bg-indigo-500/15 text-indigo-600'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {showDropZone ? (
                    <X className="h-4 w-4" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                </button>

                <ComposerModelPicker
                  currentPlan={currentPlan}
                  subscribedPlans={subscribedPlans}
                  plans={plans}
                  providerId={chat.providerId}
                  modelId={chat.modelId}
                  onChangeProviderModel={onChangeProviderModel}
                  projectAgents={projectAgents}
                  selectedProjectAgent={selectedProjectAgent}
                  onSelectProjectAgent={onSelectProjectAgent}
                />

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
                      ? 'border-indigo-400/50 bg-indigo-500/15 text-indigo-600'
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
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20'
                        : activeProviderRoute === 'browser_extension'
                          ? 'border-blue-500/30 bg-blue-500/10 text-blue-700 hover:bg-blue-500/20'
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
