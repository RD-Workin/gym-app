import { expect, test } from '@playwright/test';

// Charge proposée : 4 × 8 au développé couché (cible 6-8, haut de la plage atteint) → la fois suivante, +2,5 kg et 6 reps.
test('séance suivante : charge montée d’un cran quand le haut de la plage est atteint', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const lancerPush = async () => {
    await page.goto('./#/seance');
    await page.locator('a[href*="/seance/apercu/"]', { hasText: /^Push/ }).first().click();
    await page.getByRole('button', { name: /^Démarrer / }).click();
    await expect(page.locator('.sc-exo-ligne').first()).toContainText('Développé couché');
    await page.locator('.sc-exo-ligne').first().click();
    await expect(page.getByRole('button', { name: 'Valider la série' })).toBeEnabled();
  };
  await lancerPush();
  await expect(page.locator('.sc-nom-exo')).toHaveText(/^Développé couché/);
  await expect(page.locator('.sc-propose')).toHaveCount(0);
  for (let i = 0; i < 4; i++) {
    await page.locator('#sc-kg').fill('60');
    await page.locator('#sc-reps').fill('8');
    await page.getByRole('button', { name: 'Valider la série' }).click();
    await expect(page.locator('.sc-serie.fait')).toHaveCount(i + 1);
  }
  // Après la 4e série, l'exercice est bouclé : on choisit le prochain dans la liste, où il est rangé dans « Faits ».
  await expect(page.getByText('Exercice bouclé')).toBeVisible();
  await page.getByRole('button', { name: 'Choisir le prochain exercice' }).click();
  await expect(page.locator('.sc-exo-ligne.fait')).toContainText('Développé couché');
  await page.getByRole('button', { name: 'Terminer' }).click();
  await expect(page).toHaveURL(/#\/seance\/[^/]+$/);

  await lancerPush();
  await page.getByRole('button', { name: 'Passer' }).click({ timeout: 2000 }).catch(() => {});
  await expect(page.locator('.sc-propose')).toContainText('Proposé aujourd’hui : 62,5 kg · 6-6-6-6');
  await expect(page.locator('#sc-kg')).toHaveValue('62,5');
  await expect(page.locator('#sc-reps')).toHaveValue('6');
  await page.screenshot({ path: process.env.CAPTURES ? `${process.env.CAPTURES}/1-charge-proposee.png` : undefined });
  await page.locator('.sc-propose .ui-aide-btn').click();
  await page.locator('.sc-exo').screenshot({ path: process.env.CAPTURES ? `${process.env.CAPTURES}/2-pourquoi.png` : undefined });
});
