import type { ProviderId } from '../../types/harness';

export const MAX_ATTACHMENT_MB = 10;
export const MAX_ATTACHMENT_BYTES = MAX_ATTACHMENT_MB * 1024 * 1024;
export const MAX_ATTACHMENTS_PER_MESSAGE = 10;
export const MAX_TEXT_READ_BYTES = 24_000;

export const PROVIDER_SHORT: Record<ProviderId, { short: string; cls: string }> = {
  claude: { short: 'C', cls: 'bg-amber-600 text-white' },
  chatgpt: { short: 'GP', cls: 'bg-emerald-600 text-white' },
  gemini: { short: 'G', cls: 'bg-blue-600 text-white' },
  perplexity: { short: 'Px', cls: 'bg-cyan-600 text-white' },
  copilot: { short: 'GH', cls: 'bg-slate-800 text-white' },
  ollama: { short: 'OL', cls: 'bg-zinc-700 text-white' },
};
