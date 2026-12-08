import {expect,test} from '@playwright/test';

const mockTorid = [
  {
    uniqueName: '/Lotus/Weapons/ClanTech/Bio/BioWeapon',
    name: '托里德',
    category: 'Primary',
    type: 'Launcher',
    masteryReq: 4,
    disposition: 4,
    omegaAttenuation: 1.25,
    wikiaUrl: 'https://wiki.warframe.com/w/Torid',
    components: [],
  },
];

const mockDeWeekly = `[
  {
    itemType: 'Rifle Riven Mod',
    compatibility: 'TORID',
    rerolled: false,
    avg: 540,
    stddev: 90,
    min: 400,
    max: 780,
    pop: 18.4,
    median: 520
  },
  {
    itemType: 'Rifle Riven Mod',
    compatibility: 'TORID',
    rerolled: true,
    avg: 920,
    stddev: 320,
    min: 450,
    max: 2400,
    pop: 29.1,
    median: 800
  }
]`;

test('Riven evaluator and weapon keep/sell checker integrate with live wiki and fit 360/412px mobile', async ({
  page,
}) => {
  await page.route('https://api.warframestat.us/items/search/*', async route => {
    await route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify(mockTorid)});
  });
  await page.route('https://www-static.warframe.com/repos/weeklyRivensPC.json', async route => {
    await route.fulfill({status: 200, contentType: 'text/plain', body: mockDeWeekly});
  });

  await page.goto('/#wiki');
  await page.getByTestId('live-wiki-input').fill('托里德');
  await page.getByTestId('live-wiki-submit').click();

  // Detail card automatically highlights Incarnon keep status & disposition
  await expect(page.getByTestId('wiki-weapon-keep-card')).toContainText('有灵化之源');
  await expect(page.getByTestId('live-wiki-detail')).toContainText('4/5 星');

  // Jump straight to Riven evaluator with Torid prefilled
  await page.getByTestId('wiki-open-riven-btn').click();
  await expect(page.getByTestId('riven-panel')).toBeVisible();
  await expect(page.getByTestId('riven-weapon-input')).toHaveValue('Torid');
  await expect(page.getByTestId('riven-grade')).toContainText('S');

  // Sync DE official weekly market prices
  await page.getByTestId('sync-riven-market-btn').click();
  await expect(page.getByTestId('riven-market-note')).toContainText('520');
  await expect(page.getByTestId('riven-market-note')).toContainText('800');

  // Switch negative to fatal (damage) and verify grade drops to C
  await page.getByTestId('riven-neg-select').selectOption('damage');
  await expect(page.getByTestId('riven-grade')).toContainText('C');
  await expect(page.getByTestId('riven-neg-note')).toContainText('毁卡');

  // Verify Arsenal Cleanup / Weapon Keep tab
  await page.getByTestId('wiki-tab-keep').click();
  await page.getByTestId('weapon-keep-input').fill('断骨剑');
  await expect(page.getByTestId('weapon-keep-verdict')).toContainText('切勿误卖');
  await expect(page.getByTestId('weapon-keep-verdict')).toContainText('战争之剑');

  await page.getByTestId('weapon-keep-input').fill('Stug');
  await expect(page.getByTestId('weapon-keep-verdict')).toContainText('水满 30 级后可安心卖');

  // Verify mobile 360px and 412px zero horizontal overflow on both new tabs
  for (const width of [360, 412]) {
    await page.setViewportSize({width, height: 860});
    await page.getByTestId('wiki-tab-riven').click();
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    await page.getByTestId('wiki-tab-keep').click();
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  }
});
