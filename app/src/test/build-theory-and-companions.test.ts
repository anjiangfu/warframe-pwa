import {describe,expect,it} from 'vitest';
import {
  BUILD_THEORY_PLAYBOOK,
  COMPANION_VEHICLE_ENTRIES,
  analyzeWarframeProfiles,
  analyzeWeaponBuildProfile,
  filterCompanionVehicles,
  generateWarframeTutorialBuild,
  generateWeaponTutorialBuild,
} from '../domain/build-theory';
import {findWarframeBuild} from '../domain/warframe-builds';
import {findWeaponBuildGuide} from '../domain/weapon-builds';

describe('Companion 2.0, Archwing, Necramech catalog & Build Theory Workshop', () => {
  it('covers all companion, sentinel, companion weapon, archwing, and necramech categories cleanly', () => {
    expect(COMPANION_VEHICLE_ENTRIES.length).toBeGreaterThanOrEqual(12);
    for (const cat of ['sentinel', 'beast', 'companion-weapon', 'archwing', 'necramech'] as const) {
      expect(filterCompanionVehicles('', cat).length).toBeGreaterThanOrEqual(2);
    }
    for (const entry of COMPANION_VEHICLE_ENTRIES) {
      expect(entry.coreMods.length).toBeGreaterThanOrEqual(3);
      expect(entry.sourceUrl).toMatch(/^https:\/\/wiki\.warframe\.com\/w\//);
    }

    expect(filterCompanionVehicles('鹦鹉螺').map(e => e.id)).toContain('comp:nautilus-prime');
    expect(filterCompanionVehicles('鞘翅', 'archwing').map(e => e.id)).toContain('veh:itzal');
    expect(filterCompanionVehicles('玛索隆', 'necramech').map(e => e.id)).toContain('veh:mausolon');
  });

  it('analyzes weapon daily/endgame/element/dedicated-pair verdicts and Warframe profile splits', () => {
    const sobek = findWeaponBuildGuide('赤毒·鳄神', 'Kuva Sobek')!;
    const sobekProfile = analyzeWeaponBuildProfile(sobek);
    expect(sobekProfile.needsDedicatedFrame).toBe(true);
    expect(sobekProfile.dedicatedPairVerdict).toContain('毒妈');

    const torid = findWeaponBuildGuide('托里德', 'Torid')!;
    const toridProfile = analyzeWeaponBuildProfile(torid);
    expect(toridProfile.needsDedicatedFrame).toBe(false);
    expect(toridProfile.elementChoice).toContain('腐蚀');

    const saryn = findWarframeBuild('毒妈')!;
    const sarynSplit = analyzeWarframeProfiles(saryn);
    expect(sarynSplit.dailyConfig).toContain('孢子');
    expect(sarynSplit.platformConfig).toContain('毒液剂量');
    expect(sarynSplit.dedicatedSlotAdvice).toContain('配置 A');
  });

  it('generates tailored educational weapon and Warframe builds from player-selected traits', () => {
    // High-status Steel Path rifle WITH armor strip / 2 green shards -> recommends Corrosive + Cold
    const corrCold = generateWeaponTutorialBuild({
      weaponType: 'rifle',
      highCrit: true,
      highStatus: true,
      hasSlash: false,
      hasInnateElement: false,
      hasAoeOrBeam: true,
      scenario: 'steel-path',
      hasArmorStrip: true,
    });
    expect(corrCold.title).toContain('腐蚀 + 冰');
    expect(corrCold.arcaneAdvice).toContain('主要·霜冻');
    expect(corrCold.steps.length).toBeGreaterThanOrEqual(4);

    // High-status light melee -> recommends Electricity Melee Influence
    const meleeInf = generateWeaponTutorialBuild({
      weaponType: 'melee-light',
      highCrit: true,
      highStatus: true,
      hasSlash: true,
      hasInnateElement: false,
      hasAoeOrBeam: false,
      scenario: 'steel-path',
      hasArmorStrip: false,
    });
    expect(meleeInf.title).toContain('近战影响');
    expect(meleeInf.arcaneAdvice).toContain('近战·影响');

    // Boss scenario -> recommends pure Radiation and keeping base damage mod
    const bossShotgun = generateWeaponTutorialBuild({
      weaponType: 'shotgun',
      highCrit: true,
      highStatus: false,
      hasSlash: false,
      hasInnateElement: false,
      hasAoeOrBeam: false,
      scenario: 'boss',
      hasArmorStrip: false,
    });
    expect(bossShotgun.title).toContain('辐射');
    expect(bossShotgun.steps.map(s => s.modZh).join(' ')).toContain('抵近射击 Prime');

    // Warframe workshop: gun platform + shield-gating
    const wfGun = generateWarframeTutorialBuild({
      goal: 'gun-platform',
      defense: 'shield-gate',
    });
    expect(wfGun.title).toContain('枪架');
    expect(wfGun.survivalPlan).toContain('护盾保险');
    expect(wfGun.dedicatedConfigAdvice).toContain('赤毒鳄神');

    expect(BUILD_THEORY_PLAYBOOK.length).toBe(4);
  });
});
