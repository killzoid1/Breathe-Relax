/**
 * Lazy AudioBuffer loader with caching (LRU eviction), in-flight dedup,
 * concurrency cap, and transient retry.
 */

export function resolveAssetUrl(assetRelativePath: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normBase = base.endsWith('/') ? base : `${base}/`;
  const cleanRel = assetRelativePath.replace(/^\/+/, '');
  return `${normBase}assets/${cleanRel}`;
}

import type { VoiceLang } from '../core/types';

export function resolveManifestUrl(lang: VoiceLang = 'en'): string {
  const base = import.meta.env.BASE_URL || './';
  const normBase = base.endsWith('/') ? base : `${base}/`;
  return `${normBase}${lang === 'ru' ? 'manifest_ru.json' : 'manifest.json'}`;
}

export class AudioLoader {
  private readonly context: AudioContext;
  private readonly cache = new Map<string, AudioBuffer>();
  private readonly inflight = new Map<string, Promise<AudioBuffer | null>>();
  private readonly failed = new Set<string>();
  private readonly maxCacheEntries: number;
  private readonly maxConcurrency: number;
  private activeCount = 0;
  private readonly queue: Array<() => void> = [];

  constructor(context: AudioContext, maxCacheEntries = 260, maxConcurrency = 5) {
    this.context = context;
    this.maxCacheEntries = maxCacheEntries;
    this.maxConcurrency = maxConcurrency;
  }

  getCached(relPath: string): AudioBuffer | null {
    const hit = this.cache.get(relPath);
    if (!hit) return null;
    // Refresh LRU order
    this.cache.delete(relPath);
    this.cache.set(relPath, hit);
    return hit;
  }

  hasFailed(relPath: string): boolean {
    return this.failed.has(relPath);
  }

  async load(relPath: string): Promise<AudioBuffer | null> {
    const cached = this.getCached(relPath);
    if (cached) return cached;
    if (this.failed.has(relPath)) return null;

    const existing = this.inflight.get(relPath);
    if (existing) return existing;

    const task = this.enqueue(async () => {
      const url = resolveAssetUrl(relPath);
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const resp = await fetch(url);
          if (!resp.ok) {
            if (resp.status === 404) {
              this.failed.add(relPath);
              return null;
            }
            throw new Error(`HTTP ${resp.status}`);
          }
          const arrayBuf = await resp.arrayBuffer();
          const audioBuf = await this.context.decodeAudioData(arrayBuf.slice(0));
          this.setCached(relPath, audioBuf);
          return audioBuf;
        } catch (err) {
          if (attempt === 1) {
            console.warn(`[AudioLoader] Failed to load "${relPath}":`, err);
            // Do not permanently blacklist transient/background network errors (e.g. screen off)
            return null;
          }
        }
      }
      return null;
    });

    this.inflight.set(relPath, task);
    try {
      return await task;
    } finally {
      this.inflight.delete(relPath);
    }
  }

  async preload(relPaths: readonly string[]): Promise<void> {
    const unique = [...new Set(relPaths)];
    await Promise.all(unique.map((p) => this.load(p)));
  }

  private setCached(key: string, buffer: AudioBuffer) {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.maxCacheEntries) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) {
        this.cache.delete(oldestKey);
      }
    }
    this.cache.set(key, buffer);
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const run = () => {
        this.activeCount++;
        fn()
          .then(resolve, reject)
          .finally(() => {
            this.activeCount--;
            const next = this.queue.shift();
            if (next) next();
          });
      };

      if (this.activeCount < this.maxConcurrency) {
        run();
      } else {
        this.queue.push(run);
      }
    });
  }
}
