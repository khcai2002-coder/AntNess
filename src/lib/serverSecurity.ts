export type AllowedProvider = 'claude' | 'chatgpt' | 'gemini' | 'copilot' | 'ollama';

export const MODEL_ID_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,79}$/;
export const MAX_PROMPT_LENGTH = 120_000;

export const CLI_ADAPTERS: Record<
  AllowedProvider,
  { bin: string; buildArgs: (prompt: string, modelId?: string) => string[] }
> = {
  claude: {
    bin: 'claude',
    buildArgs: (prompt) => ['-p', '--', prompt],
  },
  chatgpt: {
    bin: 'codex',
    buildArgs: (prompt) => ['exec', '--', prompt],
  },
  gemini: {
    bin: 'gemini',
    buildArgs: (prompt) => ['-p', '--', prompt],
  },
  copilot: {
    bin: 'gh',
    buildArgs: (prompt) => ['copilot', 'explain', '--', prompt],
  },
  ollama: {
    bin: 'ollama',
    buildArgs: (prompt, modelId) => [
      'run',
      modelId && MODEL_ID_REGEX.test(modelId) ? modelId : 'qwen2.5-coder:32b',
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
  if (input.clientHeader !== 'web-app') {
    return { ok: false, status: 403, error: 'Missing required client header.' };
  }
  if (!input.origin || !isAllowedBrowserOrigin(input.origin, input.host)) {
    return { ok: false, status: 403, error: 'Untrusted request origin.' };
  }
  return { ok: true };
}
