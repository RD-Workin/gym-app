// Les mots de l'app expliqués en une phrase, pour un nouvel utilisateur. Propriétaire : 11-ergonomie (contenu sportif relu par 10-coach).
// Utilisé par <Aide mot="…" /> près du terme, et listé en entier dans Réglages.

export const LEXIQUE = {
  serie: { terme: 'Série', definition: 'Un passage sur l’exercice : tu fais tes répétitions d’affilée, puis tu récupères avant la suivante.' },
  reps: { terme: 'Reps', definition: 'Répétitions : le nombre de mouvements faits d’affilée dans une série.' },
  rir: {
    terme: 'RIR',
    definition: 'Reps en réserve : combien de répétitions tu aurais encore pu faire à la fin de la série. 0 = à fond, 2 = il en restait deux. Facultatif.',
  },
  unRm: {
    terme: '1RM estimé',
    definition: 'Ton potentiel : la charge que tu pourrais soulever une seule fois, calculée à partir de tes séries (ex. 80 kg × 5 reps ≈ 93 kg). Tu ne l’as pas forcément déjà soulevée. À ne pas confondre avec ton record perso (PR), le poids le plus lourd vraiment soulevé.',
  },
  modele: {
    terme: 'Modèle',
    definition: 'Une séance type déjà préparée (liste d’exercices, séries, reps). Push, Pull, Jambes, Full Upper, Full body, et en bonus Home Gym (à la maison) et Callisthénie (au parc) sont fournis ; tu peux les modifier ou en créer.',
  },
  composer: {
    terme: 'Composer ma séance',
    definition: 'L’app te propose 3 ou 4 exercices selon ce qui manque à ta séance ; tu en choisis un, puis elle propose le suivant, jusqu’à ce que ta séance te plaise.',
  },
  grosExercice: {
    terme: 'Gros exercice',
    definition: 'Un exercice qui fait travailler plusieurs muscles à la fois (développé, tirage, presse, squat). À faire en début de séance, quand tu es frais. Le contraire : l’isolation, un seul muscle (curl, leg extension).',
  },
  objectif: {
    terme: 'Objectif',
    definition: 'Force : charges lourdes, 1 à 6 reps. Masse (hypertrophie) : 6 à 12 reps menées près de l’échec, pour prendre du muscle. Endurance : 15 à 20 reps.',
  },
  avisSeance: {
    terme: 'Avis sur ta séance',
    definition: 'Calculé par l’app à partir de repères d’entraînement : muscles travaillés, nombre de séries par muscle (un muscle travaillé en second compte pour une demi-série), durée, ordre et repos. C’est un conseil, tu restes libre.',
  },
  seanceLibre: { terme: 'Séance libre', definition: 'Une séance sans modèle : tu ajoutes les exercices au fur et à mesure.' },
  noterExercice: {
    terme: 'Noter un exercice',
    definition: 'Enregistrer une perf sans lancer de séance ni de chrono. Elle est rangée dans la séance libre du jour et comptée dans tes progrès.',
  },
  chargeProposee: {
    terme: 'Proposé aujourd’hui',
    definition:
      'Quand tu atteins le haut de la plage de reps sur toutes les séries, la charge monte d’un cran ; sinon, même charge et une rep de plus. Sans cible (séance libre) : la charge monte dès 3 séries aux mêmes reps, ou après deux séances identiques. Calculé d’après tes séances du même objectif (force, masse ou endurance).',
  },
  cible: { terme: 'Cible', definition: 'Ce que prévoit le modèle, par exemple 3 × 8-10 : 3 séries de 8 à 10 répétitions.' },
  superset: { terme: 'Superset', definition: 'Deux exercices enchaînés l’un après l’autre, puis tu récupères avant le tour suivant.' },
  echauffement: { terme: 'Échauffement', definition: 'Série légère avant les vraies séries. Notée à part, elle ne compte pas dans tes records.' },
  reglageMachine: { terme: 'Réglage machine', definition: 'Ta position sur la machine (siège, dossier…), par exemple « chaise 4 ». Gardée pour la prochaine fois.' },
  pdc: { terme: 'Poids du corps', definition: 'Ton poids le jour de la séance. Facultatif, il sert à suivre ton évolution et les exercices au poids du corps.' },
  chargeTotale: { terme: 'Charge totale', definition: 'Tu notes le poids total soulevé (barre comprise, ou ce qu’affiche la machine).' },
  parMain: { terme: 'Par main', definition: 'Tu notes le poids d’un seul haltère.' },
  lest: {
    terme: 'Lest',
    definition:
      'Pour un exercice au poids du corps (tractions, dips, pompes, muscle-up…) : tu notes seulement ce que tu ajoutes, pas ton poids. +10 = 10 kg à la ceinture, 0 = poids du corps seul, −15 = aidé de 15 kg (élastique, machine). L’app ajoute ton poids du corps pour le 1RM et les records.',
  },
  variante: { terme: 'Variante', definition: 'Une autre façon de faire l’exercice : autre matériel (haltères, poulie, machine…), autre prise (marteau…) ou autre exécution (pause sur les pecs). Chaque version a ses propres progrès et records.' },
  bibliotheque: {
    terme: 'Bibliothèque et catalogue',
    definition: 'Ma bibliothèque = tes exercices, ceux que tu notes. Le catalogue = plus de 600 exercices illustrés à ajouter à ta bibliothèque.',
  },
  enSecondes: {
    terme: 'En secondes',
    definition: 'Pour les exercices qu’on tient sans bouger (gainage, dead hang, chaise contre un mur) : tu notes combien de secondes tu as tenu, au lieu de répétitions. Un lest reste possible.',
  },
  hauteurBarre: {
    terme: 'Hauteur atteinte',
    definition:
      'Pour les tractions (et chin-up, muscle-up) : jusqu’où la barre arrive sur ton corps en haut du mouvement, à ton appréciation. Barre aux yeux = menton sous la barre ; au menton = traction validée ; aux clavicules ou aux pecs = traction haute ; au nombril = passage de muscle-up. Au tirage vertical (lat pulldown) : jusqu’où tu descends la barre, du menton aux pecs, voire jusqu’au nombril (la taille). « Explosives » = tu tires le plus vite possible.',
  },
  chargeMax: {
    terme: 'Charge la plus lourde',
    definition: 'Le poids le plus lourd vraiment soulevé à chaque séance, quel que soit le nombre de répétitions. Le point le plus haut de la courbe, c’est ton record perso (PR).',
  },
  pr: {
    terme: 'Record perso (PR)',
    definition: 'PR = Personal Record. Le poids le plus lourd que tu as vraiment soulevé sur cet exercice, même pour 1 ou 3 reps. C’est un fait, pas une estimation ; le 1RM estimé, lui, est ton potentiel.',
  },
  volume: { terme: 'Volume', definition: 'Poids × répétitions, additionnés sur toutes les séries de la séance. Il monte quand tu en fais plus.' },
  record: { terme: 'Record', definition: 'Ta meilleure perf sur un exercice : record perso (PR, la charge la plus lourde vraiment soulevée), temps tenu le plus long, ou 1RM estimé qui monte d’au moins 1 %. Affiché en doré, avec une célébration. Une rep de plus à une charge déjà faite est un progrès, en vert.' },
  progres: {
    terme: 'Séance en progrès',
    definition: 'Au moins un exercice fait mieux que la dernière fois : 1RM estimé plus haut, sinon charge plus lourde, sinon plus de répétitions.',
  },
  forceEstimee: {
    terme: 'Force estimée',
    definition: 'Ton max sur 1 rep, calculé à partir de ta meilleure série (ex. 80 kg × 5 reps ≈ 93 kg). Si tu notes le RIR, il compte : 5 reps avec 2 en réserve valent 7 reps possibles. Calculée jusqu’à 10 reps, au-delà la formule devient trop imprécise. Elle permet de comparer une séance lourde et une séance plus légère.',
  },
  zone: {
    terme: 'Force, Masse, Endurance',
    definition: 'Le type de séance, déduit de tes reps sur l’exercice : 6 reps ou moins en moyenne = Force (soulever lourd), 7 à 14 = Masse (prendre du muscle), 15 et plus = Endurance (tenir l’effort). Une séance Masse est plus légère qu’une séance Force : ce n’est pas une baisse.',
  },
  tendance: {
    terme: 'Tendance',
    definition: 'Ta force lissée sur les dernières semaines : une séance ratée ou plus légère ne la fait pas plonger. « En hausse » à partir de +2,5 %, « En baisse » à partir de −3 %, entre les deux « Stable » (ta force varie naturellement d’environ 4 % d’un jour à l’autre).',
  },
  seriesDures: {
    terme: 'Séries dures',
    definition: 'Les séries de travail menées assez près de l’échec (4 reps en réserve ou moins, ou RIR non noté). Ce sont elles qui font progresser. Un exercice compte 1 série pour son muscle principal et une demi-série pour les autres muscles qu’il sollicite.',
  },
} as const;

export type MotLexique = keyof typeof LEXIQUE;
