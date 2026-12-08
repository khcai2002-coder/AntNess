import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLI_ADAPTERS,
  isAcceptedModelInput,
  resolveCliModelFlag,
  validateTrustedApiRequest,
} from './serverSecurity';
import { parseSseEventStreamChunk } from './automationBridge';
import {
  formatRepoSnapshotMarkdown,
  parseGhAuthStatus,
  parseGitHubRepoSlug,
} from './githubConnector';
import { ALLOWED_WORKSPACE_KEYS, WorkspaceSqliteStore } from './serverSqlite';

test('Phase 5: model display names and flags resolve cleanly for CLI adapters', () => {
  assert.equal(isAcceptedModelInput('Claude Sonnet 4.5'), true);
  assert.equal(isAcceptedModelInput('Gemini Pro (Web / CLI)'), true);
  assert.equal(isAcceptedModelInput('qwen2.5-coder:32b'), true);
  assert.equal(isAcceptedModelInput('invalid;rm -rf /'), false);

  assert.equal(resolveCliModelFlag('claude', 'Claude Sonnet 4.5'), 'sonnet');
  assert.equal(resolveCliModelFlag('claude', 'Claude Opus 4.1'), 'opus');
  assert.equal(resolveCliModelFlag('gemini', 'Gemini Flash (Web / CLI)'), 'gemini-2.5-flash');
  assert.equal(resolveCliModelFlag('chatgpt', 'GPT-4o'), 'gpt-4o');
  assert.equal(resolveCliModelFlag('chatgpt', 'GPT-4.1 / o3'), undefined);
  assert.equal(resolveCliModelFlag('ollama', 'qwen2.5-coder:32b'), 'qwen2.5-coder:32b');

  assert.deepEqual(
    CLI_ADAPTERS.claude.buildArgs('hello', 'Claude Sonnet 4.5'),
    ['-p', '--model', 'sonnet', '--', 'hello']
  );
  assert.deepEqual(
    CLI_ADAPTERS.gemini.buildArgs('hello', 'Gemini Pro (Web / CLI)'),
    ['-m', 'gemini-2.5-pro', '-p', '--', 'hello']
  );
  assert.deepEqual(
    CLI_ADAPTERS.ollama.buildArgs('hello', 'llama3.3:70b'),
    ['run', 'llama3.3:70b', '--', 'hello']
  );
  assert.deepEqual(CLI_ADAPTERS.claude.buildArgs('hello'), ['-p', '--', 'hello']);
});

test('Phase 5: validateTrustedApiRequest enforces client header and loopback origin', () => {
  const missingClient = validateTrustedApiRequest({
    origin: 'http://localhost:3000',
    host: 'localhost:3000',
    requireOrigin: true,
  });
  assert.equal(missingClient.ok, false);

  const crossOrigin = validateTrustedApiRequest({
    origin: 'https://evil.example',
    host: 'localhost:3000',
    clientHeader: 'web-app',
    requireOrigin: true,
  });
  assert.equal(crossOrigin.ok, false);

  const validGet = validateTrustedApiRequest({
    host: 'localhost:3000',
    clientHeader: 'web-app',
    requireOrigin: false,
  });
  assert.equal(validGet.ok, true);

  const validPost = validateTrustedApiRequest({
    origin: 'http://127.0.0.1:3000',
    host: '127.0.0.1:3000',
    clientHeader: 'web-app',
    requireOrigin: true,
  });
  assert.equal(validPost.ok, true);
});

test('Phase 5: parseSseEventStreamChunk parses split SSE chunks cleanly', () => {
  const part1 = 'event: start\ndata: {"providerId":"claude"}\n\nevent: chunk\ndata: {"text":"Hello ';
  const first = parseSseEventStreamChunk(part1);
  assert.equal(first.events.length, 1);
  assert.equal(first.events[0].event, 'start');
  assert.equal(first.events[0].data.providerId, 'claude');

  const part2 =
    first.rest +
    'world"}\n\nevent: done\ndata: {"ok":true,"output":"Hello world"}\n\n';
  const second = parseSseEventStreamChunk(part2);
  assert.equal(second.events.length, 2);
  assert.equal(second.events[0].event, 'chunk');
  assert.equal(second.events[0].data.text, 'Hello world');
  assert.equal(second.events[1].event, 'done');
  assert.equal(second.events[1].data.ok, true);
  assert.equal(second.rest, '');
});

test('Phase 5: GitHub connector helpers parse slugs, gh auth output, and Markdown snapshots', () => {
  assert.equal(parseGitHubRepoSlug('khcai2002-coder/AntNess'), 'khcai2002-coder/AntNess');
  assert.equal(
    parseGitHubRepoSlug('https://github.com/khcai2002-coder/AntNess.git'),
    'khcai2002-coder/AntNess'
  );
  assert.equal(parseGitHubRepoSlug('not a repo; rm -rf /'), null);

  const loggedIn = parseGhAuthStatus(
    'github.com\n  ✓ Logged in to github.com account octocat (keyring)'
  );
  assert.equal(loggedIn.loggedIn, true);
  assert.equal(loggedIn.accountLabel, 'octocat');

  const loggedOut = parseGhAuthStatus('You are not logged into any GitHub hosts.');
  assert.equal(loggedOut.loggedIn, false);

  const md = formatRepoSnapshotMarkdown({
    repo: 'khcai2002-coder/AntNess',
    name: 'AntNess',
    description: 'AI workspace harness',
    defaultBranch: 'main',
    url: 'https://github.com/khcai2002-coder/AntNess',
    openPrs: [{ number: 3, title: 'Phase 5 features', state: 'OPEN' }],
    openIssues: [],
    syncedAt: '2026-12-08T01:00:00.000Z',
  });
  assert.match(md, /# GitHub Repository: khcai2002-coder\/AntNess/);
  assert.match(md, /#3 Phase 5 features/);
  assert.match(md, /\*\*Default Branch:\*\* `main`/);
});

test('Phase 5: WorkspaceSqliteStore persists allowlisted keys and ignores unknown keys', () => {
  const store = new WorkspaceSqliteStore(':memory:');
  try {
    const allowedKey = Array.from(ALLOWED_WORKSPACE_KEYS)[0];
    assert.ok(allowedKey);
    const saved = store.putMany({
      [allowedKey]: [{ id: 'test-1' }],
      malicious_key: 'ignored',
    });
    assert.deepEqual(saved, [allowedKey]);

    const loaded = store.getAll();
    assert.deepEqual(loaded[allowedKey], [{ id: 'test-1' }]);
    assert.equal('malicious_key' in loaded, false);
  } finally {
    store.close();
  }
});
