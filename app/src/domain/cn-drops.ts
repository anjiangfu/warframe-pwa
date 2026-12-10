import {resolveChineseWeaponToEnglish} from './riven-weapons';

export const CN_DROPS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface CnDropSource {
  source: string;
  sourceZh: string;
  chance: number;
  rarity: string;
  dropChance: number | null;
  category: string;
  categoryZh: string;
}

export interface CnDropItem {
  en: string;
  zh: string;
  sources: CnDropSource[];
}

export interface CnDropsSnapshot {
  schemaVersion: 1;
  fetchedAt: string;
  expiresAt: string;
  sourceUrl: string;
  officialLastUpdate: string | null;
  totalItems: number;
  totalRecords: number;
  items: CnDropItem[];
}

export type CnDropCategoryFilter = 'all' | 'missions' | 'relics' | 'enemies' | 'bounties' | 'blueprints';

export const CN_DROP_CATEGORY_LABELS: Record<CnDropCategoryFilter, string> = {
  all: '全部来源',
  missions: '星图任务',
  relics: '虚空遗物',
  enemies: '敌人掉落',
  bounties: '赏金任务',
  blueprints: '蓝图与部件',
};

const RARITY_ZH: Record<string, string> = {
  common: '常见',
  uncommon: '罕见',
  rare: '稀有',
  legendary: '传说',
};

export function translateRarityZh(rarity: string): string {
  return RARITY_ZH[rarity.trim().toLowerCase()] ?? rarity;
}

function asObj(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

export function parseCnDropsPayload(
  raw: unknown,
  fetchedAt = new Date().toISOString(),
  sourceUrl = 'https://zjm960929.github.io/warframe-nexus/data/drops.json',
  ttlMs = CN_DROPS_TTL_MS,
): CnDropsSnapshot {
  const root = asObj(raw);
  if (!root || !Array.isArray(root.items)) {
    throw new Error('官方中文掉落表数据格式无效');
  }
  const meta = asObj(root.meta);
  const items: CnDropItem[] = [];
  let totalRecords = 0;

  for (const entry of root.items) {
    const obj = asObj(entry);
    if (!obj) continue;
    const en = typeof obj.en === 'string' ? obj.en.trim() : '';
    const zh = typeof obj.zh === 'string' ? obj.zh.trim() : en;
    if (!en && !zh) continue;
    const rawSources = Array.isArray(obj.sources) ? obj.sources : [];
    const sources: CnDropSource[] = [];
    for (const src of rawSources) {
      const row = asObj(src);
      if (!row) continue;
      const source = typeof row.source === 'string' ? row.source.trim() : '';
      const sourceZh = typeof row.sourceZh === 'string' ? row.sourceZh.trim() : source;
      const chance = typeof row.chance === 'number' && Number.isFinite(row.chance) ? row.chance : 0;
      if (!source && !sourceZh) continue;
      sources.push({
        source,
        sourceZh: sourceZh || source,
        chance,
        rarity: typeof row.rarity === 'string' ? row.rarity : '',
        dropChance: typeof row.dropChance === 'number' && Number.isFinite(row.dropChance) ? row.dropChance : null,
        category: typeof row.category === 'string' ? row.category : '',
        categoryZh: typeof row.categoryZh === 'string' ? row.categoryZh : '',
      });
    }
    sources.sort((a, b) => b.chance - a.chance);
    totalRecords += sources.length;
    items.push({en: en || zh, zh: zh || en, sources});
  }

  const fetchedMs = Date.parse(fetchedAt);
  const safeFetched = Number.isFinite(fetchedMs) ? new Date(fetchedMs).toISOString() : new Date().toISOString();
  const expiresAt = new Date((Number.isFinite(fetchedMs) ? fetchedMs : Date.now()) + ttlMs).toISOString();

  return {
    schemaVersion: 1,
    fetchedAt: safeFetched,
    expiresAt,
    sourceUrl,
    officialLastUpdate: typeof meta?.lastUpdate === 'string' ? meta.lastUpdate : null,
    totalItems: items.length,
    totalRecords,
    items,
  };
}

function matchesCategory(src: CnDropSource, filter: CnDropCategoryFilter): boolean {
  if (filter === 'all') return true;
  const text = `${src.category} ${src.categoryZh}`.toLowerCase();
  if (filter === 'missions') return text.includes('mission') || text.includes('任务') || text.includes('sortie') || text.includes('突击');
  if (filter === 'relics') return text.includes('relic') || text.includes('遗物');
  if (filter === 'enemies') return text.includes('enemy') || text.includes('敌人') || text.includes('mod') || text.includes('resource');
  if (filter === 'bounties') return text.includes('bount') || text.includes('赏金') || text.includes('syndicate');
  if (filter === 'blueprints') return text.includes('blueprint') || text.includes('蓝图') || text.includes('part');
  return true;
}

export function searchCnDrops(
  snapshot: CnDropsSnapshot | null,
  rawQuery: string,
  category: CnDropCategoryFilter = 'all',
  limit = 25,
): CnDropItem[] {
  if (!snapshot) return [];
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];

  const mappedEn = resolveChineseWeaponToEnglish(rawQuery)?.toLowerCase() ?? null;
  const scored: Array<{item: CnDropItem; score: number}> = [];

  for (const item of snapshot.items) {
    const zhLower = item.zh.toLowerCase();
    const enLower = item.en.toLowerCase();
    let score: number;
    if (zhLower === q || enLower === q) score = 1000;
    else if (mappedEn && enLower === mappedEn) score = 950;
    else if (zhLower.startsWith(q) || enLower.startsWith(q)) score = 600;
    else if (zhLower.includes(q) || enLower.includes(q)) score = 350;
    else if (mappedEn && enLower.includes(mappedEn)) score = 300;
    else continue;

    const filteredSources = category === 'all' ? item.sources : item.sources.filter(s => matchesCategory(s, category));
    if (filteredSources.length === 0) continue;

    scored.push({
      item: category === 'all' ? item : {...item, sources: filteredSources},
      score: score - Math.min(80, item.zh.length),
    });
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(s => s.item);
}
