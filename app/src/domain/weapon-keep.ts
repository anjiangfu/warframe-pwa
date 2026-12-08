import rulesRaw from '../catalog/weapon-keep-rules.v1.json';

export interface IngredientRule {
  english: string;
  nameZh: string;
  buildsInto: string;
}

export interface QuestRareRule {
  english: string;
  nameZh: string;
  reason: string;
}

export interface IncarnonRule {
  english: string;
  nameZh: string;
  note: string;
}

export const WEAPON_KEEP_CATALOG: {
  catalogVersion: string;
  checkedAt: string;
  sourceUrl: string;
  note: string;
  ingredients: IngredientRule[];
  questOrRare: QuestRareRule[];
  incarnons: IncarnonRule[];
} = rulesRaw;

export type KeepVerdict =
  | 'keep-critical'
  | 'keep-incarnon'
  | 'keep-variant'
  | 'sellable-after-max';

export interface WeaponKeepEvaluation {
  verdict: KeepVerdict;
  badge: string;
  headline: string;
  reasons: string[];
  checklist: string[];
  wikiCheckUrl: string;
}

const VARIANT_REGEX = /\b(Prime|Kuva|Tenet|Coda|Wraith|Vandal|Prisma|Dex|Umbra|Mara|Carmine|Synoid|Sancti|Secura|Telos|Rakta|Vaykor)\b/i;
const VARIANT_ZH_REGEX = /(Prime|赤毒|信条|亡魂|破坏者|棱晶|暗影|枢议|圣洁|保障|均衡|绯红|薇塔)/i;

function norm(s: string | null | undefined): string {
  return (s ?? '').trim().toLowerCase();
}

function stripVariant(s: string): string {
  return s
    .replace(VARIANT_REGEX, '')
    .replace(/（[^）]*）/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function evaluateWeaponKeep(
  name: string,
  englishName?: string | null,
  options: {isPrime?: boolean; category?: string; parentsFromApi?: string[]} = {},
): WeaponKeepEvaluation {
  const n1 = norm(name);
  const n2 = norm(englishName);
  const base1 = stripVariant(name);
  const base2 = stripVariant(englishName ?? '');
  const isVariant =
    Boolean(options.isPrime) ||
    VARIANT_REGEX.test(name) ||
    VARIANT_REGEX.test(englishName ?? '') ||
    VARIANT_ZH_REGEX.test(name);

  const reasons: string[] = [];

  // 1. Check crafting ingredient (exact base weapon match — Prime/Kuva variants are never base crafting ingredients)
  const ingredientHit = !isVariant
    ? WEAPON_KEEP_CATALOG.ingredients.find(
        r =>
          norm(r.english) === n2 ||
          norm(r.english) === n1 ||
          norm(r.nameZh) === n1,
      )
    : undefined;

  if (ingredientHit) {
    reasons.push(`⛔ 合成前置材料：用于制作「${ingredientHit.buildsInto}」，未合出成品前切勿出售！`);
  }
  if (!isVariant && options.parentsFromApi && options.parentsFromApi.length > 0) {
    reasons.push(`⛔ 接口提示关联上级配方：${options.parentsFromApi.join('、')}（请先核实是否需要此武器合成）。`);
  }

  // 2. Check quest / login / rare
  const questHit = WEAPON_KEEP_CATALOG.questOrRare.find(
    r =>
      norm(r.english) === n2 ||
      norm(r.english) === n1 ||
      norm(r.nameZh) === n1,
  );
  if (questHit) {
    reasons.push(`⛔ 稀缺 / 剧情 / 登录武器：${questHit.reason}`);
  }

  // 3. Check Incarnon Genesis (applies to the weapon family)
  const incarnonHit = WEAPON_KEEP_CATALOG.incarnons.find(
    r =>
      norm(r.english) === base2 ||
      norm(r.english) === base1 ||
      norm(r.nameZh) === base1 ||
      norm(r.nameZh) === n1,
  );
  if (incarnonHit) {
    reasons.push(`⚡ 灵化武器家族（${incarnonHit.nameZh}）：${incarnonHit.note}`);
  }

  const checklist = [
    '出售前先打开游戏「个人档案 → 装备」确认已水满 30 级（赤毒/信条/帕拉西斯为 40 级）。',
    '若已拥有同类 Prime / 赤毒 / 信条等上位版本，且本白板不作为合成材料或特化灵化本体，才建议出售腾槽位。',
  ];

  if (ingredientHit || questHit || (!isVariant && (options.parentsFromApi?.length ?? 0) > 0)) {
    return {
      verdict: 'keep-critical',
      badge: '⛔ 切勿误卖 · 建议保留',
      headline: '触发防误卖红线（合成前置或极难重获），请务必保留。',
      reasons,
      checklist,
      wikiCheckUrl: WEAPON_KEEP_CATALOG.sourceUrl,
    };
  }

  if (incarnonHit) {
    return {
      verdict: 'keep-incarnon',
      badge: '⚡ 有灵化之源 · 建议留用',
      headline: isVariant
        ? '此版本可安装双衍王境灵化之源，强烈建议保留培养。'
        : '所属武器家族有强力灵化之源：若尚无上位 Prime/棱晶版本，建议先留着。',
      reasons,
      checklist,
      wikiCheckUrl: WEAPON_KEEP_CATALOG.sourceUrl,
    };
  }

  if (isVariant) {
    return {
      verdict: 'keep-variant',
      badge: '★ 进阶/限定版本 · 通常保留',
      headline: '属于 Prime / 赤毒 / 信条 / 亡魂 / 棱晶等进阶版本，重获成本较高，一般建议保留。',
      reasons: ['进阶版本通常为该武器家族的最终形态，非槽位极度紧张不建议出售。'],
      checklist,
      wikiCheckUrl: WEAPON_KEEP_CATALOG.sourceUrl,
    };
  }

  return {
    verdict: 'sellable-after-max',
    badge: '✅ 水满 30 级后可安心卖',
    headline: '未命中已知合成前置、剧情绝版或灵化红线；确认水满 30 级且不喜欢手感即可出售腾槽位。',
    reasons: ['不在已收录的合成前置材料表与剧情绝版表中（冷门新武器仍建议顺手点下方 Wiki 总表复核一眼）。'],
    checklist,
    wikiCheckUrl: WEAPON_KEEP_CATALOG.sourceUrl,
  };
}

export type KeepFilterGroup = 'all' | 'ingredients' | 'questOrRare' | 'incarnons';

export interface KeepListRow {
  id: string;
  group: Exclude<KeepFilterGroup, 'all'>;
  groupLabel: string;
  nameZh: string;
  english: string;
  detail: string;
}

export function getKeepReferenceRows(query = '', group: KeepFilterGroup = 'all'): KeepListRow[] {
  const rows: KeepListRow[] = [];
  if (group === 'all' || group === 'ingredients') {
    for (const r of WEAPON_KEEP_CATALOG.ingredients) {
      rows.push({
        id: 'ing:' + r.english,
        group: 'ingredients',
        groupLabel: '⛔ 合成前置',
        nameZh: r.nameZh,
        english: r.english,
        detail: `用于合成：${r.buildsInto}`,
      });
    }
  }
  if (group === 'all' || group === 'questOrRare') {
    for (const r of WEAPON_KEEP_CATALOG.questOrRare) {
      rows.push({
        id: 'rare:' + r.english,
        group: 'questOrRare',
        groupLabel: '⛔ 剧情/难重获',
        nameZh: r.nameZh,
        english: r.english,
        detail: r.reason,
      });
    }
  }
  if (group === 'all' || group === 'incarnons') {
    for (const r of WEAPON_KEEP_CATALOG.incarnons) {
      rows.push({
        id: 'inc:' + r.english,
        group: 'incarnons',
        groupLabel: '⚡ 灵化之源',
        nameZh: r.nameZh,
        english: r.english,
        detail: r.note,
      });
    }
  }

  const q = query.trim().toLowerCase();
  if (!q) return rows;
  return rows.filter(r =>
    `${r.nameZh} ${r.english} ${r.detail} ${r.groupLabel}`.toLowerCase().includes(q),
  );
}
