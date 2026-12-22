import { describe, expect, it } from 'vitest';
import { apportParMuscle, musclesDelaisses, objectifDuJour } from '../../src/features/seance/apercu';
import type { Proposition, SerieRef } from '../../src/features/seance/progressionCharge';

const ex = new Map([
  ['dc', { groupesMusculaires: ['pectoraux', 'triceps'] }],
  ['crunch', { groupesMusculaires: ['abdos'] }],
  ['curl', { groupesMusculaires: ['biceps'] }],
]);
const s = (chargeKg: number, reps: number): SerieRef => ({ chargeKg, reps, modeCharge: 'total', type: 'travail' });
const prop = (series: SerieRef[]): Proposition => ({ series, decision: 'monter', raison: '', objectif: 'hypertrophie' });

describe('aperçu de séance', () => {
  it('compte les séries prévues par muscle (1 principal, 0,5 secondaire)', () => {
    const a = apportParMuscle([{ exerciceId: 'dc', seriesCibles: 4 }, { exerciceId: 'crunch' }], ex);
    expect(Object.fromEntries(a)).toEqual({ pectoraux: 4, triceps: 2, abdos: 3 });
  });

  it('repère un muscle travaillé souvent mais plus depuis 10 jours', () => {
    const now = new Date('2026-12-22T12:00:00Z');
    const series = [
      ...['2026-11-20', '2026-11-27', '2026-12-08'].map((d, i) => ({ exerciceId: 'crunch', seanceId: `a${i}`, faiteLe: `${d}T10:00:00Z`, type: 'travail' as const })),
      ...['2026-12-01', '2026-12-10', '2026-12-20'].map((d, i) => ({ exerciceId: 'dc', seanceId: `b${i}`, faiteLe: `${d}T10:00:00Z`, type: 'travail' as const })),
      { exerciceId: 'curl', seanceId: 'c', faiteLe: '2026-11-01T10:00:00Z', type: 'travail' as const },
    ];
    expect(musclesDelaisses(series, ex, now)).toEqual([{ groupe: 'abdos', jours: 14 }]);
  });

  it('objectif du jour : ▲ si la charge monte, = à charge égale, rien sinon', () => {
    expect(objectifDuJour(prop([s(72.5, 6), s(72.5, 6)]), [s(70, 8), s(70, 8)])).toEqual({ texte: '▲ 72,5 kg × 6', monte: true });
    expect(objectifDuJour(prop([s(70, 9), s(70, 9)]), [s(70, 8), s(70, 8)])).toEqual({ texte: '▲ 70 kg × 9', monte: true });
    expect(objectifDuJour(prop([s(70, 8), s(70, 8)]), [s(70, 8), s(70, 8)])).toEqual({ texte: '= 70 kg × 8', monte: false });
    expect(objectifDuJour(prop([s(63, 8)]), [s(70, 5)])).toEqual({ texte: '63 kg × 8', monte: false });
    expect(objectifDuJour(null, [s(70, 5)])).toBeNull();
  });
});
