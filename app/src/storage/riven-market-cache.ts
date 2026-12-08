import type {PlannerDB} from './db';
import {
  DE_WEEKLY_RIVENS_URL,
  RIVEN_MARKET_CACHE_TTL_MS,
  parseWeeklyRivensText,
  type RivenMarketSnapshot,
} from '../domain/riven-evaluator';

export const RIVEN_MARKET_CACHE_KEY = 'weekly-rivens-pc:v1';

export async function loadRivenMarketCache(db?: PlannerDB): Promise<RivenMarketSnapshot | null> {
  if (!db || db.unavailable) return null;
  try {
    const row = await db.meta.get(RIVEN_MARKET_CACHE_KEY);
    if (!row || !row.value || typeof row.value !== 'object') return null;
    const candidate = row.value as Partial<RivenMarketSnapshot>;
    if (candidate.schemaVersion !== 1 || !candidate.weapons) return null;
    return candidate as RivenMarketSnapshot;
  } catch {
    return null;
  }
}

export async function saveRivenMarketCache(
  db: PlannerDB | undefined,
  snapshot: RivenMarketSnapshot,
): Promise<void> {
  if (!db || db.unavailable) return;
  await db.meta.put({key: RIVEN_MARKET_CACHE_KEY, value: structuredClone(snapshot)});
}

export interface FetchRivenMarketOptions {
  fetcher?: typeof fetch;
  timeoutMs?: number;
  forceRefresh?: boolean;
  now?: () => Date;
}

export async function fetchAndCacheRivenMarket(
  db?: PlannerDB,
  options: FetchRivenMarketOptions = {},
): Promise<{snapshot: RivenMarketSnapshot; fromCache: boolean; staleFallback: boolean}> {
  const nowDate = options.now?.() ?? new Date();
  const nowMs = nowDate.getTime();
  const cached = await loadRivenMarketCache(db);

  if (!options.forceRefresh && cached && Date.parse(cached.expiresAt) > nowMs) {
    return {snapshot: cached, fromCache: true, staleFallback: false};
  }

  const fetcher = options.fetcher ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? 15000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetcher(DE_WEEKLY_RIVENS_URL, {
      method: 'GET',
      credentials: 'omit',
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`DE 紫卡行情请求失败（HTTP ${res.status}）`);
    const rawText = await res.text();
    const snapshot = parseWeeklyRivensText(
      rawText,
      nowDate.toISOString(),
      DE_WEEKLY_RIVENS_URL,
      RIVEN_MARKET_CACHE_TTL_MS,
    );
    if (snapshot.totalWeapons === 0) {
      throw new Error('DE 紫卡行情数据为空或格式变更');
    }
    await saveRivenMarketCache(db, snapshot);
    return {snapshot, fromCache: false, staleFallback: false};
  } catch (error) {
    if (cached) {
      return {snapshot: cached, fromCache: true, staleFallback: true};
    }
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('DE 官方紫卡行情同步超时，请确认网络或稍后重试。', {cause: error});
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
