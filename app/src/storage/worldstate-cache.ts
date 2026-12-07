import type {PlannerDB} from './db';
import {
  DEFAULT_WORLDSTATE_TTL_MS,
  WFCD_MIRROR_ENDPOINTS,
  WFCD_PC_ENDPOINT,
  WFCD_PC_FALLBACK_ENDPOINT,
  parseWorldStatePayload,
  type WorldStateSnapshot,
} from '../domain/worldstate';

export const WORLDSTATE_CACHE_KEY = 'worldstate:pc:v1';

export async function loadWorldStateCache(db: PlannerDB): Promise<WorldStateSnapshot | null> {
  if (db.unavailable) return null;
  try {
    const row = await db.meta.get(WORLDSTATE_CACHE_KEY);
    if (!row || !row.value || typeof row.value !== 'object') return null;
    const candidate = row.value as Partial<WorldStateSnapshot>;
    if (candidate.schemaVersion !== 1 || !candidate.meta?.fetchedAt) return null;
    return candidate as WorldStateSnapshot;
  } catch {
    return null;
  }
}

export async function saveWorldStateCache(db: PlannerDB, snapshot: WorldStateSnapshot): Promise<void> {
  if (db.unavailable) return;
  await db.meta.put({key: WORLDSTATE_CACHE_KEY, value: structuredClone(snapshot)});
}

export interface FetchWorldStateOptions {
  endpoint?: string;
  fetcher?: typeof fetch;
  timeoutMs?: number;
  ttlMs?: number;
  now?: () => Date;
}

async function fetchJsonOnce(url: string, fetcher: typeof fetch, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetcher(url, {
      method: 'GET',
      credentials: 'omit',
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('请求超时', {cause: error});
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchAndCacheWorldState(
  db?: PlannerDB,
  options: FetchWorldStateOptions = {},
): Promise<WorldStateSnapshot> {
  const fetcher = options.fetcher ?? globalThis.fetch;
  const ttlMs = options.ttlMs ?? DEFAULT_WORLDSTATE_TTL_MS;
  const nowDate = options.now?.() ?? new Date();
  const nowIso = nowDate.toISOString();
  // Minute-bucket cache buster keeps CDN mirrors fresh without defeating short-term caching.
  const bust = Math.floor(nowDate.getTime() / 60000);

  const candidates: {url: string; sourceUrl: string; timeout: number}[] = options.endpoint
    ? [{url: options.endpoint, sourceUrl: options.endpoint, timeout: options.timeoutMs ?? 12000}]
    : [
        {url: WFCD_PC_ENDPOINT, sourceUrl: WFCD_PC_ENDPOINT, timeout: options.timeoutMs ?? 6000},
        ...WFCD_MIRROR_ENDPOINTS.map(base => ({
          url: `${base}?t=${bust}`,
          sourceUrl: base,
          timeout: options.timeoutMs ?? 8000,
        })),
        {
          url: WFCD_PC_FALLBACK_ENDPOINT,
          sourceUrl: WFCD_PC_FALLBACK_ENDPOINT,
          timeout: options.timeoutMs ?? 8000,
        },
      ];

  let lastError: unknown;
  for (const target of candidates) {
    try {
      const json = await fetchJsonOnce(target.url, fetcher, target.timeout);
      const snapshot = parseWorldStatePayload(json, nowIso, target.sourceUrl, ttlMs);
      if (db && !db.unavailable) {
        await saveWorldStateCache(db, snapshot);
      }
      return snapshot;
    } catch (error) {
      lastError = error;
    }
  }

  const reason = lastError instanceof Error ? lastError.message : String(lastError);
  throw new Error(`直连 WFCD 与加速镜像均未成功（${reason}），已保留上次缓存。`);
}
