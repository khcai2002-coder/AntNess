export type ChatCardStage = 'trigger' | 'action' | 'request_you' | 'output';

const REQUEST_YOU_PATTERNS = [
  /[?？]\s*$/,
  /\b(please\s+(choose|confirm|select|reply|let\s+me\s+know|clarify|specify|provide|approve)|which\s+(option|one|approach)|would\s+you\s+like|do\s+you\s+want|waiting\s+for\s+your)\b/i,
  /(请选择|请确认|请提供|请告诉我|请回复|需要你|是否需要|你想选|哪一个方案|要不要)/,
];

export function classifyChatReplyStage(args: {
  content: string;
  awaitingReply?: boolean;
  isDispatching?: boolean;
  hasError?: boolean;
}): ChatCardStage {
  if (args.isDispatching) return 'action';
  if (args.awaitingReply || args.hasError) return 'request_you';

  const trimmed = args.content.trim();
  if (!trimmed) return 'output';

  // Inspect the tail of the message (last 4 non-empty lines) so embedded code blocks
  // containing '?' don't trigger false positives, while closing questions do.
  const lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const tail = lines.slice(-4).join(' ');

  if (REQUEST_YOU_PATTERNS.some((pattern) => pattern.test(tail))) {
    return 'request_you';
  }

  return 'output';
}

export function estimateTokenCount(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return Math.max(1, Math.ceil(trimmed.length / 4));
}

export function formatCardDurationSec(durationMs?: number): string {
  if (typeof durationMs !== 'number' || !Number.isFinite(durationMs) || durationMs < 0) {
    return '0.0 sec';
  }
  return `${(durationMs / 1000).toFixed(1)} sec`;
}

export function summarizePromptSnippet(text: string, maxLen = 140): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLen) return normalized;
  return `${normalized.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}
