// Logique de la séance en cours (propriétaire : 04-seance).
// Toute saisie est écrite tout de suite dans IndexedDB : fermer l'app ne perd rien.
import Dexie from 'dexie';
import { db } from '../../core/db';
import { maintenant, nouvelId } from '../../core/ids';
import { fmtDuree, signeLest, uniteCharge } from '../../core/calculs';
import { suitHauteur } from '../../core/hauteur';
import type { BlocModele, Exercice, Id, Modele, ModeCharge, Seance, Serie, TypeSerie } from '../../core/types';
import { remplirContexte } from '../contexte/contexte';
import { lancement } from '../../anim/lancement';
import { hexCouleur } from '../modeles/rangement';

/** État de l'écran gardé dans `reglages` (clé ci-dessous) : plan, exercice affiché. */
export interface PlanSeance {
  seanceId: Id;
  blocs: BlocModele[];
  actif: number;
  /** Échauffement accepté pour un bloc : séries à faire avant les séries de travail. */
  echauffement?: { blocId: Id; etapes: EtapeEchauffement[] };
  /** Blocs dont l'échauffement proposé a été passé (ou fini) : on ne le repropose pas. */
  echauffementPasse?: Id[];
  /** Blocs dont la version (matériel, prise, variante) a été reprise de la dernière fois. */
  versionAuto?: Id[];
  /** Exercice ouvert (saisie) ; absent = liste des exercices, où l'on choisit le suivant dans l'ordre qu'on veut. */
  ouvert?: boolean;
  /** Blocs rangés dans « Faits » à la main (« J'ai fini cet exercice »), même sans toutes leurs séries cibles. */
  finis?: Id[];
  /** Exercices remplacés aujourd'hui (« Remplacer ») : id du bloc → exercice d'origine. La séance type ne change pas. */
  remplaces?: Record<Id, Id>;
}

export const CLE_PLAN = 'seance.plan';

export async function lirePlan(seance: Seance): Promise<PlanSeance> {
  const r = await db.reglages.get(CLE_PLAN);
  const plan = r?.valeur as PlanSeance | undefined;
  if (plan && plan.seanceId === seance.id) return plan;
  // Plan absent (ancienne version, autre appareil) : reconstruit depuis le modèle et les séries faites.
  const modele = seance.modeleId ? await db.modeles.get(seance.modeleId) : undefined;
  const blocs = [...(modele?.blocs ?? [])];
  const series = await db.series.where('seanceId').equals(seance.id).sortBy('ordre');
  for (const s of series) {
    if (!blocs.some((b) => b.exerciceId === s.exerciceId)) {
      blocs.push({ id: nouvelId(), exerciceId: s.exerciceId, supersetId: s.supersetId });
    }
  }
  const p: PlanSeance = { seanceId: seance.id, blocs, actif: 0 };
  await ecrirePlan(p);
  return p;
}

export const ecrirePlan = (p: PlanSeance) => db.reglages.put({ cle: CLE_PLAN, valeur: p });

/** `blocs` : exercices de départ d'une séance libre (« Refaire cette séance »), sinon ceux du modèle. */
export async function demarrerSeance(modele?: Modele, blocs?: BlocModele[]): Promise<Id> {
  const enCours = await db.seances.filter((s) => !s.fin).first();
  if (enCours) return enCours.id;
  // Lancement animé (09) pendant l'écriture en base : la séance s'affiche quand il se termine.
  const nb = (blocs ?? modele?.blocs ?? []).length;
  const anim = lancement({ titre: modele?.nom ?? 'Séance libre', detail: nb ? `C'est parti · ${nb} exercice${nb > 1 ? 's' : ''}` : "C'est parti", couleur: hexCouleur(modele?.couleur) });
  const t = maintenant();
  const precedente = await db.seances.orderBy('debut').reverse().first();
  const seance: Seance = {
    id: nouvelId(),
    modeleId: modele?.id,
    debut: t,
    contexte: precedente?.contexte.poidsCorporelKg ? { poidsCorporelKg: precedente.contexte.poidsCorporelKg } : {},
    creeLe: t,
    modifieLe: t,
  };
  await db.transaction('rw', db.seances, db.reglages, async () => {
    await db.seances.add(seance);
    await ecrirePlan({ seanceId: seance.id, blocs: (blocs ?? modele?.blocs ?? []).map((b) => ({ ...b })), actif: 0 });
  });
  void remplirContexte(seance.id);
  await anim;
  return seance.id;
}

export async function terminerSeance(seanceId: Id): Promise<'terminee' | 'supprimee'> {
  const n = await db.series.where('seanceId').equals(seanceId).count();
  await db.transaction('rw', db.seances, db.reglages, async () => {
    if (n === 0) await db.seances.delete(seanceId);
    else await db.seances.update(seanceId, { fin: maintenant(), modifieLe: maintenant() });
    await db.reglages.delete(CLE_PLAN);
  });
  return n === 0 ? 'supprimee' : 'terminee';
}

export async function supprimerSeance(seanceId: Id) {
  await db.transaction('rw', db.seances, db.series, db.reglages, async () => {
    await db.series.where('seanceId').equals(seanceId).delete();
    await db.seances.delete(seanceId);
    const p = (await db.reglages.get(CLE_PLAN))?.valeur as PlanSeance | undefined;
    if (p?.seanceId === seanceId) await db.reglages.delete(CLE_PLAN);
  });
}

export interface Saisie {
  chargeKg?: number;
  reps: number;
  /** Série tenue (exercice en secondes) : durée en secondes, `reps` vaut alors 0. */
  dureeSec?: number;
  /** Tractions… : hauteur atteinte (0 = yeux … 100 = nombril) et répétitions explosives. */
  hauteur?: number;
  explosif?: boolean;
  rir?: number;
  type: TypeSerie;
  modeCharge: ModeCharge;
  reglagesMachine?: string;
}

export async function enregistrerSerie(seanceId: Id, bloc: BlocModele, saisie: Saisie, existante?: Serie): Promise<Serie | undefined> {
  const t = maintenant();
  if (existante) {
    // Champs facultatifs absents de la saisie : on les efface aussi de la série (Dexie ignore les clés absentes).
    await db.series.update(existante.id, { dureeSec: undefined, hauteur: undefined, explosif: undefined, ...saisie, modifieLe: t });
    return;
  }
  const dernier = await db.series.where('seanceId').equals(seanceId).reverse().sortBy('ordre');
  const serie: Serie = {
    id: nouvelId(),
    seanceId,
    exerciceId: bloc.exerciceId,
    varianteId: bloc.varianteId,
    blocId: bloc.id,
    supersetId: bloc.supersetId,
    ordre: (dernier[0]?.ordre ?? 0) + 1,
    ...saisie,
    faiteLe: t,
    creeLe: t,
    modifieLe: t,
  };
  await db.series.add(serie);
  return serie;
}

/**
 * Séries de travail de la dernière séance (hors séance courante) qui contient cet exercice.
 * `varianteId` fourni ('' = version standard) : seulement cette variante (dips barre droite ≠ barres parallèles).
 */
export async function derniereFois(exerciceId: Id, saufSeanceId?: Id, varianteId?: Id | '', rang?: number): Promise<Serie[]> {
  const memeVariante = (s: Serie) => varianteId === undefined || (s.varianteId ?? '') === varianteId;
  const recentes = await db.series
    .where('[exerciceId+faiteLe]')
    .between([exerciceId, Dexie.minKey], [exerciceId, Dexie.maxKey])
    .reverse()
    .filter((s) => s.seanceId !== saufSeanceId && memeVariante(s))
    .limit(1)
    .toArray();
  const seanceId = recentes[0]?.seanceId;
  if (!seanceId) return [];
  const toutes = await db.series.where('seanceId').equals(seanceId).sortBy('ordre');
  return duPassage(
    toutes.filter((s) => s.exerciceId === exerciceId && s.type !== 'echauffement' && memeVariante(s)),
    rang,
  );
}

/**
 * Même exercice fait deux fois dans une séance (tractions explosives, puis lestées) : séries regroupées par passage
 * (`blocId`), dans l'ordre de la séance. Séries sans `blocId` (anciennes) : un seul passage.
 */
export function passages(series: Serie[]): Serie[][] {
  const parPassage = new Map<string, Serie[]>();
  for (const s of [...series].sort((a, b) => a.ordre - b.ordre)) {
    const cle = s.blocId ?? '';
    if (!parPassage.has(cle)) parPassage.set(cle, []);
    parPassage.get(cle)!.push(s);
  }
  return [...parPassage.values()];
}

/** `rang` (0 = 1er passage) donné quand la séance du jour fait plusieurs fois l'exercice : on compare au passage de même rang. */
export function duPassage(series: Serie[], rang?: number): Serie[] {
  if (rang == null) return series;
  const p = passages(series);
  return p.length > 1 ? p[Math.min(rang, p.length - 1)] : series;
}

/** Premier nombre de « 8-10 », « 12 », « 30-45 s », sinon `undefined`. */
export const repsDepuisCible = (cible?: string) => {
  const m = cible?.match(/\d+/);
  return m ? Number(m[0]) : undefined;
};

/**
 * Valeurs préremplies pour la prochaine série : la série de même rang la dernière fois
 * (ex. S2 = 8 × 70 si c'était S2 la semaine d'avant). Si la charge a été changée aujourd'hui
 * sur la série précédente, on garde la charge du jour avec les reps de la dernière fois.
 * Sans dernière fois : la série d'avant dans cette séance, sinon la cible du modèle.
 */
export function preremplir(exercice: Exercice | undefined, bloc: BlocModele, faites: Serie[], avant: Serie[], echauffement?: EtapeEchauffement[]): Saisie {
  const modeCharge = exercice?.modeCharge ?? 'total';
  const duree = !!exercice?.enSecondes;
  // Échauffement accepté et pas fini : la prochaine série est l'étape suivante.
  const etape = echauffement?.[faites.filter((s) => s.type === 'echauffement').length];
  if (etape && !faites.some((s) => s.type !== 'echauffement')) {
    return { chargeKg: etape.chargeKg, reps: etape.reps, type: 'echauffement', modeCharge };
  }
  // L'échauffement ne sert pas de référence : la 1re série de travail reprend la charge de travail d'avant.
  const travail = faites.filter((s) => s.type !== 'echauffement');
  const n = travail.length;
  const precJour = travail[n - 1];
  const memeRang = avant[n];
  let ref: Pick<Serie, 'chargeKg' | 'reps' | 'dureeSec' | 'modeCharge' | 'reglagesMachine' | 'hauteur' | 'explosif'> | undefined = memeRang ?? precJour ?? avant[avant.length - 1];
  if (memeRang && precJour && avant[n - 1] && precJour.chargeKg !== avant[n - 1].chargeKg) {
    ref = { ...memeRang, chargeKg: precJour.chargeKg, reglagesMachine: precJour.reglagesMachine ?? memeRang.reglagesMachine };
  }
  if (duree) {
    // Exercice tenu : la durée de la dernière fois, sinon la cible (« 30-45 s » → 30 s), sinon 30 s.
    return {
      chargeKg: ref?.chargeKg ?? (modeCharge === 'sans_charge' ? undefined : 0),
      reps: 0,
      dureeSec: ref?.dureeSec ?? repsDepuisCible(bloc.repsCibles) ?? 30,
      type: 'travail',
      modeCharge: ref?.modeCharge ?? modeCharge,
      reglagesMachine: ref?.reglagesMachine,
    };
  }
  return {
    chargeKg: ref?.chargeKg ?? (modeCharge === 'sans_charge' ? undefined : 0),
    reps: (ref?.dureeSec == null ? ref?.reps : undefined) || repsDepuisCible(bloc.repsCibles) || 10,
    type: 'travail',
    modeCharge: ref?.modeCharge ?? modeCharge,
    reglagesMachine: ref?.reglagesMachine,
    // Tractions : même hauteur visée et même style que la série de référence.
    ...(suitHauteur(exercice) && ref?.hauteur != null ? { hauteur: ref.hauteur } : {}),
    // Style prévu dans la séance type, sinon celui de la série de référence.
    ...(suitHauteur(exercice) && (bloc.explosif ?? ref?.explosif) ? { explosif: true } : {}),
  };
}

const kg = (v?: number) => (v == null ? '' : v.toLocaleString('fr-FR', { maximumFractionDigits: 2 }));

/** « 73 kg · 9-8-8-7 » ou « 70/73 kg · 10-8 » ; en durée : « 45-40-30 s » ou « +10 kg de lest · 30-25 s ». */
export function resumeSeries(series: Serie[]): string {
  if (!series.length) return '';
  const charges = [...new Set(series.map((s) => s.chargeKg))];
  const lest = series[0].modeCharge === 'lest';
  const unite = ` ${uniteCharge(series[0].modeCharge)}`;
  if (series.some((s) => s.dureeSec != null)) {
    const durees = `${series.map((s) => s.dureeSec ?? 0).join('-')} s`;
    if (charges.every((c) => !c) || series[0].modeCharge === 'sans_charge') return durees;
    return `${charges.map((c) => (lest && c != null ? signeLest(c) : '') + kg(c ?? 0)).join('/')}${unite} · ${durees}`;
  }
  // Lest à 0 partout : « sans lest » plutôt que « 0 kg de lest » (relecture 11).
  const ch = charges.every((c) => c == null) ? 'poids du corps' : lest && charges.every((c) => !c) ? 'sans lest' : charges.map((c) => (lest && c != null ? signeLest(c) : '') + kg(c)).join('/') + unite;
  return `${ch} · ${series.map((s) => s.reps).join('-')}`;
}

/** Une série en une ligne : « 20 kg × 10 », ou pour une série tenue « 45 s » / « 45 s · +10 kg de lest ». */
export function formatSerie(s: Pick<Serie, 'chargeKg' | 'modeCharge' | 'reps' | 'dureeSec'>): string {
  if (s.dureeSec != null) return s.modeCharge === 'sans_charge' || !s.chargeKg ? fmtDuree(s.dureeSec) : `${fmtDuree(s.dureeSec)} · ${formatCharge(s)}`;
  return `${formatCharge(s)} × ${s.reps}`;
}

/** « 3 séries de 8-10 reps », « 3 séries de 30-45 s » (exercice tenu). */
export const uniteCible = (enSecondes?: boolean) => (enSecondes ? 's' : 'reps');
/** Cible du modèle sans unité recopiée (« 30-45 s » → « 30-45 »), pour y ajouter la bonne. */
export const cibleSansUnite = (cible: string) => cible.replace(/\s*(s|sec|secondes?|reps?)\.?$/i, '').trim();

export const formatCharge = (s: Pick<Serie, 'chargeKg' | 'modeCharge'>) =>
  s.modeCharge === 'sans_charge' || s.chargeKg == null
    ? 'poids du corps'
    : `${s.modeCharge === 'lest' ? signeLest(s.chargeKg) : ''}${kg(s.chargeKg)} kg${s.modeCharge === 'lest' ? ' de lest' : s.modeCharge === 'par_main' ? '/main' : ''}`;

/** Groupes d'affichage : blocs consécutifs au même `supersetId` = un superset. */
export function groupes(blocs: BlocModele[]): number[][] {
  const g: number[][] = [];
  blocs.forEach((b, i) => {
    const prec = g[g.length - 1];
    if (prec && b.supersetId && blocs[prec[0]].supersetId === b.supersetId) prec.push(i);
    else g.push([i]);
  });
  return g;
}

export const dureeTexte = (sec: number) => {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
};

/* ---- Durées : d'après les heures où les séries sont notées (l'app ne gère pas le repos) ---- */
/** Durée d'une séance en secondes : de la première à la dernière série notée. `undefined` avec moins de 2 séries. */
export function dureeSeanceSec(series: Pick<Serie, 'faiteLe'>[]): number | undefined {
  if (series.length < 2) return undefined;
  const t = series.map((s) => new Date(s.faiteLe).getTime());
  return Math.round((Math.max(...t) - Math.min(...t)) / 1000);
}

/** Écart médian entre deux séries notées à la suite (20 s à 10 min : au-delà, c'est une pause ou un oubli). */
export function ecartMedianSec(seances: Pick<Serie, 'faiteLe'>[][]): number | undefined {
  const ecarts: number[] = [];
  for (const l of seances) {
    const t = l.map((s) => new Date(s.faiteLe).getTime()).sort((a, b) => a - b);
    for (let i = 1; i < t.length; i++) {
      const e = (t[i] - t[i - 1]) / 1000;
      if (e >= 20 && e <= 600) ecarts.push(e);
    }
  }
  if (ecarts.length < 10) return undefined;
  ecarts.sort((a, b) => a - b);
  return Math.round(ecarts[Math.floor(ecarts.length / 2)]);
}

/** Ton temps habituel par série, mesuré sur tes 10 dernières séances terminées. */
export async function tempsParSerieSec(): Promise<number | undefined> {
  const seances = await db.seances.orderBy('debut').reverse().filter((s) => !!s.fin).limit(10).toArray();
  const listes = await Promise.all(seances.map((s) => db.series.where('seanceId').equals(s.id).toArray()));
  return ecartMedianSec(listes);
}

/* ---- Objectifs : plages de reps (10-coach). Le repos n'est plus géré par l'app (demande de Romain, 2026-12-08). ---- */
export type Objectif = 'force' | 'hypertrophie' | 'endurance';
export const OBJECTIFS: Record<Objectif, { libelle: string; reps: string }> = {
  force: { libelle: 'Force', reps: '1-6' },
  // 10-coach (revue 2026-11-03) : 6-12 en pratique, 5-30 près de l'échec marchent aussi (Schoenfeld 2021, ACSM 2026) ;
  hypertrophie: { libelle: 'Hypertrophie', reps: '6-12' },
  endurance: { libelle: 'Endurance', reps: '15-20' },
};

/**
 * Progrès d'une série de travail par rapport à la série de même rang la dernière fois (bulle « Strava »).
 * Plus de charge (ou moins d'aide) d'abord, sinon plus de reps à charge égale. `undefined` sinon.
 */
export function progresVsDerniereFois(serie: Pick<Serie, 'chargeKg' | 'reps' | 'dureeSec' | 'type' | 'modeCharge'>, avant: Serie[], rang: number): string | undefined {
  if (serie.type === 'echauffement') return undefined;
  const ref = avant[rang];
  if (!ref) return undefined;
  const dc = Math.round(((serie.chargeKg ?? 0) - (ref.chargeKg ?? 0)) * 100) / 100;
  // Série tenue : plus de charge sans perdre plus d'un quart du temps, sinon plus de secondes à charge égale.
  if (serie.dureeSec != null || ref.dureeSec != null) {
    if (serie.dureeSec == null || ref.dureeSec == null) return undefined;
    if (serie.modeCharge !== 'sans_charge' && dc > 0 && serie.dureeSec >= ref.dureeSec * 0.75) {
      return `+${dc.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} kg vs la dernière fois`;
    }
    const dd = serie.dureeSec - ref.dureeSec;
    if (dd > 0 && dc >= 0) return `+${fmtDuree(dd)} vs la dernière fois`;
    return undefined;
  }
  if (serie.modeCharge !== 'sans_charge' && dc > 0 && serie.reps >= Math.max(1, ref.reps - 2)) {
    return `+${dc.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} kg vs la dernière fois`;
  }
  const dr = serie.reps - ref.reps;
  if (dr > 0 && dc >= 0) return `+${dr} rep${dr > 1 ? 's' : ''} vs la dernière fois`;
  return undefined;
}

/* ---- Échauffement proposé (pourcentages à valider par 10-coach) ---- */
export interface EtapeEchauffement {
  chargeKg: number;
  reps: number;
}
/**
 * Montée progressive vers la charge de travail : 40 % × 8, 60 % × 5, 80 % × 3.
 * Principe courant : quelques séries légères, reps en baisse quand la charge monte, sans fatigue avant
 * les séries de travail. Valeurs et sources à confirmer par 10-coach.
 */
// 10-coach : montée classique 40/60/80 % à reps décroissantes (Helms, Muscle & Strength Pyramid ; NSCA) :
// assez pour préparer articulations et système nerveux, trop peu pour fatiguer avant le travail.
export const ECHAUFFEMENT: { pourcentage: number; reps: number }[] = [
  { pourcentage: 0.4, reps: 8 },
  { pourcentage: 0.6, reps: 5 },
  { pourcentage: 0.8, reps: 3 },
];
/** Charge de travail sous laquelle on ne propose rien (une série légère suffit, l'utilisateur la fait de lui-même). */
const CHARGE_MIN_ECHAUFFEMENT = 20;
const BARRE_VIDE_KG = 20;

/** Pas de charge par équipement (barre, machine, poulie : 2,5 kg ; haltères et autres : 1 kg). */
export const pasCharge = (e?: Exercice['equipement']) => (e === 'barre' || e === 'machine' || e === 'poulie' ? 2.5 : 1);

/**
 * Séries d'échauffement pour une charge de travail : arrondies au pas de l'équipement, barre vide au minimum
 * à la barre, sans doublon ni étape aussi lourde que le travail. Vide si la charge est trop faible.
 */
export function etapesEchauffement(chargeTravailKg: number | undefined, equipement?: Exercice['equipement']): EtapeEchauffement[] {
  if (!chargeTravailKg || chargeTravailKg < CHARGE_MIN_ECHAUFFEMENT) return [];
  const pas = pasCharge(equipement);
  const min = equipement === 'barre' ? BARRE_VIDE_KG : pas;
  const etapes: EtapeEchauffement[] = [];
  for (const { pourcentage, reps } of ECHAUFFEMENT) {
    const c = Math.max(min, Math.round((chargeTravailKg * pourcentage) / pas) * pas);
    if (c >= chargeTravailKg) continue;
    const prec = etapes[etapes.length - 1];
    if (prec && c <= prec.chargeKg) continue;
    etapes.push({ chargeKg: Math.round(c * 100) / 100, reps });
  }
  return etapes;
}

/**
 * L'échauffement est proposé au premier exercice de la séance et à chaque exercice à la barre,
 * avec une charge de travail connue (pas de lest ni de poids du corps), avant toute série notée.
 */
export function echauffementAProposer(
  exercice: Exercice | undefined,
  premierExercice: boolean,
  faites: Serie[],
  chargeTravailKg: number | undefined,
): EtapeEchauffement[] {
  if (!exercice || faites.length || exercice.enSecondes) return [];
  if (exercice.modeCharge !== 'total' && exercice.modeCharge !== 'par_main') return [];
  if (!premierExercice && exercice.equipement !== 'barre') return [];
  return etapesEchauffement(chargeTravailKg, exercice.equipement);
}

export const CLE_ECHAUFFEMENT = 'seance.echauffement';
/** Réglage « Proposer un échauffement » (oui par défaut). */
export const echauffementActif = async () => (await db.reglages.get(CLE_ECHAUFFEMENT))?.valeur !== false;
export const reglerEchauffement = (actif: boolean) => db.reglages.put({ cle: CLE_ECHAUFFEMENT, valeur: actif });

/** Une série corrigée : `id` = série existante à mettre à jour ; sans `id` = série ajoutée. */
export interface LigneCorrigee {
  id?: Id;
  reps: number;
  chargeKg?: number;
  dureeSec?: number;
  hauteur?: number;
  explosif?: boolean;
}

/**
 * Corrige les séries d'un exercice dans une séance déjà enregistrée (séance libre, séance faite) :
 * met à jour celles gardées (même id : date, type, RIR conservés), supprime celles retirées, ajoute les nouvelles.
 * Une séance sans modèle, terminée, qui n'a plus aucune série est supprimée (rien à garder).
 */
export async function corrigerSeriesExercice(
  seanceId: Id,
  exerciceId: Id,
  lignes: LigneCorrigee[],
  opts: { modeCharge: ModeCharge; enSecondes?: boolean; varianteId?: Id },
): Promise<'corrigee' | 'seance_supprimee'> {
  const t = maintenant();
  const valides = lignes.filter((l) => (opts.enSecondes ? (l.dureeSec ?? 0) >= 1 : l.reps >= 1)).slice(0, 30);
  const sansCharge = opts.modeCharge === 'sans_charge';
  const valeurs = (l: LigneCorrigee) => ({
    chargeKg: sansCharge ? undefined : l.chargeKg,
    reps: opts.enSecondes ? 0 : l.reps,
    dureeSec: opts.enSecondes ? l.dureeSec : undefined,
    hauteur: opts.enSecondes ? undefined : l.hauteur,
    explosif: (!opts.enSecondes && l.explosif) || undefined,
  });
  return db.transaction('rw', db.seances, db.series, async () => {
    const toutes = await db.series.where('seanceId').equals(seanceId).toArray();
    const avant = toutes.filter((s) => s.exerciceId === exerciceId && (opts.varianteId === undefined || (s.varianteId ?? '') === opts.varianteId));
    const gardees = new Set(valides.map((l) => l.id).filter(Boolean));
    await db.series.bulkDelete(avant.filter((s) => !gardees.has(s.id)).map((s) => s.id));
    let ordre = toutes.reduce((m, x) => Math.max(m, x.ordre), 0);
    const modele = avant[0];
    for (const l of valides) {
      if (l.id && avant.some((s) => s.id === l.id)) {
        await db.series.update(l.id, { ...valeurs(l), modifieLe: t });
        continue;
      }
      await db.series.add({
        id: nouvelId(),
        seanceId,
        exerciceId,
        varianteId: opts.varianteId || modele?.varianteId || undefined,
        supersetId: modele?.supersetId,
        ordre: ++ordre,
        modeCharge: opts.modeCharge,
        ...valeurs(l),
        type: 'travail',
        faiteLe: modele?.faiteLe ?? t,
        creeLe: t,
        modifieLe: t,
      });
    }
    const seance = await db.seances.get(seanceId);
    if (seance && seance.fin && !seance.modeleId && (await db.series.where('seanceId').equals(seanceId).count()) === 0) {
      await db.seances.delete(seanceId);
      return 'seance_supprimee';
    }
    if (seance) await db.seances.update(seanceId, { modifieLe: t });
    return 'corrigee';
  });
}

/* ---- Durée habituelle d'une séance type, d'après les fois où tu l'as faite (demande de Romain, 2026-12-10) ---- */
/** Nombre de séances faites prises en compte pour la moyenne. */
export const SEANCES_MOYENNE = 5;
const DUREE_MIN_SEC = 10 * 60;
const DUREE_MAX_SEC = 3 * 3600;

/**
 * Durée moyenne (s) des dernières séances faites, de la plus récente à la plus ancienne. Écarte celles qui ne
 * ressemblent pas à une vraie séance : moins de la moitié des séries de travail prévues (séance abandonnée),
 * moins de 10 min ou plus de 3 h (oubli de terminer). `undefined` s'il n'en reste aucune.
 */
export function dureeMoyenneSec(faites: Pick<Serie, 'faiteLe' | 'type'>[][], seriesPrevues: number): { sec: number; n: number } | undefined {
  const durees: number[] = [];
  for (const series of faites) {
    if (durees.length >= SEANCES_MOYENNE) break;
    const travail = series.filter((s) => s.type !== 'echauffement').length;
    if (travail < seriesPrevues / 2) continue;
    const d = dureeSeanceSec(series);
    if (d == null || d < DUREE_MIN_SEC || d > DUREE_MAX_SEC) continue;
    durees.push(d);
  }
  if (!durees.length) return undefined;
  return { sec: Math.round(durees.reduce((a, b) => a + b, 0) / durees.length), n: durees.length };
}

/** Durée habituelle d'une séance type : moyenne de ses dernières séances terminées (voir `dureeMoyenneSec`). */
export async function dureeHabituelleSec(modeleId: string, seriesPrevues: number): Promise<{ sec: number; n: number } | undefined> {
  const seances = (await db.seances.where('modeleId').equals(modeleId).reverse().sortBy('debut')).filter((s) => !!s.fin).slice(0, 20);
  const listes = await Promise.all(seances.map((s) => db.series.where('seanceId').equals(s.id).toArray()));
  return dureeMoyenneSec(listes, seriesPrevues);
}
