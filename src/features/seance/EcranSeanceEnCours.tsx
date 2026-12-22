// Séance en cours (propriétaire : 04-seance).
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Aide, PanneauConseils } from '../../ui';
import { EQUIPEMENTS } from '../../data/groupes';
import { CONSEILS_SEANCE, conseilsExercice } from '../../data/conseils';
import { LEXIQUE } from '../../data/lexique';
import { Bouton, Carte, ElementListe, Icone, IndicationLest, Liste, Onglets, Puce, Stepper, ToastRecord } from '../../ui';
import { LEST_MAX_KG, LEST_MIN_KG, uniteCharge } from '../../core/calculs';
import { db } from '../../core/db';
import { maintenant, nouvelId } from '../../core/ids';
import { lien, naviguer } from '../../core/router';
import { seanceEnCours, useRequete } from '../../core/requetes';
import { Anneau, braisesSur, bulle, COULEURS_PROGRES, ecraser, eclatSur, feuArtifice, sauter, vibrer } from '../../anim';
import { objectifAtteintPar } from '../objectifs/objectifs';
import { recordsDeLaSerie } from '../progression/donnees';
import type { Exercice, Modele, Seance, Serie, Variante } from '../../core/types';
import { BandeauContexte } from '../contexte/BandeauContexte';
import { SEANCES_BONUS, rangDepart } from '../../data/bibliotheque';
import { chargerHistoriqueHabitudes, origineDe, refaireSeance } from '../modeles/modeles';
import { seancesHabituelles } from '../modeles/habitudes';
import { SeancesHabituelles, nomHabitude } from '../modeles/SeancesHabituelles';
import { apprendreOrdre, type Famille } from '../modeles/ordre';
import { CarteAujourdhui, type InfoFamille } from '../modeles/Aujourdhui';
import { Pastille } from '../modeles/Pastille';
import { hexCouleur, initiales, parRang } from '../modeles/rangement';
import { ChoixExercice } from './ChoixExercice';
import { FeuilleRemplacer } from './Remplacer';
import { Chrono } from './Chrono';
import { marquerBilan } from './bilan';
import { useEcranAllume } from './ecranAllume';
import { ChoixTraction } from '../saisie/ChoixTraction';
import { aDesVersions, exerciceEnVersion } from '../../core/variantes';
import { ChoixVersion } from '../saisie/ChoixVersion';
import { hauteurCourte, hauteurMax, suitHauteur } from '../../core/hauteur';
import {
  demarrerSeance,
  echauffementActif,
  echauffementAProposer,
  pasCharge,
  reglerEchauffement,
  derniereFois,
  dureeTexte,
  ecrirePlan,
  enregistrerSerie,
  cibleSansUnite,
  formatCharge,
  formatSerie,
  groupes,
  lirePlan,
  preremplir,
  progresVsDerniereFois,
  resumeSeries,
  terminerSeance,
  uniteCible,
  type PlanSeance,
  type Saisie,
} from './logique';
import { plageDuBloc, proposer, resumeProposition, seancesPrecedentes } from './progressionCharge';
import './seance.css';

export function EcranSeanceEnCours() {
  const enCours = useRequete(async () => (await seanceEnCours()) ?? null);
  if (enCours === undefined) return null;
  return enCours ? <SeanceActive seance={enCours} /> : <Demarrage />;
}

/* ---------------- Démarrage : un geste pour relancer une séance type ---------------- */

function Demarrage() {
  const donnees = useRequete(async () => {
    const tous = await db.modeles.orderBy('nom').filter((m) => !m.archive).toArray();
    const seances = await db.seances.orderBy('debut').reverse().toArray();
    const derniere = new Map<string, string>();
    for (const s of seances) if (s.modeleId && !derniere.has(s.modeleId)) derniere.set(s.modeleId, s.debut);
    // Rotation : le modèle le moins récemment fait d'abord (jamais fait = en premier, dans l'ordre Push, Pull, Jambes…).
    // Les séances bonus (Home Gym, Callisthénie) passent après : on les choisit soi-même. Celles mises « De côté » n'y sont jamais.
    const bonus = (m: Modele) => (SEANCES_BONUS.has(origineDe(m) ?? '') ? 1 : 0);
    const rotation = tous
      .filter((m) => !m.deCote)
      .sort(
        (a, b) =>
          bonus(a) - bonus(b) ||
          (derniere.get(a.id) ?? '').localeCompare(derniere.get(b.id) ?? '') ||
          rangDepart(origineDe(a)) - rangDepart(origineDe(b)) ||
          a.nom.localeCompare(b.nom),
      );
    // « À faire ensuite » = la 1re de la rotation ; les autres suivent l'ordre choisi dans « Ranger » (sinon la rotation).
    const range = tous.some((m) => m.rang !== undefined);
    const modeles = rotation.length ? [rotation[0], ...(range ? rotation.slice(1).sort(parRang) : rotation.slice(1))] : [];
    const deCote = tous.filter((m) => m.deCote).sort(parRang);
    // Séances libres refaites souvent : proposées en tête (Romain compose sa séance exercice par exercice).
    const h = await chargerHistoriqueHabitudes();
    const habitudes = seancesHabituelles(h.seances, h.modeles);
    const parId = new Map((await db.exercices.toArray()).map((e) => [e.id, e]));
    // Séance proposée selon ton ordre réel (séances types et perso), sinon la rotation ci-dessus.
    const proposables = tous.filter((m) => !m.deCote).map((m) => ({ id: m.id, exercices: m.blocs.map((b) => b.exerciceId) }));
    const nomFamille = (f: Famille) =>
      f.startsWith('m:') ? (tous.find((m) => m.id === f.slice(2))?.nom ?? 'Séance') : nomHabitude(habitudes.find((x) => x.derniere.id === f.slice(2))?.derniere.exercices ?? [], parId);
    const ordre = apprendreOrdre(h.seances, proposables, habitudes, nomFamille);
    return { modeles, deCote, ini: initiales(tous), tous, derniere, recentes: seances.filter((s) => s.fin).slice(0, 5), premiere: seances.length === 0, habitudes, parId, ordre, nomFamille };
  });
  const [occupe, setOccupe] = useState(false);
  const [voirDeCote, setVoirDeCote] = useState(false);
  if (!donnees) return null;
  const { modeles, deCote, ini, tous, derniere, recentes, premiere, habitudes, parId, ordre, nomFamille } = donnees;
  const pastille = (m: Modele) => <Pastille couleur={m.couleur} initiales={ini.get(m.id) ?? ''} />;
  // Des habitudes : elles passent devant, les séances types restent juste en dessous.
  const avecHabitudes = habitudes.length > 0;

  const lancer = async (m?: Modele) => {
    if (occupe) return;
    setOccupe(true);
    await demarrerSeance(m);
    setOccupe(false);
  };
  const refaire = async (id: string) => {
    if (occupe) return;
    setOccupe(true);
    await refaireSeance(id);
    setOccupe(false);
  };
  const ilYa = (iso?: string) => {
    if (!iso) return 'jamais faite';
    const j = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
    return j === 0 ? "aujourd'hui" : j === 1 ? 'hier' : `il y a ${j} j`;
  };
  /** Nom, pastille et départ d'une famille (séance type ou séance perso) pour la carte « Aujourd'hui ». */
  const infoFamille = (f: Famille): InfoFamille | undefined => {
    if (f.startsWith('m:')) {
      const m = tous.find((x) => x.id === f.slice(2));
      if (!m) return undefined;
      return { nom: m.nom, pastille: pastille(m), detail: `${m.blocs.length} exercices · faite ${ilYa(derniere.get(m.id))}`, couleur: hexCouleur(m.couleur), href: lien(`/seance/apercu/${m.id}`), demarrer: () => void lancer(m) };
    }
    const hb = habitudes.find((x) => x.derniere.id === f.slice(2));
    if (!hb) return undefined;
    const nom = nomFamille(f);
    return { nom, pastille: <Pastille initiales={nom.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()} />, detail: `${hb.derniere.exercices.length} exercices · séance perso · faite ${ilYa(hb.derniere.debut)}`, demarrer: () => void refaire(hb.derniere.id) };
  };

  return (
    <section class="sc">
      <h1>Séance</h1>
      <p class="sc-attenue sc-intro">
        {avecHabitudes ? 'Refais une séance que tu fais souvent, ou choisis une séance type ' : 'Choisis une séance type '}
        <Aide mot="modele" /> pour voir ses exercices, la modifier ou la démarrer. Pendant la séance, tu fais les exercices dans l’ordre que tu veux.
      </p>
      {premiere && (
        <Carte titre="Ta première séance" ton="mise-en-avant">
          <p class="sc-attenue sc-intro">
            Compose-la à ton goût <Aide mot="composer" /> : l’app te propose les exercices un par un. Ou démarre directement une séance type ci-dessous.
          </p>
          <Bouton taille="geant" icone="plus" href={lien('/modeles/composer')}>
            Composer ma séance
          </Bouton>
        </Carte>
      )}
      {ordre && !premiere && <CarteAujourdhui ordre={ordre} info={infoFamille} occupe={occupe} />}
      <SeancesHabituelles habitudes={habitudes} parId={parId} />
      {tous.length > 0 ? (
        <>
          {/* « À faire ensuite » (rotation) seulement quand l'app n'a pas encore appris ton ordre. */}
          {modeles.length > 0 && !ordre && <Carte
            titre={premiere ? 'Séances types prêtes' : avecHabitudes ? 'Séance type à faire ensuite' : 'À faire ensuite'}
            aside={premiere ? undefined : <Puce>{ilYa(derniere.get(modeles[0].id))}</Puce>}
            ton={premiere || avecHabitudes ? 'neutre' : 'mise-en-avant'}
          >
            <Bouton
              taille={premiere || avecHabitudes ? 'large' : 'geant'}
              variante={premiere || avecHabitudes ? 'secondaire' : 'primaire'}
              href={lien(`/seance/apercu/${modeles[0].id}`)}
              detail={`${quoi(modeles[0])}${modeles[0].blocs.length} exercices`}
              debut={pastille(modeles[0])}
            >
              {modeles[0].nom}
            </Bouton>
          </Carte>}
          {(tous.length > 1 || ordre) && (
            <span class="ui-surtitre rg-surtitre">
              {ordre ? 'Tes séances types' : 'Autres séances types'}
              <a href={lien('/modeles/ranger')}>Ranger la liste</a>
            </span>
          )}
          {(ordre ? modeles : modeles.slice(1)).map((m) => (
            <Bouton key={m.id} variante="secondaire" taille="large" debut={pastille(m)} detail={`${quoi(m)}${m.blocs.length} exercices · ${ilYa(derniere.get(m.id))}`} href={lien(`/seance/apercu/${m.id}`)}>
              {m.nom}
            </Bouton>
          ))}
          {deCote.length > 0 && (
            <button type="button" class="rg-replie" aria-expanded={voirDeCote} onClick={() => setVoirDeCote(!voirDeCote)}>
              <span>›</span> De côté ({deCote.length})
            </button>
          )}
          {voirDeCote &&
            deCote.map((m) => (
              <Bouton key={m.id} class="rg-gris" variante="secondaire" taille="large" debut={pastille(m)} detail={`${quoi(m)}${m.blocs.length} exercices · ${ilYa(derniere.get(m.id))}`} href={lien(`/seance/apercu/${m.id}`)}>
                {m.nom}
              </Bouton>
            ))}
          <Bouton variante="contour" taille="large" onClick={() => lancer()} detail="Sans modèle : tu ajoutes les exercices au fur et à mesure">
            Séance libre
          </Bouton>
        </>
      ) : (
        <Carte titre="Aucun modèle">
          <p class="sc-attenue">Crée un modèle (Push, Pull, Jambes…) pour relancer une séance en un geste.</p>
          <Bouton taille="geant" onClick={() => lancer()} disabled={occupe}>
            Séance libre
          </Bouton>
        </Carte>
      )}
      <Bouton variante="contour" taille="large" href={lien('/exercices')} detail="Une perf faite sans lancer de séance ni de chrono">
        Noter un exercice
      </Bouton>
      {!premiere && (
        <Bouton variante="contour" icone="plus" href={lien('/modeles/composer')} detail="L’app te propose les exercices un par un">
          Composer une nouvelle séance
        </Bouton>
      )}
      <Bouton variante="contour" href={lien('/modeles')}>
        Toutes mes séances types
      </Bouton>
      {recentes.length > 0 && (
        <>
          <span class="ui-surtitre">Dernières séances</span>
          <Liste label="Dernières séances">
            {recentes.map((s) => (
              <ElementListe
                key={s.id}
                titre={new Date(s.debut).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
                detail={tous.find((m) => m.id === s.modeleId)?.nom ?? 'Séance libre'}
                href={lien(`/seance/${s.id}`)}
                action={
                  <button type="button" class="sc-corriger" disabled={occupe} onClick={() => refaire(s.id)} aria-label={`Refaire la séance du ${new Date(s.debut).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`}>
                    Refaire
                  </button>
                }
              />
            ))}
          </Liste>
        </>
      )}
    </section>
  );
}

/** Ce que travaille chaque séance fournie, en quelques mots (libellés : 11). Une séance renommée garde sa description d'origine. */
const QUOI: Record<string, string> = {
  Push: 'pectoraux, épaules, triceps',
  Pull: 'dos, biceps',
  'Full body': 'tout le corps',
  'Full Upper': 'tout le haut du corps',
  'Home Gym': 'à la maison, sans matériel',
  Callisthénie: 'au parc : barre fixe, barres parallèles',
};
const quoi = (m: Modele) => {
  const q = QUOI[origineDe(m) ?? ''];
  return q ? `${q} · ` : '';
};

/* ---------------- Séance active ---------------- */

function SeanceActive({ seance }: { seance: Seance }) {
  // Écran allumé tant que la séance est ouverte (relâché quand elle se termine).
  useEcranAllume();
  const [plan, setPlanLocal] = useState<PlanSeance>();
  useEffect(() => {
    void lirePlan(seance).then(setPlanLocal);
  }, [seance.id]);
  const setPlan = (p: PlanSeance) => {
    setPlanLocal(p);
    void ecrirePlan(p);
  };

  const series = useRequete(() => db.series.where('seanceId').equals(seance.id).sortBy('ordre'), [seance.id]) ?? [];
  const exercices = useRequete(async () => new Map((await db.exercices.toArray()).map((e) => [e.id, e])));
  const modele = useRequete(async () => (seance.modeleId ? ((await db.modeles.get(seance.modeleId)) ?? null) : null), [seance.modeleId]);

  const bloc = plan?.blocs[plan.actif];
  // Séries d'un passage : le même exercice peut être deux fois dans la séance (tractions explosives, puis lestées),
  // chaque passage a ses séries. Séries sans passage connu (anciennes, saisie rapide) : 1er passage de l'exercice.
  const seriesDe = (i: number): Serie[] => {
    const b = plan?.blocs[i];
    if (!plan || !b) return [];
    const premier = plan.blocs.findIndex((x) => x.exerciceId === b.exerciceId);
    return series.filter((s) => s.exerciceId === b.exerciceId && (s.blocId && plan.blocs.some((x) => x.id === s.blocId) ? s.blocId === b.id : premier === i));
  };
  // Plusieurs passages du même exercice (même version) : chacun se compare au passage de même rang la dernière fois.
  const memes = bloc && plan ? plan.blocs.filter((b) => b.exerciceId === bloc.exerciceId && (b.varianteId ?? '') === (bloc.varianteId ?? '')) : [];
  const rang = bloc && memes.length > 1 ? memes.findIndex((b) => b.id === bloc.id) : undefined;
  const exerciceBrut = bloc ? exercices?.get(bloc.exerciceId) : undefined;
  // Versions de l'exercice (dips barre droite, curl haltères · marteau, développé couché pause…) : la dernière fois est celle de la même version.
  const variantes = useRequete(async (): Promise<Variante[]> => (bloc ? await db.variantes.where('exerciceId').equals(bloc.exerciceId).sortBy('nom') : []), [bloc?.exerciceId]);
  const versions = !!exerciceBrut && !!variantes && (variantes.length > 0 || aDesVersions(exerciceBrut, variantes));
  // Matériel de la version choisie (élévations à la machine : charge totale, pas par main).
  const exercice = exerciceBrut && exerciceEnVersion(exerciceBrut, variantes?.find((v) => v.id === bloc?.varianteId));
  const avant = useRequete(
    async () => (!bloc ? [] : variantes ? await derniereFois(bloc.exerciceId, seance.id, variantes.length ? (bloc.varianteId ?? '') : undefined, rang) : undefined),
    [bloc?.exerciceId, bloc?.varianteId, seance.id, variantes?.length, rang],
  );
  // Charge et reps proposées aujourd'hui (double progression, comparée aux séances du même objectif).
  const historique = useRequete(
    async () => (!bloc ? [] : variantes ? await seancesPrecedentes(bloc.exerciceId, seance.id, variantes.length ? (bloc.varianteId ?? '') : undefined, 6, rang) : undefined),
    [bloc?.exerciceId, bloc?.varianteId, seance.id, variantes?.length, rang],
  );
  const poidsCorps = seance.contexte.poidsCorporelKg;
  const proposition = useMemo(() => {
    if (!bloc || !exercice || !historique) return null;
    return proposer({
      historique,
      plage: plageDuBloc(bloc, !!exercice.enSecondes),
      nbSeries: bloc.seriesCibles,
      mode: historique[0]?.[0]?.modeCharge ?? exercice.modeCharge,
      pas: pasCharge(exercice.equipement),
      enSecondes: !!exercice.enSecondes,
      poidsCorporelKg: poidsCorps,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historique, bloc?.id, bloc?.repsCibles, bloc?.seriesCibles, exercice?.modeCharge, exercice?.equipement, exercice?.enSecondes, poidsCorps]);
  // Référence du préremplissage : la proposition du jour, sinon la dernière fois.
  const reference = useMemo(() => (proposition ? (proposition.series as Serie[]) : avant), [proposition, avant]);
  // Au premier passage sur un exercice, on reprend la version de la dernière fois (curl aux haltères la dernière fois → haltères).
  useEffect(() => {
    if (!plan || !bloc || !variantes || plan.versionAuto?.includes(bloc.id)) return;
    const marquer = (varianteId?: string) =>
      setPlan({ ...plan, versionAuto: [...(plan.versionAuto ?? []), bloc.id], blocs: plan.blocs.map((b) => (b.id === bloc.id ? { ...b, varianteId } : b)) });
    if (bloc.varianteId || !variantes.length || seriesDe(plan.actif).length > 0) {
      marquer(bloc.varianteId);
      return;
    }
    void derniereFois(bloc.exerciceId, seance.id).then((d) => {
      const vid = d[d.length - 1]?.varianteId;
      marquer(vid && variantes.some((v) => v.id === vid) ? vid : undefined);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan?.actif, bloc?.id, variantes]);
  const faites = bloc && plan ? seriesDe(plan.actif) : [];
  const travailFaites = faites.filter((s) => s.type !== 'echauffement');
  const proposerEchauffement = useRequete(echauffementActif);
  const etapesEchauf = bloc && plan?.echauffement?.blocId === bloc.id ? plan.echauffement.etapes : undefined;

  const [choix, setChoix] = useState(false);
  /** Feuille « Remplacer », puis recherche libre d'un remplaçant. */
  const [remplacer, setRemplacer] = useState<false | 'feuille' | 'chercher'>(false);
  /** Bloc dont le remplaçant vient d'être gardé dans la séance type (message de confirmation). */
  const [garde, setGarde] = useState<string>();
  const [edition, setEdition] = useState<Serie>();
  const [rirVisible, setRirVisible] = useState(false);
  const [saisie, setSaisie] = useState<Saisie>();
  const [toast, setToast] = useState<string>();
  const [occupe, setOccupe] = useState(false);
  /** Dernière série validée : elle « s'imprime » dans la liste. */
  const [nouvelle, setNouvelle] = useState<string>();
  /** Exercice bouclé qu'on prolonge (« Ajouter une série ») : la saisie revient. */
  const [enPlus, setEnPlus] = useState(false);
  /** Exercice qui vient de passer dans « Faits » : sa ligne s'imprime et sa coche se dessine. */
  const [justeFini, setJusteFini] = useState<string>();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Préremplissage à chaque changement d'exercice ou de série.
  useEffect(() => {
    if (!bloc || !exercices || !avant || !historique || !reference) return;
    if (edition) {
      setSaisie({ chargeKg: edition.chargeKg, reps: edition.reps, dureeSec: edition.dureeSec, hauteur: edition.hauteur, explosif: edition.explosif, rir: edition.rir, type: edition.type, modeCharge: edition.modeCharge, reglagesMachine: edition.reglagesMachine });
      setRirVisible(edition.rir != null);
    } else {
      setSaisie(preremplir(exercice, bloc, faites, reference, etapesEchauf));
    }
  }, [bloc?.id, faites.length, reference, historique, exercices, edition?.id, etapesEchauf]);

  const grps = useMemo(() => groupes(plan?.blocs ?? []), [plan?.blocs]);
  if (!plan || !exercices) return null;
  const gi = grps.findIndex((g) => g.includes(plan.actif));
  const grp = grps[gi] ?? [];
  const nom = (i: number) => exercices.get(plan.blocs[i]?.exerciceId)?.nom ?? 'Exercice';
  // Seules les séries de travail comptent pour la cible (l'échauffement est en plus).
  const nbFaites = (i: number) => seriesDe(i).filter((s) => s.type !== 'echauffement').length;
  // On change de vue (liste ↔ exercice) : on repart du haut, sinon on arrive au milieu de l'exercice, « ‹ Exercices » hors de l'écran.
  const enHaut = () => window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  // Fait = toutes ses séries cibles, ou rangé à la main (« J'ai fini cet exercice »).
  const blocFini = (i: number) => nbFaites(i) >= (plan.blocs[i].seriesCibles ?? Infinity) || !!plan.finis?.includes(plan.blocs[i].id);
  const groupeFini = (g: number[]) => g.every(blocFini);
  const cleGroupe = (g: number[]) => plan.blocs[g[0]]?.id ?? '';
  /** Ouvre un exercice (ou un superset) de la liste. Déjà fait : la saisie s'ouvre quand même, pour ajouter une série. */
  const ouvrir = (i: number) => {
    setEdition(undefined);
    setEnPlus(groupeFini(grps.find((g) => g.includes(i)) ?? [i]));
    setJusteFini(undefined);
    setPlan({ ...plan, actif: i, ouvert: true });
    enHaut();
  };
  /** Retour à la liste ; l'exercice qu'on quitte, s'il est fait, s'imprime dans « Faits ». */
  const versListe = (p: PlanSeance = plan) => {
    const g = groupes(p.blocs).find((x) => x.includes(p.actif));
    setEdition(undefined);
    setEnPlus(false);
    setJusteFini(g && g.every((i) => nbFaites(i) >= (p.blocs[i].seriesCibles ?? Infinity) || !!p.finis?.includes(p.blocs[i].id)) ? p.blocs[g[0]].id : undefined);
    setPlan({ ...p, ouvert: false });
    enHaut();
  };
  const finirExercice = () => versListe({ ...plan, finis: [...new Set([...(plan.finis ?? []), ...grp.map((i) => plan.blocs[i].id)])] });

  const terminer = async () => {
    const msg = series.length ? 'Terminer la séance ?' : 'Aucune série notée : abandonner cette séance ?';
    if (!confirm(msg)) return;
    const r = await terminerSeance(seance.id);
    if (r === 'terminee') {
      marquerBilan(seance.id);
      naviguer(`/seance/${seance.id}`);
    }
  };

  const ajouterExercice = (e: Exercice) => {
    // Déjà dans la séance et pas fini : on y retourne (ses séries restent modifiables). Déjà fait : nouveau passage
    // (tractions explosives au début, lestées à la fin).
    const existant = plan.blocs.findIndex((b, i) => b.exerciceId === e.id && !blocFini(i));
    if (existant >= 0) {
      ouvrir(existant);
      setChoix(false);
      return;
    }
    const blocs = [...plan.blocs, { id: nouvelId(), exerciceId: e.id }];
    setEdition(undefined);
    setEnPlus(false);
    setPlan({ ...plan, blocs, actif: blocs.length - 1, ouvert: true });
    enHaut();
    setChoix(false);
  };

  const retirerExercice = () => {
    if (!bloc || faites.length) return;
    const blocs = plan.blocs.filter((_, i) => i !== plan.actif);
    setPlan({ ...plan, blocs, actif: Math.max(0, Math.min(plan.actif, blocs.length - 1)), ouvert: false });
  };

  /** L'exercice ouvert est remplacé par `e` pour aujourd'hui : même place, mêmes séries et reps cibles. */
  const remplacerPar = (e: Exercice) => {
    setRemplacer(false);
    if (!bloc || faites.length || e.id === bloc.exerciceId) return;
    const origine = plan.remplaces?.[bloc.id] ?? bloc.exerciceId;
    const remplaces = { ...plan.remplaces };
    if (e.id === origine) delete remplaces[bloc.id];
    else remplaces[bloc.id] = origine;
    setEdition(undefined);
    setPlan({
      ...plan,
      remplaces,
      blocs: plan.blocs.map((b, i) => (i === plan.actif ? { ...b, exerciceId: e.id, varianteId: undefined, explosif: undefined } : b)),
      versionAuto: plan.versionAuto?.filter((id) => id !== bloc.id),
      echauffement: plan.echauffement?.blocId === bloc.id ? undefined : plan.echauffement,
      echauffementPasse: plan.echauffementPasse?.filter((id) => id !== bloc.id),
    });
  };
  // Couleur de la séance type sur la racine de l'écran (halo et accents du thème, fil dynamisme).
  const couleurSeance = hexCouleur(modele?.couleur);
  const styleSeance = couleurSeance ? `--c-seance: ${couleurSeance}` : undefined;
  const origineRemplacee = bloc ? plan.remplaces?.[bloc.id] : undefined;
  const blocDansModele = !!bloc && !!modele && modele.blocs.some((b) => b.id === bloc.id);
  /** « Garder dans la séance type » : le remplaçant prend la place de l'exercice dans la séance type aussi. */
  const garderRemplacement = async () => {
    if (!bloc || !modele) return;
    await db.modeles.put({ ...modele, blocs: modele.blocs.map((b) => (b.id === bloc.id ? { ...b, exerciceId: bloc.exerciceId, varianteId: undefined, explosif: undefined } : b)), modifieLe: maintenant() });
    const remplaces = { ...plan.remplaces };
    delete remplaces[bloc.id];
    setPlan({ ...plan, remplaces });
    setGarde(bloc.id);
  };

  const valider = async (e?: Event) => {
    const bouton = e?.currentTarget as Element | undefined;
    if (!bloc || !saisie || occupe) return;
    setOccupe(true);
    try {
      if (edition) {
        await enregistrerSerie(seance.id, bloc, saisie, edition);
        setEdition(undefined);
        return;
      }
      // Retour immédiat, avant les calculs : le geste « claque ».
      ecraser(bouton);
      vibrer(15);
      eclatSur(bouton, { nombre: 30, onde: true });
      const rang = travailFaites.length;
      const serie = await enregistrerSerie(seance.id, bloc, saisie);
      setEnPlus(false);
      // Échauffement : on reste sur l'exercice.
      if (serie?.type === 'echauffement') {
        setNouvelle(serie.id);
        return;
      }
      if (serie) {
        setNouvelle(serie.id);
        const mieux = avant ? progresVsDerniereFois(serie, avant, rang) : undefined;
        if (mieux) bulle(bouton, mieux, 'progres');
        // Exercice bouclé : toutes les séries cibles faites, à l'instant.
        const cibles = bloc.seriesCibles;
        if (cibles && travailFaites.length + 1 === cibles) {
          const point = document.querySelectorAll('.sc-points button')[gi];
          window.setTimeout(() => {
            sauter(point, 1.6);
            eclatSur(point, { nombre: 26, force: 5, couleurs: COULEURS_PROGRES, onde: true });
            braisesSur(point, 10);
          }, 120);
          const toutFini = grps.every((g, k) => g.every((i) => blocFini(i) || (k === gi && i === plan.actif)));
          if (toutFini) {
            bulle(bouton, 'Séance complète !', 'record', mieux ? 650 : 0);
            feuArtifice(3);
            vibrer([20, 80, 20, 80, 40]);
          } else vibrer([15, 60, 25]);
        }
        const recs = await recordsDeLaSerie(serie);
        const obj = await objectifAtteintPar(serie);
        if (obj) setToast(obj);
        else if (recs.length) setToast(recs[0].texte);
      }
      if (exercice && saisie.reglagesMachine && saisie.reglagesMachine !== exercice.reglagesMachine) {
        await db.exercices.update(exercice.id, { reglagesMachine: saisie.reglagesMachine, modifieLe: maintenant() });
      }
      // Superset : on enchaîne sur l'exercice suivant du bloc. Pas d'exercice suivant imposé :
      // une fois bouclé, la carte « Exercice bouclé » propose de choisir le prochain dans la liste.
      const pos = grp.indexOf(plan.actif);
      if (grp.length > 1) setPlan({ ...plan, actif: grp[(pos + 1) % grp.length] });
    } finally {
      setOccupe(false);
    }
  };

  const supprimer = async () => {
    if (!edition || !confirm('Supprimer cette série ?')) return;
    await db.series.delete(edition.id);
    setEdition(undefined);
  };

  const reglage = () => {
    if (!saisie) return;
    const v = prompt('Réglage machine', saisie.reglagesMachine ?? exercice?.reglagesMachine ?? '');
    if (v != null) setSaisie({ ...saisie, reglagesMachine: v.trim() || undefined });
  };

  const allerGroupe = (g: number) => ouvrir(grps[g][0]);

  // Échauffement proposé : premier exercice ou exercice à la barre, avant la 1re série, jamais imposé.
  const chargeTravail = bloc && reference ? preremplir(exercice, bloc, travailFaites, reference).chargeKg : undefined;
  const etapesProposees =
    bloc && proposerEchauffement && !edition && !etapesEchauf && !plan.echauffementPasse?.includes(bloc.id)
      ? echauffementAProposer(exercice, !series.some((s) => !faites.includes(s)), faites, chargeTravail)
      : [];
  const passerEchauffement = () => {
    if (!bloc) return;
    setPlan({ ...plan, echauffement: undefined, echauffementPasse: [...(plan.echauffementPasse ?? []), bloc.id] });
  };
  const faireEchauffement = () => {
    if (!bloc) return;
    setPlan({ ...plan, echauffement: { blocId: bloc.id, etapes: etapesProposees } });
  };
  const nePlusProposer = async () => {
    if (!confirm("Ne plus proposer d'échauffement ? Tu pourras le remettre dans Réglages.")) return;
    passerEchauffement();
    await reglerEchauffement(false);
  };
  const nbEchauf = faites.filter((s) => s.type === 'echauffement').length;
  const echauffementEnCours = !!etapesEchauf && saisie?.type === 'echauffement' && !travailFaites.length && nbEchauf < etapesEchauf.length;

  if (choix) return <ChoixExercice onChoix={ajouterExercice} onAnnuler={() => setChoix(false)} />;
  if (remplacer === 'chercher') return <ChoixExercice titre={`Remplacer ${nom(plan.actif)}`} onChoix={remplacerPar} onAnnuler={() => setRemplacer('feuille')} />;

  const titre = modele?.nom ?? 'Séance libre';
  const reglageAffiche = saisie?.reglagesMachine ?? exercice?.reglagesMachine;
  // Séance refaite (libre) : seulement le nombre de séries de la dernière fois.
  const cible = bloc && (bloc.seriesCibles || bloc.repsCibles) ? (bloc.repsCibles ? `${bloc.seriesCibles ?? '?'} × ${bloc.repsCibles}` : `${bloc.seriesCibles} séries`) : undefined;
  const cibleTexte = bloc?.seriesCibles && bloc.repsCibles ? `${bloc.seriesCibles} séries de ${cibleSansUnite(bloc.repsCibles)} ${uniteCible(exercice?.enSecondes)}` : cible;
  const notes = [exercice?.note, bloc?.note].filter(Boolean);
  const sansCharge = saisie?.modeCharge === 'sans_charge';
  const lest = saisie?.modeCharge === 'lest';
  // Exercice tenu (gainage, dead hang…) : on note des secondes au lieu de reps.
  const tenu = saisie?.dureeSec != null;

  const chrono = <span class="sc-num sc-chrono">{dureeTexte((now - new Date(seance.debut).getTime()) / 1000)}</span>;
  const nbGroupesFaits = grps.filter(groupeFini).length;
  const toutFait = grps.length > 0 && nbGroupesFaits === grps.length;

  /* ---------- Liste : on choisit l'exercice à faire, dans l'ordre qu'on veut ---------- */
  if (!plan.ouvert || !bloc) {
    const restants = grps.filter((g) => !groupeFini(g));
    const faits = grps.filter(groupeFini);
    const nbSeries = series.filter((s) => s.type !== 'echauffement').length;
    const nomGroupe = (g: number[]) => g.map(nom).join(' + ');
    // Même exercice deux fois dans la séance : « 1re fois », « 2e fois » pour distinguer les lignes (relecture 11).
    const passage = (g: number[]) => {
      if (g.length > 1) return '';
      const id = plan.blocs[g[0]].exerciceId;
      const memes = plan.blocs.map((b, i) => (b.exerciceId === id ? i : -1)).filter((i) => i >= 0);
      if (memes.length < 2) return '';
      const r = memes.indexOf(g[0]) + 1;
      return ` · ${r === 1 ? '1re' : `${r}e`} fois`;
    };
    const cibleCourte = (i: number) => {
      const b = plan.blocs[i];
      if (!b.seriesCibles) return b.repsCibles ? `${cibleSansUnite(b.repsCibles)} ${uniteCible(exercices.get(b.exerciceId)?.enSecondes)}` : 'Séries libres';
      return b.repsCibles ? `${b.seriesCibles} séries de ${cibleSansUnite(b.repsCibles)} ${uniteCible(exercices.get(b.exerciceId)?.enSecondes)}` : `${b.seriesCibles} séries`;
    };
    return (
      <section class="sc sc-active sc-vue-liste" style={styleSeance}>
        {toast && <ToastRecord texte={toast} onFin={() => setToast(undefined)} />}
        <div class="sc-entete">
          <h2 class="sc-titre-seance">{titre}</h2>
          {chrono}
          <Bouton variante="secondaire" onClick={terminer}>
            Terminer
          </Bouton>
        </div>
        <BandeauContexte seance={seance} />

        {grps.length === 0 ? (
          <Carte titre="Séance libre">
            <p class="sc-attenue">Touche « Ajouter un exercice » pour commencer. Tu peux en ajouter autant que tu veux, au fur et à mesure.</p>
          </Carte>
        ) : (
          <div class="sc-bilan-liste">
            <Anneau valeur={nbGroupesFaits} max={grps.length} taille={72} label={`${nbGroupesFaits} exercices faits sur ${grps.length}`}>
              <span class="sc-anneau-chiffre">
                {nbGroupesFaits}/{grps.length}
              </span>
            </Anneau>
            <div class="sc-bilan-texte">
              <b>{toutFait ? 'Tout est fait' : nbGroupesFaits === 0 && nbSeries === 0 ? 'Par quoi tu commences ?' : `Encore ${restants.length} exercice${restants.length > 1 ? 's' : ''}`}</b>
              <span class="sc-attenue">
                {/* L'anneau dit déjà « 1/6 » : ici, seulement ce qu'il n'affiche pas (relecture 11). */}
                {nbSeries === 0 ? `${grps.length} exercice${grps.length > 1 ? 's' : ''} au programme` : `${nbSeries} série${nbSeries > 1 ? 's' : ''} notée${nbSeries > 1 ? 's' : ''}`}
              </span>
            </div>
          </div>
        )}

        {restants.length > 0 && (
          <>
            <div class="sc-ligne sc-section">
              <span class="ui-surtitre">À faire · {restants.length}</span>
              <span class="sc-attenue">Choisis dans l’ordre que tu veux</span>
            </div>
            <ul class="sc-exos">
              {restants.map((g) => {
                const n = g.reduce((a, i) => a + nbFaites(i), 0);
                const cibles = g.reduce((a, i) => a + (plan.blocs[i].seriesCibles ?? 0), 0);
                const enCours = n > 0;
                return (
                  <li key={cleGroupe(g)}>
                    <button type="button" class={`sc-exo-ligne${enCours ? ' en-cours' : ''}`} onClick={() => ouvrir(g[0])} aria-label={`${enCours ? 'En cours' : 'À faire'} : ${nomGroupe(g)}${passage(g)}`}>
                      <span class="sc-statut">
                        {enCours ? (
                          <svg viewBox="0 0 36 36" aria-hidden="true">
                            <circle class="sc-statut-fond" cx="18" cy="18" r="14" />
                            <circle class="sc-statut-arc" cx="18" cy="18" r="14" stroke-dasharray="88" stroke-dashoffset={String(cibles ? 88 * (1 - Math.min(1, n / cibles)) : 44)} transform="rotate(-90 18 18)" />
                          </svg>
                        ) : (
                          <svg viewBox="0 0 24 24" aria-hidden="true" class="sc-horloge">
                            <circle cx="12" cy="12" r="9" />
                            <path d="M12 7v5l3 2" />
                          </svg>
                        )}
                      </span>
                      <span class="sc-exo-texte">
                        <span class="sc-exo-nom">
                          {nomGroupe(g)}
                          {g.length > 1 && <span class="sc-exo-superset"> · superset</span>}
                          {passage(g) && <span class="sc-exo-superset">{passage(g)}</span>}
                        </span>
                        <span class="sc-exo-detail">{enCours ? `${n}${cibles ? ` / ${cibles}` : ''} série${n > 1 || cibles > 1 ? 's' : ''} · reprends où tu en étais` : cibleCourte(g[0])}</span>
                      </span>
                      <Icone nom="chevron" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {toutFait && (
          <div class="sc-complete anim-zoom">
            <span class="sc-complete-titre">Séance complète</span>
            <span class="sc-attenue">Tous les exercices sont faits. Tu peux en ajouter un ou terminer.</span>
            <Bouton taille="geant" class="anim-reflet" onClick={terminer}>
              Terminer la séance
            </Bouton>
          </div>
        )}

        {faits.length > 0 && (
          <>
            <span class="ui-surtitre sc-surtitre-faits">Faits · {faits.length}</span>
            <ul class="sc-exos">
              {faits.map((g) => {
                const vient = justeFini === cleGroupe(g);
                const resume = g
                  .map((i) => resumeSeries(seriesDe(i).filter((s) => s.type !== 'echauffement')))
                  .filter(Boolean)
                  .join(' + ');
                return (
                  <li key={cleGroupe(g)} class={vient ? 'anim-tampon' : undefined}>
                    <button type="button" class="sc-exo-ligne fait" onClick={() => ouvrir(g[0])} aria-label={`Fait : ${nomGroupe(g)}${passage(g)}. Toucher pour le reprendre`}>
                      <span class="sc-statut">
                        <svg class={`anim-coche${vient ? ' trace' : ''}`} viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M5 12.5l4.5 4.5L19 7.5" />
                        </svg>
                      </span>
                      <span class="sc-exo-texte">
                        <span class="sc-exo-nom">
                          {nomGroupe(g)}
                          {passage(g) && <span class="sc-exo-superset">{passage(g)}</span>}
                        </span>
                        <span class="sc-exo-detail sc-num">{resume || 'Aucune série'}</span>
                      </span>
                      <span class="sc-reprendre">Reprendre</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        <div class="sc-bas">
          <Bouton variante="contour" icone="plus" onClick={() => setChoix(true)}>
            Ajouter un exercice
          </Bouton>
          <PanneauConseils fiche={CONSEILS_SEANCE} titre="Conseils de séance" />
        </div>
      </section>
    );
  }

  /* ---------- Exercice ouvert : saisie des séries ---------- */
  // Bouclé = toutes ses séries faites (ou rangé à la main) : on propose de choisir le prochain.
  const boucle = groupeFini(grp) && !enPlus && !edition;
  const restantsApres = grps.length - nbGroupesFaits;

  return (
    <section class="sc sc-active" style={styleSeance}>
      {toast && <ToastRecord texte={toast} onFin={() => setToast(undefined)} />}
      {remplacer === 'feuille' && exerciceBrut && (
        <FeuilleRemplacer
          cible={exerciceBrut}
          exclus={new Set(plan.blocs.map((b) => b.exerciceId))}
          reps={plageDuBloc(bloc!, !!exerciceBrut.enSecondes)?.min ?? 8}
          poidsCorporelKg={poidsCorps}
          onChoix={remplacerPar}
          onChercher={() => setRemplacer('chercher')}
          onFermer={() => setRemplacer(false)}
        />
      )}
      <div class="sc-entete sc-entete-exo">
        <button type="button" class="sc-retour-liste" onClick={() => versListe()}>
          <Icone nom="retour" />
          Exercices
          <span class={`sc-retour-compte sc-num${nbGroupesFaits ? ' fait' : ''}`}>
            {nbGroupesFaits}/{grps.length} faits
          </span>
        </button>
        {chrono}
      </div>

      {grps.length > 0 && (
        <div class="sc-points" aria-label={`Exercice ${gi + 1} sur ${grps.length}`}>
          {grps.map((g, i) => (
            <button key={i} type="button" aria-label={g.map(nom).join(' + ')} class={i === gi ? 'cur' : groupeFini(g) ? 'fait' : g.some((j) => nbFaites(j)) ? 'entame' : ''} onClick={() => allerGroupe(i)} />
          ))}
        </div>
      )}

      {(
        <>
          <div class="sc-exo">
            <div class="sc-ligne">
              <span class="ui-surtitre">
                {grp.length > 1 ? 'Superset' : exercice ? EQUIPEMENTS[exercice.equipement] : ''}
                {grp.length > 1 && <Aide mot="superset" />}
              </span>
              {/* Réglage machine : inutile au poids du corps, sauf s'il est déjà noté (11). */}
              {(reglageAffiche || exercice?.equipement !== 'poids_du_corps') && (
                <button type="button" class="sc-puce-btn" onClick={reglage} aria-label="Réglage machine">
                  <Puce>{reglageAffiche ? `Réglage : ${reglageAffiche}` : '+ Réglage machine'}</Puce>
                </button>
              )}
            </div>
            {grp.length > 1 && (
              <Onglets
                label="Exercices du superset"
                options={grp.map((i) => ({ valeur: String(i), libelle: nom(i) }))}
                valeur={String(plan.actif)}
                onChange={(v) => {
                  setEdition(undefined);
                  setPlan({ ...plan, actif: Number(v) });
                }}
              />
            )}
            <div class="sc-titre-exo">
              <div class="sc-nom-exo">{nom(plan.actif)}</div>
              {/* Machine prise, matériel absent : un autre exercice pour les mêmes muscles, sans retirer puis ajouter (demande de Romain). */}
              {!faites.length && grp.length === 1 && exerciceBrut && (
                <button type="button" class="sc-remplacer" onClick={() => setRemplacer('feuille')} aria-label={`Remplacer ${nom(plan.actif)} par un autre exercice`}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M4 7h13l-3-3M20 17H7l3 3" />
                  </svg>
                  Remplacer
                </button>
              )}
            </div>
            {garde === bloc?.id && modele && (
              <p class="sc-remplace-note" role="status">
                <b>{nom(plan.actif)}</b> est maintenant dans ta séance type {modele.nom}.
              </p>
            )}
            {origineRemplacee && (
              <p class="sc-remplace-note" role="status">
                Remplace <b>{exercices.get(origineRemplacee)?.nom ?? 'l’exercice prévu'}</b> pour aujourd’hui.
                {blocDansModele && modele ? (
                  <>
                    {' '}Ta séance type ne change pas.{' '}
                    <button type="button" class="sc-lien sc-lien-inline" onClick={garderRemplacement}>
                      Garder dans la séance type
                    </button>
                  </>
                ) : null}
              </p>
            )}
            {versions && exerciceBrut && (
              <ChoixVersion
                exercice={exerciceBrut}
                variantes={variantes!}
                varianteId={bloc?.varianteId ?? ''}
                onChange={(id) => setPlan({ ...plan, blocs: plan.blocs.map((b, i) => (i === plan.actif ? { ...b, varianteId: id || undefined } : b)) })}
              />
            )}
            <div class="sc-attenue">
              Dernière fois : <b class="sc-num">{avant?.length ? resumeSeries(avant) : 'première fois'}</b>
              {avant && hauteurMax(avant) != null && <> · barre : {hauteurCourte(hauteurMax(avant)!)}</>}
            </div>
            {proposition && (
              <div class="sc-attenue sc-propose">
                Proposé aujourd’hui : <b class="sc-num">{resumeProposition(proposition)}</b>{' '}
                <Aide libelle="charge proposée" texte={`${proposition.raison} La règle : ${LEXIQUE.chargeProposee.definition.charAt(0).toLowerCase()}${LEXIQUE.chargeProposee.definition.slice(1)}`} />
              </div>
            )}
            {cible && (
              <div class="sc-attenue">
                Cible : <b class="sc-num">{cibleTexte}</b> <Aide mot="cible" />
              </div>
            )}
            {notes.map((n) => (
              <p key={n} class="sc-note">{n}</p>
            ))}

          </div>

          {etapesProposees.length > 0 && !boucle && (
            <div class="sc-echauf" role="group" aria-label="Échauffement proposé">
              <div class="sc-ligne">
                <span class="sc-echauf-titre">
                  Échauffement proposé <Aide mot="echauffement" />
                </span>
                <button type="button" class="sc-lien sc-lien-inline sc-echauf-jamais" onClick={nePlusProposer}>
                  Ne plus proposer
                </button>
              </div>
              <p class="sc-attenue">
                <b class="sc-num">{etapesProposees.map((e) => `${formatCharge({ chargeKg: e.chargeKg, modeCharge: saisie?.modeCharge ?? 'total' })}\u00a0×\u00a0${e.reps}`).join(' · ')}</b>, avant tes{' '}
                {formatCharge({ chargeKg: chargeTravail, modeCharge: saisie?.modeCharge ?? 'total' })}
              </p>
              <div class="sc-echauf-actions">
                <button type="button" class="sc-option sc-echauf-oui" onClick={faireEchauffement}>
                  Faire l'échauffement
                </button>
                <button type="button" class="sc-option" onClick={passerEchauffement}>
                  Passer
                </button>
              </div>
            </div>
          )}

          <ol class="sc-series">
            {faites.map((s) => (
              <li key={s.id} class={s.id === nouvelle ? 'anim-tampon' : undefined}>
                <button type="button" class={`sc-serie fait${edition?.id === s.id ? ' cur' : ''}`} onClick={() => setEdition(edition?.id === s.id ? undefined : s)}>
                  <span class="sc-n">{s.type === 'echauffement' ? 'É' : travailFaites.indexOf(s) + 1}</span>
                  <span class="sc-num">
                    {formatSerie(s)}
                    {s.rir != null ? ` · RIR ${s.rir}` : ''}
                    {(s.hauteur != null || s.explosif) && (
                      <span class="sc-detail-traction"> · {[s.hauteur != null ? `barre : ${hauteurCourte(s.hauteur)}` : '', s.explosif ? '⚡' : ''].filter(Boolean).join(' ')}</span>
                    )}
                  </span>
                  <span class={s.type === 'echauffement' ? 'sc-ok sc-echauf-fait' : 'sc-ok'}>
                    {s.type === 'echauffement' ? (
                      'échauf.'
                    ) : (
                      <svg class={`anim-coche${s.id === nouvelle ? ' trace' : ''}`} viewBox="0 0 24 24" aria-label="faite">
                        <path d="M5 12.5l4.5 4.5L19 7.5" />
                      </svg>
                    )}
                  </span>
                </button>
              </li>
            ))}
            {!edition && !boucle && (
              <li>
                <div class="sc-serie cur">
                  <span class="sc-n">{echauffementEnCours ? 'É' : travailFaites.length + 1}</span>
                  <span class="sc-attenue">
                    {echauffementEnCours ? `échauffement ${nbEchauf + 1} sur ${etapesEchauf!.length}` : `série ${travailFaites.length + 1} : règle puis valide`}
                  </span>
                  {echauffementEnCours ? (
                    <button type="button" class="sc-lien sc-lien-inline" onClick={passerEchauffement}>
                      Passer l'échauffement
                    </button>
                  ) : (
                    <span />
                  )}
                </div>
              </li>
            )}
          </ol>
          {faites.length > 0 && !edition && <p class="sc-attenue">Une erreur ? Touche une série faite pour la corriger ou la supprimer.</p>}


          {saisie && !boucle && (
            <>
              <div class={`sc-steppers${sansCharge ? ' seul' : ''}`}>
                {!sansCharge && (
                  <Stepper
                    id="sc-kg"
                    valeur={saisie.chargeKg ?? 0}
                    onChange={(v) => setSaisie({ ...saisie, chargeKg: v })}
                    unite={uniteCharge(saisie.modeCharge)}
                    pas={pasCharge(exercice?.equipement)}
                    min={lest ? LEST_MIN_KG : 0}
                    max={lest ? LEST_MAX_KG : 999}
                    decimales={2}
                  />
                )}
                {tenu ? (
                  <Stepper id="sc-duree" valeur={saisie.dureeSec ?? 0} onChange={(v) => setSaisie({ ...saisie, dureeSec: v })} unite="secondes" pas={5} min={0} max={3600} decimales={0} />
                ) : (
                  <Stepper id="sc-reps" valeur={saisie.reps} onChange={(v) => setSaisie({ ...saisie, reps: v })} unite="reps" min={0} max={200} decimales={0} />
                )}
              </div>
              {tenu && !edition && <Chrono key={travailFaites.length} onFin={(sec) => setSaisie({ ...saisie, dureeSec: sec })} />}
              {lest && <IndicationLest lestKg={saisie.chargeKg ?? 0} poidsCorporelKg={seance.contexte?.poidsCorporelKg} />}
              {/* Tractions : hauteur atteinte (schéma replié) et explosivité, pas pour l'échauffement. */}
              {!tenu && saisie.type !== 'echauffement' && suitHauteur(exercice) && (
                <ChoixTraction hauteur={saisie.hauteur} explosif={saisie.explosif} onChange={(v) => setSaisie({ ...saisie, ...v })} />
              )}
              {rirVisible && (
                <Stepper id="sc-rir" valeur={saisie.rir ?? 2} onChange={(v) => setSaisie({ ...saisie, rir: v })} unite="reps en réserve" min={0} max={10} decimales={0} />
              )}
              <div class="sc-options">
                <button type="button" class="sc-option" aria-pressed={saisie.type === 'echauffement'} onClick={() => setSaisie({ ...saisie, type: saisie.type === 'echauffement' ? 'travail' : 'echauffement' })}>
                  Série d'échauffement
                </button>
                {!tenu && (
                  <>
                    <button
                      type="button"
                      class="sc-option"
                      aria-pressed={rirVisible}
                      onClick={() => {
                        setRirVisible(!rirVisible);
                        setSaisie({ ...saisie, rir: rirVisible ? undefined : (saisie.rir ?? 2) });
                      }}
                    >
                      Noter le RIR
                    </button>
                    <Aide mot="rir" />
                  </>
                )}
              </div>
            </>
          )}
        </>
      )}

      <div class="sc-bas">
        {bloc && edition ? (
          <>
            <Bouton taille="geant" onClick={valider} disabled={occupe}>
              Enregistrer la série
            </Bouton>
            <div class="sc-ligne">
              <Bouton variante="danger" onClick={supprimer}>
                Supprimer
              </Bouton>
              <Bouton variante="secondaire" onClick={() => setEdition(undefined)}>
                Annuler
              </Bouton>
            </div>
          </>
        ) : boucle ? (
          <div class="sc-boucle" role="status">
            <div class="sc-boucle-tete">
              <span class="sc-boucle-coche">
                <svg class="anim-coche trace" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </span>
              <span class="sc-boucle-texte">
                <b>Exercice bouclé</b>
                <span class="sc-attenue">
                  {grp.reduce((a, i) => a + nbFaites(i), 0)} séries ·{' '}
                  {restantsApres === 0 ? 'c’était le dernier' : `${restantsApres} exercice${restantsApres > 1 ? 's' : ''} restant${restantsApres > 1 ? 's' : ''}`}
                </span>
              </span>
            </div>
            <Bouton taille="geant" class="anim-reflet" onClick={() => versListe()}>
              {restantsApres === 0 ? 'Voir la séance complète' : 'Choisir le prochain exercice'}
            </Bouton>
            <button type="button" class="sc-lien sc-boucle-plus" onClick={() => setEnPlus(true)}>
              Ajouter une série
            </button>
          </div>
        ) : (
          <>
            <Bouton taille="geant" class="anim-reflet" onClick={valider} disabled={occupe || !saisie}>
              Valider la série
            </Bouton>
            {/* Sans nombre de séries prévu (ou moins que prévu) : on le range soi-même dans « Faits ». */}
            {grp.some((i) => nbFaites(i) > 0) && (
              <Bouton variante="contour" onClick={finirExercice}>
                J'ai fini cet exercice
              </Bouton>
            )}
            {/* Revenir sans finir ni retirer : les séries notées restent, l'exercice reste « à faire » (demande de Romain). */}
            <button type="button" class="sc-lien sc-lien-retour" onClick={() => versListe()}>
              ‹ Revenir à la liste des exercices
            </button>
          </>
        )}
        {!faites.length && (
          // Lien discret, pas un gros bouton sous « Valider » : on retire l'exercice de la séance (relecture 11).
          <button type="button" class="sc-lien sc-lien-discret" onClick={retirerExercice} aria-label={`Retirer ${nom(plan.actif)} de cette séance`}>
            Retirer cet exercice de la séance
          </button>
        )}
        {/* Sous « Valider » : la saisie reste visible sans défiler (11). */}
        {conseilsExercice(nom(plan.actif)) && <PanneauConseils key={nom(plan.actif)} fiche={conseilsExercice(nom(plan.actif))!} titre={`Conseils · ${nom(plan.actif)}`} />}
      </div>
    </section>
  );
}
