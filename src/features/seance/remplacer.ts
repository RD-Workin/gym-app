// Remplacer un exercice en séance (machine prise, matériel absent) : exercices pour les mêmes muscles, avec leur charge.
// Demande de Romain (2026-12-22) : « proposer directement une alternative au lieu de retirer l'exo et d'en ajouter un ».
import { unRmEstime, uniteCharge, signeLest } from '../../core/calculs';
import { db } from '../../core/db';
import type { Exercice, Id, Serie } from '../../core/types';
import { suggererCharge } from '../saisie/suggestion';
import { formatSerie, pasCharge } from './logique';

export interface Alternative {
  exercice: Exercice;
  /** Dernière séance de cet exercice (séries de travail), si déjà fait. */
  derniere?: Serie[];
  derniereLe?: string;
  /** Libellé de charge : « 95 kg × 8 » (déjà fait) ou « ≈ 60 kg à tester » (estimation). */
  charge?: string;
  connu: boolean;
}

/** Ressemblance de deux listes de muscles : le muscle principal compte double. */
function score(cible: string[], autre: string[]): number {
  if (!cible.length || !autre.length) return 0;
  let s = 0;
  if (autre.includes(cible[0])) s += 2;
  if (autre[0] === cible[0]) s += 1;
  for (const g of cible.slice(1)) if (autre.includes(g)) s += 0.5;
  return s;
}

/**
 * Exercices qui remplacent `cible` : le muscle principal de la cible doit être travaillé.
 * Ordre : déjà faits d'abord (le plus récent en premier), puis les plus proches en muscles, favoris, nom.
 */
export function trierAlternatives(
  cible: Exercice,
  tous: Exercice[],
  derniereLe: Map<Id, string>,
  exclus: Set<Id>,
  n = 4,
): Exercice[] {
  const g = cible.groupesMusculaires;
  const corps = (e: Exercice) => Number(cible.equipement !== 'poids_du_corps' && e.equipement === 'poids_du_corps');
  return tous
    .filter((e) => !e.archive && e.id !== cible.id && !exclus.has(e.id) && score(g, e.groupesMusculaires) >= 2)
    .sort(
      (a, b) =>
        Number(derniereLe.has(b.id)) - Number(derniereLe.has(a.id)) ||
        (derniereLe.get(b.id) ?? '').localeCompare(derniereLe.get(a.id) ?? '') ||
        score(g, b.groupesMusculaires) - score(g, a.groupesMusculaires) ||
        Number(!!b.favori) - Number(!!a.favori) ||
        // Même matériel d'abord (barre → barre), et en salle les exercices au poids du corps (maison, parc) en dernier.
        Number(b.equipement === cible.equipement) - Number(a.equipement === cible.equipement) ||
        corps(a) - corps(b) ||
        a.nom.localeCompare(b.nom),
    )
    .slice(0, n);
}

/** Série la plus lourde (charge effective), à reps égales la plus longue. */
function plusLourde(series: Serie[], poids?: number): Serie | undefined {
  return [...series].sort((a, b) => (unRmEstime(b, poids) ?? b.chargeKg ?? 0) - (unRmEstime(a, poids) ?? a.chargeKg ?? 0) || b.reps - a.reps)[0];
}

/**
 * Libellé de charge pour un exercice jamais fait : estimation prudente depuis la force de l'exercice remplacé
 * (même muscle), comme la charge suggérée d'un nouvel exercice (× 0,7).
 */
export function chargeEstimee(e: Exercice, refUnRm: number | undefined, memeEquipement: boolean, reps: number, poids?: number): string | undefined {
  if (refUnRm == null || e.modeCharge === 'sans_charge' || e.enSecondes) return undefined;
  const s = suggererCharge({ points: [], reps, mode: e.modeCharge, pas: pasCharge(e.equipement), poidsCorporelKg: poids, autres: [{ unRm: refUnRm, memeEquipement }] });
  if (!s) return undefined;
  const v = s.chargeKg.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
  return `≈ ${e.modeCharge === 'lest' ? signeLest(s.chargeKg) : ''}${v} ${uniteCharge(e.modeCharge)} à tester`;
}

/** Charge les alternatives d'un exercice, avec leur dernière séance ou une charge estimée. */
export async function chargerAlternatives(cible: Exercice, exclus: Set<Id>, reps: number, poids?: number): Promise<Alternative[]> {
  const tous = await db.exercices.toArray();
  const travail = (s: Serie) => s.type !== 'echauffement';
  // Dernière fois de chaque exercice candidat (index exerciceId+faiteLe : une requête par muscle proche, pas toute la base).
  const proches = tous.filter((e) => e.id !== cible.id && score(cible.groupesMusculaires, e.groupesMusculaires) >= 2);
  const dernieres = new Map<Id, Serie[]>();
  const derniereLe = new Map<Id, string>();
  await Promise.all(
    [cible, ...proches].map(async (e) => {
      const s = (await db.series.where('[exerciceId+faiteLe]').between([e.id, ''], [e.id, '\uffff']).toArray()).filter(travail);
      if (!s.length) return;
      const dernier = s.reduce((m, x) => (x.faiteLe > m.faiteLe ? x : m));
      const seance = s.filter((x) => x.seanceId === dernier.seanceId);
      dernieres.set(e.id, seance);
      derniereLe.set(e.id, dernier.faiteLe);
    }),
  );
  const refSerie = plusLourde(dernieres.get(cible.id) ?? [], poids);
  const refUnRm = refSerie ? (unRmEstime(refSerie, poids) ?? undefined) : undefined;
  return trierAlternatives(cible, tous, derniereLe, exclus).map((exercice) => {
    const derniere = dernieres.get(exercice.id);
    const top = derniere && plusLourde(derniere, poids);
    return top
      ? { exercice, derniere, derniereLe: derniereLe.get(exercice.id), charge: formatSerie(top), connu: true }
      : { exercice, charge: chargeEstimee(exercice, refUnRm, exercice.equipement === cible.equipement, reps, poids), connu: false };
  });
}

/** « fait il y a 3 j », « il y a 5 sem. », « jamais fait ». */
export function depuisQuand(iso: string | undefined, maintenant = new Date()): string {
  if (!iso) return 'jamais fait';
  const j = Math.floor((maintenant.getTime() - new Date(iso).getTime()) / 864e5);
  if (j <= 0) return 'fait aujourd’hui';
  if (j === 1) return 'fait hier';
  if (j < 14) return `fait il y a ${j} j`;
  if (j < 60) return `fait il y a ${Math.round(j / 7)} sem.`;
  return `fait il y a ${Math.round(j / 30)} mois`;
}
