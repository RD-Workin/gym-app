import { expect, test } from '@playwright/test';

// Versions d'un exercice : matériel, prise (curl) et variante d'exécution (développé couché), suivies à part.
test('curl à la poulie en prise marteau, développé couché avec pause', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  await page.goto('./#/exercices');
  await page.locator('.ui-liste a', { hasText: /^Curl incliné/ }).first().click();
  await expect(page.locator('#sr-reps')).toBeVisible();
  await expect(page.getByRole('button', { name: /Version Haltères · supination/ })).toBeVisible();
  await page.locator('.cv').scrollIntoViewIfNeeded();
  await page.screenshot({ path: process.env.CAPTURES ? `${process.env.CAPTURES}/1-curl-version-repliee.png` : undefined });
  await page.getByRole('button', { name: /Version Haltères · supination/ }).click();
  await page.locator('.cv-option', { hasText: 'Poulie' }).click();
  await page.locator('.cv-option', { hasText: 'Marteau' }).click();
  await expect(page.getByRole('button', { name: /Version Poulie · marteau/ })).toBeVisible();
  await page.locator('.cv').screenshot({ path: process.env.CAPTURES ? `${process.env.CAPTURES}/2-curl-choix-ouvert.png` : undefined });
  await page.getByRole('button', { name: /^Enregistrer \d+ séries?/ }).click();
  await expect(page.locator('.sr-confirmation')).toBeVisible();
  await page.reload();
  // La fois suivante, la version de la dernière fois est reprise.
  await expect(page.getByRole('button', { name: /Version Poulie · marteau/ })).toBeVisible();

  await page.goto('./#/exercices');
  await page.locator('.ui-liste a', { hasText: /^Développé couché(?! haltères| décliné)/ }).first().click();
  await page.locator('.cv-option', { hasText: 'Pause sur les pecs' }).click();
  await expect(page.locator('.cv-option[aria-pressed="true"]', { hasText: 'Pause sur les pecs' })).toBeVisible();
  await page.screenshot({ path: process.env.CAPTURES ? `${process.env.CAPTURES}/3-developpe-pause.png` : undefined });

  await page.goto('./#/exercices');
  await page.locator('.ui-liste a', { hasText: /^Élévations latérales/ }).first().click();
  await page.locator('.cv-option', { hasText: 'Machine' }).click();
  await expect(page.locator('.cv-option[aria-pressed="true"]', { hasText: 'Machine' })).toBeVisible();
  await page.screenshot({ path: process.env.CAPTURES ? `${process.env.CAPTURES}/4-elevations-machine.png` : undefined });
});

// En séance : le choix de version est sous le nom de l'exercice, la série validée garde la version.
test('séance : choisir une version avant de valider', async ({ page }) => {
  await page.goto('./#/seance');
  await page.locator('a[href*="/seance/apercu/"]').first().click();
  await page.getByRole('button', { name: /^Démarrer / }).click();
  await expect(page.getByRole('button', { name: 'Valider la série' })).toBeEnabled();
  const choix = page.locator('.cv');
  await expect(choix).toBeVisible();
  await choix.locator('.cv-option').nth(1).click();
  await expect(choix.locator('.cv-option[aria-pressed="true"]')).toHaveCount(1);
  await page.screenshot({ path: process.env.CAPTURES ? `${process.env.CAPTURES}/5-seance-version.png` : undefined });
  await page.getByRole('button', { name: 'Valider la série' }).click();
  await expect(page.locator('.sc-serie.fait')).toHaveCount(1);
});
