// Aperçu d'une séance type avant de la lancer (propriétaire : 04-seance).
// Toucher une séance sur l'écran Séance ouvre cet aperçu : exercices, séries, dernière fois,
// avec « Démarrer » et « Modifier la séance » (éditeur de modèle).
import { useState } from 'preact/hooks';
import { Aide, Bouton } from '../../ui';
import { useCompteur, vibrer } from '../../anim';
import { db } from '../../core/db';
import { lien, naviguer } from '../../core/router';
import { seanceEnCours, useRequete } from '../../core/requetes';
import type { BlocModele, Exercice, Serie } from '../../core/types';
import { idCatalogue, liensCatalogue } from '../exercices/exercices';
import { Vignette } from '../exercices/Vignette';
import { dureeEstimeeSec, dureeTexteMin, seriesPrevues, SERIES_PAR_DEFAUT } from '../modeles/avis';
import { cibleSansUnite, demarrerSeance, derniereFois, dureeHabituelleSec, groupes, pasCharge, resumeSeries, tempsParSerieSec, uniteCible } from './logique';
import { nouvelId } from '../../core/ids';
import { libelleGroupe } from '../../data/groupes';
import { hexCouleur } from '../modeles/rangement';
import { seriesDuresParMuscle } from '../progression/analyse';
import { apportParMuscle, musclesDelaisses, objectifDuJour, type ObjectifJour } from './apercu';
import { plageDuBloc, proposer, seancesPrecedentes } from './progressionCharge';
import './seance.css';

async function charger(id: string) {
  const modele = await db.modeles.get(id);
  if (!modele || modele.archive) return null;
  const ids = [...new Set(modele.blocs.map((b) => b.exerciceId))];
  const exercices = new Map((await db.exercices.bulkGet(ids)).filter((e): e is Exercice => !!e).map((e) => [e.id, e]));
  // Dernière fois, par exercice : séries de travail de la séance la plus récente qui le contient.
  const avant = new Map<string, Serie[]>();
  await Promise.all(
    ids.map(async (exId) => {
      const s = await derniereFois(exId);
      if (s.length) avant.set(exId, s);
    }),
  );
  const derniere = (await db.seances.where('modeleId').equals(id).reverse().sortBy('debut')).find((s) => s.fin);
  const enCours = await seanceEnCours();
  const liens = await liensCatalogue();
  const secParSerie = await tempsParSerieSec();
  // Déjà faite : sa durée moyenne de tes dernières fois ; sinon l'estimation d'après le plan.
  const habituelle = await dureeHabituelleSec(id, seriesPrevues(modele.blocs));

  // Ce qui t'attend aujourd'hui : la charge proposée de chaque exercice (même règle qu'en séance).
  const poids = (await db.seances.orderBy('debut').reverse().toArray()).find((x) => x.contexte.poidsCorporelKg)?.contexte.poidsCorporelKg;
  const objectifPour = async (b: Pick<BlocModele, 'exerciceId' | 'varianteId' | 'repsCibles' | 'seriesCibles'>, e?: Exercice) => {
    if (!e) return null;
    const hist = await seancesPrecedentes(b.exerciceId, undefined, b.varianteId, 6);
    const p = proposer({ historique: hist, plage: plageDuBloc(b, !!e.enSecondes), nbSeries: b.seriesCibles, mode: hist[0]?.[0]?.modeCharge ?? e.modeCharge, pas: pasCharge(e.equipement), enSecondes: !!e.enSecondes, poidsCorporelKg: poids });
    return objectifDuJour(p, hist[0]);
  };
  const objectifs = new Map<string, ObjectifJour | null>();
  await Promise.all(modele.blocs.map(async (b) => objectifs.set(b.id, await objectifPour(b, exercices.get(b.exerciceId)))));

  // Muscles sur 7 jours glissants (séries dures déjà faites) + ce que la séance ajoute ; muscles délaissés.
  const maintenant = new Date();
  const tous = new Map((await db.exercices.toArray()).map((e) => [e.id, e]));
  const depuis60 = new Date(maintenant.getTime() - 60 * 864e5).toISOString();
  const recentes = await db.series.filter((x) => x.faiteLe >= depuis60).toArray();
  const fait7 = new Map(seriesDuresParMuscle(recentes, tous, new Date(maintenant.getTime() - 7 * 864e5).toISOString()).map((m) => [m.groupe, m.series]));
  const apport = apportParMuscle(modele.blocs, tous);
  const delaisse = musclesDelaisses(recentes, tous, maintenant).find((m) => !apport.has(m.groupe));
  // Exercice à proposer pour le muscle délaissé : le dernier fait avec ce muscle en principal.
  let suggestion: { exercice: Exercice; bloc: BlocModele; objectif: ObjectifJour | null } | undefined;
  if (delaisse) {
    const derniereSerie = recentes.filter((x) => tous.get(x.exerciceId)?.groupesMusculaires[0] === delaisse.groupe).sort((a, b) => b.faiteLe.localeCompare(a.faiteLe))[0];
    const e = derniereSerie && tous.get(derniereSerie.exerciceId);
    if (e && !e.archive) {
      const bloc: BlocModele = { id: nouvelId(), exerciceId: e.id, varianteId: derniereSerie.varianteId, seriesCibles: 3, repsCibles: '10-12' };
      suggestion = { exercice: e, bloc, objectif: await objectifPour(bloc, e) };
    }
  }
  return { modele, exercices, avant, derniere, enCours, liens, secParSerie, habituelle, objectifs, fait7, apport, delaisse, suggestion, tous };
}

/** Barres des muscles : de 0 à 25 séries, bande verte 10-20 (repère de l'écran Progrès). */
const ECHELLE = 25;
const pct = (n: number) => `${Math.min(100, (n / ECHELLE) * 100)}%`;
const fmtN = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });

const ilYa = (iso?: string) => {
  if (!iso) return 'Jamais faite';
  const j = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  return `Faite ${j <= 0 ? "aujourd'hui" : j === 1 ? 'hier' : `il y a ${j} jours`}`;
};

export function EcranApercu({ id }: { id: string }) {
  const d = useRequete(() => charger(id), [id]);
  const [occupe, setOccupe] = useState(false);
  /** Exercice ajouté pour un muscle délaissé : il part avec la séance, la séance type ne change pas. */
  const [ajout, setAjout] = useState(false);
  const blocs = d ? [...d.modele.blocs, ...(ajout && d.suggestion ? [d.suggestion.bloc] : [])] : [];
  const nbSeries = seriesPrevues(blocs);
  const habituelle = d?.habituelle;
  const minutes = Math.round((habituelle?.sec ?? dureeEstimeeSec(blocs, d?.secParSerie)) / 60);
  const nbExos = useCompteur(blocs.length, 600);
  const nbS = useCompteur(nbSeries, 800);
  const nbMin = useCompteur(minutes, 900);

  if (d === undefined) return null;
  if (d === null)
    return (
      <section class="sc">
        <p>
          Séance introuvable. <a href={lien('/seance')}>Retour aux séances</a>
        </p>
      </section>
    );
  const { modele, exercices, avant, derniere, enCours, liens, objectifs, fait7, delaisse, suggestion, tous } = d;
  if (ajout && suggestion) {
    exercices.set(suggestion.exercice.id, suggestion.exercice);
    objectifs.set(suggestion.bloc.id, suggestion.objectif);
  }
  const apport = apportParMuscle(blocs, tous);
  const avecObjectif = blocs.filter((b) => objectifs.get(b.id));
  const nbMontent = avecObjectif.filter((b) => objectifs.get(b.id)!.monte).length;
  // Muscles de la séance (le plus sollicité d'abord), plus le muscle délaissé une fois ajouté.
  const muscles = [...apport].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([groupe, plus]) => ({ groupe, fait: fait7.get(groupe) ?? 0, plus }));
  const couleur = hexCouleur(modele.couleur);

  const demarrer = async () => {
    if (occupe) return;
    setOccupe(true);
    vibrer(15);
    await demarrerSeance(modele, blocs);
    naviguer('/seance');
  };

  return (
    <section class="sc ap" style={couleur ? `--c-seance: ${couleur}` : undefined}>
      <div class="sc-entete">
        <a class="sc-lien" href={lien('/seance')}>
          ‹ Séances
        </a>
      </div>
      <div class="ap-tete">
        <span class="ui-surtitre">Aperçu de la séance</span>
        <h1 class="ap-titre anim-entree-titre">{modele.nom}</h1>
        <span class="sc-attenue">
          {ilYa(derniere?.debut)}
          {habituelle && ` · durée moyenne de ${habituelle.n > 1 ? `tes ${habituelle.n} dernières fois` : 'ta dernière fois'}`}
        </span>
      </div>
      <div class="bil-tuiles ap-tuiles anim-cascade">
        <div>
          <span class="bil-chiffre">{nbExos}</span>
          <span class="bil-lib">exercice{blocs.length > 1 ? 's' : ''}</span>
        </div>
        <div>
          <span class="bil-chiffre">{nbS}</span>
          <span class="bil-lib">séries</span>
        </div>
        <div>
          <span class="bil-chiffre">{habituelle ? '' : '≈ '}{minutes >= 60 ? dureeTexteMin(minutes) : nbMin}</span>
          <span class="bil-lib">{habituelle ? (minutes >= 60 ? 'en moyenne' : 'min en moyenne') : minutes >= 60 ? 'durée estimée' : 'min estimées'}</span>
        </div>
      </div>
      <Bouton variante="contour" href={lien(`/modeles/${modele.id}`)} detail="Ajouter, retirer ou déplacer des exercices, changer séries et reps">
        Modifier la séance
      </Bouton>

      {nbMontent > 0 && (
        <p class="ap-bilan" role="status">
          <b class="ap-bilan-n">{nbMontent}</b>
          <span>
            exercice{nbMontent > 1 ? 's' : ''} sur {blocs.length} {nbMontent > 1 ? 'peuvent' : 'peut'} monter aujourd’hui.
            {avecObjectif.length > nbMontent && ` Pour ${avecObjectif.length - nbMontent > 1 ? 'les autres' : 'l’autre'} : même charge, ou un peu moins.`}
          </span>
        </p>
      )}

      <span class="ui-surtitre">Au programme aujourd’hui</span>
      {blocs.length === 0 ? (
        <p class="sc-attenue">Aucun exercice dans cette séance. Touche « Modifier la séance » pour en ajouter.</p>
      ) : (
        <ol class="ap-liste anim-cascade">
          {groupes(blocs).map((g) => (
            <li key={blocs[g[0]].id} class={g.length > 1 ? 'ap-superset' : undefined}>
              {g.length > 1 && <span class="ap-superset-lib">Superset : enchaîne les deux exercices</span>}
              {g.map((i) => (
                <LigneExo key={blocs[i].id} n={i + 1} bloc={blocs[i]} exercice={exercices.get(blocs[i].exerciceId)} avant={avant.get(blocs[i].exerciceId)} objectif={objectifs.get(blocs[i].id)} catalogueId={idCatalogue({ id: blocs[i].exerciceId, nom: exercices.get(blocs[i].exerciceId)?.nom ?? '' }, liens)} />
              ))}
            </li>
          ))}
        </ol>
      )}

      {blocs.length > 0 && (
        <div class="ap-muscles">
          <div class="ap-muscles-tete">
            <span class="ap-muscles-titre">
              Tes muscles sur 7 jours <Aide mot="seriesDures" />
            </span>
            <span class="sc-attenue ap-petit">séries dures</span>
          </div>
          <p class="sc-attenue ap-petit ap-legende">
            <span><i class="ap-pastille fait" aria-hidden="true" />déjà fait</span>
            <span><i class="ap-pastille plus" aria-hidden="true" />cette séance</span>
            <span><i class="ap-pastille bande" aria-hidden="true" />visé : 10 à 20</span>
          </p>
          <ul class="ap-barres" aria-label="Séries par muscle">
            {muscles.map((m) => {
              const t = m.fait + m.plus;
              return (
                <li key={m.groupe} class="ap-barre-ligne">
                  <span class="ap-barre-nom">{libelleGroupe(m.groupe)}</span>
                  <span class="ap-barre" aria-hidden="true">
                    <span class="ap-barre-bande" />
                    <span class="ap-barre-fait" style={`width: ${pct(m.fait)}`} />
                    <span class="ap-barre-plus" style={`left: ${pct(m.fait)}; width: ${pct(m.plus)}`} />
                  </span>
                  <span class={`ap-barre-total${t >= 10 ? ' cible' : t < 4 ? ' peu' : ''}`} aria-label={`${libelleGroupe(m.groupe)} : ${fmtN(m.fait)} déjà faites, ${fmtN(m.plus)} aujourd’hui`}>
                    {fmtN(t)}
                  </span>
                </li>
              );
            })}
          </ul>
          {delaisse && suggestion && (
            <div class="ap-delaisse">
              <span>
                <b>{libelleGroupe(delaisse.groupe)}</b> : rien depuis {delaisse.jours} jours.
              </span>
              {ajout ? (
                <span class="ap-delaisse-ok">
                  {suggestion.exercice.nom} ajouté en fin de séance · 3 séries{suggestion.objectif ? ` · ${suggestion.objectif.texte.replace(/^[▲=] /, '')}` : ''}
                </span>
              ) : (
                <button type="button" class="ap-delaisse-btn" onClick={() => setAjout(true)}>
                  Ajouter {suggestion.exercice.nom} (3 séries)
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <div class="ap-bas">
        {enCours ? (
          <Bouton taille="geant" href={lien('/seance')} detail="Termine-la avant d’en démarrer une autre">
            Reprendre la séance en cours
          </Bouton>
        ) : (
          <Bouton taille="geant" icone="seance" class="anim-reflet" onClick={demarrer} disabled={occupe || blocs.length === 0}>
            Démarrer {modele.nom}
          </Bouton>
        )}
      </div>
    </section>
  );
}

function LigneExo({ n, bloc, exercice, avant, catalogueId, objectif }: { n: number; bloc: BlocModele; exercice?: Exercice; avant?: Serie[]; catalogueId?: string; objectif?: ObjectifJour | null }) {
  const series = bloc.seriesCibles ?? SERIES_PAR_DEFAUT;
  const cible = `${series} série${series > 1 ? 's' : ''}${bloc.repsCibles ? ` de ${cibleSansUnite(bloc.repsCibles)} ${uniteCible(exercice?.enSecondes)}` : ''}`;
  return (
    <a class="ap-exo anim-appui" href={lien(`/exercices/${bloc.exerciceId}`)}>
      <span class="ap-num">{n}</span>
      <Vignette photo={exercice?.photo} catalogueId={catalogueId} groupes={exercice?.groupesMusculaires ?? []} />
      <span class="ap-texte">
        <span class="ap-nom">{exercice?.nom ?? 'Exercice supprimé'}</span>
        <span class="ap-cible">
          {cible}
        </span>
        {avant?.length ? (
          <span class="ap-avant">
            Dernière fois : <b>{resumeSeries(avant)}</b>
          </span>
        ) : null}
        {objectif && (
          <span class={`ap-auj${objectif.monte ? ' monte' : ''}`}>
            Aujourd’hui : <b>{objectif.texte}</b>
          </span>
        )}
        {bloc.note && <span class="ap-note">{bloc.note}</span>}
      </span>
    </a>
  );
}
