export type ChatCardStage = 'trigger' | 'action' | 'request_you' | 'output';

const EXPLICIT_REQUEST_MARKER = /\[\[?\s*REQUEST_YOU\s*\]?\]/i;

const CLOSING_QUESTION_PATTERN = /[?？]["')\]】]*\s*$/;

const DIRECT_REQUEST_PATTERNS = [
  /\b(please\s+(choose|confirm|select|reply|let\s+me\s+know|clarify|specify|provide|approve)|let\s+me\s+know\s+(which|if|whether|what|how)|which\s+(option|one|approach)\s+(do\s+you|would\s+you)|would\s+you\s+like\s+me\s+to|waiting\s+for\s+your\s+(reply|input|confirmation|answer|decision))\b/i,
  /(请选择|请确认|请提供|请告诉我|请回复|请指示|等待你的(回复|确认|选择|回答)|需要你(确认|选择|提供|回复|决定))/,
];

const OPTION_LIST_ITEM_PATTERN = /^([-*•]|\d+[.)]|[A-Da-d][.)])\s+/;
const MARKDOWN_HEADING_PATTERN = /^#{1,6}\s+/;

function extractFinalSentence(line: string): string {
  const parts = line
    .split(/(?<=[。！!？?])\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : line.trim();
}

function isDirectQuestionOrPromptLine(line: string): boolean {
  if (!line || MARKDOWN_HEADING_PATTERN.test(line)) return false;
  const finalSentence = extractFinalSentence(line);
  if (CLOSING_QUESTION_PATTERN.test(finalSentence)) return true;
  return DIRECT_REQUEST_PATTERNS.some((pattern) => pattern.test(finalSentence));
}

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

  if (EXPLICIT_REQUEST_MARKER.test(trimmed)) {
    return 'request_you';
  }

  // Replies ending with a closed fenced code block are deliverables, not user prompts.
  if (/```\s*$/.test(trimmed)) {
    return 'output';
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) return 'output';

  const lastLine = lines[lines.length - 1];
  if (isDirectQuestionOrPromptLine(lastLine)) {
    return 'request_you';
  }

  // Also detect a prompt line followed by up to 5 short option bullets (e.g. "Which option?\n- A\n- B").
  let idx = lines.length - 1;
  let listCount = 0;
  while (
    idx >= 0 &&
    listCount < 5 &&
    lines[idx].length <= 120 &&
    OPTION_LIST_ITEM_PATTERN.test(lines[idx])
  ) {
    listCount += 1;
    idx -= 1;
  }
  if (listCount > 0 && idx >= 0 && isDirectQuestionOrPromptLine(lines[idx])) {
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
