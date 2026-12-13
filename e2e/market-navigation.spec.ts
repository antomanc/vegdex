import { expect, test } from './fixtures';

test('header language switch preserves the active search and saved recipes', async ({ page }) => {
  await page.goto('/?q=lentil');
  await expect(page.getByTestId('result-count')).toHaveText('1 recipe');
  await page.getByRole('button', { name: 'Save Red Lentil Soup', exact: true }).click();
  await page.locator('header').getByRole('link', { name: 'Switch to Italiano', exact: true }).click();
  await expect(page).toHaveURL('/it/?q=lentil');
  await expect(page.getByRole('searchbox')).toHaveValue('lentil');
  await expect(page.getByRole('button', { name: 'Salvate · 1', exact: true })).toBeVisible();
  await expect(page.getByTestId('result-count')).toHaveText('1 ricetta');
  await page.locator('header').getByRole('link', { name: 'Cambia lingua: English', exact: true }).click();
  await expect(page).toHaveURL('/?q=lentil');
});

test('the docked Back to top button returns to the header without changing the results', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByTestId('recipe-card')).toHaveCount(6);
  const back = page.getByRole('button', { name: 'Back to top', exact: true });
  await expect(back).toHaveCount(0);
  await page.evaluate(() => window.scrollTo(0, 850));
  await expect(back).toBeVisible();
  // One way back, on the same line as Pick for me.
  const pick = page.getByRole('button', { name: 'Pick for me', exact: true });
  const [a, b] = [await back.boundingBox(), await pick.boundingBox()];
  expect(a!.y).toBe(b!.y);
  expect(a!.height).toBe(b!.height);
  await back.click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expect(page.getByRole('button', { name: 'vegdex, all recipes', exact: true })).toBeFocused();
  await expect(page.getByTestId('recipe-card')).toHaveCount(6);
});

test('the dock keeps Back to top, the shopping list and Pick for me on a phone screen', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Save Red Lentil Soup', exact: true }).click();
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/');
    await expect(page.getByTestId('recipe-card')).toHaveCount(6);
    await page.evaluate(() => window.scrollTo(0, 850));
    const keys = [
      page.getByRole('button', { name: 'Back to top', exact: true }),
      page.getByRole('button', { name: 'Shopping list', exact: true }),
      page.getByRole('button', { name: 'Pick for me', exact: true })
    ];
    for (const key of keys) {
      await expect(key).toBeVisible();
      const box = (await key.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
    await expect(keys[1]!).toContainText('1');
  }
});

test('compact Italian controls keep complete names, time units and reachable targets with larger text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto('/it/');
  await page.locator('.heart').first().click();
  await page.addStyleTag({ content: 'html { font-size: 125% !important }' });
  await page.evaluate(() => document.fonts.ready);
  const keys = page.locator('.shortcuts button, .filter-controls .seg');
  await expect(keys).toHaveCount(7);
  for (const key of await keys.all()) {
    const box = await key.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  for (const label of await page.locator('.shortcut span:not(.shortcut-count)').all()) {
    expect(await label.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  const unit = page.locator('.filter-controls .seg-unit').last();
  expect((await unit.boundingBox())!.width).toBeGreaterThan(10);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test('pasting one long word never pushes search or filter recovery off screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  for (const filter of ['q', 'have', 'avoid']) {
    await page.goto('/it/?' + filter + '=' + 'w'.repeat(65));
    await expect(page.getByTestId('result-count')).toBeVisible();
    await expect(page.locator(filter === 'avoid' ? '.active-filters' : '.status.empty')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  }
});
