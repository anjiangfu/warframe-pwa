import 'fake-indexeddb/auto';
import {describe,expect,it} from 'vitest';
import {
  buildWarframeMarketRivenUrl,
  evaluateRivenRoll,
  findRivenMarketByWeapon,
  parseWeeklyRivensText,
} from '../domain/riven-evaluator';
import {
  computeRivenStatRange,
  evaluateObservedStatRoll,
  resolveDispositionMultiplier,
} from '../domain/riven-ranges';
import {evaluateWeaponKeep,getKeepReferenceRows} from '../domain/weapon-keep';
import {
  VISION_PRESETS,
  callVisionRivenApi,
  isSafeApiEndpoint,
  parseVisionRivenResponse,
} from '../domain/riven-vision';
import {
  findRivenWeapon,
  resolveChineseWeaponToEnglish,
  searchRivenWeapons,
} from '../domain/riven-weapons';
import {openDatabase} from '../storage/db';
import {fetchAndCacheRivenMarket,loadRivenMarketCache} from '../storage/riven-market-cache';

const sampleDeJsLiteral = `[
  {
    itemType: 'Rifle Riven Mod',
    compatibility: 'TORID',
    rerolled: false,
    avg: 520.5,
    stddev: 120,
    min: 350,
    max: 900,
    pop: 14.2,
    median: 500
  },
  {
    itemType: 'Rifle Riven Mod',
    compatibility: 'TORID',
    rerolled: true,
    avg: 890,
    stddev: 400,
    min: 400,
    max: 2500,
    pop: 25.8,
    median: 750
  },
  {
    itemType: 'Melee Riven Mod',
    compatibility: 'Nami\\'s Edge',
    rerolled: false,
    avg: 40,
    stddev: 10,
    min: 20,
    max: 60,
    pop: 0.4,
    median: 35
  }
]`;

describe('Riven evaluator & DE weekly market parser', () => {
  it('safely parses DE non-strict single-quote JSON and evaluates S-tier vs fatal-negative rolls', () => {
    const snap = parseWeeklyRivensText(sampleDeJsLiteral, '2026-12-08T13:00:00.000Z');
    expect(snap.totalWeapons).toBe(2);
    expect(snap.weapons["nami's edge"]?.unrolled?.median).toBe(35);

    const toridMarket = findRivenMarketByWeapon(snap, 'Torid');
    expect(toridMarket?.unrolled?.median).toBe(500);
    expect(toridMarket?.rolled?.median).toBe(750);

    const godRoll = evaluateRivenRoll({
      weaponName: 'Torid',
      weaponKind: 'gun',
      positiveIds: ['multishot', 'crit_chance', 'crit_damage'],
      negativeId: 'zoom',
      disposition: 4,
      market: toridMarket,
    });
    expect(godRoll.grade).toBe('S');
    expect(godRoll.marketNote).toContain('500');
    expect(godRoll.wmUrl).toContain('weapon_url_name=torid');
    expect(godRoll.wmUrl).toContain('positive_stats=multishot%2Ccritical_chance%2Ccritical_damage');
    expect(godRoll.wmUrl).toContain('negative_stats=zoom');

    const ruinedRoll = evaluateRivenRoll({
      weaponName: 'Torid',
      weaponKind: 'gun',
      positiveIds: ['crit_chance', 'crit_damage'],
      negativeId: 'multishot',
      disposition: 4,
      market: toridMarket,
    });
    expect(ruinedRoll.grade).toBe('C');
    expect(ruinedRoll.negativeNote).toContain('毁卡');

    expect(buildWarframeMarketRivenUrl('Burston Prime', ['multishot'])).toContain('weapon_url_name=burston');
  });

  it('fetches and caches DE weekly riven market in IndexedDB meta without touching profiles', async () => {
    const dbName = 'riven-cache-test-' + crypto.randomUUID();
    const db = await openDatabase(dbName);
    let calls = 0;
    const mockFetch: typeof fetch = async () => {
      calls += 1;
      return new Response(sampleDeJsLiteral, {status: 200});
    };
    try {
      const first = await fetchAndCacheRivenMarket(db, {fetcher: mockFetch});
      expect(first.fromCache).toBe(false);
      expect(first.snapshot.totalWeapons).toBe(2);

      const second = await fetchAndCacheRivenMarket(db, {fetcher: mockFetch});
      expect(second.fromCache).toBe(true);
      expect(calls).toBe(1);

      const reloaded = await loadRivenMarketCache(db);
      expect(reloaded?.totalWeapons).toBe(2);
      expect(await db.profiles.count()).toBe(0);
    } finally {
      db.close();
      await db.delete();
    }
  });
});

describe('Weapon keep/sell anti-regret evaluator', () => {
  it('flags crafting ingredients, quest rares, incarnons, variants, and sellable base weapons accurately', () => {
    const brokenWar = evaluateWeaponKeep('断骨剑', 'Broken War');
    expect(brokenWar.verdict).toBe('keep-critical');
    expect(brokenWar.reasons.some(r => r.includes('战争之剑'))).toBe(true);

    const latron = evaluateWeaponKeep('拉特昂', 'Latron');
    expect(latron.verdict).toBe('keep-critical');
    expect(latron.reasons.some(r => r.includes('提伯隆'))).toBe(true);

    const torid = evaluateWeaponKeep('托里德', 'Torid');
    expect(torid.verdict).toBe('keep-incarnon');

    const burstonPrime = evaluateWeaponKeep('伯斯顿 Prime', 'Burston Prime', {isPrime: true});
    expect(burstonPrime.verdict).toBe('keep-incarnon');

    const randomPrime = evaluateWeaponKeep('Accels Prime', 'Accels Prime', {isPrime: true});
    expect(randomPrime.verdict).toBe('keep-variant');

    const stug = evaluateWeaponKeep('Stug', 'Stug');
    expect(stug.verdict).toBe('sellable-after-max');

    expect(getKeepReferenceRows('断骨剑', 'ingredients').length).toBeGreaterThan(0);
    expect(getKeepReferenceRows('托里德', 'incarnons').length).toBeGreaterThan(0);
  });
});

describe('Riven vision OCR parser & API adapter', () => {
  it('parses fenced JSON, strips invalid/duplicate stat IDs, and validates endpoints', () => {
    const raw = '```json\n{"weaponEnglish":"Dual Toxocyst","weaponZh":"毒囊双枪","weaponKind":"gun","positiveIds":["multishot","crit_damage","fake_stat","crit_chance"],"negativeId":"multishot","rolls":15,"rawLines":["+110% 多重射击"],"notes":"清晰"}\n```';
    const parsed = parseVisionRivenResponse(raw);
    expect(parsed.weaponEnglish).toBe('Dual Toxocyst');
    expect(parsed.positiveIds).toEqual(['multishot', 'crit_damage', 'crit_chance']);
    // Duplicate negative matching a positive is safely cleared
    expect(parsed.negativeId).toBeNull();
    expect(parsed.rolls).toBe(15);

    expect(isSafeApiEndpoint('https://api.siliconflow.cn/v1')).toBe(true);
    expect(isSafeApiEndpoint('http://evil.example.com/v1')).toBe(false);
    expect(isSafeApiEndpoint('javascript:alert(1)')).toBe(false);
  });

  it('calls Gemini and OpenAI-compatible endpoints with credentials: omit and parses responses', async () => {
    const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    let seenCreds: RequestCredentials | undefined;
    let seenAuth = '';

    const mockOpenAiCompat: typeof fetch = async (_url, init) => {
      seenCreds = init?.credentials;
      seenAuth = String((init?.headers as Record<string, string>)?.Authorization ?? '');
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  weaponEnglish: 'Burston',
                  weaponZh: '伯斯顿',
                  weaponKind: 'gun',
                  positiveIds: ['multishot', 'crit_chance'],
                  negativeId: 'zoom',
                  rolls: 4,
                  rawLines: ['+120% 多重射击', '-40% 变焦'],
                }),
              },
            },
          ],
        }),
        {status: 200},
      );
    };

    const res1 = await callVisionRivenApi(
      {
        provider: 'siliconflow',
        apiKey: 'test-sf-key',
        model: VISION_PRESETS.siliconflow.defaultModel,
        baseUrl: VISION_PRESETS.siliconflow.defaultBaseUrl,
      },
      tinyPng,
      {fetcher: mockOpenAiCompat},
    );
    expect(seenCreds).toBe('omit');
    expect(seenAuth).toBe('Bearer test-sf-key');
    expect(res1.weaponEnglish).toBe('Burston');
    expect(res1.negativeId).toBe('zoom');

    let seenGeminiHeader = '';
    const mockGemini: typeof fetch = async (_url, init) => {
      seenGeminiHeader = String((init?.headers as Record<string, string>)?.['x-goog-api-key'] ?? '');
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      weaponEnglish: 'Glaive',
                      weaponZh: '战刃',
                      weaponKind: 'melee',
                      positiveIds: ['crit_chance', 'crit_damage'],
                      negativeId: 'finisher',
                      rolls: 0,
                      rawLines: ['+200% 暴击几率'],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        {status: 200},
      );
    };

    const res2 = await callVisionRivenApi(
      {
        provider: 'gemini',
        apiKey: 'test-gem-key',
        model: VISION_PRESETS.gemini.defaultModel,
        baseUrl: VISION_PRESETS.gemini.defaultBaseUrl,
      },
      tinyPng,
      {fetcher: mockGemini},
    );
    expect(seenGeminiHeader).toBe('test-gem-key');
    expect(res2.weaponKind).toBe('melee');
    expect(res2.negativeId).toBe('finisher');
  });

  it('extracts observed stat values, rank, and auto-resolves Chinese weapon names via official dictionary', () => {
    const parsed = parseVisionRivenResponse(
      JSON.stringify({
        weaponEnglish: '',
        weaponZh: '毒囊双枪',
        weaponKind: 'gun',
        rank: 8,
        positiveIds: ['multishot', 'crit_chance'],
        positiveValues: {multishot: 155.2, crit_chance: 192.4},
        negativeId: 'zoom',
        negativeValue: -48.5,
        rolls: 7,
        rawLines: ['+155.2% 多重射击', '+192.4% 暴击几率', '-48.5% 变焦'],
      }),
    );
    expect(parsed.weaponEnglish).toBe('Dual Toxocyst');
    expect(parsed.rivenCategory).toBe('pistol');
    expect(parsed.rank).toBe(8);
    expect(parsed.positiveValues).toEqual({multishot: 155.2, crit_chance: 192.4});
    expect(parsed.negativeValue).toBe(-48.5);
  });
});

describe('Official bilingual weapon dictionary & Riven theoretical stat ranges', () => {
  it('resolves Chinese and English weapons accurately and bridges DE market / WM URLs', () => {
    const torid = findRivenWeapon('托里德');
    expect(torid?.en).toBe('Torid');
    expect(torid?.type).toBe('rifle');

    const boarHits = searchRivenWeapons('野猪');
    expect(boarHits.some(w => w.en === 'Boar' && w.type === 'shotgun')).toBe(true);
    expect(resolveChineseWeaponToEnglish('螺钉步枪')).toBe('Boltor');

    const wmUrl = buildWarframeMarketRivenUrl('毒囊双枪', ['multishot', 'crit_damage'], 'zoom');
    expect(wmUrl).toContain('weapon_url_name=dual_toxocyst');
  });

  it('computes exact official stat ranges and evaluates positive/negative/recoil roll quality', () => {
    // Rifle, rank 8 (level 9), 3+1, disposition 1.20x:
    // Multishot base 0.01 -> avg = 0.01 * (1.5 * 1.2 * 10) * 1.25 * 0.5 * 9 = 1.0125 (+101.25%), range [91.1%, 111.4%]
    const range = computeRivenStatRange('multishot', {
      category: 'rifle',
      rank: 8,
      buffs: 3,
      curses: 1,
      disposition: 1.2,
      negative: false,
    });
    expect(range.supported).toBe(true);
    expect(range.minDisplay).toBeCloseTo(91.125, 1);
    expect(range.maxDisplay).toBeCloseTo(111.375, 1);

    const highRoll = evaluateObservedStatRoll('multishot', 110.5, {
      category: 'rifle',
      rank: 8,
      buffs: 3,
      curses: 1,
      disposition: 1.2,
      negative: false,
    });
    expect(highRoll.inRange).toBe(true);
    expect(highRoll.qualityGrade).toBe('S+');
    expect(highRoll.qualityPercent).toBeGreaterThanOrEqual(90);

    // Negative zoom: smaller penalty magnitude = higher quality!
    const mildNeg = evaluateObservedStatRoll('zoom', -49.0, {
      category: 'rifle',
      rank: 8,
      buffs: 3,
      curses: 1,
      disposition: 1.2,
      negative: true,
    });
    expect(mildNeg.inRange).toBe(true);
    expect(mildNeg.qualityPercent).toBeGreaterThanOrEqual(80);

    // Out-of-range detection when value cannot fit disposition
    const oor = evaluateObservedStatRoll('multishot', 250, {
      category: 'rifle',
      rank: 8,
      buffs: 3,
      curses: 1,
      disposition: 1.2,
      negative: false,
    });
    expect(oor.inRange).toBe(false);
    expect(oor.qualityGrade).toBe('OOR');

    // Explicit wrong sign must be rejected instead of silently flipped
    const wrongSignPos = evaluateObservedStatRoll('multishot', -100, {
      category: 'rifle',
      rank: 8,
      buffs: 3,
      curses: 1,
      disposition: 1.2,
      negative: false,
    });
    expect(wrongSignPos.inRange).toBe(false);
    expect(wrongSignPos.qualityGrade).toBe('OOR');

    const wrongSignNegRecoil = evaluateObservedStatRoll('recoil', -75, {
      category: 'rifle',
      rank: 8,
      buffs: 3,
      curses: 1,
      disposition: 1.2,
      negative: true,
    });
    expect(wrongSignNegRecoil.inRange).toBe(false);
    expect(wrongSignNegRecoil.qualityGrade).toBe('OOR');

    // Tight display bound rejects values outside [91.1%, 111.4%]
    const slightlyOver = evaluateObservedStatRoll('multishot', 112.5, {
      category: 'rifle',
      rank: 8,
      buffs: 3,
      curses: 1,
      disposition: 1.2,
      negative: false,
    });
    expect(slightlyOver.inRange).toBe(false);
    expect(slightlyOver.qualityGrade).toBe('OOR');

    // Recoil sign: negative curse has positive +recoil%
    const recoilNeg = computeRivenStatRange('recoil', {
      category: 'rifle',
      rank: 8,
      buffs: 3,
      curses: 1,
      disposition: 1.2,
      negative: true,
    });
    expect(recoilNeg.avgDisplay).toBeGreaterThan(0);

    // Exact omegaAttenuation vs star estimate labeling
    expect(resolveDispositionMultiplier(1.25, 4).isEstimated).toBe(false);
    expect(resolveDispositionMultiplier(null, 4).isEstimated).toBe(true);
  });
});
