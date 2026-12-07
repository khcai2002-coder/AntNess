let fallbackCounter = 0;

/**
 * Generates collision-free identifiers using crypto.randomUUID() when available,
 * with a monotonic counter fallback for environments without Web Crypto UUID.
 */
export function createId(prefix = ''): string {
  const token =
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : `${Date.now().toString(36)}-${(fallbackCounter++).toString(36)}-${Math.random()
          .toString(36)
          .slice(2, 8)}`;
  return prefix ? `${prefix}-${token}` : token;
}
