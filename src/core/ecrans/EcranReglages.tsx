import { useEffect, useState } from 'preact/hooks';
import { Bouton, Carte } from '../../ui';
import { SCHEMA_VERSION } from '../db';
import { lien } from '../router';
import { useRequete } from '../requetes';
import { contexteAutoActif, reglerContexteAuto } from '../../features/contexte/contexte';
import { echauffementActif, reglerEchauffement } from '../../features/seance/logique';
import { COULEURS_APP, couleurApp, reglerCouleur } from '../couleurApp';
import { vibrer } from '../../anim';
import { LEXIQUE } from '../../data/lexique';
import { EtapesDemarrage } from './EcranAccueil';
import './accueil.css';

export function EcranReglages() {
  const [persistant, setPersistant] = useState<boolean | null>(null);
  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersistant);
  }, []);
  const meteoAuto = useRequete(contexteAutoActif);
  const echauffement = useRequete(echauffementActif);
  const couleur = useRequete(couleurApp);

  return (
    <section class="ui-pile acc">
      <h1>Réglages</h1>
      <Carte titre="Couleur de l'app">
        <p class="ui-attenue reg-couleur-texte">Pour les boutons, la barre du bas et le halo des écrans.</p>
        <div class="reg-couleurs" role="group" aria-label="Couleur de l'app">
          {COULEURS_APP.map((c, i) => (
            <button
              key={c.cle}
              type="button"
              class="reg-couleur"
              style={{ '--c': c.hex }}
              aria-pressed={couleur === c.cle}
              onClick={() => {
                vibrer();
                void reglerCouleur(c.cle);
              }}
            >
              <i aria-hidden="true" />
              {c.nom}
              {i === 0 && <small>par défaut</small>}
            </button>
          ))}
        </div>
      </Carte>
      <Carte titre="Ces couleurs ne changent pas">
        <ul class="reg-fixes">
          <li><b class="vert" />Vert : tu progresses</li>
          <li><b class="or" />Doré : vrai record</li>
          <li><b class="seances" />Couleurs de tes séances types</li>
        </ul>
      </Carte>
      <label style={{ display: 'flex', gap: 'var(--e-3, 12px)', alignItems: 'flex-start', cursor: 'pointer' }}>
        <input
          type="checkbox"
          style={{ width: '24px', height: '24px', margin: 0, flex: 'none', accentColor: 'var(--c-action)' }}
          checked={meteoAuto !== false}
          disabled={meteoAuto === undefined}
          onChange={(e) => void reglerContexteAuto((e.target as HTMLInputElement).checked)}
        />
        <span>
          Météo automatique
          <small style={{ display: 'block', opacity: 0.7 }}>
            {meteoAuto !== false
              ? 'Température récupérée au début de chaque séance (position approximative).'
              : 'Désactivée : aucune localisation, aucun appel réseau.'}
          </small>
        </span>
      </label>
      <label style={{ display: 'flex', gap: 'var(--e-3, 12px)', alignItems: 'flex-start', cursor: 'pointer' }}>
        <input
          type="checkbox"
          style={{ width: '24px', height: '24px', margin: 0, flex: 'none', accentColor: 'var(--c-action)' }}
          checked={echauffement !== false}
          disabled={echauffement === undefined}
          onChange={(e) => void reglerEchauffement((e.target as HTMLInputElement).checked)}
        />
        <span>
          Proposer un échauffement
          <small style={{ display: 'block', opacity: 0.7 }}>
            {echauffement !== false
              ? 'Au premier exercice et aux exercices à la barre : 2 ou 3 séries légères, toujours faciles à passer.'
              : 'Désactivé : tu t’échauffes de ton côté.'}
          </small>
        </span>
      </label>

      <Carte titre="Tes données">
        <p>Tout est enregistré sur ce téléphone, sans compte. Pense à faire une sauvegarde de temps en temps.</p>
        {persistant === false && (
          <p class="ui-attenue">
            Pour que le téléphone ne les efface pas : ajoute l'app à l'écran d'accueil (Safari › Partager › Sur l'écran d'accueil).
          </p>
        )}
        <Bouton variante="secondaire" icone="donnees" href={lien('/donnees')}>
          Sauvegarder, restaurer, exporter
        </Bouton>
      </Carte>

      <Carte titre="Aide">
        <details class="reg-aide">
          <summary>Pour bien démarrer</summary>
          <EtapesDemarrage />
        </details>
        <details class="reg-aide">
          <summary>Les mots de l'app</summary>
          <dl class="reg-lexique">
            {Object.values(LEXIQUE).map((m) => (
              <div key={m.terme}>
                <dt>{m.terme}</dt>
                <dd>{m.definition}</dd>
              </div>
            ))}
          </dl>
        </details>
      </Carte>

      <p class="ui-attenue" style={{ fontSize: 'var(--t-xs)', margin: 0 }}>
        Version des données : {SCHEMA_VERSION}
        {persistant ? ' · stockage protégé' : ''}
      </p>
    </section>
  );
}
