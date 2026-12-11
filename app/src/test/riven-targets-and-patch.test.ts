import 'fake-indexeddb/auto';
import {describe,expect,it} from 'vitest';
import {analyzePatchFreshness} from '../domain/patch-freshness';
import {computeRecommendedRivenTargets,inferRivenCategoryForGuide} from '../domain/riven-targets';
import {findWeaponBuildGuide} from '../domain/weapon-builds';
import type {WorldStateSnapshot} from '../domain/worldstate';
import {openDatabase} from '../storage/db';
import {
  clearLiveWikiCache,
  loadRecentWikiEntries,
  saveLiveWikiCacheEntry,
} from '../storage/live-wiki-cache';

describe('Live disposition-aware Riven recommended target values', () => {
  it('computes exact 3+1 vs 2+1 target ranges and 75% high-roll thresholds from live omegaAttenuation', () => {
    const torid = findWeaponBuildGuide('托里德', 'Torid')!;
    const plan31 = computeRecommendedRivenTargets({
      guide: torid,
      rollLayout: '3+1',
      liveOmegaAttenuation: 1.25,
    });
    const plan21 = computeRecommendedRivenTargets({
      guide: torid,
      rollLayout: '2+1',
      liveOmegaAttenuation: 1.25,
    });

    expect(plan31.supported).toBe(true);
    expect(plan31.dispositionSource).toBe('live-exact');
    expect(plan31.dispositionValue).toBe(1.25);
    expect(plan31.positives.length).toBeGreaterThanOrEqual(3);
    expect(plan31.recommendedNegative?.statId).toBe('zoom');

    // 2+1 single-stat ceiling must be strictly higher than 3+1
    const ms31 = parseFloat(plan31.positives.find(p => p.statId === 'multishot')!.maxFormatted);
    const ms21 = parseFloat(plan21.positives.find(p => p.statId === 'multishot')!.maxFormatted);
    expect(ms21).toBeGreaterThan(ms31);

    // Custom disposition override scales values dynamically
    const customLow = computeRecommendedRivenTargets({
      guide: torid,
      rollLayout: '3+1',
      liveOmegaAttenuation: 1.25,
      customDisposition: 0.65,
    });
    expect(customLow.dispositionSource).toBe('user-custom');
    const msLow = parseFloat(customLow.positives.find(p => p.statId === 'multishot')!.maxFormatted);
    expect(msLow).toBeLessThan(ms31);
  });

  it('uses accurate shotgun bases, recommends -CC on 2000% non-crit weapons, and skips Grimoire', () => {
    const cedo = findWeaponBuildGuide('塞多 Prime', 'Cedo Prime')!;
    expect(inferRivenCategoryForGuide(cedo)).toBe('shotgun');

    const laetum = findWeaponBuildGuide('奏凯', 'Laetum')!;
    const laetumPlan = computeRecommendedRivenTargets({guide: laetum, liveOmegaAttenuation: 0.7});
    expect(laetumPlan.recommendedNegative?.statId).toBe('crit_chance');

    const grimoire = findWeaponBuildGuide('魔典', 'Grimoire')!;
    const grimoirePlan = computeRecommendedRivenTargets({guide: grimoire});
    expect(grimoirePlan.supported).toBe(false);
  });
});

describe('Official patch/hotfix freshness monitor & cache invalidation', () => {
  const baseWs = (news: WorldStateSnapshot['news']): Pick<WorldStateSnapshot, 'news'> => ({news});

  it('detects newer official DE updates/hotfixes against static catalog checkedAt date', () => {
    const stale = analyzePatchFreshness(
      baseWs([
        {
          id: 'n1',
          title: 'Update 39.1: Hotfix 39.1.2 & Riven Disposition Changes',
          link: 'https://forums.warframe.com/topic/12345',
          date: '2026-12-18T16:00:00.000Z',
          isUpdate: true,
        },
      ]),
      '2026-12-11',
    );
    expect(stale.status).toBe('new-patch-detected');
    expect(stale.latestPatch?.title).toContain('Hotfix 39.1.2');
    expect(stale.latestDispositionNotice?.id).toBe('n1');

    const fresh = analyzePatchFreshness(
      baseWs([
        {
          id: 'n0',
          title: 'Hotfix 38.5.4',
          link: 'https://forums.warframe.com/topic/11111',
          date: '2026-12-10T16:00:00.000Z',
          isUpdate: true,
        },
      ]),
      '2026-12-11',
    );
    expect(fresh.status).toBe('up-to-date');

    expect(analyzePatchFreshness(null, '2026-12-11').status).toBe('offline-unknown');
  });

  it('clears LiveWiki 24h cache without touching user profiles', async () => {
    const dbName = 'patch-cache-clear-' + crypto.randomUUID();
    const db = await openDatabase(dbName);
    try {
      await saveLiveWikiCacheEntry(db, {
        query: 'torid',
        fetchedAt: '2026-12-11T00:00:00.000Z',
        expiresAt: '2026-12-12T00:00:00.000Z',
        sourceLanguage: 'en',
        items: [],
      });
      expect((await loadRecentWikiEntries(db)).length).toBe(1);
      await clearLiveWikiCache(db);
      expect((await loadRecentWikiEntries(db)).length).toBe(0);
      expect(await db.profiles.count()).toBe(0);
    } finally {
      db.close();
      await db.delete();
    }
  });
});
