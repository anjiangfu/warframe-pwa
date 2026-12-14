import {
  resolveChineseWeaponToEnglish,
  resolveEnglishWeaponToChinese,
} from '../domain/riven-weapons';
import type {PlannerDB} from './db';
import {
  LIVE_WIKI_CACHE_TTL_MS,
  WFCD_DROPS_BASE,
  WFCD_ITEMS_BASE,
  parseLiveDropsPayload,
  parseLiveItemsPayload,
  type LiveDropRow,
  type LiveSearchResult,
} from '../domain/live-wiki';

export const LIVE_WIKI_CACHE_KEY = 'live-wiki-cache:v1';
const MAX_CACHED_QUERIES = 30;
const HAS_CJK = /[\u4e00-\u9fff]/;

// Warframes keep English names inside WFCD's zh dataset (with Chinese descriptions & components),
// while players search by Chinese nicknames or official translations.
const WARFRAME_ZH_TO_EN: Record<string, string> = {
  毒妈: 'Saryn',
  剧毒之触: 'Saryn',
  萨琳: 'Saryn',
  小丑: 'Mirage',
  幻影: 'Mirage',
  刀哥: 'Kullervo',
  刀男: 'Kullervo',
  库勒沃: 'Kullervo',
  刑具甲: 'Kullervo',
  高斯: 'Gauss',
  花甲: 'Wisp',
  小花: 'Wisp',
  幽灵: 'Wisp',
  电男: 'Volt',
  伏特: 'Volt',
  牛甲: 'Rhino',
  犀牛: 'Rhino',
  夜灵甲: 'Revenant',
  亡魂: 'Revenant',
  不死甲: 'Revenant',
  鬼甲: 'Revenant',
  主教: 'Harrow',
  鸟姐: 'Zephyr',
  微风: 'Zephyr',
  磁妹: 'Mag',
  狼妹: 'Voruna',
  沃鲁娜: 'Voruna',
  但丁: 'Dante',
  女枪: 'Mesa',
  猫甲: 'Khora',
  科拉: 'Khora',
  摸尸: 'Nekros',
  冥河夜神: 'Nekros',
  亡灵: 'Nekros',
  诺娃: 'Nova',
  加速娃: 'Nova',
  减速娃: 'Nova',
  冰男: 'Frost',
  蝶妹: 'Titania',
  蝶甲: 'Titania',
  猴子: 'Wukong',
  悟空: 'Wukong',
  音甲: 'Octavia',
  船长: 'Sevagoth',
  塞瓦格斯: 'Sevagoth',
  老九: 'Cyte-09',
  狙男: 'Cyte-09',
  狙击甲: 'Cyte-09',
  '赛特-09': 'Cyte-09',
  昆西: 'Cyte-09',
  水男: 'Hydroid',
  肥宅: 'Grendel',
  格伦德尔: 'Grendel',
  骨甲: 'Xaku',
  扎库: 'Xaku',
  茶妹: 'Protea',
  普罗蒂娅: 'Protea',
  姐贵: 'Hildryn',
  母牛: 'Hildryn',
  盾妈: 'Hildryn',
  希尔德林: 'Hildryn',
  音妈: 'Banshee',
  女妖: 'Banshee',
  斯巴达: 'Styanax',
  蛇甲: 'Lavos',
  血妈: 'Garuda',
  瓦喵: 'Valkyr',
  奶妈: 'Trinity',
  奶爸: 'Oberon',
  草爹: 'Oberon',
  鹿男: 'Oberon',
  火鸡: 'Ember',
  电妹: 'Gyre',
  哪吒: 'Nezha',
  龙甲: 'Chroma',
  龙王: 'Chroma',
  蛆甲: 'Nidus',
  弓妹: 'Ivara',
  洛基: 'Loki',
  灰烬: 'Ash',
  咖喱: 'Excalibur',
  圣剑: 'Excalibur',
  玉甲: 'Jade',
  翡翠: 'Jade',
  水晶妹: 'Citrine',
  小明: 'Limbo',
  李明博: 'Limbo',
  工程: 'Vauban',
  阴阳: 'Equinox',
  脑妹: 'Nyx',
  // 2025-2026 新战甲 (Update 38.5 ~ Update 42 灰机维基核验译名 + 俗称)
  坦普尔: 'Temple',
  弗莱尔: 'Temple',
  摇滚甲: 'Temple',
  吉他甲: 'Temple',
  奥拉克西亚: 'Oraxia',
  织蛛: 'Oraxia',
  蜘蛛甲: 'Oraxia',
  诺科: 'Nokko',
  蘑菇甲: 'Nokko',
  蕈菇甲: 'Nokko',
  乌利尔: 'Uriel',
  福莉: 'Follie',
  绘影者: 'Follie',
  墨甲: 'Follie',
};

// Common companion / vehicle Chinese names -> English fallback for WFCD
const COMPANION_ZH_TO_EN: Record<string, string> = {
  鹦鹉螺: 'Nautilus',
  虚空锐将: 'Voidrig',
  骨骸寡妇: 'Bonewidow',
  玛索隆: 'Mausolon',
  阿梅莎: 'Amesha',
  鞘翅: 'Itzal',
  搬运者: 'Carrier',
  太阳神: 'Helios',
  死亡魔方: 'Dethcube',
  蛟龙: 'Wyrm',
  猎犬: 'Hound',
  铁甲狐帕菲拉: 'Panzer Vulpaphyla',
  笑面库娃: 'Smeeta Kavat',
  阿达扎库娃: 'Adarza Kavat',
  维尔格拉斯: 'Verglas',
  塔兹科: 'Tazicor',
};

type CacheMap = Record<string, LiveSearchResult>;

function normKey(q: string): string {
  return q.trim().toLowerCase();
}

function normalizeZhQuery(q: string): string {
  return q.replace(/[·・]/g, ' ').replace(/\s+/g, ' ').trim();
}

function resolveWarframeEnFromZh(query: string): string | null {
  const cleaned = query.trim();
  const hasPrime = /\bprime\b/i.test(cleaned) || /[（(]\s*prime\s*[）)]/i.test(cleaned) || /\s*p$/i.test(cleaned);
  // Strip parenthetical qualifiers like "毒妈（Prime）" or "毒妈（Saryn）" and trailing Prime/P markers
  const base = cleaned
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/\s*prime\s*/gi, '')
    .replace(/\s+p$/i, '')
    .replace(/p$/i, '')
    .trim();
  const mapped = WARFRAME_ZH_TO_EN[base];
  if (!mapped) return null;
  return hasPrime ? `${mapped} Prime` : mapped;
}

function buildPlanCacheKey(
  query: string,
  plan: {primaryTerm: string; primaryLang: 'zh' | 'en'},
): string {
  return `${normKey(query)}::${plan.primaryLang}:${plan.primaryTerm.toLowerCase()}`;
}

function hasDirectItemMatch(items: LiveSearchResult['items'], terms: string[]): boolean {
  const needles = terms
    .map(t => t.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, ''))
    .filter(n => n.length >= 2);
  if (needles.length === 0) return items.length > 0;
  return items.some(item => {
    const hay = `${item.name} ${item.englishName ?? ''}`
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
    return needles.some(n => hay.includes(n));
  });
}

export function resolveLiveWikiQueryPlan(rawQuery: string): {
  primaryTerm: string;
  primaryLang: 'zh' | 'en';
  fallbackTerm: string;
  fallbackLang: 'zh' | 'en';
} {
  const query = rawQuery.trim();
  const isZh = HAS_CJK.test(query);

  if (isZh) {
    // 1. Check Warframe nickname/official Chinese name (WFCD zh indexes Warframes by English name!)
    const wfEn = resolveWarframeEnFromZh(query);
    if (wfEn) {
      return {
        primaryTerm: wfEn,
        primaryLang: 'zh',
        fallbackTerm: wfEn,
        fallbackLang: 'en',
      };
    }

    // 2. Normal Chinese query (weapon, material, mod, companion): normalize "赤毒·鳄神" -> "赤毒 鳄神"
    const normalizedZh = normalizeZhQuery(query);
    const companionBase = normalizedZh.replace(/\s*prime\s*/i, '').trim();
    const mappedCompanion = COMPANION_ZH_TO_EN[companionBase];
    const mappedWeapon = resolveChineseWeaponToEnglish(normalizedZh);
    const fallbackEn = mappedCompanion
      ? /\bprime\b/i.test(normalizedZh)
        ? `${mappedCompanion} Prime`
        : mappedCompanion
      : mappedWeapon ?? normalizedZh;

    return {
      primaryTerm: normalizedZh,
      primaryLang: 'zh',
      fallbackTerm: fallbackEn,
      fallbackLang: 'en',
    };
  }

  // English input: if we know its exact Chinese weapon name, query WFCD zh FIRST for localized Chinese results;
  // always pass explicit ?language=en on fallback so browser Accept-Language: zh-CN never returns empty []!
  const mappedZh = resolveEnglishWeaponToChinese(query);
  if (mappedZh) {
    return {
      primaryTerm: mappedZh,
      primaryLang: 'zh',
      fallbackTerm: query,
      fallbackLang: 'en',
    };
  }

  // English Warframe or item name: query explicit ?language=en first, fallback ?language=zh
  return {
    primaryTerm: query,
    primaryLang: 'en',
    fallbackTerm: query,
    fallbackLang: 'zh',
  };
}

export async function loadLiveWikiCacheMap(db?: PlannerDB): Promise<CacheMap> {
  if (!db || db.unavailable) return {};
  try {
    const row = await db.meta.get(LIVE_WIKI_CACHE_KEY);
    if (!row || !row.value || typeof row.value !== 'object' || Array.isArray(row.value)) return {};
    return row.value as CacheMap;
  } catch {
    return {};
  }
}

export async function saveLiveWikiCacheEntry(
  db: PlannerDB | undefined,
  entry: LiveSearchResult,
  cacheKey?: string,
): Promise<void> {
  if (!db || db.unavailable) return;
  const map = await loadLiveWikiCacheMap(db);
  map[cacheKey ?? normKey(entry.query)] = entry;
  const sortedKeys = Object.keys(map).sort((a, b) =>
    (map[b]?.fetchedAt ?? '').localeCompare(map[a]?.fetchedAt ?? ''),
  );
  const trimmed: CacheMap = {};
  for (const k of sortedKeys.slice(0, MAX_CACHED_QUERIES)) {
    trimmed[k] = map[k];
  }
  await db.meta.put({key: LIVE_WIKI_CACHE_KEY, value: trimmed});
}

export async function loadRecentWikiEntries(db?: PlannerDB): Promise<LiveSearchResult[]> {
  const map = await loadLiveWikiCacheMap(db);
  return Object.values(map)
    .sort((a, b) => b.fetchedAt.localeCompare(a.fetchedAt))
    .slice(0, 12);
}

/**
 * Clears cached 24h LiveWiki search entries after a Warframe patch/hotfix so the next lookup
 * fetches fresh weapon stats and Riven dispositions (never touches user profiles).
 */
export async function clearLiveWikiCache(db?: PlannerDB): Promise<void> {
  if (!db || db.unavailable) return;
  try {
    await db.meta.delete(LIVE_WIKI_CACHE_KEY);
  } catch {
    // ignore storage errors on degraded browsers
  }
}

export interface LiveFetchOptions {
  fetcher?: typeof fetch;
  timeoutMs?: number;
  forceRefresh?: boolean;
  now?: () => Date;
}

async function fetchJson(url: string, fetcher: typeof fetch, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetcher(url, {
      method: 'GET',
      credentials: 'omit',
      headers: {Accept: 'application/json'},
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`WFCD 查询失败（HTTP ${res.status}）`);
    return await res.json();
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('WFCD 查询超时，请稍后重试。', {cause: error});
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function buildItemsUrl(term: string, lang: 'zh' | 'en'): string {
  // Always include explicit ?language=zh or ?language=en so browser Accept-Language: zh-CN
  // never overrides English lookups and causes empty [] responses.
  return `${WFCD_ITEMS_BASE}${encodeURIComponent(term)}?language=${lang}`;
}

export async function searchLiveItems(
  rawQuery: string,
  db?: PlannerDB,
  options: LiveFetchOptions = {},
): Promise<{result: LiveSearchResult; fromCache: boolean; staleFallback: boolean}> {
  const query = rawQuery.trim();
  if (!query) throw new Error('请输入要搜索的战甲、武器、材料、MOD 或遗物名称');

  const plan = resolveLiveWikiQueryPlan(query);
  const key = buildPlanCacheKey(query, plan);
  const nowDate = options.now?.() ?? new Date();
  const nowMs = nowDate.getTime();
  const cacheMap = await loadLiveWikiCacheMap(db);
  const cached = cacheMap[key] ?? cacheMap[normKey(query)];

  // Never serve stale/old 0-result cached entries so fixed queries immediately fetch fresh data.
  if (
    !options.forceRefresh &&
    cached &&
    cached.items.length > 0 &&
    Date.parse(cached.expiresAt) > nowMs
  ) {
    return {result: cached, fromCache: true, staleFallback: false};
  }

  const fetcher = options.fetcher ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? 12000;

  try {
    let items = parseLiveItemsPayload(
      await fetchJson(buildItemsUrl(plan.primaryTerm, plan.primaryLang), fetcher, timeoutMs),
    );
    let usedLang: 'zh' | 'en' = plan.primaryLang;

    const primaryMatchedDirectly =
      items.length > 0 && hasDirectItemMatch(items, [query, plan.primaryTerm, plan.fallbackTerm]);

    if (items.length === 0 || !primaryMatchedDirectly) {
      const fallbackItems = parseLiveItemsPayload(
        await fetchJson(buildItemsUrl(plan.fallbackTerm, plan.fallbackLang), fetcher, timeoutMs),
      );
      const fallbackMatchedDirectly =
        fallbackItems.length > 0 &&
        hasDirectItemMatch(fallbackItems, [query, plan.primaryTerm, plan.fallbackTerm]);
      if (items.length === 0 ? fallbackItems.length > 0 : fallbackMatchedDirectly) {
        items = fallbackItems;
        usedLang = plan.fallbackLang;
      }
    }

    const result: LiveSearchResult = {
      query,
      fetchedAt: nowDate.toISOString(),
      expiresAt: new Date(nowMs + LIVE_WIKI_CACHE_TTL_MS).toISOString(),
      sourceLanguage: usedLang,
      items,
    };
    if (items.length > 0) {
      await saveLiveWikiCacheEntry(db, result, key);
    }
    return {result, fromCache: false, staleFallback: false};
  } catch (error) {
    if (cached && cached.items.length > 0) {
      return {result: cached, fromCache: true, staleFallback: true};
    }
    throw error;
  }
}

export async function searchLiveDrops(
  rawQuery: string,
  options: Pick<LiveFetchOptions, 'fetcher' | 'timeoutMs'> = {},
): Promise<LiveDropRow[]> {
  const query = rawQuery.trim();
  if (!query) return [];
  const fetcher = options.fetcher ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? 12000;
  const url = `${WFCD_DROPS_BASE}${encodeURIComponent(query)}`;
  const json = await fetchJson(url, fetcher, timeoutMs);
  return parseLiveDropsPayload(json, 40);
}
