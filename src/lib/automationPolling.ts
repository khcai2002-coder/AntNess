import type { AutomationStatusSnapshot } from '../types/harness';

export const POLL_BASE_MS = 12_000;
export const POLL_MAX_MS = 48_000;

export function hasActiveAutomationTransport(
  snap: AutomationStatusSnapshot | null
): boolean {
  if (!snap) return false;
  if (snap.localServerCliReachable || snap.localDaemonReachable || snap.extensionInstalled) {
    return true;
  }
  return Object.values(snap.providers).some(
    (p) => Boolean(p && p.activeChannel !== 'manual_relay')
  );
}

export function computeNextPollDelayMs(args: {
  baseMs?: number;
  maxMs?: number;
  consecutiveIdleCount: number;
}): number {
  const baseMs = args.baseMs ?? POLL_BASE_MS;
  const maxMs = args.maxMs ?? POLL_MAX_MS;
  if (args.consecutiveIdleCount <= 0) return baseMs;
  const factor = Math.pow(2, Math.min(args.consecutiveIdleCount, 4));
  return Math.min(maxMs, baseMs * factor);
}
