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

const mockTiberon = [
  {
    uniqueName: '/Lotus/Weapons/Tenno/Rifle/Tiberon',
    name: '狂鲨',
    category: 'Primary',
    type: 'Rifle',
    masteryReq: 10,
    disposition: 3,
    omegaAttenuation: 1.0,
    criticalChance: 0.26,
    criticalMultiplier: 2.4,
    procChance: 0.2,
    wikiaUrl: 'https://wiki.warframe.com/w/Tiberon',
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
    const url = decodeURIComponent(route.request().url());
    const payload = url.includes('狂鲨') || url.toLowerCase().includes('tiberon') ? mockTiberon : mockTorid;
    await route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify(payload)});
  });
  await page.route('https://www-static.warframe.com/repos/weeklyRivensPC.json', async route => {
    await route.fulfill({status: 200, contentType: 'text/plain', body: mockDeWeekly});
  });
  await page.route('https://generativelanguage.googleapis.com/v1beta/models/**', async route => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    weaponEnglish: 'Dual Toxocyst',
                    weaponZh: '毒囊双枪',
                    weaponKind: 'gun',
                    rank: 8,
                    positiveIds: ['multishot', 'crit_chance', 'crit_damage'],
                    positiveValues: {multishot: 138.0, crit_chance: 170.0, crit_damage: 102.0},
                    negativeId: 'zoom',
                    negativeValue: -70.0,
                    rolls: 12,
                    rawLines: ['+138.0% 多重射击', '+170.0% 暴击几率', '+102.0% 暴击伤害', '-70.0% 变焦'],
                    notes: '清晰识别 WF助手截图',
                  }),
                },
              ],
            },
          },
        ],
      }),
    });
  });

  await page.goto('/#wiki');
  await page.getByTestId('live-wiki-input').fill('托里德');
  await page.getByTestId('live-wiki-submit').click();

  // Detail card automatically highlights Incarnon keep status, disposition, and verified evolution/build guide
  await expect(page.getByTestId('wiki-weapon-keep-card')).toContainText('有灵化之源');
  await expect(page.getByTestId('live-wiki-detail')).toContainText('4/5 星');
  await expect(page.getByTestId('wiki-incarnon-guide-card')).toBeVisible();
  await expect(page.getByTestId('wiki-incarnon-guide-card')).toContainText('Final Fusillade');
  await expect(page.getByTestId('wiki-incarnon-guide-card')).toContainText('钢铁清图');
  await expect(page.getByTestId('wiki-incarnon-guide-card')).toContainText('镀层膛室');
  await expect(page.getByTestId('weapon-arsenal-panel')).toBeVisible();
  await expect(page.getByTestId('arsenal-element-badge')).toContainText('病毒 + 火');
  await page.getByTestId('arsenal-config-B').click();
  await expect(page.getByTestId('arsenal-element-badge')).toContainText('爆炸');
  await expect(page.getByTestId('arsenal-arcane-slot')).toContainText('主要·枯萎');
  await page.getByTestId('arsenal-config-C').click();
  await expect(page.getByTestId('arsenal-element-badge')).toContainText('腐蚀 + 冰');
  await expect(page.getByTestId('arsenal-arcane-slot')).toContainText('主要·霜冻');
  await page.getByTestId('arsenal-config-A').click();
  await expect(page.getByTestId('weapon-synergy-warframes')).toBeVisible();
  await expect(page.getByTestId('weapon-synergy-warframes')).toContainText('毒妈');
  await expect(page.getByTestId('weapon-build-explanation')).toBeVisible();
  await expect(page.getByTestId('weapon-build-explanation')).toContainText('元素逻辑');
  await expect(page.getByTestId('weapon-riven-targets')).toBeVisible();
  await expect(page.getByTestId('weapon-riven-targets')).toContainText('1.25x');
  await page.getByTestId('riven-target-2p1').click();
  await expect(page.getByTestId('weapon-riven-targets')).toContainText('2正1负');

  // Verify patch/hotfix freshness bar and volatility drawer
  await expect(page.getByTestId('patch-freshness-bar')).toBeVisible();
  await page.getByTestId('patch-details-toggle').click();
  await expect(page.getByTestId('patch-details-drawer')).toContainText('裂罅倾向');

  // Jump straight to Riven evaluator with Torid prefilled (including exact omegaAttenuation 1.25)
  await page.getByTestId('wiki-open-riven-btn').click();
  await expect(page.getByTestId('riven-panel')).toBeVisible();
  await expect(page.getByTestId('riven-weapon-input')).toHaveValue('Torid');
  await expect(page.getByTestId('riven-omega-input')).toHaveValue('1.25');
  await expect(page.getByTestId('riven-ranges-box')).toBeVisible();
  await expect(page.getByTestId('riven-grade')).toContainText('S');

  // Sync DE official weekly market prices
  await page.getByTestId('sync-riven-market-btn').click();
  await expect(page.getByTestId('riven-market-note')).toContainText('520');
  await expect(page.getByTestId('riven-market-note')).toContainText('800');

  // Switch negative to fatal (damage) and verify grade drops to C
  await page.getByTestId('riven-neg-select').selectOption('damage');
  await expect(page.getByTestId('riven-grade')).toContainText('C');
  await expect(page.getByTestId('riven-neg-note')).toContainText('毁卡');

  // Verify Arbi quick link, Gemini connection test, Base URL field, and image upload auto-fill via vision API
  await expect(page.getByTestId('riven-arbi-link')).toHaveAttribute('href', 'https://arbi.wfspeed.run/rivens/');
  await page.getByTestId('riven-config-toggle').click();
  await expect(page.getByTestId('vision-baseurl-input')).toBeVisible();
  await page.getByTestId('vision-apikey-input').fill('demo-gemini-key');
  await page.getByTestId('vision-test-btn').click();
  await expect(page.getByTestId('vision-ping-status')).toContainText('连通成功');
  await page.getByTestId('vision-save-config-btn').click();
  const tinyPngBuffer = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  );
  await page.getByTestId('riven-image-input').setInputFiles({
    name: 'riven-card.png',
    mimeType: 'image/png',
    buffer: tinyPngBuffer,
  });
  await expect(page.getByTestId('riven-vision-result')).toContainText('毒囊双枪');
  await expect(page.getByTestId('riven-vision-result')).toContainText('洗次 12');
  await expect(page.getByTestId('riven-weapon-input')).toHaveValue('Dual Toxocyst');
  await expect(page.getByTestId('riven-omega-input')).toHaveValue('');
  await expect(page.getByTestId('riven-category-select')).toHaveValue('pistol');
  await expect(page.getByTestId('riven-val:multishot')).toHaveValue('138');
  await expect(page.getByTestId('riven-roll-summary')).toBeVisible();
  await expect(page.getByTestId('riven-grade')).toContainText('S');

  // Verify dedicated Builds & Playbook bottom-nav hub (#builds) -> Arsenal Cleanup & Weapon Builds
  await page.getByTestId('nav-builds').click();
  await expect(page.getByTestId('builds-hub-page')).toBeVisible();
  await page.getByTestId('keep-subtab-cleanup').click();
  await page.getByTestId('weapon-keep-input').fill('断骨剑');
  await expect(page.getByTestId('weapon-keep-verdict')).toContainText('切勿误卖');
  await expect(page.getByTestId('weapon-keep-verdict')).toContainText('战争之剑');

  await page.getByTestId('weapon-keep-input').fill('Stug');
  await expect(page.getByTestId('weapon-keep-verdict')).toContainText('水满 30 级后可安心卖');

  // Switch to Universal Weapon Builds & Variants sub-tab and verify Prime, Adversary, and Incarnon filters
  await page.getByTestId('keep-subtab-incarnon').click();
  await expect(page.getByTestId('incarnon-guide-browser')).toBeVisible();
  await page.getByTestId('weapon-archetype-prime').click();
  await page.getByTestId('incarnon-slot-melee').click();
  await expect(page.getByTestId('weapon-build-card:build:glaive')).toBeVisible();
  await expect(page.getByTestId('weapon-build-card:build:glaive')).toContainText('Glaive Prime');

  // Clicking "查材料与掉落" on a weapon build card jumps to #wiki with Chinese name (not English)
  await page.getByTestId('weapon-build-card:build:glaive').getByTestId('weapon-lookup-drops-btn').click();
  await expect(page.getByTestId('live-wiki-input')).toHaveValue('战刃 Prime');
  await page.getByTestId('nav-builds').click();
  await page.getByTestId('builds-tab-weapons').click();
  await page.getByTestId('keep-subtab-incarnon').click();

  await page.getByTestId('weapon-archetype-adversary').click();
  await page.getByTestId('incarnon-slot-secondary').click();
  await expect(page.getByTestId('weapon-build-card:build:kuva-nukor')).toBeVisible();
  await expect(page.getByTestId('weapon-build-card:build:kuva-nukor')).toContainText('磁力');

  await page.getByTestId('weapon-archetype-all').click();
  await page.getByTestId('incarnon-slot-melee').click();
  await page.getByTestId('incarnon-scenario-重击与辅助').click();
  await expect(page.getByTestId('incarnon-guide-card:incarnon:magistar')).toBeVisible();
  await expect(page.getByTestId('incarnon-guide-card:incarnon:ceramic-dagger')).toBeVisible();

  // Verify non-curated weapon in LiveWiki automatically displays Prime variant recommendation & stat-inferred build
  await page.getByTestId('nav-wiki').click();
  await page.getByTestId('wiki-tab-items').click();
  await page.getByTestId('live-wiki-input').fill('狂鲨');
  await page.getByTestId('live-wiki-submit').click();
  await expect(page.getByTestId('live-wiki-detail')).toContainText('26%');
  await expect(page.getByTestId('wiki-incarnon-guide-card')).toContainText('Tiberon Prime');
  await expect(page.getByTestId('wiki-incarnon-guide-card')).toContainText('面板自动推演');

  // Verify Warframe builds, gun/melee platforms, and Game Modes tabs inside #builds + cross-jumps
  await page.getByTestId('nav-builds').click();
  await page.getByTestId('builds-tab-warframes').click();
  await expect(page.getByTestId('warframe-modes-panel')).toBeVisible();
  await page.getByTestId('wf-role-刀架').click();
  await expect(page.getByTestId('warframe-build-card:wf:kullervo')).toBeVisible();
  await expect(page.getByTestId('warframe-build-card:wf:kullervo')).toContainText('和谐');

  await page.getByTestId('builds-tab-modes').click();
  await page.getByTestId('mode-tier-终局周常').click();
  await expect(page.getByTestId('game-mode-card:mode:archimedea')).toBeVisible();
  await page.getByTestId('mode-wf-jump:mode:archimedea:Dante').click();
  await expect(page.getByTestId('warframe-build-card:wf:dante')).toBeVisible();
  await page.getByTestId('warframe-build-card:wf:dante').getByTestId('wf-config-B').click();
  await expect(page.getByTestId('warframe-build-card:wf:dante')).toContainText('翻滚防护');

  // Verify Companions / Archwing / Necramech tab inside #builds
  await page.getByTestId('builds-tab-companions').click();
  await expect(page.getByTestId('companion-vehicle-panel')).toBeVisible();
  await page.getByTestId('comp-cat-necramech').click();
  await expect(page.getByTestId('companion-card:veh:voidrig')).toBeVisible();
  await expect(page.getByTestId('companion-card:veh:mausolon')).toBeVisible();

  // Verify interactive Build Theory Workshop tab inside #builds
  await page.getByTestId('builds-tab-workshop').click();
  await expect(page.getByTestId('build-workshop-panel')).toBeVisible();
  await page.getByTestId('ws-toggle-strip').click();
  await expect(page.getByTestId('workshop-weapon-result')).toContainText('腐蚀 + 冰');
  await page.getByTestId('workshop-tab-warframe').click();
  await expect(page.getByTestId('workshop-warframe-result')).toContainText('枪架');
  await page.getByTestId('workshop-tab-playbook').click();
  await expect(page.getByTestId('workshop-playbook-view')).toContainText('独立乘区铁律');

  // Verify mobile 360px and 412px zero horizontal overflow across #wiki, #builds, and #profile
  for (const width of [360, 412]) {
    await page.setViewportSize({width, height: 860});
    await page.getByTestId('nav-wiki').click();
    await page.getByTestId('wiki-tab-riven').click();
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    await page.getByTestId('nav-builds').click();
    await page.getByTestId('builds-tab-weapons').click();
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    await page.getByTestId('builds-tab-warframes').click();
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    await page.getByTestId('builds-tab-companions').click();
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    await page.getByTestId('builds-tab-workshop').click();
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  }
});
