import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAutomationStatusSnapshot } from './automationBridge';
import {
  computeNextPollDelayMs,
  hasActiveAutomationTransport,
  POLL_BASE_MS,
  POLL_MAX_MS,
} from './automationPolling';

test('computeNextPollDelayMs backs off exponentially up to POLL_MAX_MS', () => {
  assert.equal(computeNextPollDelayMs({ consecutiveIdleCount: 0 }), POLL_BASE_MS);
  assert.equal(computeNextPollDelayMs({ consecutiveIdleCount: 1 }), 24_000);
  assert.equal(computeNextPollDelayMs({ consecutiveIdleCount: 2 }), 48_000);
  assert.equal(computeNextPollDelayMs({ consecutiveIdleCount: 5 }), POLL_MAX_MS);
});

test('hasActiveAutomationTransport detects active host CLI, daemon, or extension', () => {
  const idleSnap = buildAutomationStatusSnapshot({
    checkedAt: '2026-12-07T00:00:00Z',
    localServerCliReachable: false,
    localDaemonReachable: false,
    extensionInstalled: false,
  });
  assert.equal(hasActiveAutomationTransport(null), false);
  assert.equal(hasActiveAutomationTransport(idleSnap), false);

  const extSnap = buildAutomationStatusSnapshot({
    checkedAt: '2026-12-07T00:00:00Z',
    localServerCliReachable: false,
    localDaemonReachable: false,
    extensionInstalled: true,
    detectedWebTabs: { claude: true },
  });
  assert.equal(hasActiveAutomationTransport(extSnap), true);
});
