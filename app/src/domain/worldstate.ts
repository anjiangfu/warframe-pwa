import type {OnlineCacheMeta} from './model';
import {findRivenWeapon} from './riven-weapons';

export const WFCD_PC_ENDPOINT = 'https://api.warframestat.us/pc/?language=zh';
export const WFCD_PC_FALLBACK_ENDPOINT = 'https://api.warframestat.us/pc/';
export const WFCD_MIRROR_ENDPOINTS = [
  'https://cdn.jsdelivr.net/gh/anjiangfu/warframe-pwa@worldstate-data/worldstate.json',
  'https://fastly.jsdelivr.net/gh/anjiangfu/warframe-pwa@worldstate-data/worldstate.json',
  'https://raw.githubusercontent.com/anjiangfu/warframe-pwa/worldstate-data/worldstate.json',
] as const;
export const DEFAULT_WORLDSTATE_TTL_MS = 5 * 60 * 1000;
export const MIRROR_WORLDSTATE_TTL_MS = 15 * 60 * 1000;

export interface CycleSummary {
  id: 'cetus' | 'vallis' | 'cambion' | 'zariman' | 'duviri';
  titleZh: string;
  stateLabel: string;
  rawState: string;
  expiry: string | null;
  shortString: string | null;
}

export interface VoidTraderInventoryItem {
  item: string;
  ducats: number | null;
  credits: number | null;
}

export interface VoidTraderSummary {
  active: boolean;
  character: string;
  location: string;
  activation: string | null;
  expiry: string | null;
  inventoryCount: number;
  inventorySample: VoidTraderInventoryItem[];
  inventoryItems?: VoidTraderInventoryItem[];
}

export interface WorldEventSummary {
  id: string;
  title: string;
  faction: string | null;
  node: string | null;
  description: string | null;
  expiry: string | null;
  progressPercent: number | null;
  rewardSummary: string[];
  verification: 'official-api-summary';
}

export interface NightwaveChallengeSummary {
  id: string;
  title: string;
  desc: string;
  reputation: number | null;
  isDaily: boolean;
  isElite: boolean;
  expiry: string | null;
}

export interface NightwaveSummary {
  season: number | null;
  expiry: string | null;
  activeChallenges: NightwaveChallengeSummary[];
}

export interface SortieSummary {
  boss: string;
  faction: string;
  expiry: string | null;
  variants: {missionType: string; modifier: string; node: string}[];
}

export interface ArchonHuntSummary {
  boss: string;
  faction: string;
  expiry: string | null;
  missions: {type: string; node: string}[];
}

export interface FissureHighlight {
  id: string;
  tier: string;
  tierZh: string;
  missionType: string;
  node: string;
  enemy: string;
  isHard: boolean;
  isStorm: boolean;
  expiry: string | null;
}

export interface FissureSummary {
  totalActive: number;
  steelPathCount: number;
  normalCount: number;
  byTier: Record<string, number>;
  highlights: FissureHighlight[];
  allActive?: FissureHighlight[];
}

export interface NewsItemSummary {
  id: string;
  title: string;
  link: string;
  date: string | null;
  isUpdate: boolean;
}

export interface DuviriCircuitSummary {
  normalWarframes: string[];
  steelPathIncarnons: string[];
  expiry: string | null;
}

export interface SteelPathRewardItem {
  nameZh: string;
  nameEn: string;
  cost: number;
}

export interface SteelPathSummary {
  currentRewardZh: string;
  currentRewardEn: string;
  cost: number;
  expiry: string | null;
  incursionsExpiry: string | null;
  rotation: SteelPathRewardItem[];
}

export interface ArchimedeaMissionSummary {
  missionType: string;
  faction: string;
  deviation: string | null;
}

export interface ArchimedeaSummary {
  id: string;
  labelZh: string;
  expiry: string | null;
  missions: ArchimedeaMissionSummary[];
}

export interface InvasionSummary {
  id: string;
  node: string;
  desc: string;
  attackerFaction: string;
  defenderFaction: string;
  attackerRewards: string[];
  defenderRewards: string[];
  highValue: boolean;
  completion: number | null;
}

export interface CalendarSummary {
  seasonZh: string;
  expiry: string | null;
}

export interface WorldStateSnapshot {
  schemaVersion: 1;
  platform: 'pc';
  apiTimestamp: string | null;
  meta: OnlineCacheMeta;
  cycles: CycleSummary[];
  voidTrader: VoidTraderSummary | null;
  events: WorldEventSummary[];
  nightwave: NightwaveSummary | null;
  sortie: SortieSummary | null;
  archonHunt: ArchonHuntSummary | null;
  fissures: FissureSummary;
  news: NewsItemSummary[];
  duviriCircuit?: DuviriCircuitSummary | null;
  steelPath?: SteelPathSummary | null;
  archimedeas?: ArchimedeaSummary[];
  invasions?: InvasionSummary[];
  calendar?: CalendarSummary | null;
}

export type CacheFreshness = 'empty' | 'fresh' | 'stale';

const HAS_CJK = /[\u4e00-\u9fff]/;

const STATE_LABELS: Record<string, string> = {
  day: '白昼（Day）',
  night: '夜晚（Night）',
  warm: '温暖（Warm）',
  cold: '寒冷（Cold）',
  fass: 'Fass（活跃期）',
  vome: 'Vome（沉寂期）',
  grineer: 'Grineer 占领',
  corpus: 'Corpus 占领',
  joy: '喜悦螺旋（Joy）',
  anger: '愤怒螺旋（Anger）',
  envy: '嫉妒螺旋（Envy）',
  sorrow: '悲伤螺旋（Sorrow）',
  fear: '恐惧螺旋（Fear）',
};

const TIER_LABELS: Record<string, string> = {
  Lith: '古纪（Lith）',
  Meso: '前纪（Meso）',
  Neo: '中纪（Neo）',
  Axi: '后纪（Axi）',
  Requiem: '安魂（Requiem）',
  Omnia: '全能（Omnia）',
};

const MISSION_TYPE_LABELS: Record<string, string> = {
  capture: '捕获（Capture）',
  exterminate: '歼灭（Exterminate）',
  extermination: '歼灭（Exterminate）',
  survival: '生存（Survival）',
  defense: '防御（Defense）',
  'mobile defense': '移动防御（Mobile Defense）',
  spy: '间谍（Spy）',
  rescue: '救援（Rescue）',
  sabotage: '破坏（Sabotage）',
  disruption: '中断（Disruption）',
  interception: '拦截（Interception）',
  excavation: '挖掘（Excavation）',
  hijack: '劫持（Hijack）',
  assassination: '刺杀（Assassination）',
  defection: '叛逃（Defection）',
  alchemy: '炼金（Alchemy）',
  'void cascade': '虚空覆涌（Void Cascade）',
  'void flood': '虚空洪流（Void Flood）',
  'void armageddon': '虚空末日（Void Armageddon）',
  'mirror defense': '镜像防御（Mirror Defense）',
  'conjunction survival': '结合生存（Conjunction Survival）',
  skirmish: '前哨战（Skirmish）',
  volatile: '爆发（Volatile）',
  orpheus: '奥菲斯（Orphix）',
  orphix: '奥菲斯（Orphix）',
  'crossfire exterminate': '多方交战歼灭（Crossfire Exterminate）',
  hive: '清巢（Hive）',
  infested: '感染者清剿（Infested）',
};

const FACTION_LABELS: Record<string, string> = {
  grineer: 'Grineer（克隆尼）',
  corpus: 'Corpus（科普斯）',
  infested: 'Infested（感染者）',
  corrupted: 'Corrupted（堕落者）',
  orokin: 'Orokin（奥罗金）',
  narmer: '合一众（Narmer）',
  'the murmur': '低语者（The Murmur）',
  murmur: '低语者（The Murmur）',
  scaldra: '炽蛇军（Scaldra）',
  techrot: '科腐者（Techrot）',
  crossfire: '多方交战（Crossfire）',
};

const MODIFIER_LABELS: Record<string, string> = {
  'augmented enemy armor': '敌人护甲强化（Augmented Enemy Armor）',
  'augmented enemy shields': '敌人护盾强化（Augmented Enemy Shields）',
  'energy reduction': '能量上限降低（Energy Reduction）',
  'eximus stronghold': '卓越者大本营（Eximus Stronghold）',
  'extreme cold': '极度寒冷（Extreme Cold）',
  'dense fog': '浓雾（Dense Fog）',
  'radiation hazard': '辐射灾害（Radiation Hazard）',
  'cryogenic leakage': '低温泄漏（Cryogenic Leakage）',
  'electromagnetic anomalies': '电磁异常（Electromagnetic Anomalies）',
  'fire': '火灾环境（Fire）',
  'low gravity': '低重力（Low Gravity）',
  'weapon restriction: melee only': '武器限制：仅近战（Melee Only）',
  'weapon restriction: primary only': '武器限制：仅主武器（Primary Only）',
  'weapon restriction: secondary only': '武器限制：仅副武器（Secondary Only）',
  'weapon restriction: sniper only': '武器限制：仅狙击枪（Sniper Only）',
  'weapon restriction: bow only': '武器限制：仅弓箭（Bow Only）',
  'weapon restriction: shotgun only': '武器限制：仅霰弹枪（Shotgun Only）',
  'weapon restriction: assault rifle only': '武器限制：仅突击步枪（Assault Rifle Only）',
};

function asObject(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function asString(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

function asNumber(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function asIsoDate(v: unknown): string | null {
  const text = asString(v);
  if (!text) return null;
  return Number.isFinite(Date.parse(text)) ? text : null;
}

function translateState(raw: string): string {
  const key = raw.trim().toLowerCase();
  return STATE_LABELS[key] ?? raw;
}

export function translateFissureTier(tier: string): string {
  if (HAS_CJK.test(tier)) return tier;
  return TIER_LABELS[tier] ?? tier;
}

export function translateMissionType(raw: string): string {
  if (HAS_CJK.test(raw)) return raw;
  return MISSION_TYPE_LABELS[raw.trim().toLowerCase()] ?? raw;
}

export function translateFaction(raw: string): string {
  if (HAS_CJK.test(raw)) return raw;
  return FACTION_LABELS[raw.trim().toLowerCase()] ?? raw;
}

export function translateModifier(raw: string): string {
  if (HAS_CJK.test(raw)) return raw;
  const lower = raw.trim().toLowerCase();
  if (MODIFIER_LABELS[lower]) return MODIFIER_LABELS[lower];
  if (lower.startsWith('enemy elemental enhancement:')) {
    const elem = raw.slice(raw.indexOf(':') + 1).trim();
    return `敌人元素强化：${elem}（${raw}）`;
  }
  if (lower.startsWith('enemy physical enhancement:')) {
    const phys = raw.slice(raw.indexOf(':') + 1).trim();
    return `敌人物理强化：${phys}（${raw}）`;
  }
  return raw;
}

export function isExpired(expiry: string | null | undefined, nowMs = Date.now()): boolean {
  if (!expiry) return false;
  const target = Date.parse(expiry);
  if (!Number.isFinite(target)) return false;
  return target <= nowMs;
}

export function getCacheFreshness(meta: OnlineCacheMeta | undefined | null, nowMs = Date.now()): CacheFreshness {
  if (!meta) return 'empty';
  const expiresAt = Date.parse(meta.expiresAt);
  if (!Number.isFinite(expiresAt)) return 'stale';
  return expiresAt > nowMs ? 'fresh' : 'stale';
}

export function formatRemaining(expiry: string | null | undefined, nowMs = Date.now()): string {
  if (!expiry) return '时间未公布';
  const target = Date.parse(expiry);
  if (!Number.isFinite(target)) return '时间未公布';
  const diffMs = target - nowMs;
  if (diffMs <= 0) return '已过截止时间（缓存待刷新）';
  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `剩余 ${days}天 ${hours}小时`;
  if (hours > 0) return `剩余 ${hours}小时 ${minutes}分`;
  if (minutes > 0) return `剩余 ${minutes}分`;
  return '不足 1 分钟';
}

function parseCycle(
  id: CycleSummary['id'],
  titleZh: string,
  raw: unknown,
  fallbackStateKey?: string,
): CycleSummary | null {
  const obj = asObject(raw);
  if (!obj) return null;
  const rawState =
    asString(obj.state) ??
    (fallbackStateKey && typeof obj[fallbackStateKey] === 'boolean'
      ? obj[fallbackStateKey]
        ? 'day'
        : 'night'
      : null);
  if (!rawState) return null;
  return {
    id,
    titleZh,
    rawState,
    stateLabel: translateState(rawState),
    expiry: asIsoDate(obj.expiry),
    shortString: asString(obj.shortString),
  };
}

function parseVoidTrader(raw: unknown): VoidTraderSummary | null {
  const obj = asObject(raw);
  if (!obj) return null;
  const inventoryRaw = Array.isArray(obj.inventory) ? obj.inventory : [];
  const inventoryItems: VoidTraderInventoryItem[] = [];
  for (const entry of inventoryRaw.slice(0, 60)) {
    const row = asObject(entry);
    const item = asString(row?.item);
    if (!item) continue;
    inventoryItems.push({
      item,
      ducats: asNumber(row?.ducats),
      credits: asNumber(row?.credits),
    });
  }
  const rawChar = asString(obj.character);
  const character =
    rawChar && rawChar.toLowerCase() === "baro ki'teer"
      ? "虚空商人（Baro Ki'Teer）"
      : rawChar ?? "虚空商人（Baro Ki'Teer）";
  return {
    active: Boolean(obj.active),
    character,
    location: asString(obj.location) ?? '位置待公布',
    activation: asIsoDate(obj.activation),
    expiry: asIsoDate(obj.expiry),
    inventoryCount: inventoryRaw.length,
    inventorySample: inventoryItems.slice(0, 8),
    inventoryItems,
  };
}

function parseEvents(raw: unknown): WorldEventSummary[] {
  if (!Array.isArray(raw)) return [];
  const list: WorldEventSummary[] = [];
  for (const entry of raw) {
    const obj = asObject(entry);
    if (!obj) continue;
    const id = asString(obj.id);
    const title = asString(obj.description) ?? asString(obj.tooltip);
    if (!id || !title) continue;
    const rewards: string[] = [];
    if (Array.isArray(obj.rewards)) {
      for (const r of obj.rewards) {
        const rewardObj = asObject(r);
        const asText = asString(rewardObj?.asString);
        if (asText) rewards.push(asText);
      }
    }
    const health = asNumber(obj.health);
    const score = asNumber(obj.currentScore);
    const maxScore = asNumber(obj.maximumScore);
    let progressPercent: number | null = null;
    if (health !== null) progressPercent = Math.max(0, Math.min(100, Math.round(health)));
    else if (score !== null && maxScore !== null && maxScore > 0) {
      progressPercent = Math.max(0, Math.min(100, Math.round((score / maxScore) * 100)));
    }
    const rawFaction = asString(obj.faction);
    list.push({
      id,
      title,
      faction: rawFaction ? translateFaction(rawFaction) : null,
      node: asString(obj.node) ?? asString(obj.victimNode),
      description: asString(obj.tooltip),
      expiry: asIsoDate(obj.expiry),
      progressPercent,
      rewardSummary: [...new Set(rewards)],
      verification: 'official-api-summary',
    });
  }
  return list;
}

function parseNightwave(raw: unknown): NightwaveSummary | null {
  const obj = asObject(raw);
  if (!obj) return null;
  const challengesRaw = Array.isArray(obj.activeChallenges) ? obj.activeChallenges : [];
  const activeChallenges: NightwaveChallengeSummary[] = [];
  for (const entry of challengesRaw) {
    const row = asObject(entry);
    if (!row) continue;
    const id = asString(row.id);
    const title = asString(row.title);
    const desc = asString(row.desc) ?? '';
    if (!id || !title) continue;
    activeChallenges.push({
      id,
      title,
      desc,
      reputation: asNumber(row.reputation),
      isDaily: Boolean(row.isDaily),
      isElite: Boolean(row.isElite),
      expiry: asIsoDate(row.expiry),
    });
  }
  activeChallenges.sort((a, b) => (b.reputation ?? 0) - (a.reputation ?? 0));
  return {
    season: asNumber(obj.season),
    expiry: asIsoDate(obj.expiry),
    activeChallenges,
  };
}

function parseSortie(raw: unknown): SortieSummary | null {
  const obj = asObject(raw);
  if (!obj) return null;
  const boss = asString(obj.boss);
  if (!boss) return null;
  const variantsRaw = Array.isArray(obj.variants) ? obj.variants : [];
  const variants = variantsRaw
    .map(v => {
      const row = asObject(v);
      const missionType = asString(row?.missionType);
      const node = asString(row?.node);
      if (!missionType || !node) return null;
      const rawModifier = asString(row?.modifier);
      return {
        missionType: translateMissionType(missionType),
        modifier: rawModifier ? translateModifier(rawModifier) : '无附加词条',
        node,
      };
    })
    .filter((v): v is {missionType: string; modifier: string; node: string} => v !== null);
  const rawFaction = asString(obj.faction);
  return {
    boss,
    faction: rawFaction ? translateFaction(rawFaction) : '未知派系',
    expiry: asIsoDate(obj.expiry),
    variants,
  };
}

function parseArchonHunt(raw: unknown): ArchonHuntSummary | null {
  const obj = asObject(raw);
  if (!obj) return null;
  const boss = asString(obj.boss);
  if (!boss) return null;
  const missionsRaw = Array.isArray(obj.missions) ? obj.missions : [];
  const missions = missionsRaw
    .map(v => {
      const row = asObject(v);
      const type = asString(row?.type);
      const node = asString(row?.node);
      if (!type || !node) return null;
      return {type: translateMissionType(type), node};
    })
    .filter((v): v is {type: string; node: string} => v !== null);
  const rawFaction = asString(obj.faction);
  return {
    boss,
    faction: rawFaction ? translateFaction(rawFaction) : '合一众（Narmer）',
    expiry: asIsoDate(obj.expiry),
    missions,
  };
}

function parseFissures(raw: unknown): FissureSummary {
  const empty: FissureSummary = {
    totalActive: 0,
    steelPathCount: 0,
    normalCount: 0,
    byTier: {},
    highlights: [],
    allActive: [],
  };
  if (!Array.isArray(raw)) return empty;
  const byTier: Record<string, number> = {};
  const allActive: FissureHighlight[] = [];
  let steelPathCount = 0;
  let normalCount = 0;

  for (const entry of raw) {
    const row = asObject(entry);
    if (!row || row.expired === true) continue;
    const id = asString(row.id);
    const tier = asString(row.tier);
    const missionType = asString(row.missionType);
    const node = asString(row.node);
    if (!id || !tier || !missionType || !node) continue;
    const isHard = Boolean(row.isHard);
    const isStorm = Boolean(row.isStorm);
    if (isHard) steelPathCount += 1;
    else normalCount += 1;
    byTier[tier] = (byTier[tier] ?? 0) + 1;
    const rawEnemy = asString(row.enemy);
    allActive.push({
      id,
      tier,
      tierZh: translateFissureTier(tier),
      missionType: translateMissionType(missionType),
      node,
      enemy: rawEnemy ? translateFaction(rawEnemy) : '未知派系',
      isHard,
      isStorm,
      expiry: asIsoDate(row.expiry),
    });
  }

  allActive.sort(
    (a, b) =>
      Number(b.tier === 'Omnia') - Number(a.tier === 'Omnia') ||
      Number(b.isHard) - Number(a.isHard),
  );

  return {
    totalActive: steelPathCount + normalCount,
    steelPathCount,
    normalCount,
    byTier,
    highlights: allActive.slice(0, 8),
    allActive,
  };
}

const STEEL_PATH_REWARD_LABELS: Record<string, string> = {
  'umbra forma blueprint': '暗影 Forma 蓝图（Umbra Forma）',
  '50,000 kuva': '50,000 赤毒（Kuva）',
  'kitgun riven mod': '组合枪裂罅 MOD（Kitgun Riven）',
  '3x forma': '3× 成品 Forma',
  'zaw riven mod': 'Zaw 裂罅 MOD（Zaw Riven）',
  '30,000 endo': '30,000 内融核心（Endo）',
  'rifle riven mod': '步枪裂罅 MOD（Rifle Riven）',
  'shotgun riven mod': '霰弹枪裂罅 MOD（Shotgun Riven）',
};

const SEASON_LABELS: Record<string, string> = {
  spring: '春季（Spring）',
  summer: '夏季（Summer）',
  fall: '秋季（Fall）',
  autumn: '秋季（Fall）',
  winter: '冬季（Winter）',
};

const WARFRAME_ZH_LABELS: Record<string, string> = {
  ash: 'Ash（灰烬）',
  atlas: 'Atlas（阿特拉斯）',
  banshee: 'Banshee（女妖）',
  baruuk: 'Baruuk（巴鲁克）',
  ember: 'Ember（余烬）',
  excalibur: 'Excalibur（圣剑）',
  frost: 'Frost（冰雪寒霜）',
  gara: 'Gara（玻璃甲）',
  garuda: 'Garuda（血妈）',
  harrow: 'Harrow（主教）',
  hildryn: 'Hildryn（希尔德林）',
  hydroid: 'Hydroid（水男）',
  inaros: 'Inaros（沙甲）',
  ivara: 'Ivara（弓妹）',
  khora: 'Khora（猫甲）',
  limbo: 'Limbo（明斯克/李明博）',
  loki: 'Loki（洛基）',
  mag: 'Mag（磁力）',
  mesa: 'Mesa（女枪）',
  mirage: 'Mirage（小丑）',
  nekros: 'Nekros（摸尸）',
  nezha: 'Nezha（哪吒）',
  nidus: 'Nidus（蛆甲）',
  nova: 'Nova（诺娃）',
  nyx: 'Nyx（精神控制）',
  oberon: 'Oberon（奶爸）',
  octavia: 'Octavia（音妈）',
  revenant: 'Revenant（夜灵甲）',
  rhino: 'Rhino（犀牛）',
  saryn: 'Saryn（毒妈）',
  titania: 'Titania（蝶妹）',
  trinity: 'Trinity（奶妈）',
  valkyr: 'Valkyr（瓦尔基里）',
  vauban: 'Vauban（工程）',
  volt: 'Volt（电男）',
};

function humanizeCamelCode(raw: string): string {
  return raw
    .replace(/And/g, ' & ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
}

function localizeCircuitChoice(raw: string, isIncarnon: boolean): string {
  if (HAS_CJK.test(raw)) return raw;
  const spaced = humanizeCamelCode(raw);
  if (!isIncarnon) {
    return WARFRAME_ZH_LABELS[spaced.toLowerCase()] ?? spaced;
  }
  const hit = findRivenWeapon(spaced) ?? findRivenWeapon(raw);
  if (hit && hit.zh !== hit.en) {
    return `${hit.zh}（${hit.baseEn || hit.en}）`;
  }
  return spaced;
}

function localizeSteelPathReward(nameEn: string): string {
  if (HAS_CJK.test(nameEn)) return nameEn;
  return STEEL_PATH_REWARD_LABELS[nameEn.trim().toLowerCase()] ?? nameEn;
}

function localizeInvasionReward(raw: string): string {
  if (HAS_CJK.test(raw)) return raw;
  const lower = raw.toLowerCase();
  if (lower.includes('orokin catalyst')) return '奥罗金催化剂蓝图（蓝土豆）';
  if (lower.includes('orokin reactor')) return '奥罗金反应堆蓝图（金土豆）';
  if (lower.includes('exilus')) return '特殊功能槽连接器蓝图（Exilus）';
  if (lower.includes('forma')) return 'Forma 蓝图';
  if (lower.includes('fieldron')) return raw.replace(/Fieldron/i, '电磁力场装置');
  if (lower.includes('detonite injector')) return raw.replace(/Detonite Injector/i, '爆燃喷射器');
  if (lower.includes('mutagen mass')) return raw.replace(/Mutagen Mass/i, '突变原聚合物');
  if (lower.includes('mutalist alad v nav coordinate')) return '异融 Alad V 导航坐标';
  return raw;
}

function parseDuviriCircuit(raw: unknown): DuviriCircuitSummary | null {
  const obj = asObject(raw);
  if (!obj || !Array.isArray(obj.choices)) return null;
  let normalWarframes: string[] = [];
  let steelPathIncarnons: string[] = [];
  for (const entry of obj.choices) {
    const row = asObject(entry);
    if (!row || !Array.isArray(row.choices)) continue;
    const cat = asString(row.category)?.toLowerCase() ?? '';
    const list = row.choices.filter((c): c is string => typeof c === 'string' && c.trim().length > 0);
    if (cat === 'normal') {
      normalWarframes = list.map(c => localizeCircuitChoice(c, false));
    } else if (cat === 'hard') {
      steelPathIncarnons = list.map(c => localizeCircuitChoice(c, true));
    }
  }
  if (normalWarframes.length === 0 && steelPathIncarnons.length === 0) return null;
  return {
    normalWarframes,
    steelPathIncarnons,
    expiry: asIsoDate(obj.expiry),
  };
}

function parseSteelPath(raw: unknown): SteelPathSummary | null {
  const obj = asObject(raw);
  if (!obj) return null;
  const cur = asObject(obj.currentReward);
  const currentRewardEn = asString(cur?.name);
  if (!currentRewardEn) return null;
  const rotationRaw = Array.isArray(obj.rotation) ? obj.rotation : [];
  const rotation: SteelPathRewardItem[] = [];
  for (const entry of rotationRaw) {
    const row = asObject(entry);
    const nameEn = asString(row?.name);
    if (!nameEn) continue;
    rotation.push({
      nameEn,
      nameZh: localizeSteelPathReward(nameEn),
      cost: asNumber(row?.cost) ?? 0,
    });
  }
  const incursionsObj = asObject(obj.incursions);
  return {
    currentRewardEn,
    currentRewardZh: localizeSteelPathReward(currentRewardEn),
    cost: asNumber(cur?.cost) ?? 0,
    expiry: asIsoDate(obj.expiry),
    incursionsExpiry: asIsoDate(incursionsObj?.expiry),
    rotation,
  };
}

function parseArchimedeas(raw: unknown): ArchimedeaSummary[] {
  if (!Array.isArray(raw)) return [];
  const out: ArchimedeaSummary[] = [];
  for (const entry of raw) {
    const obj = asObject(entry);
    if (!obj) continue;
    const id = asString(obj.id);
    if (!id) continue;
    const typeKey = (asString(obj.typeKey) ?? asString(obj.type) ?? '').replace(/\s+/g, '').toUpperCase();
    const labelZh = typeKey.includes('HEX')
      ? '时光科研（Temporal Archimedea · 1999）'
      : typeKey.includes('LAB')
        ? '深层科研（Deep Archimedea · 圣所）'
        : `每周科研（${asString(obj.type) ?? 'Archimedea'}）`;
    const missionsRaw = Array.isArray(obj.missions) ? obj.missions : [];
    const missions: ArchimedeaMissionSummary[] = [];
    for (const m of missionsRaw) {
      const row = asObject(m);
      if (!row) continue;
      const mType = asString(row.missionType) ?? asString(row.missionTypeKey);
      if (!mType) continue;
      const fac = asString(row.faction) ?? asString(row.factionKey) ?? '';
      const devObj = asObject(row.deviation);
      missions.push({
        missionType: translateMissionType(mType),
        faction: fac ? translateFaction(fac) : '未知派系',
        deviation: asString(devObj?.name),
      });
    }
    out.push({
      id,
      labelZh,
      expiry: asIsoDate(obj.expiry),
      missions,
    });
  }
  return out;
}

function extractInvasionSideRewards(side: Record<string, unknown> | null): string[] {
  const rewardObj = asObject(side?.reward);
  if (!rewardObj) return [];
  const list: string[] = [];
  if (Array.isArray(rewardObj.countedItems)) {
    for (const item of rewardObj.countedItems) {
      const row = asObject(item);
      const name = asString(row?.type) ?? asString(row?.key);
      const count = asNumber(row?.count);
      if (!name) continue;
      const localized = localizeInvasionReward(name);
      list.push(count && count > 1 ? `${localized} ×${count}` : localized);
    }
  }
  if (Array.isArray(rewardObj.items)) {
    for (const item of rewardObj.items) {
      if (typeof item === 'string' && item.trim()) {
        list.push(localizeInvasionReward(item.trim()));
      }
    }
  }
  return list;
}

function parseInvasions(raw: unknown): InvasionSummary[] {
  if (!Array.isArray(raw)) return [];
  const out: InvasionSummary[] = [];
  const highValuePattern = /catalyst|reactor|forma|exilus|wraith|vandal|snipetron|dera|karak|strun|latron|sheev|催化剂|反应堆/i;
  for (const entry of raw) {
    const obj = asObject(entry);
    if (!obj || obj.completed === true) continue;
    const id = asString(obj.id);
    const node = asString(obj.node);
    if (!id || !node) continue;
    const attacker = asObject(obj.attacker);
    const defender = asObject(obj.defender);
    const attackerRewards = extractInvasionSideRewards(attacker);
    const defenderRewards = extractInvasionSideRewards(defender);
    const rewardTypes = Array.isArray(obj.rewardTypes)
      ? obj.rewardTypes.filter((r): r is string => typeof r === 'string')
      : [];
    const allText = [...attackerRewards, ...defenderRewards, ...rewardTypes].join(' ');
    const highValue = highValuePattern.test(allText);
    const comp = asNumber(obj.completion);
    out.push({
      id,
      node,
      desc: asString(obj.desc) ?? '阵营入侵',
      attackerFaction: translateFaction(asString(attacker?.faction) ?? ''),
      defenderFaction: translateFaction(asString(defender?.faction) ?? ''),
      attackerRewards,
      defenderRewards,
      highValue,
      completion: comp !== null ? Math.max(0, Math.min(100, Math.round(comp))) : null,
    });
  }
  out.sort((a, b) => Number(b.highValue) - Number(a.highValue));
  return out.slice(0, 14);
}

function parseCalendar(raw: unknown): CalendarSummary | null {
  const obj = asObject(raw);
  if (!obj) return null;
  const season = asString(obj.season);
  if (!season) return null;
  return {
    seasonZh: SEASON_LABELS[season.toLowerCase()] ?? season,
    expiry: asIsoDate(obj.expiry),
  };
}

function parseNews(raw: unknown): NewsItemSummary[] {
  if (!Array.isArray(raw)) return [];
  const list: NewsItemSummary[] = [];
  for (const entry of raw) {
    const row = asObject(entry);
    if (!row) continue;
    const id = asString(row.id);
    const translations = asObject(row.translations);
    const title = asString(translations?.zh) ?? asString(row.message);
    const link = asString(row.link);
    if (!id || !title || !link) continue;
    if (!/^https?:\/\//i.test(link)) continue;
    list.push({
      id,
      title,
      link,
      date: asIsoDate(row.date),
      isUpdate: Boolean(row.update),
    });
  }
  list.sort((a, b) => (Date.parse(b.date ?? '') || 0) - (Date.parse(a.date ?? '') || 0));
  return list.slice(0, 8);
}

export function parseWorldStatePayload(
  raw: unknown,
  fetchedAt: string,
  sourceUrl = WFCD_PC_ENDPOINT,
  ttlMs = DEFAULT_WORLDSTATE_TTL_MS,
): WorldStateSnapshot {
  const root = asObject(raw);
  if (!root) throw new Error('WFCD 世界状态返回格式无效（非 JSON 对象）');

  const mirrorFetchedAt = asIsoDate(root._mirrorFetchedAt);
  const effectiveFetchedStr = mirrorFetchedAt ?? fetchedAt;
  const fetchedMs = Date.parse(effectiveFetchedStr);
  const safeFetchedAt = Number.isFinite(fetchedMs) ? new Date(fetchedMs).toISOString() : new Date().toISOString();
  const effectiveTtl = mirrorFetchedAt && ttlMs === DEFAULT_WORLDSTATE_TTL_MS ? MIRROR_WORLDSTATE_TTL_MS : ttlMs;
  const expiresAt = new Date((Number.isFinite(fetchedMs) ? fetchedMs : Date.now()) + effectiveTtl).toISOString();

  const cycles = [
    parseCycle('cetus', '夜灵平野（Plains of Eidolon）', root.cetusCycle, 'isDay'),
    parseCycle('vallis', '奥布山谷（Orb Vallis）', root.vallisCycle),
    parseCycle('cambion', '魔胎之境（Cambion Drift）', root.cambionCycle),
    parseCycle('zariman', '扎里曼号（Zariman）', root.zarimanCycle),
    parseCycle('duviri', '双衍王境（Duviri）', root.duviriCycle),
  ].filter((c): c is CycleSummary => c !== null);

  return {
    schemaVersion: 1,
    platform: 'pc',
    apiTimestamp: asIsoDate(root.timestamp),
    meta: {
      fetchedAt: safeFetchedAt,
      expiresAt,
      sourceUrl,
      reviewedAt: null,
      gamePatch: asString(root.buildLabel),
    },
    cycles,
    voidTrader: parseVoidTrader(root.voidTrader),
    events: parseEvents(root.events),
    nightwave: parseNightwave(root.nightwave),
    sortie: parseSortie(root.sortie),
    archonHunt: parseArchonHunt(root.archonHunt),
    fissures: parseFissures(root.fissures),
    news: parseNews(root.news),
    duviriCircuit: parseDuviriCircuit(root.duviriCycle),
    steelPath: parseSteelPath(root.steelPath),
    archimedeas: parseArchimedeas(root.archimedeas),
    invasions: parseInvasions(root.invasions),
    calendar: parseCalendar(root.calendar),
  };
}

export function filterActiveSnapshot(snapshot: WorldStateSnapshot, nowMs = Date.now()) {
  const activeEvents = snapshot.events.filter(e => !isExpired(e.expiry, nowMs));
  const expiredEventsCount = snapshot.events.length - activeEvents.length;
  const sourceFissures = snapshot.fissures.allActive ?? snapshot.fissures.highlights;
  const activeFissures = sourceFissures.filter(f => !isExpired(f.expiry, nowMs));
  const activeChallenges = snapshot.nightwave?.activeChallenges.filter(c => !isExpired(c.expiry, nowMs)) ?? [];
  const sortieActive = snapshot.sortie && !isExpired(snapshot.sortie.expiry, nowMs) ? snapshot.sortie : null;
  const archonActive = snapshot.archonHunt && !isExpired(snapshot.archonHunt.expiry, nowMs) ? snapshot.archonHunt : null;

  return {
    freshness: getCacheFreshness(snapshot.meta, nowMs),
    activeEvents,
    expiredEventsCount,
    activeFissures,
    activeChallenges,
    sortieActive,
    archonActive,
  };
}
