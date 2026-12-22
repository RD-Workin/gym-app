// Aperçu d'une séance : ce qui t'attend aujourd'hui (charge proposée) et ce que la séance apporte à tes muscles
// sur 7 jours, avec les muscles délaissés. Demande de Romain (2026-12-22), maquette validée.
import type { BlocModele, Exercice, Id, Serie } from '../../core/types';
import { SERIES_PAR_DEFAUT } from '../modeles/avis';
import { formatSerie } from './logique';
import type { Proposition, SerieRef } from './progressionCharge';

/** Séries dures prévues par muscle : 1 pour le muscle principal, 0,5 pour les autres (même règle que Progrès). */
export function apportParMuscle(blocs: Pick<BlocModele, 'exerciceId' | 'seriesCibles'>[], exercices: Map<Id, Pick<Exercice, 'groupesMusculaires'>>): Map<string, number> {
  const acc = new Map<string, number>();
  for (const b of blocs) {
    const g = exercices.get(b.exerciceId)?.groupesMusculaires ?? [];
    const n = b.seriesCibles ?? SERIES_PAR_DEFAUT;
    g.forEach((m, i) => acc.set(m, (acc.get(m) ?? 0) + n * (i === 0 ? 1 : 0.5)));
  }
  return acc;
}

/**
 * Muscles délaissés : travaillés en muscle principal au moins 3 séances sur les 60 derniers jours, mais plus
 * depuis `seuilJours` jours. Le plus longtemps délaissé d'abord.
 */
export function musclesDelaisses(
  series: Pick<Serie, 'exerciceId' | 'seanceId' | 'faiteLe' | 'type'>[],
  exercices: Map<Id, Pick<Exercice, 'groupesMusculaires'>>,
  maintenant: Date,
  seuilJours = 10,
): { groupe: string; jours: number }[] {
  const depuis = new Date(maintenant.getTime() - 60 * 864e5).toISOString();
  const seances = new Map<string, Set<Id>>();
  const dernier = new Map<string, string>();
  for (const s of series) {
    if (s.faiteLe < depuis || s.type === 'echauffement') continue;
    const g = exercices.get(s.exerciceId)?.groupesMusculaires[0];
    if (!g) continue;
    if (!seances.has(g)) seances.set(g, new Set());
    seances.get(g)!.add(s.seanceId);
    if (s.faiteLe > (dernier.get(g) ?? '')) dernier.set(g, s.faiteLe);
  }
  return [...seances]
    .filter(([, ids]) => ids.size >= 3)
    .map(([groupe]) => ({ groupe, jours: Math.floor((maintenant.getTime() - new Date(dernier.get(groupe)!).getTime()) / 864e5) }))
    .filter((m) => m.jours >= seuilJours)
    .sort((a, b) => b.jours - a.jours);
}

export interface ObjectifJour {
  texte: string;
  monte: boolean;
}

const lourde = (l: SerieRef[]) => l.reduce<SerieRef | undefined>((m, s) => (!m || (s.chargeKg ?? 0) > (m.chargeKg ?? 0) ? s : m), undefined);
const total = (l: SerieRef[]) => l.reduce((t, s) => t + (s.dureeSec ?? s.reps), 0);

/**
 * « ▲ 72,5 kg × 6 » quand la charge (ou les reps à charge égale) monte par rapport à la dernière fois,
 * sinon « = 25 kg × 9 » (même charge) ou la charge proposée telle quelle (baisse, recalcul).
 */
export function objectifDuJour(p: Proposition | null, derniere: SerieRef[] | undefined): ObjectifJour | null {
  if (!p?.series.length) return null;
  const a = lourde(p.series)!;
  const texte = formatSerie({ ...a, modeCharge: a.modeCharge });
  const b = derniere?.length ? lourde(derniere.filter((s) => s.type !== 'echauffement')) : undefined;
  if (!b) return { texte, monte: false };
  const ca = a.chargeKg ?? 0;
  const cb = b.chargeKg ?? 0;
  if (ca > cb + 1e-9 || (Math.abs(ca - cb) < 1e-9 && total(p.series) > total(derniere!))) return { texte: `▲ ${texte}`, monte: true };
  if (Math.abs(ca - cb) < 1e-9) return { texte: `= ${texte}`, monte: false };
  return { texte, monte: false };
}
