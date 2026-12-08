// Types du schéma v1. Source de vérité : docs/modele-donnees.md (propriétaire : 01-architecture).

export type Id = string;
export type IsoDate = string;

export type Equipement = 'barre' | 'halteres' | 'machine' | 'poulie' | 'poids_du_corps' | 'kettlebell' | 'autre';
export type ModeCharge = 'total' | 'par_main' | 'lest' | 'sans_charge';
export type TypeSerie = 'travail' | 'echauffement' | 'degressive' | 'echec';

interface Horodatage {
  creeLe: IsoDate;
  modifieLe: IsoDate;
}

export interface Exercice extends Horodatage {
  id: Id;
  nom: string;
  equipement: Equipement;
  modeCharge: ModeCharge;
  groupesMusculaires: string[];
  reglagesMachine?: string;
  /** Photo de référence (JPEG ~1080 px, v2). Hors CSV ; base64 dans l'export JSON. */
  photo?: Blob;
  note?: string;
  /** Favori : en haut des listes (champ optionnel, non indexé). */
  favori?: boolean;
  /** Se mesure en secondes tenues (gainage, dead hang…) au lieu de répétitions. Absent = en reps. Non indexé. */
  enSecondes?: boolean;
  /** Noter la hauteur atteinte et l'explosivité (tractions…). Absent = d'après le nom (`suitHauteur`, core/hauteur.ts). Non indexé. */
  suiviHauteur?: boolean;
  /** Matériels proposés comme versions (curl : barre, haltères, poulie, machine). Absent = d'après le nom (core/variantes.ts). Non indexé. */
  materiels?: Equipement[];
  /** Prises proposées, la première = standard (curl : supination, marteau, pronation). Absent = d'après le nom. Non indexé. */
  prises?: string[];
  archive: boolean;
}

export interface Variante extends Horodatage {
  id: Id;
  exerciceId: Id;
  /** Nom affiché, « haltères · marteau » pour une combinaison (core/variantes.ts). */
  nom: string;
  /** Ce qui distingue cette version de la standard (absent partout = ancienne variante, le nom fait foi). Non indexés. */
  execution?: string;
  materiel?: Equipement;
  prise?: string;
  note?: string;
}

export interface BlocModele {
  id: Id;
  supersetId?: Id;
  exerciceId: Id;
  varianteId?: Id;
  /** Tractions… : séries explosives prévues (prérempli en séance). Non indexé. */
  explosif?: boolean;
  seriesCibles?: number;
  repsCibles?: string;
  reposSec?: number;
  note?: string;
}

export interface Modele extends Horodatage {
  id: Id;
  nom: string;
  blocs: BlocModele[];
  archive: boolean;
  /** Type choisi dans « Composer ma séance » (push, pull, jambes, full, autre) ; sinon déduit du nom et du contenu. */
  type?: string;
  /** Nom du modèle de départ dont il vient (Push, Pull…), pour « Revenir au modèle d'origine ». */
  origine?: string;
  /** Couleur choisie (clé de COULEURS_SEANCE : bleu, violet…). */
  couleur?: string;
  /** Position dans la liste rangée par l'utilisateur (absent : après, par nom). */
  rang?: number;
  /** Mise « De côté » : tout en bas, repliée, jamais proposée en « À faire ensuite ». */
  deCote?: boolean;
}

export interface Contexte {
  temperatureC?: number;
  source?: 'auto' | 'manuel';
  lieu?: string;
  poidsCorporelKg?: number;
}

export interface Seance extends Horodatage {
  id: Id;
  modeleId?: Id;
  debut: IsoDate;
  fin?: IsoDate;
  contexte: Contexte;
  note?: string;
}

export interface Serie extends Horodatage {
  id: Id;
  seanceId: Id;
  exerciceId: Id;
  varianteId?: Id;
  /** Passage de l'exercice dans la séance (id du bloc du plan) : une séance peut faire deux fois le même exercice
   * (tractions explosives au début, lestées à la fin). Absent (anciennes séries, saisie rapide) = un seul passage. Non indexé. */
  blocId?: Id;
  ordre: number;
  supersetId?: Id;
  chargeKg?: number;
  modeCharge: ModeCharge;
  /** Répétitions ; 0 pour une série en durée (voir `dureeSec`). */
  reps: number;
  /** Série tenue (gainage, dead hang…) : durée en secondes. Présent = série en durée, `reps` vaut alors 0. */
  dureeSec?: number;
  /** Hauteur atteinte (tractions…) : position de la barre sur le haut du corps, 0 = yeux … 100 = nombril (core/hauteur.ts). */
  hauteur?: number;
  /** Répétitions explosives (montée la plus rapide possible). */
  explosif?: boolean;
  rir?: number;
  type: TypeSerie;
  reglagesMachine?: string;
  note?: string;
  faiteLe: IsoDate;
}

/** Mesure suivie par un objectif : mêmes valeurs que la courbe de progression (charge effective). */
/** serie = « N reps à X kg » (charge telle que notée) ; duree = secondes tenues (meilleure série). */
export type MesureObjectif = 'serie' | 'un_rm' | 'charge_max' | 'reps' | 'duree';

/** Objectif fixé sur un exercice (v3), ex. 1RM estimé 100 kg au développé couché. */
export interface Objectif extends Horodatage {
  id: Id;
  exerciceId: Id;
  /** Variante suivie ; absent = la version standard (ou toutes si l'exercice n'a que des variantes). */
  varianteId?: Id;
  mesure: MesureObjectif;
  /** kg pour serie, un_rm et charge_max ; répétitions pour reps ; secondes pour duree. */
  cible: number;
  /** Nombre de reps visé à la charge `cible` (mesure serie uniquement). */
  reps?: number;
  /** Date visée, jour AAAA-MM-JJ (facultatif). */
  echeance?: string;
  /** Première fois que la cible a été atteinte (toast déjà montré). */
  atteintLe?: IsoDate;
}

export interface Reglage {
  cle: string;
  valeur: unknown;
}
