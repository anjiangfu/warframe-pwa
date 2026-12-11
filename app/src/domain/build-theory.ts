import rawCompanions from '../catalog/companions-and-vehicles.v1.json';
import type {WarframeBuildGuide} from './warframe-builds';
import type {WeaponBuildGuide} from './weapon-builds';

export type CompanionCategory = 'sentinel' | 'beast' | 'companion-weapon' | 'archwing' | 'necramech';

export interface CompanionVehicleGuide {
  id: string;
  category: CompanionCategory;
  categoryZh: string;
  nameZh: string;
  english: string;
  recommendedVariant: string;
  role: string;
  summary: string;
  coreMods: string[];
  weaponPair: string;
  whyItWorks: string;
  sourceUrl: string;
}

export const COMPANION_VEHICLE_META = {
  catalogVersion: rawCompanions.catalogVersion,
  checkedAt: rawCompanions.checkedAt,
  sourceUrl: rawCompanions.sourceUrl,
  note: rawCompanions.note,
};

export const COMPANION_VEHICLE_ENTRIES: CompanionVehicleGuide[] =
  rawCompanions.entries as CompanionVehicleGuide[];

export const COMPANION_CATEGORY_FILTERS: Record<'all' | CompanionCategory, string> = {
  all: '全部类别',
  sentinel: '🤖 守护与机械',
  beast: '🦊 生物同伴',
  'companion-weapon': '🔫 同伴武器与爪',
  archwing: '🪽 曲翼（鞘翅/阿梅莎）',
  necramech: '🦾 殁世机甲与重炮',
};

export function filterCompanionVehicles(
  query: string,
  category: 'all' | CompanionCategory = 'all',
): CompanionVehicleGuide[] {
  const q = query.trim().toLowerCase();
  return COMPANION_VEHICLE_ENTRIES.filter(entry => {
    if (category !== 'all' && entry.category !== category) return false;
    if (!q) return true;
    const hay = [
      entry.nameZh,
      entry.english,
      entry.categoryZh,
      entry.recommendedVariant,
      entry.role,
      entry.summary,
      entry.coreMods.join(' '),
      entry.weaponPair,
      entry.whyItWorks,
    ]
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });
}

// ============================================================
// 1. Weapon Build Explanation (Daily vs Endgame / Element / Dedicated Pair)
// ============================================================

export interface WeaponProfileAnalysis {
  usageTier: string;
  elementChoice: string;
  dailyVsEndgame: string;
  dedicatedPairVerdict: string;
  needsDedicatedFrame: boolean;
}

const DEDICATED_WEAPON_NOTES: Record<string, string> = {
  'build:kuva-sobek':
    '【强烈值得专配】赤毒·鳄神插「酸性弹药」单用只算普通清图枪，一旦专门配毒妈（剧毒鞭笞）、赛特-09（元素弹药箱）或犀牛（高倍率战吼）就会质变为全屏秒杀连锁核弹，值得为它单独留一个战甲配置槽！',
  'build:rubico':
    '【需要专配】绝路 Prime 主要服务夜灵三傻/特定 Boss，需要固定纯辐射无预热配卡 + 电男三傻盾配置，日常刷图不必勉强带它。',
  'incarnon:ceramic-dagger':
    '【工具专配】若用于给女枪 4 技能或副武器触发「次要·爆发」，建议把配置 A 专做初始连击启动器，不用强求当主输出近战。',
  'build:harmony':
    '【半专配收益极高】单用就能重击秒精英，但若专门配「库勒沃（3技能连伤+1技能红暴）」或「沃鲁娜（2技能挂5种异常）」，清屏速度直接翻十倍。',
  'build:kuva-hek':
    '【Boss 专配】配置 A 可专留「纯辐射+不依赖叠层的地狱弹膛」专门打每周执刑官，配合亡魂/犀牛贴脸四管齐发。',
  'build:tenet-arca-plasmor':
    '【通用极强，配磁力质变】平时任何战甲拿都很猛；若专门给磁力 Prime（2 技能磁吸泡）留套配置，可省去部分聚怪手段，单体和走廊清图天花板。',
  'build:ocucor':
    '【日常清图专精，配增伤枪架上钢铁】普通图谁拿都能逛街，打高层钢铁建议配幻影/犀牛/毒妈等枪架补独立乘区。',
  'build:grimoire':
    '【纯战甲辅助专配】按战甲缺蓝（夏塔祈祷）还是缺强度（弗姆赞歌）来微调典籍 MOD，属于功能插件而非主输出武器。',
};

export function analyzeWeaponBuildProfile(guide: WeaponBuildGuide): WeaponProfileAnalysis {
  const text = `${guide.buildDirection} ${guide.coreMods.join(' ')} ${guide.arcane} ${guide.scenarioSummary}`;
  const hasBoss = guide.scenarios.includes('Boss与执刑官') || guide.scenarios.includes('单体与中断攻坚');
  const hasClear = guide.scenarios.includes('钢铁清图') || guide.scenarios.includes('仲裁与生存');
  const isPrimer = guide.scenarios.includes('上毒与工具') && !hasClear;

  const usageTier = isPrimer
    ? '上毒 / 辅助工具专精'
    : hasClear && hasBoss
      ? '日常割草 + 钢铁/科研攻坚通吃'
      : hasBoss
        ? '高难单体 / 中断 / Boss 攻坚向'
        : '日常清图 / 钢铁生存速刷向';

  let elementChoice: string;
  if (/非暴击|2000%/.test(text)) {
    elementChoice =
      '【非暴击 2000% 直伤路线】护甲改版后靠超高基伤直接压穿：日常用「病毒+火」（血量易伤+半剥甲），打执刑官/低语者换「辐射+火/冷」；切忌插暴率卡！';
  } else if (/近战·影响|Melee Influence/.test(text)) {
    elementChoice =
      '【纯电 / 毒气电 · 近战影响路线】靠电击触发激活 20 米全屏扩散，是目前近战清图效率第一的范式；如果单挑高甲 Boss 可切病毒+切割或腐蚀。';
  } else if (/辐射/.test(text) && hasBoss && !hasClear) {
    elementChoice =
      '【纯辐射 Boss 特化】夜灵关节、执刑官与合一众吃辐射直伤克制；日常刷普通怪时把电+火拆回病毒（冰+毒）即可。';
  } else if (/腐蚀/.test(text) && /病毒/.test(text)) {
    elementChoice =
      '【病毒火 vs 腐蚀冰/火双选】① 无剥甲战甲单刷首选「病毒+火」（+325% 血伤 + 50% 削甲，也可插猎人战备补切割）；② 战甲插了 2 颗绿源力石（14 层腐蚀 100% 全剥甲）或配「主要·霜冻」赋能时，换「腐蚀+冰」伤害上限更高！';
  } else if (/强制切割|出血|猎人战备|Hunter Munitions/.test(text)) {
    elementChoice =
      '【病毒 + 切割路线】病毒叠满提供最高 +325% 生命值易伤，直接放大无视护甲的切割流血跳伤；面对高护甲钢铁 Grineer 无需依赖战甲剥甲也能稳定击杀。';
  } else if (/火焰|次要·耀斑/.test(text)) {
    elementChoice =
      '【病毒 + 高比重火焰路线】病毒放大血量伤害，火焰同时提供 50% 护甲削减、无限叠层持续烧伤并叠满「次要·耀斑（+480% 基伤）」，日常和钢铁都非常省心。';
  } else {
    elementChoice =
      '【护甲改版后通用元素原则】日常清图选「病毒+火」或「新版爆炸（10 层小范围殉爆清群怪）」；高难钢铁若战甲带 2 颗绿源力石或剥甲技能，换「腐蚀+冰」直伤效率极高。';
  }

  const dailyVsEndgame = isPrimer
    ? '日常与攻坚几乎同一套卡：堆满射速、多重、范围与尽量多种 60/60 复合元素（病毒/磁力/辐射），不堆伤害。'
    : guide.slot === 'melee'
      ? '日常割草优先保证「攻速 + 范围（剑风 Prime）+ 近战·影响」手感拉满；高难攻坚（中断/高层钢铁）把非核心手感卡换成「镀层元素师 / 阵营歧视卡」或切重击流秒精英。'
      : '日常割草（常规/裂隙/突击）可带射速/装填/范围爆炸卡求进图即秒（无需预热叠层）；钢铁/科研攻坚必上「镀层多重 + 镀层异况 + 满级无情/死首/耀斑」，遇到超高甲可配合战甲剥甲或切腐蚀冰/病毒切。';

  const dedicatedNote = DEDICATED_WEAPON_NOTES[guide.id];
  const needsDedicatedFrame = Boolean(dedicatedNote);
  const dedicatedPairVerdict =
    dedicatedNote ??
    '【百搭通配，无需专门配战甲】这把武器自身机制完整，任意战甲拿上就能稳定发挥；只是放到毒妈、犀牛、幻影、高斯或库勒沃等枪/刀架手里伤害会更上一层楼。';

  return {
    usageTier,
    elementChoice,
    dailyVsEndgame,
    dedicatedPairVerdict,
    needsDedicatedFrame,
  };
}

// ============================================================
// 2. Warframe Profile Splits (Daily vs Endgame vs Weapon Platform)
// ============================================================

export interface WarframeProfileSplit {
  dailyConfig: string;
  endgameConfig: string;
  platformConfig: string | null;
  dedicatedSlotAdvice: string;
}

const WARFRAME_PROFILE_OVERRIDES: Record<string, WarframeProfileSplit> = {
  'wf:saryn': {
    dailyConfig: '【配置 A · 日常/ESO 孢子流】高范围（过度延展+延伸）+ 适中强度 + 效率，进图放 1 技能传染全图，适合精英圣殿与常规刷图。',
    endgameConfig: '【配置 B · 钢铁/科研生存流】保底 2 颗绿石（腐蚀 100% 剥甲）+ 催化护盾/翻滚防护做护盾保险 + 大嘴换「滋养/凄惨幽影」稳站高层。',
    platformConfig: '【配置 C · 纯枪/刀架专配】直接舍弃范围（插狭隘心智换超长持续 + 极限强度）+ 必带「毒液剂量」+ 大嘴「战吼」，专门放大赤毒·鳄神酸性弹药与高伤武器！',
    dedicatedSlotAdvice: '强烈建议分出配置 A（高范围孢子）和配置 C（低范围高强度纯武器架）！因为日常孢子极度依赖范围，而武器架（尤其是配赤毒·鳄神）宁可压范围也要拉满强度与持续。',
  },
  'wf:mirage': {
    dailyConfig: '【配置 A · 日常/ESO 炸裂戏法流】极限范围 + 强度 + 集团卡「炸裂戏法」，把满地掉落物变地雷炸穿全图。',
    endgameConfig: '【配置 B · 钢铁高压稳健流】3 技能切「90% 减伤暗影态」+ 适应/翻滚防护 + 大嘴「掠夺（剥甲回盾）」，稳过科研与高波生存。',
    platformConfig: '【配置 C · 极限爆发枪架】极限强度 + 狭隘心智高持续 +「镜厅恶念」+ 3 技能切纯增伤光明态，专配托里德/信条弧电/布拉玛打天花板爆发！',
    dedicatedSlotAdvice: '非常值得分开配！炸裂戏法需要 250%+ 范围，而枪架流完全不吃范围、只堆强度与持续。',
  },
  'wf:volt': {
    dailyConfig: '【配置 A · ESO/裂隙电核流】极限范围 + 4 技能集团卡「电容」，一按键清全场同时回满过载护盾。',
    endgameConfig: '【配置 B · 钢铁高难通用流】平衡范围与强度 + 翻滚防护 +「电击奇兵」+「电容」，兼顾护盾保命与武器附电。',
    platformConfig: '【配置 C · 三傻/刀架专配】极限强度 + 高持续（舍弃范围）+ 赋能零点（三傻）或 赋能狂怒（刀架），大嘴 4 技能换「黯然失色/战吼」。',
    dedicatedSlotAdvice: '电男是最典型必须分 2～3 套配置的战甲：ESO 电核（极限范围）、三傻/刀架（极限强度+持续）属性完全相反，强烈建议分开极化。',
  },
  'wf:kullervo': {
    dailyConfig: '【配置 A · 日常速刷清图】范围略拉高（延伸+预言通灵）让 3 技能锁链一次连更多怪 + 均衡点续航，1 技能瞬移到处秒。',
    endgameConfig: '【配置 B · 高难中断/科研攻坚】极限强度 + 2 技能续超宏集团卡 + 5 紫石近战暴伤，专秒 400 级爆破手与科研精英。',
    platformConfig: '【本身即终极刀架】不需要为单把近战重洗极化；只需注意配重击武器（和谐/执法者）多用 3+1，配平砍武器（海波单剑）用 1 技能续红暴即可。',
    dedicatedSlotAdvice: '库勒沃一套主力配置就能通吃几乎全部近战武器，不需要为某把近战单独做一套战甲配卡！',
  },
  'wf:gauss': {
    dailyConfig: '【配置 A · 日常/裂隙热能核弹】高范围（延伸+过度延展）+ 高持续 + 施法速度黄石，边跑边冰火热能抽离一秒清图。',
    endgameConfig: '【配置 B · 钢铁不死武器流】超高持续（狭隘心智+持久力 Prime）+「快速充能+义警活力+赋能神盾」护盾永动机 + 100% 物理冰火爆炸免疫。',
    platformConfig: '【配置 B 即顶级枪/刀双架】持续时间直接决定 4 技能给的射速、装填、近战攻速上限！带「热能传导」集团卡还能给全武器白附冰/火/爆炸伤。',
    dedicatedSlotAdvice: '推荐至少准备 2 套：配置 A（高范围热能清图）和配置 B（狭隘心智高持续纯枪/刀架）；不需要为某把枪单独再开第 3 套。',
  },
  'wf:revenant': {
    dailyConfig: '【配置 A · 日常无脑跑图】高强度堆 2 技能层数 +「催眠护盾」集团卡 + 准备就绪/冲刺速度，开局按一下 2 技能全程挂机无敌。',
    endgameConfig: '【配置 B · 执刑官/科研/9999 攻坚枪架】极限强度 + 高持续 + 翻滚防护（防补 2 技能瞬间）+ 4 技能移植高倍率「战吼」或「滋养」。',
    platformConfig: '【百搭枪架】一套极限强度+移植战吼/滋养的配置即可无缝适配托里德、伯斯顿、凤殁、逐枭、赤毒海克等所有枪械。',
    dedicatedSlotAdvice: '完全不需要为某把武器单独做专配！亡魂 1 套高强度+移植增伤的配置从新手一直用到 9999 级。',
  },
};

export function analyzeWarframeProfiles(guide: WarframeBuildGuide): WarframeProfileSplit {
  const override = WARFRAME_PROFILE_OVERRIDES[guide.id];
  if (override) return override;

  const isGun = guide.roles.includes('枪架');
  const isMelee = guide.roles.includes('刀架');
  const isLoot = guide.roles.includes('刷材摸尸');

  return {
    dailyConfig: isLoot
      ? '【配置 A · 日常刷材/开图】优先拉满范围、效率与摸尸集团卡（贪婪穹顶/亵渎掠夺/贪夺触角），保续航少按技能。'
      : '【配置 A · 日常割草速刷】优先保证范围、效率与能量循环（均衡点/充沛），追求进图清怪节奏与跑图手感。',
    endgameConfig:
      '【配置 B · 钢铁/科研攻坚】腾出 1～2 个槽位给硬生存（护盾保险/翻滚防护/适应/超宏），并确保有稳定剥甲或高爆发手段应对卓越者与侍僧。',
    platformConfig:
      isGun || isMelee
        ? `【${isGun && isMelee ? '枪/刀双架' : isGun ? '枪架' : '刀架'}思路】若主打武器输出，可适当舍弃非核心技能范围，把卡位集中到「强度 + 持续 + 武器附魔集团卡 + 大嘴战吼/滋养」，换来数倍武器 DPS。`
        : null,
    dedicatedSlotAdvice:
      isGun || isMelee
        ? '一般只需区分「日常技能配置 A」和「攻坚/武器架配置 B」即可，绝大多数武器直接共用武器架配置，无需为单把武器重复极化。'
        : '该战甲定位专一，通常 1 套主力配置即可覆盖 90% 场景（遇突击/间谍微调 1～2 张卡即可），无需为单把武器专门配一套。',
  };
}

// ============================================================
// 3. Interactive Self-Build Workshop (Teaches Players HOW to Mod)
// ============================================================

export type WorkshopWeaponType = 'rifle' | 'shotgun' | 'secondary' | 'melee-light' | 'melee-heavy';
export type WorkshopScenario = 'daily' | 'steel-path' | 'boss';

export interface WeaponWorkshopInput {
  weaponType: WorkshopWeaponType;
  highCrit: boolean; // >= 20%
  highStatus: boolean; // >= 20%
  hasSlash: boolean; // high slash or forced slash
  hasInnateElement: boolean; // innate heat/toxin/cold/elec/viral
  hasAoeOrBeam: boolean; // beam chain or explosion
  scenario: WorkshopScenario;
  hasArmorStrip: boolean; // warframe armor strip or 2 green shards
}

export interface WorkshopModStep {
  slot: string;
  bucket: string;
  modZh: string;
  why: string;
  budgetAlt: string;
}

export interface WeaponWorkshopResult {
  title: string;
  elementVerdict: string;
  summary: string;
  steps: WorkshopModStep[];
  arcaneAdvice: string;
  warframeAdvice: string;
}

export function generateWeaponTutorialBuild(input: WeaponWorkshopInput): WeaponWorkshopResult {
  const {weaponType, highCrit, highStatus, hasSlash, hasInnateElement, hasAoeOrBeam, scenario, hasArmorStrip} =
    input;
  const isMelee = weaponType === 'melee-light' || weaponType === 'melee-heavy';

  // 1) Element recommendation
  let elementTitle: string;
  let elementVerdict: string;
  let elementMods: string;
  let elementBudget: string;

  if (scenario === 'boss') {
    elementTitle = '纯辐射 / 针对弱点直伤';
    elementVerdict =
      '夜灵三傻、执刑官与多数大型 Boss 免疫常规异常叠层或吃辐射弱点，优先配【辐射（电 + 火）】堆单发直伤面板，不依赖杀小怪叠层！';
    elementMods =
      weaponType === 'shotgun'
        ? '燃烧外壳 Prime（电）+ 炽烈装填 / 烈焰（火）→ 纯辐射'
        : weaponType === 'secondary'
          ? '痉挛（电）+ 炽烈火焰 Prime（火）→ 纯辐射'
          : isMelee
            ? '电击触点 Prime + 熔岩冲击 → 纯辐射'
            : '暴风使者（电）+ 地狱火（火）→ 纯辐射';
    elementBudget = '用任意常规 90% 电卡 + 90% 火卡即可，无需 60/60 活动卡。';
  } else if (weaponType === 'melee-light' && highStatus) {
    elementTitle = '纯电 / 毒气电 · 近战影响 20m 清屏';
    elementVerdict =
      '高触发平砍近战在当前版本最无脑的答案就是【电击 + 近战·影响（Melee Influence）】：触发电击异常后，把你的全部元素伤害自动扩散到周围 20 米所有敌人，清怪效率比传统病毒切高一个维度！';
    elementMods = '伏打电能（60/60 电）或 电击触点 Prime（90/165 电，单挂纯电最稳触发近战·影响！）';
    elementBudget = '没有「近战·影响」前，先插 60/60 冰+毒组病毒配合高切割砍钢铁。';
  } else if (weaponType === 'melee-heavy' && hasSlash) {
    elementTitle = '纯直伤 / 强制切割（不靠元素抢权重）';
    elementVerdict =
      '战刃 Prime、镰刀、侍刃重击自带「100% 强制切割流血（无视护甲）」，与其塞两张元素卡，不如插【镀层元素师 + 阵营歧视卡】直接让流血伤害平方翻倍！';
    elementMods = '镀层元素师（Galvanized Elementalist，+80% 异常伤害）+ 歧视卡/异况超量（副手用葬铭/努寇挂病毒）';
    elementBudget = '前期没副手上毒时，可先插 60/60 冰+毒（组病毒）补 +325% 血量易伤。';
  } else if (scenario === 'daily' && hasAoeOrBeam) {
    elementTitle = highStatus
      ? '新版爆炸 / 腐蚀+火（日常高频清图）'
      : '腐蚀+火 / 病毒+火（日常范围直伤清图）';
    elementVerdict = highStatus
      ? '护甲改版后，【爆炸（冰+火）】叠满或击杀会立刻产生小范围殉爆，非常适合高触发/光束武器在日常割草清群怪；想要泛用省心也可用【病毒+火】或【腐蚀+火】。'
      : '日常割草（常规/裂隙/突击）范围武器优先「进图即秒」：推荐【腐蚀+火】或【病毒+火】直伤清场，不必等缓慢的切割流血跳完。';
    elementMods =
      weaponType === 'shotgun'
        ? highStatus
          ? '60/60 冰+火（新版爆炸）或 60/60 冰+毒+火（病毒火）'
          : '90% 毒+电（腐蚀）+ 炽烈装填（火）'
        : weaponType === 'secondary'
          ? '60/60 冰+毒（病毒）+ 炽烈火焰 Prime（火）'
          : highStatus
            ? '60/60 冰+火（爆炸）或 60/60 冰+毒+火（病毒火）'
            : '90% 毒+电（腐蚀）+ 地狱火（火）或 病毒+火';
    elementBudget = '60/60 活动元素卡可从间谍/虚空奸商/腐化沃尔低价获取，过渡期先用 90% 银卡。';
  } else if (scenario === 'steel-path' && hasArmorStrip && highStatus) {
    elementTitle = '腐蚀 + 冰（配 2 颗绿石全剥甲 + 霜冻暴伤）';
    elementVerdict =
      '既然你的战甲带了剥甲或 2 颗绿源力石（14 层腐蚀 = 100% 剥光护甲！），武器直接走【腐蚀 + 冰】比病毒切出伤更快，还能吃满冰冻减速与「主要·霜冻」赋能的暴伤+多重！';
    elementMods =
      weaponType === 'shotgun'
        ? '剧毒弹幕 + 燃烧外壳（腐蚀）+ 冷冻弹头 Prime（冰）'
        : weaponType === 'secondary'
          ? '手枪毒 + 痉挛（腐蚀）+ 深度冷冻（冰）'
          : '恶性力场 + 电流震击（腐蚀）+ 低温弹头 Prime（冰）';
    elementBudget = '若队伍/战甲没剥甲且没插绿石，切回「病毒 + 火」容错更高。';
  } else if (highCrit && hasSlash && !isMelee) {
    elementTitle = '病毒 + 切割（无视护甲经典万金油）';
    elementVerdict =
      '高暴率 + 切割/猎人战备是最不挑战甲的钢铁通解：病毒提供最高 +325% 生命值易伤，切割流血完全无视 Grineer 护甲！';
    elementMods =
      weaponType === 'shotgun'
        ? '60/60 冰+毒（组病毒）+ 猎人战备（高暴触发切割）'
        : weaponType === 'secondary'
          ? '60/60 冰+毒（组病毒）+ 出血（若自带高冲击则强触发切割）或 火焰'
          : '低温弹头 Prime + 恶性力场（组病毒）+ 猎人战备（Hunter Munitions）';
    elementBudget = '普通银卡冰+毒 + 猎人战备（地球夜灵平野赏金/食尸鬼掉落）极低成本成型。';
  } else {
    elementTitle = '病毒 + 火焰（全场景最稳万金油）';
    elementVerdict =
      '【病毒 + 火焰】是护甲改版后最省心的泛用答案：病毒放大生命值伤害（最高 +325%），火焰削减 50% 护甲并提供无限叠层烧伤与硬直控场！';
    elementMods =
      weaponType === 'shotgun'
        ? '60/60 冰+毒（病毒）+ 炽烈装填 / 烈焰（拉高火焰权重）'
        : weaponType === 'secondary'
          ? '60/60 冰+毒（病毒）+ 炽烈火焰 Prime（配合次要·耀斑叠 480% 基伤！）'
          : '60/60 冰+毒（病毒）+ 地狱火 / 铝热焊弹（火焰）';
    elementBudget = '没有 Prime 元素卡直接用普通 90% 或 60/60 银卡替代，逻辑完全一致。';
  }

  // 2) Slot-by-slot blueprint
  const steps: WorkshopModStep[] = [];
  if (weaponType === 'melee-light') {
    steps.push(
      {
        slot: '1 号位 · 基伤/异况乘区',
        bucket: '基础伤害乘区',
        modZh: highStatus ? '异况超量（Condition Overload）' : '压迫点 Prime（Primed Pressure Point）',
        why: highStatus
          ? '敌人身上每多 1 种异常 +80% 基伤，3 种以上就远超压迫点！切忌和压迫点同时插导致边际稀释。'
          : '低触发武器异常层数少，直接插压迫点吃满稳定基伤，不用等叠异常。',
        budgetAlt: '普通「压迫点（Pressure Point）」',
      },
      {
        slot: '2-3 号位 · 连击双核心',
        bucket: '暴击率 + 触发率乘区',
        modZh: highCrit
          ? '急进猛突（Blood Rush）+ 创口溃烂（Weeping Wounds）'
          : '创口溃烂（Weeping Wounds）+ 镀层元素师',
        why: '12x 连击下急进猛突给 +440% 暴率、创口溃烂给 +440% 触发，是平砍近战伤害指数级起飞的引擎！',
        budgetAlt: '没连击卡前先用「斩铁（True Steel）」+ 60/60 活动卡。',
      },
      {
        slot: '4 号位 · 暴击伤害乘区',
        bucket: '暴击伤害乘区',
        modZh: highCrit ? '肢解（Organ Shatter）或 镀层钢铁' : '额外元素 / 歧视卡（低暴武器不强堆暴伤）',
        why: highCrit
          ? '有了急进猛突给的高暴率，必插暴伤卡把独立暴伤乘区拉满！'
          : '基础暴率低于 20% 且不用库勒沃刀架时，堆暴伤收益不如直接堆元素和异常伤害。',
        budgetAlt: '普通「肢解（Organ Shatter）」',
      },
      {
        slot: '5-6 号位 · 攻速 + 攻击范围',
        bucket: 'DPS 频率 × 覆盖面',
        modZh: '狂战士之怒（Berserker Fury）+ 剑风 Prime（Primed Reach）',
        why: '攻速直接决定每秒叠连击与出伤频率；范围让一刀多砍几个人，清图效率翻倍！',
        budgetAlt: '加速（Quickening，送连击几率超好用！）+ 普通剑风（Reach）',
      },
      {
        slot: '7-8 号位 · 元素路线与收尾',
        bucket: '元素乘区 / 异常乘区',
        modZh: `${elementMods}${hasInnateElement ? '（武器已自带原生元素，可省 1 个卡位补歧视卡或连击时间！）' : ''}`,
        why: elementVerdict,
        budgetAlt: elementBudget,
      },
    );
  } else if (weaponType === 'melee-heavy') {
    steps.push(
      {
        slot: '1-2 号位 · 起手连击 + 重击专属基伤',
        bucket: '初始连击倍率 × 重击基伤',
        modZh: '腐坏打击（Corrupt Charge）或 镀层反射 + 杀戮打击（Killing Blow）',
        why: '腐坏打击让你不用叠连击、拔刀起手就是 2x（镀层反射击杀可达 5x），杀戮打击直接给重击 +120% 基伤与准备速度！',
        budgetAlt: '杀戮打击 + 压迫点（前期过渡）',
      },
      {
        slot: '3-4 号位 · 重击双暴乘区',
        bucket: '暴率 × 暴伤 × 重击速度',
        modZh: highCrit
          ? '牺牲斩铁（Sacrificial Steel）+ 合并肢解（Amalgam Organ Shatter）'
          : '合并肢解（提重击速度）+ 镀层元素师 / 纯元素（低暴重击武器若不配库勒沃刀架，不强堆暴率）',
        why: highCrit
          ? '牺牲斩铁在重击时暴率加成翻倍（+440%！）；合并肢解同时加暴伤并大幅加快重击蓄力前摇！'
          : '面板暴率低于 20% 时单靠斩铁难稳定暴击，要么转异常/元素重击，要么配库勒沃 1 技能直接白嫖几百点固定暴率！',
        budgetAlt: '斩铁 + 普通肢解',
      },
      {
        slot: '5-6 号位 · 机制核心位',
        bucket: '范围爆炸 / 异常持续乘区',
        modZh: hasAoeOrBeam
          ? '挥舞快速（Volatile Quick Return，战刃必带）+ 力量投掷'
          : '镀层元素师（Galvanized Elementalist）+ 异况超量/压迫点 Prime',
        why: hasAoeOrBeam
          ? '战刃空中引爆靠挥舞快速扩大爆炸范围，一炸清一片。'
          : '重击切割/异常伤害吃满镀层元素师独立乘区，流血或瞬间结算伤害飙升！',
        budgetAlt: '压迫点 + 持久折磨/元素卡',
      },
      {
        slot: '7-8 号位 · 元素与灵活位',
        bucket: '元素 / 阵营双算乘区',
        modZh: `${elementMods}${hasInnateElement ? '（自带元素省 1 格，可补阵营歧视卡！）' : ''}`,
        why: elementVerdict,
        budgetAlt: elementBudget,
      },
    );
  } else {
    const isShotgun = weaponType === 'shotgun';
    const isSec = weaponType === 'secondary';
    const multMod = isShotgun
      ? '镀层地狱（Galvanized Hell）'
      : isSec
        ? '镀层扩散（Galvanized Diffusion）'
        : '镀层膛室（Galvanized Chamber）';
    const multBudget = isShotgun ? '地狱弹膛' : isSec ? '弹头扩散' : '分裂膛室';
    const baseOrGunCo =
      scenario === 'boss'
        ? isShotgun
          ? '抵近射击 Prime（Boss 战无小怪叠赋能，保留一张基伤卡！）'
          : isSec
            ? '黄蜂蛰刺（Boss 战无小怪叠赋能，保留一张基伤卡！）'
            : '膛线（Boss 战无小怪叠赋能，保留一张基伤卡！）'
        : highStatus
          ? isShotgun
            ? '镀层精通（Galvanized Savvy，多异常直接替代基伤卡！）'
            : isSec
              ? '镀层弹头（Galvanized Shot，多异常直接替代基伤卡！）'
              : '镀层才能（Galvanized Aptitude，多异常直接替代基伤卡！）'
          : '【有满级无情/死首/耀斑后可拆掉基础伤害卡！】省出的槽位改插射速/歧视卡/元素收益更高。';
    const critPair = isShotgun
      ? '暴击减速（Critical Deceleration）+ 摧枯拉朽 Prime（Primed Ravage）'
      : isSec
        ? '匍匐靶心（Creeping Bullseye）+ 弱点专精 Prime（Primed Target Cracker）'
        : '致命延迟（Critical Delay）+ 弱点感应（Vital Sense）';
    const fireRateMod = isShotgun
      ? '霰弹枪弹幕（Shotgun Barrage）'
      : isSec
        ? '致命洪流（Lethal Torrent，同时加多重+射速神卡！）'
        : '卑劣加速（Vile Acceleration）或 撕裂 Prime（穿透+射速）';

    steps.push(
      {
        slot: '1 号位 · 多重射击乘区（最优先！）',
        bucket: '多重射击独立乘区',
        modZh: scenario === 'boss' ? multBudget : multMod,
        why: '多重射击是全游戏含金量最高的独立乘区：不仅子弹数量直接翻倍，还会同步倍增异常触发次数与充能速度！',
        budgetAlt: `${multBudget}（仲裁换出镀层前必带）`,
      },
      {
        slot: '2-3 号位 · 双暴乘区（看面板决定！）',
        bucket: '暴击几率 × 暴击伤害',
        modZh: highCrit
          ? critPair
          : '⚠️ 面板暴率 <20%：不强堆双暴！改插 射速 + 多张 60/60 元素 + 异常伤害（除非配「次要·弱化」或库勒沃/主教）',
        why: highCrit
          ? '基础暴率 ≥20% 时，暴率×暴伤是最大的乘法爆发区；注意致命延迟/暴击减速/匍匐靶心的微弱减射速靠射速卡轻松抵消。'
          : '低暴击武器硬插两张双暴卡收益极低，把这两个珍贵卡位省下来堆射速、异况与多元素反而伤害高得多！',
        budgetAlt: isShotgun ? '雷筒 + 摧枯拉朽' : isSec ? '手枪精通 + 弱点专精' : '致命一击 + 弱点感应',
      },
      {
        slot: '4-5 号位 · 元素组合乘区',
        bucket: '元素克制 × 异常机制',
        modZh: `${elementMods}${hasInnateElement ? '（武器自带原生元素，可省 1 个元素槽！）' : ''}`,
        why: elementVerdict,
        budgetAlt: elementBudget,
      },
      {
        slot: '6 号位 · 基伤 / 异况乘区（避坑防稀释！）',
        bucket: '基础伤害乘区',
        modZh: baseOrGunCo,
        why: '新手最常见误区是「膛线 + 满级无情赋能」同时带导致基伤区严重稀释！有满级无情/死首/耀斑（+360%～480%基伤）后，常规图直接拆掉膛线/黄蜂蛰刺换成异况卡或射速/歧视卡！',
        budgetAlt: isShotgun ? '抵近射击（无赋能前必带）' : isSec ? '黄蜂蛰刺（无赋能前必带）' : '膛线（无赋能前必带）',
      },
      {
        slot: '7-8 号位 · 射速 / 手感 / 机制收尾',
        bucket: '输出频率 × 特殊机制',
        modZh: `${fireRateMod}${hasAoeOrBeam ? ' + 火焰风暴 Prime / 延伸射程（放大 AOE/光束覆盖）' : ' + 猎人战备 / 阵营歧视卡 / 紫卡位'}`,
        why: '射速直接成倍放大总 DPS 与叠层速度；最后 1 格用来放紫卡、歧视卡或专属集团卡最灵活。',
        budgetAlt: '常规射速卡（如 灵敏扳机 / 枪手）+ 装填手感卡',
      },
    );
  }

  const arcaneAdvice = isMelee
    ? weaponType === 'melee-light' && highStatus
      ? '首选「近战·影响（Melee Influence）」20m 全屏电链；否则选「近战·暴露（Melee Exposure）」或「近战·折磨」。'
      : '重击带倒地/浮空选「近战·折磨（Melee Afflictions）」，战刃/黄暴选「近战·复制/暴露」。'
    : weaponType === 'secondary'
      ? !highCrit && highStatus
        ? '低暴高暴伤副手强推「次要·弱化（Secondary Enervate）」直接白嫖满屏暴击！带火伤选「次要·耀斑（+480%基伤）」。'
        : '常规选「次要·无情 / 死首」，带火伤选「次要·耀斑（Secondary Flare）」。'
      : scenario === 'steel-path' && hasArmorStrip && highStatus
        ? '配腐蚀冰首选「主要·霜冻（Primary Frostbite）」（冰异常叠满送超高暴伤+多重！），或泛用「主要·无情 / 死首」。'
        : '日常清图选「主要·无情（+30% 装填极舒服）」，爆头流/精准点射选「主要·死首」。';

  const warframeAdvice = isMelee
    ? hasArmorStrip
      ? '战甲已带剥甲/绿石时，敌人护甲归零，纯电「近战·影响」或毒气/爆炸近战直伤收益拉满；配「库勒沃 / 高斯 / 伏特 / 毒妈」手感更爽！'
      : '想把这把近战玩到极致：配「库勒沃（1技能满屏红暴）」或「高斯/伏特（极速攻速+附电）」或「毒妈（近战双倍剧毒鞭笞）」！'
    : !hasArmorStrip && scenario === 'steel-path'
      ? '当前没带剥甲：若武器本身无强力切割，建议战甲大嘴移植「掠夺（Pillage）」或「塔罗斯打击」，或带只「铁甲狐帕菲拉」全图自动挂病毒。'
      : '已有剥甲或非高甲环境：直接上「犀牛（战吼）」「幻影（分身+黯然）」「幽灵（加速花）」「亡魂（不死站桩）」任意枪架即可爽刷！';

  return {
    title: `${elementTitle} · 8 槽配卡推演`,
    elementVerdict,
    summary: `按「${scenario === 'daily' ? '日常割草' : scenario === 'steel-path' ? '钢铁/科研攻坚' : 'Boss/执刑官'}」与当前勾选面板推演，避免同乘区稀释并标出平替卡。`,
    steps,
    arcaneAdvice,
    warframeAdvice,
  };
}

export type WarframeWorkshopGoal = 'daily-nuke' | 'endgame-tank' | 'gun-platform' | 'melee-platform' | 'loot';
export type WarframeDefenseStyle = 'shield-gate' | 'health-armor' | 'invuln-overguard';

export interface WarframeWorkshopInput {
  goal: WarframeWorkshopGoal;
  defense: WarframeDefenseStyle;
}

export interface WarframeWorkshopResult {
  title: string;
  statsFocus: string;
  survivalPlan: string;
  energyLoop: string;
  helminthAdvice: string;
  dedicatedConfigAdvice: string;
  modChecklist: string[];
}

export function generateWarframeTutorialBuild(input: WarframeWorkshopInput): WarframeWorkshopResult {
  const survivalMap: Record<WarframeDefenseStyle, {plan: string; mods: string[]}> = {
    'shield-gate': {
      plan: '【护盾保险体系（高层钢铁通用）】护盾破碎瞬间会给无敌时间！完全不要插生命力与钢铁纤维，靠「催化护盾（固定 1.33s 无敌）+ 预言套装/瞬发技能秒回盾 + 翻滚防护」实现无限防秒杀。',
      mods: ['催化护盾（Catalyzing Shields）+ 翻滚防护（Rolling Guard）', '预言套装卡（如 预言秘密/启示/通灵）或 简短暂息光环'],
    },
    'health-armor': {
      plan: '【血甲减伤体系（日常到中层钢铁最省心）】靠「适应（Adaptation，叠加 90% 减伤）+ 暗影生命力/纤维 + 赋能祝福/优雅 或 凄惨幽影吸血」站撸不死；注意只靠纯生命力不配减伤在钢铁依然会被秒！',
      mods: ['适应（Adaptation，90% 减伤核心）', '暗影生命力（Umbral Vitality）+ 生命转换 / 暗影纤维（高甲甲）'],
    },
    'invuln-overguard': {
      plan: '【自带无敌 / 超宏防护体系（最省卡位！）】亡魂、犀牛、但丁、库勒沃、冰男等直接靠技能自带无敌或数万超宏免疫伤害与异常！完全不用插血/甲/适应，把省出来的 2～3 个槽位全部堆强度和持续！',
      mods: ['只需 1 张 翻滚防护（Rolling Guard）防补技能空窗，其余全堆核心技能属性！'],
    },
  };

  const goalMap: Record<
    WarframeWorkshopGoal,
    {title: string; stats: string; energy: string; helminth: string; dedicated: string; extraMods: string[]}
  > = {
    'daily-nuke': {
      title: '日常技能清图配卡模板（配置 A）',
      stats: '【高范围（190%～265%）> 高效率/回蓝 > 够用强度】，持续时间够覆盖节奏即可。',
      energy: '均衡点（Equilibrium，配同伴「合成解构」疯狂产血球=无限蓝！）+ 川流不息 Prime + 赋能·充沛。',
      helminth: '缺蓝换「滋养（Nourish）」；缺剥甲换「掠夺（Pillage）」；低中级速刷换「热能抽离（Thermal Sunder）」。',
      dedicated: '日常清图甲优先拉满范围，与「枪/刀架（通常要压范围插狭隘心智）」冲突，建议固定留在配置 A！',
      extraMods: ['延伸（Stretch）+ 过度延展（Overextended）', '盲怒或瞬时坚毅补强度 + 均衡点 + 川流不息 Prime'],
    },
    'endgame-tank': {
      title: '钢铁 / 双科研高难攻坚模板（配置 B）',
      stats: '【保底生存与剥甲阈值优先（如 167% 掠夺/冰男剥甲、134% 磁力剥甲）+ 高持续】，宁可少一点清怪范围也要杜绝暴毙！',
      energy: '均衡点 + 赋能·充沛 或 泽努里（Zenurik）专精回蓝 + 1 颗黄源力石提施法速度（减少技能前摇防暴毙）。',
      helminth: '缺剥甲必换「掠夺 / 塔罗斯打击」；怕卓越者技能换女妖「寂静（Silence）」；站撸吸血换「凄惨幽影（Gloom）」。',
      dedicated: '攻坚配置与日常配置的核心差别就在于「腾出 2 格给硬生存与施法速度」，建议固定在配置 B 随时切换。',
      extraMods: ['暗影聚精会神 + 持久力 Prime', '均衡点 + 川流不息 Prime + 天赋（或黄源力石施法速度）'],
    },
    'gun-platform': {
      title: '纯枪架武器平台模板（配置 C）',
      stats: '【极限强度（250%～350%+）+ 高持续（插狭隘心智！）】，完全可以舍弃技能范围！',
      energy: '因为只需每 40～60 秒补一次增伤 Buff，能量消耗极低：1 张川流不息 Prime + 均衡点或「滋养」即可永动。',
      helminth: '通用最强三选一：① 犀牛「战吼（异常双算）」；② 格伦德尔「滋养（病毒+回蓝）」；③ 幻影「黯然失色（纯武器直伤）」或 扎库「虚空低语」。',
      dedicated: '【何时值得为某把枪专配？】仅当武器有特殊交互（如毒妈+赤毒鳄神、电男+三傻绝路、磁力+信条弧电）时才值得专配；90% 步枪/副手直接共用这一套高强度枪架配置即可！',
      extraMods: ['盲怒（Blind Rage）+ 瞬时坚毅 + 暗影聚精会神', '持久力 Prime + 狭隘心智（Narrow Minded）+ 对应武器附魔集团卡（如毒液剂量/电击奇兵）'],
    },
    'melee-platform': {
      title: '纯刀架近战平台模板（配置 C）',
      stats: '【高强度（拉满怒火进阶/咆哮/剧毒鞭笞/加速花倍率）+ 适中持续】，赋能选「赋能·狂怒（+180% 近战伤）」。',
      energy: '近战击杀极易触发「沃鲁娜莱卡斯之狩」或「同伴合成解构 + 均衡点」，蓝量极省心。',
      helminth: '几乎所有近战刀架的终极移植都是库勒沃「怒火进阶（Wrathful Advance，白送 +200%～400% 固定近战暴率！）」或 瓦尔基里「咆哮（攻速+护甲）」。',
      dedicated: '一套刀架配置 + 紫源力石（近战暴伤）通吃全游戏所有近战武器，只需在武器端切换平砍影响流或重击流，无需为单把近战重配战甲！',
      extraMods: ['盲怒 + 暗影聚精会神 + 持久力 Prime', '赋能·狂怒（Arcane Fury）+ 紫源力石（近战暴击伤害）'],
    },
    loot: {
      title: '刷材料摸尸配置模板',
      stats: '【高范围（覆盖全图尸体/洞口）+ 高持续 + 必带摸尸集团卡】，强度只需达标即可。',
      energy: '摸尸队海量掉落血球，必带「均衡点（Equilibrium）」实现永久满蓝！',
      helminth: '亡灵 1 技能换「凄惨幽影（减速吸血）」或「滋养」；猫甲 3 技能换「滋养」或「裂口涌流」。',
      dedicated: '摸尸战甲（亡灵/猫甲/水男）单独占一套刷材配置非常值得，再配合野兽同伴插「资源拾取者（18% 双倍掉落）」。',
      extraMods: ['对应摸尸集团卡（亵渎掠夺 / 贪婪穹顶 / 贪夺触角）', '延伸 + 过度延展 + 均衡点 + 持久力 Prime'],
    },
  };

  const g = goalMap[input.goal];
  const s = survivalMap[input.defense];
  return {
    title: g.title,
    statsFocus: g.stats,
    survivalPlan: s.plan,
    energyLoop: g.energy,
    helminthAdvice: g.helminth,
    dedicatedConfigAdvice: g.dedicated,
    modChecklist: [...g.extraMods, ...s.mods],
  };
}

export interface TheoryPlaybookCard {
  id: string;
  title: string;
  tag: string;
  bullets: string[];
}

export const BUILD_THEORY_PLAYBOOK: TheoryPlaybookCard[] = [
  {
    id: 'theory:multipliers',
    title: '① 独立乘区铁律：为什么「异类相乘」远大于「同类叠加」？',
    tag: '最核心底层逻辑',
    bullets: [
      'Warframe 伤害近似 = 【基础伤害】 × 【多重射击】 × 【元素总伤】 × 【暴击期望】 × 【阵营歧视/战吼】 × 【病毒易伤】 × 【射速/攻速】。',
      '避坑 1（基伤稀释）：满级「主要·无情 / 死首（+360% 基伤）」或「镀层异况」叠满后，再插一张「膛线（+165%）」实际总伤害只提升约 35%！拆掉膛线换成射速、暴伤、元素或歧视卡，总伤害往往翻倍。',
      '避坑 2（元素过堆）：插 4 张元素卡不如「2～3 张正确元素 + 1 张射速/多重/暴伤/歧视卡」，每个独立乘区各占 1～2 张卡收益最大！',
    ],
  },
  {
    id: 'theory:elements',
    title: '② 护甲改版后元素选择速查（病毒火 vs 腐蚀冰 vs 爆炸 vs 纯电）',
    tag: '现版本元素共识',
    bullets: [
      '【病毒 + 火焰】：最泛用万金油！病毒叠满 +325% 血伤，火焰削 50% 甲 + 持续烧伤，不挑战甲、日常与钢铁通吃。',
      '【腐蚀 + 冰冻】：当战甲插了 2 颗绿源力石（14 层腐蚀 100% 剥光护甲）或主武器用「主要·霜冻」赋能时，高射速/光束武器（如托里德、伯斯顿）走腐蚀冰上限最高！',
      '【病毒 + 切割】：自带高切割或高暴插「猎人战备/出血」的武器，切割流血完全无视护甲，单刷高甲怪极稳。',
      '【纯电 / 毒气电】：高触发平砍近战配「近战·影响（Melee Influence）」把伤害全屏扩散 20 米，现版本近战清图唯一真神！',
      '【新版爆炸 / 磁力 / 辐射】：爆炸改版后 10 层殉爆很适合日常高频清图；磁力专破卓越者「超宏防护」与护盾；辐射专打三傻/执刑官/低语者。',
    ],
  },
  {
    id: 'theory:profiles',
    title: '③ 日常 vs 攻坚 vs 枪/刀架，到底要不要为某把武器专门配一套？',
    tag: '配置槽管理心法',
    bullets: [
      '【日常配置 A vs 攻坚配置 B】：日常追求「进图即秒 + 跑得快 + 范围大」（不必堆满防秒杀）；攻坚（钢铁高波/双科研/执刑官）核心是「绝不暴毙（护盾保险/超宏/无敌）+ 稳定剥甲/打单体」。',
      '【枪架 / 刀架配置 C】：核心特征是「压范围（狭隘心智）+ 极限强度 + 高持续 + 武器附魔集团卡/大嘴战吼滋养」，与日常大范围技能流冲突，所以像毒妈、幻影、电男、高斯非常建议单开配置 C！',
      '【有必要为单把武器做专配吗？】：90% 强力武器（托里德、伯斯顿、战刃 P、驱魔之刃等）百搭通配，**完全没必要**为它们专门洗战甲极化！只有极少数机制联动会产生质变的组合（如毒妈+赤毒鳄神、磁力+信条弧电、电男+三傻绝路、女枪+陶瓷匕首）才值得留一套专配。',
    ],
  },
  {
    id: 'theory:companions',
    title: '④ 同伴 2.0 羁绊速成：宠物现在能给你白嫖多少战力？',
    tag: '白嫖双暴与射速',
    bullets: [
      '「韧性羁绊（Tenacious Bond）」：同伴武器暴率 ≥50%（野兽爪插满「咬合」最稳！）→ 给你的主/副/近战全武器永久白嫖 **+1.2x 最终暴击倍率**！',
      '「强化羁绊（Reinforced Bond）」：同伴护盾 ≥1200（守护插「计算重定向」）→ 给你的主/副武器永久白嫖 **+60% 射速**！',
      '「复式羁绊（Manifold Bond）」：机械同伴（鹦鹉螺/迪里加/姐妹猎犬）放技能直接把武器上的 4～6 种异常挂满怪群，并极速刷技能冷却！',
      '「资源拾取者（Resourceful Retriever）」：任意生物野兽（病毒狐/笑猫/狗）插上即享 **18% 掉落资源翻倍**，不再被笑猫绑死！',
    ],
  },
];
