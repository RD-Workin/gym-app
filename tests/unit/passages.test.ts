import { describe, expect, it } from 'vitest';
import type { Serie } from '../../src/core/types';
import { duPassage, passages } from '../../src/features/seance/logique';

// Même exercice deux fois dans une séance : tractions explosives au début, lestées à la fin.
const s = (ordre: number, blocId: string | undefined, reps: number, explosif = false) => ({ ordre, blocId, reps, explosif, exerciceId: 'tr', type: 'travail' }) as Serie;
const seance = [s(1, 'a', 3, true), s(2, 'a', 3, true), s(5, 'b', 6), s(3, 'a', 3, true), s(6, 'b', 5)];

describe('passages du même exercice', () => {
  it('regroupe les séries par passage, dans l’ordre de la séance', () => {
    expect(passages(seance).map((p) => p.map((x) => x.ordre))).toEqual([[1, 2, 3], [5, 6]]);
  });
  it('chaque passage se compare au passage de même rang', () => {
    expect(duPassage(seance, 0).every((x) => x.explosif)).toBe(true);
    expect(duPassage(seance, 1).map((x) => x.reps)).toEqual([6, 5]);
  });
  it('un seul passage aujourd’hui (pas de rang) : toutes les séries', () => {
    expect(duPassage(seance)).toHaveLength(5);
  });
  it('anciennes séries sans passage : un seul passage, quel que soit le rang', () => {
    const anciennes = [s(1, undefined, 8), s(2, undefined, 8)];
    expect(duPassage(anciennes, 1)).toHaveLength(2);
  });
  it('rang au-delà des passages de la dernière fois : le dernier passage', () => {
    expect(duPassage(seance, 4).map((x) => x.reps)).toEqual([6, 5]);
  });
});
