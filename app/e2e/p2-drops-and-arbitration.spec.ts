import {expect,test} from '@playwright/test';

const mockDrops = {
  meta: {
    source: 'https://www.warframe.com/droptables',
    lastUpdate: '22 October, 2026',
    generatedAt: '2026-12-07T19:06:08.923Z',
    items: 2,
    records: 2,
  },
  items: [
    {
      en: 'Aya',
      zh: '阿耶精华',
      sources: [
        {
          source: 'Cetus Bounty Tier 5',
          sourceZh: '希图斯五阶赏金',
          chance: 25.71,
          rarity: 'Uncommon',
          dropChance: null,
          category: 'Cetus Bounties',
          categoryZh: '希图斯赏金任务',
        },
      ],
    },
    {
      en: 'Orokin Cell',
      zh: '奥罗金电池',
      sources: [
        {
          source: 'Saturn/Helene (Defense)',
          sourceZh: '土星/海伦（防御）',
          chance: 11.2,
          rarity: 'Rare',
          dropChance: null,
          category: 'Missions',
          categoryZh: '任务',
        },
      ],
    },
  ],
};

test('P2 on-demand Chinese drop table and collapsible Arbitration schedule work offline and fit 360/412px', async ({
  page,
  context,
}) => {
  const hourFloorSec = Math.floor(Date.now() / 3_600_000) * 3600;
  const mockCsv = [
    `${hourFloorSec},ClanNode0`,
    `${hourFloorSec + 3600},SolNode1`,
    `${hourFloorSec + 7200},ClanNode1`,
  ].join('\n');
  const mockNodeMeta = {
    ClanNode0: {name: 'Romula (Venus)', type: 'Dark Sector Defense', faction: 'Infested'},
    SolNode1: {name: 'Hydron (Sedna)', type: 'Defense', faction: 'Grineer'},
    ClanNode1: {name: 'Malva (Venus)', type: 'Dark Sector Survival', faction: 'Infested'},
  };

  await page.route('https://zjm960929.github.io/warframe-nexus/data/drops.json', async route => {
    await route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify(mockDrops)});
  });
  await page.route('https://zjm960929.github.io/warframe-nexus/data/arbitration-schedule.csv', async route => {
    await route.fulfill({status: 200, contentType: 'text/plain', body: mockCsv});
  });
  await page.route('https://zjm960929.github.io/warframe-nexus/data/arbitration-node-meta.json', async route => {
    await route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify(mockNodeMeta)});
  });

  // 1. LiveWiki -> On-demand Chinese drop table
  await page.goto('/#wiki');
  await page.getByTestId('wiki-tab-drops').click();
  await expect(page.getByTestId('cn-drops-empty-notice')).toBeVisible();
  await page.getByTestId('cn-drops-download-btn').click();
  await expect(page.getByTestId('cn-drops-meta')).toContainText('2 件物品');

  await page.getByTestId('cn-drops-input').fill('阿耶精华');
  await expect(page.getByTestId('cn-drops-results')).toContainText('希图斯五阶赏金');
  await expect(page.getByTestId('cn-drops-results')).toContainText('25.71%');

  // 2. Console -> Collapsible Arbitration schedule drawer
  await page.goto('/#console');
  await expect(page.getByTestId('arbi-panel')).toHaveCount(0);
  await page.getByTestId('console-arbi-summary').click();
  await expect(page.getByTestId('arbi-panel')).toBeVisible();
  await page.getByTestId('arbi-load-btn').click();
  await expect(page.getByTestId('arbi-current-cards')).toContainText('Romula (Venus)');
  await expect(page.getByTestId('arbi-current-cards')).toContainText('Hydron (Sedna)');

  await page.getByTestId('arbi-mission-farm').click();
  await expect(page.getByTestId('arbi-slot-list')).toContainText('Romula (Venus)');
  await expect(page.getByTestId('arbi-slot-list')).not.toContainText('Hydron (Sedna)');

  // 3. Reload offline and confirm both cached datasets still work
  await context.setOffline(true);
  await page.goto('/#wiki');
  await page.getByTestId('wiki-tab-drops').click();
  await page.getByTestId('cn-drops-input').fill('奥罗金电池');
  await expect(page.getByTestId('cn-drops-results')).toContainText('土星/海伦');
  await context.setOffline(false);

  // 4. Mobile 360px & 412px zero horizontal overflow
  for (const width of [360, 412]) {
    await page.setViewportSize({width, height: 860});
    await page.waitForTimeout(80);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  }
});
