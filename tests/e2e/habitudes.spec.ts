import { expect, test, type Page } from '@playwright/test';

// Séances habituelles : deux séances libres avec les mêmes exercices → l'écran Séance propose de refaire la dernière.
const EXOS = ['Pec fly', 'Lat pulldown', 'Shoulder press'];
const capture = (nom: string) => (process.env.CAPTURES ? `${process.env.CAPTURES}/${nom}` : undefined);

async function seanceLibre(page: Page) {
  await page.goto('./#/seance');
  await page.getByRole('button', { name: /^Séance libre/ }).click();
  for (const nom of EXOS) {
    await page.getByRole('button', { name: 'Ajouter un exercice' }).first().click();
    await page.getByLabel('Chercher un exercice').fill(nom);
    await page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${nom}`) }).first().click();
    await page.getByRole('button', { name: 'Passer' }).click({ timeout: 1500 }).catch(() => {});
    for (let i = 0; i < 2; i++) {
      await page.locator('#sc-kg').fill('30');
      await page.locator('#sc-reps').fill('10');
      await page.getByRole('button', { name: 'Valider la série' }).click();
      await expect(page.locator('.sc-serie.fait')).toHaveCount(i + 1);
    }
    await page.locator('.sc-retour-liste').click();
  }
  await page.getByRole('button', { name: 'Terminer' }).click();
  await expect(page).toHaveURL(/#\/seance\/[^/]+$/);
}

test('séance libre refaite : proposée en tête, relancée avec les mêmes exercices', async ({ page }) => {
  test.setTimeout(60_000);
  page.on('dialog', (d) => d.accept());
  await seanceLibre(page);
  await page.goto('./#/seance');
  await expect(page.getByText('Tes séances habituelles')).toHaveCount(0);
  await seanceLibre(page);
  // Le détail de la séance propose d'en faire une séance type.
  await expect(page.getByText('Tu as fait cette séance 2 fois')).toBeVisible();
  await page.waitForTimeout(process.env.CAPTURES ? 3500 : 0);
  await page.screenshot({ path: capture('2-seance-faite.png'), fullPage: true });

  await page.goto('./#/seance');
  const carte = page.locator('.ui-carte', { hasText: 'Tes séances habituelles' });
  await expect(carte).toBeVisible();
  await expect(carte).toContainText('Pec fly, Lat pulldown, Shoulder press · 2 fois');
  await page.waitForTimeout(process.env.CAPTURES ? 3500 : 0);
  await page.screenshot({ path: capture('1-ecran-seance.png'), fullPage: true });

  await carte.getByRole('button', { name: /^Refaire/ }).click();
  await expect(page.locator('.sc-exo-ligne')).toHaveCount(3);
  await expect(page.locator('.sc-exo-ligne').first()).toContainText('Pec fly');
  await expect(page.locator('.sc-exo-ligne').first()).toContainText('2 séries');
  // Ordre libre : on commence par le dernier exercice de la liste.
  await page.locator('.sc-exo-ligne').nth(2).click();
  await expect(page.locator('.sc-nom-exo')).toHaveText(/^Shoulder press/);
  await expect(page.getByText('Cible : 2 séries')).toBeVisible();
  await page.waitForTimeout(process.env.CAPTURES ? 3500 : 0);
  await page.screenshot({ path: capture('3-seance-relancee.png') });
});
