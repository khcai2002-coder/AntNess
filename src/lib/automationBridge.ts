import { LOCAL_BRIDGE_URL } from './harnessEngine';
import { createId } from './id';
import type {
  AutomationChannel,
  AutomationStatusSnapshot,
  ProviderAutomationStatus,
  ProviderId,
  ResolvedAutomationChannel,
} from '../types/harness';

export const EXTENSION_CHANNEL = 'tandem-harness-ext-v1';

export const PROVIDER_AUTOMATION_META: Record<
  ProviderId,
  { cliBinary: string; webHost: string; webAppUrl: string; supportsExtension: boolean }
> = {
  claude: {
    cliBinary: 'claude',
    webHost: 'claude.ai',
    webAppUrl: 'https://claude.ai/new',
    supportsExtension: true,
  },
  chatgpt: {
    cliBinary: 'codex',
    webHost: 'chatgpt.com',
    webAppUrl: 'https://chatgpt.com/',
    supportsExtension: true,
  },
  gemini: {
    cliBinary: 'gemini',
    webHost: 'gemini.google.com',
    webAppUrl: 'https://gemini.google.com/app',
    supportsExtension: true,
  },
  perplexity: {
    cliBinary: '',
    webHost: 'www.perplexity.ai',
    webAppUrl: 'https://www.perplexity.ai/',
    supportsExtension: true,
  },
  copilot: {
    cliBinary: 'gh',
    webHost: 'github.com',
    webAppUrl: 'https://github.com/copilot',
    supportsExtension: false,
  },
  ollama: {
    cliBinary: 'ollama',
    webHost: '127.0.0.1',
    webAppUrl: 'http://127.0.0.1:11434',
    supportsExtension: false,
  },
};

const ALL_PROVIDERS: ProviderId[] = [
  'claude',
  'chatgpt',
  'gemini',
  'perplexity',
  'copilot',
  'ollama',
];

/**
 * Resolve which automation channel should execute a prompt for a given provider.
 */
export function resolveProviderChannel(args: {
  providerId: ProviderId;
  preferred: AutomationChannel;
  cliDetected: boolean;
  webTabReady: boolean;
}): ResolvedAutomationChannel {
  const { preferred, cliDetected, webTabReady } = args;
  if (preferred === 'manual_relay') return 'manual_relay';
  if (preferred === 'local_cli') {
    return cliDetected ? 'local_cli' : 'manual_relay';
  }
  if (preferred === 'browser_extension') {
    return webTabReady ? 'browser_extension' : 'manual_relay';
  }
  // 'auto': prefer Local CLI first (fastest, most stable), then Browser Extension, then manual relay
  if (cliDetected) return 'local_cli';
  if (webTabReady) return 'browser_extension';
  return 'manual_relay';
}

/**
 * Pure helper to merge host-server CLI status, standalone daemon CLI status,
 * and Chrome Extension tab detection into a single canonical snapshot.
 */
export function buildAutomationStatusSnapshot(input: {
  checkedAt: string;
  preferredChannel?: AutomationChannel;
  localServerCliReachable: boolean;
  serverDetectedClis?: Partial<Record<ProviderId, boolean>>;
  localDaemonReachable: boolean;
  daemonDetectedClis?: Partial<Record<ProviderId, boolean>>;
  extensionInstalled: boolean;
  extensionVersion?: string;
  detectedWebTabs?: Partial<Record<ProviderId, boolean>>;
}): AutomationStatusSnapshot {
  const preferred = input.preferredChannel ?? 'auto';
  const detectedClis: Partial<Record<ProviderId, boolean>> = {};
  const detectedWebTabs: Partial<Record<ProviderId, boolean>> = {};
  const providers: Partial<Record<ProviderId, ProviderAutomationStatus>> = {};

  for (const pid of ALL_PROVIDERS) {
    const cliDetected = Boolean(
      (input.localServerCliReachable && input.serverDetectedClis?.[pid]) ||
        (input.localDaemonReachable && input.daemonDetectedClis?.[pid])
    );
    const webTabReady = Boolean(
      input.extensionInstalled && input.detectedWebTabs?.[pid]
    );
    detectedClis[pid] = cliDetected;
    detectedWebTabs[pid] = webTabReady;

    const meta = PROVIDER_AUTOMATION_META[pid];
    providers[pid] = {
      providerId: pid,
      cliBinary: meta.cliBinary,
      cliDetected,
      webTabReady,
      webTabUrl: meta.webAppUrl,
      activeChannel: resolveProviderChannel({
        providerId: pid,
        preferred,
        cliDetected,
        webTabReady,
      }),
    };
  }

  return {
    checkedAt: input.checkedAt,
    localServerCliReachable: input.localServerCliReachable,
    localDaemonReachable: input.localDaemonReachable,
    extensionInstalled: input.extensionInstalled,
    extensionVersion: input.extensionVersion,
    detectedClis,
    detectedWebTabs,
    providers,
  };
}

/**
 * Ping the Tandem Chrome Extension via same-window postMessage handshake.
 */
export function pingBrowserExtension(timeoutMs = 700): Promise<{
  installed: boolean;
  version?: string;
  detectedWebTabs: Partial<Record<ProviderId, boolean>>;
}> {
  if (typeof window === 'undefined') {
    return Promise.resolve({ installed: false, detectedWebTabs: {} });
  }
  return new Promise((resolve) => {
    const requestId = createId('ping');
    let settled = false;

    const handleMessage = (event: MessageEvent) => {
      if (event.source !== window) return;
      const data = event.data as Record<string, unknown> | null;
      if (
        !data ||
        data.channel !== EXTENSION_CHANNEL ||
        data.type !== 'TANDEM_EXT_PONG' ||
        data.requestId !== requestId
      ) {
        return;
      }
      settled = true;
      window.removeEventListener('message', handleMessage);
      clearTimeout(timer);
      resolve({
        installed: true,
        version: typeof data.version === 'string' ? data.version : '1.0.0',
        detectedWebTabs:
          (data.detectedWebTabs as Partial<Record<ProviderId, boolean>>) ?? {},
      });
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      window.removeEventListener('message', handleMessage);
      resolve({ installed: false, detectedWebTabs: {} });
    }, timeoutMs);

    window.addEventListener('message', handleMessage);
    window.postMessage(
      {
        channel: EXTENSION_CHANNEL,
        type: 'TANDEM_EXT_PING',
        requestId,
      },
      window.location.origin
    );
  });
}

/**
 * Auto-detect all live automation transports in parallel:
 * 1) Built-in host server `/api/automation/status` (works automatically when run locally)
 * 2) Standalone Local CLI daemon `http://127.0.0.1:4177/health`
 * 3) Installed Chrome Extension via `postMessage` handshake
 */
export async function detectAutomationStatus(
  preferredChannel: AutomationChannel = 'auto',
  options?: { includeLocalDaemon?: boolean }
): Promise<AutomationStatusSnapshot> {
  const checkedAt = new Date().toISOString();
  const shouldCheckDaemon =
    options?.includeLocalDaemon ?? preferredChannel === 'local_cli';

  const checkHostServer = async (): Promise<{
    reachable: boolean;
    detectedClis: Partial<Record<ProviderId, boolean>>;
  }> => {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1600);
      const res = await fetch('/api/automation/status', {
        signal: controller.signal,
        headers: { 'X-Tandem-Client': 'web-app' },
      });
      clearTimeout(timeout);
      if (!res.ok) return { reachable: false, detectedClis: {} };
      const data = (await res.json()) as {
        ok?: boolean;
        detectedClis?: Partial<Record<ProviderId, boolean>>;
      };
      return {
        reachable: Boolean(data.ok),
        detectedClis: data.detectedClis ?? {},
      };
    } catch {
      return { reachable: false, detectedClis: {} };
    }
  };

  const checkLocalDaemon = async (): Promise<{
    reachable: boolean;
    detectedClis: Partial<Record<ProviderId, boolean>>;
  }> => {
    if (!shouldCheckDaemon) {
      return { reachable: false, detectedClis: {} };
    }
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1400);
      const res = await fetch(`${LOCAL_BRIDGE_URL}/health`, {
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!res.ok) return { reachable: false, detectedClis: {} };
      const data = (await res.json()) as {
        ok?: boolean;
        detectedClis?: Partial<Record<ProviderId, boolean>>;
      };
      return {
        reachable: Boolean(data.ok ?? true),
        detectedClis: data.detectedClis ?? {},
      };
    } catch {
      return { reachable: false, detectedClis: {} };
    }
  };

  const [hostRes, daemonRes, extRes] = await Promise.all([
    checkHostServer(),
    checkLocalDaemon(),
    pingBrowserExtension(650),
  ]);

  return buildAutomationStatusSnapshot({
    checkedAt,
    preferredChannel,
    localServerCliReachable: hostRes.reachable,
    serverDetectedClis: hostRes.detectedClis,
    localDaemonReachable: daemonRes.reachable,
    daemonDetectedClis: daemonRes.detectedClis,
    extensionInstalled: extRes.installed,
    extensionVersion: extRes.version,
    detectedWebTabs: extRes.detectedWebTabs,
  });
}

export interface AutoDispatchResult {
  ok: boolean;
  channel: ResolvedAutomationChannel;
  output?: string;
  durationMs?: number;
  error?: string;
}

/**
 * Dispatch a prompt automatically via the Chrome Extension into the open AI web tab.
 */
export function dispatchViaBrowserExtension(args: {
  providerId: ProviderId;
  prompt: string;
  timeoutMs?: number;
}): Promise<AutoDispatchResult> {
  if (typeof window === 'undefined') {
    return Promise.resolve({
      ok: false,
      channel: 'browser_extension',
      error: 'Browser window unavailable.',
    });
  }
  const timeoutMs = args.timeoutMs ?? 120000;
  const startedAt = Date.now();
  return new Promise((resolve) => {
    const requestId = createId('disp');
    let settled = false;

    const handleMessage = (event: MessageEvent) => {
      if (event.source !== window) return;
      const data = event.data as Record<string, unknown> | null;
      if (
        !data ||
        data.channel !== EXTENSION_CHANNEL ||
        data.type !== 'TANDEM_EXT_RESULT' ||
        data.requestId !== requestId
      ) {
        return;
      }
      settled = true;
      window.removeEventListener('message', handleMessage);
      clearTimeout(timer);
      if (data.ok && typeof data.output === 'string') {
        resolve({
          ok: true,
          channel: 'browser_extension',
          output: data.output,
          durationMs: Date.now() - startedAt,
        });
      } else {
        resolve({
          ok: false,
          channel: 'browser_extension',
          error:
            typeof data.error === 'string'
              ? data.error
              : 'Extension failed to read AI response from tab.',
        });
      }
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      window.removeEventListener('message', handleMessage);
      resolve({
        ok: false,
        channel: 'browser_extension',
        error: 'Timed out waiting for Chrome Extension response.',
      });
    }, timeoutMs);

    window.addEventListener('message', handleMessage);
    window.postMessage(
      {
        channel: EXTENSION_CHANNEL,
        type: 'TANDEM_EXT_DISPATCH',
        requestId,
        providerId: args.providerId,
        prompt: args.prompt,
      },
      window.location.origin
    );
  });
}

export interface ParsedSseEvent {
  event: string;
  data: Record<string, unknown>;
}

/**
 * Parses buffered SSE text into complete events and returns remaining unparsed buffer.
 */
export function parseSseEventStreamChunk(buffer: string): {
  events: ParsedSseEvent[];
  rest: string;
} {
  const normalized = buffer.replace(/\r\n/g, '\n');
  const blocks = normalized.split('\n\n');
  const rest = blocks.pop() ?? '';
  const events: ParsedSseEvent[] = [];

  for (const block of blocks) {
    if (!block.trim()) continue;
    let eventName = 'message';
    const dataLines: string[] = [];
    for (const line of block.split('\n')) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length === 0) continue;
    try {
      const parsed = JSON.parse(dataLines.join('\n')) as Record<string, unknown>;
      events.push({ event: eventName, data: parsed });
    } catch {
      // Ignore malformed JSON fragment
    }
  }
  return { events, rest };
}

/**
 * Automatically send a single prompt to the target AI using the best available automated transport
 * (Local CLI via host SSE stream, local daemon, or Chrome Extension auto-fill).
 */
export async function dispatchAutomatedPrompt(args: {
  providerId: ProviderId;
  modelId: string;
  prompt: string;
  status: AutomationStatusSnapshot | null;
  preferredChannel: AutomationChannel;
  onStreamChunk?: (accumulatedText: string) => void;
}): Promise<AutoDispatchResult> {
  const { providerId, modelId, prompt, status, preferredChannel, onStreamChunk } = args;
  const providerStatus = status?.providers[providerId];
  const channel = resolveProviderChannel({
    providerId,
    preferred: preferredChannel,
    cliDetected: Boolean(providerStatus?.cliDetected),
    webTabReady: Boolean(providerStatus?.webTabReady),
  });

  if (channel === 'manual_relay') {
    return {
      ok: false,
      channel: 'manual_relay',
      error: 'No automated CLI or browser extension connected for this AI.',
    };
  }

  if (channel === 'local_cli') {
    const useDaemon =
      Boolean(status?.localDaemonReachable && status.detectedClis[providerId]);

    // Try SSE streaming on host server when a stream callback is provided
    if (!useDaemon && onStreamChunk) {
      try {
        const streamRes = await fetch('/api/automation/cli-stream', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Tandem-Client': 'web-app',
          },
          body: JSON.stringify({ providerId, modelId, prompt }),
        });

        const ctype = streamRes.headers.get('content-type') || '';
        if (streamRes.ok && streamRes.body && ctype.includes('text/event-stream')) {
          const reader = streamRes.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          let accumulated = '';
          let doneOutput = '';
          let doneDuration: number | undefined;
          let streamError: string | undefined;

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const parsed = parseSseEventStreamChunk(buffer);
            buffer = parsed.rest;
            for (const evt of parsed.events) {
              if (evt.event === 'chunk' && typeof evt.data.text === 'string') {
                accumulated += evt.data.text;
                onStreamChunk(accumulated);
              } else if (evt.event === 'done' && typeof evt.data.output === 'string') {
                doneOutput = evt.data.output;
                doneDuration =
                  typeof evt.data.durationMs === 'number' ? evt.data.durationMs : undefined;
              } else if (evt.event === 'error' && typeof evt.data.error === 'string') {
                streamError = evt.data.error;
              }
            }
          }

          if (streamError) {
            return { ok: false, channel: 'local_cli', error: streamError };
          }
          const finalOut = (doneOutput || accumulated).trim();
          if (finalOut) {
            return {
              ok: true,
              channel: 'local_cli',
              output: finalOut,
              durationMs: doneDuration,
            };
          }
          return {
            ok: false,
            channel: 'local_cli',
            error: 'Local CLI stream ended with empty output.',
          };
        }
        // If server returned JSON error (400/403/404), surface it directly unless 404 on endpoint itself
        if (!streamRes.ok && streamRes.status !== 404) {
          const errData = (await streamRes.json().catch(() => ({}))) as { error?: string };
          return {
            ok: false,
            channel: 'local_cli',
            error: errData.error ?? 'Local CLI stream failed.',
          };
        }
      } catch {
        // Fall back to standard single-shot /api/automation/cli-exec
      }
    }

    const endpoint = useDaemon
      ? `${LOCAL_BRIDGE_URL}/chat`
      : '/api/automation/cli-exec';

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Tandem-Client': 'web-app',
        },
        body: JSON.stringify({ providerId, modelId, prompt }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        output?: string;
        durationMs?: number;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.output) {
        return {
          ok: false,
          channel: 'local_cli',
          error: data.error ?? 'Local CLI execution returned an error.',
        };
      }
      return {
        ok: true,
        channel: 'local_cli',
        output: data.output,
        durationMs: data.durationMs,
      };
    } catch (err) {
      return {
        ok: false,
        channel: 'local_cli',
        error: err instanceof Error ? err.message : 'Failed to reach Local CLI Bridge.',
      };
    }
  }

  return dispatchViaBrowserExtension({ providerId, prompt });
}

export interface ExtensionFileEntry {
  filename: string;
  content: string;
}

/**
 * Generates a complete, load-unpacked-ready Chrome MV3 Extension that:
 * 1) Automatically detects open Claude / ChatGPT / Gemini / Perplexity tabs
 * 2) Answers TANDEM_EXT_PING status checks from the AntNess web app
 * 3) Auto-fills prompts into the matching AI web tab, clicks Send, waits for completion,
 *    and returns the AI's reply back to AntNess automatically.
 */
export function buildChromeExtensionFiles(): ExtensionFileEntry[] {
  const manifestJson = JSON.stringify(
    {
      manifest_version: 3,
      name: 'AntNess — Auto-Fill Subscription Bridge',
      version: '1.0.0',
      description:
        'Auto-detects signed-in Claude Pro, ChatGPT Plus, Gemini Pro & Perplexity tabs and relays prompts automatically for AntNess.',
      permissions: ['tabs', 'scripting'],
      host_permissions: [
        'https://claude.ai/*',
        'https://chatgpt.com/*',
        'https://gemini.google.com/*',
        'https://www.perplexity.ai/*',
        'http://localhost:3000/*',
        'http://127.0.0.1:3000/*',
        'https://*.run.app/*',
      ],
      background: {
        service_worker: 'background.js',
      },
      content_scripts: [
        {
          matches: [
            'http://localhost:3000/*',
            'http://127.0.0.1:3000/*',
            'https://*.run.app/*',
          ],
          js: ['bridge-content.js'],
          run_at: 'document_idle',
        },
        {
          matches: [
            'https://claude.ai/*',
            'https://chatgpt.com/*',
            'https://gemini.google.com/*',
            'https://www.perplexity.ai/*',
          ],
          js: ['ai-tab-content.js'],
          run_at: 'document_idle',
        },
      ],
    },
    null,
    2
  );

  const bridgeContentJs = `/**
 * Runs on Tandem Harness web app tabs.
 * Relays status checks and auto-dispatch requests between the web app and background.js.
 */
const CHANNEL = '${EXTENSION_CHANNEL}';

window.addEventListener('message', (event) => {
  if (event.source !== window) return;
  const msg = event.data;
  if (!msg || msg.channel !== CHANNEL) return;

  if (msg.type === 'TANDEM_EXT_PING') {
    chrome.runtime.sendMessage({ type: 'GET_STATUS' }, (resp) => {
      window.postMessage(
        {
          channel: CHANNEL,
          type: 'TANDEM_EXT_PONG',
          requestId: msg.requestId,
          version: '1.0.0',
          detectedWebTabs: (resp && resp.detectedWebTabs) || {},
        },
        window.location.origin
      );
    });
  }

  if (msg.type === 'TANDEM_EXT_DISPATCH') {
    chrome.runtime.sendMessage(
      {
        type: 'DISPATCH_PROMPT',
        providerId: msg.providerId,
        prompt: msg.prompt,
      },
      (resp) => {
        const lastErr = chrome.runtime.lastError;
        window.postMessage(
          {
            channel: CHANNEL,
            type: 'TANDEM_EXT_RESULT',
            requestId: msg.requestId,
            ok: Boolean(!lastErr && resp && resp.ok),
            output: resp && resp.output ? resp.output : '',
            error: lastErr
              ? lastErr.message
              : resp && resp.error
                ? resp.error
                : 'No response from AI tab.',
          },
          window.location.origin
        );
      }
    );
  }
});
`;

  const backgroundJs = `/**
 * Background Service Worker for Tandem Harness Chrome Extension.
 * Detects open AI subscription tabs and routes automated prompts to matching tabs.
 */
const PROVIDER_URLS = {
  claude: { pattern: 'https://claude.ai/*', openUrl: 'https://claude.ai/new' },
  chatgpt: { pattern: 'https://chatgpt.com/*', openUrl: 'https://chatgpt.com/' },
  gemini: { pattern: 'https://gemini.google.com/*', openUrl: 'https://gemini.google.com/app' },
  perplexity: { pattern: 'https://www.perplexity.ai/*', openUrl: 'https://www.perplexity.ai/' },
};

async function detectOpenAiTabs() {
  const detectedWebTabs = {};
  for (const [providerId, cfg] of Object.entries(PROVIDER_URLS)) {
    const tabs = await chrome.tabs.query({ url: cfg.pattern });
    detectedWebTabs[providerId] = tabs.length > 0;
  }
  return detectedWebTabs;
}

function waitForTabComplete(tabId, timeoutMs = 15000) {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      chrome.tabs.onUpdated.removeListener(onUpdated);
      clearTimeout(timer);
      setTimeout(resolve, 400);
    };
    const onUpdated = (updatedTabId, changeInfo) => {
      if (updatedTabId === tabId && changeInfo.status === 'complete') {
        done();
      }
    };
    const timer = setTimeout(done, timeoutMs);
    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.get(tabId, (tab) => {
      if (tab && tab.status === 'complete') {
        done();
      }
    });
  });
}

async function ensureProviderTab(providerId) {
  const cfg = PROVIDER_URLS[providerId];
  if (!cfg) throw new Error('Unsupported web provider: ' + providerId);
  const existing = await chrome.tabs.query({ url: cfg.pattern });
  if (existing.length > 0 && existing[0].id) {
    if (existing[0].status !== 'complete') {
      await waitForTabComplete(existing[0].id, 10000);
    }
    return existing[0];
  }
  const created = await chrome.tabs.create({ url: cfg.openUrl, active: false });
  if (created && created.id) {
    await waitForTabComplete(created.id, 15000);
  }
  return created;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'GET_STATUS') {
    detectOpenAiTabs()
      .then((detectedWebTabs) => sendResponse({ ok: true, detectedWebTabs }))
      .catch(() => sendResponse({ ok: false, detectedWebTabs: {} }));
    return true;
  }

  if (message.type === 'DISPATCH_PROMPT') {
    (async () => {
      try {
        const tab = await ensureProviderTab(message.providerId);
        if (!tab || !tab.id) {
          sendResponse({ ok: false, error: 'Could not locate target AI tab.' });
          return;
        }
        const response = await chrome.tabs.sendMessage(tab.id, {
          type: 'FILL_AND_SEND_PROMPT',
          providerId: message.providerId,
          prompt: message.prompt,
        });
        sendResponse(response || { ok: false, error: 'AI tab did not respond.' });
      } catch (err) {
        sendResponse({
          ok: false,
          error:
            (err && err.message) ||
            'Please open and sign in to the AI web tab, then retry.',
        });
      }
    })();
    return true;
  }
});
`;

  const aiTabContentJs = `/**
 * Content script injected into Claude.ai, ChatGPT.com, Gemini.google.com, and Perplexity.ai.
 * Uses safe text insertion (no innerHTML), DOM-to-Markdown extraction, and selector overrides.
 */
const ADAPTERS = {
  claude: {
    inputSelectors: ['div.ProseMirror[contenteditable="true"]', '[data-testid="chat-input"]', 'div[contenteditable="true"]'],
    sendSelectors: ['button[aria-label*="Send"]', 'button[data-testid="send-button"]', 'button[type="submit"]'],
    responseSelectors: ['[data-testid="chat-message-content"]', '.font-claude-message', '[data-is-streaming] .font-claude-response'],
  },
  chatgpt: {
    inputSelectors: ['#prompt-textarea', 'div.ProseMirror[contenteditable="true"]', 'div[contenteditable="true"]'],
    sendSelectors: ['button[data-testid="send-button"]', 'button[aria-label*="Send"]'],
    responseSelectors: ['[data-message-author-role="assistant"] .markdown', '[data-message-author-role="assistant"]'],
  },
  gemini: {
    inputSelectors: ['.ql-editor[contenteditable="true"]', 'rich-textarea [contenteditable="true"]', 'textarea'],
    sendSelectors: ['button[aria-label*="Send"]', 'button.send-button', 'button[mattooltip*="Send"]'],
    responseSelectors: ['message-content .markdown', 'model-response .markdown', 'model-response'],
  },
  perplexity: {
    inputSelectors: ['textarea', 'div[contenteditable="true"]'],
    sendSelectors: ['button[aria-label*="Submit"]', 'button[aria-label*="Send"]', 'button[type="submit"]'],
    responseSelectors: ['.prose', '[data-testid="answer-content"]'],
  },
};

function resolveAdapter(providerId) {
  const base = ADAPTERS[providerId];
  if (!base) return null;
  try {
    const raw = window.localStorage.getItem('antness_ext_selector_overrides_v1');
    if (!raw) return base;
    const overrides = JSON.parse(raw);
    const custom = overrides && overrides[providerId];
    if (!custom || typeof custom !== 'object') return base;
    return {
      inputSelectors: Array.isArray(custom.inputSelectors) ? [...custom.inputSelectors, ...base.inputSelectors] : base.inputSelectors,
      sendSelectors: Array.isArray(custom.sendSelectors) ? [...custom.sendSelectors, ...base.sendSelectors] : base.sendSelectors,
      responseSelectors: Array.isArray(custom.responseSelectors) ? [...custom.responseSelectors, ...base.responseSelectors] : base.responseSelectors,
    };
  } catch {
    return base;
  }
}

function findFirst(selectors) {
  for (const sel of selectors) {
    try {
      const el = document.querySelector(sel);
      if (el) return el;
    } catch {
      // Ignore invalid selector override
    }
  }
  return null;
}

function extractMarkdownFromElement(node) {
  if (!node) return '';
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent || '';
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return '';
  }
  const tag = node.tagName.toLowerCase();
  if (tag === 'button' || tag === 'svg' || tag === 'style' || tag === 'script') {
    return '';
  }
  if (tag === 'br') return '\\n';
  if (tag === 'pre') {
    const codeEl = node.querySelector('code');
    const rawCode = (codeEl ? codeEl.textContent : node.textContent) || '';
    const langMatch = (codeEl?.className || '').match(/language-([a-zA-Z0-9_-]+)/);
    const lang = langMatch ? langMatch[1] : '';
    return '\\n\\n\`\`\`' + lang + '\\n' + rawCode.replace(/\\n+$/, '') + '\\n\`\`\`\\n\\n';
  }
  if (tag === 'code') {
    return '\`' + (node.textContent || '') + '\`';
  }
  const childrenText = Array.from(node.childNodes).map(extractMarkdownFromElement).join('');
  if (/^h[1-6]$/.test(tag)) {
    const level = Number(tag.slice(1));
    return '\\n\\n' + '#'.repeat(level) + ' ' + childrenText.trim() + '\\n\\n';
  }
  if (tag === 'li') {
    const parentTag = node.parentElement ? node.parentElement.tagName.toLowerCase() : 'ul';
    const prefix = parentTag === 'ol' ? '1. ' : '- ';
    return prefix + childrenText.trim() + '\\n';
  }
  if (tag === 'ul' || tag === 'ol') {
    return '\\n' + childrenText + '\\n';
  }
  if (tag === 'blockquote') {
    return '\\n' + childrenText.trim().split('\\n').map((l) => '> ' + l).join('\\n') + '\\n\\n';
  }
  if (tag === 'a') {
    const href = node.getAttribute('href');
    const label = childrenText.trim();
    return href && label ? '[' + label + '](' + href + ')' : label;
  }
  if (tag === 'p' || tag === 'div' || tag === 'section') {
    const trimmed = childrenText.trim();
    return trimmed ? trimmed + '\\n\\n' : '';
  }
  return childrenText;
}

function readLatestResponseMarkdown(selectors) {
  for (const sel of selectors) {
    try {
      const nodes = document.querySelectorAll(sel);
      if (nodes.length > 0) {
        const md = extractMarkdownFromElement(nodes[nodes.length - 1])
          .replace(/\\n{3,}/g, '\\n\\n')
          .trim();
        if (md) return md;
        return (nodes[nodes.length - 1].textContent || '').trim();
      }
    } catch {
      // Ignore invalid selector override
    }
  }
  return '';
}

function setComposerText(el, text) {
  el.focus();
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
    el.value = text;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  // Safe textContent insertion for contenteditable editors
  el.textContent = text;
  el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
}

async function fillAndWaitForReply(providerId, prompt) {
  const adapter = resolveAdapter(providerId);
  if (!adapter) throw new Error('No DOM adapter for ' + providerId);

  const input = findFirst(adapter.inputSelectors);
  if (!input) {
    throw new Error(
      'Could not find chat input box on ' +
        window.location.hostname +
        ' (tried ' +
        adapter.inputSelectors.length +
        ' selectors). Make sure you are signed in to ' +
        providerId +
        '.'
    );
  }

  const beforeText = readLatestResponseMarkdown(adapter.responseSelectors);
  setComposerText(input, prompt);
  await new Promise((r) => setTimeout(r, 350));

  const sendBtn = findFirst(adapter.sendSelectors);
  if (sendBtn && !sendBtn.disabled) {
    sendBtn.click();
  } else {
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
  }

  // Wait for new response text to appear and stabilize for 2.5 seconds
  const deadline = Date.now() + 95000;
  let lastSeen = '';
  let stableSince = 0;

  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 900));
    const current = readLatestResponseMarkdown(adapter.responseSelectors);
    if (current && current !== beforeText) {
      if (current === lastSeen) {
        if (Date.now() - stableSince >= 2500) {
          return current;
        }
      } else {
        lastSeen = current;
        stableSince = Date.now();
      }
    }
  }

  if (lastSeen) return lastSeen;
  throw new Error('Timed out waiting for ' + providerId + ' to finish generating.');
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === 'FILL_AND_SEND_PROMPT') {
    fillAndWaitForReply(msg.providerId, msg.prompt)
      .then((output) => sendResponse({ ok: true, output }))
      .catch((err) => sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }));
    return true;
  }
});
`;

  const readmeTxt = `AntNess — Chrome Auto-Fill Extension (MV3)
==========================================
1. Unzip this folder to any permanent folder on your computer.
2. Open Chrome and navigate to: chrome://extensions
3. Turn ON "Developer mode" (top-right toggle).
4. Click "Load unpacked" and select this unzipped folder.
5. Open and sign in to your subscribed AI tabs:
   - https://claude.ai
   - https://chatgpt.com
   - https://gemini.google.com
6. Refresh AntNess — the header badge will automatically detect
   the extension and every ready AI tab!
`;

  return [
    { filename: 'manifest.json', content: manifestJson },
    { filename: 'background.js', content: backgroundJs },
    { filename: 'bridge-content.js', content: bridgeContentJs },
    { filename: 'ai-tab-content.js', content: aiTabContentJs },
    { filename: 'README.txt', content: readmeTxt },
  ];
}

// --- Zero-dependency Store-mode ZIP Builder (valid standard PKZIP with CRC-32) ---

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function buildZipUint8Array(files: ExtensionFileEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.filename);
    const dataBytes = encoder.encode(file.content);
    const checksum = crc32(dataBytes);

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // signature
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 flag
    lv.setUint16(8, 0, true); // compression: store
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localChunks.push(localHeader, dataBytes);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // signature
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // compression: store
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);
    centralChunks.push(centralHeader);

    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralChunks.reduce((sum, c) => sum + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalLen);
  let pos = 0;
  for (const chunk of [...localChunks, ...centralChunks, eocd]) {
    output.set(chunk, pos);
    pos += chunk.length;
  }
  return output;
}
