// Accès aux données des exercices (propriétaire : 03-exercices).
import { estStandard, nomAttributs, trouverVariante, type Attributs } from '../../core/variantes';
import { db } from '../../core/db';
import { maintenant, nouvelId } from '../../core/ids';
import type { Exercice, ModeCharge, Variante } from '../../core/types';
import { VISUELS_DEPART, type EntreeCatalogue } from '../../data/catalogue';
import { basculerEnSecondes, semblerTenu } from '../../core/duree';

export type BrouillonExercice = Pick<Exercice, 'nom' | 'equipement' | 'modeCharge' | 'groupesMusculaires' | 'reglagesMachine' | 'note' | 'enSecondes' | 'suiviHauteur' | 'materiels' | 'prises'>;

/** Minuscules sans accents, pour la recherche. */
export const normaliser = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Nom tapé dans la recherche, repris par « Créer » (fiche nouvel exercice). */
let nomPropose = '';
export const proposerNom = (nom: string) => {
  nomPropose = nom.trim();
};
export const prendreNomPropose = () => {
  const n = nomPropose;
  nomPropose = '';
  return n;
};

export const tousLesExercices = () => db.exercices.orderBy('nom').toArray();

export const exerciceEtVariantes = async (id: string) => ({
  exercice: await db.exercices.get(id),
  variantes: await db.variantes.where('exerciceId').equals(id).sortBy('nom'),
});

const nettoyer = (b: BrouillonExercice): BrouillonExercice => ({
  ...b,
  nom: b.nom.trim(),
  reglagesMachine: b.reglagesMachine?.trim() || undefined,
  note: b.note?.trim() || undefined,
  enSecondes: b.enSecondes || undefined,
});

export async function creerExercice(b: BrouillonExercice): Promise<string> {
  const t = maintenant();
  const id = nouvelId();
  await db.exercices.add({ ...nettoyer(b), id, archive: false, creeLe: t, modifieLe: t });
  return id;
}

export async function modifierExercice(id: string, b: BrouillonExercice) {
  await db.transaction('rw', db.exercices, db.series, db.reglages, async () => {
    const avant = await db.exercices.get(id);
    // Renommer un exercice de départ ne doit pas lui faire perdre son visuel.
    const depart = avant && VISUELS_DEPART[avant.nom];
    if (depart && !(await liensCatalogue())[id]) await lierAuCatalogue(id, depart);
    await db.exercices.update(id, { ...nettoyer(b), modifieLe: maintenant() });
    // Passage reps ↔ secondes : les séries déjà notées suivent.
    if (!!avant?.enSecondes !== !!b.enSecondes) await basculerEnSecondes(id, !!b.enSecondes);
  });
}

/** Nombre de séries déjà notées pour un exercice (avertissement avant de passer en secondes). */
export const nbSeries = (exerciceId: string) => db.series.where('exerciceId').equals(exerciceId).count();

// Lien exercice → entrée du catalogue (visuel, explications), stocké dans `reglages`.
const CLE_LIENS = 'liensCatalogue';
export type Liens = Record<string, string>;

export const liensCatalogue = async (): Promise<Liens> => ((await db.reglages.get(CLE_LIENS))?.valeur as Liens) ?? {};

export async function lierAuCatalogue(exerciceId: string, catalogueId: string | null) {
  const liens = { ...(await liensCatalogue()) };
  if (catalogueId) liens[exerciceId] = catalogueId;
  else delete liens[exerciceId];
  await db.reglages.put({ cle: CLE_LIENS, valeur: liens });
}

/** Entrée du catalogue d'un exercice : lien explicite, sinon exercice de départ, sinon même nom. */
export function idCatalogue(ex: Pick<Exercice, 'id' | 'nom'>, liens: Liens, parNom?: Map<string, string>): string | undefined {
  return liens[ex.id] ?? VISUELS_DEPART[ex.nom] ?? parNom?.get(normaliser(ex.nom));
}

const modeDe = (eq: Exercice['equipement']): ModeCharge => (eq === 'halteres' ? 'par_main' : eq === 'poids_du_corps' ? 'lest' : 'total');

export async function ajouterDepuisCatalogue(c: EntreeCatalogue): Promise<string> {
  return db.transaction('rw', db.exercices, db.reglages, async () => {
    // Plank, Side Bridge… : en secondes d'emblée.
    const id = await creerExercice({ nom: c.nom, equipement: c.eq, modeCharge: modeDe(c.eq), groupesMusculaires: [...c.p, ...c.s], enSecondes: semblerTenu(c.nom) || undefined });
    await lierAuCatalogue(id, c.id);
    return id;
  });
}

/** Favori : `undefined` plutôt que `false` (le champ disparaît). */
export const basculerFavori = (id: string, favori: boolean) =>
  db.exercices.update(id, { favori: favori || undefined, modifieLe: maintenant() });

/** exerciceId → date ISO de la dernière série (tri « Derniers faits »). */
export async function derniersUsages(): Promise<Map<string, string>> {
  const m = new Map<string, string>();
  await db.series.each((s) => {
    const v = m.get(s.exerciceId);
    if (!v || s.faiteLe > v) m.set(s.exerciceId, s.faiteLe);
  });
  return m;
}

export const masquerExercice = (id: string, archive: boolean) =>
  db.exercices.update(id, { archive, modifieLe: maintenant() });

export async function ajouterVariante(exerciceId: string, nom: string): Promise<void> {
  const t = maintenant();
  const v: Variante = { id: nouvelId(), exerciceId, nom: nom.trim(), creeLe: t, modifieLe: t };
  await db.variantes.add(v);
}

/** Version (matériel, prise, exécution) : la variante qui a exactement ces attributs, créée au besoin. '' = version standard. */
export async function obtenirVersion(exerciceId: string, a: Attributs): Promise<string> {
  if (estStandard(a)) return '';
  return db.transaction('rw', db.variantes, async () => {
    const vs = await db.variantes.where('exerciceId').equals(exerciceId).toArray();
    const deja = trouverVariante(vs, a);
    if (deja) return deja.id;
    const t = maintenant();
    const v: Variante = {
      id: nouvelId(),
      exerciceId,
      nom: nomAttributs(a),
      ...(a.execution ? { execution: a.execution.trim() } : {}),
      ...(a.materiel ? { materiel: a.materiel } : {}),
      ...(a.prise ? { prise: a.prise } : {}),
      creeLe: t,
      modifieLe: t,
    };
    await db.variantes.add(v);
    return v.id;
  });
}

/** Une variante déjà utilisée par des séries n'est pas supprimée. */
export async function supprimerVariante(id: string): Promise<boolean> {
  return db.transaction('rw', db.variantes, db.series, async () => {
    const utilisee = await db.series.filter((s) => s.varianteId === id).count();
    if (utilisee > 0) return false;
    await db.variantes.delete(id);
    return true;
  });
}
