import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

export type SensTransition = 'avant' | 'arriere' | 'onglet';

/** Sens d'une navigation : plus profond = avant, moins profond = arrière, autre onglet = fondu-zoom. */
export function sensTransition(depuis: string, vers: string): SensTransition {
  const a = depuis.split('/').filter(Boolean);
  const b = vers.split('/').filter(Boolean);
  if (a[0] !== b[0]) return 'onglet';
  return b.length >= a.length ? 'avant' : 'arriere';
}

/**
 * Anime l'entrée de chaque écran (transform + opacity seulement, ~260 ms).
 * Pas d'animation au premier affichage : le contenu s'affiche tout de suite (LCP, Lighthouse).
 */
export function TransitionEcran({ chemin, children }: { chemin: string; children: ComponentChildren }) {
  const precedent = useRef<string | null>(null);
  const sens = useRef<SensTransition | null>(null);
  if (precedent.current !== chemin) {
    sens.current = precedent.current === null ? null : sensTransition(precedent.current, chemin);
    precedent.current = chemin;
  }
  return (
    <Ecran key={chemin} sens={sens.current}>
      {children}
    </Ecran>
  );
}

/** Un écran : la classe d'entrée (cascade des blocs) ne vit que le temps de l'entrée, pour ne pas rejouer sur ce qui s'ajoute ensuite. */
function Ecran({ sens, children }: { sens: SensTransition | null; children: ComponentChildren }) {
  const [entree, setEntree] = useState(!!sens);
  useEffect(() => {
    if (!sens) return;
    const t = window.setTimeout(() => setEntree(false), 900);
    return () => window.clearTimeout(t);
  }, []);
  return <div class={['anim-ecran', sens, entree ? 'entree' : ''].filter(Boolean).join(' ')}>{children}</div>;
}
