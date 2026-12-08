/**
 * The badges (#448), as the 2027 mockup's Epidex shows them (#551): its names,
 * conditions and drawings (`badgeArt.ts`), in its order, at least one per
 * counter of `BADGE_COUNTERS`, so every rule shape has a badge to look at.
 * Production holds none yet - the PO creates them over `write_badge` once the
 * system ships - so these are the mockup's, not a measurement.
 *
 * Left out of the mockup's: its 2nd and 3rd podium places, as #448 retired the
 * CTFd podium, and « Webmaster », on a domain the seeded catalogue does not
 * file. Each stage badge names the category of its own level, never one
 * holding both: a rule counts every event its category holds (`badges.md`).
 * Added to
 * it, drawn in the same hand: a badge on enrolments and one on XP, the two
 * counters the mockup does not use, and three states it does not show: a rule
 * on one named event (the issue's « a fait le Halloween Camp »), a rule on an
 * archived domain, which still counts, and an archived badge its holders keep.
 *
 * Written after the world is flushed, because a rule may name a seeded event
 * and every award reads the seeded facts. The awards are not placed: they are
 * written by `awardDueBadges`, the function the application itself awards
 * with, over the generated talents only and at the anchor, so a seeded award
 * is exactly one the application would have written the day the PO created the
 * badges (AC2 of #448). It imports nothing from SvelteKit, which is why the
 * generator may run it.
 *
 * Keyed on their natural key, which is the identity the API names, so a key is
 * one `write_badge` could have written (no `sd_` prefix, which its pattern
 * refuses). A full generation takes them back by key, with every award of
 * theirs (`wipe`), and `--catalog-only` never writes them.
 */

import type { PrismaClient } from '@prisma/client';
import type {
  BadgeCounterKey,
  BadgeGroupKey,
} from '../../../src/lib/domain/badges';
import { dateKeyToDbDate } from '../../../src/lib/domain/eventPresence';
import {
  awardDueBadges,
  markBadgeAwardsSeen,
} from '../../../src/lib/server/services/badgeAwards';
import type { Clock } from '../clock';
import { SEED_ID_PREFIX } from '../ids';
import { BADGE_ART } from './badgeArt';
import { EVENT_CATEGORY } from './eventCategories';
import { WORKSHOP_DOMAIN } from './workshopDomains';

type BadgeSpec = {
  /** Also the key of its drawing in `BADGE_ART`. */
  readonly key: string;
  /** `{yy}` and `{yyyy}` are the anchor's year, as « Vignette 26 » prints it. */
  readonly label: string;
  readonly condition: string;
  readonly group: BadgeGroupKey;
  readonly counter: BadgeCounterKey;
  readonly threshold: number;
  readonly categories?: readonly string[];
  readonly domains?: readonly string[];
  /** Count only the anchor's calendar year. */
  readonly thisYear?: boolean;
  /**
   * Count only the next seeded camp, whose name `{camp}` prints: a badge on
   * one event is written before it, as the issue's « a fait le Halloween
   * Camp » would be, so that it is still there to earn.
   */
  readonly nextCamp?: boolean;
  /** Archived once awarded: those who earned it keep it. */
  readonly retired?: boolean;
};

export const BADGES: readonly BadgeSpec[] = [
  {
    key: 'millesime',
    label: 'Vignette {yy}',
    condition: 'Venir à un événement Epitech en {yyyy}',
    group: 'parcours',
    counter: 'attended',
    threshold: 1,
    thisYear: true,
  },
  {
    key: 'finisher-seconde',
    label: 'Finisher 2nde',
    condition: 'Venir au stage de Seconde',
    group: 'parcours',
    counter: 'attended',
    threshold: 1,
    categories: [EVENT_CATEGORY.STAGE_SECONDE],
  },
  {
    key: 'finisher-troisieme',
    label: 'Finisher 3e',
    condition: 'Venir au stage de troisième',
    group: 'parcours',
    counter: 'attended',
    threshold: 1,
    categories: [EVENT_CATEGORY.STAGE_TROISIEME],
  },
  {
    key: 'revenant',
    label: 'Revenant',
    condition: 'Venir au Back to Epitech',
    group: 'parcours',
    counter: 'attended',
    threshold: 1,
    categories: [EVENT_CATEGORY.BACK_TO_EPITECH],
  },
  {
    key: 'addict',
    label: 'Addict',
    condition: 'Venir à 5 Coding Clubs',
    group: 'parcours',
    counter: 'attended',
    threshold: 5,
    categories: [EVENT_CATEGORY.CODING_CLUB],
  },
  {
    key: 'campeur',
    label: 'Campeur',
    condition: 'Venir au {camp}',
    group: 'parcours',
    counter: 'attended',
    threshold: 1,
    nextCamp: true,
  },
  {
    key: 'inscrit-fidele',
    label: 'Fidèle',
    condition: "S'inscrire à 3 événements",
    group: 'parcours',
    counter: 'enrolments',
    threshold: 3,
  },
  {
    key: 'premiers-pas',
    label: 'Premiers Pas',
    condition: 'Terminer une activité',
    group: 'succes',
    counter: 'finishedActivities',
    threshold: 1,
  },
  {
    key: 'high-five',
    label: 'High Five',
    condition: 'Terminer 5 activités',
    group: 'succes',
    counter: 'finishedActivities',
    threshold: 5,
  },
  {
    key: 'dix-sur-dix',
    label: 'Dix sur Dix',
    condition: 'Terminer 10 activités',
    group: 'succes',
    counter: 'finishedActivities',
    threshold: 10,
  },
  {
    key: 'cyberpunk',
    label: 'CyberPunk',
    condition: 'Terminer une activité Cyber',
    group: 'succes',
    counter: 'finishedActivities',
    threshold: 1,
    domains: [WORKSHOP_DOMAIN.CYBERSECURITY],
  },
  {
    key: 'cerveau-bionique',
    label: 'Cerveau Bionique',
    condition: 'Terminer une activité IA',
    group: 'succes',
    counter: 'finishedActivities',
    threshold: 1,
    domains: [WORKSHOP_DOMAIN.AI_DATA],
  },
  {
    key: 'mecano',
    label: 'Mécano',
    condition: 'Terminer une activité Robotique',
    group: 'succes',
    counter: 'finishedActivities',
    threshold: 1,
    // The archived domain the robotics one replaced still counts.
    domains: [WORKSHOP_DOMAIN.ROBOTICS, WORKSHOP_DOMAIN.ELECTRONICS],
  },
  {
    key: 'hello-world',
    label: 'Hello World',
    condition: 'Terminer une activité Algorithmie',
    group: 'succes',
    counter: 'finishedActivities',
    threshold: 1,
    domains: [WORKSHOP_DOMAIN.ALGORITHMICS],
  },
  {
    key: 'insert-coin',
    label: 'Insert Coin',
    condition: 'Terminer une activité Game Dev',
    group: 'succes',
    counter: 'finishedActivities',
    threshold: 1,
    domains: [WORKSHOP_DOMAIN.GAME_DEV],
  },
  {
    key: 'champion',
    label: 'Champion',
    condition: 'Finir 1er·e au jeu du jour',
    group: 'succes',
    counter: 'dailyFirstPlaces',
    threshold: 1,
  },
  {
    key: 'mille-xp',
    label: 'Mille Pattes',
    condition: 'Gagner 1 000 XP',
    group: 'succes',
    counter: 'xp',
    threshold: 1000,
  },
  {
    key: 'coin-coin',
    label: 'Coin Coin',
    condition: "Répondre au questionnaire d'un événement avec ton canard",
    group: 'wtf',
    counter: 'questionnaires',
    threshold: 1,
  },
  {
    key: 'en-feu',
    label: 'En Feu',
    condition: 'Ouvrir Jump 5 jours d’affilée',
    group: 'wtf',
    counter: 'signInStreak',
    threshold: 5,
  },
  {
    key: 'inarretable',
    label: 'Inarrêtable',
    condition: 'Ouvrir Jump 10 jours d’affilée',
    group: 'wtf',
    counter: 'signInStreak',
    threshold: 10,
  },
  {
    key: 'legende',
    label: 'Légende',
    condition: 'Ouvrir Jump 30 jours d’affilée',
    group: 'wtf',
    counter: 'signInStreak',
    threshold: 30,
  },
  {
    key: 'pionnier',
    label: 'Pionnier',
    condition: 'Être là quand les badges sont arrivés',
    group: 'wtf',
    counter: 'xp',
    threshold: 1,
    retired: true,
  },
];

export const BADGE_KEYS = BADGES.map((badge) => badge.key);

/** Fills `{yy}`, `{yyyy}` and `{camp}` in a badge's text or in one of its lines. */
export type BadgeTextFill = (text: string) => string;

/**
 * Writes the badges, awards them to the generated talents at the anchor, then
 * retires the ones the catalogue says are retired. Returns the badges and the
 * awards written, and the fill their lines take, so a line names the camp its
 * badge names.
 */
export async function seedBadges(
  prisma: PrismaClient,
  clock: Clock,
): Promise<{ badges: number; awards: number; fill: BadgeTextFill }> {
  const year = clock.dateKey(clock.today).slice(0, 4);
  const nextCamp = await prisma.event.findFirst({
    where: {
      id: { startsWith: SEED_ID_PREFIX },
      categoryKey: EVENT_CATEGORY.CAMP,
      date: { gt: clock.today },
      publicName: { not: null },
    },
    orderBy: { date: 'asc' },
    select: { id: true, publicName: true },
  });
  const filled: BadgeTextFill = (text) =>
    text
      .replaceAll('{yyyy}', year)
      .replaceAll('{yy}', year.slice(2))
      .replaceAll('{camp}', nextCamp?.publicName ?? '');

  let badges = 0;
  for (const [index, badge] of BADGES.entries()) {
    const art = BADGE_ART[badge.key];
    if (art === undefined) {
      throw new Error(
        `Le badge « ${badge.key} » n'a pas de dessin dans badgeArt.ts.`,
      );
    }
    if (badge.nextCamp && !nextCamp) {
      throw new Error(
        `Le badge « ${badge.key} » vise le prochain camp, et la génération n'en a écrit aucun à venir.`,
      );
    }
    await prisma.badge_Definition.create({
      data: {
        key: badge.key,
        label: filled(badge.label),
        condition: filled(badge.condition),
        groupKey: badge.group,
        art: filled(art),
        counterKey: badge.counter,
        threshold: badge.threshold,
        periodFrom: badge.thisYear ? dateKeyToDbDate(`${year}-01-01`) : null,
        periodTo: badge.thisYear ? dateKeyToDbDate(`${year}-12-31`) : null,
        // A second apart, in the catalogue's order: the collection orders a
        // group's badges by creation, and the mockup's order is the order
        // they were written in.
        createdAt: new Date(clock.today.getTime() + index * 1000),
        updatedAt: clock.today,
        events: {
          create: badge.nextCamp && nextCamp ? [{ eventId: nextCamp.id }] : [],
        },
        categories: {
          create: (badge.categories ?? []).map((categoryKey) => ({
            categoryKey,
          })),
        },
        domains: {
          create: (badge.domains ?? []).map((domainKey) => ({ domainKey })),
        },
      },
    });
    badges += 1;
  }

  const talents = await prisma.talent.findMany({
    where: { id: { startsWith: SEED_ID_PREFIX } },
    select: { id: true },
  });
  const awards = await awardDueBadges(prisma, {
    now: clock.today,
    badgeKeys: BADGE_KEYS,
    talentIds: talents.map((talent) => talent.id),
  });

  // Every award is born owed its announcement, which is the state of a Jump
  // the day the announcement ships: nobody has been told of a badge yet
  // (#556). A talent who opened Jump on the anchor, after the awards, has been
  // told of theirs, by the writer the application marks through.
  const visitors = await prisma.talent.findMany({
    where: {
      id: { startsWith: SEED_ID_PREFIX },
      lastActiveAt: { gte: clock.today },
    },
    select: { id: true, badges: { select: { badgeKey: true } } },
  });
  for (const visitor of visitors) {
    await markBadgeAwardsSeen(
      prisma,
      visitor.id,
      visitor.badges.map((award) => award.badgeKey),
      clock.today,
    );
  }

  await prisma.badge_Definition.updateMany({
    where: { key: { in: BADGES.filter((b) => b.retired).map((b) => b.key) } },
    data: { archivedAt: clock.today },
  });
  return { badges, awards, fill: filled };
}
