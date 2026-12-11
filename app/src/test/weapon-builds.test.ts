import {describe,expect,it} from 'vitest';
import {parseLiveItemsPayload} from '../domain/live-wiki';
import {
  ALL_WEAPON_BUILDS,
  buildWeaponGuideForLiveItem,
  filterWeaponBuildGuides,
  findWeaponBuildGuide,
  findWeaponFamilyVariants,
  summarizeVariantAdvice,
} from '../domain/weapon-builds';

describe('Universal weapon builds & multi-variant recommendation engine', () => {
  it('unifies non-Incarnon flagship builds and Incarnon guides with valid Wiki references', () => {
    expect(ALL_WEAPON_BUILDS.length).toBeGreaterThanOrEqual(45);
    const archetypes = new Set(ALL_WEAPON_BUILDS.map(g => g.archetype));
    expect(archetypes.has('prime')).toBe(true);
    expect(archetypes.has('adversary')).toBe(true);
    expect(archetypes.has('incarnon')).toBe(true);
    expect(archetypes.has('special')).toBe(true);

    for (const g of ALL_WEAPON_BUILDS) {
      expect(g.coreMods.length).toBeGreaterThanOrEqual(3);
      expect(g.scenarios.length).toBeGreaterThanOrEqual(1);
      expect(g.variants.length).toBeGreaterThanOrEqual(1);
      expect(g.sourceUrl).toMatch(/^https:\/\/wiki\.warframe\.com\/w\//);
    }
  });

  it('matches non-Incarnon Prime and multi-variant weapon families without false positives', () => {
    const glaive = findWeaponBuildGuide('战刃', 'Glaive');
    expect(glaive?.id).toBe('build:glaive');
    expect(glaive?.recommendedVariant).toContain('Glaive Prime');

    const hek = findWeaponBuildGuide('勇气·海克', 'Vaykor Hek');
    expect(hek?.id).toBe('build:kuva-hek');
    expect(hek?.variants.map(v => v.name).join(' ')).toContain('赤毒·海克');
    expect(hek?.variants.map(v => v.name).join(' ')).toContain('勇气·海克');

    const braton = findWeaponBuildGuide('布莱顿·破坏者', 'Braton Vandal');
    expect(braton?.id).toBe('build:braton');
    expect(braton?.variants[0]?.tier).toBe('prime');

    // Single Furis matches build:furis, whereas dual Afuris Prime and Dex Furis must NOT falsely match single Furis
    expect(findWeaponBuildGuide('盗贼', 'Furis')?.id).toBe('build:furis');
    expect(findWeaponBuildGuide('盗贼双枪 Prime', 'Afuris Prime')).toBeNull();
    expect(findWeaponBuildGuide('Dex 盗贼双枪', 'Dex Furis')).toBeNull();
    expect(findWeaponFamilyVariants('盗贼', 'Furis').every(v => v.english !== 'Dex Furis')).toBe(true);
  });

  it('discovers official family variants sorted Prime > Adversary > Special > Base', () => {
    const latronVars = findWeaponFamilyVariants('拉特昂', 'Latron');
    expect(latronVars[0]?.tier).toBe('prime');
    expect(latronVars.some(v => v.english === 'Latron Wraith' && v.tier === 'special')).toBe(true);
    expect(summarizeVariantAdvice(latronVars)).toContain('多强力版本并存');

    const tiberonVars = findWeaponFamilyVariants('狂鲨', 'Tiberon');
    expect(tiberonVars[0]?.english).toBe('Tiberon Prime');
    expect(summarizeVariantAdvice(tiberonVars)).toContain('存在 P 版');

    // Lex family must NOT pull in Aklex
    const lexVars = findWeaponFamilyVariants('雷克斯', 'Lex');
    expect(lexVars.every(v => !/aklex/i.test(v.english ?? ''))).toBe(true);
  });

  it('filters unified catalog by slot, archetype, scenario, and build keyword', () => {
    const primeMelee = filterWeaponBuildGuides('', 'melee', 'prime');
    expect(primeMelee.map(g => g.english)).toEqual(
      expect.arrayContaining(['Glaive', 'Nikana', 'Guandao', 'Orthos', 'Okina']),
    );

    const advSecondary = filterWeaponBuildGuides('', 'secondary', 'adversary');
    expect(advSecondary.map(g => g.english)).toEqual(
      expect.arrayContaining(['Kuva Nukor', 'Tenet Cycron', 'Tenet Plinx']),
    );

    const primerGuides = filterWeaponBuildGuides('', 'all', 'all', '上毒与工具');
    expect(primerGuides.map(g => g.english)).toEqual(
      expect.arrayContaining(['Epitaph', 'Kuva Nukor', 'Cedo']),
    );
  });

  it('parses WFCD live weapon combat stats and generates stat-driven fallback build with Prime variant advice', () => {
    const items = parseLiveItemsPayload([
      {
        uniqueName: '/Lotus/Weapons/Tenno/Rifle/Tiberon',
        name: '狂鲨',
        category: 'Primary',
        type: 'Rifle',
        criticalChance: 0.26,
        criticalMultiplier: 2.4,
        procChance: 0.2,
        fireRate: 6.0,
        trigger: 'Burst',
        damage: {slash: 22, puncture: 22, impact: 16},
        wikiaUrl: 'https://wiki.warframe.com/w/Tiberon',
        components: [],
      },
      {
        uniqueName: '/Lotus/Weapons/Tenno/Shotgun/Tigris',
        name: '猛虎',
        category: 'Primary',
        type: 'Shotgun',
        criticalChance: 0.1,
        criticalMultiplier: 2.0,
        procChance: 0.28,
        wikiaUrl: 'https://wiki.warframe.com/w/Tigris',
        components: [],
      },
      {
        uniqueName: '/Lotus/Weapons/Archwing/Melee/Centaur',
        name: '半人马',
        category: 'Arch-Melee',
        type: 'Arch-Melee',
        attacks: [{crit_chance: 2, crit_mult: 2.0, status_chance: 1.5}],
        wikiaUrl: 'https://wiki.warframe.com/w/Centaur',
        components: [],
      },
    ]);

    expect(items[0]?.weaponStats?.criticalChance).toBe(26);
    expect(items[0]?.weaponStats?.procChance).toBe(20);
    // attacks[0] values are already percentages (2% must NOT become 200%)
    expect(items[2]?.weaponStats?.criticalChance).toBe(2);
    expect(items[2]?.weaponStats?.procChance).toBe(1.5);

    const tiberonGuide = buildWeaponGuideForLiveItem(items[0]!);
    expect(tiberonGuide?.isInferred).toBe(true);
    expect(tiberonGuide?.recommendedVariant).toContain('Tiberon Prime');
    expect(tiberonGuide?.buildDirection).toContain('双修');
    expect(tiberonGuide?.coreMods.join(' ')).toContain('镀层膛室');

    const tigrisGuide = buildWeaponGuideForLiveItem(items[1]!);
    expect(tigrisGuide?.isInferred).toBe(true);
    expect(tigrisGuide?.recommendedVariant).toContain('Tigris Prime');
    expect(tigrisGuide?.buildDirection).toContain('纯触发');
    expect(tigrisGuide?.coreMods.join(' ')).toContain('镀层地狱');

    const archMeleeGuide = buildWeaponGuideForLiveItem(items[2]!);
    expect(archMeleeGuide?.coreMods.join(' ')).toContain('切割刃');
    expect(archMeleeGuide?.coreMods.join(' ')).not.toContain('急进猛突');
  });
});
