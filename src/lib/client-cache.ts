type CacheEntry<T> = {
  value: T;
  savedAt: number;
};

const clientCacheStore = new Map<string, CacheEntry<unknown>>();

export function getClientCache<T>(key: string, maxAgeMs = 120_000): T | null {
  const entry = clientCacheStore.get(key);
  if (!entry) return null;
  if (Date.now() - entry.savedAt > maxAgeMs) {
    clientCacheStore.delete(key);
    return null;
  }
  return entry.value as T;
}

export function setClientCache<T>(key: string, value: T): void {
  clientCacheStore.set(key, { value, savedAt: Date.now() });
}

export function invalidateClientCache(prefix?: string): void {
  if (!prefix) {
    clientCacheStore.clear();
    return;
  }
  for (const key of clientCacheStore.keys()) {
    if (key.startsWith(prefix)) {
      clientCacheStore.delete(key);
    }
  }
}
