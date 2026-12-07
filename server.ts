import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import { execFile } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import {
  CLI_ADAPTERS,
  MAX_PROMPT_LENGTH,
  MODEL_ID_REGEX,
  validateCliExecRequest,
  type AllowedProvider,
} from './src/lib/serverSecurity.ts';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';
const IS_PROD = process.env.NODE_ENV === 'production';
const ALLOW_HOST_CLI_EXEC = process.env.ALLOW_HOST_CLI_EXEC === 'true';

let cachedCliStatus: {
  checkedAt: number;
  detectedClis: Record<AllowedProvider, boolean>;
} | null = null;

async function isBinaryInstalled(bin: string): Promise<boolean> {
  try {
    const lookupCmd = process.platform === 'win32' ? 'where' : 'which';
    await execFileAsync(lookupCmd, [bin], { timeout: 2000, shell: false });
    return true;
  } catch {
    return false;
  }
}

async function detectHostClis(): Promise<Record<AllowedProvider, boolean>> {
  const now = Date.now();
  if (cachedCliStatus && now - cachedCliStatus.checkedAt < 3000) {
    return cachedCliStatus.detectedClis;
  }

  const entries = await Promise.all(
    (Object.keys(CLI_ADAPTERS) as AllowedProvider[]).map(async (providerId) => {
      const ok = await isBinaryInstalled(CLI_ADAPTERS[providerId].bin);
      return [providerId, ok] as const;
    })
  );

  const detectedClis = Object.fromEntries(entries) as Record<
    AllowedProvider,
    boolean
  >;
  cachedCliStatus = { checkedAt: now, detectedClis };
  return detectedClis;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      mode: 'personal-subscription-harness',
      localBridgePort: 4177,
    });
  });

  // Auto-detect locally installed subscription CLIs on the host machine
  app.get('/api/automation/status', async (_req: Request, res: Response) => {
    if (IS_PROD && !ALLOW_HOST_CLI_EXEC) {
      res.json({
        ok: true,
        source: 'host_server',
        detectedClis: {},
        checkedAt: new Date().toISOString(),
      });
      return;
    }
    try {
      const detectedClis = await detectHostClis();
      res.json({
        ok: true,
        source: 'host_server',
        detectedClis,
        checkedAt: new Date().toISOString(),
      });
    } catch {
      res.status(500).json({ ok: false, error: 'Failed to check local CLI status.' });
    }
  });

  // Secure allowlisted local CLI execution for automated single-turn & relay dispatch
  app.post('/api/automation/cli-exec', async (req: Request, res: Response) => {
    const authCheck = validateCliExecRequest({
      origin: req.header('Origin'),
      host: req.header('Host'),
      clientHeader: req.header('X-Tandem-Client'),
      isProd: IS_PROD,
      allowProdCliExec: ALLOW_HOST_CLI_EXEC,
    });
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const providerId = typeof body.providerId === 'string' ? body.providerId : '';
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const modelId = typeof body.modelId === 'string' ? body.modelId.trim() : undefined;

    if (!(providerId in CLI_ADAPTERS)) {
      res.status(400).json({ ok: false, error: 'Unsupported CLI provider.' });
      return;
    }
    if (!prompt || prompt.length > MAX_PROMPT_LENGTH) {
      res.status(400).json({ ok: false, error: 'Prompt must be between 1 and 120,000 characters.' });
      return;
    }
    if (modelId && !MODEL_ID_REGEX.test(modelId)) {
      res.status(400).json({ ok: false, error: 'Invalid model identifier.' });
      return;
    }

    const typedProvider = providerId as AllowedProvider;
    const adapter = CLI_ADAPTERS[typedProvider];
    const detectedClis = await detectHostClis();
    if (!detectedClis[typedProvider]) {
      res.status(404).json({
        ok: false,
        error: `CLI "${adapter.bin}" is not installed on this host. Run antness-runner.mjs on your laptop or install the Chrome extension.`,
      });
      return;
    }

    const startedAt = Date.now();
    try {
      const args = adapter.buildArgs(prompt, modelId);
      const { stdout } = await execFileAsync(adapter.bin, args, {
        timeout: 180_000,
        maxBuffer: 10 * 1024 * 1024,
        shell: false,
      });
      const output = (stdout || '').trim();
      if (!output) {
        res.status(502).json({ ok: false, error: `CLI "${adapter.bin}" returned empty output.` });
        return;
      }
      res.json({
        ok: true,
        providerId,
        output,
        durationMs: Date.now() - startedAt,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error:
          err instanceof Error
            ? `CLI "${adapter.bin}" failed: ${err.message}`
            : 'Local CLI execution failed.',
      });
    }
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, HOST, () => {
    console.log(`AntNess (Personal Subscription Mode) listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AntNess server:', err);
  process.exit(1);
});
