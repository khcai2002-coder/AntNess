export type AllowedProvider = 'claude' | 'chatgpt' | 'gemini' | 'copilot' | 'ollama';

export const MODEL_ID_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,79}$/;
export const MAX_PROMPT_LENGTH = 120_000;

export const CLI_MODEL_ALIASES: Record<string, string> = {
  'Claude Sonnet 4.5': 'sonnet',
  'Claude Opus 4.1': 'opus',
  'Claude Haiku 3.5': 'haiku',
  'GPT-4o': 'gpt-4o',
  'o3-mini High': 'o3-mini',
  'Gemini Pro (Web / CLI)': 'gemini-2.5-pro',
  'Gemini Flash (Web / CLI)': 'gemini-2.5-flash',
};

const NON_FLAG_DISPLAY_MODELS = new Set([
  'GPT-4.1 / o3',
  'Copilot Workspace Agent',
]);

export function isAcceptedModelInput(modelId: string): boolean {
  const trimmed = modelId.trim();
  if (!trimmed) return true;
  if (trimmed in CLI_MODEL_ALIASES || NON_FLAG_DISPLAY_MODELS.has(trimmed)) {
    return true;
  }
  return MODEL_ID_REGEX.test(trimmed);
}

export function resolveCliModelFlag(
  providerId: AllowedProvider,
  modelId?: string
): string | undefined {
  if (!modelId) return undefined;
  const trimmed = modelId.trim();
  if (!trimmed) return undefined;
  if (trimmed in CLI_MODEL_ALIASES) {
    return CLI_MODEL_ALIASES[trimmed];
  }
  if (NON_FLAG_DISPLAY_MODELS.has(trimmed)) {
    return undefined;
  }
  if (!MODEL_ID_REGEX.test(trimmed)) {
    return undefined;
  }
  if (providerId === 'copilot') {
    return undefined;
  }
  return trimmed;
}

export const CLI_ADAPTERS: Record<
  AllowedProvider,
  { bin: string; buildArgs: (prompt: string, modelId?: string) => string[] }
> = {
  claude: {
    bin: 'claude',
    buildArgs: (prompt, modelId) => {
      const model = resolveCliModelFlag('claude', modelId);
      return model ? ['-p', '--model', model, '--', prompt] : ['-p', '--', prompt];
    },
  },
  chatgpt: {
    bin: 'codex',
    buildArgs: (prompt, modelId) => {
      const model = resolveCliModelFlag('chatgpt', modelId);
      return model
        ? ['exec', '--model', model, '--', prompt]
        : ['exec', '--', prompt];
    },
  },
  gemini: {
    bin: 'gemini',
    buildArgs: (prompt, modelId) => {
      const model = resolveCliModelFlag('gemini', modelId);
      return model ? ['-m', model, '-p', '--', prompt] : ['-p', '--', prompt];
    },
  },
  copilot: {
    bin: 'gh',
    buildArgs: (prompt) => ['copilot', 'explain', '--', prompt],
  },
  ollama: {
    bin: 'ollama',
    buildArgs: (prompt, modelId) => [
      'run',
      resolveCliModelFlag('ollama', modelId) ?? 'qwen2.5-coder:32b',
      '--',
      prompt,
    ],
  },
};

export function isAllowedBrowserOrigin(origin: string, expectedHost?: string): boolean {
  if (!origin) return false;
  if (
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) ||
    /^https:\/\/[a-z0-9-]+\.run\.app$/i.test(origin)
  ) {
    return true;
  }
  if (!expectedHost) return false;
  try {
    const parsed = new URL(origin);
    return parsed.host.toLowerCase() === expectedHost.toLowerCase();
  } catch {
    return false;
  }
}

export function validateTrustedApiRequest(input: {
  origin?: string;
  host?: string;
  clientHeader?: string;
  requireOrigin?: boolean;
}): { ok: true } | { ok: false; status: number; error: string } {
  if (input.clientHeader !== 'web-app') {
    return { ok: false, status: 403, error: 'Missing required client header.' };
  }
  const requireOrigin = input.requireOrigin ?? true;
  if (requireOrigin) {
    if (!input.origin || !isAllowedBrowserOrigin(input.origin, input.host)) {
      return { ok: false, status: 403, error: 'Untrusted request origin.' };
    }
  } else if (input.origin && !isAllowedBrowserOrigin(input.origin, input.host)) {
    return { ok: false, status: 403, error: 'Untrusted request origin.' };
  }
  return { ok: true };
}

export function validateCliExecRequest(input: {
  origin?: string;
  host?: string;
  clientHeader?: string;
  isProd: boolean;
  allowProdCliExec: boolean;
}): { ok: true } | { ok: false; status: number; error: string } {
  if (input.isProd && !input.allowProdCliExec) {
    return {
      ok: false,
      status: 403,
      error: 'Host CLI execution is disabled in production. Set ALLOW_HOST_CLI_EXEC=true to opt in.',
    };
  }
  return validateTrustedApiRequest({
    origin: input.origin,
    host: input.host,
    clientHeader: input.clientHeader,
    requireOrigin: true,
  });
}
