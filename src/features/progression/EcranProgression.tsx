// Écran Progrès : Résumé, Exercices, Calendrier. Propriétaire : 12-progres (repris de 05).
// Conception : agents/12-progres/decision.md (maquette validée par Romain le 2026-12-08).
import { useMemo, useState } from 'preact/hooks';
import { useCompteur } from '../../anim';
import { Aide, Carte, ElementListe, Icone, Liste, Medaille, Onglets, Puce } from '../../ui';
import { db } from '../../core/db';
import { fmtDuree, signeLest } from '../../core/calculs';
import { useRequete } from '../../core/requetes';
import type { Id } from '../../core/types';
import { bilanRecords, debutSemaine, kg, pointsExercice, semainesDAffilee } from './calculs';
import { NOM_ZONE, repereSeries, seriesDuresParMuscle, syntheseExercice, type SyntheseExercice } from './analyse';
import { Spark } from './Courbe';
import { Calendrier } from './Calendrier';
import { useDonneesProgression, type DonneesProgression } from './donnees';
import { FicheProgression } from './FicheProgression';
import { evaluerObjectif, libelleCible, LIBELLE_STATUT, phraseCourte } from '../objectifs/calculs';
import { CarteObjectif } from '../objectifs/CarteObjectif';
import './progression.css';
import { libelleGroupe } from '../../data/groupes';

type Vue = 'resume' | 'exercices' | 'historique';
const VUES: { valeur: Vue; libelle: string }[] = [
  { valeur: 'resume', libelle: 'Résumé' },
  { valeur: 'exercices', libelle: 'Exercices' },
  { valeur: 'historique', libelle: 'Calendrier' },
];
const CLE_VUE = 'progres.vue';
const JOUR = 864e5;
const dateCourte = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const pct = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(Math.round(x * 100))} %`;

interface LigneExercice extends SyntheseExercice {
  id: Id;
  nom: string;
  groupes: string[];
  derniere: string;
}

/** Synthèse de chaque exercice pratiqué (sa dernière version), sur les 3 derniers mois. */
function useLignes(d: DonneesProgression | undefined): LigneExercice[] {
  return useMemo(() => {
    if (!d) return [];
    const debut = Date.now() - 92 * JOUR;
    const derniere = new Map<Id, { faiteLe: string; varianteId?: Id }>();
    for (const s of d.series) {
      if (s.type === 'echauffement') continue;
      const av = derniere.get(s.exerciceId);
      if (!av || s.faiteLe > av.faiteLe) derniere.set(s.exerciceId, s);
    }
    return [...derniere].map(([id, der]) => {
      const pts = pointsExercice(d.series, d.seancesParId, d.poids, id, der.varianteId ?? null);
      const ex = d.exercices.get(id);
      return { id, nom: ex?.nom ?? 'Exercice supprimé', groupes: ex?.groupesMusculaires ?? [], derniere: der.faiteLe, ...syntheseExercice(pts, debut) };
    });
  }, [d]);
}

export function EcranProgression() {
  const d = useDonneesProgression();
  const vueStockee = useRequete(async () => (await db.reglages.get(CLE_VUE))?.valeur as Vue | undefined, []);
  const [vueLocale, setVueLocale] = useState<Vue | undefined>();
  const vue: Vue = vueLocale ?? (vueStockee && VUES.some((v) => v.valeur === vueStockee) ? vueStockee : 'resume');
  const setVue = (v: Vue) => {
    setVueLocale(v);
    void db.reglages.put({ cle: CLE_VUE, valeur: v });
  };
  const [exercice, setExercice] = useState<Id | null>(null);
  const [muscle, setMuscle] = useState('tous');
  const lignes = useLignes(d);

  if (exercice && d) {
    const ex = d.exercices.get(exercice);
    return (
      <section class="ui-pile prog">
        <button type="button" class="prog-retour" onClick={() => setExercice(null)}>
          <Icone nom="retour" /> Progrès
        </button>
        <h1 class="prog-titre">{ex?.nom ?? 'Exercice'}</h1>
        {ex && <CarteObjectif exercice={ex} d={d} />}
        <FicheProgression exerciceId={exercice} donnees={d} />
      </section>
    );
  }

  return (
    <section class="ui-pile prog">
      <h1 class="prog-titre">Progrès</h1>
      <Onglets label="Vue" options={VUES} valeur={vue} onChange={setVue} />
      {!d ? null : d.series.length === 0 ? (
        <Carte ton="mise-en-avant" titre="Rien à afficher pour l'instant">
          <p>Termine une première séance : tes courbes et tes records apparaîtront ici.</p>
        </Carte>
      ) : vue === 'resume' ? (
        <VueResume d={d} lignes={lignes} ouvrir={setExercice} versMuscle={(m) => { setMuscle(m); setVue('exercices'); }} />
      ) : vue === 'exercices' ? (
        <VueExercices d={d} lignes={lignes} ouvrir={setExercice} muscle={muscle} setMuscle={setMuscle} />
      ) : (
        <Calendrier d={d} />
      )}
    </section>
  );
}

function PuceEvo({ l }: { l: SyntheseExercice }) {
  const e = l.evolution;
  if (!e) return null;
  return e.etat === 'hausse' ? <Puce ton="progres">▲ {pct(e.pct)}</Puce> : e.etat === 'baisse' ? <Puce ton="alerte">▼ {pct(e.pct)}</Puce> : <Puce>= Stable</Puce>;
}
const valeur = (l: SyntheseExercice) => (l.niveau == null ? '–' : l.tenu ? fmtDuree(l.niveau) : kg(l.niveau));

function VueResume({ d, lignes, ouvrir, versMuscle }: { d: DonneesProgression; lignes: LigneExercice[]; ouvrir: (id: Id) => void; versMuscle: (m: string) => void }) {
  const maintenant = new Date();
  const debutMois = new Date(maintenant.getFullYear(), maintenant.getMonth(), 1).toISOString();
  const lundi = debutSemaine(maintenant).toISOString();
  const { evenements } = useMemo(() => bilanRecords(d.series, d.poids), [d]);
  const terminees = d.seances.filter((s) => s.fin);
  const cetteSemaine = terminees.filter((s) => s.debut >= lundi).length;
  // Un record par exercice et par séance (la même série bat souvent la charge max et la force estimée).
  const recordsMois = [...new Map(evenements.filter((e) => e.date >= debutMois && e.majeur).map((e) => [`${e.seanceId}|${e.exerciceId}|${e.varianteId ?? ''}`, e])).values()];
  const affilee = semainesDAffilee(terminees);

  // Verdict : moyenne de l'évolution des exercices de force suivis sur 3 mois.
  const suivis = lignes.filter((l) => l.evolution && !l.tenu);
  const moyenne = suivis.length ? suivis.reduce((a, l) => a + l.evolution!.pct, 0) / suivis.length : null;
  const nb = (e: string) => suivis.filter((l) => l.evolution!.etat === e).length;
  const verdictPct = useCompteur(moyenne == null ? 0 : Math.round(moyenne * 100), 400);
  const monte = lignes.filter((l) => l.evolution?.etat === 'hausse').sort((a, b) => b.evolution!.pct - a.evolution!.pct).slice(0, 3);
  const aRelancer = lignes
    .filter((l) => l.evolution && l.evolution.etat !== 'hausse' && l.nbSeances >= 6 && l.dateMax != null && Date.now() - l.dateMax > 28 * JOUR && Date.now() - new Date(l.derniere).getTime() < 21 * JOUR)
    .slice(0, 3);
  // 7 jours glissants : un mardi, « cette semaine » était presque vide alors que tu t'étais entraîné le week-end.
  const muscles = seriesDuresParMuscle(d.series, d.exercices, new Date(maintenant.getTime() - 7 * JOUR).toISOString());
  // Records réels (charge soulevée, temps tenu), pas les estimations.
  const derniers = evenements.filter((e) => e.type === 'charge_max' || e.type === 'duree_max').slice(-20).reverse();
  const vus = new Set<string>();
  const recents = derniers.filter((e) => (vus.has(e.exerciceId) ? false : (vus.add(e.exerciceId), true))).slice(0, 3);
  const nbRecords = useCompteur(recordsMois.length, 400);

  return (
    <div class="ui-pile anim-cascade">
      <div class="prog-verdict">
        <span class="ui-surtitre">Sur 3 mois</span>
        {moyenne == null ? (
          <p class="prog-verdict-texte">Encore quelques séances sur les mêmes exercices pour voir ta tendance.</p>
        ) : (
          <>
            <div class="prog-verdict-ligne">
              <span class={`ui-chiffre prog-verdict-chiffre${moyenne >= 0.025 ? ' prog-vert' : ''}`}>{moyenne >= 0.025 || moyenne <= -0.03 ? pct(verdictPct / 100) : '='}</span>
              <span class="prog-verdict-mot">{moyenne >= 0.025 ? 'plus fort' : moyenne <= -0.03 ? 'de force' : 'niveau maintenu'}</span>
            </div>
            <p class="prog-verdict-texte">
              {pluriel(nb('hausse'), 'exercice')} en hausse, {nb('stable')} stable{nb('stable') > 1 ? 's' : ''}, {nb('baisse') ? `${nb('baisse')} en baisse` : 'aucun en baisse'}. <Aide mot="tendance" />
            </p>
          </>
        )}
      </div>

      <div class="prog-tuiles anim-cascade">
        <Carte><span class="ui-chiffre prog-tuile">{cetteSemaine}</span><span class="ui-attenue">séance{cetteSemaine > 1 ? 's' : ''} cette semaine</span></Carte>
        <div class={recordsMois.length > 0 ? 'prog-tuile-or' : undefined}>
          <Carte><span class={`ui-chiffre prog-tuile${recordsMois.length ? ' prog-or' : ''}`}>{nbRecords}</span><span class="ui-attenue">record{recordsMois.length > 1 ? 's' : ''} ce mois-ci</span></Carte>
        </div>
        <Carte><span class={`ui-chiffre prog-tuile${affilee >= 4 ? ' prog-vert' : ''}`}>{affilee}</span><span class="ui-attenue">sem. d'affilée</span></Carte>
      </div>

      {monte.length > 0 && (
        <>
          <span class="ui-surtitre">Ce qui monte</span>
          <Liste label="Exercices en hausse">
            {monte.map((l) => (
              <ElementListe key={l.id} onClick={() => ouvrir(l.id)} titre={l.nom} detail={`${l.tenu ? 'Meilleure tenue' : 'Force estimée'} ${valeur(l)}`} fin={<><Spark valeurs={l.spark} ton="progres" /><PuceEvo l={l} /></>} />
            ))}
          </Liste>
        </>
      )}
      {aRelancer.length > 0 && (
        <>
          <span class="ui-surtitre">À relancer</span>
          <Liste label="Exercices à relancer">
            {aRelancer.map((l) => (
              <ElementListe key={l.id} onClick={() => ouvrir(l.id)} titre={l.nom} detail={`Pas de nouveau max depuis ${Math.round((Date.now() - l.dateMax!) / (7 * JOUR))} semaines`} fin={<PuceEvo l={l} />} />
            ))}
          </Liste>
        </>
      )}

      <Carte>
        <div class="ui-ligne-entre">
          <span class="prog-carte-titre">Séries dures par muscle <Aide mot="seriesDures" /></span>
          <span class="ui-attenue prog-petit">7 derniers jours</span>
        </div>
        {muscles.length === 0 ? (
          <p class="ui-attenue">Aucune série ces 7 derniers jours.</p>
        ) : (
          <ul class="prog-muscles">
            {muscles.map((g) => (
              <li key={g.groupe}>
                <button type="button" onClick={() => versMuscle(g.groupe)}>
                  <span class="prog-groupe-nom">{libelleGroupe(g.groupe)}</span>
                  <span class="prog-jauge prog-jauge-bande">
                    <span class={`prog-jauge-rempli ${repereSeries(g.series)}`} style={{ width: `${Math.min(100, (g.series / 24) * 100)}%` }} />
                  </span>
                  <span class="ui-chiffre prog-groupe-val">{g.series.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <p class="prog-note ui-attenue">Bande verte : 10 à 20 séries par semaine, la zone la plus rentable pour prendre du muscle. Un muscle secondaire compte pour une demi-série.</p>
      </Carte>

      {recents.length > 0 && (
        <>
          <span class="ui-surtitre">Derniers records</span>
          <Liste label="Derniers records">
            {recents.map((r, i) => (
              <ElementListe
                key={i}
                onClick={() => ouvrir(r.exerciceId)}
                surligne={r.date >= debutMois}
                debut={<span class="anim-zoom prog-medaille"><Medaille /></span>}
                titre={d.exercices.get(r.exerciceId)?.nom ?? 'Exercice'}
                detail={`${r.type === 'duree_max' ? 'Temps tenu' : `${r.lestKg != null ? 'Lest le plus lourd' : 'Plus lourd'}${r.reps ? ` (${pluriel(r.reps, 'rep')})` : ''}`} · ${dateCourte(r.date)}`}
                fin={<span class="ui-chiffre prog-val prog-or">{r.type === 'duree_max' ? fmtDuree(r.valeur) : r.lestKg != null ? `${signeLest(r.lestKg)}${kg(r.lestKg)}` : kg(r.valeur)}</span>}
              />
            ))}
          </Liste>
        </>
      )}
    </div>
  );
}

function VueExercices({ d, lignes, ouvrir, muscle, setMuscle }: { d: DonneesProgression; lignes: LigneExercice[]; ouvrir: (id: Id) => void; muscle: string; setMuscle: (m: string) => void }) {
  const [recherche, setRecherche] = useState('');
  const [tri, setTri] = useState<'recent' | 'hausse'>('recent');
  // Muscles triés du plus pratiqué au moins pratiqué.
  const muscles = useMemo(() => {
    const n = new Map<string, number>();
    for (const l of lignes) for (const g of l.groupes) n.set(g, (n.get(g) ?? 0) + l.nbSeances);
    return [...n].sort((a, b) => b[1] - a[1]).map(([g]) => g);
  }, [lignes]);
  const norm = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const visibles = lignes
    .filter((l) => (muscle === 'tous' || l.groupes.includes(muscle)) && norm(l.nom).includes(norm(recherche.trim())))
    .sort((a, b) => (tri === 'hausse' ? (b.evolution?.pct ?? -1) - (a.evolution?.pct ?? -1) : b.derniere.localeCompare(a.derniere)));

  return (
    <>
      <ObjectifsEnCours d={d} ouvrir={ouvrir} />
      <label class="prog-recherche">
        <span class="ui-attenue">Rechercher un exercice</span>
        <input type="search" value={recherche} onInput={(e) => setRecherche((e.target as HTMLInputElement).value)} placeholder="Développé, tractions…" />
      </label>
      {muscles.length > 1 && (
        <div class="prog-puces" role="group" aria-label="Groupe musculaire">
          {['tous', ...muscles].map((g) => (
            <button key={g} type="button" class="prog-puce" aria-pressed={g === muscle} onClick={() => setMuscle(g)}>
              {g === 'tous' ? 'Tous' : g}
            </button>
          ))}
        </div>
      )}
      <div class="ui-ligne-entre prog-tri">
        <span class="ui-attenue">{pluriel(visibles.length, 'exercice')}</span>
        <button type="button" class="cal-tout" onClick={() => setTri(tri === 'recent' ? 'hausse' : 'recent')}>
          Trier : {tri === 'recent' ? 'récent' : 'en hausse'}
        </button>
      </div>
      <Liste label="Exercices pratiqués">
        {visibles.map((l) => (
          <ElementListe
            key={l.id}
            onClick={() => ouvrir(l.id)}
            titre={l.nom}
            detail={
              <>
                {l.zone && <span class={`prog-zone prog-zone-${l.zone}`}>{NOM_ZONE[l.zone]}</span>}
                {l.zone ? ' · ' : ''}
                {dateCourte(l.derniere)}
                {l.poidsManquant && <span class="prog-poids-manquant">Indique ton poids en séance pour voir ta force sur cet exercice.</span>}
              </>
            }
            fin={
              <>
                <Spark valeurs={l.spark} ton={l.evolution?.etat === 'hausse' ? 'progres' : 'neutre'} />
                <span class="prog-fin-ex">
                  <span class="ui-chiffre prog-val">{valeur(l)}</span>
                  <PuceEvo l={l} />
                </span>
              </>
            }
          />
        ))}
      </Liste>
      <p class="prog-note ui-attenue">Chiffre : ta force estimée en tendance (ou ta meilleure tenue). L'évolution compare des séances du même type : une séance Masse n'est jamais comparée à une séance Force.</p>
    </>
  );
}

/** Objectifs fixés depuis les fiches exercice : marge et statut, touche = fiche de progression. */
function ObjectifsEnCours({ d, ouvrir }: { d: DonneesProgression; ouvrir: (id: Id) => void }) {
  const objectifs = useRequete(() => db.objectifs.toArray(), []);
  const lignes = useMemo(
    () => (objectifs ?? []).map((o) => ({ o, e: evaluerObjectif(o, d).etat, nom: d.exercices.get(o.exerciceId)?.nom ?? 'Exercice' })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr') || a.o.creeLe.localeCompare(b.o.creeLe)),
    [objectifs, d],
  );
  if (!lignes.length) return null;
  return (
    <>
      <span class="ui-surtitre">Mes objectifs</span>
      <Liste label="Objectifs">
        {lignes.map(({ o, e, nom }) => (
          <ElementListe
            key={o.id}
            onClick={() => ouvrir(o.exerciceId)}
            titre={nom}
            detail={
              <>
                {libelleCible(o)} · {phraseCourte(o, e)}
                <span class="obj-mini" aria-hidden="true" style={{ display: 'block' }}>
                  <span style={{ width: `${e.pourcentage}%` }} />
                </span>
              </>
            }
            fin={<Puce ton={e.atteint || e.statut === 'a_tenter' ? 'record' : e.statut === 'en_retard' || e.statut === 'stagne' ? 'alerte' : e.statut === 'pas_assez' ? undefined : 'progres'}>{LIBELLE_STATUT[e.statut]}</Puce>}
          />
        ))}
      </Liste>
      <span class="ui-surtitre">Exercices</span>
    </>
  );
}
