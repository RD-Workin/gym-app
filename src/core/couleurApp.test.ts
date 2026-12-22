import { describe, expect, it } from 'vitest';
import { COULEURS_APP, COULEUR_DEFAUT, trouverCouleur } from './couleurApp';

describe('couleur de l’app', () => {
  it('retombe sur l’orange pour une valeur inconnue ou absente', () => {
    expect(trouverCouleur(undefined).cle).toBe(COULEUR_DEFAUT);
    expect(trouverCouleur('vert').cle).toBe(COULEUR_DEFAUT);
    expect(trouverCouleur('bleu').hex).toBe('#4f9dff');
  });
  it('ne propose ni le vert des progrès ni le doré des records', () => {
    const hex = COULEURS_APP.map((c) => c.hex);
    expect(hex).not.toContain('#3ddc97');
    expect(hex).not.toContain('#ffd45e');
    expect(new Set(COULEURS_APP.map((c) => c.cle)).size).toBe(COULEURS_APP.length);
  });
});
