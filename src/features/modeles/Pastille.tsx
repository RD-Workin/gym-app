// Pastille d'une séance type : sa couleur et ses initiales (propriétaire : 04-seance).
import { hexCouleur } from './rangement';
import './rangement.css';

export function Pastille({ couleur, initiales }: { couleur?: string; initiales: string }) {
  const hex = hexCouleur(couleur);
  return (
    // Initiales en CSS (::before) : le texte du bouton reste le nom de la séance.
    <span class={`rg-pastille${hex ? '' : ' vide'}`} style={hex ? { background: hex } : undefined} data-i={initiales} aria-hidden="true" />
  );
}
