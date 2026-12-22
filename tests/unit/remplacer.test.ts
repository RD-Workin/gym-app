import { describe, expect, it } from 'vitest';
import type { Exercice } from '../../src/core/types';
import { chargeEstimee, depuisQuand, trierAlternatives } from '../../src/features/seance/remplacer';

const ex = (id: string, groupes: string[], p: Partial<Exercice> = {}): Exercice => ({
  id, nom: id, equipement: 'machine', modeCharge: 'total', groupesMusculaires: groupes, archive: false, creeLe: '', modifieLe: '', ...p,
});

describe('remplacer un exercice', () => {
  const legPress = ex('leg-press', ['quadriceps', 'fessiers']);
  const tous = [
    legPress,
    ex('hack', ['quadriceps', 'fessiers']),
    ex('bulgares', ['quadriceps', 'fessiers'], { equipement: 'halteres', modeCharge: 'par_main' }),
    ex('leg-ext', ['quadriceps']),
    ex('leg-curl', ['ischios']),
    ex('hip-thrust', ['fessiers', 'ischios']),
    ex('vieux', ['quadriceps'], { archive: true }),
  ];

  it('garde les exercices du même muscle principal, déjà faits d’abord, le plus récent en premier', () => {
    const faits = new Map([['bulgares', '2026-11-10T10:00:00Z'], ['hack', '2026-12-19T10:00:00Z']]);
    expect(trierAlternatives(legPress, tous, faits, new Set()).map((e) => e.id)).toEqual(['hack', 'bulgares', 'leg-ext']);
  });

  it('jamais faits : même matériel d’abord, poids du corps en dernier', () => {
    const dc = ex('dc', ['pectoraux', 'triceps'], { equipement: 'barre' });
    const liste = [dc, ex('pompes', ['pectoraux', 'triceps'], { equipement: 'poids_du_corps', modeCharge: 'lest' }), ex('chest', ['pectoraux', 'triceps']), ex('decline', ['pectoraux', 'triceps'], { equipement: 'barre' })];
    expect(trierAlternatives(dc, liste, new Map(), new Set()).map((e) => e.id)).toEqual(['decline', 'chest', 'pompes']);
  });

  it('ignore ceux déjà dans la séance', () => {
    expect(trierAlternatives(legPress, tous, new Map(), new Set(['hack'])).map((e) => e.id)).toEqual(['bulgares', 'leg-ext']);
  });

  it('estime une charge prudente pour un exercice jamais fait', () => {
    // 1RM de référence 200 kg × 0,7 = 140 → 8 reps : 140 / (1 + 8/30) ≈ 110,5 → 110 kg au pas de 2,5.
    expect(chargeEstimee(ex('squat', ['quadriceps'], { equipement: 'barre' }), 200, false, 8)).toBe('≈ 110 kg à tester');
    expect(chargeEstimee(ex('sans', ['quadriceps'], { modeCharge: 'sans_charge' }), 200, false, 8)).toBeUndefined();
  });

  it('dit depuis quand', () => {
    const now = new Date('2026-12-22T12:00:00Z');
    expect(depuisQuand('2026-12-19T10:00:00Z', now)).toBe('fait il y a 3 j');
    expect(depuisQuand('2026-11-15T10:00:00Z', now)).toBe('fait il y a 5 sem.');
    expect(depuisQuand(undefined, now)).toBe('jamais fait');
  });
});
