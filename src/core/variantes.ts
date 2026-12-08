// Versions d'un exercice : variante d'exécution, matériel et prise. Partagé : séance (04), progression (05), fiche (03), export (06).
// Une version = une combinaison (ex. curl « haltères · marteau ») = une ligne `variantes` : ses séries, sa dernière fois
// et ses records sont suivis à part, pour ne comparer que des perfs comparables. La version standard n'a pas de ligne.
import type { Equipement, Exercice, ModeCharge, Variante } from './types';

/** Dips : la version standard, ce sont les barres parallèles (la variante « barre droite » est suivie à part). */
export const sontDipsAuxBarres = (nom: string) => /\bdips?\b/i.test(nom) && !/chaise|banc|bench/i.test(nom);

/** Variante ajoutée aux dips (bibliothèque de départ et correctif des installations existantes). */
export const VARIANTE_DIPS_BARRE_DROITE = 'barre droite';

export const LIBELLES_MATERIEL: Record<Equipement, string> = {
  barre: 'barre',
  halteres: 'haltères',
  poulie: 'poulie',
  machine: 'machine',
  kettlebell: 'kettlebell',
  poids_du_corps: 'poids du corps',
  autre: 'autre',
};
/** Matériels proposables comme version (le poids du corps et « autre » restent des exercices à part). */
export const MATERIELS_POSSIBLES: Equipement[] = ['halteres', 'barre', 'poulie', 'machine', 'kettlebell'];
/** Prises proposables (la première de la liste d'un exercice est sa prise standard). */
export const PRISES_POSSIBLES = ['supination', 'marteau', 'pronation', 'neutre', 'large', 'serrée'];

const sansAccents = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export const estCurlBras = (nom: string) => {
  const n = sansAccents(nom);
  return /curl/.test(n) && !/leg|jambe|nordic|ischio|poignet|wrist/.test(n);
};

/** Matériels possibles d'après le nom (curl, élévations, écarté…) ; [] = pas de choix de matériel. */
export function materielsParDefaut(nom: string): Equipement[] {
  const n = sansAccents(nom);
  if (estCurlBras(nom)) return ['barre', 'halteres', 'poulie', 'machine'];
  if (/elevation|lateral|raise|oiseau|reverse fly/.test(n)) return ['halteres', 'poulie', 'machine'];
  if (/ecarte|\bfly\b|butterfly|pec deck/.test(n)) return ['halteres', 'poulie', 'machine'];
  if (/triceps|extension|barre au front|skull|kickback/.test(n) && !/leg|jambe|lombaire|dos/.test(n)) return ['halteres', 'barre', 'poulie'];
  if (/shrug|haussement/.test(n)) return ['halteres', 'barre', 'machine'];
  if (/developpe (militaire|epaules?)|shoulder press|overhead press/.test(n)) return ['barre', 'halteres', 'machine'];
  return [];
}

/** Prises possibles d'après le nom ; la première est la prise standard. */
export function prisesParDefaut(nom: string): string[] {
  return estCurlBras(nom) && !/marteau|hammer/i.test(nom) ? ['supination', 'marteau', 'pronation'] : [];
}

/** Variantes d'exécution proposées d'office (en plus de celles créées par l'utilisateur). */
export function executionsParDefaut(nom: string): string[] {
  const n = sansAccents(nom);
  if (/developpe (couche|incline|decline)|bench press/.test(n)) return ['pause sur les pecs'];
  // Tractions : pause menton au-dessus de la barre (le pendant de la pause sur les pecs au développé couché).
  if (/traction|pull[- ]?up|chin[- ]?up/.test(n) && !/australienne|inversee/.test(n)) return ['pause en haut'];
  return [];
}

type AvecNom = Pick<Exercice, 'nom'> & Partial<Pick<Exercice, 'equipement' | 'materiels' | 'prises'>>;

/** Matériels proposés pour l'exercice (choix de la fiche, sinon d'après le nom), matériel de l'exercice en premier. */
export function materielsDe(e: AvecNom, variantes: Variante[] = []): Equipement[] {
  const l = [...(e.materiels ?? materielsParDefaut(e.nom))];
  for (const v of variantes) {
    const m = attributsDe(v).materiel;
    if (m && !l.includes(m)) l.push(m);
  }
  if (!l.length) return [];
  const std = e.equipement && e.equipement !== 'poids_du_corps' && e.equipement !== 'autre' ? e.equipement : undefined;
  const r = std ? [std, ...l.filter((m) => m !== std)] : l;
  return r.length >= 2 ? r : [];
}

/** Prises proposées (la première = standard) ; [] = pas de choix de prise. */
export function prisesDe(e: AvecNom, variantes: Variante[] = []): string[] {
  const l = [...(e.prises ?? prisesParDefaut(e.nom))];
  for (const v of variantes) {
    const p = attributsDe(v).prise;
    if (p && !l.includes(p)) l.push(p);
  }
  return l.length >= 2 ? l : [];
}

export interface Attributs {
  execution?: string;
  materiel?: Equipement;
  prise?: string;
}

/** Ce qui distingue la variante de la version standard. Anciennes variantes (nom seul) : « machine » = matériel, « marteau » = prise, sinon exécution. */
export function attributsDe(v: Pick<Variante, 'nom' | 'execution' | 'materiel' | 'prise'>): Attributs {
  if (v.execution || v.materiel || v.prise) return { execution: v.execution, materiel: v.materiel, prise: v.prise };
  const n = v.nom.trim().toLowerCase();
  const m = (Object.keys(LIBELLES_MATERIEL) as Equipement[]).find((k) => MATERIELS_POSSIBLES.includes(k) && LIBELLES_MATERIEL[k] === n);
  if (m) return { materiel: m };
  if (PRISES_POSSIBLES.includes(n)) return { prise: n };
  return { execution: v.nom.trim() };
}

/** Nom d'une version : « haltères · marteau · pause sur les pecs » (parties non standard seulement). */
export const nomAttributs = (a: Attributs) => [a.materiel && LIBELLES_MATERIEL[a.materiel], a.prise, a.execution].filter(Boolean).join(' · ');

const memes = (a: Attributs, b: Attributs) => (a.execution ?? '').toLowerCase() === (b.execution ?? '').toLowerCase() && (a.materiel ?? '') === (b.materiel ?? '') && (a.prise ?? '') === (b.prise ?? '');

export const estStandard = (a: Attributs) => !a.execution && !a.materiel && !a.prise;

export function trouverVariante(variantes: Variante[], a: Attributs): Variante | undefined {
  return variantes.find((v) => memes(attributsDe(v), a));
}

/** Variantes d'exécution proposées : celles de l'exercice par défaut + celles déjà créées (sans doublon). */
export function executionsDe(e: Pick<Exercice, 'nom'>, variantes: Variante[]): string[] {
  const l = [...executionsParDefaut(e.nom)];
  for (const v of variantes) {
    const x = attributsDe(v).execution;
    if (x && !l.some((y) => y.toLowerCase() === x.toLowerCase())) l.push(x);
  }
  return l;
}

/** Nom de la version standard : « Barres parallèles » (dips), « Barre · supination » (curl), sinon « Standard ». */
export function nomStandard(e?: AvecNom, variantes: Variante[] = []): string {
  if (!e) return 'Standard';
  if (sontDipsAuxBarres(e.nom)) return 'Barres parallèles';
  const m = materielsDe(e, variantes)[0];
  const parts = [m && LIBELLES_MATERIEL[m], prisesDe(e, variantes)[0]].filter(Boolean);
  return parts.length ? majuscule(parts.join(' · ')) : 'Standard';
}

export const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Libellé complet d'une version, standard compris (« Haltères · supination »). */
export function nomVersion(e: AvecNom | undefined, v?: Variante, variantes: Variante[] = []): string {
  if (!v) return nomStandard(e, variantes);
  if (!e) return majuscule(v.nom);
  const a = attributsDe(v);
  const mats = materielsDe(e, variantes);
  const prs = prisesDe(e, variantes);
  const parts = [
    mats.length ? LIBELLES_MATERIEL[a.materiel ?? mats[0]] : a.materiel && LIBELLES_MATERIEL[a.materiel],
    prs.length ? (a.prise ?? prs[0]) : a.prise,
    a.execution,
  ].filter(Boolean);
  return majuscule(parts.join(' · '));
}

/** Exercice tel qu'il est fait avec cette version : matériel et mode de charge adaptés (haltères = par main). */
export function exerciceEnVersion<E extends Exercice>(e: E, v?: Pick<Variante, 'nom' | 'execution' | 'materiel' | 'prise'>): E {
  const m = v ? attributsDe(v).materiel : undefined;
  if (!m || m === e.equipement || (e.modeCharge !== 'total' && e.modeCharge !== 'par_main')) return m ? { ...e, equipement: m } : e;
  const modeCharge: ModeCharge = m === 'halteres' ? 'par_main' : 'total';
  return { ...e, equipement: m, modeCharge };
}

/** L'exercice propose de choisir sa version (au moins une dimension avec un choix). */
export const aDesVersions = (e: AvecNom, variantes: Variante[]) =>
  materielsDe(e, variantes).length > 0 || prisesDe(e, variantes).length > 0 || executionsDe(e, variantes).length > 0;
