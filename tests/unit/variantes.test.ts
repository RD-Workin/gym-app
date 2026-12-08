import { describe, expect, it } from 'vitest';
import { attributsDe, executionsDe, exerciceEnVersion, materielsDe, nomAttributs, nomStandard, nomVersion, prisesDe, trouverVariante } from '../../src/core/variantes';
import type { Exercice, Variante } from '../../src/core/types';

const t = '2026-12-02T00:00:00Z';
const ex = (p: Partial<Exercice>): Exercice => ({ id: 'e', nom: 'X', equipement: 'halteres', modeCharge: 'par_main', groupesMusculaires: [], archive: false, creeLe: t, modifieLe: t, ...p });
const va = (p: Partial<Variante>): Variante => ({ id: 'v', exerciceId: 'e', nom: '', creeLe: t, modifieLe: t, ...p });

describe('versions d’un exercice', () => {
  it('curl : matériel (le sien en premier) et prise', () => {
    const curl = ex({ nom: 'Curl incliné' });
    expect(materielsDe(curl)).toEqual(['halteres', 'barre', 'poulie', 'machine']);
    expect(prisesDe(curl)).toEqual(['supination', 'marteau', 'pronation']);
    expect(nomStandard(curl)).toBe('Haltères · supination');
  });
  it('leg curl, curl marteau : pas de prise à choisir', () => {
    expect(prisesDe(ex({ nom: 'Leg curl', equipement: 'machine' }))).toEqual([]);
    expect(materielsDe(ex({ nom: 'Leg curl', equipement: 'machine' }))).toEqual([]);
    expect(prisesDe(ex({ nom: 'Curl marteau' }))).toEqual([]);
  });
  it('élévations latérales : haltères, poulie, machine', () => {
    expect(materielsDe(ex({ nom: 'Élévations latérales' }))).toEqual(['halteres', 'poulie', 'machine']);
  });
  it('développé couché : variante pause sur les pecs proposée', () => {
    const dc = ex({ nom: 'Développé couché', equipement: 'barre', modeCharge: 'total' });
    expect(executionsDe(dc, [])).toEqual(['pause sur les pecs']);
    expect(nomStandard(dc)).toBe('Standard');
  });
  it('tractions : variante pause en haut proposée (pas aux australiennes)', () => {
    expect(executionsDe(ex({ nom: 'Tractions', equipement: 'poids_du_corps', modeCharge: 'lest' }), [])).toEqual(['pause en haut']);
    expect(executionsDe(ex({ nom: 'Tractions australiennes', equipement: 'poids_du_corps', modeCharge: 'lest' }), [])).toEqual([]);
  });
  it('choix de la fiche prioritaire', () => {
    expect(materielsDe(ex({ nom: 'Curl', materiels: [] }))).toEqual([]);
    expect(prisesDe(ex({ nom: 'Rowing', prises: ['pronation', 'supination'] }))).toEqual(['pronation', 'supination']);
  });
  it('anciennes variantes : le nom fait foi', () => {
    expect(attributsDe(va({ nom: 'machine' }))).toEqual({ materiel: 'machine' });
    expect(attributsDe(va({ nom: 'marteau' }))).toEqual({ prise: 'marteau' });
    expect(attributsDe(va({ nom: 'barre droite' }))).toEqual({ execution: 'barre droite' });
    // Rowing assis avec variante « machine » : le choix de matériel apparaît.
    expect(materielsDe(ex({ nom: 'Seated row', equipement: 'poulie', modeCharge: 'total' }), [va({ nom: 'machine' })])).toEqual(['poulie', 'machine']);
  });
  it('combinaison : nom, recherche, libellé complet', () => {
    const a = { materiel: 'poulie' as const, prise: 'marteau' };
    expect(nomAttributs(a)).toBe('poulie · marteau');
    const v = va({ nom: 'poulie · marteau', materiel: 'poulie', prise: 'marteau' });
    expect(trouverVariante([v], a)?.id).toBe('v');
    expect(trouverVariante([v], { prise: 'marteau' })).toBeUndefined();
    expect(nomVersion(ex({ nom: 'Curl incliné' }), va({ nom: 'marteau', prise: 'marteau' }))).toBe('Haltères · marteau');
  });
  it('matériel de la version : mode de charge adapté', () => {
    const lat = ex({ nom: 'Élévations latérales' });
    expect(exerciceEnVersion(lat, va({ nom: 'machine', materiel: 'machine' }))).toMatchObject({ equipement: 'machine', modeCharge: 'total' });
    const curl = ex({ nom: 'Curl barre', equipement: 'barre', modeCharge: 'total' });
    expect(exerciceEnVersion(curl, va({ nom: 'haltères', materiel: 'halteres' }))).toMatchObject({ equipement: 'halteres', modeCharge: 'par_main' });
    expect(exerciceEnVersion(curl, va({ nom: 'marteau', prise: 'marteau' }))).toBe(curl);
  });
});
