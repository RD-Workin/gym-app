// « Quoi de neuf » affiché une fois après chaque mise à jour. Propriétaire : 01.
// Pour annoncer une nouveauté : ajouter une entrée EN TÊTE avec un numéro plus grand (demander à 01).

export interface Nouveaute {
  numero: number;
  date: string;
  points: string[];
}

export const NOUVEAUTES: Nouveaute[] = [
  {
    numero: 30,
    date: '2026-12-22',
    points: [
      'Onglet Séance : la carte « Aujourd’hui » propose la séance qui suit logiquement. L’app apprend l’ordre que tu suis vraiment, séances types comme séances perso (« Après Jambes, tu fais souvent Pull »). Touche « Pourquoi cette séance ? » pour voir tes dernières séances.',
    ],
  },
  {
    numero: 29,
    date: '2026-12-22',
    points: [
      'La fiche d’un exercice commence par ta force et sa courbe. Juste en dessous : ce qui t’attend la prochaine fois, puis ta charge la plus lourde, ta dernière fois et ta force max.',
      '« Noter une perf » est replié sous la courbe quand tu as déjà fait l’exercice. Les 5 dernières séances de l’historique s’affichent, et « Tout voir » montre le reste.',
    ],
  },
  {
    numero: 28,
    date: '2026-12-22',
    points: [
      'Avant de démarrer une séance type, l’aperçu montre ce qui t’attend aujourd’hui pour chaque exercice (« Aujourd’hui : ▲ 72,5 kg × 6 »).',
      'Il montre aussi tes muscles sur 7 jours : ce que tu as déjà fait, et ce que la séance va ajouter. Un muscle délaissé depuis plus de 10 jours ? Ajoute un exercice pour lui en un geste.',
      'Progrès : les séries par muscle comptent les 7 derniers jours, et plus seulement la semaine en cours.',
    ],
  },
  {
    numero: 27,
    date: '2026-12-22',
    points: [
      'Machine prise ? En séance, « Remplacer » à côté du nom de l’exercice propose des exercices pour les mêmes muscles, avec leur charge. Le remplaçant prend sa place pour aujourd’hui, et tu peux le garder dans ta séance type.',
    ],
  },
  {
    numero: 26,
    date: '2026-12-22',
    points: [
      'Le doré est réservé aux vrais records : ta charge la plus lourde, ton temps tenu le plus long, ou ta force estimée qui monte d’au moins 1 %. Une rep de plus à une charge déjà faite reste un progrès, en vert.',
    ],
  },
  {
    numero: 25,
    date: '2026-12-17',
    points: [
      'Tirage vertical (lat pulldown) : comme aux tractions, note jusqu’où tu descends la barre (menton, pecs… jusqu’au nombril), sur le même schéma, et si tes répétitions sont explosives.',
    ],
  },
  {
    numero: 24,
    date: '2026-12-10',
    points: [
      'La durée affichée pour une séance type se base maintenant sur tes vraies séances : la moyenne de tes 5 dernières fois (sans les séances abandonnées en route). La première fois, l’app l’estime d’après le plan.',
    ],
  },
  {
    numero: 23,
    date: '2026-12-08',
    points: ['Tractions : nouveau repère « sternum » sur le schéma de hauteur, entre les pecs et le bas du sternum.'],
  },
  {
    numero: 22,
    date: '2026-12-08',
    points: ['Tractions : nouvelle variante « Pause en haut » (menton au-dessus de la barre), suivie à part comme la pause sur les pecs au développé couché.'],
  },
  {
    numero: 21,
    date: '2026-12-08',
    points: [
      'Range tes séances types : onglet Séance › « Ranger ». Glisse-les dans l’ordre que tu veux, donne une couleur à chacune, mets de côté celles que tu ne fais pas (elles passent tout en bas, repliées) ou supprime-les.',
    ],
  },
  {
    numero: 20,
    date: '2026-12-08',
    points: [
      'En séance, fais tes exercices dans l’ordre que tu veux : la liste montre ceux qui restent à faire (horloge), touche celui que tu veux. Une fois fini, il passe dans « Faits » avec un check vert, et tu choisis le suivant.',
    ],
  },
  {
    numero: 19,
    date: '2026-12-08',
    points: [
      'En composant ou en modifiant une séance, choisis déjà la version de chaque exercice : « Version : … · Changer » sous son nom (pause sur les pecs, poulie, prise marteau, tractions explosives…). La séance démarre avec ces choix.',
    ],
  },
  {
    numero: 18,
    date: '2026-12-08',
    points: [
      'Le minuteur de repos disparaît : entre deux séries, tu récupères à ton rythme, puis tu valides la série suivante quand tu veux.',
      'La durée d’une séance se compte de ta première à ta dernière série notée. La durée estimée d’une séance type se base sur ton temps habituel entre deux séries.',
    ],
  },
  {
    numero: 17,
    date: '2026-12-08',
    points: [
      'En séance, l’app propose la charge et les reps du jour pour chaque exercice (« Proposé aujourd’hui »), d’après tes dernières séances : quand tu as atteint le haut de la plage de reps sur toutes les séries, la charge monte d’un cran ; sinon tu gardes la charge et vises une rep de plus. Sans cible (séance libre) : la charge monte dès 3 séries aux mêmes reps, ou après deux séances identiques. Les séries sont préremplies, tu peux tout changer.',
      'Tu alternes séances de force et de masse ? La proposition ne compare qu’aux séances du même objectif.',
    ],
  },
  {
    numero: 16,
    date: '2026-12-02',
    points: [
      'Précise comment tu fais l’exercice, sous son nom en séance et dans « Noter une perf » : le matériel (haltères, barre, poulie, machine) pour les curls, élévations, écartés, triceps… ; la prise (supination, marteau, pronation) pour les curls ; une variante comme « Pause sur les pecs » au développé couché, ou la tienne avec « + Autre ».',
      'Chaque version a sa « dernière fois », ses courbes et ses records : tu ne compares que ce qui est comparable. La prochaine fois, l’app reprend la version de la dernière fois.',
    ],
  },
  {
    numero: 15,
    date: '2026-11-26',
    points: [
      'Tractions : note jusqu’où tu montes. Sous les reps, « Barre : à noter » ouvre un schéma du haut du corps : glisse la barre (menton, clavicules, pecs…). « ⚡ Explosives » marque une montée rapide. Tu retrouves la hauteur dans la séance faite et dans Progrès.',
      'Dips : en séance, choisis « Barres parallèles » ou « Barre droite » sous le nom de l’exercice. Chaque version a sa « dernière fois », ses courbes et ses records.',
    ],
  },
  {
    numero: 14,
    date: '2026-11-20',
    points: [
      'Erreur de saisie ? Tes séries se corrigent. Dans la fiche d’un exercice, « Déjà noté aujourd’hui › Corriger ces séries » change les séries notées au lieu d’en ajouter. Dans une séance faite, « Corriger » à côté de chaque exercice : change une série, retire-la ou ajoute-en une.',
    ],
  },
  {
    numero: 13,
    date: '2026-11-04',
    points: [
      'Record perso (PR) et 1RM estimé bien séparés : le PR est le poids le plus lourd que tu as vraiment soulevé, le 1RM estimé est ton potentiel calculé sur tes séries. Les deux sont affichés dans la fiche exercice et sur les objectifs 1RM.',
    ],
  },
  {
    numero: 12,
    date: '2026-11-03',
    points: [
      'Gainage, dead hang et autres exercices qu’on tient : ils se notent en secondes au lieu de répétitions, avec un chrono en séance (⏱ Lancer le chrono, 3 s pour te mettre en place). Un lest reste possible.',
      'Nouveaux exercices : gainage (planche), gainage latéral et dead hang. Pour tout autre exercice : fiche exercice › Modifier › « Se mesure en : Secondes ».',
    ],
  },
  {
    numero: 11,
    date: '2026-11-03',
    points: [
      'Pendant la séance, l’écran reste allumé : plus besoin de déverrouiller entre deux séries. Il se met en veille normalement dès que tu termines la séance ou que tu verrouilles le téléphone.',
      'Échauffement proposé au premier exercice et aux exercices à la barre : 2 ou 3 séries légères calculées sur ta charge du jour. « Passer » si tu t’échauffes de ton côté ; Réglages pour ne plus le proposer.',
      'Progrès › Calendrier : ton mois d’un coup d’œil. Chaque jour d’entraînement s’allume en vert si tu as progressé, en or si tu as battu un record. Touche un jour pour voir la séance.',
    ],
  },
  {
    numero: 10,
    date: '2026-11-03',
    points: [
      'Séances types refaites d’après les études récentes : Push, Pull et Jambes durent environ 1 h et travaillent tous les muscles (élévations latérales, extension triceps au-dessus de la tête, soulevé de terre roumain…). Si tu as déjà modifié une séance, elle reste comme tu l’as faite.',
      'Deux séances bonus : « Home Gym », sans matériel, avec une chaise, une table, une serviette et un sac à dos ; « Callisthénie », au parc avec barre fixe et barres parallèles. Les conseils de chaque exercice disent comment faire.',
    ],
  },
  {
    numero: 9,
    date: '2026-11-03',
    points: ['Toucher une séance ne la lance plus tout de suite : tu vois d’abord ses exercices, les séries prévues, la durée et ce que tu as fait la dernière fois. De là, « Démarrer » ou « Modifier la séance ».'],
  },
  {
    numero: 8,
    date: '2026-11-03',
    points: [
      'Tractions, dips, pompes, muscle-up… : tu notes le lest, c’est-à-dire seulement ce que tu ajoutes à ton poids (+10 kg à la ceinture). Aidé par un élastique ou une machine ? Note-le en négatif (−15 kg). L’app affiche la charge réelle si tu as noté ton poids du corps.',
    ],
  },
  {
    numero: 7,
    date: '2026-11-03',
    points: ['Conseils du coach relus d’après les dernières études : pour la masse, 6 à 12 reps restent un bon repère (5 à 30 marchent si tu vas près de l’échec), au moins 10 séries par muscle et par semaine, et une semaine plus légère quand la fatigue s’accumule.'],
  },
  {
    numero: 6,
    date: '2026-11-03',
    points: ['Nouvelle séance type « Full Upper » : tout le haut du corps (pecs, dos, épaules, bras) sans les jambes, environ 1 h. Aussi proposée dans « Composer ma séance ».'],
  },
  {
    numero: 5,
    date: '2026-11-03',
    points: [
      'Composer ma séance : choisis Push, Pull, Jambes, Full body ou libre, puis l’app te propose les exercices un par un. Tu gardes ceux qui te plaisent, tu changes l’ordre, et tu enregistres.',
      'Chaque séance type se modifie depuis l’écran Séance (« Modifier ») : exercices, ordre, séries, reps. Push, Pull, Jambes et Full body peuvent revenir au modèle d’origine.',
      'Avis sur ta séance : adaptée, à ajuster, incomplète ou trop chargée, avec les raisons (muscle oublié, trop de séries, durée…).',
    ],
  },
  {
    numero: 4,
    date: '2026-11-03',
    points: [
      'App plus claire pour qui la découvre : accueil avec les 3 étapes pour démarrer, et un « ? » à côté des mots techniques (RIR, 1RM, modèle, superset…).',
      'Réglages › Aide : le guide de démarrage et tous les mots de l’app expliqués.',
      'Fiche exercice : la modification (nom, muscles, photo, variantes) est repliée sous « Modifier l’exercice ».',
    ],
  },
  {
    numero: 3,
    date: '2026-11-02',
    points: [
      'Noter une perf sans lancer de séance : ouvre un exercice, note chaque série avec ses reps et sa charge (ex. 10 × 28, 8 × 28, 9 × 26), c’est ajouté à ta séance libre du jour et compté dans tes stats.',
      'La fiche exercice affiche en haut ta dernière fois, ton 1RM estimé, un max projeté et une charge à tester.',
      'Recherche d’exercice : « Créer » reprend le nom tapé.',
    ],
  },
  {
    numero: 2,
    date: '2026-10-31',
    points: ['Nouveau modèle de séance « Full body » : tout le corps en une séance d’environ 1 h 10.'],
  },
  {
    numero: 1,
    date: '2026-10-31',
    points: [
      'Séances guidées à partir de tes modèles Push, Pull et Jambes, avec minuteur de repos.',
      'Bibliothèque d’exercices avec photos, variantes et catalogue illustré.',
      'Progression : courbes, 1RM estimé et records (avec célébration en séance).',
      'Météo automatique au début de la séance (désactivable dans Réglages).',
      'Sauvegarde et restauration de tes données, avec un rappel tous les 7 jours.',
    ],
  },
];

export const DERNIERE_NOUVEAUTE = Math.max(...NOUVEAUTES.map((n) => n.numero));
export const CLE_NOUVEAUTES_VUES = 'nouveautesVues';
