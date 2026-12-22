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
  // Exercice déjà pratiqué : la fiche commence par la progression, « Noter une perf » est replié dessous.
  await page.getByText('Noter une perf sans séance').click();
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
  await page.locator('.sc-exo-ligne').first().click();
  await expect(page.getByRole('button', { name: 'Valider la série' })).toBeEnabled();
  const choix = page.locator('.cv');
  await expect(choix).toBeVisible();
  await choix.locator('.cv-option').nth(1).click();
  await expect(choix.locator('.cv-option[aria-pressed="true"]')).toHaveCount(1);
  await page.screenshot({ path: process.env.CAPTURES ? `${process.env.CAPTURES}/5-seance-version.png` : undefined });
  await page.getByRole('button', { name: 'Valider la série' }).click();
  await expect(page.locator('.sc-serie.fait')).toHaveCount(1);
});

// Composer une séance : la version (pause, poulie, prise, explosives) se choisit dès l'ajout de l'exercice, et la séance la reprend.
test('composer une séance : choisir la version de chaque exercice', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  await page.goto('./#/modeles/composer');
  await page.getByRole('button', { name: /^Libre/ }).click();
  const ajouter = async (nom: string, re: RegExp) => {
    await page.getByRole('button', { name: 'Chercher un autre exercice' }).click();
    await page.getByLabel('Chercher un exercice').fill(nom);
    await page.locator('.sc-choix .ui-liste-element, .sc-choix li', { hasText: re }).first().click();
  };
  await ajouter('Développé couché', /^Développé couché(?! haltères| décliné)/);
  await ajouter('Curl incliné', /^Curl incliné/);
  await ajouter('Tractions', /^Tractions(?! australiennes)/);
  await expect(page.locator('.mo-ligne')).toHaveCount(3);
  const ligne = (i: number) => page.locator('.mo-ligne').nth(i);
  await ligne(0).getByRole('button', { name: /^Version/ }).click();
  await ligne(0).locator('.cv-option', { hasText: 'Pause sur les pecs' }).click();
  await ligne(0).getByRole('button', { name: /^Version/ }).click();
  await expect(ligne(0).getByRole('button', { name: /Pause sur les pecs/ })).toBeVisible();
  await ligne(1).getByRole('button', { name: /^Version/ }).click();
  await ligne(1).locator('.cv-option', { hasText: 'Poulie' }).click();
  await ligne(1).locator('.cv-option', { hasText: 'Marteau' }).click();
  await ligne(2).getByRole('button', { name: /^Version/ }).click();
  await ligne(2).locator('.cv-option', { hasText: 'Explosives' }).click();
  await page.locator('.mo-liste').screenshot({ path: process.env.CAPTURES ? `${process.env.CAPTURES}/6-composer-versions.png` : undefined });
  await ligne(1).getByRole('button', { name: /^Version/ }).click();
  await ligne(2).getByRole('button', { name: /^Version/ }).click();
  await expect(ligne(1).getByRole('button', { name: /Poulie · marteau/ })).toBeVisible();
  await expect(ligne(2).getByRole('button', { name: /Explosives/ })).toBeVisible();
  await page.locator('.mo-liste').screenshot({ path: process.env.CAPTURES ? `${process.env.CAPTURES}/7-composer-versions-repliees.png` : undefined });
  await page.getByRole('button', { name: 'Enregistrer et démarrer' }).click();
  await page.locator('.sc-exo-ligne').first().click();
  // En séance, le 1er exercice est déjà en « Pause sur les pecs ».
  await expect(page.locator('.cv-option[aria-pressed="true"]', { hasText: 'Pause sur les pecs' })).toBeVisible();
});

// Tractions : variante « Pause en haut », comme la pause sur les pecs au développé couché.
test('tractions : variante pause en haut', async ({ page }) => {
  await page.goto('./#/exercices');
  await page.locator('.ui-liste a', { hasText: /^Tractions(?! australiennes)/ }).first().click();
  await page.locator('.cv-option', { hasText: 'Pause en haut' }).click();
  await expect(page.locator('.cv-option[aria-pressed="true"]', { hasText: 'Pause en haut' })).toBeVisible();
  await page.screenshot({ path: process.env.CAPTURES ? `${process.env.CAPTURES}/8-tractions-pause-en-haut.png` : undefined });
});
