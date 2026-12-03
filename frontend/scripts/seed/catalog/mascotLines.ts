/**
 * EpiDuck's lines beyond the ones its migration ships (#539).
 *
 * The defaults belong to the migration, so every environment has a talking duck
 * whether or not it was ever generated, and they are not restated here. What
 * the generator adds are the two states an admin's writes produce and no
 * migration does: a seasonal line, bounded to a window around the anchor so it
 * is live on the day the dataset describes, and an archived one, which the
 * duck no longer says.
 *
 * And the lines of the seeded badges (#551), which no migration can ship since
 * they name badges the PO creates: one for a badge earned and one for a badge
 * still to earn, for every badge the seed writes.
 */

import type { PrismaClient } from '@prisma/client';
import { dateKeyToDbDate } from '../../../src/lib/domain/eventPresence';
import { toDateKey } from '../../../src/lib/domain/planningTime';
import type { Clock } from '../clock';
import { id } from '../ids';
import { BADGES, BADGE_KEYS, type BadgeTextFill } from './badges';

/** Create-only: a line already present is left exactly as it stands. */
export async function seedMascotLines(
  prisma: PrismaClient,
  clock: Clock,
): Promise<number> {
  const day = (offset: number) =>
    dateKeyToDbDate(toDateKey(clock.days(offset), 'Europe/Paris'));
  const { count } = await prisma.mascot_Line.createMany({
    data: [
      {
        id: id('mln', 'saison'),
        momentKey: 'hello',
        text: 'Coin ! Il fait frais ce matin, {prenom}, pense à ton écharpe.',
        startsOn: day(-7),
        endsOn: day(7),
        createdAt: clock.days(-10),
        updatedAt: clock.days(-10),
      },
      {
        id: id('mln', 'archivee'),
        momentKey: 'poke',
        text: 'Une phrase que le canard ne dit plus.',
        archivedAt: clock.days(-30),
        createdAt: clock.days(-90),
        updatedAt: clock.days(-30),
      },
    ],
    skipDuplicates: true,
  });
  return count;
}

/**
 * What the duck says of a seeded badge: earned, when he announces it and when
 * its holder clicks it, then still to earn. The mockup's lines, a year it
 * printed made the anchor's, and one citing `{date}` so the token has a line
 * to fill. One earned line is not the mockup's: « Je me souviens, t'étais tout
 * timide » was written for a click long after, and reads wrong the day the
 * badge is earned, which is when he first says it (#556). Each line still to earn
 * says exactly what earns its badge, the act and the number, where the
 * mockup's hinted (« Encore quelques Coding Clubs… »): the PO, after a first
 * look, wants a talent to know what to do. `{camp}` is the camp its badge
 * names (`seedBadges`).
 *
 * Every badge has both, in the same voice: without one the duck reads the
 * badge's condition, which is the rule (« S'inscrire à 3 événements ») and
 * reads flat beside the others, so it is a safety net the seeded world never
 * shows. A retired badge has no line still to earn, since only its holders
 * are shown it.
 */
const BADGE_LINES: readonly (readonly [string, string, string | null])[] = [
  [
    'millesime',
    "Coin ! T'es venu·e cette année, t'as ta vignette. Vintage, comme moi.",
    'Viens à un événement Epitech cette année et je te colle la vignette sur le pare-brise !',
  ],
  [
    'finisher-seconde',
    "Stage de Seconde bouclé ! T'as franchi la ligne d'arrivée, champion·ne.",
    'Viens au stage de Seconde et on agite le drapeau à damier ensemble !',
  ],
  [
    'finisher-troisieme',
    "Stage de troisième bouclé ! Premier tour de piste, et t'as tenu jusqu'au bout.",
    'Viens au stage de troisième et je sors le drapeau à damier rien que pour toi !',
  ],
  [
    'revenant',
    "Back to Epitech ? Tu reviens d'entre les morts, j'adore !",
    'Reviens au Back to Epitech, même les zombies sont invités. Brains… euh, coin.',
  ],
  [
    'addict',
    "5 Coding Clubs ! Je crois que t'es accro. Moi aussi, mais au pain.",
    "Viens à 5 Coding Clubs et t'es officiellement accro. Je juge pas.",
  ],
  [
    'campeur',
    "T'as fait le {camp} ! Tente, feu de camp et code jusqu'au bout de la nuit.",
    "Viens au {camp} et on plante la tente ensemble. J'apporte les guimauves.",
  ],
  [
    'inscrit-fidele',
    '3 événements ! Fidèle au poste, comme moi au bord de ma mare.',
    'Inscris-toi à 3 événements et je te garde une place au bord de la mare.',
  ],
  [
    'premiers-pas',
    'Ta toute première activité ! Le premier pas est le plus dur. Enfin, la première palme.',
    'Termine une activité, je promets de pas cancaner trop fort.',
  ],
  [
    'high-five',
    '5 activités ! Tope-là ! Enfin… tope-aile.',
    'Termine 5 activités et on se fait un high five. Plutôt un high plume.',
  ],
  [
    'dix-sur-dix',
    "10 activités. Dix sur dix. Même moi j'arrive pas à compter jusque-là.",
    "Termine 10 activités, je t'attends au bord de la mare.",
  ],
  [
    'cyberpunk',
    'Activité Cyber validée ! Tu hackes la matrice. Chut, je dirai rien.',
    'Termine une activité Cyber et deviens un·e vrai·e cyberpunk. Néons fournis.',
  ],
  [
    'cerveau-bionique',
    'Activité IA validée ! Ton cerveau est bionique, le mien est en plumes.',
    "Termine une activité IA, promis l'IA est moins bavarde que moi.",
  ],
  [
    'mecano',
    "Activité Robotique validée ! Un robot canard, c'est pour quand ?",
    'Termine une activité Robotique et construis-moi un copain en métal !',
  ],
  [
    'hello-world',
    "Activité Algorithmie terminée ! Hello World, je l'ai encadré dans mon nid.",
    'Termine une activité Algorithmie et dis Hello World. Ou Hello Coin, ça marche aussi.',
  ],
  [
    'insert-coin',
    "Game Dev validé ! Insert coin… ah non, c'est moi le Coin.",
    'Termine une activité Game Dev et appuie sur Start, je suis le boss final.',
  ],
  [
    'champion',
    "Première place au jeu du jour ! T'es le boss, j'ai même pas eu le temps de cancaner.",
    'Finis 1er·e au jeu du jour et je te prête ma couronne en plastique.',
  ],
  [
    'mille-xp',
    "1 000 XP ! T'as couru comme un mille-pattes, moi j'ai que deux pattes.",
    "Gagne 1 000 XP et tu cours plus vite que moi. Avec deux pattes, c'est pas dur.",
  ],
  [
    'coin-coin',
    "On a rempli un questionnaire ensemble en {date} ! C'est le plus beau badge, je suis ému. Coin.",
    'Après un événement, réponds à son questionnaire avec moi. Je mords pas, enfin presque jamais.',
  ],
  [
    'en-feu',
    "5 jours d'affilée ! T'es en feu, j'ai chaud aux plumes.",
    "Ouvre Jump 5 jours d'affilée et on allume le feu !",
  ],
  [
    'inarretable',
    "10 jours de suite ! Inarrêtable. Moi je m'arrête pour une sieste.",
    "Ouvre Jump 10 jours d'affilée et plus personne ne pourra t'arrêter.",
  ],
  [
    'legende',
    "30 jours ! T'es une légende. Je vais te faire une statue en pain.",
    "Ouvre Jump 30 jours d'affilée et t'entres dans la légende.",
  ],
  [
    'pionnier',
    "T'étais là quand les badges sont arrivés ! On a ouvert la mare ensemble.",
    null,
  ],
];

/**
 * Written after the badges, whose keys they name. Create-only like the rest,
 * and taken back with their badge, whose delete cascades onto them.
 */
export async function seedBadgeLines(
  prisma: PrismaClient,
  clock: Clock,
  fill: BadgeTextFill,
): Promise<number> {
  const unknown = BADGE_LINES.filter(([key]) => !BADGE_KEYS.includes(key));
  if (unknown.length > 0) {
    throw new Error(
      `Phrases de canard pour des badges que le seed n'écrit pas : ${unknown.map(([key]) => key).join(', ')}.`,
    );
  }
  const silent = BADGES.filter((badge) => {
    const lines = BADGE_LINES.find(([key]) => key === badge.key);
    return !lines || (lines[2] === null) !== Boolean(badge.retired);
  });
  if (silent.length > 0) {
    throw new Error(
      `Badges sans leurs phrases de canard (une obtenu, une à obtenir sauf s'il est retiré) : ${silent.map((badge) => badge.key).join(', ')}.`,
    );
  }
  const { count } = await prisma.mascot_Line.createMany({
    data: BADGE_LINES.flatMap(([badgeKey, earned, toEarn]) =>
      (
        [
          ['badgeEarned', earned],
          ['badgeToEarn', toEarn],
        ] as const
      ).flatMap(([momentKey, text]) =>
        text === null
          ? []
          : [
              {
                id: id('mln', `${momentKey}-${badgeKey}`),
                momentKey,
                badgeKey,
                text: fill(text),
                createdAt: clock.days(-10),
                updatedAt: clock.days(-10),
              },
            ],
      ),
    ),
    skipDuplicates: true,
  });
  return count;
}
