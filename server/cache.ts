interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

class PublicCatalogCache {
  private store = new Map<string, CacheEntry<unknown>>();
  private readonly maxEntries = 400;

  get<T>(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return null;
    }
    return entry.value as T;
  }

  getStale<T>(key: string): { value: T; fresh: boolean } | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    return {
      value: entry.value as T,
      fresh: entry.expiresAt > Date.now(),
    };
  }

  set<T>(key: string, value: T, ttlMs = 1000 * 60 * 15): void {
    if (this.store.size >= this.maxEntries && !this.store.has(key)) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey) this.store.delete(oldestKey);
    }
    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    });
  }

  invalidatePrefix(prefix: string): void {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }

  clearAll(): number {
    const cleared = this.store.size;
    this.store.clear();
    return cleared;
  }

  getStats(): { size: number; maxEntries: number } {
    const now = Date.now();
    for (const [k, entry] of this.store.entries()) {
      if (entry.expiresAt <= now) this.store.delete(k);
    }
    return {
      size: this.store.size,
      maxEntries: this.maxEntries,
    };
  }
}

export const catalogCache = new PublicCatalogCache();
