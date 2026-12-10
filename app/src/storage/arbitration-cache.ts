import type {PlannerDB} from './db';
import {
  ARBITRATION_CACHE_TTL_MS,
  parseArbitrationCsv,
  type ArbitrationNodeMeta,
  type ArbitrationScheduleSnapshot,
} from '../domain/arbitration';

export const ARBITRATION_CACHE_KEY = 'arbitration-schedule:v1';

export const ARBITRATION_DATA_BASES = [
  'https://zjm960929.github.io/warframe-nexus/data/',
  'https://cdn.jsdelivr.net/gh/zjm960929/warframe-nexus@main/docs/data/',
] as const;

export async function loadArbitrationCache(db?: PlannerDB): Promise<ArbitrationScheduleSnapshot | null> {
  if (!db || db.unavailable) return null;
  try {
    const row = await db.meta.get(ARBITRATION_CACHE_KEY);
    if (!row || !row.value || typeof row.value !== 'object') return null;
    const snap = row.value as ArbitrationScheduleSnapshot;
    if (snap.schemaVersion !== 1 || !Array.isArray(snap.entries)) return null;
    return snap;
  } catch {
    return null;
  }
}

export async function saveArbitrationCache(
  db: PlannerDB | undefined,
  snapshot: ArbitrationScheduleSnapshot,
): Promise<void> {
  if (!db || db.unavailable) return;
  await db.meta.put({key: ARBITRATION_CACHE_KEY, value: snapshot});
}

export interface ArbitrationFetchOptions {
  fetcher?: typeof fetch;
  timeoutMs?: number;
  forceRefresh?: boolean;
  now?: () => Date;
}

async function fetchBodyWithTimeout<T>(
  url: string,
  fetcher: typeof fetch,
  timeoutMs: number,
  parse: (res: Response) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetcher(url, {
      method: 'GET',
      credentials: 'omit',
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await parse(res);
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchAndCacheArbitration(
  db?: PlannerDB,
  options: ArbitrationFetchOptions = {},
): Promise<{snapshot: ArbitrationScheduleSnapshot; fromCache: boolean; staleFallback: boolean}> {
  const nowDate = options.now?.() ?? new Date();
  const nowMs = nowDate.getTime();
  const existing = await loadArbitrationCache(db);

  if (!options.forceRefresh && existing && Date.parse(existing.expiresAt) > nowMs) {
    return {snapshot: existing, fromCache: true, staleFallback: false};
  }

  const fetcher = options.fetcher ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? 15000;
  let lastError: unknown = null;

  for (const base of ARBITRATION_DATA_BASES) {
    try {
      const [csvText, nodeMeta] = await Promise.all([
        fetchBodyWithTimeout(`${base}arbitration-schedule.csv`, fetcher, timeoutMs, r => r.text()),
        fetchBodyWithTimeout(
          `${base}arbitration-node-meta.json`,
          fetcher,
          timeoutMs,
          r => r.json() as Promise<Record<string, ArbitrationNodeMeta>>,
        ),
      ]);
      const entries = parseArbitrationCsv(csvText, {nowMs, trimWindow: true});
      if (entries.length === 0) {
        throw new Error('当前时间窗口内未找到有效仲裁排期条目');
      }
      const snapshot: ArbitrationScheduleSnapshot = {
        schemaVersion: 1,
        fetchedAt: nowDate.toISOString(),
        expiresAt: new Date(nowMs + ARBITRATION_CACHE_TTL_MS).toISOString(),
        sourceBase: base,
        entries,
        nodeMeta: nodeMeta && typeof nodeMeta === 'object' ? nodeMeta : {},
      };
      await saveArbitrationCache(db, snapshot);
      return {snapshot, fromCache: false, staleFallback: false};
    } catch (err) {
      lastError = err;
    }
  }

  if (existing) {
    return {snapshot: existing, fromCache: true, staleFallback: true};
  }
  throw new Error(
    `载入仲裁排期失败：${lastError instanceof Error ? lastError.message : '网络不可用'}`,
    {cause: lastError},
  );
}
