import { describe, expect, it } from 'vitest';
import type { Serie } from '../../core/types';
import type { PointSeance } from './calculs';
import { evolution, forceEstimee, lisser, maxParSemaine, recordsParPlage, repsPossibles, theilSen, zoneDesSeries, pointsForce, precedenteMemeZone } from './analyse';

const J = 864e5;
const t0 = new Date('2026-09-07T10:00:00Z').getTime(); // un lundi
let n = 0;
const serie = (p: Partial<Serie>): Serie => ({
  id: `s${++n}`,
  seanceId: 'x',
  exerciceId: 'dc',
  ordre: n,
  modeCharge: 'total',
  type: 'travail',
  reps: 5,
  chargeKg: 100,
  faiteLe: '',
  creeLe: '',
  modifieLe: '',
  ...p,
});
const point = (jour: number, series: Serie[], poidsKg?: number): PointSeance => ({
  seanceId: `j${jour}`,
  date: new Date(t0 + jour * J).toISOString(),
  unRm: null,
  chargeMax: null,
  volume: 0,
  dureeMax: null,
  poidsInconnu: false,
  poidsKg,
  series,
});

describe('zoneDesSeries', () => {
  it('classe selon la moyenne des reps de travail', () => {
    expect(zoneDesSeries([serie({ reps: 5 }), serie({ reps: 5 }), serie({ reps: 4 })])).toBe('force');
    expect(zoneDesSeries([serie({ reps: 10 }), serie({ reps: 8 })])).toBe('masse');
    expect(zoneDesSeries([serie({ reps: 14 })])).toBe('masse');
    expect(zoneDesSeries([serie({ reps: 15 }), serie({ reps: 20 })])).toBe('endurance');
  });
  it('ignore l\'échauffement ; tenue = endurance', () => {
    expect(zoneDesSeries([serie({ reps: 15, type: 'echauffement' }), serie({ reps: 5 })])).toBe('force');
    expect(zoneDesSeries([serie({ reps: 0, dureeSec: 40 })])).toBe('endurance');
    expect(zoneDesSeries([serie({ type: 'echauffement' })])).toBeNull();
  });
});

describe('forceEstimee', () => {
  it('Epley sur reps + RIR (plafonné à 4), échec = RIR 0', () => {
    expect(repsPossibles({ reps: 5, rir: 2, type: 'travail' })).toBe(7);
    expect(repsPossibles({ reps: 5, rir: 9, type: 'travail' })).toBe(9);
    expect(repsPossibles({ reps: 5, rir: 2, type: 'echec' })).toBe(5);
    expect(forceEstimee(serie({ reps: 5, rir: 1 }))).toBeCloseTo(120);
    expect(forceEstimee(serie({ reps: 1 }))).toBe(100);
  });
  it('rien au-delà de 10 reps possibles, ni pour dégressive, échauffement ou tenue', () => {
    expect(forceEstimee(serie({ reps: 8, rir: 3 }))).toBeNull();
    expect(forceEstimee(serie({ reps: 10 }))).not.toBeNull();
    expect(forceEstimee(serie({ type: 'degressive' }))).toBeNull();
    expect(forceEstimee(serie({ type: 'echauffement' }))).toBeNull();
    expect(forceEstimee(serie({ reps: 0, dureeSec: 30 }))).toBeNull();
  });
  it('lest ou poids du corps sans poids connu : rien', () => {
    expect(forceEstimee(serie({ modeCharge: 'lest', chargeKg: 4, reps: 5 }))).toBeNull();
    expect(forceEstimee(serie({ modeCharge: 'sans_charge', reps: 5 }))).toBeNull();
  });
  it('lest : poids du corps + lest', () => {
    expect(forceEstimee(serie({ modeCharge: 'lest', chargeKg: 10, reps: 1 }), 80)).toBe(90);
  });
});

describe('pointsForce', () => {
  it('prend la meilleure série et la zone de chaque séance', () => {
    const pts = pointsForce([point(0, [serie({ reps: 5, chargeKg: 100 }), serie({ reps: 3, chargeKg: 110 })]), point(3, [serie({ reps: 10, chargeKg: 75 })])]);
    expect(pts[0].force).toBeCloseTo(110 * 1.1);
    expect(pts[0].zone).toBe('force');
    expect(pts[1].zone).toBe('masse');
    expect(precedenteMemeZone(pts, 1)).toBeUndefined();
  });
});

describe('lisser', () => {
  it('une séance très légère ne fait pas plonger la tendance (borne ±8 %)', () => {
    const l = lisser([0, 3, 7, 10, 14].map((d, i) => ({ t: t0 + d * J, v: i === 3 ? 60 : 100 })));
    expect(Math.min(...l.map((p) => p.v))).toBeGreaterThan(96);
  });
  it('coupe après une pause de plus de 21 jours', () => {
    const l = lisser([{ t: t0, v: 100 }, { t: t0 + 3 * J, v: 100 }, { t: t0 + 40 * J, v: 90 }, { t: t0 + 43 * J, v: 92 }]);
    expect(l[2].rupture).toBe(true);
    expect(l[2].v).toBe(91);
  });
});

describe('theilSen et evolution', () => {
  it('pente robuste malgré un point aberrant', () => {
    const pts = [0, 7, 14, 21, 28].map((d) => ({ t: t0 + d * J, v: 100 + d / 7 }));
    pts[2].v = 60;
    expect(theilSen(pts)).toBeCloseTo(1 / 7);
  });
  it('alternance force / volume : stable, pas en baisse', () => {
    // Force estimée qui oscille (séances force plus hautes que les séances volume), sans vraie tendance.
    const pts = Array.from({ length: 16 }, (_, i) => ({ t: t0 + i * 3.5 * J, v: i % 2 ? 96 : 100 }));
    expect(evolution(pts)!.etat).toBe('stable');
  });
  it('hausse réelle détectée, en semaines', () => {
    const pts = Array.from({ length: 16 }, (_, i) => ({ t: t0 + i * 3.5 * J, v: 100 + i * 0.6 + (i % 2 ? -3 : 0) }));
    const e = evolution(pts)!;
    expect(e.etat).toBe('hausse');
    expect(e.semaines).toBe(8);
  });
  it('pas assez de données : null', () => {
    expect(evolution([{ t: t0, v: 100 }, { t: t0 + 7 * J, v: 110 }])).toBeNull();
  });
  it('maxParSemaine garde le meilleur de chaque semaine', () => {
    expect(maxParSemaine([{ t: t0, v: 1 }, { t: t0 + 2 * J, v: 3 }, { t: t0 + 8 * J, v: 2 }]).map((p) => p.v)).toEqual([3, 2]);
  });
});

describe('recordsParPlage', () => {
  it('meilleure charge par plage, dégressives exclues', () => {
    const r = recordsParPlage([
      point(0, [serie({ reps: 5, chargeKg: 100 }), serie({ reps: 10, chargeKg: 80 })]),
      point(3, [serie({ reps: 6, chargeKg: 105 }), serie({ reps: 12, chargeKg: 90, type: 'degressive' })]),
    ]);
    expect(r.map((x) => [x.plage.cle, x.charge])).toEqual([
      ['4-6', 105],
      ['7-10', 80],
    ]);
  });
});

describe('normaliserZones', () => {
  it('alternance force / masse décalées : tendance sans dents de scie, au niveau Force', async () => {
    const { normaliserZones } = await import('./analyse');
    const pts = Array.from({ length: 20 }, (_, i) => ({ t: t0 + i * 3.5 * J, v: i % 2 ? 90 : 100, zone: (i % 2 ? 'masse' : 'force') as 'masse' | 'force' }));
    const l = lisser(normaliserZones(pts)).slice(4).map((p) => p.v);
    const lBrut = lisser(pts).slice(4).map((p) => p.v);
    // Écart entre deux points consécutifs de la tendance : bien plus faible qu'avec les valeurs brutes.
    const saut = (xs: number[]) => Math.max(...xs.slice(1).map((v, i) => Math.abs(v - xs[i])));
    expect(saut(l)).toBeLessThan(saut(lBrut) / 4);
    expect(l.at(-1)!).toBeGreaterThan(98);
  });
});

describe('seriesDuresParMuscle', () => {
  it('compte 1 pour le muscle principal, 0,5 pour les autres, RIR > 4 exclu', async () => {
    const { seriesDuresParMuscle } = await import('./analyse');
    const ex = new Map([['dc', { groupesMusculaires: ['pectoraux', 'triceps'] }]]);
    const r = seriesDuresParMuscle([serie({ faiteLe: '2026-12-01' }), serie({ faiteLe: '2026-12-01', type: 'degressive' }), serie({ faiteLe: '2026-12-01', rir: 6 }), serie({ faiteLe: '2026-12-01', type: 'echauffement' })], ex, '2026-11-30');
    expect(r).toEqual([{ groupe: 'pectoraux', series: 1.5 }, { groupe: 'triceps', series: 0.75 }]);
  });
});

describe('seanceDuMemeTypeAvant', () => {
  it('dernière séance du même type au moins N mois avant', async () => {
    const { seanceDuMemeTypeAvant } = await import('./analyse');
    const pts = [point(0, [serie({ reps: 5 })]), point(10, [serie({ reps: 10 })]), point(20, [serie({ reps: 5 })]), point(100, [serie({ reps: 5 })])];
    expect(seanceDuMemeTypeAvant(pts, 'force', pts[3].date, 2)?.seanceId).toBe('j20');
    expect(seanceDuMemeTypeAvant(pts, 'masse', pts[3].date, 2)?.seanceId).toBe('j10');
    expect(seanceDuMemeTypeAvant(pts, 'force', pts[3].date, 6)).toBeNull();
  });
});
