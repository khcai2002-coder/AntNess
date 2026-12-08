import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import { execFile, spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import {
  CLI_ADAPTERS,
  MAX_PROMPT_LENGTH,
  isAcceptedModelInput,
  validateCliExecRequest,
  validateTrustedApiRequest,
  type AllowedProvider,
} from './src/lib/serverSecurity.ts';
import {
  formatRepoSnapshotMarkdown,
  parseGhAuthStatus,
  parseGitHubRepoSlug,
  type GitHubIssueSummary,
  type GitHubRepoSnapshot,
} from './src/lib/githubConnector.ts';
import { WorkspaceSqliteStore } from './src/lib/serverSqlite.ts';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';
const IS_PROD = process.env.NODE_ENV === 'production';
const ALLOW_HOST_CLI_EXEC = process.env.ALLOW_HOST_CLI_EXEC === 'true';
const ENABLE_SERVER_DB = process.env.ENABLE_SERVER_DB !== 'false';
const DB_PATH = process.env.ANTNESS_DB_PATH || path.resolve(__dirname, 'data', 'antness.db');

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

function validateCliPayload(body: Record<string, unknown>):
  | { ok: true; providerId: AllowedProvider; prompt: string; modelId?: string }
  | { ok: false; status: number; error: string } {
  const providerId = typeof body.providerId === 'string' ? body.providerId : '';
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  const modelId = typeof body.modelId === 'string' ? body.modelId.trim() : undefined;

  if (!(providerId in CLI_ADAPTERS)) {
    return { ok: false, status: 400, error: 'Unsupported CLI provider.' };
  }
  if (!prompt || prompt.length > MAX_PROMPT_LENGTH) {
    return {
      ok: false,
      status: 400,
      error: 'Prompt must be between 1 and 120,000 characters.',
    };
  }
  if (modelId && !isAcceptedModelInput(modelId)) {
    return { ok: false, status: 400, error: 'Invalid model identifier.' };
  }
  return {
    ok: true,
    providerId: providerId as AllowedProvider,
    prompt,
    modelId,
  };
}

async function startServer(): Promise<void> {
  const app = express();
  const standardJson = express.json({ limit: '512kb' });
  const workspaceJson = express.json({ limit: '2mb' });

  const sqliteStore = ENABLE_SERVER_DB ? new WorkspaceSqliteStore(DB_PATH) : null;

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      mode: 'personal-subscription-harness',
      localBridgePort: 4177,
      sqliteEnabled: Boolean(sqliteStore),
    });
  });

  // Server SQLite persistence endpoints (Node 22 built-in node:sqlite)
  app.get('/api/workspace/state', (req: Request, res: Response) => {
    if (!sqliteStore) {
      res.status(503).json({ ok: false, error: 'Server SQLite storage is disabled.' });
      return;
    }
    const auth = validateTrustedApiRequest({
      origin: req.header('Origin'),
      host: req.header('Host'),
      clientHeader: req.header('X-Tandem-Client'),
      requireOrigin: false,
    });
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, error: auth.error });
      return;
    }
    try {
      res.json({ ok: true, backend: 'sqlite', data: sqliteStore.getAll() });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to read workspace state.',
      });
    }
  });

  app.put('/api/workspace/state', workspaceJson, (req: Request, res: Response) => {
    if (!sqliteStore) {
      res.status(503).json({ ok: false, error: 'Server SQLite storage is disabled.' });
      return;
    }
    const auth = validateTrustedApiRequest({
      origin: req.header('Origin'),
      host: req.header('Host'),
      clientHeader: req.header('X-Tandem-Client'),
      requireOrigin: true,
    });
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, error: auth.error });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const entries =
      body.entries && typeof body.entries === 'object' && !Array.isArray(body.entries)
        ? (body.entries as Record<string, unknown>)
        : body;

    try {
      const savedKeys = sqliteStore.putMany(entries);
      res.json({ ok: true, backend: 'sqlite', savedKeys });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to save workspace state.',
      });
    }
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

  // Real GitHub Connector probing & read-only repo inspection via signed-in gh CLI
  app.get('/api/connectors/github/status', async (req: Request, res: Response) => {
    const auth = validateTrustedApiRequest({
      origin: req.header('Origin'),
      host: req.header('Host'),
      clientHeader: req.header('X-Tandem-Client'),
      requireOrigin: false,
    });
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, error: auth.error });
      return;
    }
    const ghInstalled = await isBinaryInstalled('gh');
    if (!ghInstalled) {
      res.json({ ok: true, installed: false, loggedIn: false });
      return;
    }
    try {
      const { stdout, stderr } = await execFileAsync('gh', ['auth', 'status'], {
        timeout: 4000,
        shell: false,
      });
      const parsed = parseGhAuthStatus(`${stdout || ''}\n${stderr || ''}`);
      res.json({ ok: true, installed: true, ...parsed });
    } catch (err) {
      const errOut =
        err && typeof err === 'object'
          ? `${(err as { stdout?: string }).stdout ?? ''}\n${(err as { stderr?: string }).stderr ?? ''}`
          : '';
      const parsed = parseGhAuthStatus(errOut);
      res.json({ ok: true, installed: true, ...parsed });
    }
  });

  app.post('/api/connectors/github/inspect', standardJson, async (req: Request, res: Response) => {
    const auth = validateTrustedApiRequest({
      origin: req.header('Origin'),
      host: req.header('Host'),
      clientHeader: req.header('X-Tandem-Client'),
      requireOrigin: true,
    });
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, error: auth.error });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawRepo = typeof body.repo === 'string' ? body.repo : '';
    const repo = parseGitHubRepoSlug(rawRepo);
    if (!repo) {
      res.status(400).json({
        ok: false,
        error: 'Provide a valid GitHub repository (owner/repo or https://github.com/owner/repo).',
      });
      return;
    }

    const ghInstalled = await isBinaryInstalled('gh');
    if (!ghInstalled) {
      res.status(404).json({
        ok: false,
        error: 'GitHub CLI ("gh") is not installed on this host.',
      });
      return;
    }

    try {
      const [repoRes, prRes, issueRes] = await Promise.all([
        execFileAsync(
          'gh',
          ['repo', 'view', repo, '--json', 'name,description,defaultBranchRef,url'],
          { timeout: 8000, shell: false }
        ),
        execFileAsync(
          'gh',
          ['pr', 'list', '-R', repo, '--state', 'open', '--limit', '5', '--json', 'number,title,state'],
          { timeout: 8000, shell: false }
        ).catch(() => ({ stdout: '[]' })),
        execFileAsync(
          'gh',
          ['issue', 'list', '-R', repo, '--state', 'open', '--limit', '5', '--json', 'number,title,state'],
          { timeout: 8000, shell: false }
        ).catch(() => ({ stdout: '[]' })),
      ]);

      const repoMeta = JSON.parse(repoRes.stdout || '{}') as {
        name?: string;
        description?: string;
        defaultBranchRef?: { name?: string } | null;
        url?: string;
      };
      const openPrs = JSON.parse(prRes.stdout || '[]') as GitHubIssueSummary[];
      const openIssues = JSON.parse(issueRes.stdout || '[]') as GitHubIssueSummary[];

      const snapshot: GitHubRepoSnapshot = {
        repo,
        name: repoMeta.name || repo,
        description: repoMeta.description || '',
        defaultBranch: repoMeta.defaultBranchRef?.name || 'main',
        url: repoMeta.url || `https://github.com/${repo}`,
        openPrs,
        openIssues,
        syncedAt: new Date().toISOString(),
      };

      res.json({
        ok: true,
        snapshot,
        markdown: formatRepoSnapshotMarkdown(snapshot),
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error:
          err instanceof Error
            ? `Failed to inspect ${repo}: ${err.message}`
            : `Failed to inspect ${repo}.`,
      });
    }
  });

  // Secure allowlisted local CLI execution for automated single-turn & relay dispatch
  app.post('/api/automation/cli-exec', standardJson, async (req: Request, res: Response) => {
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

    const parsed = validateCliPayload((req.body ?? {}) as Record<string, unknown>);
    if (!parsed.ok) {
      res.status(parsed.status).json({ ok: false, error: parsed.error });
      return;
    }

    const adapter = CLI_ADAPTERS[parsed.providerId];
    const detectedClis = await detectHostClis();
    if (!detectedClis[parsed.providerId]) {
      res.status(404).json({
        ok: false,
        error: `CLI "${adapter.bin}" is not installed on this host. Run antness-runner.mjs on your laptop or install the Chrome extension.`,
      });
      return;
    }

    const startedAt = Date.now();
    try {
      const args = adapter.buildArgs(parsed.prompt, parsed.modelId);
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
        providerId: parsed.providerId,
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

  // SSE streaming local CLI execution for real-time ChatWorkspace output
  app.post('/api/automation/cli-stream', standardJson, async (req: Request, res: Response) => {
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

    const parsed = validateCliPayload((req.body ?? {}) as Record<string, unknown>);
    if (!parsed.ok) {
      res.status(parsed.status).json({ ok: false, error: parsed.error });
      return;
    }

    const adapter = CLI_ADAPTERS[parsed.providerId];
    const detectedClis = await detectHostClis();
    if (!detectedClis[parsed.providerId]) {
      res.status(404).json({
        ok: false,
        error: `CLI "${adapter.bin}" is not installed on this host. Run antness-runner.mjs on your laptop or install the Chrome extension.`,
      });
      return;
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });

    const sendSse = (event: string, data: unknown) => {
      if (res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    const startedAt = Date.now();
    const args = adapter.buildArgs(parsed.prompt, parsed.modelId);
    const child = spawn(adapter.bin, args, {
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let fullStdout = '';
    let fullStderr = '';
    let finished = false;

    const killTimer = setTimeout(() => {
      if (!finished) {
        child.kill('SIGTERM');
        sendSse('error', { error: `CLI "${adapter.bin}" timed out after 180s.` });
        finished = true;
        res.end();
      }
    }, 180_000);

    req.on('close', () => {
      if (!finished && !child.killed) {
        child.kill('SIGTERM');
      }
      clearTimeout(killTimer);
    });

    child.stdout.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8');
      fullStdout += text;
      sendSse('chunk', { text });
    });

    child.stderr.on('data', (chunk: Buffer) => {
      fullStderr += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      if (finished) return;
      finished = true;
      clearTimeout(killTimer);
      sendSse('error', {
        error: `CLI "${adapter.bin}" failed to start: ${err.message}`,
      });
      res.end();
    });

    child.on('close', (code) => {
      if (finished) return;
      finished = true;
      clearTimeout(killTimer);
      const output = fullStdout.trim();
      if (code !== 0 || !output) {
        const msg = fullStderr.trim() || `CLI "${adapter.bin}" exited with code ${code ?? 'unknown'}.`;
        sendSse('error', { error: output ? `${msg}\n${output}` : msg });
      } else {
        sendSse('done', {
          ok: true,
          providerId: parsed.providerId,
          output,
          durationMs: Date.now() - startedAt,
        });
      }
      res.end();
    });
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
