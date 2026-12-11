import {
  computeRivenStatRange,
  formatRivenStatDisplay,
  resolveDispositionMultiplier,
} from './riven-ranges';
import {findRivenWeapon,type RivenCategory} from './riven-weapons';
import type {WeaponBuildGuide} from './weapon-builds';

export type RivenRollLayout = '3+1' | '2+1';

export interface RecommendedRivenStatTarget {
  statId: string;
  labelZh: string;
  negative: boolean;
  minFormatted: string;
  goodFormatted: string;
  maxFormatted: string;
}

export interface WeaponRivenTargetPlan {
  supported: boolean;
  noRivenReason?: string;
  category: RivenCategory;
  rollLayout: RivenRollLayout;
  dispositionValue: number;
  dispositionSource: 'live-exact' | 'live-star-estimate' | 'user-custom' | 'default-estimate';
  dispositionNote: string;
  positives: RecommendedRivenStatTarget[];
  recommendedNegative: RecommendedRivenStatTarget | null;
}

const STAT_MATCHERS: Array<{id: string; re: RegExp; meleeOnly?: boolean; gunOnly?: boolean}> = [
  {id: 'multishot', re: /多重/, gunOnly: true},
  {id: 'crit_damage', re: /暴击伤害|暴伤/},
  {id: 'crit_chance', re: /暴击几率|暴率/},
  {id: 'range', re: /攻击范围|范围/, meleeOnly: true},
  {id: 'attack_speed', re: /攻击速度|攻速/, meleeOnly: true},
  {id: 'fire_rate', re: /射速/, gunOnly: true},
  {id: 'initial_combo', re: /初始连击|初连/, meleeOnly: true},
  {id: 'damage', re: /基础伤害|基伤/},
  {id: 'status_chance', re: /触发几率|触发/},
  {id: 'status_duration', re: /异常持续时间/},
  {id: 'electric', re: /电击/},
  {id: 'heat', re: /火焰/},
  {id: 'toxin', re: /毒素/},
  {id: 'cold', re: /冰冻/},
  {id: 'reload', re: /装填/, gunOnly: true},
];

const NEGATIVE_MATCHERS: Array<{id: string; re: RegExp; gunOnly?: boolean; meleeOnly?: boolean}> = [
  {id: 'crit_chance', re: /负暴击几率|-CC/i},
  {id: 'zoom', re: /变焦/, gunOnly: true},
  {id: 'finisher', re: /处决/, meleeOnly: true},
  {id: 'slide_crit', re: /滑暴/, meleeOnly: true},
  {id: 'combo_duration', re: /连击时间/, meleeOnly: true},
  {id: 'impact', re: /冲击/},
  {id: 'puncture', re: /穿刺/},
  {id: 'ammo_max', re: /最大弹药/, gunOnly: true},
];

export function inferRivenCategoryForGuide(guide: WeaponBuildGuide): RivenCategory {
  const cls = guide.weaponClass;
  if (/霰弹|shotgun/i.test(cls)) return 'shotgun';
  if (/空战枪|arch-?gun/i.test(cls)) return 'archgun';
  if (/组合枪|kitgun/i.test(cls)) return 'kitgun';
  if (/近战|战刃|镰刀|侍刃|长柄|双拐|重剑|匕首|锤|melee/i.test(cls) || guide.slot === 'melee') {
    return 'melee';
  }
  const dictHit = findRivenWeapon(guide.english) ?? findRivenWeapon(guide.nameZh);
  if (dictHit) return dictHit.type;
  return guide.slot === 'secondary' ? 'pistol' : 'rifle';
}

function extractPreferredStats(
  rivenPriority: string,
  category: RivenCategory,
): {positiveIds: string[]; negativeId: string | null} {
  const isMelee = category === 'melee' || category === 'zaw';
  const [posPart, negPart = ''] = rivenPriority.split(/[;；]/);

  const positiveIds: string[] = [];
  for (const m of STAT_MATCHERS) {
    if (isMelee && m.gunOnly) continue;
    if (!isMelee && m.meleeOnly) continue;
    if (m.re.test(posPart) && !positiveIds.includes(m.id)) {
      positiveIds.push(m.id);
      if (positiveIds.length >= 4) break;
    }
  }

  // Fallback defaults if priority text is brief
  if (positiveIds.length < 3) {
    const defaults = isMelee
      ? ['crit_damage', 'range', 'attack_speed', 'crit_chance']
      : ['multishot', 'crit_damage', 'crit_chance', 'heat'];
    for (const id of defaults) {
      if (!positiveIds.includes(id)) positiveIds.push(id);
      if (positiveIds.length >= 4) break;
    }
  }

  let negativeId: string | null = null;
  for (const m of NEGATIVE_MATCHERS) {
    if (isMelee && m.gunOnly) continue;
    if (!isMelee && m.meleeOnly) continue;
    if (m.re.test(negPart)) {
      // Avoid picking a negative that duplicates a primary positive (except explicit -CC on non-crit weapons)
      if (m.id === 'crit_chance' || !positiveIds.includes(m.id)) {
        negativeId = m.id;
        break;
      }
    }
  }
  if (!negativeId) {
    negativeId = isMelee ? 'finisher' : 'zoom';
  }
  return {positiveIds, negativeId};
}

function toTargetRow(
  statId: string,
  category: RivenCategory,
  disposition: number,
  buffs: number,
  negative: boolean,
): RecommendedRivenStatTarget | null {
  const range = computeRivenStatRange(statId, {
    category,
    rank: 8,
    buffs,
    curses: 1,
    disposition,
    negative,
  });
  if (!range.supported) return null;

  // High-roll target threshold: 75% into the theoretical [minRaw, maxRaw] band for positives;
  // for harmless negatives (or -CC where deeper negative is better), show the 50% median.
  const goodFormatted = negative
    ? range.avgFormatted
    : formatRivenStatDisplay(statId, range.minRaw + 0.75 * (range.maxRaw - range.minRaw));

  return {
    statId,
    labelZh: range.labelZh,
    negative,
    minFormatted: range.minFormatted,
    goodFormatted,
    maxFormatted: range.maxFormatted,
  };
}

export function computeRecommendedRivenTargets(options: {
  guide: WeaponBuildGuide;
  rollLayout?: RivenRollLayout;
  liveOmegaAttenuation?: number | null;
  liveDisposition?: number | null;
  customDisposition?: number | null;
}): WeaponRivenTargetPlan {
  const category = inferRivenCategoryForGuide(options.guide);
  const rollLayout: RivenRollLayout = options.rollLayout ?? '3+1';

  if (/不需要紫卡|无裂罅紫卡|可不买紫卡/.test(options.guide.rivenPriority)) {
    return {
      supported: false,
      noRivenReason: options.guide.rivenPriority,
      category,
      rollLayout,
      dispositionValue: 1,
      dispositionSource: 'default-estimate',
      dispositionNote: '该武器定位无需专门购买或洗练紫卡。',
      positives: [],
      recommendedNegative: null,
    };
  }

  let dispositionValue: number;
  let dispositionSource: WeaponRivenTargetPlan['dispositionSource'];
  let dispositionNote: string;

  if (
    typeof options.customDisposition === 'number' &&
    Number.isFinite(options.customDisposition) &&
    options.customDisposition >= 0.4 &&
    options.customDisposition <= 1.7
  ) {
    dispositionValue = Number(options.customDisposition.toFixed(2));
    dispositionSource = 'user-custom';
    dispositionNote = `按自选倾向 ${dispositionValue.toFixed(2)}x 实时套用官方公式计算（不同变体/版本可随时切换）`;
  } else if (
    typeof options.liveOmegaAttenuation === 'number' &&
    Number.isFinite(options.liveOmegaAttenuation) &&
    options.liveOmegaAttenuation >= 0.4 &&
    options.liveOmegaAttenuation <= 1.7
  ) {
    dispositionValue = Number(options.liveOmegaAttenuation.toFixed(2));
    dispositionSource = 'live-exact';
    dispositionNote = `已读取 WFCD 实时倾向 ${dispositionValue.toFixed(2)}x（随官网版本与倾向平衡自动更新）`;
  } else if (typeof options.liveDisposition === 'number' && options.liveDisposition >= 1) {
    const resolved = resolveDispositionMultiplier(null, options.liveDisposition);
    dispositionValue = resolved.value;
    dispositionSource = 'live-star-estimate';
    dispositionNote = `按实时 ${options.liveDisposition}/5 星中值（~${dispositionValue.toFixed(2)}x）估算，可在下方微调精确变体倾向`;
  } else {
    dispositionValue = 1.0;
    dispositionSource = 'default-estimate';
    dispositionNote =
      '当前按 3★ 基准倾向（1.00x）演示；普通版与 Prime/赤毒/信条版倾向不同，点下方星级或进「全游戏实时检索」可按实时精确倾向重算';
  }

  const buffs = rollLayout === '2+1' ? 2 : 3;
  const {positiveIds, negativeId} = extractPreferredStats(options.guide.rivenPriority, category);
  const positives: RecommendedRivenStatTarget[] = [];
  for (const id of positiveIds) {
    const row = toTargetRow(id, category, dispositionValue, buffs, false);
    if (row) positives.push(row);
  }
  const recommendedNegative = negativeId
    ? toTargetRow(negativeId, category, dispositionValue, buffs, true)
    : null;

  return {
    supported: positives.length > 0,
    category,
    rollLayout,
    dispositionValue,
    dispositionSource,
    dispositionNote,
    positives,
    recommendedNegative,
  };
}
