// Rangement des séances types : couleur, ordre choisi, « De côté » (propriétaire : 04-seance, maquette validée par Romain).
import { db } from '../../core/db';
import { maintenant } from '../../core/ids';
import type { Modele } from '../../core/types';
import { rangDepart } from '../../data/bibliotheque';

/** Couleurs proposées (ni orange ni vert : réservés aux actions et aux progrès, règle 02). */
export const COULEURS_SEANCE = [
  { cle: 'bleu', nom: 'Bleu', hex: '#5b9cff' },
  { cle: 'cyan', nom: 'Cyan', hex: '#2fd0e4' },
  { cle: 'violet', nom: 'Violet', hex: '#a78bfa' },
  { cle: 'rose', nom: 'Rose', hex: '#f472b6' },
  { cle: 'rouge', nom: 'Rouge', hex: '#ff6b6b' },
  { cle: 'jaune', nom: 'Jaune', hex: '#fcd34d' },
  { cle: 'sable', nom: 'Sable', hex: '#d9b88f' },
  { cle: 'ardoise', nom: 'Ardoise', hex: '#9aa8ba' },
] as const;

export const hexCouleur = (cle?: string) => COULEURS_SEANCE.find((c) => c.cle === cle)?.hex;

const lettres = (nom: string): string[] => {
  const s = nom.match(/^S\d+/i);
  if (s) return [s[0]];
  const mots = nom.split(/[\s·\-–—_/,]+/).filter((m) => m.length > 1);
  if (mots.length > 1) return [mots[0][0] + mots[1][0]];
  const m = mots[0] ?? nom.trim();
  if (!m) return ['?'];
  // Un seul mot : 1re lettre + une suivante, la 2e d'abord (Push → PU, Pull → PL si PU est déjà pris).
  const suite = Array.from(m.slice(1)).filter((c) => /\p{L}|\d/u.test(c));
  return suite.length ? suite.map((c) => m[0] + c) : [m[0]];
};

/** Initiales de chaque séance, sans doublon dans la liste (Push « PU », Pull « PL »). */
export function initiales(modeles: Pick<Modele, 'id' | 'nom' | 'origine' | 'creeLe'>[]): Map<string, string> {
  const pris = new Set<string>();
  const res = new Map<string, string>();
  // Ordre stable, quel que soit l'écran : séances fournies (Push d'abord), puis par date de création.
  const stable = [...modeles].sort(
    (a, b) => rangDepart(a.origine ?? a.nom) - rangDepart(b.origine ?? b.nom) || a.creeLe.localeCompare(b.creeLe) || a.nom.localeCompare(b.nom),
  );
  for (const m of stable) {
    const choix = lettres(m.nom).map((x) => x.toUpperCase());
    const i = choix.find((x) => !pris.has(x)) ?? choix[0];
    pris.add(i);
    res.set(m.id, i);
  }
  return res;
}

/** Ordre choisi par l'utilisateur (rang), puis par nom pour les séances jamais rangées. */
export const parRang = (a: Modele, b: Modele) => (a.rang ?? Infinity) - (b.rang ?? Infinity) || a.nom.localeCompare(b.nom);

/** Séances types visibles, dans l'ordre choisi : d'abord la liste, puis celles mises de côté. */
export async function modelesRanges(): Promise<{ liste: Modele[]; deCote: Modele[] }> {
  const tous = (await db.modeles.filter((m) => !m.archive).toArray()).sort(parRang);
  return { liste: tous.filter((m) => !m.deCote), deCote: tous.filter((m) => m.deCote) };
}

/** Enregistre l'ordre et le côté de chaque séance (rang = position). Ne touche qu'aux modèles qui changent. */
export async function enregistrerRangement(liste: Modele[], deCote: Modele[]) {
  const t = maintenant();
  const maj = [...liste.map((m) => ({ m, cote: false })), ...deCote.map((m) => ({ m, cote: true }))]
    .map(({ m, cote }, rang) => ({ m, cote, rang }))
    .filter(({ m, cote, rang }) => m.rang !== rang || !!m.deCote !== cote)
    .map(({ m, cote, rang }) => ({ ...m, rang, deCote: cote || undefined, modifieLe: t }));
  if (maj.length) await db.modeles.bulkPut(maj);
}

export async function majModele(id: string, maj: Partial<Pick<Modele, 'couleur' | 'archive' | 'deCote' | 'rang'>>) {
  const m = await db.modeles.get(id);
  if (m) await db.modeles.put({ ...m, ...maj, modifieLe: maintenant() });
}
