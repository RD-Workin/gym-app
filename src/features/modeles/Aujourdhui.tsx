// Carte « Aujourd'hui » de l'écran Séance : la séance qui suit logiquement, d'après ton ordre réel (ordre.ts).
// Maquette validée par Romain (2026-12-22). Couleurs du thème ; animations : fil dynamisme.
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Bouton } from '../../ui';
import type { Famille, OrdreAppris } from './ordre';

export interface InfoFamille {
  nom: string;
  pastille: ComponentChildren;
  /** « 6 exercices · faite il y a 4 j » */
  detail: string;
  /** Couleur de la séance type (halo du thème), si choisie. */
  couleur?: string;
  /** Aperçu de la séance type (absent pour une séance perso, relancée telle quelle). */
  href?: string;
  demarrer: () => void;
}

export function CarteAujourdhui({ ordre, info, occupe }: { ordre: OrdreAppris; info: (f: Famille) => InfoFamille | undefined; occupe: boolean }) {
  const [pourquoi, setPourquoi] = useState(false);
  const p = info(ordre.principale.famille);
  if (!p) return null;
  const jour = new Date().toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
  const autres = ordre.autres.map((a) => ({ a, i: info(a.famille) })).filter((x) => !!x.i);
  return (
    <>
      <section class="ui-carte auj" style={p.couleur ? `--c-seance: ${p.couleur}` : undefined} aria-label="Séance proposée aujourd’hui">
        <div class="auj-tete">
          <span class="ui-surtitre">Aujourd’hui</span>
          <span class="sc-attenue auj-date">{jour}</span>
        </div>
        {p.href ? (
          <a class="auj-seance" href={p.href}>
            {p.pastille}
            <span class="auj-texte">
              <b class="auj-nom">{p.nom}</b>
              <span class="sc-attenue">{p.detail} · voir la séance ›</span>
            </span>
          </a>
        ) : (
          <div class="auj-seance">
            {p.pastille}
            <span class="auj-texte">
              <b class="auj-nom">{p.nom}</b>
              <span class="sc-attenue">{p.detail}</span>
            </span>
          </div>
        )}
        <p class="auj-raison">{ordre.principale.raison}</p>
        <button type="button" class="sc-lien auj-pourquoi" aria-expanded={pourquoi} onClick={() => setPourquoi(!pourquoi)}>
          {pourquoi ? 'Masquer' : 'Pourquoi cette séance ?'}
        </button>
        {pourquoi && (
          <div class="auj-detail">
            <span class="sc-attenue">Tes {ordre.sequence.length} dernières séances, de la plus ancienne à la plus récente :</span>
            <ol class="auj-sequence">
              {ordre.sequence.map((f, i) => (
                <li key={i} style={info(f)?.couleur ? `--c-seance: ${info(f)!.couleur}` : undefined}>
                  {info(f)?.nom ?? 'Séance'}
                </li>
              ))}
            </ol>
            <span class="sc-attenue">L’app repère l’ordre que tu suis vraiment, séances types comme séances perso. Tu changes d’avis ? Elle suit.</span>
          </div>
        )}
        <Bouton taille="geant" icone="seance" class="anim-reflet" disabled={occupe} onClick={p.demarrer}>
          Démarrer {p.nom}
        </Bouton>
      </section>
      {autres.length > 0 && (
        <>
          <span class="ui-surtitre">Ou plutôt</span>
          {autres.map(({ a, i }) =>
            i!.href ? (
              <Bouton key={a.famille} variante="secondaire" taille="large" debut={i!.pastille} detail={a.raison} href={i!.href}>
                {i!.nom}
              </Bouton>
            ) : (
              <Bouton key={a.famille} variante="secondaire" taille="large" debut={i!.pastille} detail={a.raison} onClick={i!.demarrer} disabled={occupe}>
                {i!.nom}
              </Bouton>
            ),
          )}
        </>
      )}
    </>
  );
}
