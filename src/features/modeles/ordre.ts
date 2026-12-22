// Séance proposée selon ton ordre réel (demande de Romain, 2026-12-22, maquette validée) :
// l'app apprend ce qui suit habituellement ta dernière séance, séances types comme séances perso (habitudes).
// Sans IA : on compte les enchaînements des 90 derniers jours, et on tient compte de l'écart habituel entre deux fois.
import type { Id } from '../../core/types';
import { ressemblance, SEUIL_MEME_SEANCE, type Habitude, type SeanceResumee } from './habitudes';

/** Une « famille » de séance : une séance type (`m:<id>`) ou une habitude de séances libres (`h:<id de sa dernière séance>`). */
export type Famille = string;

export interface Proposee {
  famille: Famille;
  raison: string;
}

export interface OrdreAppris {
  principale: Proposee;
  autres: Proposee[];
  /** Familles des dernières séances, de la plus ancienne à la plus récente (« Pourquoi cette séance ? »). */
  sequence: Famille[];
}

/** Il faut au moins ce nombre de séances reconnues pour parler d'ordre (sinon : règle actuelle, la moins récente). */
export const MIN_SEANCES = 6;
const JOUR = 864e5;

/** Famille d'une séance : sa séance type, son habitude, ou la séance type qui lui ressemble ; sinon aucune. */
export function familleDe(s: SeanceResumee, modeles: { id: Id; exercices: Id[] }[], habitudes: Habitude[]): Famille | undefined {
  if (s.modeleId && modeles.some((m) => m.id === s.modeleId)) return `m:${s.modeleId}`;
  const h = habitudes.find((x) => x.seances.some((y) => y.id === s.id));
  if (h) return `h:${h.derniere.id}`;
  let meilleur: { id: Id; r: number } | undefined;
  for (const m of modeles) {
    const r = ressemblance(m.exercices, s.exercices);
    if (r >= SEUIL_MEME_SEANCE && (!meilleur || r > meilleur.r)) meilleur = { id: m.id, r };
  }
  return meilleur && `m:${meilleur.id}`;
}

const mediane = (l: number[]) => {
  const t = [...l].sort((a, b) => a - b);
  return t.length ? t[Math.floor(t.length / 2)] : undefined;
};

/**
 * Séance à proposer aujourd'hui, et deux autres. `null` quand il n'y a pas assez de séances reconnues,
 * ou pas d'ordre net : l'écran garde alors la règle actuelle (la séance type la moins récemment faite).
 * `nom` donne le nom affiché d'une famille, pour la raison (« Après Push, tu fais souvent Pull »).
 */
export function apprendreOrdre(
  seances: SeanceResumee[],
  modeles: { id: Id; exercices: Id[] }[],
  habitudes: Habitude[],
  nom: (f: Famille) => string,
  maintenant = Date.now(),
): OrdreAppris | null {
  const faites = seances
    .filter((s) => maintenant - new Date(s.debut).getTime() <= 90 * JOUR)
    .sort((a, b) => a.debut.localeCompare(b.debut))
    .map((s) => ({ s, f: familleDe(s, modeles, habitudes) }))
    .filter((x): x is { s: SeanceResumee; f: Famille } => !!x.f);
  if (faites.length < MIN_SEANCES) return null;
  const seq = faites.map((x) => x.f);
  const derniere = seq[seq.length - 1];

  // Enchaînements depuis la dernière famille : qu'as-tu fait juste après, les autres fois ?
  const suivantes = new Map<Famille, number>();
  let depuisDerniere = 0;
  for (let i = 0; i < seq.length - 1; i++) {
    if (seq[i] !== derniere) continue;
    depuisDerniere++;
    if (seq[i + 1] !== derniere) suivantes.set(seq[i + 1], (suivantes.get(seq[i + 1]) ?? 0) + 1);
  }
  // Retard : jours depuis la dernière fois / écart habituel entre deux fois (médiane).
  const dates = new Map<Famille, number[]>();
  for (const x of faites) dates.set(x.f, [...(dates.get(x.f) ?? []), new Date(x.s.debut).getTime()]);
  const infos = [...dates].map(([f, ts]) => {
    const ecart = mediane(ts.slice(1).map((t, i) => (t - ts[i]) / JOUR));
    const jours = Math.floor((maintenant - ts[ts.length - 1]) / JOUR);
    return { f, jours, ecart, retard: ecart ? jours / ecart : 0, n: suivantes.get(f) ?? 0 };
  });
  const candidates = infos.filter((x) => x.f !== derniere && x.jours >= 1);
  if (!candidates.length) return null;
  const p = (x: (typeof infos)[number]) => (depuisDerniere ? x.n / depuisDerniere : 0);
  const score = (x: (typeof infos)[number]) => 0.7 * p(x) + 0.3 * (Math.min(x.retard, 2) / 2);
  const tri = [...candidates].sort((a, b) => score(b) - score(a) || b.jours - a.jours);
  const raison = (x: (typeof infos)[number]): string => {
    if (x.n >= 2 && p(x) >= 0.5) return `Après ${nom(derniere)}, tu fais souvent ${nom(x.f)} : ${x.n} fois sur ${depuisDerniere} ces 3 derniers mois.`;
    if (x.ecart && x.retard >= 1) return `Pas faite depuis ${x.jours} jours, tu la fais d’habitude tous les ${Math.round(x.ecart)} jours.`;
    return `Faite il y a ${x.jours} jour${x.jours > 1 ? 's' : ''}.`;
  };
  const top = tri[0];
  // Ordre net : un enchaînement qui revient (≥ 2 fois, au moins une fois sur deux), ou une séance vraiment en retard.
  const net = (top.n >= 2 && p(top) >= 0.5) || (!!top.ecart && top.retard >= 1.2);
  if (!net) return null;
  return {
    principale: { famille: top.f, raison: raison(top) },
    autres: tri.slice(1, 3).map((x) => ({ famille: x.f, raison: raison(x) })),
    sequence: seq.slice(-8),
  };
}
