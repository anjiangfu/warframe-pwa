import rawNonIncarnon from '../catalog/weapon-builds.v1.json';
import {
  INCARNON_GUIDES,
  INCARNON_GUIDE_META,
  type IncarnonEvolutionPick,
  type IncarnonSlot,
} from './incarnon-guides';
import type {LiveWikiItem} from './live-wiki';
import {RIVEN_WEAPON_CATALOG,type RivenWeaponEntry} from './riven-weapons';

export type WeaponBuildArchetype = 'prime' | 'adversary' | 'incarnon' | 'special' | 'inferred';

export interface WeaponVariantItem {
  name: string;
  english?: string;
  tag: string;
  note: string;
  tier: 'prime' | 'adversary' | 'special' | 'base' | 'mk1';
}

export interface WeaponBuildGuide {
  id: string;
  english: string;
  nameZh: string;
  slot: IncarnonSlot;
  weaponClass: string;
  archetype: WeaponBuildArchetype;
  recommendedVariant: string;
  variants: WeaponVariantItem[];
  progenitorElement?: string;
  obtainHint: string;
  scenarios: string[];
  scenarioSummary: string;
  evolutions?: IncarnonEvolutionPick[];
  buildDirection: string;
  coreMods: string[];
  arcane: string;
  rivenPriority: string;
  sourceUrl: string;
  isInferred?: boolean;
  unverified?: boolean;
}

export const WEAPON_BUILD_META = {
  catalogVersion: rawNonIncarnon.catalogVersion,
  checkedAt: rawNonIncarnon.checkedAt,
  incarnonCheckedAt: INCARNON_GUIDE_META.checkedAt,
  note: '收录 46 把热门主力武器配卡（涵盖 P 版首选、赤毒/信条/终幕、灵化之源与剧情/特色神器）；全能速查支持对全游戏 600+ 武器自动识别 P 版/强力变体并按实时面板推演通用配卡。',
};

export const WEAPON_ARCHETYPE_LABELS: Record<'all' | Exclude<WeaponBuildArchetype, 'inferred'>, string> = {
  all: '全部版本类型',
  prime: '👑 P 版优先',
  adversary: '☢ 赤毒/信条/终幕',
  incarnon: '⚡ 灵化武器',
  special: '★ 剧情/亡魂/特色',
};

export const WEAPON_SCENARIO_FILTERS = [
  '全部场景',
  '钢铁清图',
  '单体与中断攻坚',
  '双科研与长线',
  '仲裁与生存',
  'Boss与执刑官',
  '重击与辅助',
  '上毒与工具',
] as const;

const EN_VARIANT_RE =
  /\b(Prime|Kuva|Tenet|Coda|Wraith|Vandal|Prisma|Dex|Umbra|Mara|Carmine|Synoid|Sancti|Secura|Telos|Rakta|Vaykor|Dragon|MK1-?)\b/gi;

const ZH_VARIANT_RE =
  /(赤毒·?|信条·?|终幕·?|·?亡魂|·?破坏者|棱晶·?|圣洁·?|勇气·?|终极·?|绯红·?|保障·?|枢议·?|苦痛·?|嫣红·?|龙之|圣装|MK1-?|灵化之源|灵化)/g;

const SPECIAL_STEM_OVERRIDES: Record<string, string> = {
  'dex furis': 'afuris',
  'dex 盗贼双枪': '盗贼双枪',
};

export function normalizeWeaponFamilyStem(raw: string): string {
  const lower = raw.trim().toLowerCase();
  if (SPECIAL_STEM_OVERRIDES[lower]) return SPECIAL_STEM_OVERRIDES[lower];
  return raw
    .replace(EN_VARIANT_RE, '')
    .replace(ZH_VARIANT_RE, '')
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
}

export function classifyVariantTier(en: string, zh = ''): WeaponVariantItem['tier'] {
  if (/\bPrime\b/i.test(en) || /\bPrime\b/i.test(zh) || zh.includes('圣装')) return 'prime';
  if (/\b(Kuva|Tenet|Coda)\b/i.test(en) || /^(赤毒|信条|终幕)/.test(zh)) return 'adversary';
  if (/\bMK1-?/i.test(en) || /^MK1-?/i.test(zh)) return 'mk1';
  if (
    /\b(Wraith|Vandal|Prisma|Sancti|Vaykor|Telos|Rakta|Secura|Synoid|Dex|Umbra|Dragon|Mara|Carmine)\b/i.test(en) ||
    /(亡魂|破坏者|棱晶|圣洁|勇气|终极|绯红|保障|枢议|龙之|Dex|Umbra)/.test(zh)
  ) {
    return 'special';
  }
  return 'base';
}

const TIER_ORDER: Record<WeaponVariantItem['tier'], number> = {
  prime: 0,
  adversary: 1,
  special: 2,
  base: 3,
  mk1: 4,
};

function tierBadge(tier: WeaponVariantItem['tier']): string {
  switch (tier) {
    case 'prime':
      return 'Prime 首选';
    case 'adversary':
      return '强力对手变体';
    case 'special':
      return '强力特化变体';
    case 'mk1':
      return '入门过渡版';
    default:
      return '基础版';
  }
}

function tierNote(tier: WeaponVariantItem['tier']): string {
  switch (tier) {
    case 'prime':
      return '存在 P 版：面板全面强化，建议优先把福马与催化剂投入该版本。';
    case 'adversary':
      return '玄骸/姐妹/终幕高阶版：自带最高 60% 基因元素与 40 级上限，强度显著高于普通版。';
    case 'special':
      return '集团/亡魂/破坏者/棱晶等高阶特化变体，综合强度高于普通版。';
    case 'mk1':
      return '早期新手水段位用，满 30 级后即可替换。';
    default:
      return '基础版本；若上方存在 P 版或强力变体，建议先水满 30 级再把核心极化留给高阶版。';
  }
}

/**
 * Scans the 769-weapon official dictionary to discover ALL variants in the same weapon family
 * (Prime, Kuva, Tenet, Coda, Wraith, Vandal, Prisma, Syndicate, Base) sorted strongest-first.
 */
export function findWeaponFamilyVariants(
  nameZh: string,
  englishName?: string | null,
): WeaponVariantItem[] {
  const stems = new Set(
    [nameZh, englishName ?? '']
      .map(normalizeWeaponFamilyStem)
      .filter(s => s.length >= 2 || (/[\u4e00-\u9fff]/.test(s) && s.length >= 1)),
  );
  if (stems.size === 0) return [];

  const matched: RivenWeaponEntry[] = [];
  const seenEn = new Set<string>();
  for (const w of RIVEN_WEAPON_CATALOG) {
    const enStem = normalizeWeaponFamilyStem(w.en);
    const zhStem = normalizeWeaponFamilyStem(w.zh);
    if ((enStem && stems.has(enStem)) || (zhStem && stems.has(zhStem))) {
      const key = w.en.toLowerCase();
      if (!seenEn.has(key)) {
        seenEn.add(key);
        matched.push(w);
      }
    }
  }

  return matched
    .map(w => {
      const tier = classifyVariantTier(w.en, w.zh);
      return {
        name: `${w.zh}（${w.en}）`,
        english: w.en,
        tag: tierBadge(tier),
        note: tierNote(tier),
        tier,
      };
    })
    .sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier]);
}

export function summarizeVariantAdvice(variants: WeaponVariantItem[]): string | null {
  if (variants.length <= 1) return null;
  const prime = variants.find(v => v.tier === 'prime');
  const adversary = variants.find(v => v.tier === 'adversary');
  const special = variants.find(v => v.tier === 'special');

  if (prime && (adversary || special)) {
    const alt = adversary ?? special!;
    return `多强力版本并存：首选 P 版「${prime.name}」投入配卡；「${alt.name}」亦为强力特化变体，可并列参考。`;
  }
  if (prime) {
    return `存在 P 版：优先推荐直接按「${prime.name}」投入福马与配卡（普通版水满 30 级即可）。`;
  }
  if (adversary && special) {
    return `无 P 版，存在多个高阶变体：优先推荐「${adversary.name}」（自带最高 60% 基因元素），「${special.name}」可作过渡或平替。`;
  }
  if (adversary) {
    return `无 P 版，推荐直接刷取高阶对手版「${adversary.name}」（自带最高 60% 基因元素加成）。`;
  }
  if (special) {
    return `无 P 版，推荐优先使用高阶变体「${special.name}」。`;
  }
  return null;
}

function adaptIncarnonGuides(): WeaponBuildGuide[] {
  return INCARNON_GUIDES.map(g => {
    const fam = findWeaponFamilyVariants(g.nameZh, g.english);
    const hasPrime = fam.some(v => v.tier === 'prime');
    return {
      id: g.id,
      english: g.english,
      nameZh: g.nameZh,
      slot: g.slot,
      weaponClass: g.slot === 'primary' ? '灵化主武器' : g.slot === 'secondary' ? '灵化副武器' : '灵化近战',
      archetype: 'incarnon',
      recommendedVariant: g.recommendedVariant,
      variants:
        fam.length > 0
          ? fam.map(v => ({
              ...v,
              note:
                g.english === 'Magistar' && v.tier === 'base'
                  ? '普通执法者装灵化后的基础暴伤加成高于圣洁版，极致震地伤害首选普通版。'
                  : g.english === 'Magistar' && v.tier === 'special'
                    ? '圣洁·执法者自带重击回血与解异常光环，实战容错率更高；两版都极强。'
                    : v.tier === 'prime'
                      ? '有 P 版优先给 P 版安装灵化之源，基础面板收益最高。'
                      : v.tier === 'special'
                        ? '同样可安装灵化之源，数值各有侧重，可作为 P 版强力替代。'
                        : hasPrime
                          ? '可装灵化之源，但若有 P 版建议优先把灵化底座与福马留给 P 版。'
                          : '无 P 版，直接给本体安装灵化之源即可毕业。',
            }))
          : [
              {
                name: `${g.nameZh}（${g.english}）`,
                english: g.english,
                tag: '灵化载体',
                note: g.recommendedVariant,
                tier: 'base',
              },
            ],
      obtainHint: g.obtainHint,
      scenarios: g.scenarios,
      scenarioSummary: g.scenarioSummary,
      evolutions: g.evolutions,
      buildDirection: g.buildDirection,
      coreMods: g.coreMods,
      arcane: g.arcane,
      rivenPriority: g.rivenPriority,
      sourceUrl: g.sourceUrl,
      unverified: g.unverified,
    };
  });
}

interface RawBuildEntry {
  id: string;
  english: string;
  nameZh: string;
  slot: IncarnonSlot;
  weaponClass: string;
  archetype: Exclude<WeaponBuildArchetype, 'inferred'>;
  recommendedVariant: string;
  variants: Array<{name: string; tag: string; note: string}>;
  progenitorElement?: string;
  obtainHint: string;
  scenarios: string[];
  scenarioSummary: string;
  buildDirection: string;
  coreMods: string[];
  arcane: string;
  rivenPriority: string;
  sourceUrl: string;
}

function adaptCuratedNonIncarnonGuides(): WeaponBuildGuide[] {
  return (rawNonIncarnon.guides as RawBuildEntry[]).map(g => {
    const fam = findWeaponFamilyVariants(g.nameZh, g.english);
    const variants: WeaponVariantItem[] = g.variants.map(v => {
      const enMatch = v.name.match(/（([^）]+)）/);
      const en = enMatch ? enMatch[1].trim() : undefined;
      const tier = classifyVariantTier(en ?? v.name, v.name);
      return {
        name: v.name,
        english: en,
        tag: v.tag,
        note: v.note,
        tier,
      };
    });
    // Append any discovered family variant not already listed (skip MK1 noise)
    for (const f of fam) {
      if (f.tier === 'mk1') continue;
      const exists = variants.some(
        v =>
          (v.english && f.english && v.english.toLowerCase() === f.english.toLowerCase()) ||
          v.name.toLowerCase().includes((f.english ?? '').toLowerCase()),
      );
      if (!exists && f.tier !== 'base') {
        variants.push(f);
      }
    }
    return {
      ...g,
      variants,
    };
  });
}

export const ALL_WEAPON_BUILDS: WeaponBuildGuide[] = [
  ...adaptCuratedNonIncarnonGuides(),
  ...adaptIncarnonGuides(),
];

/**
 * Finds a curated weapon build guide (Incarnon OR Prime/Adversary/Special) by Chinese or English name
 * across all variants of the weapon family.
 */
export function findWeaponBuildGuide(
  nameZh: string,
  englishName?: string | null,
): WeaponBuildGuide | null {
  const candidates = [nameZh, englishName ?? '']
    .map(normalizeWeaponFamilyStem)
    .filter(Boolean);
  if (candidates.length === 0) return null;

  for (const guide of ALL_WEAPON_BUILDS) {
    const enStem = normalizeWeaponFamilyStem(guide.english);
    const zhStem = normalizeWeaponFamilyStem(guide.nameZh);
    for (const c of candidates) {
      if (c === enStem || c === zhStem) return guide;
    }
  }
  return null;
}

export function filterWeaponBuildGuides(
  query: string,
  slot: 'all' | IncarnonSlot = 'all',
  archetype: 'all' | Exclude<WeaponBuildArchetype, 'inferred'> = 'all',
  scenario = '全部场景',
): WeaponBuildGuide[] {
  const q = query.trim().toLowerCase();
  return ALL_WEAPON_BUILDS.filter(g => {
    if (slot !== 'all' && g.slot !== slot) return false;
    if (archetype !== 'all') {
      if (archetype === 'prime') {
        const hasPrime = g.archetype === 'prime' || g.variants.some(v => v.tier === 'prime');
        if (!hasPrime) return false;
      } else if (g.archetype !== archetype) {
        return false;
      }
    }
    if (scenario !== '全部场景' && !g.scenarios.includes(scenario)) return false;
    if (!q) return true;
    const hay = [
      g.nameZh,
      g.english,
      g.weaponClass,
      g.recommendedVariant,
      g.progenitorElement ?? '',
      g.buildDirection,
      g.arcane,
      g.scenarios.join(' '),
      g.scenarioSummary,
      g.variants.map(v => v.name).join(' '),
      g.coreMods.join(' '),
    ]
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });
}

function detectLiveWeaponSlot(item: LiveWikiItem): IncarnonSlot | null {
  if (item.category === 'Primary' || item.category === 'Arch-Gun') return 'primary';
  if (item.category === 'Secondary') return 'secondary';
  if (item.category === 'Melee' || item.category === 'Arch-Melee') return 'melee';
  return null;
}

function isShotgunItem(item: LiveWikiItem): boolean {
  return /shotgun|霰弹/i.test(item.type) || /shotgun/i.test(item.description ?? '');
}

function isGlaiveItem(item: LiveWikiItem): boolean {
  return (
    /glaive|战刃/i.test(item.type) ||
    /\b(glaive|xoris|cerata|falcor|orvius|pathocyst|halikar|kestrel)\b/i.test(item.englishName ?? '')
  );
}

/**
 * Generates an honest, stat-driven universal build blueprint for ANY weapon in LiveWiki
 * that is not in the 46 curated flagship guides, always recommending Prime / strongest family variants.
 */
export function buildWeaponGuideForLiveItem(item: LiveWikiItem): WeaponBuildGuide | null {
  const slot = detectLiveWeaponSlot(item);
  if (!slot) return null;

  const curated = findWeaponBuildGuide(item.name, item.englishName);
  if (curated) return curated;

  const fam = findWeaponFamilyVariants(item.name, item.englishName);
  const topVariant = fam[0];
  const advice = summarizeVariantAdvice(fam);
  const stats = item.weaponStats;
  const crit = stats?.criticalChance ?? null;
  const mult = stats?.criticalMultiplier ?? null;
  const status = stats?.procChance ?? null;
  const hasHighCrit = crit !== null && crit >= 20;
  const hasHighStatus = status !== null && status >= 20;
  const hasAdversary = fam.some(v => v.tier === 'adversary');
  const isArchgun = item.category === 'Arch-Gun';
  const isArchMelee = item.category === 'Arch-Melee';

  const statSummaryParts: string[] = [];
  if (crit !== null) statSummaryParts.push(`暴率 ${crit}%`);
  if (mult !== null) statSummaryParts.push(`暴伤 ${mult}x`);
  if (status !== null) statSummaryParts.push(`触发 ${status}%`);
  const statLabel =
    statSummaryParts.length > 0
      ? `实测面板（${statSummaryParts.join(' / ')}）`
      : '旧缓存缺少实时面板（点上方「↻ 强制刷新」可按真实暴率/触发细化推演）';

  let buildDirection: string;
  let coreMods: string[];
  let arcane: string;
  let rivenPriority: string;
  let scenarios: string[];

  if (isArchgun) {
    buildDirection = '空战双暴病毒/辐射通用配卡（大蜘蛛/九重天/地面重武器）';
    coreMods = [
      '鲁宾多膛线（Rubedo-Lined Barrel）',
      '双重枪管（Dual Rounds）',
      '视差瞄具（Parallax Scope）+ 空洞子弹（Hollowed Bullets）',
      '极冻弹药 + 剧毒弹药（组病毒）或 电+火（组辐射打大蜘蛛/Boss）',
      '自动扳机（Automatic Trigger，大幅拉高射速）',
    ];
    arcane = '空战武器无需常规主副赋能（大蜘蛛/地面召唤靠战甲增伤）';
    rivenPriority = '优先：多重射击 / 暴击伤害 / 暴击几率 / 元素';
    scenarios = ['Boss与执刑官', '钢铁清图'];
  } else if (isArchMelee) {
    buildDirection = '空战近战通用配卡（曲翼模式专用 MOD）';
    coreMods = [
      '切割刃（Cutting Edge）+ 狂怒（Furor，空战攻速）',
      '流血边缘（Bleeding Edge）+ 淬火刀刃（Tempered Blade）',
      '延伸（Extend，空战近战范围）',
      '空战病毒或辐射元素卡（冰+毒 或 电+火）',
    ];
    arcane = '空战近战不支持地面近战赋能';
    rivenPriority = '空战近战无裂罅紫卡';
    scenarios = ['钢铁清图'];
  } else if (slot === 'melee' && isGlaiveItem(item)) {
    buildDirection = '投掷战刃重击引爆流（空中按重击键范围引爆）';
    coreMods = [
      '挥舞快速（Volatile Quick Return，必带扩大爆炸范围）',
      '牺牲斩铁（Sacrificial Steel，重击暴击翻倍）',
      '腐坏打击（Corrupt Charge）+ 杀戮打击（Killing Blow）',
      '合并肢解（Amalgam Organ Shatter，提蓄力速度）',
      '电击元素（配近战·影响电链）或 压迫点 Prime + 病毒元素',
    ];
    arcane = '近战·影响（Melee Influence，电链清图）或 近战·暴露（Melee Exposure）';
    rivenPriority = '优先：初始连击 / 暴击伤害 / 暴击几率 / 基础伤害';
    scenarios = ['钢铁清图', '重击与辅助'];
  } else if (slot === 'melee') {
    if (hasHighStatus) {
      buildDirection = `12x 连击平砍 + 近战·影响电链流（基于${statLabel}推演）`;
      coreMods = [
        '急进猛突（Blood Rush）+ 创口溃烂（Weeping Wounds）',
        '异况超量（Condition Overload）',
        '狂战士之怒（Berserker Fury）或 加速（Quickening）',
        '剑风 Prime（Primed Reach）+ 肢解（Organ Shatter）',
        '电击元素卡（伏打电能 / 电击触点 Prime，触发近战·影响）+ 镀层元素师',
      ];
      arcane = '近战·影响（Melee Influence，高触发近战清图首选）';
    } else {
      buildDirection = `12x 双暴平砍 / 病毒切割流（基于${statLabel}推演）`;
      coreMods = [
        '急进猛突（Blood Rush）+ 创口溃烂（Weeping Wounds）',
        '异况超量（Condition Overload）',
        '狂战士之怒（Berserker Fury）+ 剑风 Prime（Primed Reach）',
        '肢解（Organ Shatter）或 镀层钢铁（Galvanized Steel）',
        '60/60 冰毒（病毒）或 电击（近战·影响）',
      ];
      arcane = '近战·暴露（Melee Exposure）或 近战·影响（Melee Influence）';
    }
    rivenPriority = '优先：攻击范围 / 暴击伤害 / 攻击速度 / 暴击几率或电击';
    scenarios = ['钢铁清图', '单体与中断攻坚'];
  } else if (slot === 'secondary') {
    if (hasHighStatus && !hasHighCrit) {
      buildDirection = `纯触发多异况病毒火流（基于${statLabel}推演，可兼上毒）`;
      coreMods = [
        '镀层扩散（Galvanized Diffusion）+ 镀层弹头（Galvanized Shot）',
        '致命洪流（Lethal Torrent）',
        '60/60 冰毒（病毒）+ 火焰元素（炽烈火焰 Prime / 焦灼）',
        '磁力威力（Magnetic Might，破超宏防护+增伤）',
        '装填/射速手感卡（或 毁灭扩展 若为光束武器）',
      ];
      arcane = '次要·耀斑（Secondary Flare，火伤叠 480% 基伤）或 次要·弱化（Secondary Enervate）';
      rivenPriority = '优先：多重射击 / 触发几率 / 射速 / 元素';
      scenarios = ['上毒与工具', '钢铁清图'];
    } else {
      buildDirection = hasHighCrit && hasHighStatus
        ? `双修病毒火直伤流（基于${statLabel}推演）`
        : `双暴直伤 + 病毒/出血流（基于${statLabel}推演）`;
      coreMods = [
        '镀层扩散（Galvanized Diffusion）+ 镀层弹头（Galvanized Shot）',
        '匍匐靶心（Creeping Bullseye）+ 弱点专精 Prime（Primed Target Cracker）',
        '致命洪流（Lethal Torrent）',
        '60/60 冰毒（病毒）+ 火焰元素（炽烈火焰 Prime）或 出血（高冲击副手）',
      ];
      arcane = '次要·无情（Secondary Merciless）或 次要·死首（Secondary Deadhead）或 次要·耀斑';
      rivenPriority = '优先：暴击伤害 / 多重射击 / 暴击几率 / 射速';
      scenarios = ['钢铁清图', '单体与中断攻坚'];
    }
  } else if (isShotgunItem(item)) {
    if (hasHighStatus && !hasHighCrit) {
      buildDirection = `纯触发多异况病毒火霰弹流（基于${statLabel}推演）`;
      coreMods = [
        '镀层地狱（Galvanized Hell）+ 镀层精通（Galvanized Savvy）',
        '霰弹枪弹幕（Shotgun Barrage）',
        '60/60 冰毒元素（病毒）+ 火焰元素（炽烈装填 Blaze / 烈焰）',
        '镀层加速（Galvanized Acceleration）或 装填手感卡',
      ];
    } else {
      buildDirection = hasHighCrit && hasHighStatus
        ? `霰弹双修病毒火流（基于${statLabel}推演）`
        : `霰弹双暴病毒切流（基于${statLabel}推演）`;
      coreMods = [
        '镀层地狱（Galvanized Hell）+ 镀层精通（Galvanized Savvy）',
        '暴击减速（Critical Deceleration）+ 摧枯拉朽 Prime（Primed Ravage）',
        '60/60 冰毒（病毒）+ 猎人战备（Hunter Munitions）或 火焰元素',
        '霰弹枪弹幕（Shotgun Barrage）或 镀层加速',
      ];
    }
    arcane = '主要·无情（Primary Merciless）或 主要·死首（Primary Deadhead）';
    rivenPriority = '优先：多重射击 / 暴击伤害 / 暴击几率 / 射速或元素';
    scenarios = ['钢铁清图', '单体与中断攻坚'];
  } else {
    if (hasHighStatus && !hasHighCrit) {
      buildDirection = `纯触发多异况病毒火步枪流（基于${statLabel}推演）`;
      coreMods = [
        '镀层膛室（Galvanized Chamber）+ 镀层才能（Galvanized Aptitude）',
        '60/60 冰毒（病毒）+ 火焰元素（地狱火 / 铝热焊弹）',
        '卑劣加速（Vile Acceleration）或 撕裂 Prime（Primed Shred）',
        '磁力能力（Magnetic Capacity）或 装填手感卡',
      ];
    } else {
      buildDirection = hasHighCrit && hasHighStatus
        ? `步枪双修病毒火 / 猎人战备流（基于${statLabel}推演）`
        : `步枪双暴病毒切流（基于${statLabel}推演）`;
      coreMods = [
        '镀层膛室（Galvanized Chamber）+ 镀层才能（Galvanized Aptitude）',
        '致命延迟（Critical Delay）+ 弱点感应（Vital Sense）',
        '猎人战备（Hunter Munitions，高暴对抗高护甲通用核心）',
        '60/60 冰毒（病毒）+ 卑劣加速 / 撕裂 Prime',
      ];
    }
    arcane = '主要·无情（Primary Merciless）或 主要·死首（Primary Deadhead）';
    rivenPriority = '优先：暴击伤害 / 多重射击 / 暴击几率 / 射速';
    scenarios = ['钢铁清图', '单体与中断攻坚'];
  }

  return {
    id: `inferred:${item.id}`,
    english: item.englishName ?? item.name,
    nameZh: item.name,
    slot,
    weaponClass: `${item.type}（面板推演）`,
    archetype: 'inferred',
    recommendedVariant:
      advice ??
      (topVariant
        ? `${topVariant.name}（未发现更高阶 P 版/对手变体，可直接按当前版本配卡）`
        : `${item.name}（可直接按当前版本配卡）`),
    variants: fam,
    progenitorElement: hasAdversary
      ? '毒素（Toxin，一步组病毒/腐蚀最省卡位）或 磁力（Magnetic，破超宏防护+多一种异况）'
      : undefined,
    obtainHint: '参见上方部件掉落与铸造清单',
    scenarios,
    scenarioSummary: `${statLabel}。该方案由武器分类与实时面板自动推演，涵盖通用毕业核心槽位；若该武器有专属集团卡或特殊机制，可点下方直达 B站/Overframe 核对微调。`,
    buildDirection,
    coreMods,
    arcane,
    rivenPriority,
    sourceUrl: item.wikiaUrl ?? `https://wiki.warframe.com/w/Special:Search?search=${encodeURIComponent(item.englishName ?? item.name)}`,
    isInferred: true,
  };
}
