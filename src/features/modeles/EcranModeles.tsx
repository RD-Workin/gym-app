// Modèles de séance : liste et éditeur (propriétaire : 04-seance).
import { useState } from 'preact/hooks';
import { ChoixVersionBloc, versionHabituelle } from '../saisie/ChoixVersion';
import { Aide, Bouton, Carte, ElementListe, Liste, Onglets, PanneauConseils } from '../../ui';
import { CONSEILS_OBJECTIFS } from '../../data/conseils';
import { db } from '../../core/db';
import { lien, naviguer } from '../../core/router';
import { useRequete } from '../../core/requetes';
import { nouvelId } from '../../core/ids';
import type { BlocModele, Modele } from '../../core/types';
import { ChoixExercice } from '../seance/ChoixExercice';
import { OBJECTIFS, demarrerSeance, dureeHabituelleSec, groupes, tempsParSerieSec, type Objectif } from '../seance/logique';
import { objectifDesBlocs } from '../seance/progressionCharge';
import { blocsOrigine, enregistrerModele, memesBlocs, nouveauModele, origineDe } from './modeles';
import { analyserModele, facteurDuree, seriesPrevues, LIBELLES_VERDICT, type TypeSeance } from './avis';
import { CarteAvis } from './CarteAvis';
import { Pastille } from './Pastille';
import { initiales, parRang } from './rangement';
import { Propositions, useBibliotheque } from './Propositions';
import { BUT_OBJECTIF, CIBLE_SECONDES, NOMS_OBJECTIF, blocPropose } from './suggestions';
import '../seance/seance.css';
import './modeles.css';

export function EcranModeles({ id }: { id?: string }) {
  // Ordre choisi dans « Ranger », celles mises de côté à la fin.
  const modeles = useRequete(async () => (await db.modeles.filter((m) => !m.archive).toArray()).sort((a, b) => Number(!!a.deCote) - Number(!!b.deCote) || parRang(a, b)));
  const biblio = useBibliotheque();
  const [edite, setEdite] = useState<Modele>();
  // Ouvert depuis « Modifier la séance » sur l'aperçu : éditeur direct, retour à l'aperçu à la fin.
  const direct = id ? modeles?.find((m) => m.id === id) : undefined;
  if (direct && !edite) return <EditeurModele initial={direct} onFin={() => naviguer(`/seance/apercu/${direct.id}`)} onSupprime={() => naviguer('/seance')} />;
  if (edite) return <EditeurModele initial={edite} onFin={() => setEdite(undefined)} />;
  if (!modeles || !biblio) return null;
  const ini = initiales(modeles);

  return (
    <section class="sc">
      <div class="sc-entete">
        <a class="sc-lien" href={lien('/seance')}>
          ‹ Séance
        </a>
      </div>
      <h1>Modèles de séance</h1>
      <p class="sc-attenue sc-intro">Une séance type = une liste d'exercices avec leurs séries et leurs reps. Touche-en une pour voir ses exercices, puis la démarrer ou la modifier.</p>
      {modeles.length > 1 && (
        <Bouton variante="contour" href={lien('/modeles/ranger')} detail="Ordre, couleurs, séances mises de côté ou supprimées">
          Ranger mes séances types
        </Bouton>
      )}
      {modeles.length ? (
        <Liste label="Modèles">
          {modeles.map((m) => (
            <ElementListe
              key={m.id}
              debut={<Pastille couleur={m.couleur} initiales={ini.get(m.id) ?? ''} />}
              titre={m.nom}
              detail={`${m.deCote ? 'de côté · ' : ''}${m.blocs.length} exercices · avis : ${LIBELLES_VERDICT[analyserModele(m.nom, m.blocs, biblio.parId, m.type as TypeSeance | undefined).verdict].toLowerCase()}`}
              href={lien(`/seance/apercu/${m.id}`)}
            />
          ))}
        </Liste>
      ) : (
        <p class="sc-attenue">Aucun modèle. Crée-en un, ou ouvre une séance faite et choisis « Créer un modèle depuis cette séance ».</p>
      )}
      <Bouton taille="geant" icone="plus" href={lien('/modeles/composer')} detail="L’app te propose les exercices un par un">
        Composer une séance
      </Bouton>
      <Bouton variante="contour" icone="plus" onClick={() => setEdite(nouveauModele())}>
        Créer une séance vide (tout à la main)
      </Bouton>
    </section>
  );
}

function EditeurModele({ initial, onFin, onSupprime = onFin }: { initial: Modele; onFin: () => void; onSupprime?: () => void }) {
  const [m, setM] = useState<Modele>(initial);
  const [choix, setChoix] = useState(false);
  // Objectif : propose les reps par défaut (d'après les cibles déjà là) ; chaque exercice reste modifiable à la main.
  const [objectif, setObjectif] = useState<Objectif>(() => objectifDesBlocs(initial.blocs));
  const [suggestions, setSuggestions] = useState(false);
  const exercices = useRequete(async () => new Map((await db.exercices.toArray()).map((e) => [e.id, e])));
  const secParSerie = useRequete(tempsParSerieSec);
  // Durée : recalée sur tes dernières fois avec cette séance (plan enregistré), si tu l'as déjà faite.
  const habituelle = useRequete(() => dureeHabituelleSec(initial.id, seriesPrevues(initial.blocs)), [initial.id]);
  const biblio = useBibliotheque();
  if (!exercices || !biblio) return null;
  const origine = origineDe(initial);
  const blocsDOrigine = origine ? blocsOrigine(origine, [...exercices.values()]) : [];
  const modifieDepuisOrigine = origine && blocsDOrigine.length > 0 && !memesBlocs(m.blocs, blocsDOrigine);
  const avis = analyserModele(m.nom, m.blocs, exercices, m.type as TypeSeance | undefined, secParSerie, facteurDuree(initial.blocs, habituelle?.sec, secParSerie));
  if (choix)
    return (
      <ChoixExercice
        onAnnuler={() => setChoix(false)}
        onChoix={(e) => {
          const b: BlocModele = { id: nouvelId(), exerciceId: e.id, seriesCibles: 3, repsCibles: e.enSecondes ? CIBLE_SECONDES : OBJECTIFS[objectif].reps };
          void versionHabituelle(e.id).then((v) => setM((x) => x && { ...x, blocs: [...x.blocs, { ...b, ...v }] }));
          setChoix(false);
        }}
      />
    );

  const majBloc = (i: number, maj: Partial<BlocModele>) => setM({ ...m, blocs: m.blocs.map((b, j) => (j === i ? { ...b, ...maj } : b)) });
  const deplacer = (i: number, d: -1 | 1) => {
    const blocs = [...m.blocs];
    const j = i + d;
    if (j < 0 || j >= blocs.length) return;
    [blocs[i], blocs[j]] = [blocs[j], blocs[i]];
    setM({ ...m, blocs });
  };
  const lier = (i: number) => {
    // Lie le bloc i au précédent (superset), ou le délie.
    const prec = m.blocs[i - 1];
    const b = m.blocs[i];
    if (b.supersetId && prec?.supersetId === b.supersetId) return majBloc(i, { supersetId: undefined });
    const sid = prec.supersetId ?? nouvelId();
    setM({ ...m, blocs: m.blocs.map((x, j) => (j === i - 1 || j === i ? { ...x, supersetId: sid } : x)) });
  };
  const nettoyer = (blocs: BlocModele[]) => {
    // Un superset d'un seul bloc n'en est pas un.
    const g = groupes(blocs);
    return blocs.map((b, i) => (b.supersetId && g.find((x) => x.includes(i))!.length < 2 ? { ...b, supersetId: undefined } : b));
  };
  const valide = m.nom.trim() && m.blocs.length;
  const enregistrer = async () => {
    if (!valide) return;
    await enregistrerModele({ ...m, nom: m.nom.trim(), blocs: nettoyer(m.blocs), origine });
    onFin();
  };
  const lancer = async () => {
    await enregistrer();
    const frais = await db.modeles.get(m.id);
    if (frais) await demarrerSeance(frais);
    naviguer('/seance');
  };
  const revenirOrigine = () => {
    if (!confirm(`Remettre les exercices du modèle « ${origine} » fourni avec l'app ? Tes changements sur cette séance seront remplacés (rien n'est enregistré avant « Enregistrer »).`)) return;
    setM({ ...m, blocs: blocsDOrigine });
  };
  const archiver = async () => {
    if (!confirm(`Supprimer le modèle « ${m.nom} » ? Les séances faites restent.`)) return;
    if (await db.modeles.get(m.id)) await enregistrerModele({ ...m, archive: true });
    onSupprime();
  };
  const num = (v: string) => {
    const n = parseInt(v, 10);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };

  return (
    <section class="sc">
      <div class="sc-entete">
        <button type="button" class="sc-lien" onClick={onFin}>
          ‹ Annuler
        </button>
        <Bouton onClick={enregistrer} disabled={!valide}>
          Enregistrer
        </Bouton>
      </div>
      <input class="sc-champ sc-champ-titre" placeholder="Nom (Push, Pull, Jambes…)" value={m.nom} onInput={(e) => setM({ ...m, nom: (e.target as HTMLInputElement).value })} aria-label="Nom du modèle" />
      <p class="sc-attenue sc-intro">Ajoute, retire ou déplace des exercices, et règle les séries et les reps de chacun. Rien n’est gardé avant « Enregistrer ».</p>
      <CarteAvis avis={avis} max={1} />
      {modifieDepuisOrigine && (
        <Bouton variante="contour" onClick={revenirOrigine} detail={`Les exercices de « ${origine} » fournis avec l’app`}>
          Revenir au modèle d’origine
        </Bouton>
      )}
      {m.blocs.map((b, i) => {
        const enSuperset = !!b.supersetId && (m.blocs[i - 1]?.supersetId === b.supersetId || m.blocs[i + 1]?.supersetId === b.supersetId);
        return (
          <Carte key={b.id} titre={`${i + 1}${enSuperset ? ' · superset' : ''}`} ton={enSuperset ? 'mise-en-avant' : 'neutre'}>
            <div class="sc-nom-bloc">{exercices.get(b.exerciceId)?.nom ?? 'Exercice supprimé'}</div>
            {exercices.get(b.exerciceId) && (
              <ChoixVersionBloc exercice={exercices.get(b.exerciceId)!} bloc={b} onMaj={(maj) => setM((x) => x && { ...x, blocs: x.blocs.map((y) => (y.id === b.id ? { ...y, ...maj } : y)) })} />
            )}
            <div class="sc-grille deux">
              <label>
                Séries
                <input class="sc-champ" inputMode="numeric" value={b.seriesCibles ?? ''} onInput={(e) => majBloc(i, { seriesCibles: num((e.target as HTMLInputElement).value) })} />
              </label>
              <label>
                {exercices.get(b.exerciceId)?.enSecondes ? 'Secondes' : 'Reps'}
                <input class="sc-champ" value={b.repsCibles ?? ''} placeholder={exercices.get(b.exerciceId)?.enSecondes ? CIBLE_SECONDES : '8-10'} onInput={(e) => majBloc(i, { repsCibles: (e.target as HTMLInputElement).value.trim() || undefined })} />
              </label>
            </div>
            <input class="sc-champ" placeholder="Note (technique, tempo…)" value={b.note ?? ''} onInput={(e) => majBloc(i, { note: (e.target as HTMLInputElement).value || undefined })} />
            <div class="sc-ligne sc-actions-bloc">
              <button type="button" class="sc-lien" disabled={i === 0} onClick={() => deplacer(i, -1)} aria-label="Monter">
                ↑
              </button>
              <button type="button" class="sc-lien" disabled={i === m.blocs.length - 1} onClick={() => deplacer(i, 1)} aria-label="Descendre">
                ↓
              </button>
              {i > 0 && (
                <button type="button" class="sc-lien" onClick={() => lier(i)}>
                  {b.supersetId && m.blocs[i - 1].supersetId === b.supersetId ? 'Délier' : 'Superset avec ↑'}
                </button>
              )}
              <button type="button" class="sc-lien danger" onClick={() => setM({ ...m, blocs: m.blocs.filter((_, j) => j !== i) })}>
                Retirer l’exercice
              </button>
            </div>
          </Carte>
        );
      })}
      {suggestions ? (
        <Propositions
          titre="Ajouter un exercice"
          type={avis.type}
          blocs={m.blocs}
          bibliotheque={biblio.exercices}
          frequence={biblio.frequence}
          onChoix={(p) => {
            const b = blocPropose(p.exercice.id, p.gros, objectif, nouvelId(), p.exercice.enSecondes);
            void versionHabituelle(p.exercice.id).then((v) => setM((x) => x && { ...x, blocs: [...x.blocs, { ...b, ...v }] }));
          }}
          onAutre={() => setChoix(true)}
        />
      ) : (
        <>
          <Bouton variante="contour" icone="plus" onClick={() => setSuggestions(true)} detail="Selon ce qui manque à ta séance">
            Ajouter un exercice proposé par l’app
          </Bouton>
          <Bouton variante="contour" icone="plus" onClick={() => setChoix(true)}>
            Chercher un exercice à ajouter
          </Bouton>
        </>
      )}
      <details class="mo-details">
        <summary>
          <span>
            Objectif : {NOMS_OBJECTIF[objectif]} <Aide mot="objectif" />
          </span>
          <span class="sc-attenue">Reps proposées pour les exercices ajoutés</span>
        </summary>
        <Onglets
          label="Objectif de la séance"
          options={(Object.keys(OBJECTIFS) as Objectif[]).map((o) => ({ valeur: o, libelle: NOMS_OBJECTIF[o] }))}
          valeur={objectif}
          onChange={setObjectif}
        />
        <p class="sc-attenue">
          {BUT_OBJECTIF[objectif]} : {OBJECTIFS[objectif].reps} reps par série, proposées pour les exercices ajoutés.
        </p>
        <PanneauConseils key={objectif} fiche={CONSEILS_OBJECTIFS[objectif]} titre={`Conseils · ${NOMS_OBJECTIF[objectif]}`} />
        {m.blocs.length > 0 && (
          <Bouton variante="contour" onClick={() => setM({ ...m, blocs: m.blocs.map((b) => (exercices.get(b.exerciceId)?.enSecondes ? b : { ...b, repsCibles: OBJECTIFS[objectif].reps })) })}>
            Mettre {OBJECTIFS[objectif].reps} reps partout
          </Bouton>
        )}
      </details>
      {valide && (
        <Bouton variante="secondaire" onClick={lancer}>
          Enregistrer et démarrer
        </Bouton>
      )}
      <Bouton variante="danger" onClick={archiver}>
        Supprimer le modèle
      </Bouton>
    </section>
  );
}
