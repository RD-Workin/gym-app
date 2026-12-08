// « Composer ma séance » : l'app propose les exercices un par un (propriétaire : 04-seance, libellés relus par 11).
import { useState } from 'preact/hooks';
import { useRequete } from '../../core/requetes';
import { Aide, Bouton, Carte, Onglets } from '../../ui';
import { nouvelId } from '../../core/ids';
import { lien, naviguer } from '../../core/router';
import type { BlocModele } from '../../core/types';
import { ChoixExercice } from '../seance/ChoixExercice';
import { ChoixVersionBloc, versionHabituelle } from '../saisie/ChoixVersion';
import { OBJECTIFS, cibleSansUnite, demarrerSeance, tempsParSerieSec, uniteCible, type Objectif } from '../seance/logique';
import { analyserModele, poly, type TypeSeance } from './avis';
import { CarteAvis } from './CarteAvis';
import { enregistrerModele, nouveauModele } from './modeles';
import { Propositions, useBibliotheque } from './Propositions';
import { BUT_OBJECTIF, NOMS_OBJECTIF, blocPropose } from './suggestions';
import '../seance/seance.css';
import './modeles.css';

const TYPES: { type: TypeSeance; nom: string; detail: string }[] = [
  { type: 'push', nom: 'Push', detail: 'Pousser : pectoraux, épaules, triceps' },
  { type: 'pull', nom: 'Pull', detail: 'Tirer : dos, biceps' },
  { type: 'jambes', nom: 'Jambes', detail: 'Quadriceps, ischios, fessiers, mollets' },
  { type: 'upper', nom: 'Full Upper', detail: 'Tout le haut du corps : pecs, dos, épaules, bras (sans les jambes)' },
  { type: 'full', nom: 'Full body', detail: 'Tout le corps en une séance' },
  { type: 'autre', nom: 'Libre', detail: 'Tu choisis les muscles, l’app te propose tes exercices habituels' },
];


export function EcranComposer() {
  const biblio = useBibliotheque();
  const secParSerie = useRequete(tempsParSerieSec);
  const [type, setType] = useState<TypeSeance>();
  const [objectif, setObjectif] = useState<Objectif>('hypertrophie');
  const [blocs, setBlocs] = useState<BlocModele[]>([]);
  const [nom, setNom] = useState('');
  const [choix, setChoix] = useState(false);
  const [occupe, setOccupe] = useState(false);
  if (!biblio) return null;
  // Exercice ajouté : avec la version de la dernière fois (curl à la poulie, tractions explosives…), modifiable sous son nom.
  const ajouter = async (exerciceId: string, gros: boolean, enSecondes?: boolean) => {
    const b = { ...blocPropose(exerciceId, gros, objectif, nouvelId(), enSecondes), ...(await versionHabituelle(exerciceId)) };
    setBlocs((l) => [...l, b]);
  };

  /* Étape 1 : type et objectif */
  if (!type)
    return (
      <section class="sc">
        <div class="sc-entete">
          <a class="sc-lien" href={lien('/seance')}>
            ‹ Séance
          </a>
        </div>
        <h1>Composer ma séance</h1>
        <p class="sc-attenue sc-intro">Choisis le type de séance. L’app te propose ensuite les exercices un par un, et tu gardes ceux qui te plaisent.</p>
        <Carte
          titre={
            <>
              Ton objectif <Aide mot="objectif" />
            </>
          }
        >
          <Onglets
            label="Objectif"
            options={(Object.keys(OBJECTIFS) as Objectif[]).map((o) => ({ valeur: o, libelle: NOMS_OBJECTIF[o] }))}
            valeur={objectif}
            onChange={setObjectif}
          />
          <p class="sc-attenue sc-intro">
            {BUT_OBJECTIF[objectif]} : {OBJECTIFS[objectif].reps} reps par série.
          </p>
        </Carte>
        <span class="ui-surtitre">Type de séance</span>
        {TYPES.map((t) => (
          <Bouton
            key={t.type}
            variante="secondaire"
            taille="large"
            detail={t.detail}
            onClick={() => {
              setType(t.type);
              setNom(t.type === 'autre' ? 'Ma séance' : `Mon ${t.nom}`);
            }}
          >
            {t.nom}
          </Bouton>
        ))}
      </section>
    );

  if (choix)
    return (
      <ChoixExercice
        onAnnuler={() => setChoix(false)}
        onChoix={(e) => {
          void ajouter(e.id, poly(e), e.enSecondes);
          setChoix(false);
        }}
      />
    );

  /* Étape 2 : construction */
  const avis = analyserModele(nom, blocs, biblio.parId, type, secParSerie);
  const deplacer = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= blocs.length) return;
    const b = [...blocs];
    [b[i], b[j]] = [b[j], b[i]];
    setBlocs(b);
  };
  const valide = nom.trim() && blocs.length > 0;
  const enregistrer = async (lancer: boolean) => {
    if (!valide || occupe) return;
    setOccupe(true);
    const m = { ...nouveauModele(nom.trim()), blocs, type };
    await enregistrerModele(m);
    if (lancer) await demarrerSeance(m);
    naviguer('/seance');
  };
  const retour = () => {
    if (blocs.length && !confirm('Abandonner cette séance ? Les exercices choisis ne seront pas gardés.')) return;
    setBlocs([]);
    setType(undefined);
  };

  return (
    <section class="sc">
      <div class="sc-entete">
        <button type="button" class="sc-lien" onClick={retour}>
          ‹ Type de séance
        </button>
        <Bouton variante="contour" onClick={() => enregistrer(false)} disabled={!valide || occupe}>
          Enregistrer
        </Bouton>
      </div>
      <input class="sc-champ sc-champ-titre" placeholder="Nom de la séance" value={nom} onInput={(e) => setNom((e.target as HTMLInputElement).value)} aria-label="Nom de la séance" />
      <Propositions
        type={type}
        blocs={blocs}
        bibliotheque={biblio.exercices}
        frequence={biblio.frequence}
        onChoix={(p) => void ajouter(p.exercice.id, p.gros, p.exercice.enSecondes)}
        onAutre={() => setChoix(true)}
      />
      <Carte titre={`Ta séance${blocs.length ? ` · ${blocs.length} exercice${blocs.length > 1 ? 's' : ''}` : ''}`}>
        {blocs.length === 0 ? (
          <p class="sc-attenue sc-intro">Vide pour l’instant : choisis un exercice ci-dessus.</p>
        ) : (
          <ol class="mo-liste">
            {blocs.map((b, i) => {
              const e = biblio.parId.get(b.exerciceId);
              return (
                <li key={b.id} class="mo-ligne">
                  <span class="mo-num">{i + 1}</span>
                  <span class="mo-ligne-texte">
                    <b>{e?.nom ?? 'Exercice supprimé'}</b>
                    <span class="sc-attenue">
                      {b.seriesCibles} séries de {cibleSansUnite(b.repsCibles ?? '')} {uniteCible(e?.enSecondes)}
                    </span>
                  </span>
                  <span class="mo-ligne-actions">
                    <button type="button" class="sc-lien" disabled={i === 0} onClick={() => deplacer(i, -1)} aria-label={`Monter ${e?.nom ?? ''}`}>
                      ↑
                    </button>
                    <button type="button" class="sc-lien" disabled={i === blocs.length - 1} onClick={() => deplacer(i, 1)} aria-label={`Descendre ${e?.nom ?? ''}`}>
                      ↓
                    </button>
                    <button type="button" class="sc-lien danger" onClick={() => setBlocs(blocs.filter((_, j) => j !== i))} aria-label={`Retirer ${e?.nom ?? ''}`}>
                      ✕
                    </button>
                  </span>
                  {/* Sous le nom et les flèches, sur toute la largeur : les puces dépliées tiennent à plusieurs par ligne (relecture 11). */}
                  {e && <ChoixVersionBloc exercice={e} bloc={b} onMaj={(maj) => setBlocs((l) => l.map((x) => (x.id === b.id ? { ...x, ...maj } : x)))} />}
                </li>
              );
            })}
          </ol>
        )}
        {blocs.length > 0 && <p class="sc-attenue sc-intro">Séries et reps sont réglées selon ton objectif. Tu pourras les changer après l’enregistrement.</p>}
      </Carte>
      {blocs.length > 0 && <CarteAvis avis={avis} />}
      {valide && (
        <Bouton onClick={() => enregistrer(true)} disabled={occupe}>
          Enregistrer et démarrer
        </Bouton>
      )}
    </section>
  );
}
