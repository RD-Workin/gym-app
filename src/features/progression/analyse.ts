// Analyse de la progression (agent 12) : zones, force estimée, tendance lissée, pente robuste, records par plage.
// Fonctions pures, sans accès à la base. Conception : agents/12-progres/decision.md.
// Sources : Reynolds 2006 (1RM fiable ≤ 10 reps), Helms 2016 / Zourdos 2016 (reps + RIR),
// Grgic 2020 (variation jour à jour du 1RM ≈ 4 %), Sen 1968 (pente médiane), McMaster 2013 (force tenue ~3 sem.).
import { chargeEffective, enDuree } from '../../core/calculs';
import type { Id, Serie } from '../../core/types';
import type { PointSeance } from './calculs';
import { objectifDesSeries } from '../seance/progressionCharge';

// ---------------------------------------------------------------- Zones

export type Zone = 'force' | 'masse' | 'endurance';
export const NOM_ZONE: Record<Zone, string> = { force: 'Force', masse: 'Masse', endurance: 'Endurance' };

/**
 * Zone d'une séance pour un exercice : règle partagée avec la charge suggérée (`objectifDesSeries`, 04) :
 * moyenne des reps hors échauffement ≤ 6 force, 7-14 masse, ≥ 15 endurance ; séries tenues = endurance.
 * `null` sans série de travail.
 */
export function zoneDesSeries(series: Pick<Serie, 'type' | 'reps' | 'dureeSec'>[]): Zone | null {
  const o = objectifDesSeries(series);
  return o == null ? null : o === 'hypertrophie' ? 'masse' : o === 'tenu' ? 'endurance' : o;
}

// ---------------------------------------------------------------- Force estimée

/** Reps possibles d'une série : reps faites + RIR noté (plafonné à 4) ; une série à l'échec = RIR 0. */
export const repsPossibles = (s: Pick<Serie, 'reps' | 'rir' | 'type'>) => s.reps + (s.type === 'echec' ? 0 : Math.min(4, Math.max(0, s.rir ?? 0)));

/**
 * Force estimée (1RM estimé, Epley) sur les reps possibles. `null` au-delà de 10 reps possibles,
 * pour l'échauffement, les dégressives (faites sous fatigue), les séries tenues ou sans charge.
 */
export function forceEstimee(s: Pick<Serie, 'reps' | 'rir' | 'type' | 'chargeKg' | 'modeCharge' | 'dureeSec'>, poidsKg?: number): number | null {
  if (s.type === 'echauffement' || s.type === 'degressive' || enDuree(s) || s.reps < 1) return null;
  // Lesté ou au poids du corps sans poids connu : le lest seul ne dit rien de la force.
  if ((s.modeCharge === 'lest' || s.modeCharge === 'sans_charge') && poidsKg == null) return null;
  const n = repsPossibles(s);
  if (n > 10) return null;
  const c = chargeEffective(s, poidsKg);
  if (!c) return null;
  return n === 1 ? c : c * (1 + n / 30);
}

export interface PointForce {
  seanceId: Id;
  date: string;
  t: number;
  /** Force estimée de la meilleure série (null : aucune série ≤ 10 reps possibles). */
  force: number | null;
  zone: Zone | null;
  /** Série qui donne la force estimée. */
  meilleure?: Serie;
  /** Au moins une série de la séance a un RIR noté (sinon la force est une borne basse). */
  avecRir: boolean;
  point: PointSeance;
}

/** Force estimée et zone de chaque séance (points de `pointsExercice`). */
export function pointsForce(points: PointSeance[]): PointForce[] {
  return points.map((p) => {
    let force: number | null = null;
    let meilleure: Serie | undefined;
    for (const s of p.series) {
      const f = forceEstimee(s, p.poidsKg);
      if (f != null && (force == null || f > force)) {
        force = f;
        meilleure = s;
      }
    }
    return { seanceId: p.seanceId, date: p.date, t: new Date(p.date).getTime(), force, zone: zoneDesSeries(p.series), meilleure, avecRir: p.series.some((s) => s.rir != null), point: p };
  });
}

// ---------------------------------------------------------------- Période

export type Periode = '1m' | '3m' | '6m' | '1a' | 'tout';
export const PERIODES: { valeur: Periode; libelle: string }[] = [
  { valeur: '1m', libelle: '1 M' },
  { valeur: '3m', libelle: '3 M' },
  { valeur: '6m', libelle: '6 M' },
  { valeur: '1a', libelle: '1 A' },
  { valeur: 'tout', libelle: 'Tout' },
];
const JOURS_PERIODE: Record<Periode, number> = { '1m': 31, '3m': 92, '6m': 183, '1a': 366, tout: Infinity };
const JOUR = 864e5;

/** Début de la période (ms). « Tout » = -Infinity. */
export const debutPeriode = (p: Periode, maintenant = Date.now()) => (p === 'tout' ? -Infinity : maintenant - JOURS_PERIODE[p] * JOUR);

/** Période par défaut : 3 mois, ou « Tout » si l'historique est plus court. */
export function periodeParDefaut(premiere: number | undefined, maintenant = Date.now()): Periode {
  return premiere != null && premiere < maintenant - JOURS_PERIODE['3m'] * JOUR ? '3m' : 'tout';
}

// ---------------------------------------------------------------- Tendance

export interface Pt {
  t: number;
  v: number;
}
export interface PtTendance extends Pt {
  /** Premier point après une pause de plus de 21 jours : la ligne est coupée avant lui. */
  rupture?: boolean;
}

export const TROU_JOURS = 21;
export const DEMI_VIE_JOURS = 14;
export const BORNE_TENDANCE = 0.08;

/**
 * Moyenne exponentielle pondérée par le temps (demi-vie 14 j, adaptée à un espacement irrégulier).
 * Chaque entrée est bornée à ±8 % de la tendance courante : une séance ratée ou très légère
 * ne fait pas plonger la courbe (le point brut reste affiché). Après une pause > 21 j, la tendance
 * repart de la moyenne des 2 premières séances.
 */
export function lisser(pts: Pt[], demiVie = DEMI_VIE_JOURS, borne = BORNE_TENDANCE, trou = TROU_JOURS): PtTendance[] {
  const tri = [...pts].sort((a, b) => a.t - b.t);
  const res: PtTendance[] = [];
  let m: number | null = null;
  let tPrec = 0;
  for (let i = 0; i < tri.length; i++) {
    const { t, v } = tri[i];
    const pause = m != null && (t - tPrec) / JOUR > trou;
    if (m == null || pause) {
      const suivant = tri[i + 1];
      m = suivant && (suivant.t - t) / JOUR <= trou ? (v + suivant.v) / 2 : v;
      res.push({ t, v: m, rupture: pause || undefined });
    } else {
      const a = 1 - 0.5 ** ((t - tPrec) / JOUR / demiVie);
      const x = Math.min(m * (1 + borne), Math.max(m * (1 - borne), v));
      m = m + a * (x - m);
      res.push({ t, v: m });
    }
    tPrec = t;
  }
  return res;
}

/** La tendance n'est montrée qu'à partir de 4 séances étalées sur 14 jours ou plus. */
export const tendanceVisible = (pts: Pt[]) => pts.length >= 4 && Math.max(...pts.map((p) => p.t)) - Math.min(...pts.map((p) => p.t)) >= 14 * JOUR;

/** Pente de Theil-Sen (médiane des pentes par paires), en unité par jour. `null` sous 2 points. */
export function theilSen(pts: Pt[]): number | null {
  const pentes: number[] = [];
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++) if (pts[j].t !== pts[i].t) pentes.push(((pts[j].v - pts[i].v) / (pts[j].t - pts[i].t)) * JOUR);
  if (!pentes.length) return null;
  pentes.sort((a, b) => a - b);
  const k = pentes.length >> 1;
  return pentes.length % 2 ? pentes[k] : (pentes[k - 1] + pentes[k]) / 2;
}

/** Lundi 0 h (local) de la semaine de `t`. */
const lundi = (t: number) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
};

/** Meilleure valeur de chaque semaine (point daté du lundi). */
export function maxParSemaine(pts: Pt[]): Pt[] {
  const m = new Map<number, number>();
  for (const p of pts) {
    const k = lundi(p.t);
    m.set(k, Math.max(m.get(k) ?? -Infinity, p.v));
  }
  return [...m].map(([t, v]) => ({ t, v })).sort((a, b) => a.t - b.t);
}

export type Etat = 'hausse' | 'stable' | 'baisse';
export interface Evolution {
  /** Variation sur la période, dans l'unité de la mesure. */
  delta: number;
  /** Variation relative au niveau de tendance. */
  pct: number;
  semaines: number;
  etat: Etat;
}

/**
 * Évolution robuste : pente de Theil-Sen sur les meilleures valeurs hebdomadaires depuis `debut`
 * (et depuis la dernière pause > 21 j), × durée couverte. Il faut ≥ 3 semaines notées sur ≥ 21 jours.
 * En hausse à partir de +2,5 % (≈ un palier), en baisse à partir de −3 %, sinon stable :
 * le 1RM varie d'environ 4 % d'un jour à l'autre (Grgic 2020).
 */
export function evolution(pts: Pt[], debut = -Infinity, seuils = { hausse: 0.025, baisse: -0.03 }): Evolution | null {
  const tri = [...pts].sort((a, b) => a.t - b.t);
  let depuis = debut;
  for (let i = 1; i < tri.length; i++) if ((tri[i].t - tri[i - 1].t) / JOUR > TROU_JOURS) depuis = Math.max(depuis, tri[i].t);
  const dans = tri.filter((p) => p.t >= depuis);
  const sem = maxParSemaine(dans);
  if (sem.length < 3) return null;
  const jours = (dans[dans.length - 1].t - dans[0].t) / JOUR;
  if (jours < 21) return null;
  const pente = theilSen(sem);
  if (pente == null) return null;
  const delta = pente * jours;
  const niveau = lisser(tri).at(-1)!.v || 1;
  const pct = delta / niveau;
  return { delta, pct, semaines: Math.max(1, Math.round(jours / 7)), etat: pct >= seuils.hausse ? 'hausse' : pct <= seuils.baisse ? 'baisse' : 'stable' };
}

// ---------------------------------------------------------------- Records par plage de reps

export interface Plage {
  cle: string;
  libelle: string;
  min: number;
  max: number;
}
export const PLAGES: Plage[] = [
  { cle: '1', libelle: '1 rep', min: 1, max: 1 },
  { cle: '2-3', libelle: '2-3 reps', min: 2, max: 3 },
  { cle: '4-6', libelle: '4-6 reps', min: 4, max: 6 },
  { cle: '7-10', libelle: '7-10 reps', min: 7, max: 10 },
  { cle: '11-14', libelle: '11-14 reps', min: 11, max: 14 },
  { cle: '15+', libelle: '15 reps et +', min: 15, max: Infinity },
];

export interface RecordPlage {
  plage: Plage;
  /** Charge effective (kg). */
  charge: number;
  serie: Serie;
  date: string;
  seanceId: Id;
}

/**
 * Meilleure charge soulevée dans chaque plage de reps (séries de travail ou à l'échec, hors dégressives et tenues).
 * À charge égale, la série avec le plus de reps l'emporte, puis la plus ancienne (le record a été établi ce jour-là).
 */
export function recordsParPlage(points: PointSeance[]): RecordPlage[] {
  const res = new Map<string, RecordPlage>();
  for (const p of [...points].sort((a, b) => a.date.localeCompare(b.date))) {
    for (const s of p.series) {
      if (s.type === 'echauffement' || s.type === 'degressive' || enDuree(s) || s.reps < 1) continue;
      const c = chargeEffective(s, p.poidsKg);
      if (!c) continue;
      const plage = PLAGES.find((g) => s.reps >= g.min && s.reps <= g.max)!;
      const av = res.get(plage.cle);
      if (!av || c > av.charge + 1e-9 || (Math.abs(c - av.charge) < 1e-9 && s.reps > av.serie.reps)) res.set(plage.cle, { plage, charge: c, serie: s, date: p.date, seanceId: p.seanceId });
    }
  }
  return PLAGES.flatMap((g) => res.get(g.cle) ?? []);
}

/** Dernière séance de la même zone avant `i` (pour comparer ce qui est comparable). */
export function precedenteMemeZone(pts: PointForce[], i: number): PointForce | undefined {
  for (let j = i - 1; j >= 0; j--) if (pts[j].zone === pts[i].zone) return pts[j];
  return undefined;
}

/**
 * Après une pause de plus de 21 jours, pendant 6 semaines : niveau actuel / meilleur niveau avant la pause.
 * `null` hors reprise ou si le niveau d'avant est déjà retrouvé.
 */
export function etatReprise(tendance: PtTendance[], maintenant = Date.now()): number | null {
  const i = tendance.map((p) => !!p.rupture).lastIndexOf(true);
  if (i < 1 || maintenant - tendance[i].t > 42 * JOUR) return null;
  const avant = Math.max(...tendance.slice(0, i).map((p) => p.v));
  const r = tendance.at(-1)!.v / avant;
  return r < 0.995 ? r : null;
}

const mediane = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const k = s.length >> 1;
  return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2;
};

/**
 * « Toutes les séances » : la formule d'Epley ne donne pas tout à fait le même 1RM à 5 et à 10 reps,
 * donc séances force et masse forment deux nuages décalés et la tendance ferait des dents de scie.
 * On mesure ce décalage (médiane de valeur / tendance brute, zones d'au moins 3 séances) et on ramène
 * chaque zone au niveau de la référence : la zone Force si elle existe (moins de reps = estimation plus juste),
 * sinon la plus fréquente. Les points affichés restent bruts ; seule la tendance utilise les valeurs ramenées.
 */
export function normaliserZones(pts: (Pt & { zone: Zone | null })[]): Pt[] {
  const brute = lisser(pts);
  const tend = new Map(brute.map((p) => [p.t, p.v]));
  const ratios = new Map<Zone, number[]>();
  for (const p of pts) if (p.zone) ratios.set(p.zone, [...(ratios.get(p.zone) ?? []), p.v / (tend.get(p.t) ?? p.v)]);
  const r = new Map<Zone, number>();
  for (const [z, l] of ratios) if (l.length >= 3) r.set(z, mediane(l));
  if (r.size < 2) return pts.map(({ t, v }) => ({ t, v }));
  const ref = r.has('force') ? 'force' : [...r.keys()].sort((a, b) => ratios.get(b)!.length - ratios.get(a)!.length)[0];
  return pts.map(({ t, v, zone }) => ({ t, v: zone && r.has(zone) ? (v * r.get(ref)!) / r.get(zone)! : v }));
}

// ---------------------------------------------------------------- Vue d'ensemble

/**
 * Séries dures par muscle depuis `depuis` : séries de travail ou à l'échec, RIR ≤ 4 ou non noté.
 * Comptage fractionné (Pelland 2026) : 1 pour le muscle principal (1er de la liste), 0,5 pour les suivants ;
 * une dégressive compte moitié. Échauffement et séries tenues exclus.
 */
export function seriesDuresParMuscle(
  series: Pick<Serie, 'exerciceId' | 'type' | 'rir' | 'dureeSec' | 'faiteLe'>[],
  exercices: Map<Id, { groupesMusculaires: string[] }>,
  depuis: string,
): { groupe: string; series: number }[] {
  const acc = new Map<string, number>();
  for (const s of series) {
    if (s.faiteLe < depuis || s.type === 'echauffement' || (s.rir != null && s.rir > 4)) continue;
    const g = exercices.get(s.exerciceId)?.groupesMusculaires;
    if (!g?.length) continue;
    const poidsSerie = s.type === 'degressive' ? 0.5 : 1;
    g.forEach((m, i) => acc.set(m, (acc.get(m) ?? 0) + poidsSerie * (i === 0 ? 1 : 0.5)));
  }
  return [...acc].map(([groupe, series]) => ({ groupe, series })).sort((a, b) => b.series - a.series);
}

/** Repère hebdomadaire (Pelland 2026, Schoenfeld 2017) : < 5 peu, 5-10 rentable, 10-20 cible, > 20 rendement décroissant. */
export const repereSeries = (n: number): 'peu' | 'rentable' | 'cible' | 'beaucoup' => (n < 5 ? 'peu' : n < 10 ? 'rentable' : n <= 20 ? 'cible' : 'beaucoup');

export interface SyntheseExercice {
  /** Force estimée en tendance (kg), ou meilleure tenue (s) pour un exercice tenu. */
  niveau: number | null;
  evolution: Evolution | null;
  /** Valeurs pour une mini-courbe (tendance), de la plus ancienne à la plus récente. */
  spark: number[];
  zone: Zone | null;
  tenu: boolean;
  /** Date du meilleur niveau atteint (pour « pas de nouveau max depuis… »). */
  dateMax: number | null;
  nbSeances: number;
  /** Exercice lesté ou au poids du corps sans poids du corps connu : pas de force estimée. */
  poidsManquant: boolean;
}

/** Synthèse d'un exercice (une version) sur la période : ce qu'affichent le Résumé et la liste Exercices. */
export function syntheseExercice(points: PointSeance[], debut: number): SyntheseExercice {
  const pf = pointsForce(points);
  const tenu = pf.length > 0 && pf.every((p) => p.force == null) && points.some((p) => p.dureeMax != null);
  const brutes = tenu
    ? points.filter((p) => p.dureeMax != null).map((p) => ({ t: new Date(p.date).getTime(), v: p.dureeMax!, zone: null }))
    : pf.filter((p) => p.force != null).map((p) => ({ t: p.t, v: p.force!, zone: p.zone }));
  const valeurs = tenu ? brutes : normaliserZones(brutes);
  const l = lisser(valeurs);
  const dans = l.filter((p) => p.t >= debut);
  let dateMax: number | null = null;
  let max = -Infinity;
  for (const p of brutes) if (p.v > max) { max = p.v; dateMax = p.t; }
  return {
    niveau: l.at(-1)?.v ?? null,
    evolution: evolution(valeurs, debut, tenu ? { hausse: 0.1, baisse: -0.1 } : undefined),
    spark: dans.map((p) => p.v),
    zone: pf.at(-1)?.zone ?? null,
    tenu,
    dateMax,
    nbSeances: points.length,
    poidsManquant: !tenu && brutes.length === 0 && points.some((p) => p.poidsInconnu),
  };
}

export interface MeilleureSerie {
  /** Force estimée (kg) ou plus longue tenue (s). */
  valeur: number;
  tenu: boolean;
  serie: Serie;
  zone: Zone | null;
}

/** Meilleure série d'un exercice dans une séance : force estimée, sinon tenue, sinon charge la plus lourde. */
export function meilleureDeSeance(series: Serie[], poidsKg?: number): MeilleureSerie | null {
  const zone = zoneDesSeries(series);
  let m: MeilleureSerie | null = null;
  for (const s of series) {
    if (s.type === 'echauffement') continue;
    if (enDuree(s)) {
      if (!m || (m.tenu && s.dureeSec! > m.valeur)) m = { valeur: s.dureeSec!, tenu: true, serie: s, zone };
      continue;
    }
    const v = forceEstimee(s, poidsKg) ?? ((s.modeCharge === 'lest' || s.modeCharge === 'sans_charge') && poidsKg == null ? 0 : (chargeEffective(s, poidsKg) ?? 0));
    if (!m || m.tenu || v > m.valeur) m = { valeur: v, tenu: false, serie: s, zone };
  }
  return m;
}

/**
 * « Le même jour, avant » : pour un exercice (et sa version), la dernière séance du même type
 * faite au plus tard `mois` mois avant `date`. `null` si l'exercice n'était pas encore pratiqué.
 */
export function seanceDuMemeTypeAvant(
  points: PointSeance[],
  zone: Zone | null,
  date: string,
  mois: number,
): PointSeance | null {
  const limite = new Date(date);
  limite.setMonth(limite.getMonth() - mois);
  const iso = limite.toISOString();
  let res: PointSeance | null = null;
  for (const p of points) if (p.date <= iso && zoneDesSeries(p.series) === zone && (!res || p.date > res.date)) res = p;
  return res;
}
