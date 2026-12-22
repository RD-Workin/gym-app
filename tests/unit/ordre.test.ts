import { describe, expect, it } from 'vitest';
import { apprendreOrdre, familleDe } from '../../src/features/modeles/ordre';
import type { Habitude, SeanceResumee } from '../../src/features/modeles/habitudes';

const modeles = [
  { id: 'push', exercices: ['dc', 'pec', 'tri'] },
  { id: 'pull', exercices: ['trac', 'row', 'curl'] },
  { id: 'jambes', exercices: ['squat', 'lc', 'le'] },
];
const nom = (f: string) => ({ 'm:push': 'Push', 'm:pull': 'Pull', 'm:jambes': 'Jambes', 'h:u3': 'Full Upper perso' })[f] ?? f;
const maintenant = new Date('2026-12-22T12:00:00Z').getTime();
let n = 0;
const seance = (jour: string, modeleId?: string, exercices: string[] = []): SeanceResumee => ({ id: `s${++n}`, debut: `2026-${jour}T18:00:00Z`, modeleId, exercices });

describe('séance proposée selon ton ordre', () => {
  it('reconnaît une séance libre qui ressemble à une séance type', () => {
    expect(familleDe(seance('12-01', undefined, ['dc', 'pec', 'tri', 'dips']), modeles, [])).toBe('m:push');
    expect(familleDe(seance('12-01', undefined, ['dc', 'curl']), modeles, [])).toBeUndefined();
  });

  it('propose ce qui suit habituellement la dernière séance, y compris une séance perso', () => {
    // Cycle Push → Pull → Jambes → Full Upper perso (habitude), deux fois, puis Push, Pull, Jambes.
    const u = ['dc', 'trac', 'ohp', 'curl'];
    const s = [
      seance('11-20', 'push'), seance('11-22', 'pull'), seance('11-24', 'jambes'), { ...seance('11-26', undefined, u), id: 'u1' },
      seance('11-28', 'push'), seance('11-30', 'pull'), seance('12-02', 'jambes'), { ...seance('12-04', undefined, u), id: 'u2' },
      seance('12-06', 'push'), seance('12-08', 'pull'), seance('12-10', 'jambes'), { ...seance('12-12', undefined, u), id: 'u3' },
      seance('12-15', 'push'), seance('12-17', 'pull'), seance('12-20', 'jambes'),
    ];
    const hab: Habitude[] = [{ seances: s.filter((x) => x.id.startsWith('u')).reverse(), derniere: s.find((x) => x.id === 'u3')! }];
    const r = apprendreOrdre(s, modeles, hab, nom, maintenant)!;
    expect(r.principale.famille).toBe('h:u3');
    expect(r.principale.raison).toBe('Après Jambes, tu fais souvent Full Upper perso : 3 fois sur 3 ces 3 derniers mois.');
    expect(r.autres.map((a) => a.famille)).toContain('m:push');
    expect(r.sequence).toHaveLength(8);
  });

  it('pas assez de séances, ou pas d’ordre net : rien (règle actuelle)', () => {
    expect(apprendreOrdre([seance('12-01', 'push'), seance('12-03', 'pull')], modeles, [], nom, maintenant)).toBeNull();
    // Toujours la même séance : aucune autre à proposer avec un enchaînement ou un retard net.
    const s = ['12-01', '12-05', '12-09', '12-13', '12-17', '12-21'].map((j) => seance(j, 'push'));
    expect(apprendreOrdre(s, modeles, [], nom, maintenant)).toBeNull();
  });
});
