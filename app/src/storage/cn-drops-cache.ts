import type {PlannerDB} from './db';
import {CN_DROPS_TTL_MS,parseCnDropsPayload,type CnDropsSnapshot} from '../domain/cn-drops';

export const CN_DROPS_CACHE_KEY = 'cn-drops-index:v1';

export const CN_DROPS_ENDPOINTS = [
  'https://zjm960929.github.io/warframe-nexus/data/drops.json',
  'https://cdn.jsdelivr.net/gh/zjm960929/warframe-nexus@main/docs/data/drops.json',
] as const;

let memoryCache: CnDropsSnapshot | null = null;

export function resetCnDropsMemoryCache(): void {
  memoryCache = null;
}

export async function loadCnDropsCache(db?: PlannerDB): Promise<CnDropsSnapshot | null> {
  if (memoryCache) return memoryCache;
  if (!db || db.unavailable) return null;
  try {
    const row = await db.meta.get(CN_DROPS_CACHE_KEY);
    if (!row || !row.value || typeof row.value !== 'object') return null;
    const snap = row.value as CnDropsSnapshot;
    if (snap.schemaVersion !== 1 || !Array.isArray(snap.items)) return null;
    memoryCache = snap;
    return snap;
  } catch {
    return null;
  }
}

export async function saveCnDropsCache(db: PlannerDB | undefined, snapshot: CnDropsSnapshot): Promise<void> {
  memoryCache = snapshot;
  if (!db || db.unavailable) return;
  await db.meta.put({key: CN_DROPS_CACHE_KEY, value: snapshot});
}

export async function clearCnDropsCache(db?: PlannerDB): Promise<void> {
  memoryCache = null;
  if (!db || db.unavailable) return;
  await db.meta.delete(CN_DROPS_CACHE_KEY);
}

export interface CnDropsFetchOptions {
  fetcher?: typeof fetch;
  timeoutMs?: number;
  forceRefresh?: boolean;
  now?: () => Date;
}

async function fetchJsonWithTimeout(url: string, fetcher: typeof fetch, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetcher(url, {
      method: 'GET',
      credentials: 'omit',
      headers: {Accept: 'application/json'},
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchAndCacheCnDrops(
  db?: PlannerDB,
  options: CnDropsFetchOptions = {},
): Promise<{snapshot: CnDropsSnapshot; fromCache: boolean; staleFallback: boolean}> {
  const nowDate = options.now?.() ?? new Date();
  const nowMs = nowDate.getTime();
  const existing = await loadCnDropsCache(db);

  if (!options.forceRefresh && existing && Date.parse(existing.expiresAt) > nowMs) {
    return {snapshot: existing, fromCache: true, staleFallback: false};
  }

  const fetcher = options.fetcher ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? 25000;
  let lastError: unknown = null;

  for (const url of CN_DROPS_ENDPOINTS) {
    try {
      const raw = await fetchJsonWithTimeout(url, fetcher, timeoutMs);
      const snapshot = parseCnDropsPayload(raw, nowDate.toISOString(), url, CN_DROPS_TTL_MS);
      await saveCnDropsCache(db, snapshot);
      return {snapshot, fromCache: false, staleFallback: false};
    } catch (err) {
      lastError = err;
    }
  }

  if (existing) {
    return {snapshot: existing, fromCache: true, staleFallback: true};
  }
  throw new Error(
    `下载官方全中文掉落库失败：${lastError instanceof Error ? lastError.message : '网络不可用'}`,
    {cause: lastError},
  );
}
