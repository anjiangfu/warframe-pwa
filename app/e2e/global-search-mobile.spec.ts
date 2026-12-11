import {expect,test} from '@playwright/test';

test('Ctrl+K modern global search, legacy route redirects, cache cleanup, and mobile zero overflow', async ({
  page,
}) => {
  // Legacy #tree route smoothly redirects to modern #builds hub
  await page.goto('/#tree');
  await expect(page.getByTestId('builds-hub-page')).toBeVisible();

  // Open via Ctrl+K and jump directly to a Warframe build card
  await page.keyboard.press('Control+k');
  await expect(page.getByTestId('global-search-modal')).toBeVisible();
  await page.getByTestId('global-search-input').fill('毒妈');
  await page.getByTestId('search-hit:wf:wf:saryn').click();
  await expect(page.getByTestId('warframe-build-card:wf:saryn')).toBeVisible();

  // Create a local profile on #profile and test dirty form protection + cache cleanup button
  await page.getByTestId('nav-profile').click();
  await page.getByRole('button', {name: '快速创建个人档案'}).click();
  await expect(page.getByTestId('clear-online-caches-btn')).toBeVisible();

  // Dirty form protection blocks global search navigation and preserves unsaved input
  const nameInput = page.getByLabel('档案名称', {exact: true});
  const originalName = await nameInput.inputValue();
  await nameInput.fill('未保存测试名称');
  await page.getByTestId('global-search-trigger').click();
  await page.getByTestId('global-search-input').fill('毒妈');
  await page.getByTestId('search-hit:wf:wf:saryn').click();
  await expect(page.getByRole('alert')).toContainText('未保存');
  await expect(nameInput).toHaveValue('未保存测试名称');

  // Restore form value and test online cache cleanup without deleting profile
  await nameInput.fill(originalName);
  await page.getByTestId('clear-online-caches-btn').click();
  await expect(page.getByTestId('cache-clear-status')).toContainText('已清理百科');
  await expect(nameInput).toHaveValue(originalName);

  // Legacy #relics route smoothly redirects to #wiki
  await page.goto('/#relics');
  await expect(page.getByTestId('live-wiki-input')).toBeVisible();

  // Verify zero horizontal overflow on 360px and 412px mobile viewports across all 4 primary routes & search modal
  for (const width of [360, 412]) {
    await page.setViewportSize({width, height: 860});
    for (const hash of ['#console', '#wiki', '#builds', '#profile']) {
      await page.goto('/' + hash);
      await page.waitForTimeout(150);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(overflow, `viewport ${width}px on ${hash} should not overflow horizontally`).toBe(false);
    }

    await page.getByTestId('global-search-trigger').click();
    await expect(page.getByTestId('global-search-modal')).toBeVisible();
    await page.getByTestId('global-search-input').fill('托里德');
    const modalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(modalOverflow, `viewport ${width}px with global search open`).toBe(false);
    await page.keyboard.press('Escape');
  }
});
