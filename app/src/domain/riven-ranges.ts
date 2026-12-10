/**
 * Official Warframe Riven theoretical stat range & roll quality calculator.
 * Base stat tables and attenuation formulas adapted from Warframe Nexus
 * (https://github.com/zjm960929/warframe-nexus, MIT License, Copyright (c) 2026 ZJM).
 */
import {RIVEN_STATS} from './riven-evaluator';
import type {RivenCategory} from './riven-weapons';

export type RivenStatUnitKind = 'percent' | 'multiplier' | 'meters' | 'seconds' | 'number' | 'recoil';

export interface StatValueMeta {
  kind: RivenStatUnitKind;
  decimals: number;
  canBeNegative: boolean;
}

const POSITIVE_ATTEN = [0, 1, 0.66000003, 0.5, 0.40000001, 0.34999999] as const;
const NEGATIVE_ATTEN = [0, 1, 0.33000001, 0.5, 1.25, 1.5] as const;

export const DEFAULT_REFERENCE_DISPOSITION = 1.2;

export const STAT_VALUE_META: Record<string, StatValueMeta> = {
  multishot: {kind: 'percent', decimals: 1, canBeNegative: true},
  crit_chance: {kind: 'percent', decimals: 1, canBeNegative: true},
  crit_damage: {kind: 'percent', decimals: 1, canBeNegative: true},
  range: {kind: 'meters', decimals: 1, canBeNegative: true},
  attack_speed: {kind: 'percent', decimals: 1, canBeNegative: true},
  fire_rate: {kind: 'percent', decimals: 1, canBeNegative: true},
  damage: {kind: 'percent', decimals: 1, canBeNegative: true},
  toxin: {kind: 'percent', decimals: 1, canBeNegative: false},
  heat: {kind: 'percent', decimals: 1, canBeNegative: false},
  electric: {kind: 'percent', decimals: 1, canBeNegative: false},
  cold: {kind: 'percent', decimals: 1, canBeNegative: false},
  status_chance: {kind: 'percent', decimals: 1, canBeNegative: true},
  initial_combo: {kind: 'number', decimals: 1, canBeNegative: true},
  faction_grineer: {kind: 'multiplier', decimals: 2, canBeNegative: true},
  faction_corpus: {kind: 'multiplier', decimals: 2, canBeNegative: true},
  faction_infested: {kind: 'multiplier', decimals: 2, canBeNegative: true},
  punch_through: {kind: 'meters', decimals: 1, canBeNegative: false},
  reload: {kind: 'percent', decimals: 1, canBeNegative: true},
  magazine: {kind: 'percent', decimals: 1, canBeNegative: true},
  status_duration: {kind: 'percent', decimals: 1, canBeNegative: true},
  combo_duration: {kind: 'seconds', decimals: 2, canBeNegative: true},
  slash: {kind: 'percent', decimals: 1, canBeNegative: true},
  impact: {kind: 'percent', decimals: 1, canBeNegative: true},
  puncture: {kind: 'percent', decimals: 1, canBeNegative: true},
  zoom: {kind: 'percent', decimals: 1, canBeNegative: true},
  recoil: {kind: 'recoil', decimals: 1, canBeNegative: true},
  ammo_max: {kind: 'percent', decimals: 1, canBeNegative: true},
  projectile_speed: {kind: 'percent', decimals: 1, canBeNegative: true},
  finisher: {kind: 'percent', decimals: 1, canBeNegative: true},
  slide_crit: {kind: 'percent', decimals: 1, canBeNegative: true},
  heavy_eff: {kind: 'percent', decimals: 1, canBeNegative: true},
};

const RIFLE_BASES: Record<string, number> = {
  puncture: 0.01333,
  crit_chance: 0.016666,
  crit_damage: 0.013333,
  electric: 0.01,
  heat: 0.01,
  fire_rate: 0.00667,
  cold: 0.01,
  impact: 0.013333,
  status_duration: 0.01111,
  slash: 0.013333,
  status_chance: 0.01,
  toxin: 0.01,
  ammo_max: 0.00555,
  magazine: 0.005555,
  damage: 0.018333,
  multishot: 0.01,
  projectile_speed: 0.01,
  punch_through: 0.03,
  recoil: -0.01,
  reload: 0.005555,
  faction_corpus: 0.005,
  faction_grineer: 0.005,
  faction_infested: 0.005,
  zoom: 0.006666,
};

const SHOTGUN_BASES: Record<string, number> = {
  ...RIFLE_BASES,
  crit_chance: 0.01,
  crit_damage: 0.01,
  fire_rate: 0.01,
  ammo_max: 0.01,
  damage: 0.0183,
  multishot: 0.0133,
  zoom: 0.004666,
};

const PISTOL_BASES: Record<string, number> = {
  ...RIFLE_BASES,
  crit_damage: 0.01,
  fire_rate: 0.0083,
  ammo_max: 0.01,
  damage: 0.0244,
  multishot: 0.0133,
  zoom: 0.0089,
};

const MELEE_BASES: Record<string, number> = {
  damage: 0.0183,
  puncture: 0.0133,
  impact: 0.0133,
  slash: 0.0133,
  crit_chance: 0.02,
  crit_damage: 0.01,
  electric: 0.01,
  heat: 0.01,
  cold: 0.01,
  toxin: 0.01,
  status_duration: 0.01111,
  faction_corpus: 0.005,
  faction_grineer: 0.005,
  faction_infested: 0.005,
  attack_speed: 0.0061,
  status_chance: 0.01,
  combo_duration: 0.09,
  slide_crit: 0.013334,
  range: 0.02158,
  finisher: 0.0133,
  heavy_eff: 0.00816,
  initial_combo: 0.27224,
};

const ARCHGUN_BASES: Record<string, number> = {
  puncture: 0.01,
  crit_chance: 0.0111,
  crit_damage: 0.0089,
  electric: 0.0133,
  heat: 0.0133,
  fire_rate: 0.00667,
  cold: 0.0133,
  impact: 0.01,
  status_duration: 0.01111,
  slash: 0.01,
  status_chance: 0.0067,
  toxin: 0.0133,
  ammo_max: 0.0111,
  magazine: 0.0067,
  damage: 0.0111,
  multishot: 0.0067,
  punch_through: 0.03,
  recoil: -0.01,
  reload: 0.0111,
  faction_corpus: 0.005,
  faction_grineer: 0.005,
  zoom: 0.006666,
};

export const RIVEN_BASE_VALUES: Record<RivenCategory, Record<string, number>> = {
  rifle: RIFLE_BASES,
  shotgun: SHOTGUN_BASES,
  pistol: PISTOL_BASES,
  kitgun: PISTOL_BASES,
  melee: MELEE_BASES,
  zaw: MELEE_BASES,
  archgun: ARCHGUN_BASES,
};

export interface DispositionResolution {
  value: number;
  isEstimated: boolean;
  label: string;
}

export function resolveDispositionMultiplier(
  omegaAttenuation?: number | null,
  stars?: number | null,
): DispositionResolution {
  if (typeof omegaAttenuation === 'number' && Number.isFinite(omegaAttenuation) && omegaAttenuation >= 0.4 && omegaAttenuation <= 1.7) {
    return {
      value: Number(omegaAttenuation.toFixed(2)),
      isEstimated: false,
      label: `精确倾向系数 ${omegaAttenuation.toFixed(2)}x`,
    };
  }
  const starMap: Record<number, number> = {1: 0.6, 2: 0.8, 3: 1.0, 4: 1.2, 5: 1.4};
  if (typeof stars === 'number' && starMap[stars]) {
    return {
      value: starMap[stars],
      isEstimated: true,
      label: `${stars}/5 星估算系数 ${starMap[stars].toFixed(2)}x（实际数值随具体变体略有浮动）`,
    };
  }
  return {
    value: DEFAULT_REFERENCE_DISPOSITION,
    isEstimated: true,
    label: `参考系数 ${DEFAULT_REFERENCE_DISPOSITION.toFixed(2)}x（未指定具体倾向，可在上方填入或从速查带入）`,
  };
}

export interface RivenRangeOptions {
  category: RivenCategory;
  rank: number;
  buffs: number;
  curses: number;
  disposition: number;
  negative: boolean;
}

export interface RivenStatRangeResult {
  statId: string;
  labelZh: string;
  unitKind: RivenStatUnitKind;
  unitSuffix: string;
  negative: boolean;
  supported: boolean;
  minRaw: number;
  avgRaw: number;
  maxRaw: number;
  minDisplay: number;
  avgDisplay: number;
  maxDisplay: number;
  minFormatted: string;
  avgFormatted: string;
  maxFormatted: string;
}

function rawStatValue(base: number, opts: RivenRangeOptions, roll: number): number {
  const rank = Math.min(8, Math.max(0, Math.round(opts.rank)));
  const level = rank + 1;
  const buffsIdx = Math.min(Math.max(0, opts.buffs), POSITIVE_ATTEN.length - 1);
  const cursesIdx = Math.min(Math.max(0, opts.curses), POSITIVE_ATTEN.length - 1);
  const baseAtten = 1.5 * opts.disposition * 10;

  if (opts.negative) {
    return base * -1 * baseAtten * roll * NEGATIVE_ATTEN[buffsIdx] * POSITIVE_ATTEN[cursesIdx] * level;
  }
  return base * baseAtten * 1.25 ** opts.curses * roll * POSITIVE_ATTEN[buffsIdx] * level;
}

export function rawToDisplayNumber(statId: string, raw: number): number {
  const meta = STAT_VALUE_META[statId];
  if (!meta) return raw * 100;
  switch (meta.kind) {
    case 'multiplier':
      return 1 + raw;
    case 'meters':
    case 'seconds':
    case 'number':
      return raw;
    case 'recoil':
    case 'percent':
    default:
      return raw * 100;
  }
}

export function formatRivenStatDisplay(statId: string, raw: number): string {
  const meta = STAT_VALUE_META[statId] ?? {kind: 'percent', decimals: 1, canBeNegative: true};
  if (meta.kind === 'multiplier') {
    return `x${(1 + raw).toFixed(meta.decimals)}`;
  }
  const num = rawToDisplayNumber(statId, raw);
  const sign = num < 0 ? '-' : '+';
  const body = Math.abs(num).toFixed(meta.decimals);
  if (meta.kind === 'meters') return `${sign}${body} 米`;
  if (meta.kind === 'seconds') return `${sign}${body} 秒`;
  if (meta.kind === 'number') return `${sign}${body}`;
  return `${sign}${body}%`;
}

export function unitSuffixForStat(statId: string): string {
  const meta = STAT_VALUE_META[statId];
  if (!meta) return '%';
  if (meta.kind === 'multiplier') return 'x';
  if (meta.kind === 'meters') return '米';
  if (meta.kind === 'seconds') return '秒';
  if (meta.kind === 'number') return '';
  return '%';
}

export function computeRivenStatRange(statId: string, opts: RivenRangeOptions): RivenStatRangeResult {
  const statDef = RIVEN_STATS.find(s => s.id === statId);
  const meta = STAT_VALUE_META[statId] ?? {kind: 'percent', decimals: 1, canBeNegative: true};
  const base = RIVEN_BASE_VALUES[opts.category]?.[statId];
  if (typeof base !== 'number') {
    return {
      statId,
      labelZh: statDef?.labelZh ?? statId,
      unitKind: meta.kind,
      unitSuffix: unitSuffixForStat(statId),
      negative: opts.negative,
      supported: false,
      minRaw: 0,
      avgRaw: 0,
      maxRaw: 0,
      minDisplay: 0,
      avgDisplay: 0,
      maxDisplay: 0,
      minFormatted: '—',
      avgFormatted: '—',
      maxFormatted: '—',
    };
  }

  const minRaw = rawStatValue(base, opts, 0.9);
  const avgRaw = rawStatValue(base, opts, 1.0);
  const maxRaw = rawStatValue(base, opts, 1.1);

  return {
    statId,
    labelZh: statDef?.labelZh ?? statId,
    unitKind: meta.kind,
    unitSuffix: unitSuffixForStat(statId),
    negative: opts.negative,
    supported: true,
    minRaw,
    avgRaw,
    maxRaw,
    minDisplay: rawToDisplayNumber(statId, minRaw),
    avgDisplay: rawToDisplayNumber(statId, avgRaw),
    maxDisplay: rawToDisplayNumber(statId, maxRaw),
    minFormatted: formatRivenStatDisplay(statId, minRaw),
    avgFormatted: formatRivenStatDisplay(statId, avgRaw),
    maxFormatted: formatRivenStatDisplay(statId, maxRaw),
  };
}

export type RollQualityGrade = 'S+' | 'S' | 'A' | 'B' | 'C' | 'OOR';

export interface ObservedStatRollEvaluation extends RivenStatRangeResult {
  observedDisplay: number | null;
  rollFactor: number | null;
  qualityPercent: number | null;
  qualityGrade: RollQualityGrade | null;
  qualityLabel: string;
  inRange: boolean | null;
}

export function parseObservedNumber(rawInput: string | number | null | undefined): number | null {
  if (typeof rawInput === 'number') return Number.isFinite(rawInput) ? rawInput : null;
  const cleaned = String(rawInput ?? '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/[％%]/g, '')
    .replace(/^[xX×]/, '')
    .replace(/(秒|s|米|m)$/i, '')
    .replace(/^\+/, '');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

/**
 * Evaluates an observed stat value (from AI OCR or manual input) against the exact theoretical [0.9..1.1] range.
 * For positive buffs, higher magnitude = higher quality (roll 1.1 -> 100%).
 * For negative curses, smaller penalty magnitude = higher quality (roll 0.9 -> 100%, roll 1.1 -> 0%).
 */
export function evaluateObservedStatRoll(
  statId: string,
  observedInput: string | number | null | undefined,
  opts: RivenRangeOptions,
): ObservedStatRollEvaluation {
  const range = computeRivenStatRange(statId, opts);
  const parsed = parseObservedNumber(observedInput);
  if (!range.supported || parsed === null) {
    return {
      ...range,
      observedDisplay: parsed,
      rollFactor: null,
      qualityPercent: null,
      qualityGrade: null,
      qualityLabel: range.supported ? '可填入实测数值查看成色' : '该武器类型无此官方基准词条',
      inRange: null,
    };
  }

  const meta = STAT_VALUE_META[statId] ?? {kind: 'percent', decimals: 1, canBeNegative: true};
  const rawStr = typeof observedInput === 'string' ? observedInput.trim() : '';
  const hasExplicitSign =
    typeof observedInput === 'number'
      ? observedInput < 0
      : /^[+-]/.test(rawStr);

  // Convert user/OCR display number back to raw scale
  let observedRaw: number;
  if (meta.kind === 'multiplier') {
    // Handle both "x1.45" / "1.45" and explicit percentage style "+45%" or "-18%"
    if (Math.abs(parsed) > 2.5 || /[%％]/.test(rawStr)) {
      observedRaw = parsed / 100;
    } else {
      observedRaw = parsed - 1;
    }
  } else if (meta.kind === 'percent' || meta.kind === 'recoil') {
    observedRaw = parsed / 100;
  } else {
    observedRaw = parsed;
  }

  // Reject explicit wrong signs (e.g. -110% on positive stat or -75% on negative recoil),
  // while still letting mobile users type unsigned magnitudes like "42" for -42% zoom.
  if (range.avgRaw !== 0 && Math.sign(observedRaw) !== Math.sign(range.avgRaw)) {
    if (meta.kind === 'multiplier' || hasExplicitSign || (meta.kind === 'recoil' && opts.negative)) {
      return {
        ...range,
        observedDisplay: parsed,
        rollFactor: null,
        qualityPercent: null,
        qualityGrade: 'OOR',
        qualityLabel: '正负号方向与该词条相反，请核对',
        inRange: false,
      };
    }
    observedRaw = Math.abs(observedRaw) * Math.sign(range.avgRaw);
  }

  const rollFactor = range.avgRaw !== 0 ? observedRaw / range.avgRaw : 0;
  const observedDisplayVal = rawToDisplayNumber(statId, observedRaw);
  const roundingStep = 10 ** -meta.decimals;
  const minBound = Math.min(range.minDisplay, range.maxDisplay) - roundingStep;
  const maxBound = Math.max(range.minDisplay, range.maxDisplay) + roundingStep;
  const inRange = observedDisplayVal >= minBound && observedDisplayVal <= maxBound;

  const normalized = Math.min(1, Math.max(0, (rollFactor - 0.9) / 0.2));
  const qualityPercent = Math.round((opts.negative ? 1 - normalized : normalized) * 100);

  let qualityGrade: RollQualityGrade;
  let qualityLabel: string;
  if (!inRange) {
    qualityGrade = 'OOR';
    qualityLabel = '超出当前系数区间（请核对精确倾向/等级/词条数）';
  } else if (qualityPercent >= 90) {
    qualityGrade = 'S+';
    qualityLabel = `S+ 极高 Roll（${qualityPercent}%）`;
  } else if (qualityPercent >= 75) {
    qualityGrade = 'S';
    qualityLabel = `S 高 Roll（${qualityPercent}%）`;
  } else if (qualityPercent >= 50) {
    qualityGrade = 'A';
    qualityLabel = `A 中上 Roll（${qualityPercent}%）`;
  } else if (qualityPercent >= 25) {
    qualityGrade = 'B';
    qualityLabel = `B 中偏低 Roll（${qualityPercent}%）`;
  } else {
    qualityGrade = 'C';
    qualityLabel = `C 偏低 Roll（${qualityPercent}%）`;
  }

  return {
    ...range,
    observedDisplay: parsed,
    rollFactor: Number(rollFactor.toFixed(3)),
    qualityPercent: inRange ? qualityPercent : null,
    qualityGrade,
    qualityLabel,
    inRange,
  };
}
