// Courbe SVG maison : 0 dépendance, lisible en sombre sur petit écran. Propriétaire : 05-progression.
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { vibrer } from '../../anim';
import type { Zone } from './analyse';

export interface PointCourbe {
  date: string;
  valeur: number;
  /** Point doré (record). */
  record?: boolean;
  /** Point creux (valeur incertaine, ex. poids du corps inconnu). */
  incertain?: boolean;
  /** Zone de la séance (Force / Masse / Endurance) : couleur du point. */
  zone?: Zone | null;
  /** Texte ajouté à la bulle quand le point est choisi. */
  detail?: ComponentChildren;
  /** Record encore jamais vu : le point grossit et lance une onde, une seule fois. */
  nouveau?: boolean;
}

export interface PointTendance {
  t: number;
  v: number;
  rupture?: boolean;
}

interface Props {
  points: PointCourbe[];
  /** Formatage des valeurs (axe et bulle). */
  format: (v: number) => string;
  label: string;
  couleur?: string;
  /** Objectifs : lignes pointillées horizontales. */
  cibles?: number[];
  /** Tendance lissée : tracée en trait plein, les séances deviennent des points seuls. */
  tendance?: PointTendance[];
}

const L = 340;
const H = 170;
const M = { h: 14, b: 24, g: 4, d: 44 };
const dateCourte = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

export function Courbe({ points, format, label, couleur = 'var(--c-action)', cibles = [], tendance }: Props) {
  const [choisi, setChoisi] = useState<number | null>(null);
  if (points.length === 0) return <p class="ui-attenue prog-vide">Pas encore de données.</p>;

  const ts = points.map((p) => new Date(p.date).getTime());
  const vs = points.map((p) => p.valeur);
  const lignes = cibles.filter((c) => c > 0);
  const tend = tendance && tendance.length > 1 ? tendance : null;
  const bornes = [...vs, ...lignes, ...(tend ? tend.map((p) => p.v) : [])];
  const t0 = Math.min(...ts);
  const t1 = Math.max(...ts);
  let v0 = Math.min(...bornes);
  let v1 = Math.max(...bornes);
  const marge = (v1 - v0) * 0.15 || Math.max(1, v1 * 0.1);
  v0 = Math.max(0, v0 - marge);
  v1 += marge;
  const x = (t: number) => (t1 === t0 ? (M.g + L - M.d) / 2 : M.g + ((t - t0) / (t1 - t0)) * (L - M.g - M.d));
  const y = (v: number) => M.h + (1 - (v - v0) / (v1 - v0)) * (H - M.h - M.b);
  const xy = points.map((p, i) => [x(ts[i]), y(p.valeur)] as const);
  const trace = xy.map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(1)},${b.toFixed(1)}`).join('');
  const aire = `${trace}L${xy[xy.length - 1][0].toFixed(1)},${H - M.b}L${xy[0][0].toFixed(1)},${H - M.b}Z`;
  // Tendance : un tracé par morceau (coupé après une pause), pointillés pour enjamber la pause.
  const morceaux: string[] = [];
  const ponts: string[] = [];
  if (tend) {
    let cur = '';
    tend.forEach((p, i) => {
      const a = `${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`;
      if (i && p.rupture) {
        morceaux.push(cur);
        const q = tend[i - 1];
        ponts.push(`M${x(q.t).toFixed(1)},${y(q.v).toFixed(1)}L${a}`);
        cur = '';
      }
      cur += `${cur ? 'L' : 'M'}${a}`;
    });
    morceaux.push(cur);
  }
  const aireTend = tend ? `${morceaux.join('')}L${x(tend[tend.length - 1].t).toFixed(1)},${H - M.b}L${x(tend[0].t).toFixed(1)},${H - M.b}Z` : '';
  const vMax = Math.max(...vs);
  const vMin = Math.min(...vs);
  const graduations = vMax === vMin ? [vMax] : [vMax, vMin];
  const sel = choisi ?? points.length - 1;
  const [sx, sy] = xy[sel];

  const toucher = (e: PointerEvent) => {
    const r = (e.currentTarget as SVGElement).getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * L;
    let best = 0;
    xy.forEach(([a], i) => {
      if (Math.abs(a - px) < Math.abs(xy[best][0] - px)) best = i;
    });
    if (best !== choisi) {
      setChoisi(best);
      if (e.type === 'pointerdown') vibrer(points[best].record ? [12, 60, 12] : 8);
    }
  };

  return (
    <figure class="prog-courbe">
      <svg viewBox={`0 0 ${L} ${H}`} role="img" aria-label={label} onPointerDown={toucher} onPointerMove={(e) => e.buttons && toucher(e)}>
        <defs>
          <linearGradient id="prog-degrade" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stop-color={couleur} stop-opacity="0.28" />
            <stop offset="1" stop-color={couleur} stop-opacity="0" />
          </linearGradient>
        </defs>
        {graduations.filter((g) => lignes.every((c) => Math.abs(y(c) - y(g)) > 12)).map((g) => (
          <g key={g}>
            <line x1={M.g} x2={L - M.d} y1={y(g)} y2={y(g)} class="prog-grille" />
            <text x={L - M.d + 6} y={y(g) + 4} class="prog-axe">{format(g)}</text>
          </g>
        ))}
        {lignes.map((c) => (
          <g key={c} class="prog-cible">
            <line x1={M.g} x2={L - M.d} y1={y(c)} y2={y(c)} stroke="var(--c-progres)" stroke-width="1.5" stroke-dasharray="5 4" />
            <text x={L - M.d + 6} y={y(c) + 4} class="prog-axe" fill="var(--c-progres)">{format(c)}</text>
          </g>
        ))}
        {tend ? (
          <g class="prog-tendance">
            <path d={aireTend} fill="url(#prog-degrade)" class="prog-aire" />
            {ponts.map((d) => <path key={d} d={d} fill="none" stroke={couleur} stroke-width="1.5" stroke-dasharray="3 5" opacity="0.6" />)}
            {morceaux.map((d) => <path key={d} d={d} pathLength={1} class="prog-trace" fill="none" stroke={couleur} stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />)}
          </g>
        ) : (
          <>
            {points.length > 1 && <path d={aire} fill="url(#prog-degrade)" class="prog-aire" />}
            <path d={trace} pathLength={1} class="prog-trace" fill="none" stroke={couleur} stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
          </>
        )}
        <g class="prog-points">
          {points.map((p, i) => (
            <circle
              key={p.date}
              cx={xy[i][0]}
              cy={xy[i][1]}
              r={p.record ? 4.5 : tend ? 3.5 : 3}
              class={[p.record ? `prog-pt-record${p.nouveau ? ' prog-pt-nouveau' : ''}` : p.incertain ? 'prog-pt-incertain' : p.zone ? `prog-pt-${p.zone}` : '', 'prog-pt'].join(' ')}
              fill={p.record ? 'var(--c-record)' : p.incertain ? 'var(--c-fond)' : p.zone ? undefined : couleur}
              stroke={p.incertain ? couleur : 'none'}
            />
          ))}
          {points.map((p, i) => p.nouveau && <circle key={`o${p.date}`} cx={xy[i][0]} cy={xy[i][1]} r="5" class="prog-onde" fill="none" stroke="var(--c-record)" stroke-width="2" />)}
        </g>
        <line x1={sx} x2={sx} y1={M.h} y2={H - M.b} class="prog-curseur" />
        <circle cx={sx} cy={sy} r="6" fill="none" stroke="var(--c-texte)" stroke-width="2" />
        <text x={M.g} y={H - 6} class="prog-axe">{dateCourte(points[0].date)}</text>
        {points.length > 1 && <text x={L - M.d} y={H - 6} text-anchor="end" class="prog-axe">{dateCourte(points[points.length - 1].date)}</text>}
      </svg>
      <figcaption class="prog-bulle" aria-live="polite">
        <span class="ui-chiffre">{format(points[sel].valeur)}</span> · {dateCourte(points[sel].date)}
        {points[sel].record && <span class="prog-or"> ★ record</span>}
        {points[sel].incertain && <span class="ui-attenue"> · poids du corps inconnu</span>}
        {points[sel].detail}
      </figcaption>
    </figure>
  );
}

/** Barres verticales simples (séances par semaine). */
export function Barres({ valeurs, libelles, label }: { valeurs: number[]; libelles: string[]; label: string }) {
  const max = Math.max(1, ...valeurs);
  return (
    <div class="prog-barres" role="img" aria-label={label}>
      {valeurs.map((v, i) => (
        <div key={i} class="prog-barre">
          <span class="prog-barre-val">{v || ''}</span>
          <span class="prog-barre-fill" style={{ height: `${(v / max) * 100}%`, opacity: v ? 1 : 0.25 }} />
          <span class="prog-barre-lib">{libelles[i]}</span>
        </div>
      ))}
    </div>
  );
}

/** Mini-courbe de tendance (listes Résumé et Exercices). */
export function Spark({ valeurs, ton = 'neutre' }: { valeurs: number[]; ton?: 'progres' | 'neutre' | 'alerte' }) {
  if (valeurs.length < 2) return <span class="prog-spark" aria-hidden="true" />;
  const mn = Math.min(...valeurs);
  const mx = Math.max(...valeurs);
  const d = valeurs.map((v, i) => `${i ? 'L' : 'M'}${(2 + (i * 52) / (valeurs.length - 1)).toFixed(1)},${(21 - ((v - mn) / (mx - mn || 1)) * 18).toFixed(1)}`).join('');
  return (
    <svg class={`prog-spark prog-spark-${ton}`} width="56" height="24" viewBox="0 0 56 24" aria-hidden="true">
      <path d={d} pathLength={1} class="prog-trace" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  );
}
