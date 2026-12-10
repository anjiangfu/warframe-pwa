import {resolveChineseWeaponToEnglish,stripWeaponVariant} from './riven-weapons';

export const DE_WEEKLY_RIVENS_URL = 'https://www-static.warframe.com/repos/weeklyRivensPC.json';
export const RIVEN_MARKET_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export type RivenWeaponKind = 'gun' | 'melee';
export type StatPositiveTier = 'S' | 'A' | 'B' | 'C';
export type StatNegativeImpact = 'harmless' | 'mild' | 'harmful' | 'fatal';

export interface RivenStatDef {
  id: string;
  labelZh: string;
  wmSlug: string;
  kind: 'gun' | 'melee' | 'both';
  positiveTier: StatPositiveTier;
  negativeImpact: StatNegativeImpact;
  posNote: string;
  negNote: string;
}

export const RIVEN_STATS: RivenStatDef[] = [
  {id:'multishot',labelZh:'多重射击（Multishot）',wmSlug:'multishot',kind:'gun',positiveTier:'S',negativeImpact:'fatal',posNote:'枪械最顶级核心乘区，几乎所有枪械通用首选。',negNote:'毁卡负：直接大幅削减总伤害与异常触发数，建议重洗。'},
  {id:'crit_chance',labelZh:'暴击几率（Critical Chance）',wmSlug:'critical_chance',kind:'both',positiveTier:'S',negativeImpact:'fatal',posNote:'暴击/灵化武器核心词条，轻松突破橙/红暴阈值。',negNote:'高危负：对暴击与灵化武器极伤（仅极少数纯触发武器例外）。'},
  {id:'crit_damage',labelZh:'暴击伤害（Critical Damage）',wmSlug:'critical_damage',kind:'both',positiveTier:'S',negativeImpact:'fatal',posNote:'极稀缺独立增伤乘区，绝大多数武器最保值词条。',negNote:'毁卡负：直接腰斩暴击收益，绝大多数武器不可接受。'},
  {id:'range',labelZh:'攻击范围（Range）',wmSlug:'range',kind:'melee',positiveTier:'S',negativeImpact:'fatal',posNote:'近战刷图手感与清怪效率顶级词条。',negNote:'毁卡负：大幅缩短近战挥砍范围，手感极差。'},
  {id:'attack_speed',labelZh:'攻击速度（Attack Speed）',wmSlug:'fire_rate_/_attack_speed',kind:'melee',positiveTier:'S',negativeImpact:'fatal',posNote:'近战核心DPS与手感词条，可省出一个攻速卡槽。',negNote:'毁卡负：攻速过慢严重拖累输出与连击积累。'},
  {id:'fire_rate',labelZh:'射速（Fire Rate）',wmSlug:'fire_rate_/_attack_speed',kind:'gun',positiveTier:'A',negativeImpact:'harmful',posNote:'大幅提升 DPS 与灵化充能速度，非常适合光束/步枪。',negNote:'较伤负：拖慢射速与手感（少数单发武器可接受）。'},
  {id:'damage',labelZh:'基础伤害（Damage）',wmSlug:'base_damage_/_melee_damage',kind:'both',positiveTier:'A',negativeImpact:'fatal',posNote:'泛用增伤，可替代膛线/压迫点或与赋能互补。',negNote:'毁卡负：扣基础伤害会严重拖累整体倍率，通常必须重洗。'},
  {id:'toxin',labelZh:'毒素伤害（Toxin）',wmSlug:'toxin_damage',kind:'both',positiveTier:'A',negativeImpact:'mild',posNote:'极灵活元素：可直组病毒/腐蚀或直穿护盾。',negNote:'轻微负：通常不会出现单元素负词条。'},
  {id:'heat',labelZh:'火焰伤害（Heat）',wmSlug:'heat_damage',kind:'both',positiveTier:'A',negativeImpact:'mild',posNote:'热门元素：兼顾减甲与叠加持续灼烧伤害。',negNote:'轻微负：通常不会出现单元素负词条。'},
  {id:'electric',labelZh:'电击伤害（Electric）',wmSlug:'electric_damage',kind:'both',positiveTier:'A',negativeImpact:'mild',posNote:'适配近战影响赋能与范围电链流派，或组腐蚀/辐射。',negNote:'轻微负：通常不会出现单元素负词条。'},
  {id:'cold',labelZh:'冰冻伤害（Cold）',wmSlug:'cold_damage',kind:'both',positiveTier:'A',negativeImpact:'mild',posNote:'可组病毒或叠加冰冷暴伤加成。',negNote:'轻微负：通常不会出现单元素负词条。'},
  {id:'status_chance',labelZh:'触发几率（Status Chance）',wmSlug:'status_chance',kind:'both',positiveTier:'A',negativeImpact:'harmful',posNote:'触发/异常/近战影响流派关键词条。',negNote:'较伤负：会明显削弱异常叠层速度。'},
  {id:'initial_combo',labelZh:'初始连击（Initial Combo）',wmSlug:'initial_combo',kind:'melee',positiveTier:'A',negativeImpact:'mild',posNote:'重击流与陶瓷匕首等特化玩法核心词条。',negNote:'轻微负：普通轻击流几乎无感。'},
  {id:'faction_grineer',labelZh:'对 Grineer 伤害（Bane Grineer）',wmSlug:'damage_vs_grineer',kind:'both',positiveTier:'A',negativeImpact:'harmful',posNote:'独立歧视乘区（异常双算），高难钢铁之路收益高。',negNote:'较伤负：日常 Grineer 敌人占比高，扣伤害很亏。'},
  {id:'punch_through',labelZh:'穿透（Punch Through）',wmSlug:'punch_through',kind:'gun',positiveTier:'B',negativeImpact:'mild',posNote:'非爆炸步枪清走廊群怪非常好用。',negNote:'轻微负：多数爆炸/范围武器无影响。'},
  {id:'reload',labelZh:'装填速度（Reload Speed）',wmSlug:'reload_speed',kind:'gun',positiveTier:'B',negativeImpact:'mild',posNote:'改善短弹匣或慢换弹武器手感。',negNote:'轻微负：长弹匣/电池武器基本无伤，短弹匣略卡手。'},
  {id:'magazine',labelZh:'弹匣容量（Magazine Capacity）',wmSlug:'magazine_capacity',kind:'gun',positiveTier:'B',negativeImpact:'mild',posNote:'提升续航与连射舒适度，对短弹匣或灵化充能武器较实用。',negNote:'轻微负：大弹匣或单发/弓箭武器影响较小，短弹匣武器会略卡手。'},
  {id:'status_duration',labelZh:'触发时间（Status Duration）',wmSlug:'status_duration',kind:'both',positiveTier:'B',negativeImpact:'fatal',posNote:'提升切割/火/毒持续伤害总跳数。',negNote:'高危负：会让切割/火/毒等持续伤害大幅缩短甚至不生效！'},
  {id:'combo_duration',labelZh:'连击持续时间（Combo Duration）',wmSlug:'combo_duration',kind:'melee',positiveTier:'B',negativeImpact:'harmful',posNote:'可省掉漂移接触或 N 精续连击。',negNote:'较伤负：极易断连击，严重影响急进猛突/创口溃烂。'},
  {id:'slash',labelZh:'切割伤害（Slash）',wmSlug:'slash_damage',kind:'both',positiveTier:'B',negativeImpact:'harmful',posNote:'提高切割触发权重。',negNote:'较伤负：对靠物理切割出伤的武器较伤；纯元素武器基本无伤。'},
  {id:'impact',labelZh:'冲击伤害（Impact）',wmSlug:'impact_damage',kind:'both',positiveTier:'C',negativeImpact:'harmless',posNote:'一般非核心增伤词条。',negNote:'顶级无伤负！负冲击还能降低垃圾物理权重，变相提高元素/切割触发占比。'},
  {id:'puncture',labelZh:'穿刺伤害（Puncture）',wmSlug:'puncture_damage',kind:'both',positiveTier:'C',negativeImpact:'harmless',posNote:'一般非核心增伤词条。',negNote:'顶级无伤负！多数武器几乎零损失且大幅拉高正词条数值。'},
  {id:'zoom',labelZh:'变焦（Zoom）',wmSlug:'zoom',kind:'gun',positiveTier:'C',negativeImpact:'harmless',posNote:'多数实战不需要高倍镜，常视为废词条。',negNote:'神级无伤负！减变焦视野更开阔，同时拉高正词条上限。'},
  {id:'faction_infested',labelZh:'对 Infested 伤害（Bane Infested）',wmSlug:'damage_vs_infested',kind:'both',positiveTier:'C',negativeImpact:'harmless',posNote:'感染者本身较脆，正词条价值偏低。',negNote:'常见无伤负！感染者普遍低甲易秒，负对 I 伤实战影响极小。'},
  {id:'faction_corpus',labelZh:'对 Corpus 伤害（Bane Corpus）',wmSlug:'damage_vs_corpus',kind:'both',positiveTier:'C',negativeImpact:'mild',posNote:'针对 Corpus 场景偶有价值。',negNote:'轻微负：日常可接受，但在 Corpus 高难图略有损失。'},
  {id:'recoil',labelZh:'武器后坐力（Recoil）',wmSlug:'recoil',kind:'gun',positiveTier:'C',negativeImpact:'harmless',posNote:'仅少数极端后坐力枪械在意。',negNote:'常见无伤负（增加后坐力）：对光束武器或带稳定插槽的枪几乎无感。'},
  {id:'ammo_max',labelZh:'最大弹药（Ammo Maximum）',wmSlug:'ammo_maximum',kind:'gun',positiveTier:'C',negativeImpact:'mild',posNote:'仅极少数缺弹爆炸武器略有用。',negNote:'轻微/无伤负：灵化武器和电池武器几乎完全无伤。'},
  {id:'projectile_speed',labelZh:'投射物速度（Projectile Speed）',wmSlug:'projectile_speed',kind:'gun',positiveTier:'C',negativeImpact:'mild',posNote:'改善弓箭/霰弹衰减与弹道。',negNote:'轻微负：即时命中（Hitscan）枪械影响极小，霰弹则较伤衰减。'},
  {id:'finisher',labelZh:'处决伤害（Finisher Damage）',wmSlug:'finisher_damage',kind:'melee',positiveTier:'C',negativeImpact:'harmless',posNote:'仅极少数处决特化玩法需要。',negNote:'近战顶级无伤负！平时普通挥砍与重击完全不受影响。'},
  {id:'slide_crit',labelZh:'滑行攻击暴击率（Slide Crit）',wmSlug:'critical_chance_on_slide_attack',kind:'melee',positiveTier:'C',negativeImpact:'harmless',posNote:'老版本流派，当前主流已较少依赖滑砍。',negNote:'近战顶级无伤负！不影响常规轻重击输出且拉高正词条数值。'},
  {id:'heavy_eff',labelZh:'重击效率（Heavy Attack Efficiency）',wmSlug:'channeling_efficiency',kind:'melee',positiveTier:'B',negativeImpact:'harmless',posNote:'重击流省连击的实用词条。',negNote:'常规轻击流无伤负！不影响平时平砍清怪。'},
];

export interface WeeklyRivenStatRow {
  itemType: string;
  compatibility: string | null;
  rerolled: boolean;
  avg: number | null;
  median: number | null;
  min: number | null;
  max: number | null;
  stddev: number | null;
  pop: number | null;
}

export interface WeaponRivenMarketSummary {
  weaponName: string;
  itemType: string;
  unrolled: WeeklyRivenStatRow | null;
  rolled: WeeklyRivenStatRow | null;
}

export interface RivenMarketSnapshot {
  schemaVersion: 1;
  fetchedAt: string;
  expiresAt: string;
  sourceUrl: string;
  weapons: Record<string, WeaponRivenMarketSummary>;
  totalWeapons: number;
}

function extractStringField(block: string, key: string): string | null {
  const re = new RegExp(`(?:"|')?${key}(?:"|')?\\s*:\\s*(null|'(?:\\\\.|[^'\\\\])*'|"(?:\\\\.|[^"\\\\])*")`);
  const m = block.match(re);
  if (!m || m[1] === 'null') return null;
  return m[1]
    .slice(1, -1)
    .replace(/\\'/g, "'")
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\')
    .trim();
}

function extractNumberField(block: string, key: string): number | null {
  const re = new RegExp(`(?:"|')?${key}(?:"|')?\\s*:\\s*(-?\\d+(?:\\.\\d+)?)`);
  const m = block.match(re);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

function extractBoolField(block: string, key: string): boolean {
  const re = new RegExp(`(?:"|')?${key}(?:"|')?\\s*:\\s*(true|false)`);
  const m = block.match(re);
  return m ? m[1] === 'true' : false;
}

/**
 * Safely parses DE's weeklyRivensPC.json (which uses JS object literal single quotes rather than strict JSON)
 * without using eval() or Function(). Also accepts strict JSON.
 */
export function parseWeeklyRivensText(
  rawText: string,
  fetchedAt = new Date().toISOString(),
  sourceUrl = DE_WEEKLY_RIVENS_URL,
  ttlMs = RIVEN_MARKET_CACHE_TTL_MS,
): RivenMarketSnapshot {
  const blocks = rawText.match(/\{[^{}]*\}/g) ?? [];
  const weapons: Record<string, WeaponRivenMarketSummary> = {};

  for (const block of blocks) {
    const itemType = extractStringField(block, 'itemType');
    const compatibility = extractStringField(block, 'compatibility');
    if (!itemType || !compatibility) continue;

    const row: WeeklyRivenStatRow = {
      itemType,
      compatibility,
      rerolled: extractBoolField(block, 'rerolled'),
      avg: extractNumberField(block, 'avg'),
      median: extractNumberField(block, 'median'),
      min: extractNumberField(block, 'min'),
      max: extractNumberField(block, 'max'),
      stddev: extractNumberField(block, 'stddev'),
      pop: extractNumberField(block, 'pop'),
    };

    const key = compatibility.toLowerCase();
    if (!weapons[key]) {
      weapons[key] = {
        weaponName: compatibility,
        itemType,
        unrolled: null,
        rolled: null,
      };
    }
    if (row.rerolled) weapons[key].rolled = row;
    else weapons[key].unrolled = row;
  }

  const fetchedMs = Date.parse(fetchedAt);
  const safeFetchedAt = Number.isFinite(fetchedMs) ? new Date(fetchedMs).toISOString() : new Date().toISOString();
  const expiresAt = new Date((Number.isFinite(fetchedMs) ? fetchedMs : Date.now()) + ttlMs).toISOString();

  return {
    schemaVersion: 1,
    fetchedAt: safeFetchedAt,
    expiresAt,
    sourceUrl,
    weapons,
    totalWeapons: Object.keys(weapons).length,
  };
}

export function findRivenMarketByWeapon(
  snapshot: RivenMarketSnapshot | null,
  weaponName: string,
): WeaponRivenMarketSummary | null {
  if (!snapshot) return null;
  const resolvedEn = resolveChineseWeaponToEnglish(weaponName) ?? weaponName;
  const cleaned = stripWeaponVariant(resolvedEn).toLowerCase();
  if (!cleaned) return null;
  if (snapshot.weapons[cleaned]) return snapshot.weapons[cleaned];
  const exactKey = Object.keys(snapshot.weapons).find(k => k === resolvedEn.trim().toLowerCase());
  if (exactKey) return snapshot.weapons[exactKey];
  const partialKey = Object.keys(snapshot.weapons).find(k => k.includes(cleaned) || cleaned.includes(k));
  return partialKey ? snapshot.weapons[partialKey] : null;
}

export function buildWarframeMarketRivenUrl(
  weaponEnglish: string,
  positiveIds: string[] = [],
  negativeId: string | null = null,
): string {
  const resolvedEn = resolveChineseWeaponToEnglish(weaponEnglish) ?? weaponEnglish;
  const baseName = stripWeaponVariant(resolvedEn)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  const params = new URLSearchParams();
  if (baseName) params.set('weapon_url_name', baseName);
  const posSlugs = positiveIds
    .map(id => RIVEN_STATS.find(s => s.id === id)?.wmSlug)
    .filter((s): s is string => Boolean(s));
  if (posSlugs.length > 0) params.set('positive_stats', posSlugs.join(','));
  if (negativeId) {
    const negSlug = RIVEN_STATS.find(s => s.id === negativeId)?.wmSlug;
    if (negSlug) params.set('negative_stats', negSlug);
  }
  params.set('sort_by', 'price_asc');
  return `https://warframe.market/auctions/search?type=riven&${params.toString()}`;
}

export interface RivenEvaluationInput {
  weaponName: string;
  weaponKind: RivenWeaponKind;
  positiveIds: string[];
  negativeId: string | null;
  disposition?: number | null;
  market?: WeaponRivenMarketSummary | null;
}

export interface RivenEvaluationResult {
  grade: 'S' | 'A' | 'B' | 'C';
  gradeLabel: string;
  summary: string;
  positiveNotes: string[];
  negativeNote: string;
  dispositionNote: string;
  marketNote: string;
  wmUrl: string;
}

export function evaluateRivenRoll(input: RivenEvaluationInput): RivenEvaluationResult {
  const posDefs = input.positiveIds
    .map(id => RIVEN_STATS.find(s => s.id === id))
    .filter((s): s is RivenStatDef => Boolean(s));
  const negDef = input.negativeId ? RIVEN_STATS.find(s => s.id === input.negativeId) ?? null : null;

  const tierScore: Record<StatPositiveTier, number> = {S: 30, A: 20, B: 10, C: 2};
  let score = 0;
  let sCount = 0;
  let abCount = 0;

  for (const p of posDefs) {
    score += tierScore[p.positiveTier];
    if (p.positiveTier === 'S') sCount += 1;
    if (p.positiveTier === 'A' || p.positiveTier === 'B') abCount += 1;
  }

  let negativeNote = '无负词条（纯 2+0 / 3+0）：正词条数值上限低于带负词条的版本，但无副作用，稳定可用。';
  if (negDef) {
    if (negDef.negativeImpact === 'harmless') {
      score += 18;
      negativeNote = `🟢 顶级无伤负「${negDef.labelZh}」：${negDef.negNote}`;
    } else if (negDef.negativeImpact === 'mild') {
      score += 8;
      negativeNote = `🟡 轻微影响负「${negDef.labelZh}」：${negDef.negNote}`;
    } else if (negDef.negativeImpact === 'harmful') {
      score -= 18;
      negativeNote = `🟠 较伤负词条「${negDef.labelZh}」：${negDef.negNote}`;
    } else {
      score -= 42;
      negativeNote = `🔴 毁卡负词条「${negDef.labelZh}」：${negDef.negNote}`;
    }
  }

  let grade: 'S' | 'A' | 'B' | 'C' = 'C';
  let gradeLabel = 'C · 胚子方向（建议继续洗或按未洗胚子价处理）';
  let summary = '当前词条核心有效收益偏低或带明显毁卡负，不建议按成品高价挂单，留着当底胚继续洗或按底价出。';

  if (posDefs.length < 2) {
    grade = 'C';
    gradeLabel = '待补全 · 请至少选择 2 个正词条';
    summary = '标准紫卡至少包含 2 个正词条；选满 2~3 个正词条与可选 1 个负词条即可生成方向评估。';
  } else if (negDef?.negativeImpact === 'fatal') {
    grade = 'C';
    gradeLabel = 'C · 带毁卡负词条（建议继续洗）';
    summary = '虽然有部分正词条，但负词条对核心输出/手感损伤极大，通常只能按胚子估值，建议继续洗。';
  } else if (score >= 72 && sCount >= 2) {
    grade = 'S';
    gradeLabel = 'S · 极品 / 毕业词条方向';
    summary =
      negDef?.negativeImpact === 'harmless'
        ? '多条顶级核心正词条 + 无伤负大幅拉高数值上限，属于毕业级极品方向！出货前务必对照 WM 同词条挂单比价。'
        : '多条核心顶级词条齐全且无毁卡负，实战表现极强，强烈建议自用或高价对照 WM 同类挂单出货。';
  } else if (score >= 48 && (sCount >= 1 || abCount >= 2)) {
    grade = 'A';
    gradeLabel = 'A · 实用强力可自用 / 小极品';
    summary = '核心有效词条扎实，自用完全够打高难钢铁之路；如果打算高价出售可对照 WM 挂单，追求极致再考虑继续洗。';
  } else if (score >= 28) {
    grade = 'B';
    gradeLabel = 'B · 过渡可用 / 适合继续洗';
    summary = '有一定实用词条可以临时插上过渡，但距离毕业词条还有提升空间，赤毒充裕时建议继续洗。';
  }

  const dispositionNote =
    typeof input.disposition === 'number'
      ? input.disposition >= 4
        ? `紫卡倾向 ${input.disposition}/5 星（高倾向）：紫卡数值极高，非常值得洗好卡替换普通 MOD。`
        : input.disposition === 3
          ? `紫卡倾向 3/5 星（中等倾向）：需优质双/三核心词条（最好带无伤负）才能稳定超越普通顶级 MOD。`
          : `紫卡倾向 ${input.disposition}/5 星（低倾向）：紫卡数值偏低，通常只追求极品词条或省卡槽（如单卡补双元素/暴伤）。`
      : '紫卡倾向未指定（可先在「全游戏实时检索」查该武器自动带入倾向星级）。';

  let marketNote =
    '尚未同步 DE 官方每周紫卡成交数据；可点击上方「同步 DE 官方成交行情」查看未洗/已洗均价与中位数。';
  if (input.market) {
    const un = input.market.unrolled;
    const ro = input.market.rolled;
    const parts: string[] = [];
    if (un) {
      parts.push(
        `未洗胚子：中位 ${un.median ?? '?'} 白金（均价 ${un.avg ?? '?'}，区间 ${un.min ?? '?'}~${un.max ?? '?'}）`,
      );
    }
    if (ro) {
      parts.push(
        `已洗成交：中位 ${ro.median ?? '?'} 白金（均价 ${ro.avg ?? '?'}，区间 ${ro.min ?? '?'}~${ro.max ?? '?'}）`,
      );
    }
    const pop = ro?.pop ?? un?.pop;
    marketNote =
      parts.join('；') +
      (pop !== null && pop !== undefined ? `；市场热度指数 ${pop}。` : '。') +
      '（来源：DE 官方 PC 每周真实成交统计，非实时一口价）';
  }

  return {
    grade,
    gradeLabel,
    summary,
    positiveNotes: posDefs.map(p => `[${p.positiveTier}级] ${p.labelZh}：${p.posNote}`),
    negativeNote,
    dispositionNote,
    marketNote,
    wmUrl: buildWarframeMarketRivenUrl(input.weaponName, input.positiveIds, input.negativeId),
  };
}
