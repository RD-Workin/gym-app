// Séances habituelles : les séances libres que l'on refait souvent (mêmes exercices), proposées comme modèle.
// Propriétaire : 04-seance. Sans IA : on compare les listes d'exercices (indice de Jaccard).
import type { Id } from '../../core/types';

/** Une séance faite, réduite à ses exercices (ordre de la séance, sans doublon). */
export interface SeanceResumee {
  id: Id;
  debut: string;
  modeleId?: Id;
  exercices: Id[];
}

export interface Habitude {
  /** Séances du groupe, la plus récente d'abord. */
  seances: SeanceResumee[];
  /** La plus récente : c'est elle qu'on relance. */
  derniere: SeanceResumee;
}

/** Part d'exercices communs (0 à 1) : communs / tous les exercices des deux séances. */
export function ressemblance(a: Id[], b: Id[]): number {
  const sa = new Set(a);
  const sb = new Set(b);
  let communs = 0;
  for (const x of sa) if (sb.has(x)) communs++;
  const tous = sa.size + sb.size - communs;
  return tous ? communs / tous : 0;
}

/** Au moins 60 % d'exercices communs : 4 exercices sur 5 identiques passent, 2 sur 3 non. */
export const SEUIL_MEME_SEANCE = 0.6;
/** Une séance type qui ressemble déjà à ce point couvre l'habitude : on ne la propose pas en double. */
export const SEUIL_DEJA_MODELE = 0.8;
const JOURS = 90;

/**
 * Habitudes repérées dans les séances libres des 90 derniers jours : au moins 2 séances d'au moins 2 exercices
 * qui se ressemblent. Une séance rejoint le groupe dont la séance la plus récente lui ressemble le plus.
 * Ordre : la moins récemment faite d'abord (rotation, comme les séances types).
 */
export function seancesHabituelles(
  seances: SeanceResumee[],
  modeles: { exercices: Id[] }[] = [],
  { maintenant = Date.now(), min = 2 }: { maintenant?: number; min?: number } = {},
): Habitude[] {
  const depuis = maintenant - JOURS * 86400000;
  const libres = seances
    .filter((s) => !s.modeleId && s.exercices.length >= 2 && new Date(s.debut).getTime() >= depuis)
    .sort((a, b) => b.debut.localeCompare(a.debut));
  const groupes: SeanceResumee[][] = [];
  for (const s of libres) {
    let meilleur: SeanceResumee[] | undefined;
    let score = SEUIL_MEME_SEANCE;
    for (const g of groupes) {
      const r = ressemblance(g[0].exercices, s.exercices);
      if (r >= score) {
        score = r;
        meilleur = g;
      }
    }
    if (meilleur) meilleur.push(s);
    else groupes.push([s]);
  }
  return groupes
    .filter((g) => g.length >= min)
    .filter((g) => !modeles.some((m) => ressemblance(m.exercices, g[0].exercices) >= SEUIL_DEJA_MODELE))
    .map((g) => ({ seances: g, derniere: g[0] }))
    .sort((a, b) => a.derniere.debut.localeCompare(b.derniere.debut));
}

/** L'habitude dont fait partie une séance, s'il y en a une. */
export const habitudeDe = (habitudes: Habitude[], seanceId: Id) => habitudes.find((h) => h.seances.some((s) => s.id === seanceId));
