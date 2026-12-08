import { describe, expect, it } from 'vitest';
import type { Modele } from '../../core/types';
import { initiales, parRang } from './rangement';

const m = (id: string, nom: string, x: Partial<Modele> = {}): Modele => ({ id, nom, blocs: [], archive: false, creeLe: '2026-01-01', modifieLe: '2026-01-01', ...x });

describe('initiales', () => {
  it('donne deux lettres, sans doublon, stables quel que soit l’ordre', () => {
    const liste = [m('b', 'Pull'), m('a', 'Push'), m('c', 'Jambes · épaules · abdos'), m('d', 'S1 - Séance Force'), m('e', 'Home Gym')];
    const i = initiales(liste);
    expect(i.get('a')).toBe('PU');
    expect(i.get('b')).toBe('PL');
    expect(i.get('c')).toBe('JÉ');
    expect(i.get('d')).toBe('S1');
    expect(i.get('e')).toBe('HG');
    expect(initiales([...liste].reverse())).toEqual(i);
  });
});

describe('parRang', () => {
  it('suit le rang choisi, puis le nom pour les séances jamais rangées', () => {
    const l = [m('1', 'B'), m('2', 'A'), m('3', 'Z', { rang: 0 }), m('4', 'C', { rang: 1 })].sort(parRang);
    expect(l.map((x) => x.nom)).toEqual(['Z', 'C', 'A', 'B']);
  });
});
