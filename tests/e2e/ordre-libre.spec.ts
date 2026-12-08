import { expect, test } from '@playwright/test';

// Séance en cours, ordre libre : on choisit l'exercice dans la liste, il passe dans « Faits » une fois bouclé.
const capture = (nom: string) => (process.env.CAPTURES ? `${process.env.CAPTURES}/${nom}` : undefined);
const pause = (page: import('@playwright/test').Page) => page.waitForTimeout(process.env.CAPTURES ? 1200 : 0);

test('choisir les exercices dans l’ordre qu’on veut', async ({ page }) => {
  test.setTimeout(60_000);
  page.on('dialog', (d) => d.accept());
  await page.goto('./#/seance');
  await page.locator('a[href*="/seance/apercu/"]', { hasText: /^Push/ }).first().click();
  await page.getByRole('button', { name: /^Démarrer / }).click();

  // Liste : tout est à faire (horloge), dans l'ordre de la séance.
  const lignes = page.locator('.sc-exo-ligne');
  await expect(lignes.first()).toBeVisible();
  const n = await lignes.count();
  expect(n).toBeGreaterThan(2);
  await expect(page.getByText('Par quoi tu commences ?')).toBeVisible();
  await expect(page.locator('.sc-horloge')).toHaveCount(n);
  await pause(page);
  await page.screenshot({ path: capture('1-liste-depart.png') });

  // On commence par le 3e.
  const troisieme = (await lignes.nth(2).locator('.sc-exo-nom').textContent())!.trim();
  await page.mouse.wheel(0, 400);
  await lignes.nth(2).click();
  // On arrive en haut de l'exercice : « ‹ Exercices » est visible sans remonter.
  await expect(page.locator('.sc-retour-liste')).toBeInViewport();
  await expect(page.locator('.sc-nom-exo')).toHaveText(new RegExp(`^${troisieme}`, 'i'));
  await expect(page.locator('.sc-retour-liste')).toContainText('0/' + n);
  await page.getByRole('button', { name: 'Passer' }).click({ timeout: 1500 }).catch(() => {});
  await pause(page);
  await page.screenshot({ path: capture('2-exercice-ouvert.png') });
  for (let i = 0; i < 8 && !(await page.getByText('Exercice bouclé').isVisible()); i++) {
    await page.getByRole('button', { name: 'Valider la série' }).click();
    await page.waitForTimeout(150);
  }
  await expect(page.getByRole('button', { name: 'Choisir le prochain exercice' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Valider la série' })).toHaveCount(0);
  await pause(page);
  await page.screenshot({ path: capture('3-exercice-boucle.png') });

  // Retour à la liste : il est dans « Faits » avec un check vert, les autres restent à faire dans l'ordre.
  await page.getByRole('button', { name: 'Choisir le prochain exercice' }).click();
  await expect(page.locator('.sc-exo-ligne.fait')).toHaveCount(1);
  await expect(page.locator('.sc-exo-ligne.fait')).toContainText(troisieme);
  await expect(page.locator('.sc-exo-ligne:not(.fait)')).toHaveCount(n - 1);
  await expect(page.getByText(`Encore ${n - 1} exercices`)).toBeVisible();

  // Un exercice commencé sans être fini : anneau « en cours », puis « J'ai fini cet exercice ».
  await page.locator('.sc-exo-ligne:not(.fait)').first().click();
  await page.getByRole('button', { name: 'Passer' }).click({ timeout: 1500 }).catch(() => {});
  await page.getByRole('button', { name: 'Valider la série' }).click();
  await expect(page.locator('.sc-serie.fait')).toHaveCount(1);
  // Revenir à la liste sans finir ni retirer : la série reste notée, l'exercice reste à faire.
  await page.getByRole('button', { name: /Revenir à la liste des exercices/ }).click();
  await expect(page.locator('.sc-exo-ligne.en-cours')).toHaveCount(1);
  await expect(page.locator('.sc-exo-ligne.en-cours')).toContainText('reprends où tu en étais');
  await pause(page);
  await page.screenshot({ path: capture('4-liste-en-cours.png'), fullPage: true });
  await page.locator('.sc-exo-ligne.en-cours').click();
  await page.getByRole('button', { name: 'J’ai fini cet exercice' }).or(page.getByRole('button', { name: "J'ai fini cet exercice" })).click();
  await expect(page.locator('.sc-exo-ligne.fait')).toHaveCount(2);

  // Reprendre un exercice fait : la saisie revient pour une série de plus.
  await page.locator('.sc-exo-ligne.fait').first().click();
  await expect(page.getByRole('button', { name: 'Valider la série' })).toBeVisible();
  await page.locator('.sc-retour-liste').click();
  await expect(page.locator('.sc-exo-ligne.fait')).toHaveCount(2);
});
