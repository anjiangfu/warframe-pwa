import rawCatalog from '../catalog/riven-weapons.v1.json';
import type {RivenWeaponKind} from './riven-evaluator';

export type RivenCategory = 'rifle' | 'shotgun' | 'pistol' | 'melee' | 'archgun' | 'kitgun' | 'zaw';

export interface RivenWeaponEntry {
  zh: string;
  en: string;
  type: RivenCategory;
}

export interface RivenWeaponMatch extends RivenWeaponEntry {
  baseEn: string;
  kind: RivenWeaponKind;
  score: number;
}

export const RIVEN_CATEGORY_LABELS: Record<RivenCategory, string> = {
  rifle: '步枪（Rifle）',
  shotgun: '霰弹枪（Shotgun）',
  pistol: '手枪（Pistol）',
  melee: '近战（Melee）',
  kitgun: '组合枪（Kitgun）',
  zaw: '自制近战（Zaw）',
  archgun: '曲翼枪（Archgun）',
};

const VALID_CATEGORIES = new Set<RivenCategory>([
  'rifle',
  'shotgun',
  'pistol',
  'melee',
  'archgun',
  'kitgun',
  'zaw',
]);

export const RIVEN_WEAPON_CATALOG: RivenWeaponEntry[] = (rawCatalog.weapons as Array<{
  zh: string;
  en: string;
  type: string;
}>)
  .filter(w => VALID_CATEGORIES.has(w.type as RivenCategory))
  .map(w => ({
    zh: w.zh,
    en: w.en,
    type: w.type as RivenCategory,
  }));

export function rivenCategoryToKind(category: RivenCategory): RivenWeaponKind {
  return category === 'melee' || category === 'zaw' ? 'melee' : 'gun';
}

export function stripWeaponVariant(name: string): string {
  return name
    .replace(
      /\b(Prime|Kuva|Tenet|Coda|Wraith|Vandal|Prisma|Dex|Umbra|Mara|Carmine|Synoid|Sancti|Secura|Telos|Rakta|Vaykor|MK1-?)\b/gi,
      '',
    )
    .replace(/\s+/g, ' ')
    .trim();
}

function compactName(value: string): string {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
}

/**
 * Adapted from Warframe Nexus (zjm960929/warframe-nexus, MIT License).
 * Matches either Chinese or English Warframe weapon names, preferring exact matches.
 */
export function findRivenWeapon(query: string): RivenWeaponMatch | null {
  const needle = compactName(query);
  if (!needle) return null;

  let best: RivenWeaponMatch | null = null;

  for (const weapon of RIVEN_WEAPON_CATALOG) {
    const baseEn = stripWeaponVariant(weapon.en) || weapon.en;
    for (const candidate of [weapon.zh, weapon.en, baseEn]) {
      const haystack = compactName(candidate);
      if (!haystack) continue;

      let score = 0;
      if (haystack === needle) {
        // Prefer base (non-variant) entry slightly when matching exact base English name
        score = candidate === weapon.zh || candidate === weapon.en ? 1000 : 960;
        if (weapon.en === baseEn) score += 20;
      } else if (haystack.includes(needle) || needle.includes(haystack)) {
        // Only treat substring as strong match when needle has >= 2 chars
        if (needle.length >= 2 && haystack.length >= 2) {
          score = 100 + Math.min(haystack.length, needle.length) * 4 - Math.abs(haystack.length - needle.length);
        }
      } else if (needle.length >= 3 && haystack.length >= 3) {
        const grams = new Set<string>();
        for (let i = 0; i < needle.length - 1; i += 1) {
          grams.add(needle.slice(i, i + 2));
        }
        let hits = 0;
        for (let i = 0; i < haystack.length - 1; i += 1) {
          if (grams.has(haystack.slice(i, i + 2))) hits += 1;
        }
        const similarity = hits / Math.max(1, grams.size + haystack.length - 1 - hits);
        if (similarity >= 0.45) score = similarity * 100;
      }

      if (score > 0 && (!best || score > best.score)) {
        best = {
          ...weapon,
          baseEn,
          kind: rivenCategoryToKind(weapon.type),
          score,
        };
      }
    }
  }

  return best && best.score >= 55 ? best : null;
}

export function searchRivenWeapons(query: string, limit = 8): RivenWeaponMatch[] {
  const needle = compactName(query);
  if (!needle) return [];

  const matches: RivenWeaponMatch[] = [];
  const seenBase = new Set<string>();

  for (const weapon of RIVEN_WEAPON_CATALOG) {
    const zhCompact = compactName(weapon.zh);
    const enCompact = compactName(weapon.en);
    const baseEn = stripWeaponVariant(weapon.en) || weapon.en;
    const baseCompact = compactName(baseEn);

    let score: number;
    if (zhCompact === needle || enCompact === needle) score = 1000;
    else if (baseCompact === needle) score = 950;
    else if (zhCompact.startsWith(needle) || enCompact.startsWith(needle)) score = 500;
    else if (zhCompact.includes(needle) || enCompact.includes(needle)) score = 300;
    else continue;

    // Prefer base weapon over variant when deduplicating search dropdown
    const isBase = enCompact === baseCompact;
    if (isBase) score += 25;

    const dedupeKey = `${baseCompact}:${weapon.type}`;
    if (seenBase.has(dedupeKey) && !isBase && zhCompact !== needle && enCompact !== needle) {
      continue;
    }
    seenBase.add(dedupeKey);

    matches.push({
      ...weapon,
      baseEn,
      kind: rivenCategoryToKind(weapon.type),
      score,
    });
  }

  return matches
    .sort((a, b) => b.score - a.score || a.en.length - b.en.length)
    .slice(0, limit);
}

/**
 * Resolves a Chinese weapon query (e.g. "托里德", "毒囊双枪", "螺钉步枪") into its official English name
 * for DE Weekly Riven Market, Warframe.Market URLs, and WFCD bilingual fallback search.
 */
export function resolveChineseWeaponToEnglish(query: string): string | null {
  const match = findRivenWeapon(query);
  if (!match) return null;
  return match.baseEn || match.en;
}

/**
 * Resolves an English weapon name (e.g. "Torid", "Acceltra Prime", "Kuva Sobek") into its
 * Chinese WFCD-searchable name (e.g. "托里德", "迅发电浆炮 Prime", "赤毒 鳄神") when an exact match exists.
 */
export function resolveEnglishWeaponToChinese(query: string): string | null {
  const needle = compactName(query);
  if (!needle) return null;
  for (const weapon of RIVEN_WEAPON_CATALOG) {
    if (compactName(weapon.en) === needle) {
      return weapon.zh.replace(/[·・]/g, ' ').replace(/\s+/g, ' ').trim();
    }
  }
  for (const weapon of RIVEN_WEAPON_CATALOG) {
    const baseEn = stripWeaponVariant(weapon.en);
    if (baseEn && compactName(baseEn) === needle && compactName(weapon.en) === needle) {
      return weapon.zh.replace(/[·・]/g, ' ').replace(/\s+/g, ' ').trim();
    }
  }
  return null;
}
