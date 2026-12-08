// Détail d'une séance faite (propriétaire : 04-seance).
import { Fragment } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Aide, Bouton, Carte, ElementListe, Icone, Liste } from '../../ui';
import { celebrer, Flamme, feuArtifice, useCompteur, vibrer } from '../../anim';
import type { Exercice, Seance, Serie } from '../../core/types';
import { bilanAJouer, calculerBilan } from './bilan';
import { db } from '../../core/db';
import { lien, naviguer } from '../../core/router';
import { seanceEnCours, useRequete } from '../../core/requetes';
import { BandeauContexte } from '../contexte/BandeauContexte';
import { chargerHistoriqueHabitudes, creerModeleDepuisSeance, refaireSeance } from '../modeles/modeles';
import { habitudeDe, seancesHabituelles } from '../modeles/habitudes';
import { enregistrerHabitude, nomModelePropose } from '../modeles/SeancesHabituelles';
import { construireResumeUneSeance, copierResume } from '../donnees/exporter';
import { corrigerSeriesExercice, dureeSeanceSec, dureeTexte, groupes, pasCharge, resumeSeries, supprimerSeance } from './logique';
import { EditeurLignes } from '../saisie/EditeurLignes';
import { HauteursSeries } from './HauteursSeries';
import { nomStandard } from '../../core/variantes';
import { suitHauteur } from '../../core/hauteur';
import type { LigneSet } from '../saisie/saisieRapide';
import './seance.css';

export function EcranSeance({ id }: { id: string }) {
  // Juste après « Terminer » : bilan animé (une seule fois).
  const [bilan] = useState(() => bilanAJouer(id));
  const [copie, setCopie] = useState<string | null>(null);
  // Calculé à l'avance : Safari n'autorise la copie que dans le geste.
  const [resume, setResume] = useState<string | null>(null);
  // Exercice dont on corrige les séries (un seul à la fois).
  const [enCorrection, setEnCorrection] = useState<string>();
  useEffect(() => {
    let actif = true;
    construireResumeUneSeance(id).then((t) => actif && setResume(t), () => actif && setResume(null));
    return () => {
      actif = false;
    };
  }, [id]);
  const d = useRequete(async () => {
    const seance = await db.seances.get(id);
    if (!seance) return null;
    const series = await db.series.where('seanceId').equals(id).sortBy('ordre');
    const exercices = new Map((await db.exercices.bulkGet([...new Set(series.map((s) => s.exerciceId))])).filter((e) => !!e).map((e) => [e!.id, e!]));
    const modele = seance.modeleId ? await db.modeles.get(seance.modeleId) : undefined;
    const ids = [...new Set(series.map((s) => s.varianteId).filter((v): v is string => !!v))];
    const variantes = new Map((await db.variantes.bulkGet(ids)).filter((v) => !!v).map((v) => [v!.id, v!.nom]));
    // Séance libre refaite souvent : on propose d'en faire une séance type.
    const h = seance.modeleId || !seance.fin ? undefined : await chargerHistoriqueHabitudes();
    const habitude = h ? habitudeDe(seancesHabituelles(h.seances, h.modeles), id) : undefined;
    const autreEnCours = (await seanceEnCours())?.id;
    return { seance, series, exercices, modele, variantes, habitude, autreEnCours: autreEnCours && autreEnCours !== id ? autreEnCours : undefined };
  }, [id]);
  if (d === undefined) return null;
  if (d === null)
    return (
      <section class="sc">
        <p>
          Séance introuvable. <a href={lien('/seance')}>Retour</a>
        </p>
      </section>
    );
  const { seance, series, exercices, modele, variantes, habitude, autreEnCours } = d;

  // Un bloc par exercice, dans l'ordre de la première série ; supersets regroupés.
  const ordre: string[] = [];
  for (const s of series) if (!ordre.includes(s.exerciceId)) ordre.push(s.exerciceId);
  const blocs = ordre.map((exId) => ({ exId, supersetId: series.find((s) => s.exerciceId === exId)?.supersetId }));
  const grps = groupes(blocs.map((b) => ({ id: b.exId, exerciceId: b.exId, supersetId: b.supersetId })));
  // Durée = de la première à la dernière série notée (demande de Romain : pas de minuteur de repos, juste les heures d'encodage).
  const duree = dureeSeanceSec(series);

  const modeleDepuis = async () => {
    const nom = prompt('Nom du modèle', modele?.nom ? `${modele.nom} (bis)` : 'Ma séance');
    if (!nom?.trim()) return;
    await creerModeleDepuisSeance(id, nom.trim());
    naviguer('/modeles');
  };
  const refaire = async () => {
    await refaireSeance(id);
    naviguer('/seance');
  };
  const copier = async () => {
    if (!resume) return;
    const r = await copierResume(resume);
    if (r === 'copie') setCopie('Séance copiée en texte. Colle-la dans un message à ton coach ou dans une IA (ChatGPT, Claude), puis pose ta question.');
    if (r === 'partage') setCopie('Fichier texte de la séance créé : envoie-le à ton coach ou à une IA.');
  };
  const supprimer = async () => {
    if (!confirm('Supprimer cette séance et toutes ses séries ?')) return;
    await supprimerSeance(id);
    naviguer('/seance');
  };

  return (
    <section class="sc">
      <div class="sc-entete">
        <a class="sc-lien" href={lien('/seance')}>
          ‹ Séances
        </a>
      </div>
      <h1>{modele?.nom ?? 'Séance libre'}</h1>
      {bilan && seance.fin && <BilanAnime seance={seance} duree={duree} />}
      <BandeauContexte seance={seance} />
      {!seance.fin && (
        <Bouton taille="geant" href={lien('/seance')}>
          Reprendre la séance
        </Bouton>
      )}
      <Carte titre="Résumé">
        <span class="sc-num">
          {ordre.length} exercice{ordre.length > 1 ? 's' : ''} · {series.length} série{series.length > 1 ? 's' : ''}{duree ? ` · ${dureeTexte(duree)}` : ''}
        </span>
      </Carte>
      {grps.map((g) => (
        <Carte key={g[0]} titre={g.length > 1 ? 'Superset' : undefined}>
          <Liste>
            {g.map((i) => {
              const exId = blocs[i].exId;
              const sx = series.filter((s) => s.exerciceId === exId);
              const ex = exercices.get(exId);
              // Variante notée (dips barre droite…) : dans le titre ; la version standard garde son nom propre (barres parallèles).
              const nomsV = [...new Set(sx.map((s) => (s.varianteId ? (variantes.get(s.varianteId) ?? 'variante') : '')))];
              const avecV = nomsV.some(Boolean);
              const nomEx = `${ex?.nom ?? 'Exercice supprimé'}${avecV ? ` · ${nomsV.map((v) => v || nomStandard(ex).toLowerCase()).join(' + ')}` : ''}`;
              return (
                <Fragment key={exId}>
                  <ElementListe
                    titre={nomEx}
                    detail={resumeSeries(sx)}
                    href={lien(`/exercices/${exId}`)}
                    action={
                      enCorrection !== exId && (
                        <button type="button" class="sc-corriger" onClick={() => setEnCorrection(exId)} aria-label={`Corriger les séries de ${nomEx}`}>
                          Corriger
                        </button>
                      )
                    }
                  />
                  {enCorrection !== exId && sx.some((s) => s.hauteur != null || s.explosif) && (
                    <li class="sc-hauteurs">
                      <HauteursSeries series={sx} nom={nomEx} />
                    </li>
                  )}
                  {enCorrection === exId && (
                    <li class="sc-correction">
                      <CorrectionExercice
                        seance={seance}
                        exerciceId={exId}
                        exercice={ex}
                        series={sx}
                        onFin={(r) => {
                          setEnCorrection(undefined);
                          if (r === 'seance_supprimee') naviguer('/seance');
                        }}
                      />
                    </li>
                  )}
                </Fragment>
              );
            })}
          </Liste>
        </Carte>
      ))}
      {seance.fin && series.length > 0 && !autreEnCours && (
        <Bouton variante="primaire" taille="large" onClick={refaire} detail={modele && !modele.archive ? `Relance la séance type ${modele.nom}` : 'Mêmes exercices, même ordre, même nombre de séries'}>
          Refaire cette séance
        </Bouton>
      )}
      {habitude && (
        <Carte titre={`Tu as fait cette séance ${habitude.seances.length} fois`} ton="mise-en-avant">
          <p class="sc-attenue sc-intro">
            Enregistre-la en séance type <Aide mot="modele" /> : tu la relances en un geste, avec une cible de reps, et la charge proposée est plus juste.
          </p>
          <Bouton variante="secondaire" onClick={() => enregistrerHabitude(id, nomModelePropose(ordre, exercices))}>
            En faire une séance type
          </Bouton>
        </Carte>
      )}
      {series.length > 0 && (
        <Bouton variante="secondaire" icone="copier" onClick={copier} disabled={!resume} detail="Séries et comparaison avec la fois d’avant, en texte">
          Copier pour l’IA ou un coach
        </Bouton>
      )}
      {copie && (
        <Carte ton="progres">
          <p role="status">{copie}</p>
        </Carte>
      )}
      {series.length > 0 && !habitude && (
        <Bouton variante="secondaire" onClick={modeleDepuis}>
          Créer un modèle depuis cette séance
        </Bouton>
      )}
      <Bouton variante="danger" onClick={supprimer}>
        Supprimer la séance
      </Bouton>
    </section>
  );
}

/** Écran de fin de séance : les chiffres défilent, les records tombent un par un, la flamme s'allume. */
function BilanAnime({ seance, duree }: { seance: Seance; duree?: number }) {
  const b = useRequete(() => calculerBilan(seance), [seance.id]);
  const vol = useCompteur(b?.volumeKg ?? 0, 1200);
  const nb = useCompteur(b?.series ?? 0, 900);
  const min = useCompteur(Math.round((duree ?? 0) / 60), 900);
  useEffect(() => {
    if (!b) return;
    vibrer([20, 60, 20]);
    if (b.records.length) feuArtifice(Math.min(5, 2 + b.records.length));
    else celebrer();
  }, [!!b]);
  if (!b) return null;
  const autres = b.records.length - 4;
  return (
    <div class="bil" role="status">
      <div class="bil-titre anim-entree-titre">Séance terminée</div>
      <div class="bil-tuiles anim-cascade">
        <div>
          <span class="bil-chiffre">{vol.toLocaleString('fr-FR')}</span>
          <span class="bil-lib">kg soulevés</span>
        </div>
        <div>
          <span class="bil-chiffre">{nb}</span>
          <span class="bil-lib">séries</span>
        </div>
        {duree != null && duree >= 60 && (
          <div>
            <span class="bil-chiffre">{min}</span>
            <span class="bil-lib">minutes</span>
          </div>
        )}
      </div>
      {b.records.length > 0 && (
        <ul class="bil-records">
          {b.records.slice(0, 4).map((t, i) => (
            <li key={t} class={`bil-record d${i}`}>
              <span class="ui-medaille anim-medaille-tourne">
                <Icone nom="records" />
              </span>
              <span>
                <b>Record</b> {t}
              </span>
            </li>
          ))}
          {autres > 0 && <li class="bil-plus">et {autres} autre{autres > 1 ? 's' : ''} record{autres > 1 ? 's' : ''}</li>}
        </ul>
      )}
      {b.semaines >= 2 && (
        <div class="bil-flamme">
          <Flamme />
          <span>
            <b>{b.semaines}</b> semaine{b.semaines > 1 ? 's' : ''} d'affilée avec au moins une séance
          </span>
        </div>
      )}
    </div>
  );
}

/** Correction des séries d'un exercice dans une séance déjà enregistrée (erreur de saisie). */
function CorrectionExercice({
  seance,
  exerciceId,
  exercice,
  series,
  onFin,
}: {
  seance: Seance;
  exerciceId: string;
  exercice?: Exercice;
  series: Serie[];
  onFin: (r?: 'corrigee' | 'seance_supprimee') => void;
}) {
  const modeCharge = series[0]?.modeCharge ?? exercice?.modeCharge ?? 'total';
  const tenu = series.some((s) => s.dureeSec != null) || !!exercice?.enSecondes;
  const [lignes, setLignes] = useState<LigneSet[]>(() =>
    series.map((s) => ({ id: s.id, type: s.type, reps: s.reps, chargeKg: s.chargeKg ?? 0, dureeSec: s.dureeSec ?? (tenu ? 30 : undefined), hauteur: s.hauteur, explosif: s.explosif })),
  );
  const [sel, setSel] = useState(0);
  const [occupe, setOccupe] = useState(false);
  const nom = exercice?.nom ?? 'cet exercice';
  const enregistrer = async (vide?: boolean) => {
    if (occupe) return;
    if (vide && !confirm(`Retirer ${nom} de cette séance (${series.length} série${series.length > 1 ? 's' : ''}) ?`)) return;
    setOccupe(true);
    try {
      onFin(await corrigerSeriesExercice(seance.id, exerciceId, vide ? [] : lignes, { modeCharge, enSecondes: tenu }));
    } finally {
      setOccupe(false);
    }
  };
  return (
    <div class="ui-pile">
      <p class="sc-attenue">Touche une série pour la corriger, retire-la ou ajoute-en une, puis enregistre.</p>
      <EditeurLignes
        lignes={lignes}
        setLignes={setLignes}
        sel={sel}
        setSel={setSel}
        modeCharge={modeCharge}
        tenu={tenu}
        pas={pasCharge(exercice?.equipement)}
        poidsCorporelKg={seance.contexte?.poidsCorporelKg}
        idChamps={`corr-${exerciceId}`}
        hauteur={!tenu && (suitHauteur(exercice) || series.some((s) => s.hauteur != null || s.explosif))}
      />
      <Bouton icone="valider" onClick={() => enregistrer()} disabled={occupe}>
        Enregistrer la correction
      </Bouton>
      <div class="sc-ligne">
        <Bouton variante="secondaire" onClick={() => onFin()}>
          Annuler
        </Bouton>
        <Bouton variante="danger" onClick={() => enregistrer(true)} disabled={occupe}>
          Retirer l’exercice
        </Bouton>
      </div>
    </div>
  );
}
