import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { buildLocalRunnerScript } from './harnessEngine';
import {
  CLI_ADAPTERS,
  MODEL_ID_REGEX,
  isAllowedBrowserOrigin,
  validateCliExecRequest,
} from './serverSecurity';

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close();
        reject(new Error('Failed to allocate free port.'));
        return;
      }
      const { port } = addr;
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

async function startGeneratedRunner(): Promise<{
  port: number;
  proc: ChildProcessWithoutNullStreams;
  cleanup: () => Promise<void>;
}> {
  const port = await getFreePort();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'antness-runner-test-'));
  const scriptPath = path.join(tmpDir, 'antness-runner.mjs');
  fs.writeFileSync(scriptPath, buildLocalRunnerScript(), 'utf8');

  const proc = spawn(process.execPath, [scriptPath, '--serve'], {
    env: { ...process.env, ANTNESS_BRIDGE_PORT: String(port) },
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('Timed out waiting for generated runner bridge to listen.'));
    }, 5000);

    const onData = (chunk: Buffer) => {
      if (chunk.toString('utf8').includes('listening on')) {
        clearTimeout(timeout);
        proc.stdout.off('data', onData);
        resolve();
      }
    };
    proc.stdout.on('data', onData);
    proc.once('exit', (code) => {
      clearTimeout(timeout);
      reject(new Error(`Runner exited prematurely with code ${code}`));
    });
  });

  return {
    port,
    proc,
    cleanup: async () => {
      if (!proc.killed) {
        proc.kill('SIGTERM');
        await new Promise<void>((resolve) => {
          proc.once('exit', () => resolve());
          setTimeout(resolve, 1000);
        });
      }
      fs.rmSync(tmpDir, { recursive: true, force: true });
    },
  };
}

test('CLI_ADAPTERS isolate prompt arguments with -- and reject leading-dash model IDs', () => {
  assert.deepEqual(
    CLI_ADAPTERS.claude.buildArgs('--dangerously-skip-permissions'),
    ['-p', '--', '--dangerously-skip-permissions']
  );
  assert.deepEqual(
    CLI_ADAPTERS.chatgpt.buildArgs('--full-auto'),
    ['exec', '--', '--full-auto']
  );
  assert.deepEqual(
    CLI_ADAPTERS.gemini.buildArgs('--yolo'),
    ['-p', '--', '--yolo']
  );
  assert.deepEqual(
    CLI_ADAPTERS.copilot.buildArgs('--help'),
    ['copilot', 'explain', '--', '--help']
  );
  assert.deepEqual(
    CLI_ADAPTERS.ollama.buildArgs('--verbose', 'qwen2.5-coder:32b'),
    ['run', 'qwen2.5-coder:32b', '--', '--verbose']
  );
  assert.equal(MODEL_ID_REGEX.test('-evil-flag'), false);
  assert.equal(MODEL_ID_REGEX.test('qwen2.5-coder:32b'), true);
});

test('validateCliExecRequest enforces Origin, client header, and production guard', () => {
  assert.equal(isAllowedBrowserOrigin('http://localhost:3000'), true);
  assert.equal(isAllowedBrowserOrigin('https://evil.example'), false);
  assert.equal(
    isAllowedBrowserOrigin('http://192.168.1.10:3000', '192.168.1.10:3000'),
    true
  );

  const missingOrigin = validateCliExecRequest({
    origin: undefined,
    host: '127.0.0.1:3000',
    clientHeader: 'web-app',
    isProd: false,
    allowProdCliExec: false,
  });
  assert.equal(missingOrigin.ok, false);

  const prodBlocked = validateCliExecRequest({
    origin: 'http://localhost:3000',
    host: 'localhost:3000',
    clientHeader: 'web-app',
    isProd: true,
    allowProdCliExec: false,
  });
  assert.equal(prodBlocked.ok, false);

  const validDev = validateCliExecRequest({
    origin: 'http://localhost:3000',
    host: 'localhost:3000',
    clientHeader: 'web-app',
    isProd: false,
    allowProdCliExec: false,
  });
  assert.equal(validDev.ok, true);
});

test('generated antness-runner.mjs rejects missing/untrusted Origin, missing header, non-JSON, and >512KB payloads', async () => {
  const runner = await startGeneratedRunner();
  const baseUrl = `http://127.0.0.1:${runner.port}`;

  try {
    // 1) Missing Origin on POST /chat -> 403
    const noOriginRes = await fetch(`${baseUrl}/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Tandem-Client': 'web-app',
      },
      body: JSON.stringify({ providerId: 'claude', prompt: 'hi' }),
    });
    assert.equal(noOriginRes.status, 403);

    // 2) Untrusted Origin on POST /run -> 403
    const evilOriginRes = await fetch(`${baseUrl}/run`, {
      method: 'POST',
      headers: {
        Origin: 'https://evil.example',
        'Content-Type': 'application/json',
        'X-Tandem-Client': 'web-app',
      },
      body: JSON.stringify({ prompt: 'hi', stages: [], agents: [] }),
    });
    assert.equal(evilOriginRes.status, 403);

    // 3) Trusted Origin but missing X-Tandem-Client -> 403
    const missingHeaderRes = await fetch(`${baseUrl}/chat`, {
      method: 'POST',
      headers: {
        Origin: 'http://localhost:3000',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ providerId: 'claude', prompt: 'hi' }),
    });
    assert.equal(missingHeaderRes.status, 403);

    // 4) Trusted Origin + header but wrong Content-Type (simple CORS form request) -> 415
    const wrongContentTypeRes = await fetch(`${baseUrl}/chat`, {
      method: 'POST',
      headers: {
        Origin: 'http://localhost:3000',
        'Content-Type': 'text/plain',
        'X-Tandem-Client': 'web-app',
      },
      body: JSON.stringify({ providerId: 'claude', prompt: 'hi' }),
    });
    assert.equal(wrongContentTypeRes.status, 415);

    // 5) Oversized body (> 512 KB) -> 413
    const hugePrompt = 'a'.repeat(530 * 1024);
    const oversizedRes = await fetch(`${baseUrl}/chat`, {
      method: 'POST',
      headers: {
        Origin: 'http://localhost:3000',
        'Content-Type': 'application/json',
        'X-Tandem-Client': 'web-app',
      },
      body: JSON.stringify({ providerId: 'claude', prompt: hugePrompt }),
    });
    assert.equal(oversizedRes.status, 413);

    // 6) Valid Origin + headers + invalid prompt length -> reaches handler cleanly (400)
    const emptyPromptRes = await fetch(`${baseUrl}/chat`, {
      method: 'POST',
      headers: {
        Origin: 'http://localhost:3000',
        'Content-Type': 'application/json',
        'X-Tandem-Client': 'web-app',
      },
      body: JSON.stringify({ providerId: 'claude', prompt: '   ' }),
    });
    assert.equal(emptyPromptRes.status, 400);
  } finally {
    await runner.cleanup();
  }
});
