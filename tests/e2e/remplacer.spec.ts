import { expect, test } from '@playwright/test';

// Remplacer un exercice en séance (machine prise) : la feuille propose les exercices des mêmes muscles,
// le remplaçant prend la place de l'exercice pour aujourd'hui, et peut être gardé dans la séance type.
test('remplacer le développé couché par un autre exercice des pectoraux', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  await page.goto('./#/seance');
  await page.locator('a[href*="/seance/apercu/"]', { hasText: /^Push/ }).first().click();
  await page.getByRole('button', { name: /^Démarrer / }).click();
  await page.locator('.sc-exo-ligne').first().click();
  await page.getByRole('button', { name: 'Passer' }).click({ timeout: 2000 }).catch(() => {});
  await expect(page.locator('.sc-nom-exo')).toHaveText(/^Développé couché$/);

  await page.getByRole('button', { name: /Remplacer Développé couché/ }).click();
  const feuille = page.getByRole('dialog', { name: 'Remplacer Développé couché' });
  await expect(feuille).toBeVisible();
  await page.screenshot({ path: process.env.CAPTURES ? `${process.env.CAPTURES}/1-feuille-remplacer.png` : undefined });
  // Exercices déjà dans la séance exclus (Développé incliné haltères est au programme de Push).
  await expect(feuille.locator('.sc-alt', { hasText: 'Développé incliné haltères' })).toHaveCount(0);
  const premier = feuille.locator('.sc-alt b').first();
  const nomAlt = (await premier.textContent())!;
  await premier.click();

  await expect(feuille).toHaveCount(0);
  await expect(page.locator('.sc-nom-exo')).toHaveText(nomAlt);
  await expect(page.locator('.sc-remplace-note')).toContainText('Remplace Développé couché pour aujourd’hui');
  await page.screenshot({ path: process.env.CAPTURES ? `${process.env.CAPTURES}/2-exercice-remplace.png` : undefined });

  await page.getByRole('button', { name: 'Garder dans la séance type' }).click();
  await expect(page.locator('.sc-remplace-note')).toContainText('est maintenant dans ta séance type Push');
});
