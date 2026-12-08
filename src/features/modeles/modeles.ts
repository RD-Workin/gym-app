// Modèles de séance (propriétaire : 04-seance).
import { db } from '../../core/db';
import { maintenant, nouvelId } from '../../core/ids';
import type { BlocModele, Exercice, Id, Modele } from '../../core/types';
import type { SeanceResumee } from './habitudes';
import { demarrerSeance } from '../seance/logique';
import { BIBLIOTHEQUE, MODELES_DEPART, blocsDepart } from '../../data/bibliotheque';

export async function enregistrerModele(m: Omit<Modele, 'creeLe' | 'modifieLe'> & Partial<Modele>) {
  const t = maintenant();
  await db.modeles.put({ ...m, creeLe: m.creeLe ?? t, modifieLe: t } as Modele);
}

export const nouveauModele = (nom = ''): Modele => {
  const t = maintenant();
  return { id: nouvelId(), nom, blocs: [], archive: false, creeLe: t, modifieLe: t };
};

/**
 * Un bloc par exercice (ordre de la séance) ; séries = nombre fait. `avecReps` : reps = plage faite (séance type) ;
 * sans (« Refaire cette séance ») la séance reste libre, sans cible de reps.
 */
export async function blocsDepuisSeance(seanceId: Id, { avecReps = true }: { avecReps?: boolean } = {}): Promise<BlocModele[]> {
  const series = (await db.series.where('seanceId').equals(seanceId).sortBy('ordre')).filter((s) => s.type !== 'echauffement');
  const blocs: BlocModele[] = [];
  const supersets = new Map<string, string>();
  const vus = new Set<string>();
  for (const s of series) {
    // Un bloc par passage : le même exercice fait deux fois (explosives, puis lestées) donne deux blocs.
    const passage = (x: typeof s) => `${x.exerciceId}|${x.blocId ?? ''}`;
    if (vus.has(passage(s))) continue;
    vus.add(passage(s));
    const sx = series.filter((x) => passage(x) === passage(s));
    // Séries tenues : la plage de secondes (« 30-45 »), sinon la plage de reps.
    const vals = sx.map((x) => x.dureeSec ?? x.reps);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    let supersetId: string | undefined;
    if (s.supersetId) {
      if (!supersets.has(s.supersetId)) supersets.set(s.supersetId, nouvelId());
      supersetId = supersets.get(s.supersetId);
    }
    blocs.push({
      id: nouvelId(),
      exerciceId: s.exerciceId,
      varianteId: s.varianteId,
      explosif: sx.some((x) => x.explosif) || undefined,
      supersetId,
      seriesCibles: sx.length,
      ...(avecReps ? { repsCibles: min === max ? String(min) : `${min}-${max}` } : {}),
    });
  }
  return blocs;
}

export async function creerModeleDepuisSeance(seanceId: Id, nom: string): Promise<Id> {
  const m = { ...nouveauModele(nom), blocs: await blocsDepuisSeance(seanceId) };
  await db.modeles.add(m);
  return m.id;
}

/** Séances faites des 90 derniers jours, réduites à leurs exercices, et exercices des séances types (pour `seancesHabituelles`). */
export async function chargerHistoriqueHabitudes(): Promise<{ seances: SeanceResumee[]; modeles: { exercices: Id[] }[] }> {
  const depuis = new Date(Date.now() - 90 * 86400000).toISOString();
  const seances = await db.seances.where('debut').aboveOrEqual(depuis).filter((s) => !!s.fin).toArray();
  const series = seances.length ? await db.series.where('seanceId').anyOf(seances.map((s) => s.id)).toArray() : [];
  const parSeance = new Map<Id, typeof series>();
  for (const s of series) if (s.type !== 'echauffement') parSeance.set(s.seanceId, [...(parSeance.get(s.seanceId) ?? []), s]);
  const resumees = seances.map((s) => ({
    id: s.id,
    debut: s.debut,
    modeleId: s.modeleId,
    exercices: [...new Set((parSeance.get(s.id) ?? []).sort((a, b) => a.ordre - b.ordre).map((x) => x.exerciceId))],
  }));
  const modeles = (await db.modeles.filter((m) => !m.archive).toArray()).map((m) => ({ exercices: m.blocs.map((b) => b.exerciceId) }));
  return { seances: resumees, modeles };
}

/** Nom du modèle de départ d'un modèle (champ `origine`, ou même nom qu'un modèle de départ pour les installations d'avant). */
export const origineDe = (m: Pick<Modele, 'nom' | 'origine'>): string | undefined =>
  m.origine ?? (MODELES_DEPART.some((d) => d.nom === m.nom) ? m.nom : undefined);

/** Blocs du modèle de départ `origine`, reliés aux exercices de la bibliothèque par leur nom. Un exercice supprimé est sauté. */
export function blocsOrigine(origine: string, exercices: Pick<Exercice, 'id' | 'nom' | 'archive'>[]): BlocModele[] {
  const depart = MODELES_DEPART.find((d) => d.nom === origine);
  if (!depart) return [];
  const parNom = new Map(exercices.filter((x) => !x.archive).map((x) => [x.nom, x.id]));
  return blocsDepart(depart).flatMap((b) => {
    const nom = BIBLIOTHEQUE.find((x) => x.cle === b.cle)?.nom;
    const exerciceId = nom ? parNom.get(nom) : undefined;
    return exerciceId ? [{ id: nouvelId(), exerciceId, seriesCibles: b.series, repsCibles: b.reps }] : [];
  });
}

/** Mêmes exercices, dans le même ordre, avec les mêmes cibles (le repos, plus géré, ne compte pas). */
export const memesBlocs = (a: BlocModele[], b: BlocModele[]) =>
  a.length === b.length &&
  a.every((x, i) => x.exerciceId === b[i].exerciceId && x.seriesCibles === b[i].seriesCibles && x.repsCibles === b[i].repsCibles);

/**
 * « Refaire cette séance » : relance une séance faite comme modèle. Faite depuis une séance type (encore là) : cette séance type.
 * Sinon séance libre avec les mêmes exercices, dans le même ordre, et le même nombre de séries ; pas de cible de reps.
 */
export async function refaireSeance(seanceId: Id): Promise<Id> {
  const s = await db.seances.get(seanceId);
  const modele = s?.modeleId ? await db.modeles.get(s.modeleId) : undefined;
  if (modele && !modele.archive) return demarrerSeance(modele);
  return demarrerSeance(undefined, await blocsDepuisSeance(seanceId, { avecReps: false }));
}
