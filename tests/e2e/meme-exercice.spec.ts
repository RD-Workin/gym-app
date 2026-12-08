import { expect, test } from '@playwright/test';

// Même exercice deux fois dans une séance (tractions explosives, puis lestées) : deux passages indépendants.
test('deux passages du même exercice, chacun avec ses séries', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  await page.goto('./#/seance');
  await page.getByRole('button', { name: /^Séance libre/ }).click();
  const ajouter = async () => {
    await page.getByRole('button', { name: 'Ajouter un exercice' }).first().click();
    await page.getByLabel('Chercher un exercice').fill('Tractions');
    await page.getByRole('dialog').getByRole('button', { name: /^Tractions(?! australiennes)/ }).first().click();
    await page.getByRole('button', { name: 'Passer' }).click({ timeout: 1500 }).catch(() => {});
  };
  await ajouter();
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Valider la série' }).click();
    await expect(page.locator('.sc-serie.fait')).toHaveCount(i + 1);
  }
  await page.getByRole('button', { name: /fini cet exercice/ }).click();
  // Le 1er passage est fait : en rajoutant Tractions, on ouvre un 2e passage vide.
  await ajouter();
  await expect(page.locator('.sc-serie.fait')).toHaveCount(0);
  await page.getByRole('button', { name: 'Valider la série' }).click();
  await expect(page.locator('.sc-serie.fait')).toHaveCount(1);
  await page.locator('.sc-retour-liste').click();
  // Liste : un passage fait (2 séries), l'autre en cours (1 série).
  await expect(page.locator('.sc-exo-ligne.fait')).toHaveCount(1);
  await expect(page.locator('.sc-exo-ligne.en-cours')).toHaveCount(1);
  await expect(page.locator('.sc-exo-ligne.en-cours')).toContainText('1 série');
});
