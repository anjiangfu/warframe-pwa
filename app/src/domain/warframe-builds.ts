import rawModes from '../catalog/game-modes.v1.json';
import rawWarframes from '../catalog/warframe-builds.v1.json';
import type {IncarnonSlot} from './incarnon-guides';
import {normalizeWeaponFamilyStem} from './weapon-builds';

export type WarframeRole =
  | '枪架'
  | '刀架'
  | '技能清图'
  | '生存不死'
  | '刷材摸尸'
  | '挂机控场'
  | '跑图速刷'
  | '辅助回蓝';

export interface WarframeWeaponSynergy {
  english: string;
  nameZh: string;
  reason: string;
}

export interface WarframeBuildGuide {
  id: string;
  english: string;
  nameZh: string;
  aliases: string[];
  recommendedVariant: string;
  roles: WarframeRole[];
  platformType: string;
  statPriority: string;
  buildDirection: string;
  coreMods: string[];
  arcanes: string;
  helminth: string;
  archonShards: string;
  recommendedWeapons: WarframeWeaponSynergy[];
  bestModes: string[];
  sourceUrl: string;
}

export type GameModeTier = '终局周常' | '核心日常' | '资源与养成' | '高难挑战';

export interface ModeWarframePick {
  warframeEn: string;
  warframeZh: string;
  role: string;
  reason: string;
}

export interface GameModeGuide {
  id: string;
  nameZh: string;
  nameEn: string;
  tier: GameModeTier;
  unlockHint: string;
  gameplay: string;
  missionStructure: string;
  rewards: string[];
  recommendedWarframes: ModeWarframePick[];
  tips: string;
  sourceUrl: string;
}

export interface WeaponWarframeSynergyHit {
  warframeId: string;
  warframeEn: string;
  warframeZh: string;
  platformType: string;
  roles: WarframeRole[];
  reason: string;
  isSpecific: boolean;
}

export const WARFRAME_BUILD_META = {
  catalogVersion: rawWarframes.catalogVersion,
  checkedAt: rawWarframes.checkedAt,
  sourceUrl: rawWarframes.sourceUrl,
  note: rawWarframes.note,
};

export const GAME_MODE_META = {
  catalogVersion: rawModes.catalogVersion,
  checkedAt: rawModes.checkedAt,
  sourceUrl: rawModes.sourceUrl,
  note: rawModes.note,
};

export const WARFRAME_BUILDS: WarframeBuildGuide[] = rawWarframes.warframes as WarframeBuildGuide[];
export const GAME_MODES: GameModeGuide[] = rawModes.modes as GameModeGuide[];

export const WARFRAME_ROLE_FILTERS: readonly ('all' | WarframeRole)[] = [
  'all',
  '枪架',
  '刀架',
  '技能清图',
  '生存不死',
  '刷材摸尸',
  '挂机控场',
  '跑图速刷',
  '辅助回蓝',
];

export const GAME_MODE_TIER_FILTERS: readonly ('all' | GameModeTier)[] = [
  'all',
  '终局周常',
  '核心日常',
  '资源与养成',
  '高难挑战',
];

function normWarframeName(raw: string): string {
  return raw
    .replace(/\b(Prime|Umbra)\b/gi, '')
    .replace(/(圣装|Prime|Umbra)/gi, '')
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
}

/**
 * Matches a Warframe by Chinese name, English name, Prime suffix, or common community alias
 * (e.g. "毒妈", "Saryn Prime", "小花", "Kullervo", "摸尸").
 */
export function findWarframeBuild(
  nameZh: string,
  englishName?: string | null,
): WarframeBuildGuide | null {
  const candidates = [nameZh, englishName ?? ''].map(normWarframeName).filter(Boolean);
  if (candidates.length === 0) return null;

  for (const wf of WARFRAME_BUILDS) {
    const keys = [wf.english, wf.nameZh, ...wf.aliases].map(normWarframeName).filter(Boolean);
    for (const c of candidates) {
      if (keys.includes(c)) return wf;
    }
  }
  return null;
}

export function filterWarframeBuilds(
  query: string,
  role: 'all' | WarframeRole = 'all',
): WarframeBuildGuide[] {
  const q = query.trim().toLowerCase();
  const qNorm = normWarframeName(q);
  const matched = WARFRAME_BUILDS.filter(wf => {
    if (role !== 'all' && !wf.roles.includes(role)) return false;
    if (!q) return true;
    const hay = [
      wf.nameZh,
      wf.english,
      wf.aliases.join(' '),
      wf.recommendedVariant,
      wf.platformType,
      wf.roles.join(' '),
      wf.buildDirection,
      wf.helminth,
      wf.arcanes,
      wf.coreMods.join(' '),
      wf.recommendedWeapons.map(w => `${w.nameZh} ${w.english} ${w.reason}`).join(' '),
      wf.bestModes.join(' '),
    ]
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });

  if (!qNorm) return matched;
  return matched.sort((a, b) => {
    const score = (wf: WarframeBuildGuide) => {
      const keys = [wf.english, wf.nameZh, ...wf.aliases].map(normWarframeName);
      if (keys.includes(qNorm)) return 0;
      if (keys.some(k => k.startsWith(qNorm))) return 1;
      return 2;
    };
    return score(a) - score(b);
  });
}

const UNIVERSAL_GUN_PLATFORMS: Array<{en: string; fallbackReason: string}> = [
  {en: 'Rhino', fallbackReason: '原版高倍率战吼（全武器通用乘区+异常双算）+ 铁皮免伤免控，任何枪械都能直接起飞。'},
  {en: 'Mirage', fallbackReason: '1 技能分身 + 3 技能黯然失色高额武器倍率，通用枪械爆发增伤天花板。'},
  {en: 'Revenant', fallbackReason: '2 技能绝对无敌站桩，移植战吼/滋养后适配任意高火力主副武器。'},
];

const UNIVERSAL_MELEE_PLATFORMS: Array<{en: string; fallbackReason: string}> = [
  {en: 'Kullervo', fallbackReason: '1 技能瞬移重击附加超高固定近战暴击率，3 技能锁链连伤，几乎把所有近战拉成满屏红暴。'},
  {en: 'Gauss', fallbackReason: '4 技能赤限大幅拉满近战攻速与生存减伤，通用近战手感大幅跃升。'},
  {en: 'Volt', fallbackReason: '2 技能极速近战攻速 + 1 技能电击奇兵附电，通用触发「近战·影响」电链。'},
];

/**
 * Bidirectional weapon -> warframe reverse synergy lookup.
 * Returns explicit curated Warframe pairings first ("绝配"), and supplements with universal
 * gun/melee platforms ("通用枪/刀架") when fewer than 2 explicit pairings exist.
 */
export function findSynergisticWarframesForWeapon(
  weaponNameZh: string,
  weaponEnglish: string | null | undefined,
  slot: IncarnonSlot,
): WeaponWarframeSynergyHit[] {
  const stems = new Set(
    [weaponNameZh, weaponEnglish ?? ''].map(normalizeWeaponFamilyStem).filter(Boolean),
  );
  const hits: WeaponWarframeSynergyHit[] = [];
  const seenWf = new Set<string>();

  if (stems.size > 0) {
    for (const wf of WARFRAME_BUILDS) {
      for (const w of wf.recommendedWeapons) {
        const enStem = normalizeWeaponFamilyStem(w.english);
        const zhStem = normalizeWeaponFamilyStem(w.nameZh);
        if ((enStem && stems.has(enStem)) || (zhStem && stems.has(zhStem))) {
          if (!seenWf.has(wf.id)) {
            seenWf.add(wf.id);
            hits.push({
              warframeId: wf.id,
              warframeEn: wf.english,
              warframeZh: wf.nameZh,
              platformType: wf.platformType,
              roles: wf.roles,
              reason: w.reason,
              isSpecific: true,
            });
          }
          break;
        }
      }
    }
  }

  // Supplement with universal gun/melee platforms if fewer than 2 explicit curated pairings
  if (hits.length < 2) {
    const defaults = slot === 'melee' ? UNIVERSAL_MELEE_PLATFORMS : UNIVERSAL_GUN_PLATFORMS;
    for (const item of defaults) {
      const wf = WARFRAME_BUILDS.find(w => w.english === item.en);
      if (wf && !seenWf.has(wf.id)) {
        seenWf.add(wf.id);
        hits.push({
          warframeId: wf.id,
          warframeEn: wf.english,
          warframeZh: wf.nameZh,
          platformType: wf.platformType,
          roles: wf.roles,
          reason: item.fallbackReason,
          isSpecific: false,
        });
      }
      if (hits.length >= 3) break;
    }
  }

  return hits;
}

export function modeLabelToSearchKeyword(label: string): string {
  const s = label.trim();
  if (s.includes('回廊') || s.includes('钢铁之路')) return '钢铁之路';
  if (s.includes('科研')) return '深层科研';
  if (s.includes('仲裁')) return '仲裁';
  if (s.includes('执刑官')) return '执刑官';
  if (s.includes('裂隙')) return '虚空裂隙';
  if (s.includes('突击')) return '突击';
  if (s.includes('中断')) return '中断';
  if (s.includes('玄骸') || s.includes('终幕') || s.includes('姐妹')) return '赤毒玄骸';
  if (s.includes('圣殿') || s.includes('ESO')) return '精英圣殿突袭';
  if (s.includes('三傻') || s.includes('夜灵') || s.includes('收割者')) return '夜灵三傻';
  if (s.includes('刷材') || s.includes('资源')) return '刷材料';
  return s.replace(/（.*）/, '');
}

export function filterGameModes(
  query: string,
  tier: 'all' | GameModeTier = 'all',
): GameModeGuide[] {
  const q = query.trim().toLowerCase();
  const matched = GAME_MODES.filter(mode => {
    if (tier !== 'all' && mode.tier !== tier) return false;
    if (!q) return true;
    const hay = [
      mode.nameZh,
      mode.nameEn,
      mode.tier,
      mode.unlockHint,
      mode.gameplay,
      mode.missionStructure,
      mode.rewards.join(' '),
      mode.tips,
      mode.recommendedWarframes.map(w => `${w.warframeZh} ${w.warframeEn} ${w.role} ${w.reason}`).join(' '),
    ]
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });

  if (!q) return matched;
  return matched.sort((a, b) => {
    const score = (m: GameModeGuide) => {
      const zh = m.nameZh.toLowerCase();
      const en = m.nameEn.toLowerCase();
      if (zh.startsWith(q) || en.startsWith(q)) return 0;
      if (zh.includes(q) || en.includes(q)) return 1;
      return 2;
    };
    return score(a) - score(b);
  });
}
