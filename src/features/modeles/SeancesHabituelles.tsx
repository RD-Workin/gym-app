// Carte « Tes séances habituelles » de l'écran Séance (propriétaire : 04-seance, libellés relus par 11).
// Les séances libres refaites souvent sont proposées comme modèle : « Refaire » relance la dernière.
import { useState } from 'preact/hooks';
import { Aide, Bouton, Carte } from '../../ui';
import { naviguer } from '../../core/router';
import type { Exercice, Id } from '../../core/types';
import { LIBELLES_TYPE, seriesParMuscle, typeSeance } from './avis';
import type { Habitude } from './habitudes';
import { creerModeleDepuisSeance, refaireSeance } from './modeles';

/** Nom court d'une habitude d'après ses muscles (« Push », « Jambes »…), sinon « Ta séance habituelle ». */
export function nomHabitude(exercices: Id[], parId: Map<Id, Exercice>): string {
  const t = typeSeance('', seriesParMuscle(exercices.map((exerciceId) => ({ id: exerciceId, exerciceId })), parId));
  return t === 'autre' ? 'Ta séance habituelle' : LIBELLES_TYPE[t].split(' (')[0];
}

/** Nom proposé pour la séance type tirée d'une habitude. */
export const nomModelePropose = (exercices: Id[], parId: Map<Id, Exercice>) => ((n) => (n === 'Ta séance habituelle' ? 'Ma séance' : n))(nomHabitude(exercices, parId));

const ilYa = (iso: string) => {
  const j = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  return j <= 0 ? "aujourd'hui" : j === 1 ? 'hier' : `il y a ${j} j`;
};

/** « Développé couché, Tractions, Dips et 2 autres » */
export function listeExercices(ids: Id[], parId: Map<Id, Exercice>, max = 3): string {
  const noms = ids.map((id) => parId.get(id)?.nom).filter((n): n is string => !!n);
  const reste = noms.length - max;
  return reste > 0 ? `${noms.slice(0, max).join(', ')} et ${reste} autre${reste > 1 ? 's' : ''}` : noms.join(', ');
}

/** Enregistre la dernière séance d'une habitude en séance type (nom demandé), puis ouvre son aperçu. */
export async function enregistrerHabitude(seanceId: Id, nomPropose: string) {
  const nom = prompt('Nom de la séance type', nomPropose);
  if (!nom?.trim()) return;
  const id = await creerModeleDepuisSeance(seanceId, nom.trim());
  naviguer(`/seance/apercu/${id}`);
}

export function SeancesHabituelles({ habitudes, parId }: { habitudes: Habitude[]; parId: Map<Id, Exercice> }) {
  const [occupe, setOccupe] = useState(false);
  if (!habitudes.length) return null;
  const refaire = async (h: Habitude) => {
    if (occupe) return;
    setOccupe(true);
    await refaireSeance(h.derniere.id);
    setOccupe(false);
  };
  return (
    <Carte titre="Tes séances habituelles" ton="mise-en-avant">
      <p class="sc-attenue sc-intro">
        Tu refais souvent ces exercices. Relance la dernière en un geste : mêmes exercices, même ordre, et l’app te propose la charge <Aide mot="chargeProposee" />.
      </p>
      {habitudes.slice(0, 3).map((h, i) => {
        const nom = nomHabitude(h.derniere.exercices, parId);
        return (
          <div key={h.derniere.id} class="ui-pile mo-habitude">
            <Bouton
              taille={i === 0 ? 'geant' : 'large'}
              variante={i === 0 ? 'primaire' : 'secondaire'}
              disabled={occupe}
              onClick={() => refaire(h)}
              detail={`${listeExercices(h.derniere.exercices, parId)} · ${h.seances.length} fois, la dernière ${ilYa(h.derniere.debut)}`}
            >
              Refaire : {nom}
            </Bouton>
            <button type="button" class="sc-lien" onClick={() => enregistrerHabitude(h.derniere.id, nomModelePropose(h.derniere.exercices, parId))}>
              En faire une séance type (cible de reps, charge proposée plus juste)
            </button>
          </div>
        );
      })}
    </Carte>
  );
}
