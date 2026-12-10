import 'fake-indexeddb/auto';
import {describe,expect,it} from 'vitest';
import {parseCnDropsPayload,searchCnDrops} from '../domain/cn-drops';
import {
  filterArbitrationSlots,
  getArbitrationRange,
  parseArbitrationCsv,
  resolveArbitration,
} from '../domain/arbitration';
import {
  clearCnDropsCache,
  fetchAndCacheCnDrops,
  loadCnDropsCache,
  resetCnDropsMemoryCache,
} from '../storage/cn-drops-cache';
import {fetchAndCacheArbitration,loadArbitrationCache} from '../storage/arbitration-cache';
import {openDatabase} from '../storage/db';

const sampleDropsPayload = {
  meta: {
    source: 'https://www.warframe.com/droptables',
    lastUpdate: '22 October, 2026',
    generatedAt: '2026-12-07T19:06:08.923Z',
    items: 2,
    records: 3,
  },
  items: [
    {
      en: 'Aya',
      zh: '阿耶精华',
      sources: [
        {
          source: 'Cetus Bounty Tier 5',
          sourceZh: '希图斯五阶赏金',
          chance: 25.0,
          rarity: 'Uncommon',
          dropChance: null,
          category: 'Cetus Bounties',
          categoryZh: '希图斯赏金任务',
        },
        {
          source: 'Void/Hepits (Capture)',
          sourceZh: '虚空/赫皮特（捕获）',
          chance: 6.67,
          rarity: 'Rare',
          dropChance: null,
          category: 'Missions',
          categoryZh: '任务',
        },
      ],
    },
    {
      en: 'Zylok Prime Receiver',
      zh: '席尔火枪 Prime 枪机',
      sources: [
        {
          source: 'Axi G14 Relic (Radiant)',
          sourceZh: '后纪 G14 遗物（光辉）',
          chance: 20,
          rarity: 'Uncommon',
          dropChance: null,
          category: 'Relics',
          categoryZh: '遗物',
        },
      ],
    },
  ],
};

describe('P2 On-demand Chinese drop table', () => {
  it('parses, searches bilingually, filters by category, and caches cleanly in IndexedDB', async () => {
    const snap = parseCnDropsPayload(sampleDropsPayload, '2026-12-10T00:00:00.000Z');
    expect(snap.totalItems).toBe(2);
    expect(snap.totalRecords).toBe(3);

    const hits = searchCnDrops(snap, '阿耶精华');
    expect(hits).toHaveLength(1);
    expect(hits[0].sources[0].chance).toBe(25);

    const relicHits = searchCnDrops(snap, '席尔火枪', 'relics');
    expect(relicHits).toHaveLength(1);
    expect(searchCnDrops(snap, '席尔火枪', 'missions')).toHaveLength(0);

    resetCnDropsMemoryCache();
    const db = await openDatabase(`p2-drops-${crypto.randomUUID()}`);
    try {
      const mockFetch: typeof fetch = async () =>
        new Response(JSON.stringify(sampleDropsPayload), {status: 200});
      const res = await fetchAndCacheCnDrops(db, {fetcher: mockFetch});
      expect(res.fromCache).toBe(false);
      expect(res.snapshot.totalItems).toBe(2);

      resetCnDropsMemoryCache();
      const loaded = await loadCnDropsCache(db);
      expect(loaded?.totalRecords).toBe(3);

      await clearCnDropsCache(db);
      expect(await loadCnDropsCache(db)).toBeNull();
    } finally {
      db.close();
    }
  });
});

describe('P2 Arbitration schedule parser, window trimming, and caching', () => {
  it('trims CSV to rolling 30-day window, resolves current/next slots, and filters farm-friendly maps', async () => {
    const nowSec = Math.floor(Date.parse('2026-12-10T12:30:00.000Z') / 1000);
    const curStart = Math.floor(Date.parse('2026-12-10T12:00:00.000Z') / 1000);
    const nextStart = curStart + 3600;
    const oldStart = curStart - 10 * 3600; // >2h in past -> trimmed
    const farFutureStart = curStart + 45 * 86400; // >30d in future -> trimmed

    const csv = [
      `${oldStart},ClanNode0`,
      `${curStart},ClanNode0`,
      `${nextStart},SolNode1`,
      `${farFutureStart},SolNode1`,
    ].join('\n');

    const trimmed = parseArbitrationCsv(csv, {nowMs: nowSec * 1000, trimWindow: true});
    expect(trimmed).toHaveLength(2);
    expect(trimmed[0][0]).toBe(curStart);

    const nodeMeta = {
      ClanNode0: {name: 'Romula (Venus)', type: 'Dark Sector Defense', faction: 'Infested'},
      SolNode1: {name: 'Hydron (Sedna)', type: 'Defense', faction: 'Grineer'},
    };

    const db = await openDatabase(`p2-arbi-${crypto.randomUUID()}`);
    try {
      const mockFetch: typeof fetch = async url => {
        const u = String(url);
        if (u.endsWith('.csv')) return new Response(csv, {status: 200});
        return new Response(JSON.stringify(nodeMeta), {status: 200});
      };
      const {snapshot} = await fetchAndCacheArbitration(db, {
        fetcher: mockFetch,
        now: () => new Date(nowSec * 1000),
      });
      expect(snapshot.entries).toHaveLength(2);

      const resolved = resolveArbitration(snapshot, nowSec * 1000, 2);
      expect(resolved?.current?.nodeName).toBe('Romula (Venus)');
      expect(resolved?.current?.isFarmFriendly).toBe(true);
      expect(resolved?.next?.nodeName).toBe('Hydron (Sedna)');

      const range = getArbitrationRange(snapshot, nowSec * 1000, nowSec * 1000 + 86400_000, nowSec * 1000);
      expect(range).toHaveLength(2);
      expect(filterArbitrationSlots(range, 'farm', 'all')).toHaveLength(1);
      expect(filterArbitrationSlots(range, 'defense', 'grineer')).toHaveLength(1);

      const persisted = await loadArbitrationCache(db);
      expect(persisted?.entries).toHaveLength(2);
    } finally {
      db.close();
    }
  });
});
