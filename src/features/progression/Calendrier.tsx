// Calendrier du mois : chaque jour d'entraînement, coloré selon les progrès de la séance. Propriétaire : 05-progression.
import { dureeSeanceSec } from '../seance/logique';
import { useMemo, useState } from 'preact/hooks';
import { Aide, Carte, ElementListe, Liste, Puce } from '../../ui';
import { db } from '../../core/db';
import { useRequete } from '../../core/requetes';
import type { Id, Seance, Serie } from '../../core/types';
import { jourLocal, joursDuMois, kg, nombre, pointsExercice, progresParSeance, resumeSeance, type ProgresSeance } from './calculs';
import { meilleureDeSeance, seanceDuMemeTypeAvant, type MeilleureSerie } from './analyse';
import { fmtDuree, signeLest } from '../../core/calculs';
import type { DonneesProgression } from './donnees';

const JOURS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const dateLongue = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;

type Etat = 'record' | 'progres' | 'faite';
const etatSeance = (p?: ProgresSeance): Etat => (p?.records ? 'record' : p?.enHausse ? 'progres' : 'faite');
const RANG: Record<Etat, number> = { faite: 0, progres: 1, record: 2 };

export function Calendrier({ d }: { d: DonneesProgression }) {
  const auj = new Date();
  const [mois, setMois] = useState({ a: auj.getFullYear(), m: auj.getMonth() });
  const [jour, setJour] = useState<string | null>(null);
  const [type, setType] = useState('toutes');
  const modeles = useRequete(async () => new Map((await db.modeles.toArray()).map((m) => [m.id, m.nom])));

  const { progres, resumes, parJour, parSeance } = useMemo(() => {
    const parSeance = new Map<Id, typeof d.series>();
    for (const s of d.series) {
      const l = parSeance.get(s.seanceId) ?? [];
      l.push(s);
      parSeance.set(s.seanceId, l);
    }
    const parJour = new Map<string, Seance[]>();
    for (const s of [...d.seances].sort((a, b) => b.debut.localeCompare(a.debut))) {
      if (!parSeance.get(s.id)?.length) continue;
      const j = jourLocal(new Date(s.debut));
      parJour.set(j, [...(parJour.get(j) ?? []), s]);
    }
    const resumes = new Map([...parSeance].map(([id, l]) => [id, resumeSeance(l, d.poids.get(id))]));
    return { progres: progresParSeance(d.series, d.seancesParId, d.poids), resumes, parJour, parSeance };
  }, [d]);

  // Type de séance (nom du modèle : Push, Pull, Jambes… ; séance libre sinon) : les 5 plus fréquents.
  const nomSeance = (s: Seance) => (s.modeleId && modeles?.get(s.modeleId)) || 'Séance libre';
  const types = useMemo(() => {
    const n = new Map<string, number>();
    for (const l of parJour.values()) for (const s of l) n.set(nomSeance(s), (n.get(nomSeance(s)) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([t]) => t);
  }, [parJour, modeles]);
  const typeActif = types.includes(type) ? type : 'toutes';
  const parJourFiltre = useMemo(() => {
    if (typeActif === 'toutes') return parJour;
    const m = new Map<string, Seance[]>();
    for (const [j, l] of parJour) {
      const f = l.filter((s) => nomSeance(s) === typeActif);
      if (f.length) m.set(j, f);
    }
    return m;
  }, [parJour, typeActif, modeles]);

  const cases = joursDuMois(mois.a, mois.m);
  const prefixe = `${mois.a}-${String(mois.m + 1).padStart(2, '0')}-`;
  const duMois = [...parJourFiltre].filter(([j]) => j.startsWith(prefixe)).flatMap(([, l]) => l);
  const liste = jour ? (parJourFiltre.get(jour) ?? []) : duMois;
  const nbProgres = duMois.filter((s) => etatSeance(progres.get(s.id)) !== 'faite').length;
  const nbRecords = duMois.reduce((t, s) => t + (progres.get(s.id)?.records ?? 0), 0);
  const estMoisCourant = mois.a === auj.getFullYear() && mois.m === auj.getMonth();
  const titreMois = new Date(mois.a, mois.m, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  const changerMois = (delta: number) => {
    const n = new Date(mois.a, mois.m + delta, 1);
    setMois({ a: n.getFullYear(), m: n.getMonth() });
    setJour(null);
  };
  const aujourdhui = jourLocal(auj);

  return (
    <div class="ui-pile">
      {types.length > 1 && (
        <div class="prog-puces" role="group" aria-label="Type de séance">
          {['toutes', ...types].map((t) => (
            <button key={t} type="button" class="prog-puce" aria-pressed={t === typeActif} onClick={() => { setType(t); setJour(null); }}>
              {t === 'toutes' ? 'Toutes' : t}
            </button>
          ))}
        </div>
      )}
      <Carte>
        <div class="cal-entete">
          <button type="button" class="cal-nav" onClick={() => changerMois(-1)} aria-label="Mois précédent">
            ‹
          </button>
          <span class="cal-mois">{titreMois}</span>
          <button type="button" class="cal-nav" onClick={() => changerMois(1)} disabled={estMoisCourant} aria-label="Mois suivant">
            ›
          </button>
        </div>
        <div class="cal-grille" role="grid" aria-label={`Séances de ${titreMois}`}>
          {JOURS.map((j, i) => (
            <span key={`t${i}`} class="cal-tete" aria-hidden="true">
              {j}
            </span>
          ))}
          {cases.map((c, i) => {
            if (!c) return <span key={i} />;
            const j = jourLocal(c);
            const seances = parJourFiltre.get(j);
            const classes = ['cal-jour', j === aujourdhui ? 'auj' : '', j > aujourdhui ? 'futur' : '', jour === j ? 'choisi' : ''];
            if (!seances)
              return (
                <span key={j} class={classes.join(' ')}>
                  {c.getDate()}
                </span>
              );
            const etat = seances.map((s) => etatSeance(progres.get(s.id))).reduce((a, b) => (RANG[b] > RANG[a] ? b : a));
            const texte = etat === 'record' ? 'record battu' : etat === 'progres' ? 'en progrès' : 'séance faite';
            return (
              <button
                key={j}
                type="button"
                class={[...classes, 'fait', etat].join(' ')}
                aria-pressed={jour === j}
                aria-label={`${c.getDate()} : ${texte}`}
                onClick={() => setJour(jour === j ? null : j)}
              >
                {c.getDate()}
              </button>
            );
          })}
        </div>
        <div class="cal-legende" aria-hidden="true">
          <span>
            <i class="cal-pastille faite" /> Séance
          </span>
          <span>
            <i class="cal-pastille progres" /> En progrès
          </span>
          <span>
            <i class="cal-pastille record" /> Record
          </span>
          <Aide mot="progres" />
        </div>
      </Carte>

      {duMois.length === 0 ? (
        <p class="ui-attenue cal-vide">Aucune séance ce mois-ci. Les jours où tu t'entraînes s'allument ici.</p>
      ) : (
        <>
          <span class="ui-surtitre">
            {jour
              ? `Le ${new Date(`${jour}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`
              : `${pluriel(duMois.length, 'séance')} · ${nbProgres} en progrès${nbRecords ? ` · ${pluriel(nbRecords, 'record')}` : ''}`}
          </span>
          <Liste label="Séances">
            {liste.map((s) => {
              const p = progres.get(s.id);
              const r = resumes.get(s.id);
              // Durée : de la première à la dernière série notée (04, dureeSeanceSec).
              const sec = dureeSeanceSec(parSeance.get(s.id) ?? []);
              const duree = sec != null ? Math.round(sec / 60) : null;
              return (
                <ElementListe
                  key={s.id}
                  href={`#/seance/${s.id}`}
                  titre={`${(s.modeleId && modeles?.get(s.modeleId)) || 'Séance libre'}${s.fin ? '' : ' · en cours'}`}
                  detail={
                    <>
                      {dateLongue(s.debut)}
                      {duree ? ` · ${duree} min` : ''}
                      {r ? ` · ${nombre(r.volume)} kg` : ''}
                      <span class="cal-progres">
                        <PhraseProgres p={p} />
                      </span>
                    </>
                  }
                />
              );
            })}
          </Liste>
          {jour && liste.map((s) => <DetailJour key={s.id} seance={s} series={parSeance.get(s.id) ?? []} d={d} />)}
          {jour && (
            <button type="button" class="cal-tout" onClick={() => setJour(null)}>
              Voir tout le mois
            </button>
          )}
        </>
      )}
    </div>
  );
}

/** « 2 records · 3 exercices en progrès sur 5 », en mots, sans jargon. */
function PhraseProgres({ p }: { p?: ProgresSeance }) {
  if (!p || (!p.compares && !p.records)) return <>Première fois pour ces exercices</>;
  return (
    <>
      {p.records > 0 && <Puce ton="record">{pluriel(p.records, 'record')}</Puce>}
      {p.enHausse > 0 ? (
        <Puce ton="progres">
          {p.enHausse} exercice{p.enHausse > 1 ? 's' : ''} en progrès sur {p.compares}
        </Puce>
      ) : p.compares > 0 ? (
        <span>{p.enBaisse > 0 ? `${p.enBaisse} exercice${p.enBaisse > 1 ? 's' : ''} en dessous de la dernière fois` : 'Comme la dernière fois'}</span>
      ) : null}
    </>
  );
}

/**
 * Détail d'une séance du jour choisi : chaque exercice, sa meilleure série, et la même chose
 * 1, 3 ou 6 mois plus tôt (dernière séance du même type à cette époque) pour voir le chemin parcouru.
 */
function DetailJour({ seance, series, d }: { seance: Seance; series: Serie[]; d: DonneesProgression }) {
  const [recul, setRecul] = useState(3);
  const poids = d.poids.get(seance.id);
  const lignes = useMemo(() => {
    const parCle = new Map<string, Serie[]>();
    for (const s of [...series].sort((a, b) => a.ordre - b.ordre)) {
      if (s.type === 'echauffement') continue;
      const k = `${s.exerciceId}|${s.varianteId ?? ''}`;
      parCle.set(k, [...(parCle.get(k) ?? []), s]);
    }
    return [...parCle].map(([k, l]) => {
      const exerciceId = l[0].exerciceId;
      const pts = pointsExercice(d.series, d.seancesParId, d.poids, exerciceId, l[0].varianteId ?? null);
      return { k, nom: d.exercices.get(exerciceId)?.nom ?? 'Exercice', pts, maintenant: meilleureDeSeance(l, poids) };
    });
  }, [series, d]);
  const comparaisons = lignes.flatMap((l) => {
    if (!l.maintenant) return [];
    const avant = seanceDuMemeTypeAvant(l.pts, l.maintenant.zone, seance.debut, recul);
    const m = avant && meilleureDeSeance(avant.series, avant.poidsKg);
    return m ? [{ ...l, avant: m, date: avant!.date }] : [];
  });
  const fmt = (m: MeilleureSerie) => (m.tenu ? fmtDuree(m.valeur) : libelleSerieCourte(m.serie));
  return (
    <Carte>
      <span class="prog-carte-titre">Comparer avec avant</span>
      <div class="cal-reculs" role="group" aria-label="Combien de temps avant">
          {[1, 3, 6].map((n) => (
            <button key={n} type="button" class="prog-puce" aria-pressed={n === recul} onClick={() => setRecul(n)}>
              {n} mois
            </button>
          ))}
      </div>
      {comparaisons.length === 0 ? (
        <p class="ui-attenue cal-vide">Tu ne faisais pas encore ces exercices il y a {recul} mois.</p>
      ) : (
        <ul class="cal-avant anim-cascade">
          {comparaisons.map((c) => {
            const gain = c.maintenant!.valeur - c.avant.valeur;
            const seuil = c.avant.tenu ? 1 : 0.5;
            return (
              <li key={c.k}>
                <span class="cal-avant-nom">{c.nom}</span>
                <span class={`ui-chiffre cal-avant-gain${gain >= seuil ? ' prog-vert' : ''}`}>
                  {Math.abs(gain) < seuil ? '=' : `${gain > 0 ? '+' : '−'}${c.avant.tenu ? fmtDuree(Math.abs(gain)) : kg(Math.abs(gain))}`}
                </span>
                <span class="ui-attenue cal-avant-detail">
                  {dateCourteAn(c.date)} : {fmt(c.avant)} → <span class="cal-avant-apres">{fmt(c.maintenant!)}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <p class="prog-note ui-attenue">Écart de force estimée entre ta meilleure série d'alors et celle de ce jour, sur des séances du même type (Force avec Force, Masse avec Masse).</p>
    </Carte>
  );
}

const dateCourteAn = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: '2-digit' });
function libelleSerieCourte(s: Serie): string {
  const c = s.chargeKg ?? 0;
  const charge = s.modeCharge === 'sans_charge' ? 'PDC' : s.modeCharge === 'lest' ? `${signeLest(c)}${kg(c)}` : `${kg(c)}${s.modeCharge === 'par_main' ? '/main' : ''}`;
  return `${charge} × ${s.reps}`;
}
