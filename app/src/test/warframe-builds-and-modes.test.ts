import {describe,expect,it} from 'vitest';
import {
  GAME_MODES,
  WARFRAME_BUILDS,
  filterGameModes,
  filterWarframeBuilds,
  findSynergisticWarframesForWeapon,
  findWarframeBuild,
  modeLabelToSearchKeyword,
} from '../domain/warframe-builds';
import {findWeaponBuildGuide} from '../domain/weapon-builds';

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
    expect(findWarframeBuild('毒妈')?.english).toBe('Saryn');
    expect(findWarframeBuild('剧毒之触 Prime', 'Saryn Prime')?.english).toBe('Saryn');
    expect(findWarframeBuild('小花')?.english).toBe('Wisp');
    expect(findWarframeBuild('摸尸')?.english).toBe('Nekros');
    expect(findWarframeBuild('加速娃')?.english).toBe('Nova');
    expect(findWarframeBuild('', 'Kullervo')?.nameZh).toBe('库勒沃');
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
});
