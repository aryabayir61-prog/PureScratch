import fs from 'node:fs';
import path from 'node:path';

interface DiskCacheEntry {
  value: unknown;
  expiresAt: number;
  staleUntil: number;
}

export class SmartCache {
  private mem = new Map<string, DiskCacheEntry>();
  private inFlight = new Map<string, Promise<unknown>>();
  private cooldowns = new Map<string, number>();
  private maxEntries: number;
  private diskPath: string | null;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(options?: { maxEntries?: number; diskPath?: string | null }) {
    this.maxEntries = options?.maxEntries ?? 400;
    this.diskPath = options?.diskPath ?? null;
    if (this.diskPath) {
      this.loadFromDisk();
    }
  }

  private loadFromDisk(): void {
    if (!this.diskPath) return;
    try {
      if (!fs.existsSync(this.diskPath)) return;
      const raw = fs.readFileSync(this.diskPath, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, DiskCacheEntry>;
      const now = Date.now();
      for (const [k, entry] of Object.entries(parsed)) {
        if (entry && typeof entry.staleUntil === 'number' && entry.staleUntil > now) {
          this.mem.set(k, entry);
        }
      }
    } catch {
      // Corrupt or unreadable cache file is ignored cleanly
    }
  }

  private scheduleDiskSave(): void {
    if (!this.diskPath || this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      if (!this.diskPath) return;
      try {
        const dir = path.dirname(this.diskPath);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        const obj: Record<string, DiskCacheEntry> = {};
        const now = Date.now();
        for (const [k, v] of this.mem.entries()) {
          if (v.staleUntil > now) obj[k] = v;
        }
        fs.writeFileSync(this.diskPath, JSON.stringify(obj), 'utf8');
      } catch {
        // Ignore disk write failures in read-only environments
      }
    }, 1500);
    if (typeof this.saveTimer.unref === 'function') {
      this.saveTimer.unref();
    }
  }

  getFresh<T>(key: string): T | undefined {
    const entry = this.mem.get(key);
    if (!entry) return undefined;
    if (Date.now() <= entry.expiresAt) {
      return entry.value as T;
    }
    return undefined;
  }

  getStale<T>(key: string): T | undefined {
    const entry = this.mem.get(key);
    if (!entry) return undefined;
    if (Date.now() <= entry.staleUntil) {
      return entry.value as T;
    }
    this.mem.delete(key);
    return undefined;
  }

  set<T>(key: string, value: T, ttlMs: number, staleExtraMs = 60 * 60 * 1000): void {
    if (this.mem.size >= this.maxEntries) {
      const oldestKey = this.mem.keys().next().value;
      if (oldestKey) this.mem.delete(oldestKey);
    }
    const now = Date.now();
    this.mem.set(key, {
      value,
      expiresAt: now + ttlMs,
      staleUntil: now + ttlMs + staleExtraMs,
    });
    this.scheduleDiskSave();
  }

  delete(key: string): void {
    this.mem.delete(key);
  }

  async coalesce<T>(key: string, factory: () => Promise<T>): Promise<T> {
    const existing = this.inFlight.get(key);
    if (existing) return existing as Promise<T>;
    const promise = factory().finally(() => {
      this.inFlight.delete(key);
    });
    this.inFlight.set(key, promise);
    return promise;
  }

  isCoolingDown(hostKey: string): boolean {
    const until = this.cooldowns.get(hostKey);
    if (!until) return false;
    if (Date.now() >= until) {
      this.cooldowns.delete(hostKey);
      return false;
    }
    return true;
  }

  cooldownRemainingSec(hostKey: string): number {
    const until = this.cooldowns.get(hostKey);
    if (!until) return 0;
    return Math.max(0, Math.ceil((until - Date.now()) / 1000));
  }

  tripCooldown(hostKey: string, durationMs = 90_000): void {
    this.cooldowns.set(hostKey, Date.now() + durationMs);
  }

  clearCooldown(hostKey: string): void {
    this.cooldowns.delete(hostKey);
  }
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isValidAuthCode(code: string): boolean {
  return /^[a-zA-Z0-9._-]{6,256}$/.test(code.trim());
}
