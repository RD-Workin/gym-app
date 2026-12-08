import { describe, expect, it } from 'vitest';
import { dureeSeanceSec, ecartMedianSec } from '../../src/features/seance/logique';
import type { ModeCharge } from '../../src/core/types';
import { cran, lirePlage, objectifDesBlocs, objectifDesSeries, plageDuBloc, proposer, resumeProposition, type SerieRef } from '../../src/features/seance/progressionCharge';

const s = (reps: number, chargeKg: number, modeCharge: ModeCharge = 'total'): SerieRef => ({ reps, chargeKg, type: 'travail', modeCharge });
const hyp = lirePlage('8-10')!;
const base = { mode: 'total' as ModeCharge, pas: 2.5, plage: hyp, nbSeries: 3 };

describe('objectif et plage', () => {
  it('objectif d’après la moyenne des reps', () => {
    expect(objectifDesSeries([s(5, 100), s(5, 100), s(4, 100)])).toBe('force');
    expect(objectifDesSeries([s(10, 60), s(8, 60)])).toBe('hypertrophie');
    expect(objectifDesSeries([s(20, 20)])).toBe('endurance');
    expect(objectifDesSeries([{ reps: 0, dureeSec: 45, type: 'travail' }])).toBe('tenu');
    expect(objectifDesSeries([{ ...s(8, 40), type: 'echauffement' }])).toBeUndefined();
  });
  it('plage de la cible seulement (le repos ne compte plus)', () => {
    expect(lirePlage('3-5')).toEqual({ min: 3, max: 5, objectif: 'force' });
    expect(lirePlage('12')).toEqual({ min: 12, max: 12, objectif: 'hypertrophie' });
    expect(plageDuBloc({ reposSec: 180 } as never)).toBeUndefined();
    expect(plageDuBloc({ repsCibles: '3-5' })).toMatchObject({ objectif: 'force' });
  });
  it('objectif d’une séance type : la majorité de ses cibles', () => {
    expect(objectifDesBlocs([{ repsCibles: '3-5' }, { repsCibles: '4-6' }, { repsCibles: '10-12' }])).toBe('force');
    expect(objectifDesBlocs([{ repsCibles: '8-10' }, {}])).toBe('hypertrophie');
    expect(objectifDesBlocs([])).toBe('hypertrophie');
  });
  it('cran ≈ 2,5 % arrondi au pas, au moins un pas', () => {
    expect(cran(60, 2.5)).toBe(2.5);
    expect(cran(200, 2.5)).toBe(5);
    expect(cran(12, 1)).toBe(1);
  });
});

describe('proposition du jour (double progression)', () => {
  it('sans historique : rien', () => {
    expect(proposer({ ...base, historique: [] })).toBeNull();
  });
  it('haut de la plage partout : +1 cran, bas de la plage', () => {
    const p = proposer({ ...base, historique: [[s(10, 60), s(10, 60), s(10, 60)]] })!;
    expect(p.decision).toBe('monter');
    expect(p.series.map((x) => [x.chargeKg, x.reps])).toEqual([[62.5, 8], [62.5, 8], [62.5, 8]]);
    expect(resumeProposition(p)).toBe('62,5 kg · 8-8-8');
  });
  it('dans la plage : même charge, +1 rep par série sans dépasser le haut', () => {
    const p = proposer({ ...base, historique: [[s(10, 60), s(9, 60), s(8, 60)]] })!;
    expect(p.decision).toBe('reps');
    expect(p.series.map((x) => [x.chargeKg, x.reps])).toEqual([[60, 10], [60, 10], [60, 9]]);
  });
  it('moins de séries que la cible la dernière fois : pas de montée', () => {
    expect(proposer({ ...base, historique: [[s(10, 60), s(10, 60)]] })!.decision).toBe('reps');
  });
  it('une série sous la plage : même charge, viser le bas', () => {
    const p = proposer({ ...base, historique: [[s(9, 60), s(8, 60), s(6, 60)]] })!;
    expect(p.decision).toBe('retenter');
    expect(p.series.map((x) => [x.chargeKg, x.reps])).toEqual([[60, 8], [60, 8], [60, 8]]);
  });
  it('deux séances de suite sous la plage : −10 %', () => {
    const p = proposer({ ...base, historique: [[s(8, 60), s(6, 60), s(6, 60)], [s(8, 60), s(7, 60), s(6, 60)]] })!;
    expect(p.decision).toBe('baisser');
    expect(p.series[0]).toMatchObject({ chargeKg: 55, reps: 8 });
  });
  it('séance force la dernière fois, masse aujourd’hui : comparée à la dernière séance de masse', () => {
    const p = proposer({ ...base, historique: [[s(5, 80), s(5, 80), s(4, 80)], [s(10, 60), s(10, 60), s(10, 60)]] })!;
    expect(p.decision).toBe('monter');
    expect(p.series[0]).toMatchObject({ chargeKg: 62.5, reps: 8 });
  });
  it('aucune séance du même objectif : recalcul depuis le 1RM, ~2 reps en réserve', () => {
    // 80 × 5 → 1RM ≈ 93,3 ; 8 + 2 reps → 70 kg.
    const p = proposer({ ...base, historique: [[s(5, 80), s(5, 80), s(5, 80)]] })!;
    expect(p.decision).toBe('recalcul');
    expect(p.series.map((x) => [x.chargeKg, x.reps])).toEqual([[70, 8], [70, 8], [70, 8]]);
  });
  it('pyramide : chaque série garde son écart de charge', () => {
    const p = proposer({ ...base, historique: [[s(10, 28), s(10, 28), s(10, 26)]], mode: 'par_main', pas: 1 })!;
    expect(p.series.map((x) => x.chargeKg)).toEqual([29, 29, 27]);
  });
  it('lest : le cran porte sur la charge réelle (poids du corps + lest)', () => {
    const p = proposer({ ...base, mode: 'lest', pas: 1, poidsCorporelKg: 80, historique: [[s(10, 0, 'lest'), s(10, 0, 'lest'), s(10, 0, 'lest')]] })!;
    expect(p.series[0]).toMatchObject({ chargeKg: 2, reps: 8 });
    expect(resumeProposition(p)).toBe('+2 kg de lest · 8-8-8');
  });
  it('aide (lest négatif) : moins d’aide quand la plage est atteinte', () => {
    const p = proposer({ ...base, mode: 'lest', pas: 1, poidsCorporelKg: 80, historique: [[s(10, -20, 'lest'), s(10, -20, 'lest'), s(10, -20, 'lest')]] })!;
    expect(p.series[0].chargeKg).toBe(-19);
  });
  it('sans charge : on continue en reps au-delà de la plage', () => {
    const p = proposer({ ...base, mode: 'sans_charge', pas: 1, historique: [[s(10, 0, 'sans_charge'), s(10, 0, 'sans_charge'), s(10, 0, 'sans_charge')]] })!;
    expect(p.series.map((x) => x.reps)).toEqual([11, 11, 11]);
    expect(resumeProposition(p)).toBe('11-11-11');
  });
  it('en secondes : +5 s jusqu’au haut de la plage', () => {
    const t = (d: number): SerieRef => ({ reps: 0, dureeSec: d, chargeKg: undefined, type: 'travail', modeCharge: 'sans_charge' });
    const p = proposer({ mode: 'sans_charge', pas: 1, enSecondes: true, plage: lirePlage('30-45 s', true), nbSeries: 2, historique: [[t(40), t(30)]] })!;
    expect(p.series.map((x) => x.dureeSec)).toEqual([45, 35]);
  });
  it('sans cible (séance libre), une seule séance : refaire la même pour valider la charge', () => {
    const p = proposer({ mode: 'total', pas: 2.5, historique: [[s(12, 50), s(10, 50)]] })!;
    expect(p.decision).toBe('valider');
    expect(p.series.map((x) => [x.chargeKg, x.reps])).toEqual([[50, 12], [50, 10]]);
  });
  it('sans cible : mêmes reps à la même charge deux fois de suite → un cran, mêmes reps', () => {
    const p = proposer({ mode: 'total', pas: 2.5, historique: [[s(10, 50), s(9, 50)], [s(10, 50), s(9, 50)]] })!;
    expect(p.decision).toBe('monter');
    expect(p.series.map((x) => [x.chargeKg, x.reps])).toEqual([[52.5, 10], [52.5, 9]]);
  });
  it('sans cible : 3 séries aux mêmes reps à la même charge → un cran dès la première séance', () => {
    const p = proposer({ mode: 'total', pas: 2.5, historique: [[s(8, 60), s(8, 60), s(8, 60)]] })!;
    expect(p.decision).toBe('monter');
    expect(p.series.map((x) => [x.chargeKg, x.reps])).toEqual([[62.5, 8], [62.5, 8], [62.5, 8]]);
    expect(p.raison).toMatch(/^Tu as fait 8 reps ou plus sur 3 séries à 60 kg/);
    // Reps en baisse sur les séries lourdes, ou seulement 2 séries à cette charge : pas encore.
    expect(proposer({ mode: 'total', pas: 2.5, historique: [[s(10, 60), s(8, 60), s(7, 60)]] })!.decision).toBe('valider');
    expect(proposer({ mode: 'total', pas: 2.5, historique: [[s(10, 55), s(8, 60), s(8, 60)]] })!.decision).toBe('valider');
  });
  it('sans cible : charge changée ou reps en baisse → on valide encore', () => {
    expect(proposer({ mode: 'total', pas: 2.5, historique: [[s(10, 52.5), s(9, 52.5)], [s(10, 50), s(9, 50)]] })!.decision).toBe('valider');
    expect(proposer({ mode: 'total', pas: 2.5, historique: [[s(9, 50), s(9, 50)], [s(10, 50), s(9, 50)]] })!.decision).toBe('valider');
  });
});

describe('durées d’après les heures des séries notées', () => {
  const a = (iso: string) => ({ faiteLe: `2026-12-08T${iso}Z` });
  it('durée de séance = première → dernière série', () => {
    expect(dureeSeanceSec([a('10:00:00'), a('10:45:30'), a('10:02:00')])).toBe(2730);
    expect(dureeSeanceSec([a('10:00:00')])).toBeUndefined();
  });
  it('temps par série = écart médian, pauses > 10 min ignorées, 10 écarts au moins', () => {
    const seance = Array.from({ length: 12 }, (_, i) => a(`10:${String(i * 2).padStart(2, '0')}:00`));
    expect(ecartMedianSec([[...seance, a('11:30:00')]])).toBe(120);
    expect(ecartMedianSec([seance.slice(0, 5)])).toBeUndefined();
  });
});
