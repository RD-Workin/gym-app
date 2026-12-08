import { expect, test, type Page } from '@playwright/test';

const capture = (page: Page, nom: string) => page.screenshot({ path: process.env.CAPTURES ? `${process.env.CAPTURES}/${nom}.png` : undefined, fullPage: true });
const glisser = async (page: Page, de: string, vers: string) => {
  const h = (await page.locator('.rg-ligne', { hasText: de }).locator('.rg-poignee').boundingBox())!;
  const c = (await page.locator('.rg-ligne', { hasText: vers }).boundingBox())!;
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await page.mouse.down();
  for (let y = h.y + h.height / 2; Math.abs(y - (c.y + 4)) > 6; y += y < c.y ? 8 : -8) await page.mouse.move(h.x + h.width / 2, y);
  await page.mouse.move(h.x + h.width / 2, c.y + 4);
  await page.mouse.up();
};

// Ranger les séances types : ordre, couleur, « De côté », supprimer (avec Annuler).
test('ranger mes séances types', async ({ page }) => {
  await page.goto('./#/seance');
  await page.getByRole('link', { name: 'Ranger la liste' }).click();
  await expect(page.getByRole('heading', { name: 'Ranger mes séances types' })).toBeVisible();

  // Couleur
  await page.getByRole('button', { name: 'Couleur de Pull' }).click();
  await page.getByRole('button', { name: 'Violet' }).click();
  await page.getByRole('button', { name: 'Couleur de Push' }).click();
  await page.getByRole('button', { name: 'Bleu' }).click();

  // Ordre : Full body glissé tout en haut
  await glisser(page, 'Full body', 'Callisthénie');
  await expect(page.locator('.rg-ligne .rg-nom > span').first()).toHaveText('Full body');

  // De côté : Home Gym
  await page.getByRole('button', { name: 'Plus d’actions pour Home Gym' }).click();
  await page.getByRole('button', { name: /Mettre de côté/ }).click();
  await expect(page.locator('.rg-ligne').last()).toContainText('Home Gym');

  // Supprimer puis Annuler
  await page.getByRole('button', { name: 'Plus d’actions pour Callisthénie' }).click();
  await page.getByRole('button', { name: /Supprimer cette séance type/ }).click();
  await page.locator('.rg-feuille').getByRole('button', { name: 'Supprimer' }).click();
  await expect(page.locator('.rg-ligne', { hasText: 'Callisthénie' })).toHaveCount(0);
  await capture(page, '2-ranger-supprimee');
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.locator('.rg-ligne', { hasText: 'Callisthénie' })).toHaveCount(1);
  await capture(page, '1-ranger');

  // Onglet Séance : ordre suivi, Home Gym replié sous « De côté »
  await page.getByRole('link', { name: 'OK' }).click();
  await expect(page.getByRole('button', { name: 'De côté (1)' })).toBeVisible();
  await expect(page.locator('a.ui-bouton', { hasText: 'Home Gym' })).toHaveCount(0);
  const autres = await page.locator('a.ui-bouton.large.secondaire').allTextContents();
  expect(autres.findIndex((t) => t.includes('Full body'))).toBeLessThan(autres.findIndex((t) => t.includes('Full Upper')));
  await page.getByRole('button', { name: 'De côté (1)' }).click();
  await expect(page.locator('a.ui-bouton', { hasText: 'Home Gym' })).toBeVisible();
  await capture(page, '3-onglet-seance');

  // Rechargement : tout est gardé
  await page.reload();
  await page.getByRole('link', { name: 'Ranger la liste' }).click();
  await expect(page.locator('.rg-ligne .rg-nom > span').first()).toHaveText('Full body');
  await expect(page.locator('.rg-ligne').last()).toContainText('Home Gym');
});
