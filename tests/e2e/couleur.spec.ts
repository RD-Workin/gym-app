import { expect, test } from '@playwright/test';

// Réglages › Couleur de l'app : le choix s'applique tout de suite et tient après un rechargement.
test('couleur de l’app : violet choisi, gardé au rechargement, retour à l’orange', async ({ page }) => {
  const action = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--c-action').trim().toLowerCase());
  await page.goto('./#/reglages');
  await expect(page.getByRole('button', { name: /^Orange/ })).toHaveAttribute('aria-pressed', 'true');
  expect(await action()).toBe('#ff7a3d');
  await page.getByRole('button', { name: 'Violet' }).click();
  await expect(page.getByRole('button', { name: 'Violet' })).toHaveAttribute('aria-pressed', 'true');
  expect(await action()).toBe('#a284ff');
  await page.reload();
  expect(await action()).toBe('#a284ff');
  await expect(page.getByRole('button', { name: 'Violet' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /^Orange/ }).click();
  await expect.poll(action).toBe('#ff7a3d');
});
