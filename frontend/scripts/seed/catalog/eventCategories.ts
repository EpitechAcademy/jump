/**
 * The event categories, as the 2027 mockup draws them and in its exact colours:
 * Coding Club in blue, Back to Epitech in green, the stages in pink, Camp in
 * orange. These are the mockup's, not a measurement, and PROFILE.md has no
 * share per category to apply: which event carries which is placed by the
 * scenario that knows what kind of event it built, never drawn.
 *
 * One category per format, at the grain a badge counts and the key-event star
 * marks, where the mockup draws one Stage: its badges tell the stage de
 * seconde from the stage de troisième (« Finisher 2nde », « Finisher 3e »), and
 * a rule counts every event its category holds. One Stage for both levels gave
 * the troisième the seconde's badge and its star (`badges.md`). The troisième
 * takes the seconde's ink, the same hue darker, so the calendar still reads
 * both as stages.
 *
 * One more, archived, because « archived and still carried » is the state the
 * archive rule exists for: the open days keep the category the team retired.
 * Its colour is the palest one a team could pick, which is the swatch whose
 * border has to do the work on a white card.
 *
 * Keyed on their natural key, which is the identity the API names, so a seeded
 * key is one `write_event_category` could have written (no `sd_` prefix, which
 * its pattern refuses). That makes them a create-only catalogue like the
 * feedback forms: a full generation takes them back by key (`wipe`), and
 * `--catalog-only` never writes them, since a populated database's categories
 * are the team's.
 */

import type { PrismaClient } from '@prisma/client';
import { campLabel } from './events';

export const EVENT_CATEGORY = {
  CODING_CLUB: 'coding-club',
  BACK_TO_EPITECH: 'back-to-epitech',
  STAGE_SECONDE: 'stage-seconde',
  STAGE_TROISIEME: 'stage-troisieme',
  CAMP: 'camp',
  OPEN_DAY: 'portes-ouvertes',
} as const;

type EventCategorySpec = {
  readonly key: string;
  readonly label: string;
  /** `#rrggbb`, lowercase as the write stores it. */
  readonly color: string;
  /** The stage de seconde is the one key event the mockup stars. */
  readonly keyEvent: boolean;
  readonly archived: boolean;
};

export const EVENT_CATEGORIES: readonly EventCategorySpec[] = [
  {
    key: EVENT_CATEGORY.CODING_CLUB,
    label: 'Coding Club',
    color: '#013afb',
    keyEvent: false,
    archived: false,
  },
  {
    key: EVENT_CATEGORY.BACK_TO_EPITECH,
    label: 'Back to Epitech',
    color: '#00ff97',
    keyEvent: false,
    archived: false,
  },
  {
    key: EVENT_CATEGORY.STAGE_SECONDE,
    label: 'Stage de seconde',
    color: '#ff1ef7',
    keyEvent: true,
    archived: false,
  },
  {
    key: EVENT_CATEGORY.STAGE_TROISIEME,
    label: 'Stage de troisième',
    color: '#9b0b93',
    keyEvent: false,
    archived: false,
  },
  {
    key: EVENT_CATEGORY.CAMP,
    label: 'Camp',
    color: '#ff5f3a',
    keyEvent: false,
    archived: false,
  },
  {
    key: EVENT_CATEGORY.OPEN_DAY,
    label: 'Portes ouvertes',
    color: '#f6f7fb',
    keyEvent: false,
    archived: true,
  },
];

export const EVENT_CATEGORY_KEYS = EVENT_CATEGORIES.map((c) => c.key);

/**
 * The category of a Coding Club session, read off its date the way its name
 * is (`campLabel`): a session in a holiday week is a camp, the rentrée one is
 * Back to Epitech, and every other one is a club.
 */
export function clubCategoryOf(firstDay: Date): string {
  const camp = campLabel(firstDay);
  if (camp === null) return EVENT_CATEGORY.CODING_CLUB;
  return camp === 'Back to Epitech'
    ? EVENT_CATEGORY.BACK_TO_EPITECH
    : EVENT_CATEGORY.CAMP;
}

/** Create-only: a key already present is left exactly as it stands. */
export async function seedEventCategories(
  prisma: PrismaClient,
  anchor: Date,
): Promise<number> {
  const { count } = await prisma.eventConfig_Category.createMany({
    data: EVENT_CATEGORIES.map((category) => ({
      key: category.key,
      label: category.label,
      color: category.color,
      keyEvent: category.keyEvent,
      archivedAt: category.archived ? anchor : null,
      createdAt: anchor,
      updatedAt: anchor,
    })),
    skipDuplicates: true,
  });
  return count;
}
