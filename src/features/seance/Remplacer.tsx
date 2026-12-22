import { useEffect, useState } from 'preact/hooks';
import type { Exercice, Id } from '../../core/types';
import { libelleGroupe } from '../../data/groupes';
import { EQUIPEMENTS } from '../../data/groupes';
import { chargerAlternatives, depuisQuand, type Alternative } from './remplacer';

/**
 * Feuille « Remplacer <exercice> » : exercices pour les mêmes muscles, déjà faits d'abord avec leur charge.
 * Choisir = l'exercice prend la place de l'autre dans la séance du jour (même nombre de séries et de reps).
 */
export function FeuilleRemplacer({
  cible,
  exclus,
  reps,
  poidsCorporelKg,
  onChoix,
  onChercher,
  onFermer,
}: {
  cible: Exercice;
  exclus: Set<Id>;
  reps: number;
  poidsCorporelKg?: number;
  onChoix: (e: Exercice) => void;
  onChercher: () => void;
  onFermer: () => void;
}) {
  const [alts, setAlts] = useState<Alternative[]>();
  useEffect(() => {
    void chargerAlternatives(cible, exclus, reps, poidsCorporelKg).then(setAlts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cible.id]);
  const muscles = cible.groupesMusculaires.slice(0, 2).map(libelleGroupe).join(', ').toLowerCase();
  return (
    <div class="sc-feuille-fond" onClick={onFermer}>
      <div class="sc-feuille" role="dialog" aria-modal="true" aria-label={`Remplacer ${cible.nom}`} onClick={(e) => e.stopPropagation()}>
        <span class="sc-feuille-poignee" aria-hidden="true" />
        <div class="sc-entete">
          <h2 class="sc-feuille-titre">Remplacer {cible.nom}</h2>
          <button type="button" class="sc-lien sc-lien-discret" onClick={onFermer}>
            Fermer
          </button>
        </div>
        <p class="sc-attenue sc-feuille-intro">
          Mêmes muscles{muscles ? ` : ${muscles}` : ''}.{alts?.some((a) => a.derniereLe) ? ' Ceux que tu as déjà faits d’abord, avec leur charge.' : ''} Ta séance type ne change pas.
        </p>
        {!alts ? null : alts.length === 0 ? (
          <p class="sc-attenue">Aucun autre exercice pour ces muscles dans ta bibliothèque. Cherche-en un autre ci-dessous.</p>
        ) : (
          <ul class="sc-alts" aria-label="Exercices de remplacement">
            {alts.map((a) => (
              <li key={a.exercice.id}>
                <button type="button" class="sc-alt" onClick={() => onChoix(a.exercice)}>
                  <span class="sc-alt-texte">
                    <b>{a.exercice.nom}</b>
                    <span class="sc-attenue">
                      {EQUIPEMENTS[a.exercice.equipement]} · {depuisQuand(a.derniereLe)}
                    </span>
                  </span>
                  {a.charge && <span class={`sc-alt-charge${a.connu ? ' connu' : ''}`}>{a.charge}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
        <button type="button" class="sc-lien sc-feuille-chercher" onClick={onChercher}>
          Chercher un autre exercice
        </button>
      </div>
    </div>
  );
}
