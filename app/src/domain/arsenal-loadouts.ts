import type {WarframeBuildGuide} from './warframe-builds';
import {BESPOKE_WEAPON_LOADOUTS} from './weapon-arsenal-presets';
import type {WeaponBuildGuide} from './weapon-builds';
import {evaluateWeaponKeep} from './weapon-keep';

export type ArsenalSlotKey = 'A' | 'B' | 'C';

export type ArsenalElementTone =
  | 'viral-heat'
  | 'corrosive-cold'
  | 'viral-slash'
  | 'electric'
  | 'radiation'
  | 'blast'
  | 'primer'
  | 'neutral';

export type ArsenalModKind = 'galv' | 'crit' | 'element' | 'utility' | 'augment' | 'defense';

export interface ArsenalModSlot {
  name: string;
  sub?: string;
  kind: ArsenalModKind;
}

export interface WeaponArsenalLoadout {
  slot: ArsenalSlotKey;
  shortLabel: string;
  elementBadge: string;
  elementTone: ArsenalElementTone;
  usageBadge: string;
  mods: ArsenalModSlot[];
  arcane: string;
  exilus?: string;
  summary: string;
}

export interface WarframeArsenalLoadout {
  slot: ArsenalSlotKey;
  shortLabel: string;
  roleBadge: string;
  tone: 'daily' | 'endgame' | 'platform' | 'farm';
  stats: Array<{label: string; value: string; accent?: 'high' | 'low' | 'mid'}>;
  aura: string;
  mods: ArsenalModSlot[];
  arcanes: [string, string];
  helminth: string;
  shards: string;
  summary: string;
}

function classifyMod(name: string): ArsenalModKind {
  if (/镀层|Galvanized|膛线|黄蜂|血压|牺牲/.test(name)) return 'galv';
  if (/暴击|致命|弱点|摧枯拉朽|急进猛突|肢解|砍铁|重击|暴伤|蓄力|猎人战备|内置出血/.test(name)) return 'crit';
  if (/冰|火|毒|电|低温|恶性|燃烧|感染|烈焰|热能|腐蚀|辐射|爆炸|病毒|磁力|元素|创口|酸/.test(name)) return 'element';
  if (/翻滚|适应|催化|活力|充能|钢铁纤维|神盾|护盾|超宏|生命/.test(name)) return 'defense';
  if (/集团|剂量|戏法|电容|奇兵|恶念|催眠|掠夺|触角|穹顶|亵渎|酸性弹药|传导|乌克|回响/.test(name)) return 'augment';
  return 'utility';
}

function m(name: string, sub?: string, kind?: ArsenalModKind): ArsenalModSlot {
  return {name, sub, kind: kind ?? classifyMod(name)};
}

function parseModStrings(rawList: string[]): ArsenalModSlot[] {
  const slots: ArsenalModSlot[] = [];
  for (const item of rawList) {
    // Strip leading bracket notes like "【低级/ESO核弹流】"
    const cleaned = item.replace(/^【[^】]+】\s*/, '').trim();
    // Split combined "A + B" outside parentheses
    const parts = splitTopLevelPlus(cleaned);
    for (const part of parts) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const parenMatch = trimmed.match(/^([^（(]+)[（(]([^）)]+)[）)]$/);
      if (parenMatch) {
        const zh = parenMatch[1].trim();
        const extra = parenMatch[2].trim();
        // Keep short English or short role hint as sub
        const shortSub = extra.length > 26 ? extra.slice(0, 25) + '…' : extra;
        slots.push(m(zh, shortSub));
      } else {
        const colonIdx = trimmed.indexOf('：');
        if (colonIdx > 0 && colonIdx < 12) {
          slots.push(m(trimmed.slice(colonIdx + 1).trim(), trimmed.slice(0, colonIdx).trim()));
        } else {
          slots.push(m(trimmed));
        }
      }
      if (slots.length >= 8) break;
    }
    if (slots.length >= 8) break;
  }
  return slots;
}

function splitTopLevelPlus(text: string): string[] {
  const result: string[] = [];
  let buf = '';
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '（' || ch === '(') depth++;
    else if (ch === '）' || ch === ')') depth = Math.max(0, depth - 1);
    if (depth === 0 && ch === '+' && (text[i - 1] === ' ' || text[i + 1] === ' ')) {
      result.push(buf);
      buf = '';
      continue;
    }
    buf += ch;
  }
  if (buf.trim()) result.push(buf);
  return result;
}

function detectWeaponElement(guide: WeaponBuildGuide): {badge: string; tone: ArsenalElementTone} {
  const txt = `${guide.buildDirection} ${guide.coreMods.join(' ')} ${guide.arcane}`;
  if (/上毒/.test(guide.scenarios.join(' ')) && !guide.scenarios.includes('钢铁清图')) {
    return {badge: '🧪 多元素上毒', tone: 'primer'};
  }
  if (/近战·影响|Melee Influence/.test(txt)) {
    return /毒气/.test(txt)
      ? {badge: '⚡ 毒气 + 电（近战影响）', tone: 'electric'}
      : {badge: '⚡ 纯电（近战影响）', tone: 'electric'};
  }
  if (/纯辐射|辐射/.test(txt) && (guide.scenarios.includes('Boss与执刑官') || /夜灵|三傻|执刑官/.test(txt))) {
    return {badge: '☢ 纯辐射 · Boss特化', tone: 'radiation'};
  }
  if (/腐蚀/.test(txt) && /冰|霜冻/.test(txt) && !/病毒火/.test(guide.buildDirection)) {
    return {badge: '🧪 腐蚀 + 冰', tone: 'corrosive-cold'};
  }
  if (/爆炸|Blast/.test(guide.buildDirection)) {
    return {badge: '💥 爆炸 + 腐蚀/火', tone: 'blast'};
  }
  if (/病毒/.test(txt) && /火|耀斑|烈焰|炽烈/.test(txt)) {
    return {badge: '🔥 病毒 + 火', tone: 'viral-heat'};
  }
  if (/病毒/.test(txt) && /切割|猎人战备|出血|流血|Hunter Munitions/.test(txt)) {
    return {badge: '🩸 病毒 + 切割', tone: 'viral-slash'};
  }
  if (/腐蚀/.test(txt)) {
    return {badge: '🧪 腐蚀 + 火/冰', tone: 'corrosive-cold'};
  }
  if (/火焰|耀斑/.test(txt)) {
    return {badge: '🔥 纯火烧融', tone: 'viral-heat'};
  }
  if (/重击|强制切割/.test(txt)) {
    return {badge: '🩸 重击强制切割', tone: 'viral-slash'};
  }
  return {badge: '🔥 病毒 + 火', tone: 'viral-heat'};
}

function buildFodderZeroFormaLoadout(guide: WeaponBuildGuide): WeaponArsenalLoadout {
  const isMelee = guide.slot === 'melee';
  const isSecondary = guide.slot === 'secondary';
  const isShotgun = /霰弹/.test(guide.weaponClass);

  return {
    slot: 'A',
    shortLabel: '配置 A · 零福马水段过渡',
    elementBadge: '✅ 水满可卖 · 无需极化',
    elementTone: 'neutral',
    usageBadge: '0 福马 / 0 土豆水段',
    mods: isMelee
      ? [
          m('压迫点', '基础近战伤害', 'galv'),
          m('狂暴 / 速攻', '挥砍手感', 'utility'),
          m('冰 + 毒元素卡', '随手组病毒水图', 'element'),
          m('剑风', '顺手扩大范围', 'utility'),
        ]
      : [
          m(isSecondary ? '黄蜂蛰刺' : isShotgun ? '抵近射击' : '膛线', '基础直伤', 'galv'),
          m(isSecondary ? '弹头扩散' : isShotgun ? '地狱弹膛' : '分裂膛室', '基础多重', 'galv'),
          m('冰 + 毒（或单插火）', '容量够插什么就插什么', 'element'),
          m('射速 / 暴击卡（容量有余再补）', '无需上催化剂与福马', 'utility'),
        ],
    arcane: '无需安装赋能槽转接器（水满 30 级拿完段位经验即可出售腾格子）',
    summary: '该武器属于常规过渡/水段装备（无高阶刚需或已有更强同族 P 版/终幕/灵化），随便插几张基础卡水满 30 级即可放心卖！',
  };
}

function buildDerivedWeaponConfigB(
  guide: WeaponBuildGuide,
  primaryEl: {badge: string; tone: ArsenalElementTone},
  baseMods: ArsenalModSlot[],
): WeaponArsenalLoadout {
  const isMelee = guide.slot === 'melee';
  const isSecondary = guide.slot === 'secondary';
  const isShotgun = /霰弹/.test(guide.weaponClass);
  const isHighStatus = /纯触发|高触发|光束|烧融/.test(`${guide.buildDirection} ${guide.scenarioSummary}`);
  const isNonCrit = /非暴击|2000%/.test(`${guide.buildDirection} ${guide.coreMods.join(' ')}`);

  if (isNonCrit) {
    return {
      slot: 'B',
      shortLabel: '配置 B · 辐射火 Boss',
      elementBadge: '☢ 辐射 + 火（2000%）',
      elementTone: 'radiation',
      usageBadge: '执刑官 / 科研 Boss',
      mods: [
        m(isSecondary ? '镀层扩散' : isShotgun ? '镀层地狱' : '镀层膛室', '多重射击', 'galv'),
        m(isSecondary ? '黄蜂蛰刺' : isShotgun ? '抵近射击 Prime' : '膛线', '无预热直伤', 'galv'),
        m(isSecondary ? '致命洪流' : isShotgun ? '霰弹枪弹幕' : '卑劣加速', '拉满射速', 'utility'),
        m(isSecondary ? '惊厥 Prime' : isShotgun ? '带电枪管 Prime' : '风暴使者', '电（组辐射）', 'element'),
        m(isSecondary ? '火焰装填 Prime' : isShotgun ? '炽烈装填' : '地狱火', '火（组辐射）', 'element'),
        m('阵营歧视 Prime', '独立乘区', 'utility'),
      ],
      arcane: isSecondary ? '次要·无情（或 耀斑）' : '主要·无情（Primary Merciless）',
      summary: '不吃击杀叠层的 Boss 攻坚配置：换纯辐射直击执刑官/低语者弱点，严禁插暴率卡。',
    };
  }

  if (isMelee) {
    if (primaryEl.tone === 'electric') {
      return {
        slot: 'B',
        shortLabel: '配置 B · 重击强制切割',
        elementBadge: '🩸 重击流血 / 单体',
        elementTone: 'viral-slash',
        usageBadge: '中断 / 单体秒精英',
        mods: [
          m('镀层钢铁', '暴率+重击暴伤', 'crit'),
          m('镀层反射', '常驻高初始连击', 'galv'),
          m('牺牲压迫点', '高额基伤', 'galv'),
          m('杀伤计数', '重击+120%伤', 'crit'),
          m('并合肢解', '重击蓄力提速', 'utility'),
          m('镀层元素师', '放大流血跳伤', 'element'),
          m('恶毒冰霜', '60/60 冰（组病毒）', 'element'),
          m('剧毒灾害', '60/60 毒（组病毒）', 'element'),
        ],
        arcane: '近战·苦痛（或 近战·暴露）',
        summary: '单挑高甲中断爆破手或免连锁 Boss 时切换，高倍率重击稳杀单体。',
      };
    }
    return {
      slot: 'B',
      shortLabel: '配置 B · 近战影响电链',
      elementBadge: '⚡ 纯电（近战影响）',
      elementTone: 'electric',
      usageBadge: '高密怪 20 米割草',
      mods: [
        m('异况超量', '异常基伤', 'galv'),
        m('急进猛突', '连击暴击率', 'crit'),
        m('创口溃烂', '拉满电击触发', 'element'),
        m('镀层钢铁', '暴击伤害', 'crit'),
        m('狂战士之怒', '高频攻速', 'utility'),
        m('剑风 Prime', '扩大顺劈范围', 'utility'),
        m('电击触点', '纯电激活近战影响', 'element'),
        m('镀层元素师', '异常伤害倍率', 'element'),
      ],
      arcane: '近战·影响（Melee Influence · 20 米电链扩散）',
      summary: '当前版本近战平砍清图天花板：单插电卡激活「近战·影响」，把元素伤害瞬间扩散至 20 米全屏！',
    };
  }

  const coreNonElement = baseMods
    .filter(slot => slot.kind !== 'element' && !/猎人战备|内置出血/.test(slot.name))
    .slice(0, 4);
  const fillerBase: ArsenalModSlot[] =
    coreNonElement.length >= 4
      ? coreNonElement
      : [
          m(isSecondary ? '镀层扩散' : isShotgun ? '镀层地狱' : '镀层膛室', '多重射击', 'galv'),
          m(isSecondary ? '镀层射术' : isShotgun ? '镀层精通' : '镀层才能', '异况直伤', 'galv'),
          m(isSecondary ? '匍匐靶心' : isShotgun ? '暴击减速' : '致命延迟', '暴击几率', 'crit'),
          m(isSecondary ? '弱点专精 Prime' : isShotgun ? '摧枯拉朽 Prime' : '弱点感应', '暴击伤害', 'crit'),
        ];

  // High-status / shotgun / beam inferred weapons -> Blast Rework + Primary Crux
  if (isHighStatus || isShotgun) {
    return {
      slot: 'B',
      shortLabel: '配置 B · 新版爆炸清屏',
      elementBadge: '💥 新版爆炸 + 磁力',
      elementTone: 'blast',
      usageBadge: '高密群怪殉爆',
      mods: [
        ...fillerBase,
        m(isSecondary ? '冻伤' : isShotgun ? '冷酷冰霜' : '白霜弹头', '60/60 冰（合爆炸）', 'element'),
        m(isSecondary ? '灼痕焦点' : isShotgun ? '炽烈装填' : '铝热焊弹', '火（合爆炸）', 'element'),
        m(isSecondary ? '手枪元素师' : isShotgun ? '霰弹枪元素师' : '步枪元素师', '放大爆炸伤害', 'element'),
        m(isSecondary ? '磁力威力' : isShotgun ? '磁力冲击' : '磁力弹容', '1999 磁力单卡破超宏', 'element'),
      ],
      arcane: isSecondary
        ? '次要·无情（或 次要·强化偷超宏）'
        : '主要·关键（Primary Crux · 省弹药+300%触发）',
      summary: '护甲改版后高触发武器首选清屏路线：瞬间叠满 10 层新版爆炸 5 米殉爆，顺带插 1999 磁力单卡克制卓越者！',
    };
  }

  // Standard crit guns -> 1999 Magnetic Overguard + Viral/Heat or Radiation
  return {
    slot: 'B',
    shortLabel: '配置 B · 1999 磁力破超宏',
    elementBadge: '🧲 磁力 + 病毒火',
    elementTone: 'primer',
    usageBadge: '科研 / 卓越者攻坚',
    mods: [
      ...fillerBase,
      m(isSecondary ? '磁力威力' : '磁力弹容', '1999 磁力单卡专撕超宏', 'element'),
      m(isSecondary ? '冻伤' : '白霜弹头', '60/60 冰（组病毒）', 'element'),
      m(isSecondary ? '瘟疫手枪' : '恶性力场', '60/60 毒（组病毒）', 'element'),
      m(isSecondary ? '火焰装填 Prime' : '地狱火', '火焰半剥甲', 'element'),
    ],
    arcane: isSecondary
      ? '次要·强化（Secondary Fortifier · 偷超宏）'
      : '主要·死首（或 主要·无情）',
    summary: '针对深层/时光科研大量卓越者环境：加入 1999 磁力单卡快速扒光超宏防护，兼顾病毒火本体输出。',
  };
}

export function buildWeaponArsenalLoadouts(guide: WeaponBuildGuide): WeaponArsenalLoadout[] {
  const bespoke = BESPOKE_WEAPON_LOADOUTS[guide.id];
  if (bespoke) return bespoke;

  // For unlisted fodder weapons ("水满可卖"), skip heavy multi-Forma configs and show a clean 0-Forma leveling card
  if (guide.isInferred) {
    const keepEval = evaluateWeaponKeep(guide.nameZh, guide.english);
    if (keepEval.verdict === 'sellable-after-max') {
      return [buildFodderZeroFormaLoadout(guide)];
    }
  }

  const primaryEl = detectWeaponElement(guide);
  const parsedMods = parseModStrings(guide.coreMods);
  const usageA =
    primaryEl.tone === 'primer'
      ? '上毒工具'
      : guide.scenarios.includes('Boss与执刑官') && !guide.scenarios.includes('钢铁清图')
        ? 'Boss / 执刑官'
        : '日常 + 钢铁主力';

  const configA: WeaponArsenalLoadout = {
    slot: 'A',
    shortLabel: `配置 A · ${primaryEl.badge.replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, '').split('（')[0].trim()}`,
    elementBadge: primaryEl.badge,
    elementTone: primaryEl.tone,
    usageBadge: usageA,
    mods: parsedMods.length > 0 ? parsedMods : [m('镀层多重', '核心多重', 'galv'), m('双暴 + 元素', '按面板补齐', 'crit')],
    arcane: guide.arcane,
    summary: guide.buildDirection,
  };

  const configB = buildDerivedWeaponConfigB(guide, primaryEl, parsedMods);
  return [configA, configB];
}

// ============================================================
// Warframe Arsenal Loadouts (Config A / B / C)
// ============================================================

function parseArcanePair(arcaneText: string): [string, string] {
  const parts = arcaneText.split(/\s*\+\s*/).map(s => s.trim()).filter(Boolean);
  if (parts.length >= 2) return [parts[0], parts[1]];
  return [arcaneText, '熔融活力 / 赋能·充沛'];
}

const SIGNATURE_WARFRAME_LOADOUTS: Record<string, WarframeArsenalLoadout[]> = {
  'wf:saryn': [
    {
      slot: 'A',
      shortLabel: '配置 A · ESO/日常孢子',
      roleBadge: '大范围技能清图',
      tone: 'daily',
      stats: [
        {label: '范围', value: '↑↑ 250%+', accent: 'high'},
        {label: '强度', value: '中 130%', accent: 'mid'},
        {label: '持续', value: '正常', accent: 'mid'},
        {label: '效率', value: '↑ 130%', accent: 'high'},
      ],
      aura: '腐蚀投射',
      mods: [
        m('过度延展', '+90% 范围', 'utility'),
        m('延伸', '+45% 范围', 'utility'),
        m('预言通灵', '+30% 范围', 'utility'),
        m('暗影聚精会神', '补回强度', 'utility'),
        m('持久力 Prime', '持续时间', 'utility'),
        m('川流不息 Prime', '蓝量上限', 'utility'),
        m('简明 / 均衡点', '技能续航', 'utility'),
        m('翻滚防护', '解控保命', 'defense'),
      ],
      arcanes: ['赋能·充沛（Arcane Energize）', '熔融活力（Molt Augmented）'],
      helminth: '2 技能位可换：肥宅「滋养」或 船长「凄惨幽影」（保命减速）',
      shards: '2 颗绿石（腐蚀 14 层全剥甲）+ 2 红石（强度）+ 1 黄石（施法速）',
      summary: '精英圣殿突袭（ESO）与常规清图首选：250%+ 范围让 1 技能孢子自动传染全图，进图挂毒一路收割。',
    },
    {
      slot: 'B',
      shortLabel: '配置 B · 钢铁/科研生存',
      roleBadge: '高压攻坚生存',
      tone: 'endgame',
      stats: [
        {label: '强度', value: '↑↑ 200%+', accent: 'high'},
        {label: '持续', value: '↑ 155%', accent: 'high'},
        {label: '范围', value: '中 145%', accent: 'mid'},
        {label: '效率', value: '低', accent: 'low'},
      ],
      aura: '短暂休憩（Brief Respite）',
      mods: [
        m('毒液剂量', '1 技能集团卡 · 附腐蚀', 'augment'),
        m('盲怒', '+99% 强度', 'utility'),
        m('延伸', '兼顾孢子与 4 技能', 'utility'),
        m('持久力 Prime', '持续时间', 'utility'),
        m('川流不息 Prime', '能量池', 'utility'),
        m('催化护盾', '护盾保险核心', 'defense'),
        m('翻滚防护', '无敌解异常', 'defense'),
        m('均衡点', '蓝量永动', 'utility'),
      ],
      arcanes: ['熔融活力（Molt Augmented）', '赋能·充沛（或 神盾）'],
      helminth: '4 技能位换：肥宅「滋养（Nourish）」（直接三元素：病毒+腐蚀+独立毒！）',
      shards: '2 颗绿石（100% 腐蚀剥甲）+ 强度红石 + 施法速黄石',
      summary: '钢铁生存与深层科研稳过配置：自带病毒+腐蚀+独立毒三元素附魔，配短暂休憩+催化护盾稳站高层。',
    },
    {
      slot: 'C',
      shortLabel: '配置 C · 纯枪/刀架专配',
      roleBadge: '极限武器增伤架',
      tone: 'platform',
      stats: [
        {label: '强度', value: '↑↑ 280%+', accent: 'high'},
        {label: '持续', value: '↑↑ 220%+', accent: 'high'},
        {label: '范围', value: '↓ 34% 舍弃', accent: 'low'},
        {label: '效率', value: '↓ 45%', accent: 'low'},
      ],
      aura: '腐蚀投射 / 成长之力',
      mods: [
        m('毒液剂量', '高额腐蚀附伤', 'augment'),
        m('盲怒', '+99% 强度', 'utility'),
        m('瞬时坚毅', '+55% 强度', 'utility'),
        m('暗影聚精会神', '+44% 强度', 'utility'),
        m('狭隘心智', '+99% 持续（舍范围）', 'utility'),
        m('持久力 Prime', '+55% 持续', 'utility'),
        m('川流不息 Prime', '蓝量池', 'utility'),
        m('翻滚防护 / 催化护盾', '保命槽', 'defense'),
      ],
      arcanes: ['熔融活力（+60% 强度）', '赋能·复仇者 / 加速'],
      helminth: '4 技能位必换：牛甲「战吼（Roar）」（双算赤毒·鳄神酸性弹药核爆！）',
      shards: '2 绿石（全剥甲）+ 3 强度红石',
      summary: '专门放大赤毒·鳄神「酸性弹药」、托里德、海波单剑等顶级武器的纯武器架：完全舍弃范围换逆天强度与持续！',
    },
  ],
  'wf:mirage': [
    {
      slot: 'A',
      shortLabel: '配置 A · 极限枪架爆发',
      roleBadge: '顶级爆发枪架',
      tone: 'platform',
      stats: [
        {label: '强度', value: '↑↑ 280%+', accent: 'high'},
        {label: '持续', value: '↑↑ 230%+', accent: 'high'},
        {label: '范围', value: '↓ 舍弃', accent: 'low'},
        {label: '效率', value: '↓ 45%', accent: 'low'},
      ],
      aura: '腐蚀投射 / 成长之力',
      mods: [
        m('镜厅恶念', '1 技能集团卡 · 分身越杀越猛', 'augment'),
        m('盲怒', '+99% 强度', 'utility'),
        m('瞬时坚毅', '+55% 强度', 'utility'),
        m('暗影聚精会神', '+44% 强度', 'utility'),
        m('狭隘心智', '+99% 持续', 'utility'),
        m('持久力 Prime', '+55% 持续', 'utility'),
        m('川流不息 Prime', '能量池', 'utility'),
        m('翻滚防护 / 适应', '3 技能切减伤保命', 'defense'),
      ],
      arcanes: ['熔融活力（Molt Augmented）', '赋能·复仇者（或 充沛）'],
      helminth: '4 技能位换：肥宅「滋养（Nourish）」或 姐贵「掠夺（Pillage）」',
      shards: '红石（强度 / 持续）+ 1 黄石（施法速度）',
      summary: '小丑最核心玩法：1 技能分身多重扫射 + 3 技能「黯然失色」手切高额独立增伤，配托里德/信条弧电伤害天花板。',
    },
    {
      slot: 'B',
      shortLabel: '配置 B · ESO 炸裂戏法',
      roleBadge: '全图地雷核弹',
      tone: 'daily',
      stats: [
        {label: '范围', value: '↑↑ 250%+', accent: 'high'},
        {label: '强度', value: '↑ 180%', accent: 'high'},
        {label: '持续', value: '中', accent: 'mid'},
        {label: '效率', value: '中', accent: 'mid'},
      ],
      aura: '腐蚀投射',
      mods: [
        m('炸裂戏法', '2 技能集团卡 · 掉落物变核弹', 'augment'),
        m('过度延展', '+90% 范围', 'utility'),
        m('延伸', '+45% 范围', 'utility'),
        m('预言通灵', '+30% 范围', 'utility'),
        m('盲怒', '补回强度', 'utility'),
        m('暗影聚精会神', '强度', 'utility'),
        m('川流不息 Prime', '能量池', 'utility'),
        m('均衡点', '技能续航', 'utility'),
      ],
      arcanes: ['赋能·充沛', '熔融活力'],
      helminth: '4 技能位换：肥宅「滋养（回蓝）」或 保持原装',
      shards: '强度红石 + 施法速黄石',
      summary: '精英圣殿（ESO）与普通防御水武器天花板：满地弹药蓝球直接变成全图连锁元素地雷，站原地按键收割。',
    },
  ],
  'wf:volt': [
    {
      slot: 'A',
      shortLabel: '配置 A · ESO/裂隙电核',
      roleBadge: '全图电核清图',
      tone: 'daily',
      stats: [
        {label: '范围', value: '↑↑ 265%', accent: 'high'},
        {label: '强度', value: '中 130%', accent: 'mid'},
        {label: '持续', value: '↑ 130%', accent: 'high'},
        {label: '效率', value: '中', accent: 'mid'},
      ],
      aura: '腐蚀投射',
      mods: [
        m('电容', '4 技能集团卡 · 过载护盾', 'augment'),
        m('过度延展', '+90% 范围', 'utility'),
        m('延伸', '+45% 范围', 'utility'),
        m('预言通灵', '+30% 范围', 'utility'),
        m('暗影聚精会神', '补回强度', 'utility'),
        m('持久力 Prime', '延长电圈跳伤', 'utility'),
        m('川流不息 Prime', '300 大蓝池', 'utility'),
        m('翻滚防护 / 均衡点', '保命或回蓝', 'defense'),
      ],
      arcanes: ['赋能·充沛', '熔融活力'],
      helminth: '1 技能位可换：牛甲「战吼（Roar）」（双算 4 技能电伤！）',
      shards: '2 黄石（施法速度）+ 强度红石',
      summary: 'ESO 水等级与开核桃清图首选：大范围 4 技能电圈清全场同时靠「电容」瞬间回满过载护盾！',
    },
    {
      slot: 'B',
      shortLabel: '配置 B · 枪/刀双架',
      roleBadge: '攻速+盾暴武器架',
      tone: 'platform',
      stats: [
        {label: '强度', value: '↑↑ 260%+', accent: 'high'},
        {label: '持续', value: '↑↑ 200%+', accent: 'high'},
        {label: '范围', value: '↓ 舍弃', accent: 'low'},
        {label: '效率', value: '↓', accent: 'low'},
      ],
      aura: '钢铁充能 / 腐蚀投射',
      mods: [
        m('电击奇兵', '1 技能集团卡 · 高额附电', 'augment'),
        m('盲怒', '+99% 强度', 'utility'),
        m('瞬时坚毅', '+55% 强度', 'utility'),
        m('狭隘心智', '+99% 持续', 'utility'),
        m('持久力 Prime', '+55% 持续', 'utility'),
        m('川流不息 Prime', '蓝池', 'utility'),
        m('翻滚防护', '解控保命', 'defense'),
        m('均衡点 / 催化护盾', '续航保命', 'defense'),
      ],
      arcanes: ['赋能·狂怒（刀架）或 加速（枪架）', '熔融活力'],
      helminth: '4 技能位换：牛甲「战吼」或 小丑「黯然失色」',
      shards: '2 紫石（主武器电伤 / 近战暴伤）+ 强度红石',
      summary: '2 技能逆天跑速+近战攻速 + 3 技能电盾（+200% 暴伤且无敌挡子弹）+ 1 技能集团卡附电，近战影响与枪械双吃！',
    },
    {
      slot: 'C',
      shortLabel: '配置 C · 三傻专配',
      roleBadge: '夜灵三傻主力',
      tone: 'endgame',
      stats: [
        {label: '强度', value: '↑↑ 250%+', accent: 'high'},
        {label: '持续', value: '↑ 180%', accent: 'high'},
        {label: '范围', value: '↓ 舍弃', accent: 'low'},
        {label: '效率', value: '中', accent: 'mid'},
      ],
      aura: '死亡之眼（Dead Eye）',
      mods: [
        m('电击奇兵', '给绝路附电补辐射', 'augment'),
        m('盲怒', '拉高黯然失色倍率', 'utility'),
        m('暗影聚精会神', '强度', 'utility'),
        m('持久力 Prime', '盾牌与增伤持续', 'utility'),
        m('狭隘心智', '超长盾牌时间', 'utility'),
        m('活力 / 适应', '稳扛磁力波', 'defense'),
        m('川流不息 Prime', '蓝池', 'utility'),
        m('准备就绪 / 自然天赋', '进图满蓝快速放盾', 'utility'),
      ],
      arcanes: ['赋能·零点（免疫磁力清蓝！）', '赋能·动量（狙击换弹提速）'],
      helminth: '4 技能位必换：小丑「黯然失色（Eclipse）」',
      shards: '黄石（施法速度）+ 红石（强度）',
      summary: '夜灵三傻唯一核心输出：指挥官穿电盾破盾、绝路穿电盾+黯然失色一枪爆关节，必带「赋能·零点」防磁力清蓝。',
    },
  ],
  'wf:kullervo': [
    {
      slot: 'A',
      shortLabel: '配置 A · 连锁红暴刀架',
      roleBadge: '全游戏第一刀架',
      tone: 'platform',
      stats: [
        {label: '强度', value: '↑↑ 260%+', accent: 'high'},
        {label: '范围', value: '↑ 175%', accent: 'high'},
        {label: '持续', value: '中 128%', accent: 'mid'},
        {label: '效率', value: '↓ 45%', accent: 'low'},
      ],
      aura: '钢铁充能（+60% 近战伤）',
      mods: [
        m('盲怒', '拉高 1 技能固定暴率至 400%+', 'utility'),
        m('暗影聚精会神', '强度', 'utility'),
        m('瞬时坚毅', '强度', 'utility'),
        m('延伸', '+45% 范围（3 技能锁链）', 'utility'),
        m('预言通灵', '+30% 范围（连更多怪）', 'utility'),
        m('持久力 Prime', '暴率 Buff 持续', 'utility'),
        m('川流不息 Prime', '能量池', 'utility'),
        m('均衡点', '蓝量循环', 'utility'),
      ],
      arcanes: ['赋能·狂怒（+180% 近战伤害）', '熔融活力（+60% 强度）'],
      helminth: '4 技能位可保留叠连击，或换肥宅「滋养」（回蓝+全近战附病毒）',
      shards: '5 颗紫源力石（近战暴伤翻倍！刀男终极毕业配置）或红石+1黄石',
      summary: '一套通吃日常与钢铁：3 技能锁链连一群怪 + 1 技能瞬移重击必出超级红暴，打死 1 个怪全屏连锁暴毙！',
    },
    {
      slot: 'B',
      shortLabel: '配置 B · 科研/中断攻坚',
      roleBadge: '超高强度 + 续超宏',
      tone: 'endgame',
      stats: [
        {label: '强度', value: '↑↑ 300%+', accent: 'high'},
        {label: '范围', value: '中 145%', accent: 'mid'},
        {label: '持续', value: '↑ 155%', accent: 'high'},
        {label: '效率', value: '↓ 45%', accent: 'low'},
      ],
      aura: '钢铁充能 / 准备就绪',
      mods: [
        m('乌克之怒', '4 技能集团卡 · 持续自动续超宏', 'augment'),
        m('盲怒', '极限强度', 'utility'),
        m('暗影聚精会神', '强度', 'utility'),
        m('瞬时坚毅', '强度', 'utility'),
        m('延伸', '3 技能覆盖', 'utility'),
        m('持久力 Prime', '持续', 'utility'),
        m('川流不息 Prime', '高能量上限（触发紫石双倍！）', 'utility'),
        m('均衡点 / 翻滚防护', '续航或无敌帧', 'defense'),
      ],
      arcanes: ['赋能·狂怒', '赋能·充沛（或 熔融活力）'],
      helminth: '保留原装 4 技能配集团卡续超宏，极高生存容错',
      shards: '4～5 颗紫源力石（确保蓝量 ≥500 吃双倍近战暴伤）',
      summary: '打深层科研、400 级中断爆破手切这套：蓝量突破 500 触发紫石双倍暴伤，配集团卡自动续超宏防护根本死不掉。',
    },
  ],
  'wf:gauss': [
    {
      slot: 'A',
      shortLabel: '配置 A · 高持续枪刀双架',
      roleBadge: '顶级攻速/射速架',
      tone: 'platform',
      stats: [
        {label: '持续', value: '↑↑ 280%+', accent: 'high'},
        {label: '强度', value: '中 100%', accent: 'mid'},
        {label: '范围', value: '↓ 舍弃', accent: 'low'},
        {label: '效率', value: '中', accent: 'mid'},
      ],
      aura: '腐蚀投射 / 冲刺提升',
      mods: [
        m('狭隘心智', '+99% 持续（核心拉高 4 技能上限）', 'utility'),
        m('持久力 Prime', '+55% 持续', 'utility'),
        m('百折不挠', '+28% 持续', 'utility'),
        m('预言启示', '+24% 持续', 'utility'),
        m('快速充能', '护盾永动不死核心', 'defense'),
        m('义警活力', '配合被动无缝回盾', 'defense'),
        m('川流不息 Prime', '蓝量池', 'utility'),
        m('热能传导', '3 技能集团卡 · 给武器附冰/火/爆', 'augment'),
      ],
      arcanes: ['赋能·神盾（Arcane Aegis · 护盾永动）', '赋能·加速 / 复仇者'],
      helminth: '原装 4 技能联动极完美；纯枪流可把 3 技能换肥宅「滋养」',
      shards: '红石（技能持续时间）+ 1 黄石（施法速度）',
      summary: '高斯 4 技能给的射速、装填、近战攻速直接吃持续时间！强度只需 100%，配护盾永动与热能传导又能扛又狂飙。',
    },
    {
      slot: 'B',
      shortLabel: '配置 B · 热能核弹速刷',
      roleBadge: '大范围冰火清图',
      tone: 'daily',
      stats: [
        {label: '范围', value: '↑↑ 250%+', accent: 'high'},
        {label: '持续', value: '↑ 180%', accent: 'high'},
        {label: '效率', value: '↑ 130%', accent: 'high'},
        {label: '强度', value: '中 100%', accent: 'mid'},
      ],
      aura: '腐蚀投射',
      mods: [
        m('过度延展', '+90% 范围', 'utility'),
        m('延伸', '+45% 范围', 'utility'),
        m('预言通灵', '+30% 范围', 'utility'),
        m('持久力 Prime', '持续', 'utility'),
        m('川流不息 Prime', '蓝量池', 'utility'),
        m('简化 / 均衡点', '连拍 3 技能回蓝', 'utility'),
        m('执刑官活力', '3 技能火伤双倍触发！', 'element'),
        m('快速充能 / 翻滚防护', '生存槽', 'defense'),
      ],
      arcanes: ['赋能·充沛', '赋能·神盾（或 熔融效率）'],
      helminth: '保持原装（3 技能热能抽离是核弹核心）',
      shards: '2 黄石（施法速度 · 必插！）+ 持续红石',
      summary: '裂隙开核桃与歼灭速刷天花板：开 4 技能满电池后，边跑边「火+火+冰」3 技能 100% 剥甲+核爆瞬间清屏！',
    },
  ],
  'wf:revenant': [
    {
      slot: 'A',
      shortLabel: '配置 A · 日常无脑不死',
      roleBadge: '全游最稳挂机无敌',
      tone: 'daily',
      stats: [
        {label: '强度', value: '↑↑ 260%+', accent: 'high'},
        {label: '持续', value: '中 128%', accent: 'mid'},
        {label: '范围', value: '中', accent: 'mid'},
        {label: '效率', value: '中', accent: 'mid'},
      ],
      aura: '腐蚀投射 / 冲刺提升',
      mods: [
        m('催眠护盾', '2 技能集团卡 · 多5层+队友共享', 'augment'),
        m('盲怒', '大幅拉高 2 技能无敌层数', 'utility'),
        m('瞬时坚毅', '+55% 强度', 'utility'),
        m('暗影聚精会神', '+44% 强度', 'utility'),
        m('持久力 Prime', '平衡持续', 'utility'),
        m('川流不息 Prime', '蓝池', 'utility'),
        m('翻滚防护', '防补 2 技能瞬间暴毙', 'defense'),
        m('自然天赋 / 均衡点', '加快补盾速度', 'utility'),
      ],
      arcanes: ['熔融活力（Molt Augmented）', '赋能·充沛（或 加速）'],
      helminth: '4 技能位换：牛甲「战吼（Roar）」或 肥宅「滋养（Nourish）」',
      shards: '2 黄石（施法速度 · 补 2 技能更丝滑）+ 强度红石',
      summary: '萌新到 9999 级都能无脑闭眼打的配置：进图按一下 2 技能全程完全免疫伤害与击倒，彻底解放双手专心开枪。',
    },
    {
      slot: 'B',
      shortLabel: '配置 B · 攻坚高强枪架',
      roleBadge: '执刑官 / 科研枪架',
      tone: 'platform',
      stats: [
        {label: '强度', value: '↑↑ 320%+', accent: 'high'},
        {label: '持续', value: '↑ 180%', accent: 'high'},
        {label: '范围', value: '↓ 舍弃', accent: 'low'},
        {label: '效率', value: '↓ 45%', accent: 'low'},
      ],
      aura: '成长之力',
      mods: [
        m('催眠护盾', '2 技能集团卡', 'augment'),
        m('盲怒', '极限强度', 'utility'),
        m('瞬时坚毅', '极限强度', 'utility'),
        m('暗影聚精会神', '强度', 'utility'),
        m('预言秘密', '+24% 强度', 'utility'),
        m('狭隘心智', '超长战吼/滋养持续', 'utility'),
        m('持久力 Prime', '持续', 'utility'),
        m('川流不息 Prime / 翻滚防护', '续航与防断盾', 'defense'),
      ],
      arcanes: ['熔融活力', '赋能·精度 / 加速 / 复仇者'],
      helminth: '4 技能位必换：牛甲「战吼（高强度 100%+ 独立增伤）」',
      shards: '强度红石 + 1～2 黄石（施法速度）',
      summary: '专治执刑官、赤毒玄骸与深层科研：320%+ 极限强度让 2 技能高达 20+ 层无敌，同时移植「战吼」给枪械拉满翻倍增伤！',
    },
  ],
};

function inferWarframeStats(guide: WarframeBuildGuide, mode: 'A' | 'B'): WarframeArsenalLoadout['stats'] {
  const sp = guide.statPriority;
  if (mode === 'B' && (guide.roles.includes('枪架') || guide.roles.includes('刀架'))) {
    return [
      {label: '强度', value: '↑↑ 核心', accent: 'high'},
      {label: '持续', value: '↑↑ 高', accent: 'high'},
      {label: '范围', value: '按需压缩', accent: 'low'},
      {label: '效率', value: '靠均衡点/充沛', accent: 'mid'},
    ];
  }
  return [
    {label: '强度', value: /高强度|极限强度/.test(sp) ? '↑↑ 高' : '中', accent: /高强度|极限强度/.test(sp) ? 'high' : 'mid'},
    {label: '持续', value: /高持续|超高持续/.test(sp) ? '↑↑ 高' : '中', accent: /高持续|超高持续/.test(sp) ? 'high' : 'mid'},
    {label: '范围', value: /高范围|极限范围/.test(sp) ? '↑↑ 高' : /舍弃范围|低范围|压范围/.test(sp) ? '↓ 低' : '中', accent: /高范围|极限范围/.test(sp) ? 'high' : /舍弃范围|低范围|压范围/.test(sp) ? 'low' : 'mid'},
    {label: '效率', value: /效率/.test(sp) ? '↑ 高' : '中', accent: /效率/.test(sp) ? 'high' : 'mid'},
  ];
}

export function buildWarframeArsenalLoadouts(guide: WarframeBuildGuide): WarframeArsenalLoadout[] {
  const sig = SIGNATURE_WARFRAME_LOADOUTS[guide.id];
  if (sig) return sig;

  const baseMods = parseModStrings(guide.coreMods);
  const arcanesA = parseArcanePair(guide.arcanes);
  const isPlatform = guide.roles.includes('枪架') || guide.roles.includes('刀架');
  const isLoot = guide.roles.includes('刷材摸尸');

  const configA: WarframeArsenalLoadout = {
    slot: 'A',
    shortLabel: isLoot ? '配置 A · 刷材/日常主力' : '配置 A · 主流通用配置',
    roleBadge: isLoot ? '刷材摸尸' : guide.roles[0] ?? '主流通用',
    tone: isLoot ? 'farm' : 'daily',
    stats: inferWarframeStats(guide, 'A'),
    aura: guide.roles.includes('刀架') ? '钢铁充能' : '腐蚀投射',
    mods: baseMods.length > 0 ? baseMods : [m('暗影聚精会神', '强度', 'utility'), m('持久力 Prime', '持续', 'utility')],
    arcanes: arcanesA,
    helminth: guide.helminth,
    shards: guide.archonShards,
    summary: guide.buildDirection,
  };

  // Config B: Endgame Survival or Weapon Platform variant
  const endgameMods: ArsenalModSlot[] = [
    ...baseMods.slice(0, 5),
    m('翻滚防护', '无敌解控（防毒素/暴毙）', 'defense'),
    m(isPlatform ? '狭隘心智 / 盲怒' : '催化护盾 / 适应', isPlatform ? '拉满增伤持续' : '硬生存保底', isPlatform ? 'utility' : 'defense'),
    m('均衡点', '高难蓝量永动', 'utility'),
  ].slice(0, 8);

  const configB: WarframeArsenalLoadout = {
    slot: 'B',
    shortLabel: isPlatform ? '配置 B · 钢铁攻坚/武器架' : '配置 B · 钢铁/科研生存',
    roleBadge: isPlatform ? '枪/刀架攻坚' : '钢铁生存攻坚',
    tone: isPlatform ? 'platform' : 'endgame',
    stats: inferWarframeStats(guide, 'B'),
    aura: isPlatform ? '腐蚀投射 / 成长之力' : '短暂休憩 / 腐蚀投射',
    mods: endgameMods,
    arcanes: [
      arcanesA[0],
      isPlatform ? '赋能·复仇者 / 狂怒（按武器选）' : '赋能·神盾 / 熔融活力',
    ],
    helminth: isPlatform
      ? '武器输出优先移植：牛甲「战吼（Roar）」或 肥宅「滋养（Nourish）」'
      : '高难保命优先移植：肥宅「滋养」、姐贵「掠夺（剥甲回盾）」或 船长「凄惨幽影」',
    shards: guide.archonShards,
    summary: isPlatform
      ? '打钢铁生存/深层科研或主打武器增伤时切这套：补足翻滚防护/硬生存并拉高强度与持续，放大绝配武器伤害。'
      : '面对高层钢铁/深层科研高压环境时切这套：腾出 1～2 个槽给翻滚防护与护盾保险/适应，稳保不翻车。',
  };

  return [configA, configB];
}
