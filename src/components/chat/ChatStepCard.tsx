import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Link2,
  Loader2,
  MessageCircleQuestion,
  Pin,
  Play,
  Zap,
} from 'lucide-react';
import { resolveProviderChannel } from '../../lib/automationBridge';
import {
  classifyChatReplyStage,
  estimateTokenCount,
  formatCardDurationSec,
  summarizePromptSnippet,
} from '../../lib/chatCardMeta';
import { useWorkspaceText } from '../../lib/workspaceI18n';
import type {
  AutomationChannel,
  AutomationStatusSnapshot,
  ChatMessage,
  ProviderId,
  SubscribedPlan,
} from '../../types/harness';
import { MarkdownOutput } from '../MarkdownOutput';
import { PROVIDER_SHORT } from './chatConstants';

interface ChatStepCardProps {
  msg: ChatMessage;
  msgPlan: SubscribedPlan;
  isLastMessage: boolean;
  durationMs?: number;
  automationStatus?: AutomationStatusSnapshot | null;
  preferredChannel: AutomationChannel;
  dispatchingMsgId: string | null;
  dispatchElapsedMs: number;
  streamingPreview: string;
  autoDispatchError?: string;
  copiedMsgId: string | null;
  replyDraft: string;
  replyError?: string;
  isSavedArtifact: boolean;
  nextAutoRelayLabel?: string;
  onOpenBridgeModal?: () => void;
  onCopyText: (msgId: string, text: string) => void;
  onRetryAutoDispatch: (
    msgId: string,
    providerId: ProviderId,
    modelId: string,
    prompt: string
  ) => void;
  onReplyDraftChange: (msgId: string, value: string) => void;
  onCommitManualReply: (msgId: string) => void;
  onFocusComposer: () => void;
  onSaveDeliverable?: (msgId: string, title: string, content: string) => void;
  onTriggerNextAutoRelay?: (content: string) => void;
}

export function ChatStepCard({
  msg,
  msgPlan,
  isLastMessage,
  durationMs,
  automationStatus,
  preferredChannel,
  dispatchingMsgId,
  dispatchElapsedMs,
  streamingPreview,
  autoDispatchError,
  copiedMsgId,
  replyDraft,
  replyError,
  isSavedArtifact,
  nextAutoRelayLabel,
  onOpenBridgeModal,
  onCopyText,
  onRetryAutoDispatch,
  onReplyDraftChange,
  onCommitManualReply,
  onFocusComposer,
  onSaveDeliverable,
  onTriggerNextAutoRelay,
}: ChatStepCardProps) {
  const wt = useWorkspaceText();
  const msgTheme = PROVIDER_SHORT[msg.providerId] ?? PROVIDER_SHORT.claude;

  if (msg.role === 'user') {
    const msgProvStatus = automationStatus?.providers[msg.providerId];
    const msgChannel = resolveProviderChannel({
      providerId: msg.providerId,
      preferred: preferredChannel,
      cliDetected: Boolean(msgProvStatus?.cliDetected),
      webTabReady: Boolean(msgProvStatus?.webTabReady),
    });
    const isDispatching = dispatchingMsgId === msg.id;

    return (
      <div className="space-y-5">
        <div className="flex justify-end">
          <div className="max-w-[85%] rounded-2xl bg-indigo-600 text-white px-4 py-3 space-y-2.5 shadow-xs">
            {msg.attachments.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {msg.attachments.map((att) => (
                  <div
                    key={att.id}
                    className="rounded-lg bg-black/20 border border-white/15 px-2.5 py-1.5 text-xs flex items-center gap-2"
                  >
                    {att.kind === 'image' && att.previewUrl ? (
                      <img
                        src={att.previewUrl}
                        alt={att.name}
                        referrerPolicy="no-referrer"
                        className="h-10 w-10 rounded object-cover"
                      />
                    ) : att.kind === 'link' ? (
                      <Link2 className="h-3.5 w-3.5 text-indigo-100 shrink-0" />
                    ) : (
                      <FileText className="h-3.5 w-3.5 text-indigo-100 shrink-0" />
                    )}
                    <span className="truncate max-w-[180px]">{att.name}</span>
                  </div>
                ))}
              </div>
            )}
            <p className="text-sm leading-relaxed whitespace-pre-wrap">
              {msg.content}
            </p>
          </div>
        </div>

        {msg.awaitingReply && msg.compiledPrompt && (
          isDispatching ? (
            <article
              data-testid="chat-auto-dispatching-card"
              className="relative isolate mt-3 rounded-xl border border-blue-400/50 bg-white px-4 pt-4 pb-3 shadow-xs space-y-3"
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
                <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-0.5 text-[11px] font-medium text-blue-600">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>
                    {msgChannel === 'local_cli'
                      ? wt('autoRouteCli')
                      : wt('autoRouteExt')}
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-600">
                {streamingPreview.trim()
                  ? wt('cardStatusStreaming', {
                      plan: msg.agentName ?? msgPlan.name,
                      channel:
                        msgChannel === 'local_cli'
                          ? wt('autoRouteCli')
                          : wt('autoRouteExt'),
                    })
                  : wt('cardStatusRunning', {
                      plan: msg.agentName ?? msgPlan.name,
                      channel:
                        msgChannel === 'local_cli'
                          ? wt('autoRouteCli')
                          : wt('autoRouteExt'),
                    })}
              </p>

              <div className="rounded-lg border border-slate-200/80 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                {summarizePromptSnippet(msg.content)}
              </div>

              {streamingPreview.trim() && (
                <div
                  data-testid="chat-streaming-preview"
                  className="rounded-lg border border-blue-400/30 bg-slate-50/50 px-3.5 py-2.5 text-slate-800 max-h-72 overflow-y-auto"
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
                {estimateTokenCount(streamingPreview) > 0 && (
                  <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 tabular-nums">
                    {wt('cardTokensCount', {
                      count: estimateTokenCount(streamingPreview),
                    })}
                  </span>
                )}
              </footer>
            </article>
          ) : (
            <article
              data-testid="chat-manual-backup-card"
              className="relative isolate mt-3 rounded-xl border border-amber-400/50 bg-white px-4 pt-4 pb-3 shadow-xs space-y-3"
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
                        onRetryAutoDispatch(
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
                      className="inline-flex items-center gap-1 rounded-md border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 text-xs font-medium text-blue-600 hover:bg-blue-500/20 whitespace-nowrap"
                    >
                      <Zap className="h-3 w-3" />
                      <span>{wt('autoSetupBridgeLink')}</span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => onCopyText(msg.id, msg.compiledPrompt!)}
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
                    onClick={() => onCopyText(msg.id, msg.compiledPrompt!)}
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

              {autoDispatchError && (
                <div
                  role="alert"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-600"
                >
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>{autoDispatchError}</span>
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
                  value={replyDraft}
                  onChange={(e) => onReplyDraftChange(msg.id, e.target.value)}
                  placeholder={wt('pasteReplyPlaceholder')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
                {replyError && (
                  <p role="alert" className="text-xs font-medium text-red-600">
                    {replyError}
                  </p>
                )}
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onCommitManualReply(msg.id)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 whitespace-nowrap"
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
                <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 font-medium text-rose-600">
                  <AlertTriangle className="h-3 w-3" />
                  <span>{wt('cardBadgeRequestYou')}</span>
                </span>
              </footer>
            </article>
          )
        )}
      </div>
    );
  }

  // Fig 1 Assistant Card: Output vs Request You
  const stage = classifyChatReplyStage({ content: msg.content });
  const isRequestYou = stage === 'request_you';
  const tokenEstimate = estimateTokenCount(msg.content);

  return (
    <article
      data-testid="chat-assistant-card"
      data-card-stage={stage}
      className={`relative isolate mt-3 rounded-xl border bg-white px-4 pt-4 pb-3 shadow-xs space-y-2.5 ${
        isRequestYou ? 'border-violet-400/50' : 'border-slate-200'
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
          {isRequestYou ? wt('cardBadgeRequestYou') : wt('cardBadgeOutput')}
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
              {msg.agentName ? `${msg.agentName} · ${msgPlan.name}` : msgPlan.name}
            </div>
            <div
              className={`text-[11px] ${
                isRequestYou ? 'text-violet-600 font-medium' : 'text-slate-500'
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
          onClick={() => onCopyText(msg.id, msg.content)}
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
              onClick={onFocusComposer}
              className="inline-flex items-center gap-1 rounded-lg border border-violet-500/30 bg-violet-500/10 px-2.5 py-1 text-xs font-medium text-violet-600 hover:bg-violet-500/20 whitespace-nowrap"
            >
              <MessageCircleQuestion className="h-3.5 w-3.5" />
              <span>{wt('cardQuickReplyBtn')}</span>
            </button>
          )}

          {onSaveDeliverable && (
            <button
              type="button"
              data-testid="save-deliverable-btn"
              onClick={() =>
                onSaveDeliverable(
                  msg.id,
                  `${msg.agentName ?? msgPlan.name} · Deliverable.md`,
                  msg.content
                )
              }
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                isSavedArtifact
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600'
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

          {isLastMessage && nextAutoRelayLabel && onTriggerNextAutoRelay && (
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
}
