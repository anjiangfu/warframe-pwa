import {describe,expect,it} from 'vitest';
import {buildWarframeArsenalLoadouts,buildWeaponArsenalLoadouts} from '../domain/arsenal-loadouts';
import {BESPOKE_WEAPON_LOADOUTS} from '../domain/weapon-arsenal-presets';
import {
  GAME_MODES,
  WARFRAME_BUILDS,
  filterGameModes,
  filterWarframeBuilds,
  findSynergisticWarframesForWeapon,
  findWarframeBuild,
  modeLabelToSearchKeyword,
} from '../domain/warframe-builds';
import {ALL_WEAPON_BUILDS,findWeaponBuildGuide} from '../domain/weapon-builds';

describe('Warframe builds, bidirectional weapon synergy, and game mode guides', () => {
  it('verifies referential integrity across all 24 Warframes, recommended weapons, and 11 game modes', () => {
    expect(WARFRAME_BUILDS.length).toBeGreaterThanOrEqual(24);
    expect(GAME_MODES.length).toBeGreaterThanOrEqual(11);

    for (const wf of WARFRAME_BUILDS) {
      expect(wf.coreMods.length).toBeGreaterThanOrEqual(3);
      expect(wf.roles.length).toBeGreaterThanOrEqual(1);
      expect(wf.sourceUrl).toMatch(/^https:\/\/wiki\.warframe\.com\/w\//);

      // Every recommended weapon on a Warframe must resolve cleanly to a curated weapon guide
      for (const w of wf.recommendedWeapons) {
        expect(
          findWeaponBuildGuide(w.nameZh, w.english),
          `Missing weapon guide for ${wf.english} -> ${w.english}`,
        ).not.toBeNull();
      }

      // Every bestMode chip on a Warframe must resolve to at least 1 GameModeGuide
      for (const modeLabel of wf.bestModes) {
        const kw = modeLabelToSearchKeyword(modeLabel);
        expect(
          filterGameModes(kw).length,
          `Broken mode cross-link for ${wf.english} -> ${modeLabel} (kw=${kw})`,
        ).toBeGreaterThan(0);
      }
    }

    for (const mode of GAME_MODES) {
      expect(mode.rewards.length).toBeGreaterThanOrEqual(2);
      expect(mode.recommendedWarframes.length).toBeGreaterThanOrEqual(3);
      expect(mode.sourceUrl).toMatch(/^https:\/\/wiki\.warframe\.com\/w\//);

      // Every recommended Warframe in a mode guide must resolve to a WarframeBuildGuide
      for (const pick of mode.recommendedWarframes) {
        expect(
          findWarframeBuild(pick.warframeZh, pick.warframeEn),
          `Missing warframe build for ${mode.id} -> ${pick.warframeEn}`,
        ).not.toBeNull();
      }
    }
  });

  it('matches Warframes by official Chinese, English, Prime suffix, and community nicknames', () => {
    expect(findWarframeBuild('毒妈')?.nameZh).toBe('毒妈');
    expect(findWarframeBuild('剧毒之触 Prime', 'Saryn Prime')?.nameZh).toBe('毒妈');
    expect(findWarframeBuild('小花')?.nameZh).toBe('花甲');
    expect(findWarframeBuild('摸尸')?.nameZh).toBe('摸尸');
    expect(findWarframeBuild('加速娃')?.english).toBe('Nova');
    expect(findWarframeBuild('', 'Kullervo')?.nameZh).toBe('刀哥');
    expect(findWarframeBuild('库勒沃')?.english).toBe('Kullervo');
    expect(findWarframeBuild('夜灵甲')?.english).toBe('Revenant');
    expect(findWarframeBuild('老九')?.english).toBe('Cyte-09');
    expect(findWarframeBuild('不存在的战甲')).toBeNull();
  });

  it('provides bidirectional weapon -> Warframe synergy (specific pairings + universal fallbacks)', () => {
    // Specific curated pairings
    const sobekSynergy = findSynergisticWarframesForWeapon('赤毒·鳄神', 'Kuva Sobek', 'primary');
    expect(sobekSynergy.some(h => h.warframeEn === 'Saryn' && h.isSpecific)).toBe(true);
    expect(sobekSynergy.some(h => h.warframeEn === 'Rhino' && h.isSpecific)).toBe(true);
    expect(sobekSynergy.some(h => h.warframeEn === 'Cyte-09' && h.isSpecific)).toBe(true);

    const harmonySynergy = findSynergisticWarframesForWeapon('和谐', 'Harmony', 'melee');
    expect(harmonySynergy.some(h => h.warframeEn === 'Kullervo' && h.isSpecific)).toBe(true);
    expect(harmonySynergy.some(h => h.warframeEn === 'Voruna' && h.isSpecific)).toBe(true);

    const plasmorSynergy = findSynergisticWarframesForWeapon('信条·弧电离子枪', 'Tenet Arca Plasmor', 'primary');
    expect(plasmorSynergy.some(h => h.warframeEn === 'Mag' && h.isSpecific)).toBe(true);
    expect(plasmorSynergy.some(h => h.warframeEn === 'Mirage' && h.isSpecific)).toBe(true);

    // Unlisted weapon cleanly receives universal gun / melee platform recommendations
    const unlistedGun = findSynergisticWarframesForWeapon('某冷门步枪', 'Unknown Rifle', 'primary');
    expect(unlistedGun.length).toBeGreaterThanOrEqual(2);
    expect(unlistedGun.every(h => !h.isSpecific)).toBe(true);
    expect(unlistedGun.some(h => h.warframeEn === 'Rhino')).toBe(true);

    const unlistedMelee = findSynergisticWarframesForWeapon('某冷门大剑', 'Unknown Sword', 'melee');
    expect(unlistedMelee.length).toBeGreaterThanOrEqual(2);
    expect(unlistedMelee.some(h => h.warframeEn === 'Kullervo')).toBe(true);
  });

  it('filters Warframes by role and game modes by tier or reward keyword', () => {
    const meleePlatforms = filterWarframeBuilds('', '刀架');
    expect(meleePlatforms.map(w => w.english)).toEqual(
      expect.arrayContaining(['Kullervo', 'Voruna', 'Saryn', 'Gauss', 'Volt']),
    );

    const lootFrames = filterWarframeBuilds('', '刷材摸尸');
    expect(lootFrames.map(w => w.english)).toEqual(
      expect.arrayContaining(['Nekros', 'Khora', 'Hydroid']),
    );

    const archonModes = filterGameModes('源力石', '终局周常');
    expect(archonModes.map(m => m.id)).toEqual(
      expect.arrayContaining(['mode:archimedea', 'mode:archon-hunt']),
    );

    // Exact target sorting: jumping to "Mag" must put Mag #1 ahead of Warframes mentioning "Magistar"
    expect(filterWarframeBuilds('Mag')[0]?.english).toBe('Mag');
    // Jumping to "中断" must put Disruption #1 ahead of modes mentioning "中断" in missionStructure
    expect(filterGameModes('中断')[0]?.id).toBe('mode:disruption');
  });

  it('generates switchable Arsenal Config A/B(/C) loadouts for every weapon and warframe', () => {
    expect(ALL_WEAPON_BUILDS.length).toBeGreaterThanOrEqual(88);
    const seenWeaponIds = new Set<string>();
    for (const weapon of ALL_WEAPON_BUILDS) {
      expect(seenWeaponIds.has(weapon.id), `duplicate weapon id ${weapon.id}`).toBe(false);
      seenWeaponIds.add(weapon.id);
      // Every single curated flagship weapon must have a bespoke mechanism-driven preset (zero generic fallback)
      expect(BESPOKE_WEAPON_LOADOUTS[weapon.id], `missing bespoke preset for ${weapon.id}`).toBeDefined();
      const cfgs = buildWeaponArsenalLoadouts(weapon);
      expect(cfgs.length, `weapon ${weapon.id} should have >=2 configs`).toBeGreaterThanOrEqual(2);
      expect(cfgs[0].slot).toBe('A');
      expect(cfgs[1].slot).toBe('B');
      for (const cfg of cfgs) {
        expect(cfg.mods.length, `${weapon.id} config ${cfg.slot} mods`).toBeGreaterThanOrEqual(2);
        expect(cfg.arcane.length).toBeGreaterThan(0);
        expect(cfg.elementBadge.length).toBeGreaterThan(0);
        const modText = cfg.mods.map(x => x.name).join(' ');
        if (weapon.slot === 'primary') {
          expect(/镀层扩散|镀层射术|匍匐靶心|弱点专精|致命洪流|近战·影响/.test(modText), `${weapon.id} slot mismatch`).toBe(false);
        } else if (weapon.slot === 'secondary') {
          expect(/镀层膛室|镀层才能|致命延迟|弱点感应|猎人战备|近战·影响/.test(modText), `${weapon.id} slot mismatch`).toBe(false);
        } else if (weapon.slot === 'melee') {
          expect(/镀层膛室|镀层扩散|致命延迟|弱点感应/.test(modText), `${weapon.id} slot mismatch`).toBe(false);
        }
      }
    }

    // Verify 2025-2026 new-patch & completed flagship weapons exist with bespoke builds
    expect(findWeaponBuildGuide('终幕·低音爆囊', 'Coda Bassocyst')?.id).toBe('build:coda-bassocyst');
    expect(findWeaponBuildGuide('终幕·病囊飞刃', 'Coda Pathocyst')?.id).toBe('build:coda-pathocyst');
    expect(findWeaponBuildGuide('终幕·突触生化枪', 'Coda Synapse')?.id).toBe('build:coda-synapse');
    expect(findWeaponBuildGuide('席芭莉丝', 'Sybaris')?.id).toBe('build:sybaris');
    expect(findWeaponBuildGuide('恶脓双斧', 'Dual Ichor')?.id).toBe('build:dual-ichor');
    expect(findWeaponBuildGuide('赤毒·食人女魔', 'Kuva Ogris')?.id).toBe('build:kuva-ogris');
    expect(findWeaponBuildGuide('信条·量子切割器', 'Tenet Quanta')?.id).toBe('build:tenet-quanta');
    expect(findWeaponBuildGuide('大力士', 'Thalys')?.id).toBe('build:thalys');
    expect(findWeaponBuildGuide('制胜者', 'Vinquibus')?.id).toBe('build:vinquibus');
    expect(findWeaponBuildGuide('绘墨', 'Enkaus')?.id).toBe('build:enkaus');

    // Verify Torid showcases Viral+Heat (A), Blast+Blight (B), and Corrosive+Cold (C)
    const torid = findWeaponBuildGuide('托里德', 'Torid')!;
    const toridCfgs = buildWeaponArsenalLoadouts(torid);
    expect(toridCfgs).toHaveLength(3);
    expect(toridCfgs[0].elementBadge).toContain('病毒 + 火');
    expect(toridCfgs[1].elementBadge).toContain('爆炸');
    expect(toridCfgs[2].elementBadge).toContain('腐蚀 + 冰');
    expect(toridCfgs[2].arcane).toContain('主要·霜冻');

    // Verify fodder safe-sell inferred weapon gets 1 concise 0-Forma leveling card instead of heavy builds
    const fodderGuide = {
      ...torid,
      id: 'inferred:stug',
      english: 'Stug',
      nameZh: '史特克',
      isInferred: true,
    };
    const fodderCfgs = buildWeaponArsenalLoadouts(fodderGuide);
    expect(fodderCfgs).toHaveLength(1);
    expect(fodderCfgs[0].elementBadge).toContain('水满可卖');

    for (const wf of WARFRAME_BUILDS) {
      const cfgs = buildWarframeArsenalLoadouts(wf);
      expect(cfgs.length, `warframe ${wf.id} should have >=2 configs`).toBeGreaterThanOrEqual(2);
      expect(cfgs[0].slot).toBe('A');
      expect(cfgs[1].slot).toBe('B');
      for (const cfg of cfgs) {
        expect(cfg.mods.length).toBeGreaterThanOrEqual(2);
        expect(cfg.arcanes[0].length).toBeGreaterThan(0);
        expect(cfg.stats).toHaveLength(4);
      }
    }

    const saryn = findWarframeBuild('毒妈')!;
    expect(buildWarframeArsenalLoadouts(saryn)).toHaveLength(3);
  });
});
