// Charge et reps proposées pour aujourd'hui, série par série (propriétaire : 04-seance, règles relues par 10-coach).
//
// Règle : double progression dans la plage de reps de la cible, en ne comparant qu'aux séances du même objectif
// (une séance de force ne sert pas de référence à une séance de masse, et inversement).
// - Toutes les séries au haut de la plage la dernière fois → charge + 1 cran (≈ 2,5 %, au moins le pas du matériel), reps au bas de la plage.
// - Toutes dans la plage → même charge, +1 rep par série (sans dépasser le haut).
// - Une série sous la plage → même charge, viser le bas de la plage ; deux séances de suite sous la plage → −10 %.
// - Objectif différent de la dernière fois → charge recalculée depuis le 1RM estimé récent, en gardant ~2 reps en réserve.
// Sans cible (séance libre) : mêmes reps sur 3 séries à la charge la plus lourde, ou deux séances identiques → un cran de plus (règle de Romain).
// Sources : ACSM 2009 (Ratamess et al., progression de 2-10 % quand la cible est dépassée), Plotkin 2022 (progresser
// en charge ou en reps donne des gains équivalents), ACSM 2026 (Currier et al.), Helms 2016 / Refalo 2023 (RIR 1-3),
// Schoenfeld 2021 (continuum des reps). Le consensus ne fixe pas un incrément unique : 2,5 % arrondi au pas est la position prudente.
import Dexie from 'dexie';
import { db } from '../../core/db';
import { unRmEstime, fmtDuree, signeLest, uniteCharge } from '../../core/calculs';
import type { BlocModele, Id, ModeCharge, Serie } from '../../core/types';
import { OBJECTIFS, duPassage, type Objectif } from './logique';
import { arrondirAuPas, chargePourReps, versChargeNotee } from '../saisie/suggestion';

export type ObjectifSeance = Objectif | 'tenu';

/** Objectif d'après un nombre de reps moyen (règle partagée avec l'écran Progrès) : ≤ 6 force, ≥ 15 endurance, sinon masse. */
export const objectifDesReps = (moyenne: number): Objectif => (moyenne <= 6 ? 'force' : moyenne >= 15 ? 'endurance' : 'hypertrophie');

/** Objectif d'une séance d'un exercice d'après ses séries de travail (échauffement exclu). `tenu` pour des séries en secondes. */
export function objectifDesSeries(series: Pick<Serie, 'reps' | 'dureeSec' | 'type'>[]): ObjectifSeance | undefined {
  const t = series.filter((s) => s.type !== 'echauffement');
  if (!t.length) return undefined;
  if (t.some((s) => s.dureeSec != null)) return 'tenu';
  return objectifDesReps(t.reduce((a, s) => a + s.reps, 0) / t.length);
}

export interface Plage {
  min: number;
  max: number;
  objectif: ObjectifSeance;
}

/** « 8-10 » → 8 à 10 ; « 12 » → 12 ; « 30-45 s » → 30 à 45 (secondes). `undefined` si rien d'exploitable. */
export function lirePlage(texte: string | undefined, enSecondes = false): Plage | undefined {
  const n = texte?.match(/\d+/g)?.map(Number).filter((v) => v > 0);
  if (!n?.length) return undefined;
  const min = Math.min(n[0], n[1] ?? n[0]);
  const max = Math.max(n[0], n[1] ?? n[0]);
  return { min, max, objectif: enSecondes ? 'tenu' : objectifDesReps((min + max) / 2) };
}

/** Plage du jour : la cible du modèle (le repos n'entre plus en compte). */
export const plageDuBloc = (bloc: Pick<BlocModele, 'repsCibles'>, enSecondes = false): Plage | undefined => lirePlage(bloc.repsCibles, enSecondes);

/** Objectif prévu pour un bloc, d'après sa cible. `undefined` sans cible. */
export const objectifDuBloc = (bloc: Pick<BlocModele, 'repsCibles'>, enSecondes = false) => plageDuBloc(bloc, enSecondes)?.objectif;

/** Objectif d'une séance type : celui de la majorité de ses exercices (d'après leurs cibles), masse par défaut. */
export function objectifDesBlocs(blocs: Pick<BlocModele, 'repsCibles'>[]): Objectif {
  const n: Record<Objectif, number> = { force: 0, hypertrophie: 0, endurance: 0 };
  for (const b of blocs) {
    const o = objectifDuBloc(b);
    if (o && o !== 'tenu') n[o]++;
  }
  return n.force > n.hypertrophie && n.force >= n.endurance ? 'force' : n.endurance > n.hypertrophie ? 'endurance' : 'hypertrophie';
}

export type Decision = 'monter' | 'reps' | 'retenter' | 'baisser' | 'recalcul' | 'valider';

export type SerieRef = Pick<Serie, 'reps' | 'chargeKg' | 'dureeSec' | 'modeCharge' | 'type' | 'rir' | 'reglagesMachine' | 'hauteur' | 'explosif'>;

export interface Proposition {
  /** Séries proposées, dans l'ordre (même forme que « la dernière fois », pour le préremplissage). */
  series: SerieRef[];
  decision: Decision;
  /** Pourquoi, en une phrase courte. */
  raison: string;
  /** Objectif comparé (celui de la séance du jour). */
  objectif: ObjectifSeance;
}

const LIB: Record<ObjectifSeance, string> = { force: 'force', hypertrophie: 'masse', endurance: 'endurance', tenu: 'tenu' };
const fmt = (v: number) => v.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
const PAS_SECONDES = 5;

/** Cran de charge : ≈ 2,5 % de la charge, arrondi au pas du matériel (au moins un pas). */
export function cran(chargeKg: number, pas: number): number {
  return Math.max(pas, Math.floor((Math.abs(chargeKg) * 0.025) / pas) * pas);
}

const travail = <T extends Pick<Serie, 'type'>>(l: T[]) => l.filter((s) => s.type !== 'echauffement');
const valeur = (s: Pick<Serie, 'reps' | 'dureeSec'>) => s.dureeSec ?? s.reps;

/**
 * Proposition du jour.
 * `historique` : séries de travail des séances précédentes de cet exercice (même version), la plus récente d'abord.
 * `null` sans historique (le préremplissage garde alors la cible du modèle).
 */
export function proposer(o: {
  historique: SerieRef[][];
  plage?: Plage;
  nbSeries?: number;
  mode: ModeCharge;
  pas: number;
  enSecondes?: boolean;
  poidsCorporelKg?: number;
}): Proposition | null {
  const hist = o.historique.map(travail).filter((l) => l.length);
  if (!hist.length) return null;
  const tenu = !!o.enSecondes;
  // Sans cible : la plage de l'objectif de la dernière fois (séance libre).
  const plage = o.plage ?? (tenu ? undefined : lirePlage(OBJECTIFS[objectifDesSeries(hist[0]) as Objectif].reps));
  const objectif: ObjectifSeance = tenu ? 'tenu' : (plage?.objectif ?? objectifDesSeries(hist[0])!);
  const comparables = hist.filter((l) => objectifDesSeries(l) === objectif);
  const avecCharge = o.mode !== 'sans_charge';
  const unite = uniteCharge(o.mode);
  const fc = (v: number) => `${o.mode === 'lest' ? signeLest(v) : ''}${fmt(v)} ${unite}`;
  const fv = (v: number) => (tenu ? fmtDuree(v) : `${v} rep${v > 1 ? 's' : ''}`);

  // Objectif différent de la dernière fois : on repart du 1RM estimé récent (Epley), avec ~2 reps en réserve.
  if (!comparables.length) {
    if (tenu || !avecCharge || !plage) return null;
    const unRms = hist.slice(0, 3).flatMap((l) => l.map((s) => unRmEstime(s, o.poidsCorporelKg)).filter((v): v is number => v != null));
    if (!unRms.length || (o.mode === 'lest' && o.poidsCorporelKg == null)) return null;
    const ref = Math.max(...unRms);
    const minNote = o.mode === 'lest' && o.poidsCorporelKg != null ? -o.poidsCorporelKg : 0;
    // Arrondi au pas inférieur : prudent pour une première séance de cet objectif.
    const brut = versChargeNotee(chargePourReps(ref, plage.min + 2), o.mode, o.poidsCorporelKg);
    const charge = Math.max(minNote, Math.floor(brut / o.pas + 1e-9) * o.pas);
    const n = o.nbSeries ?? hist[0].length;
    const modele = hist[0][0];
    return {
      series: Array.from({ length: n }, () => ({ ...modele, chargeKg: charge, reps: plage.min, dureeSec: undefined, rir: undefined, type: 'travail' as const })),
      decision: 'recalcul',
      raison: `Séance ${LIB[objectif]} : charge calculée d'après ton 1RM estimé (${Math.round(ref)} kg), pour ${plage.min} reps avec ~2 en réserve.`,
      objectif,
    };
  }

  const derniere = comparables[0];
  const n = o.nbSeries ?? derniere.length;
  const base = Array.from({ length: n }, (_, i) => derniere[i] ?? derniere[derniere.length - 1]);
  const min = plage?.min ?? Math.min(...derniere.map(valeur));
  const max = plage?.max ?? Math.max(...derniere.map(valeur));
  const toutesAuMax = derniere.length >= n && derniere.every((s) => valeur(s) >= max);
  const sousPlage = (l: SerieRef[]) => l.some((s) => valeur(s) < min);
  const avec = (s: SerieRef, chargeKg: number | undefined, v: number): SerieRef =>
    tenu ? { ...s, chargeKg, dureeSec: v, reps: 0, rir: undefined } : { ...s, chargeKg, reps: v, rir: undefined };
  const chargeHaute = Math.max(...derniere.map((s) => s.chargeKg ?? 0));
  // Au poids du corps lesté, les pourcentages portent sur la charge réelle (poids du corps + lest).
  const reelle = (c: number) => (o.mode === 'lest' && o.poidsCorporelKg != null ? o.poidsCorporelKg + c : Math.abs(c));

  // Sans cible (séance libre) : la plage n'est pas connue de façon fiable. Règle de Romain (2026-12-08) :
  // mêmes charges et au moins les mêmes reps deux séances de suite = charge validée → un cran de plus, mêmes reps ;
  // sinon on refait la même séance pour valider la charge.
  if (!o.plage && !tenu && avecCharge) {
    // 1) Dans la même séance : au moins 3 séries à la charge la plus lourde, sans perdre de reps (8-8-8, 8-9-8).
    const aLaCharge = derniere.filter((s) => (s.chargeKg ?? 0) === chargeHaute);
    const repsTenues = aLaCharge.length ? Math.min(...aLaCharge.map((s) => s.reps)) : 0;
    const tenueSeance = aLaCharge.length >= 3 && repsTenues >= aLaCharge[0].reps;
    // 2) D'une séance à l'autre : mêmes charges et au moins les mêmes reps deux fois de suite.
    const prec = comparables[1];
    const tenueDeuxFois =
      !!prec && prec.length === derniere.length && derniere.length >= n && derniere.every((s, i) => s.chargeKg === prec[i].chargeKg && s.reps >= prec[i].reps);
    if (tenueSeance || tenueDeuxFois) {
      const c = cran(reelle(chargeHaute), o.pas);
      return {
        series: base.map((s) => avec(s, (s.chargeKg ?? 0) + c, s.reps)),
        decision: 'monter',
        raison: tenueSeance
          ? `Tu as fait ${repsTenues} reps ou plus sur ${aLaCharge.length} séries à ${fc(chargeHaute)} la dernière fois : +${fmt(c)} kg.`
          : `Mêmes reps à la même charge deux séances de suite : +${fmt(c)} kg.`,
        objectif,
      };
    }
    return {
      series: base.map((s) => avec(s, s.chargeKg, s.reps)),
      decision: 'valider',
      raison: `Même charge (${fc(chargeHaute)}). Elle monte dès que tu fais les mêmes reps sur 3 séries, ou deux séances de suite.`,
      objectif,
    };
  }

  if (toutesAuMax) {
    if (avecCharge) {
      const c = cran(reelle(chargeHaute), o.pas);
      return {
        series: base.map((s) => avec(s, (s.chargeKg ?? 0) + c, min)),
        decision: 'monter',
        raison: `Tu as atteint ${fv(max)} sur chaque série la dernière fois : +${fmt(c)} kg, on repart à ${fv(min)}.`,
        objectif,
      };
    }
    // Sans charge : au-delà de la plage, on continue en reps (ou secondes).
    const pas = tenu ? PAS_SECONDES : 1;
    return {
      series: base.map((s) => avec(s, s.chargeKg, valeur(s) + pas)),
      decision: 'reps',
      raison: `Haut de la plage atteint partout : ${tenu ? `+${pas} s` : '+1 rep'} par série. Pour aller plus loin, ajoute du lest ou passe à une variante plus dure.`,
      objectif,
    };
  }

  if (!sousPlage(derniere)) {
    const pas = tenu ? PAS_SECONDES : 1;
    return {
      series: base.map((s) => avec(s, s.chargeKg, Math.min(max, valeur(s) + pas))),
      decision: 'reps',
      raison: `Même charge${avecCharge ? ` (${fc(chargeHaute)})` : ''} : vise ${tenu ? `+${pas} s` : '+1 rep'} par série, jusqu'à ${fv(max)} partout avant de monter.`,
      objectif,
    };
  }

  // Sous la plage deux séances de suite (même objectif) : on allège de 10 % pour repartir.
  if (avecCharge && comparables[1] && sousPlage(comparables[1])) {
    const baisse = (c: number) => {
      const b = arrondirAuPas(c - Math.max(o.pas, reelle(c) * 0.1), o.pas, -Infinity);
      return o.mode === 'lest' ? b : Math.max(0, b);
    };
    return {
      series: base.map((s) => avec(s, baisse(s.chargeKg ?? 0), min)),
      decision: 'baisser',
      raison: `Deux séances de suite sous ${fv(min)} : charge allégée d'environ 10 % pour repartir sur une bonne base.`,
      objectif,
    };
  }
  return {
    series: base.map((s) => avec(s, s.chargeKg, min)),
    decision: 'retenter',
    raison: `Une série sous ${fv(min)} la dernière fois : même charge, vise ${fv(min)} sur chaque série.`,
    objectif,
  };
}

/** « 62,5 kg · 8-8-8 » (même format que « Dernière fois ») (charges groupées), « 45-45 s ». */
export function resumeProposition(p: Proposition): string {
  const parts: { c?: number; v: number[] }[] = [];
  for (const s of p.series) {
    const d = parts[parts.length - 1];
    if (d && d.c === s.chargeKg) d.v.push(valeur(s));
    else parts.push({ c: s.chargeKg, v: [valeur(s)] });
  }
  const tenu = p.series.some((s) => s.dureeSec != null);
  const mode = p.series[0]?.modeCharge ?? 'total';
  return parts
    .map((x) => {
      const reps = `${x.v.join('-')}${tenu ? ' s' : ''}`;
      if (mode === 'sans_charge' || (tenu && !x.c)) return reps;
      return `${mode === 'lest' ? signeLest(x.c ?? 0) : ''}${fmt(x.c ?? 0)} ${uniteCharge(mode)} · ${reps}`;
    })
    .join(' / ');
}

/**
 * Séries de travail des `n` dernières séances (hors séance courante) qui contiennent l'exercice, la plus récente d'abord.
 * `varianteId` ('' = version standard) : seulement cette version.
 */
export async function seancesPrecedentes(exerciceId: Id, saufSeanceId?: Id, varianteId?: Id | '', n = 6, rang?: number): Promise<Serie[][]> {
  const memeVariante = (s: Serie) => varianteId === undefined || (s.varianteId ?? '') === varianteId;
  const series = await db.series
    .where('[exerciceId+faiteLe]')
    .between([exerciceId, Dexie.minKey], [exerciceId, Dexie.maxKey])
    .reverse()
    .filter((s) => s.seanceId !== saufSeanceId && memeVariante(s) && s.type !== 'echauffement')
    .toArray();
  const ordre: Id[] = [];
  const parSeance = new Map<Id, Serie[]>();
  for (const s of series) {
    if (!parSeance.has(s.seanceId)) {
      if (ordre.length >= n) continue;
      ordre.push(s.seanceId);
      parSeance.set(s.seanceId, []);
    }
    parSeance.get(s.seanceId)!.push(s);
  }
  // Exercice fait plusieurs fois aujourd'hui : chaque passage se compare au passage de même rang.
  return ordre.map((id) => duPassage(parSeance.get(id)!.sort((a, b) => a.ordre - b.ordre), rang));
}
