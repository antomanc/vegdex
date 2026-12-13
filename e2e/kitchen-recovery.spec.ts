import { expect, test } from './fixtures';

test('a stale shared recipe link keeps the search and offers a way back', async ({ page }) => {
  await page.goto('/?q=lentil&r=expired');
  await expect(page.getByText('That recipe is unavailable.', { exact: false })).toBeVisible();
  await expect(page).toHaveURL('/?q=lentil');
  await expect(page.getByTestId('result-count')).toHaveText('1 recipe');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('searchbox')).toBeFocused();
  await page.getByRole('button', { name: 'Red Lentil Soup', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('repeated or contradictory shared ingredients can be untangled without losing exclusions', async ({ page }) => {
  await page.goto('/?have=Tofu,tofu&avoid=tofu,tofu');
  await expect(page.locator('.active-filters .chip')).toHaveCount(2);
  await expect(page.getByText('Both required and excluded: tofu.')).toBeVisible();
  const resolve = page.getByRole('button', { name: 'Keep excluded only' });
  await resolve.click();
  await expect(page).toHaveURL('/?avoid=tofu');
  await expect(page.getByTestId('result-count')).toHaveText('4 recipes');
  await expect(page.getByTestId('recipe-card').filter({ hasText: 'Tofu' })).toHaveCount(0);
});

test('Italian serving changes survive a failed ingredient request and retry without leaving the sheet', async ({ page }) => {
  await page.route('**/data/details/**', (route) => route.fulfill({ status: 503 }));
  await page.goto('/it/?r=lentil-soup');
  const sheet = page.getByRole('dialog');
  const retry = sheet.getByRole('button', { name: 'Riprova', exact: true });
  await expect(retry).toBeVisible();
  await sheet.getByRole('button', { name: 'Più porzioni' }).click();
  const amount = sheet.getByTestId('scale-note');
  await expect(amount).toBeVisible();
  const before = await amount.innerText();
  await page.unroute('**/data/details/**');
  await retry.click();
  await expect(sheet.getByTestId('ingredients').locator('li').first()).toBeVisible();
  await expect(retry).toHaveCount(0);
  await expect(amount).toHaveText(before);
  await expect(page).toHaveURL('/it/?r=lentil-soup');
});

test('a stale shard does not silently omit shopping items and a retry fetches the complete list', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/data/details/**', (route) => route.fulfill({ json: {} }), { times: 1 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Save Spinach Tofu Curry' }).click();
  await page.getByRole('button', { name: 'Save Red Lentil Soup' }).click();
  await page.locator('.dock-list').click();
  const list = page.getByRole('dialog');
  const retry = list.getByRole('button', { name: 'Try again' });
  await expect(retry).toBeVisible();
  await expect(list.getByTestId('grocery-list')).toHaveCount(0);
  await retry.click();
  await expect(list.locator('li', { hasText: 'garlic' })).toContainText('5 cloves');
  expect(errors).toEqual([]);
});
