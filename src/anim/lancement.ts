// Lancement d'une séance : l'écran s'ouvre en cercle dans la couleur de la séance, son nom en grand.
import { mouvementReduit } from './mouvement';
import { vibrer } from './retours';

let dernierAppui: [number, number] | undefined;
if (typeof document !== 'undefined') {
  // Le cercle part du doigt : on retient le dernier appui.
  document.addEventListener('pointerdown', (e) => (dernierAppui = [e.clientX, e.clientY]), { capture: true, passive: true });
}

/**
 * Joue le lancement (≈ 0,85 s) puis rend la main ; le voile s'efface ensuite tout seul pendant que la séance s'affiche.
 * Sans effet (résolu tout de suite) si « mouvement réduit ».
 */
export function lancement(o: { titre: string; detail?: string; couleur?: string }): Promise<void> {
  if (mouvementReduit() || typeof document === 'undefined') return Promise.resolve();
  const v = document.createElement('div');
  v.className = 'anim-lancement';
  v.setAttribute('aria-hidden', 'true');
  const [x, y] = dernierAppui ?? [innerWidth / 2, innerHeight * 0.7];
  v.style.setProperty('--lx', `${Math.round(x)}px`);
  v.style.setProperty('--ly', `${Math.round(y)}px`);
  if (o.couleur) v.style.setProperty('--lc', o.couleur);
  const t = document.createElement('div');
  t.className = 'anim-lancement-titre';
  t.textContent = o.titre;
  v.appendChild(t);
  if (o.detail) {
    const d = document.createElement('div');
    d.className = 'anim-lancement-detail';
    d.textContent = o.detail;
    v.appendChild(d);
  }
  document.body.appendChild(v);
  vibrer([15, 40, 25]);
  return new Promise((ok) => {
    window.setTimeout(() => {
      ok();
      v.classList.add('fin');
      window.setTimeout(() => v.remove(), 450);
    }, 850);
  });
}
