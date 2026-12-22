// Courbe, records et historique d'un exercice. Propriétaire : 05-progression.
// Réutilisable par 03 dans la fiche exercice : <FicheProgression exerciceId={id} />.
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { useCompteur } from '../../anim';
import { Aide, Carte, ElementListe, Liste, Medaille, Onglets, Puce } from '../../ui';
import { fmtDuree, signeLest } from '../../core/calculs';
import { db } from '../../core/db';
import type { Id, Serie } from '../../core/types';
import { bilanRecords, kg, libelleChargeDuree, NOM_TYPE_RECORD, nombre, pointsExercice, valeurMesure, type FiltreVariante } from './calculs';
import {
  debutPeriode,
  etatReprise,
  evolution,
  lisser,
  normaliserZones,
  NOM_ZONE,
  PERIODES,
  periodeParDefaut,
  pointsForce,
  recordsParPlage,
  tendanceVisible,
  type Evolution,
  type Periode,
  type PointForce,
  type Zone,
} from './analyse';
import { Courbe } from './Courbe';
import { useDonneesProgression, type DonneesProgression } from './donnees';
import { useRequete } from '../../core/requetes';
import { objectifsDe } from '../objectifs/objectifs';
import { epley, repsCible } from '../objectifs/calculs';
import { hauteurCourte, hauteurMax, hauteurTexte } from '../../core/hauteur';
import { nomStandard, nomVersion } from '../../core/variantes';
import { HauteursSeries } from '../seance/HauteursSeries';
import { pasCharge } from '../seance/logique';
import { plageDuBloc, proposer, resumeProposition, seancesPrecedentes } from '../seance/progressionCharge';
import './progression.css';

type MesureSecondaire = 'charge_max' | 'volume';
const MESURES_SEC: { valeur: MesureSecondaire; libelle: string }[] = [
  { valeur: 'charge_max', libelle: 'Plus lourd' },
  { valeur: 'volume', libelle: 'Charge totale' },
];
const TITRE_SEC: Record<MesureSecondaire, string> = { charge_max: 'charge la plus lourde', volume: 'charge totale soulevée' };
const fmtSec = (m: MesureSecondaire) => (m === 'volume' ? (v: number) => `${nombre(v)} kg` : kg);
const ZONES: Zone[] = ['force', 'masse', 'endurance'];
const CLE_RECORDS_VUS = 'progres.recordsVus';
const CLE_PERIODE = 'progres.periode';
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const dateLongue = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
const dateCourte = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: '2-digit' });

/** « 100 kg », « +10 kg de lest », « 22 kg /main », « PDC ». */
function libelleCharge(s: Serie): string {
  if (s.modeCharge === 'sans_charge') return 'PDC';
  const c = s.chargeKg ?? 0;
  return s.modeCharge === 'lest' ? `${signeLest(c)}${kg(c)} de lest` : `${kg(c)}${s.modeCharge === 'par_main' ? ' /main' : ''}`;
}
/** « 100 kg × 5 (RIR 2) ». */
const libelleSerie = (s: Serie) => `${libelleCharge(s)} × ${s.reps}${s.type === 'echec' ? ' (échec)' : s.rir != null ? ` (RIR ${s.rir})` : ''}`;

/** Période choisie, mémorisée entre deux visites (undefined = pas encore choisie). */
function usePeriode(): [Periode | undefined, (p: Periode) => void] {
  const stockee = useRequete(async () => (await db.reglages.get(CLE_PERIODE))?.valeur as Periode | undefined, []);
  const [locale, setLocale] = useState<Periode | undefined>();
  return [locale ?? stockee, (p) => { setLocale(p); void db.reglages.put({ cle: CLE_PERIODE, valeur: p }); }];
}

function ChoixPeriode({ valeur, onChange }: { valeur: Periode; onChange: (p: Periode) => void }) {
  return <Onglets label="Période" options={PERIODES} valeur={valeur} onChange={onChange} />;
}

/** « ▲ En hausse · +4 kg en 8 sem. », « = Stable », « ▼ En baisse · −3 kg en 6 sem. ». */
function PuceEvolution({ evo, format }: { evo: Evolution | null; format: (v: number) => string }) {
  if (!evo) return null;
  if (evo.etat === 'stable') return <Puce>= Stable <Aide mot="tendance" /></Puce>;
  const h = evo.etat === 'hausse';
  return (
    <span class="anim-zoom prog-evo">
      <Puce ton={h ? 'progres' : 'alerte'}>
        {h ? '▲ En hausse' : '▼ En baisse'} · {h ? '+' : '−'}{format(evo.delta)} en {evo.semaines} sem.
      </Puce>
    </span>
  );
}

/** Historique : les dernières séances d'abord, le reste sous « Tout voir ». */
const HISTO_COURT = 5;

/**
 * `apresHero` : contenu de la fiche exercice placé juste sous le chiffre clé et les tuiles
 * (objectif, « Noter une perf »), pour que la fiche commence par la progression (maquette validée par Romain).
 */
export function FicheProgression({ exerciceId, donnees, apresHero }: { exerciceId: Id; donnees?: DonneesProgression; apresHero?: ComponentChildren }) {
  const charge = useDonneesProgression();
  const d = donnees ?? charge;
  if (!d) return null;
  return <Fiche exerciceId={exerciceId} d={d} apresHero={apresHero} />;
}

function Fiche({ exerciceId, d, apresHero }: { exerciceId: Id; d: DonneesProgression; apresHero?: ComponentChildren }) {
  const [toutHisto, setToutHisto] = useState(false);
  const [choixMesure, setMesure] = useState<MesureSecondaire>('charge_max');
  const seriesEx = useMemo(() => d.series.filter((s) => s.exerciceId === exerciceId), [d, exerciceId]);
  // Exercice tenu (gainage, dead hang…) : une seule mesure, la plus longue tenue de chaque séance.
  const tenu = !!d.exercices.get(exerciceId)?.enSecondes || (seriesEx.length > 0 && seriesEx.every((s) => s.dureeSec != null));

  // Versions présentes dans l'historique : on ne mélange jamais deux versions sur une courbe.
  // Par défaut, la dernière pratiquée.
  const options = useMemo(() => {
    const ids = new Set(seriesEx.map((s) => s.varianteId ?? ''));
    const o: { valeur: string; libelle: string }[] = [];
    const ex = d.exercices.get(exerciceId);
    const vs = [...d.variantes.values()].filter((v) => v.exerciceId === exerciceId);
    if (ids.has('')) o.push({ valeur: '', libelle: nomStandard(ex, vs) });
    for (const id of ids) if (id) { const v = d.variantes.get(id); o.push({ valeur: id, libelle: v ? nomVersion(ex, v, vs) : 'Variante' }); }
    return o;
  }, [seriesEx, d]);
  const derniereVersion = useMemo(() => {
    const t = seriesEx.filter((s) => s.type !== 'echauffement').sort((a, b) => b.faiteLe.localeCompare(a.faiteLe))[0];
    return t?.varianteId ?? '';
  }, [seriesEx]);
  const [choixVariante, setVariante] = useState<string | undefined>();
  const varianteCle = choixVariante ?? (options.some((o) => o.valeur === derniereVersion) ? derniereVersion : (options[0]?.valeur ?? ''));
  const filtre: FiltreVariante = varianteCle === '' ? null : varianteCle;

  const points = useMemo(() => pointsExercice(seriesEx, d.seancesParId, d.poids, exerciceId, filtre), [seriesEx, d, exerciceId, filtre]);
  const pf = useMemo(() => pointsForce(points), [points]);
  const bilan = useMemo(() => bilanRecords(seriesEx, d.poids), [seriesEx, d]);
  // Tractions… : la plus haute barre de toute la variante, et la dernière séance où la hauteur est notée.
  const hauteurRecord = useMemo(() => hauteurMax(points.flatMap((p) => p.series)), [points]);
  const derniereHauteur = useMemo(() => [...points].reverse().find((p) => p.series.some((x) => x.hauteur != null || x.explosif)), [points]);
  const recs = bilan.actuels.get(`${exerciceId}|${varianteCle}`);
  const evtsVersion = bilan.evenements.filter((e) => (e.varianteId ?? '') === varianteCle && e.majeur);
  const seancesRecord = new Set(evtsVersion.map((e) => e.seanceId));
  const plages = useMemo(() => recordsParPlage(points), [points]);

  // Période (mémorisée) et zone (remise à « Toutes » à chaque ouverture).
  const [periodeChoisie, setPeriode] = usePeriode();
  const periode = periodeChoisie ?? periodeParDefaut(pf[0]?.t);
  const debut = debutPeriode(periode);
  const [zone, setZone] = useState<Zone | 'toutes'>('toutes');
  const zonesPresentes = ZONES.filter((z) => pf.some((p) => p.zone === z && p.t >= debut));
  const zoneActive = zone !== 'toutes' && zonesPresentes.includes(zone) ? zone : 'toutes';

  // Record jamais vu : le point grossit une seule fois.
  const cleVu = `${exerciceId}|${varianteCle}`;
  const dernierRecord = evtsVersion.at(-1);
  const vus = useRequete(async () => ((await db.reglages.get(CLE_RECORDS_VUS))?.valeur ?? {}) as Record<string, string>, []);
  const nouveauRecord = vus && dernierRecord && (vus[cleVu] ?? '') < dernierRecord.date ? dernierRecord.seanceId : null;
  useEffect(() => {
    if (!vus || !dernierRecord || (vus[cleVu] ?? '') >= dernierRecord.date) return;
    const id = setTimeout(() => void db.reglages.put({ cle: CLE_RECORDS_VUS, valeur: { ...vus, [cleVu]: dernierRecord.date } }), 1500);
    return () => clearTimeout(id);
  }, [vus, cleVu, dernierRecord?.date]);

  // Force estimée : séances de la zone choisie ; tendance calculée sur tout l'historique puis coupée à la période.
  const forceZone = pf.filter((p) => p.force != null && (zoneActive === 'toutes' || p.zone === zoneActive));
  const brut = normaliserZones(forceZone.map((p) => ({ t: p.t, v: p.force!, zone: p.zone })));
  const lisse = lisser(brut);
  const tendVisible = tendanceVisible(brut.filter((p) => p.t >= debut));
  const tend = tendVisible ? lisse.filter((p) => p.t >= debut) : undefined;
  const evo = evolution(brut, debut);
  const niveau = tendVisible ? lisse.at(-1)?.v : forceZone.at(-1)?.force ?? undefined;
  const manque = Math.max(0, 4 - brut.filter((p) => p.t >= debut).length);
  const reprise = etatReprise(lisse);
  const affiche = useCompteur(niveau ?? 0, 400, 1);

  const pcForce = forceZone
    .filter((p) => p.t >= debut)
    .map((p) => {
      const tv = lisse.find((l) => l.t === p.t)?.v;
      const s = p.meilleure!;
      const plusLeger = p.zone && p.zone !== 'force' && tv != null && p.force! < tv * 0.97;
      return {
        date: p.date,
        valeur: p.force!,
        zone: p.zone,
        record: seancesRecord.has(p.seanceId),
        nouveau: nouveauRecord === p.seanceId,
        incertain: p.point.poidsInconnu,
        detail: (
          <span class="prog-bulle-detail">
            {p.zone && <span class={`prog-zone prog-zone-${p.zone}`}>{NOM_ZONE[p.zone]}</span>} {libelleSerie(s)}{' '}
            <a href={`#/seance/${p.seanceId}`}>Voir la séance</a>
            {plusLeger && <span class="ui-attenue prog-bulle-note">Séance {NOM_ZONE[p.zone!]} : charge plus légère, c’est normal.</span>}
          </span>
        ),
      };
    });

  // Mesures secondaires : jamais deux zones mélangées (une séance volume n'est pas une baisse de charge).
  const zoneSecondaire: Zone | null = zoneActive !== 'toutes' ? zoneActive : (pf.at(-1)?.zone ?? null);
  const pcSecondaire = pf
    .filter((p) => p.t >= debut && (zoneSecondaire == null || p.zone === zoneSecondaire))
    .map((p) => ({ date: p.date, valeur: valeurMesure(p.point, choixMesure) ?? NaN, zone: p.zone, record: choixMesure === 'charge_max' && seancesRecord.has(p.seanceId), incertain: p.point.poidsInconnu }))
    .filter((p) => !Number.isNaN(p.valeur));

  // Exercice tenu : la plus longue tenue de chaque séance, comme avant.
  const pcDuree = points
    .filter((p) => new Date(p.date).getTime() >= debut)
    .map((p) => ({ date: p.date, valeur: p.dureeMax ?? NaN, record: seancesRecord.has(p.seanceId), nouveau: nouveauRecord === p.seanceId }))
    .filter((p) => !Number.isNaN(p.valeur));
  const evoDuree = evolution(points.filter((p) => p.dureeMax != null).map((p) => ({ t: new Date(p.date).getTime(), v: p.dureeMax! })), debut, { hausse: 0.1, baisse: -0.1 });
  const afficheDuree = useCompteur(pcDuree.at(-1)?.valeur ?? 0, 400, 0);

  // Lignes d'objectif sur la courbe : objectifs 1RM ; « N reps × X kg » ramené au 1RM (charge totale seulement).
  const objectifs = useRequete(() => objectifsDe(exerciceId), [exerciceId]);
  const totale = d.exercices.get(exerciceId)?.modeCharge === 'total';
  const ciblesForce = (objectifs ?? []).flatMap((o) => (o.mesure === 'un_rm' ? [o.cible] : o.mesure === 'serie' && totale ? [epley(o.cible, repsCible(o))] : []));
  const ciblesSec = (objectifs ?? []).flatMap((o) => (o.mesure === choixMesure ? [o.cible] : []));
  const ciblesDuree = (objectifs ?? []).flatMap((o) => (o.mesure === 'duree' ? [o.cible] : []));

  const forceMax = pf.reduce<PointForce | undefined>((m, p) => (p.force != null && (!m || p.force > m.force!) ? p : m), undefined);
  const zoneDe = new Map(pf.map((p) => [p.seanceId, p.zone]));
  const maintenant = new Date();
  const debutMoisIso = new Date(maintenant.getFullYear(), maintenant.getMonth(), 1).toISOString();

  // La prochaine fois : charge proposée par la même règle qu'en séance (sans cible : règle de la séance libre).
  const exo = d.exercices.get(exerciceId);
  const prochaine = useRequete(async () => {
    if (!exo) return null;
    const hist = await seancesPrecedentes(exerciceId, undefined, options.length > 0 ? varianteCle : undefined, 6);
    const poidsCorps = [...d.seances].reverse().find((x) => x.contexte.poidsCorporelKg)?.contexte.poidsCorporelKg;
    // Cible de la séance type où il a été fait en dernier (même proposition qu'en séance), sinon règle de la séance libre.
    const derniereSeance = d.seancesParId.get(hist[0]?.[0]?.seanceId ?? '');
    const modele = derniereSeance?.modeleId ? await db.modeles.get(derniereSeance.modeleId) : undefined;
    const bloc = modele?.blocs.find((b) => b.exerciceId === exerciceId);
    return proposer({ historique: hist, plage: bloc ? plageDuBloc(bloc, !!exo.enSecondes) : undefined, nbSeries: bloc?.seriesCibles, mode: hist[0]?.[0]?.modeCharge ?? exo.modeCharge, pas: pasCharge(exo.equipement), enSecondes: !!exo.enSecondes, poidsCorporelKg: poidsCorps });
  }, [exerciceId, varianteCle, seriesEx.length]);
  const derniere = points.at(-1);

  if (seriesEx.filter((s) => s.type !== 'echauffement').length === 0) {
    return <Carte titre="Progression"><p class="ui-attenue">Aucune série enregistrée pour cet exercice.</p></Carte>;
  }

  return (
    <div class="ui-pile anim-cascade">
      {options.length > 1 && (
        <div class="prog-puces" role="group" aria-label="Version">
          {options.map((o) => (
            <button key={o.valeur} type="button" class="prog-puce" aria-pressed={o.valeur === varianteCle} onClick={() => setVariante(o.valeur)}>
              {o.libelle}
            </button>
          ))}
        </div>
      )}

      <div class="fiche-hero">
      {tenu ? (
        <Carte>
          <div class="ui-ligne-entre">
            <div>
              <span class="ui-surtitre">Meilleure tenue <Aide mot="enSecondes" /></span>
              <div class="prog-grand">
                <span class="ui-chiffre">{pcDuree.length ? Math.round(afficheDuree) : '–'}</span>
                <span class="ui-attenue">s</span>
              </div>
            </div>
            <PuceEvolution evo={evoDuree} format={(v) => fmtDuree(Math.abs(v))} />
          </div>
          <ChoixPeriode valeur={periode} onChange={setPeriode} />
          <Courbe points={pcDuree} format={fmtDuree} label="Évolution : meilleure tenue" cibles={ciblesDuree} />
        </Carte>
      ) : (
        <Carte>
          <div class="ui-ligne-entre prog-entete">
            <div>
              <span class="ui-surtitre">
                Force estimée <Aide mot="forceEstimee" />
              </span>
              <div class="prog-grand">
                <span class="ui-chiffre">{niveau != null ? kg(affiche).replace(' kg', '') : '–'}</span>
                <span class="ui-attenue">kg</span>
              </div>
              <span class="ui-attenue prog-sous-titre">{tendVisible ? 'ton max sur 1 rep, en tendance' : 'ton max sur 1 rep, estimé'}</span>
            </div>
            {evo ? <PuceEvolution evo={evo} format={(v) => kg(Math.abs(v))} /> : manque > 0 && brut.length > 0 ? <span class="ui-attenue prog-manque">Encore {pluriel(manque, 'séance')} pour voir ta tendance</span> : null}
          </div>
          {reprise && (
            <p class="prog-reprise">
              Reprise : <strong class="ui-chiffre">{Math.round(reprise * 100)} %</strong> de ton niveau d’avant la pause.
            </p>
          )}
          <ChoixPeriode valeur={periode} onChange={setPeriode} />
          {zonesPresentes.length > 1 && (
            <div class="prog-puces" role="group" aria-label="Type de séance">
              {(['toutes', ...zonesPresentes] as const).map((z) => (
                <button key={z} type="button" class="prog-puce" aria-pressed={z === zoneActive} onClick={() => setZone(z)}>
                  {z !== 'toutes' && <span class={`prog-pastille prog-zone-${z}`} aria-hidden="true" />}
                  {z === 'toutes' ? 'Toutes' : NOM_ZONE[z]}
                </button>
              ))}
              <Aide mot="zone" />
            </div>
          )}
          {brut.length === 0 && points.some((p) => p.poidsInconnu) && (
            <p class="prog-poids-manquant">Indique ton poids en séance (« Ton poids ? ») pour voir ta force sur cet exercice : le lest seul ne suffit pas à la calculer.</p>
          )}
          <div key={`${zoneActive}|${periode}|${varianteCle}`} class="prog-fondu">
            <Courbe points={pcForce} format={kg} label="Évolution : force estimée" cibles={ciblesForce} tendance={tend} />
          </div>
          <p class="prog-note ui-attenue">
            {tend ? 'Trait : ta tendance. Points : tes séances, colorés par type. ' : ''}
            Chaque point vient de ta meilleure série du jour{pf.some((p) => p.force != null && !p.avecRir) ? ' (sans RIR noté, la force est un peu sous-estimée)' : ''}.
          </p>
        </Carte>
      )}
      </div>

      {prochaine && (
        <div class="fiche-prochaine">
          <span class="ui-surtitre">La prochaine fois</span>
          <span class="fiche-prochaine-val ui-chiffre">{resumeProposition(prochaine)}</span>
          <span class="ui-attenue fiche-prochaine-raison">{prochaine.raison}</span>
        </div>
      )}

      <div class="fiche-tuiles">
        {recs?.chargeMax ? (
          <div class="fiche-tuile record">
            <span class="ui-attenue">Plus lourd <Aide mot="pr" /></span>
            <span class="ui-chiffre fiche-tuile-val">{kg(recs.chargeMax.valeur)}</span>
            <span class="ui-attenue">{recs.chargeMax.reps ? `× ${recs.chargeMax.reps} · ` : ''}{dateCourte(recs.chargeMax.date)}</span>
          </div>
        ) : recs?.dureeMax ? (
          <div class="fiche-tuile record">
            <span class="ui-attenue">Plus longue tenue</span>
            <span class="ui-chiffre fiche-tuile-val">{fmtDuree(recs.dureeMax.valeur)}</span>
            <span class="ui-attenue">{dateCourte(recs.dureeMax.date)}</span>
          </div>
        ) : null}
        {derniere && (
          <div class="fiche-tuile">
            <span class="ui-attenue">Dernière fois</span>
            <span class="ui-chiffre fiche-tuile-val">{tenu ? fmtDuree(derniere.dureeMax ?? 0) : derniere.series[0]?.modeCharge === 'sans_charge' ? `${Math.max(...derniere.series.map((x) => x.reps))} reps` : libelleCharge(derniere.series.reduce((m, x) => ((x.chargeKg ?? 0) > (m.chargeKg ?? 0) ? x : m)))}</span>
            <span class="ui-attenue">{tenu ? derniere.series.map((x) => x.dureeSec ?? 0).join('-') + ' s' : derniere.series.map((x) => x.reps).join('-')} · {dateCourte(derniere.date)}</span>
          </div>
        )}
        {!tenu && forceMax && (
          <div class="fiche-tuile">
            <span class="ui-attenue">Force max <Aide mot="forceEstimee" /></span>
            <span class="ui-chiffre fiche-tuile-val">{kg(forceMax.force!)}</span>
            <span class="ui-attenue">{dateCourte(forceMax.date)}</span>
          </div>
        )}
      </div>

      {apresHero}

      {!tenu && (
        <details class="prog-details">
          <summary>Autres mesures : plus lourd, charge totale</summary>
          <Carte>
            <Onglets label="Mesure affichée" options={MESURES_SEC} valeur={choixMesure} onChange={setMesure} />
            <Courbe points={pcSecondaire} format={fmtSec(choixMesure)} label={`Évolution : ${TITRE_SEC[choixMesure]}`} cibles={ciblesSec} />
            {zoneSecondaire && <p class="prog-note ui-attenue">Séances {NOM_ZONE[zoneSecondaire]} seulement : on ne compare que des séances du même type.</p>}
          </Carte>
        </details>
      )}

      {derniereHauteur && (
        <Carte>
          <span class="ui-surtitre">
            Hauteur atteinte · {dateLongue(derniereHauteur.date)} <Aide mot="hauteurBarre" />
          </span>
          <HauteursSeries series={derniereHauteur.series} nom={d.exercices.get(exerciceId)?.nom ?? 'Exercice'} record={hauteurRecord} />
          {hauteurRecord != null && <p class="prog-note ui-attenue">Pointillés dorés : ta barre la plus haute ({hauteurTexte(hauteurRecord)}). Chaque séance garde son schéma : touche-la dans l’historique.</p>}
        </Carte>
      )}

      {recs && (
        <>
          <details class="prog-details">
          <summary>Tous les records</summary>
          <Liste label="Records de l'exercice">
            {recs.chargeMax && <ElementListe debut={<span class="anim-zoom prog-medaille"><Medaille /></span>} titre={<>{NOM_TYPE_RECORD.charge_max} <Aide mot="pr" /></>} detail={`${recs.chargeMax.reps ? `soulevé pour ${pluriel(recs.chargeMax.reps, 'rep')} · ` : ''}${dateLongue(recs.chargeMax.date)}`} fin={<span class="ui-chiffre prog-val">{kg(recs.chargeMax.valeur)}</span>} />}
            {forceMax && <ElementListe debut={<span class="anim-zoom prog-medaille"><Medaille /></span>} titre={<>Force estimée max <Aide mot="forceEstimee" /></>} detail={`${libelleSerie(forceMax.meilleure!)} · ${dateLongue(forceMax.date)}`} fin={<span class="ui-chiffre prog-val">{kg(forceMax.force!)}</span>} />}
            {recs.dureeMax && <ElementListe debut={<span class="anim-zoom prog-medaille"><Medaille /></span>} titre={NOM_TYPE_RECORD.duree_max} detail={dateLongue(recs.dureeMax.date)} fin={<span class="ui-chiffre prog-val">{fmtDuree(recs.dureeMax.valeur)}</span>} />}
            {hauteurRecord != null && <ElementListe debut={<span class="anim-zoom prog-medaille"><Medaille /></span>} titre={<>Barre la plus haute <Aide mot="hauteurBarre" /></>} detail={dateLongue(points.find((p) => p.series.some((x) => x.hauteur === hauteurRecord))!.date)} fin={<span class="prog-val">{hauteurTexte(hauteurRecord)}</span>} />}
            {recs.volumeSeance && <ElementListe debut={<span class="anim-zoom prog-medaille"><Medaille /></span>} titre={NOM_TYPE_RECORD.volume_seance} detail={dateLongue(recs.volumeSeance.date)} fin={<span class="ui-chiffre prog-val">{nombre(recs.volumeSeance.valeur)} kg</span>} />}
          </Liste>
          </details>
          {recs.dureeACharge.length > 1 && (
            <details class="prog-details">
              <summary>Meilleures tenues par charge</summary>
              <Liste>
                {recs.dureeACharge.slice(0, 12).map((r) => (
                  <ElementListe key={r.chargeKg} titre={<span class="ui-chiffre">{libelleChargeDuree(r)}</span>} detail={dateLongue(r.date)} fin={<span class="ui-chiffre prog-val">{fmtDuree(r.valeur)}</span>} />
                ))}
              </Liste>
            </details>
          )}
          {plages.length > 0 && (
            <>
              <span class="ui-surtitre">Meilleure charge par nombre de reps</span>
              <ul class="prog-plages anim-cascade">
                {plages.map((r) => (
                  <li key={r.plage.cle} class={r.date >= debutMoisIso ? 'prog-plage-recente' : undefined}>
                    <span class="prog-plage-reps">{r.plage.libelle}</span>
                    <span class="ui-chiffre prog-plage-val">{libelleCharge(r.serie)}</span>
                    <span class="ui-attenue prog-plage-date">{r.serie.reps} reps · {dateCourte(r.date)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}

      <div class="ui-ligne-entre">
        <span class="ui-surtitre">Historique</span>
        {points.length > HISTO_COURT && (
          <button type="button" class="fiche-tout-voir" aria-expanded={toutHisto} onClick={() => setToutHisto(!toutHisto)}>
            {toutHisto ? 'Voir moins' : `Tout voir (${points.length})`}
          </button>
        )}
      </div>
      <Liste label="Historique de l'exercice">
        {[...points].reverse().slice(0, toutHisto ? undefined : HISTO_COURT).map((p) => {
          const s = d.seancesParId.get(p.seanceId);
          const temp = s?.contexte?.temperatureC;
          const charges = [...new Set(p.series.map((x) => x.chargeKg ?? 0))];
          const lest = p.series[0]?.modeCharge === 'lest';
          const charge = charges.length === 1 ? `${lest ? signeLest(charges[0]) : ''}${kg(charges[0])}${lest ? ' de lest' : p.series[0].modeCharge === 'par_main' ? ' /main' : ''}` : 'charges variées';
          return (
            <ElementListe
              key={p.seanceId}
              href={`#/seance/${p.seanceId}`}
              surligne={seancesRecord.has(p.seanceId)}
              titre={
                <span class="ui-chiffre">
                  {tenu
                    ? `${p.series[0]?.modeCharge === 'sans_charge' || charges.every((c) => !c) ? '' : `${charge} · `}${p.series.map((x) => x.dureeSec ?? 0).join('-')} s`
                    : `${p.series[0]?.modeCharge === 'sans_charge' ? 'PDC' : charge} · ${p.series.map((x) => x.reps).join('-')}`}
                </span>
              }
              detail={`${dateLongue(p.date)}${temp != null ? ` · ${Math.round(temp)} °C` : ''}${hauteurMax(p.series) != null ? ` · barre max : ${hauteurCourte(hauteurMax(p.series)!)}` : ''}${p.series.some((x) => x.explosif) ? ' · explosives' : ''}`}
              fin={
                seancesRecord.has(p.seanceId) ? <Puce ton="record">★ record</Puce> : zoneDe.get(p.seanceId) && !tenu ? <span class={`prog-zone prog-zone-${zoneDe.get(p.seanceId)}`}>{NOM_ZONE[zoneDe.get(p.seanceId)!]}</span> : p.dureeMax ? <span class="ui-attenue">max {fmtDuree(p.dureeMax)}</span> : undefined
              }
            />
          );
        })}
      </Liste>
    </div>
  );
}
