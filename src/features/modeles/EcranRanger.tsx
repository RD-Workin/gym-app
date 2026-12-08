// « Ranger mes séances types » : ordre (glisser), couleur, « De côté », supprimer (propriétaire : 04-seance).
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Bouton } from '../../ui';
import { lien } from '../../core/router';
import { useRequete } from '../../core/requetes';
import type { Modele } from '../../core/types';
import { COULEURS_SEANCE, enregistrerRangement, initiales, majModele, modelesRanges } from './rangement';
import { Pastille } from './Pastille';
import '../seance/seance.css';
import './rangement.css';

/** Une seule liste (séparateur compris) : une ligne glissée garde son élément en passant de « ma liste » à « De côté ». */
type Entree = Modele | 'sep';
const SEP = 'sep' as const;

const decouper = (e: Entree[]) => {
  const i = e.indexOf(SEP);
  return { liste: e.slice(0, i) as Modele[], deCote: e.slice(i + 1) as Modele[] };
};

const enregistrer = (e: Entree[]) => {
  const d = decouper(e);
  return enregistrerRangement(d.liste, d.deCote);
};

type Feuille = { type: 'couleur' | 'menu' | 'supprimer'; m: Modele };

export function EcranRanger() {
  const donnees = useRequete(modelesRanges);
  const [entrees, setEntrees] = useState<Entree[]>();
  const [feuille, setFeuille] = useState<Feuille>();
  const [toast, setToast] = useState<{ texte: string; annuler: () => void }>();
  const prise = useRef<{ id: string; off: number; y: number } | null>(null);
  const [priseId, setPriseId] = useState<string>();
  const racine = useRef<HTMLUListElement>(null);

  // Les données de la base font foi, sauf pendant un glisser.
  useEffect(() => {
    if (donnees && !prise.current) setEntrees([...donnees.liste, SEP, ...donnees.deCote]);
  }, [donnees]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(undefined), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  // Après un déplacement pendant le glisser : la ligne reste sous le doigt.
  const suivre = () => {
    const p = prise.current;
    const el = p && racine.current?.querySelector<HTMLElement>(`[data-id="${p.id}"]`);
    if (!p || !el) return;
    const actuel = new DOMMatrixReadOnly(getComputedStyle(el).transform).m42;
    const naturel = el.getBoundingClientRect().top - actuel;
    el.style.transform = `translateY(${p.y - p.off - naturel}px)`;
  };
  useLayoutEffect(suivre, [entrees]);
  const suivreRef = useRef(suivre);
  suivreRef.current = suivre;


  // Gestionnaires stables (ajoutés sur window au début du glisser) : ils ne lisent que des refs et des mises à jour fonctionnelles.
  const gestes = useRef<{ bouger: (e: PointerEvent) => void; lacher: () => void } | null>(null);
  if (!gestes.current) {
    const bouger = (ev: PointerEvent) => {
      const p = prise.current;
      if (!p || !racine.current) return;
      ev.preventDefault();
      p.y = ev.clientY;
      // Position visée : avant la première ligne (ou le séparateur) dont le milieu est sous le doigt.
      const apres = [...racine.current.querySelectorAll<HTMLElement>('[data-pos]')]
        .filter((l) => l.dataset.pos !== p.id)
        .find((l) => {
          const r = l.getBoundingClientRect();
          return ev.clientY < r.top + r.height / 2;
        })?.dataset.pos;
      setEntrees((e) => {
        if (!e) return e;
        const i = e.findIndex((x) => x !== SEP && x.id === p.id);
        if (i < 0) return e;
        const n = [...e];
        const [x] = n.splice(i, 1);
        let cible = apres ? n.findIndex((y) => (y === SEP ? SEP : y.id) === apres) : n.length;
        if (cible < 0) cible = n.length;
        if (cible === i) return e;
        n.splice(cible, 0, x);
        return n;
      });
      suivreRef.current();
      if (ev.clientY > innerHeight - 110) scrollBy(0, 8);
      else if (ev.clientY < 70) scrollBy(0, -8);
    };
    const lacher = () => {
      const p = prise.current;
      removeEventListener('pointermove', bouger);
      removeEventListener('pointerup', lacher);
      removeEventListener('pointercancel', lacher);
      if (!p) return;
      const el = racine.current?.querySelector<HTMLElement>(`[data-id="${p.id}"]`);
      if (el) el.style.transform = '';
      prise.current = null;
      setPriseId(undefined);
      setEntrees((e) => {
        if (e) void enregistrer(e);
        return e;
      });
    };
    gestes.current = { bouger, lacher };
  }
  const saisir = (ev: PointerEvent, id: string) => {
    if (ev.button > 0) return;
    ev.preventDefault();
    const el = (ev.currentTarget as HTMLElement).closest<HTMLElement>('[data-id]')!;
    prise.current = { id, off: ev.clientY - el.getBoundingClientRect().top, y: ev.clientY };
    setPriseId(id);
    const { bouger, lacher } = gestes.current!;
    addEventListener('pointermove', bouger, { passive: false });
    addEventListener('pointerup', lacher);
    addEventListener('pointercancel', lacher);
  };
  if (!entrees) return null;
  const tous = entrees.filter((e): e is Modele => e !== SEP);
  const ini = initiales(tous);
  const { liste, deCote } = decouper(entrees);

  const clavier = (ev: KeyboardEvent, id: string) => {
    if (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown') return;
    ev.preventDefault();
    const i = entrees.findIndex((x) => x !== SEP && x.id === id);
    const j = i + (ev.key === 'ArrowUp' ? -1 : 1);
    if (j < 0 || j >= entrees.length) return;
    const n = [...entrees];
    [n[i], n[j]] = [n[j], n[i]];
    setEntrees(n);
    void enregistrer(n);
    requestAnimationFrame(() => racine.current?.querySelector<HTMLElement>(`[data-id="${id}"] .rg-poignee`)?.focus());
  };

  const mettreDeCote = (m: Modele) => {
    const n = entrees.filter((x) => x === SEP || x.id !== m.id);
    const s = n.indexOf(SEP);
    // De côté : tout en bas. Remise dans la liste : à la fin de la liste.
    if (deCote.some((x) => x.id === m.id)) n.splice(s, 0, m);
    else n.push(m);
    setEntrees(n);
    void enregistrer(n);
    setFeuille(undefined);
  };
  const supprimer = async (m: Modele) => {
    setFeuille(undefined);
    await majModele(m.id, { archive: true });
    setToast({ texte: `« ${m.nom} » supprimée`, annuler: () => void majModele(m.id, { archive: false }) });
  };

  const ligne = (m: Modele) => (
    <li key={m.id} data-id={m.id} data-pos={m.id} class={`rg-ligne${priseId === m.id ? ' prise' : ''}`}>
      <button type="button" class="rg-couleur" aria-label={`Couleur de ${m.nom}`} onClick={() => setFeuille({ type: 'couleur', m })}>
        <Pastille couleur={m.couleur} initiales={ini.get(m.id) ?? ''} />
      </button>
      <span class="rg-nom">
        <span>{m.nom}</span>
        <small>{m.blocs.length > 1 ? `${m.blocs.length} exercices` : `${m.blocs.length} exercice`}</small>
      </span>
      <button type="button" class="rg-icone" aria-label={`Plus d’actions pour ${m.nom}`} onClick={() => setFeuille({ type: 'menu', m })}>
        ⋯
      </button>
      <button
        type="button"
        class="rg-icone rg-poignee"
        aria-label={`Déplacer ${m.nom} (flèches haut et bas)`}
        onPointerDown={(e) => saisir(e as unknown as PointerEvent, m.id)}
        onKeyDown={(e) => clavier(e as unknown as KeyboardEvent, m.id)}
      >
        <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
          <circle cx="6" cy="4" r="1.6" />
          <circle cx="12" cy="4" r="1.6" />
          <circle cx="6" cy="9" r="1.6" />
          <circle cx="12" cy="9" r="1.6" />
          <circle cx="6" cy="14" r="1.6" />
          <circle cx="12" cy="14" r="1.6" />
        </svg>
      </button>
    </li>
  );

  const f = feuille && (tous.find((x) => x.id === feuille.m.id) ?? feuille.m);
  const fDeCote = !!f && deCote.some((x) => x.id === f.id);

  return (
    <section class="sc">
      <div class="sc-entete">
        <a class="sc-lien" href={lien('/seance')}>
          ‹ Séance
        </a>
        <Bouton href={lien('/seance')}>OK</Bouton>
      </div>
      <h1>Ranger mes séances types</h1>
      <p class="sc-attenue sc-intro">Glisse une séance par sa poignée ⠿ pour changer l’ordre. Touche sa pastille pour la couleur, « ⋯ » pour la mettre de côté ou la supprimer.</p>
      <span class="ui-surtitre">Dans ma liste</span>
      <ul class="rg-liste" ref={racine}>
        {liste.length === 0 && <li class="rg-vide">Glisse ici une séance mise de côté pour la remettre dans ta liste.</li>}
        {liste.map(ligne)}
        <li key="sep" data-pos="sep" class="ui-surtitre" style={{ marginTop: 'var(--e-3)' }}>
          De côté, tout en bas
        </li>
        {deCote.length === 0 && <li class="rg-vide">Glisse ici les séances que tu ne fais pas en ce moment : elles passent tout en bas, repliées.</li>}
        {deCote.map(ligne)}
      </ul>
      {tous.length === 0 && <p class="sc-attenue">Aucune séance type. Compose-en une depuis l’onglet Séance.</p>}

      {f && (
        <div class="rg-voile" onClick={(e) => e.target === e.currentTarget && setFeuille(undefined)}>
          <div class="rg-feuille" role="dialog" aria-modal="true" aria-label={f.nom}>
            {feuille.type === 'couleur' && (
              <>
                <h2>Couleur de « {f.nom} »</h2>
                <div class="rg-nuancier">
                  {COULEURS_SEANCE.map((c) => (
                    <button
                      key={c.cle}
                      type="button"
                      class="rg-nu"
                      aria-pressed={f.couleur === c.cle}
                      onClick={() => {
                        void majModele(f.id, { couleur: c.cle });
                        setFeuille(undefined);
                      }}
                    >
                      <span style={{ background: c.hex }} />
                      {c.nom}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  class="rg-act"
                  onClick={() => {
                    void majModele(f.id, { couleur: undefined });
                    setFeuille(undefined);
                  }}
                >
                  Sans couleur
                </button>
              </>
            )}
            {feuille.type === 'menu' && (
              <>
                <h2>{f.nom}</h2>
                <button type="button" class="rg-act" onClick={() => mettreDeCote(f)}>
                  {fDeCote ? '↑ Remettre dans ma liste' : '↓ Mettre de côté'}
                  <small>{fDeCote ? 'Elle revient à la fin de ta liste' : 'Tout en bas, repliée. Plus jamais proposée en « À faire ensuite »'}</small>
                </button>
                <button type="button" class="rg-act" onClick={() => setFeuille({ type: 'couleur', m: f })}>
                  Changer la couleur
                </button>
                <button type="button" class="rg-act danger" onClick={() => setFeuille({ type: 'supprimer', m: f })}>
                  Supprimer cette séance type
                  <small>Les séances déjà faites restent</small>
                </button>
              </>
            )}
            {feuille.type === 'supprimer' && (
              <>
                <h2>Supprimer « {f.nom} » ?</h2>
                <p>Elle disparaît de tes séances types. Les séances déjà faites restent dans ton historique et tes progrès.</p>
                <div class="rg-duo">
                  <Bouton variante="secondaire" onClick={() => setFeuille(undefined)}>
                    Garder
                  </Bouton>
                  <Bouton variante="danger" onClick={() => void supprimer(f)}>
                    Supprimer
                  </Bouton>
                </div>
              </>
            )}
          </div>
        </div>
      )}
      {toast && (
        <div class="rg-toast" role="status">
          <span>{toast.texte}</span>
          <button
            type="button"
            onClick={() => {
              toast.annuler();
              setToast(undefined);
            }}
          >
            Annuler
          </button>
        </div>
      )}
    </section>
  );
}
