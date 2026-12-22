// Couleur principale de l'app, au choix dans Réglages (09-animations, maquette validée le 2026-12-22).
// Six teintes seulement : ni vert (progrès) ni doré (records), pour garder le sens des couleurs.
// Rangée dans db.reglages (incluse dans les sauvegardes) et recopiée dans localStorage
// pour être appliquée dès le premier affichage, sans éclair orange au lancement.
import { db } from './db';

export interface CouleurApp {
  cle: string;
  nom: string;
  /** Couleur d'action (--c-action). */
  hex: string;
  /** Texte posé sur cette couleur (--c-action-encre). */
  encre: string;
}

export const COULEURS_APP: readonly CouleurApp[] = [
  { cle: 'orange', nom: 'Orange', hex: '#ff7a3d', encre: '#1a0d05' },
  { cle: 'framboise', nom: 'Framboise', hex: '#ff5384', encre: '#22040e' },
  { cle: 'violet', nom: 'Violet', hex: '#a284ff', encre: '#120a2a' },
  { cle: 'bleu', nom: 'Bleu', hex: '#4f9dff', encre: '#04142b' },
  { cle: 'turquoise', nom: 'Turquoise', hex: '#25c6d8', encre: '#03191c' },
  { cle: 'blanc', nom: 'Blanc', hex: '#e9eef5', encre: '#0d1015' },
];
export const COULEUR_DEFAUT = 'orange';
export const CLE_COULEUR = 'apparence.couleur';
const CLE_LOCALE = 'gym.couleur';

export const trouverCouleur = (cle: unknown): CouleurApp =>
  COULEURS_APP.find((c) => c.cle === cle) ?? COULEURS_APP[0];

/** Pose la couleur sur :root. La valeur par défaut retire les surcharges (theme.css fait foi). */
export function appliquerCouleur(cle: unknown) {
  const c = trouverCouleur(cle);
  const s = document.documentElement.style;
  if (c.cle === COULEUR_DEFAUT) {
    s.removeProperty('--c-action');
    s.removeProperty('--c-action-encre');
  } else {
    s.setProperty('--c-action', c.hex);
    s.setProperty('--c-action-encre', c.encre);
  }
  document.documentElement.dataset.couleur = c.cle;
}

export async function couleurApp(): Promise<string> {
  return trouverCouleur((await db.reglages.get(CLE_COULEUR))?.valeur).cle;
}

export async function reglerCouleur(cle: string) {
  const c = trouverCouleur(cle);
  appliquerCouleur(c.cle);
  try {
    localStorage.setItem(CLE_LOCALE, c.cle);
  } catch {
    /* stockage local indisponible : la base suffit */
  }
  await db.reglages.put({ cle: CLE_COULEUR, valeur: c.cle });
}

/** Au lancement : copie locale tout de suite, puis la base (qui fait foi, ex. après une restauration). */
export function amorcerCouleur() {
  try {
    appliquerCouleur(localStorage.getItem(CLE_LOCALE));
  } catch {
    /* rien */
  }
  void couleurApp().then((cle) => {
    appliquerCouleur(cle);
    try {
      localStorage.setItem(CLE_LOCALE, cle);
    } catch {
      /* rien */
    }
  });
}
