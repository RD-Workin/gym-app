import { describe, expect, it } from 'vitest';
import { dureeEstimeeSec, facteurDuree } from '../../src/features/modeles/avis';
import { dureeMoyenneSec } from '../../src/features/seance/logique';
import type { BlocModele, TypeSerie } from '../../src/core/types';

/** Une séance faite : `n` séries de travail réparties sur `min` minutes. */
const seance = (min: number, n = 12, type: TypeSerie = 'travail') =>
  Array.from({ length: n }, (_, i) => ({ type, faiteLe: new Date(Date.UTC(2026, 11, 1, 18) + (i * min * 60000) / (n - 1)).toISOString() }));

describe('durée habituelle d’une séance type', () => {
  it('aucune séance faite : pas de moyenne (on garde l’estimation)', () => {
    expect(dureeMoyenneSec([], 12)).toBeUndefined();
  });

  it('moyenne des 5 dernières séances faites', () => {
    const r = dureeMoyenneSec([seance(40), seance(50), seance(45), seance(55), seance(60), seance(90)], 12);
    expect(r).toEqual({ sec: 50 * 60, n: 5 });
  });

  it('écarte les séances abandonnées, trop courtes ou oubliées', () => {
    const r = dureeMoyenneSec([seance(20, 4), seance(5), seance(300), seance(45)], 12);
    expect(r).toEqual({ sec: 45 * 60, n: 1 });
  });

  it('les échauffements ne comptent pas comme séries faites', () => {
    expect(dureeMoyenneSec([seance(45, 12, 'echauffement')], 12)).toBeUndefined();
  });

  it('plan inchangé : l’estimation vaut la moyenne ; plan modifié : elle suit la proportion', () => {
    const blocs: BlocModele[] = [1, 2, 3, 4].map((i) => ({ id: `b${i}`, exerciceId: `e${i}`, seriesCibles: 3 }));
    const f = facteurDuree(blocs, 30 * 60);
    expect(Math.round(dureeEstimeeSec(blocs, undefined, f))).toBe(30 * 60);
    expect(Math.round(dureeEstimeeSec([...blocs, ...blocs], undefined, f))).toBe(60 * 60);
    expect(facteurDuree(blocs, undefined)).toBe(1);
  });
});
