// Choix de la version d'un exercice (matériel, prise, variante d'exécution), en séance et dans « Noter une perf ».
// Chaque combinaison est suivie à part (dernière fois, courbes, records) : voir core/variantes.ts.
import { useState } from 'preact/hooks';
import { Aide } from '../../ui';
import './saisie.css';
import type { Exercice, Id, Variante } from '../../core/types';
import {
  LIBELLES_MATERIEL,
  attributsDe,
  executionsDe,
  majuscule,
  materielsDe,
  nomVersion,
  prisesDe,
  sontDipsAuxBarres,
  type Attributs,
} from '../../core/variantes';
import { obtenirVersion } from '../exercices/exercices';

interface Props {
  exercice: Exercice;
  variantes: Variante[];
  /** '' = version standard. */
  varianteId: Id | '';
  onChange: (id: Id | '') => void;
}

interface Ligne {
  cle: keyof Attributs;
  titre: string;
  options: { valeur: string; libelle: string }[];
}

export function ChoixVersion({ exercice, variantes, varianteId, onChange }: Props) {
  const v = variantes.find((x) => x.id === varianteId);
  const a: Attributs = v ? attributsDe(v) : {};
  const mats = materielsDe(exercice, variantes);
  const prises = prisesDe(exercice, variantes);
  const execs = executionsDe(exercice, variantes);
  const [ouvert, setOuvert] = useState(false);
  const [autre, setAutre] = useState<string>();

  const lignes: Ligne[] = [];
  if (mats.length) lignes.push({ cle: 'materiel', titre: 'Matériel', options: mats.map((m) => ({ valeur: m, libelle: majuscule(LIBELLES_MATERIEL[m]) })) });
  if (prises.length) lignes.push({ cle: 'prise', titre: 'Prise', options: prises.map((p) => ({ valeur: p, libelle: majuscule(p) })) });
  const standardExec = sontDipsAuxBarres(exercice.nom) ? 'Barres parallèles' : 'Classique';
  // Plusieurs choix (curl : matériel + prise) : repliés sous la version choisie, avec la ligne « Variante » pour en créer une.
  const replier = lignes.length + (execs.length ? 1 : 0) > 1;
  if (execs.length || replier) {
    lignes.push({ cle: 'execution', titre: 'Variante', options: [{ valeur: '', libelle: standardExec }, ...execs.map((x) => ({ valeur: x, libelle: majuscule(x) }))] });
  }
  if (!lignes.length) return null;

  const choisir = async (cle: keyof Attributs, valeur: string) => {
    const std = cle === 'materiel' ? mats[0] : cle === 'prise' ? prises[0] : '';
    const suivant: Attributs = { ...a, [cle]: valeur && valeur !== std ? valeur : undefined };
    onChange(await obtenirVersion(exercice.id, suivant));
  };
  const valeurDe = (l: Ligne) => a[l.cle] ?? l.options[0].valeur;

  // Une seule ligne de choix (développé couché, élévations…) : affichée telle quelle.
  const replie = replier && !ouvert;
  return (
    <div class="cv" role="group" aria-label="Version de l'exercice">
      {replier && (
        <button type="button" class="cv-resume" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}>
          <span class="cv-titre">Version</span>
          <b>{nomVersion(exercice, v, variantes)}</b>
          <span class="cv-changer">{ouvert ? 'OK' : 'Changer'}</span>
        </button>
      )}
      {!replie &&
        lignes.map((l) => (
          <div key={l.cle} class="cv-ligne" role={replier ? undefined : 'group'} aria-label={replier ? undefined : l.titre}>
            {/* Une seule ligne : pas de titre (les puces se suffisent, et « + Autre » tient sur la même ligne) ; le « ? » passe en fin de ligne. */}
            {replier && (
              <span class="cv-titre">
                {l.titre} {l.cle === 'execution' && <Aide mot="variante" />}
              </span>
            )}
            {l.options.map((o) => (
              <button key={o.valeur} type="button" class="cv-option" aria-pressed={valeurDe(l) === o.valeur} onClick={() => void choisir(l.cle, o.valeur)}>
                {o.libelle}
              </button>
            ))}
            {l.cle === 'execution' &&
              (autre === undefined ? (
                <button type="button" class="cv-option cv-plus" onClick={() => setAutre('')}>
                  + Autre
                </button>
              ) : (
                <form
                  class="cv-autre"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const x = autre.trim();
                    setAutre(undefined);
                    if (x) void choisir('execution', x.toLowerCase());
                  }}
                >
                  <input autoFocus value={autre} maxLength={40} placeholder="ex. tempo lent" aria-label="Nom de la variante" onInput={(e) => setAutre(e.currentTarget.value)} />
                  <button type="submit" class="cv-option" aria-pressed>
                    OK
                  </button>
                </form>
              ))}
            {!replier && l.cle === 'execution' && <Aide mot="variante" />}
          </div>
        ))}
    </div>
  );
}
