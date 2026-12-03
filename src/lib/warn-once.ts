import "server-only";

const warned = new Set<string>();

/**
 * Log a server warning the first time `key` is seen. Used when an optional
 * service (email, AI, storage) is not configured: the app keeps running and
 * the console says once what is missing, instead of on every request.
 */
export function warnOnce(key: string, message: string) {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(message);
}
