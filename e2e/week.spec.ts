import { expect, test } from './fixtures';

test('My week plans dinners from the mains, swaps one out, and saves them as the shopping list', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('result-count')).toHaveText(/6 recipes/);
  await page.getByRole('button', { name: 'My week' }).click();
  const sheet = page.getByRole('dialog', { name: 'Your week' });
  const rows = sheet.getByTestId('week-list').getByRole('listitem');
  // The fixture has two mains: both make the week, and nothing else does.
  await expect(rows).toHaveCount(2);
  await expect(sheet.getByTestId('week-list')).toContainText('Spinach Tofu Curry');
  await expect(sheet.getByTestId('week-list')).toContainText('Mushroom Tofu Stir Fry');
  await expect(sheet.getByTestId('week-shop')).toHaveText(/\d+ things to buy for the week/);

  // A swap with no other main left drops the dinner rather than bringing back a turned-down one.
  await sheet.getByRole('button', { name: 'Swap Mushroom Tofu Stir Fry' }).click();
  await expect(rows).toHaveCount(1);
  await sheet.getByRole('button', { name: 'New week' }).click();
  await expect(sheet.getByText('No dinners match these filters.', { exact: false })).toBeVisible();
  await sheet.getByRole('button', { name: 'Close' }).click();

  await page.getByRole('button', { name: 'My week' }).click();
  await expect(rows).toHaveCount(2);
  await sheet.getByRole('button', { name: 'Save and make the list' }).click();
  const list = page.getByRole('dialog', { name: 'Shopping list' });
  await expect(list.getByText('For 2 saved recipes')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Saved · 2' })).toBeVisible();
});

test('the week follows the cook\'s filters: a course chosen is the course planned', async ({ page }) => {
  await page.goto('/?meal=soup');
  await expect(page.getByTestId('result-count')).toHaveText(/1 recipe/);
  await page.getByRole('button', { name: 'My week' }).click();
  const sheet = page.getByRole('dialog', { name: 'Your week' });
  await expect(sheet.getByTestId('week-list').getByRole('listitem')).toHaveText([/Red Lentil Soup/]);
});

test('a short week reports how many dinners it found, and undo restores order and the request', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto('/it/');
  await page.getByRole('button', { name: 'La settimana' }).click();
  const sheet = page.getByRole('dialog');
  const ready = sheet.getByRole('status');
  const names = sheet.locator('.week-name');
  await expect(ready).toHaveText('Cene trovate: 2 su 5');
  const original = await names.allTextContents();
  await sheet.getByRole('button', { name: 'Meno cene' }).click();
  await expect(ready).toHaveText('Cene trovate: 2 su 4');
  await sheet.locator('.week-swap').first().click();
  await expect(ready).toHaveText('Cene trovate: 1 su 4');
  await sheet.getByRole('button', { name: 'Nuova settimana' }).click();
  await expect(ready).toHaveText('Cene trovate: 0 su 4');
  await expect(sheet.getByText('Hai esaurito le alternative.', { exact: false })).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Salva e fai la lista' })).toBeDisabled();
  const undo = sheet.getByRole('button', { name: 'Annulla', exact: true });
  await undo.click();
  await expect(names).toHaveText(original.slice(1));
  await undo.click();
  await expect(names).toHaveText(original);
  await undo.click();
  await expect(ready).toHaveText('Cene trovate: 2 su 5');
  await expect(names).toHaveText(original);
  await expect(undo).toHaveCount(0);
  await expect(sheet.getByRole('button', { name: 'Salva e fai la lista' })).toBeEnabled();
});
