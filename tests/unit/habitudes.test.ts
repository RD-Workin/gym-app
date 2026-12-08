import { describe, expect, it } from 'vitest';
import { habitudeDe, ressemblance, seancesHabituelles, type SeanceResumee } from '../../src/features/modeles/habitudes';

const NOW = new Date('2026-12-08T12:00:00Z').getTime();
const s = (id: string, jour: string, exercices: string[], modeleId?: string): SeanceResumee => ({ id, debut: `2026-${jour}T18:00:00Z`, exercices, modeleId });

describe('ressemblance', () => {
  it('4 exercices communs sur 6 au total', () => expect(ressemblance(['a', 'b', 'c', 'd', 'e'], ['a', 'b', 'c', 'd', 'f'])).toBeCloseTo(4 / 6));
  it('aucun exercice', () => expect(ressemblance([], [])).toBe(0));
});

describe('seancesHabituelles', () => {
  const push = ['dc', 'dm', 'dips', 'ext'];
  const pull = ['trac', 'row', 'curl'];
  const seances = [
    s('p1', '11-20', push),
    s('l1', '11-22', pull),
    s('p2', '11-27', [...push.slice(0, 3), 'ecarte']), // une variation : même habitude
    s('l2', '11-29', pull),
    s('p3', '12-04', push),
    s('x', '12-05', ['squat', 'presse']), // une seule fois
    s('m', '12-06', push, 'modele-1'), // faite depuis une séance type : ignorée
    s('q', '12-07', ['dc']), // saisie rapide d'un exercice : ignorée
  ];

  it('regroupe les séances libres qui se ressemblent (2 fois au moins)', () => {
    const h = seancesHabituelles(seances, [], { maintenant: NOW });
    expect(h.map((x) => x.derniere.id)).toEqual(['l2', 'p3']); // la moins récente d'abord
    expect(h[1].seances.map((x) => x.id)).toEqual(['p3', 'p2', 'p1']);
    expect(habitudeDe(h, 'p2')?.derniere.id).toBe('p3');
    expect(habitudeDe(h, 'x')).toBeUndefined();
  });

  it('une habitude déjà couverte par une séance type n’est pas reproposée', () => {
    const h = seancesHabituelles(seances, [{ exercices: pull }], { maintenant: NOW });
    expect(h.map((x) => x.derniere.id)).toEqual(['p3']);
  });

  it('oublie les séances de plus de 90 jours', () => {
    const h = seancesHabituelles([s('a', '01-10', pull), s('b', '01-17', pull)], [], { maintenant: NOW });
    expect(h).toEqual([]);
  });

  it('deux séances trop différentes ne forment pas une habitude', () => {
    const h = seancesHabituelles([s('a', '12-01', ['a', 'b', 'c']), s('b', '12-03', ['a', 'b', 'd'])], [], { maintenant: NOW });
    expect(h).toEqual([]);
  });
});
