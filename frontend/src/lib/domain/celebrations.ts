/**
 * What the duck's stage plays (#540), worked out from what the talent earned:
 * each amount, the level bar it fills, and the level it reaches.
 *
 * An amount fills the bar of its level, so the bar is never shown alone: a bar
 * filling with nothing pouring into it read as a page loading. When an amount
 * takes the talent past a level, its bar fills to the end and the new level is
 * revealed from it, one gesture rather than an amount and then a level played
 * as two scenes. A level reached by XP that is not celebrated (an admin's
 * grant, a reward with no moment of its own) is revealed alone, with no bar.
 *
 * Badges earned and not yet announced are one more scene, after the amounts
 * and the level (#556): one scene whatever their number, so several badges
 * earned at once never become a queue of scenes.
 *
 * Each celebration carries what tells it from another (`key`) and the mark
 * that records it played (`ack`), so a page acknowledges exactly what it
 * plays, and a second reward of the same kind is never taken for the first.
 *
 * Pure, so the server stages what a page load finds owed
 * (`loadPendingCelebrations`) and the play page stages the win it has just
 * witnessed with the same rules.
 */
import {
  JUMP_LEVELS,
  computeLevel,
  levelProgress,
  levelReachedSince,
  xpRangeForLevel,
  type JumpLevel,
  type LevelTone,
} from './xp';
import type { CollectedBadge, OwedBadge } from './badges';
import type { CelebrationAck } from '#lib/validation/celebrations.ts';

/** The moments an amount of XP is celebrated at, each with its own line. */
export type XpMoment =
  'arrivalXp' | 'earlyArrivalXp' | 'activityXp' | 'rankXp' | 'dailyGameXp';

/** An amount earned and not yet celebrated. */
export type XpGain = {
  moment: XpMoment;
  xp: number;
  /** The early-arrival bonus within `xp`, for `earlyArrivalXp` only. */
  bonus?: number;
  /** What tells this amount from another of its moment (`xpGains`). */
  key: string;
  /** The mark that records it played. */
  ack: CelebrationAck;
};

/**
 * Each source's amount, with its identity and its mark. The one place they
 * are built, for the server's loader and the play page alike.
 */
export const xpGains = {
  /** The arrival's XP, marked by the one-shot cookie its load consumed. */
  arrival(xp: number, bonus: number): XpGain {
    return bonus > 0
      ? { moment: 'earlyArrivalXp', xp, bonus, key: 'arrival', ack: {} }
      : { moment: 'arrivalXp', xp, key: 'arrival', ack: {} };
  },
  /** Activity XP, up to the amount each activity has granted. */
  activity(
    xp: number,
    upTo: NonNullable<CelebrationAck['workshopUpTo']>,
  ): XpGain {
    const amounts = upTo
      .map(({ activityId, amount }) => `${activityId}=${amount}`)
      .sort();
    return {
      moment: 'activityXp',
      xp,
      key: `activity:${amounts.join(',')}`,
      ack: { workshopUpTo: upTo },
    };
  },
  /** A challenge won, by the publication its attempt belongs to. */
  daily(publicationId: string, xp: number): XpGain {
    return {
      moment: 'dailyGameXp',
      xp,
      key: `daily:${publicationId}`,
      ack: { daily: publicationId },
    };
  },
  /** A challenge's rank bonus, by the publication its attempt belongs to. */
  rank(publicationId: string, xp: number): XpGain {
    return {
      moment: 'rankXp',
      xp,
      key: `rank:${publicationId}`,
      ack: { rank: publicationId },
    };
  },
};

/** What tells a level's reveal from another, whatever reveals it. */
export function levelKey(level: JumpLevel): string {
  return `level:${level}`;
}

/** The stretch of a level's bar an amount fills, from 0 to 1. */
export type LevelBar = {
  level: JumpLevel;
  next: JumpLevel;
  from: number;
  to: number;
};

/** A level reached, revealed with its badge. */
export type ReachedLevel = { level: JumpLevel; tone: LevelTone };

export type XpCelebration = XpGain & {
  kind: 'xp';
  /** Null at the top level, where there is no further level to fill towards. */
  bar: LevelBar | null;
  /** The level this amount takes the talent to, revealed as its bar overflows. */
  reached: ReachedLevel | null;
};

/** A level reached by XP that has no celebration of its own. */
export type LevelCelebration = {
  kind: 'level';
  key: string;
  ack: CelebrationAck;
} & ReachedLevel;

/**
 * Badges the talent earned and has not been told of, revealed together, in
 * the collection's order. Only badges that reward an effort: one that rewards
 * a visit is never played on the stage (`BadgeReward`).
 */
export type BadgeCelebration = {
  kind: 'badges';
  badges: CollectedBadge[];
  key: string;
  ack: CelebrationAck;
};

export type Celebration = XpCelebration | LevelCelebration | BadgeCelebration;

/**
 * Badges the talent earned by coming to Jump, and has not been told of. Not a
 * celebration, and so no member of `Celebration`: a visit is never celebrated
 * as an effort, so the duck says these in the header's bubble, in his turn,
 * and the stage never plays them. One telling whatever their number, as their
 * scene is one for the others.
 */
export type BadgeNotice = {
  kind: 'badgeNotice';
  badges: CollectedBadge[];
  key: string;
  ack: CelebrationAck;
};

/**
 * What a page finds the duck owes the talent: what his stage plays, and what
 * he only says.
 */
export type Owed = Celebration | BadgeNotice;

/** What tells a badge's announcement from another's, whatever it is told in. */
export function badgeKeyOf(badge: Pick<CollectedBadge, 'key'>): string {
  return `badge:${badge.key}`;
}

/**
 * The one scene `badges` are announced in, marked by their keys, or null when
 * there is none to announce.
 */
export function badgeCelebration(
  badges: readonly CollectedBadge[],
): BadgeCelebration | null {
  if (badges.length === 0) return null;
  const keys = badges.map((badge) => badge.key);
  return {
    kind: 'badges',
    badges: [...badges],
    key: `badges:${[...keys].sort().join(',')}`,
    ack: { badges: keys },
  };
}

/**
 * The one telling of `badges` in the duck's bubble, marked by their keys, or
 * null when there is none to tell.
 */
export function badgeNotice(
  badges: readonly CollectedBadge[],
): BadgeNotice | null {
  if (badges.length === 0) return null;
  const keys = badges.map((badge) => badge.key);
  return {
    kind: 'badgeNotice',
    badges: [...badges],
    key: `badgeNotice:${[...keys].sort().join(',')}`,
    ack: { badges: keys },
  };
}

/**
 * How the badges a talent is owed are told, by what each rewards: one scene
 * for those an effort earned, then one telling for those a visit did.
 */
export function owedBadgeItems(owed: readonly OwedBadge[]): Owed[] {
  const of = (rewards: OwedBadge['rewards']) =>
    owed.filter((item) => item.rewards === rewards).map((item) => item.badge);
  const scene = badgeCelebration(of('effort'));
  const notice = badgeNotice(of('visit'));
  return [...(scene ? [scene] : []), ...(notice ? [notice] : [])];
}

/**
 * `item` with only the badges `keep` holds, or null when none is left: what a
 * page plays of badges it has already taken some of.
 */
export function keepingBadges<Item extends BadgeCelebration | BadgeNotice>(
  item: Item,
  keep: (badge: CollectedBadge) => boolean,
): Item | null {
  const badges = item.badges.filter(keep);
  const kept =
    item.kind === 'badges' ? badgeCelebration(badges) : badgeNotice(badges);
  return kept as Item | null;
}

/**
 * The celebrations of `gains`, played in their order, for a talent now at
 * `xp` whose level was last celebrated at `levelCelebratedXp`.
 *
 * The amounts are taken as the last XP earned, so their stretches of bar are
 * counted back from `xp`: the bar shows where the talent stands, whatever else
 * moved the total. The level reached (`levelReachedSince`) is revealed by the
 * amount whose stretch crosses into it, else alone after them, and whichever
 * reveals it carries its mark: the total it was celebrated at (`levelUpTo`).
 */
export function stageCelebrations(
  gains: readonly XpGain[],
  { xp, levelCelebratedXp }: { xp: number; levelCelebratedXp: number },
): Celebration[] {
  const reached = levelReachedSince(levelCelebratedXp, xp);
  // The level reached is the one `xp` stands in.
  const tone = levelProgress(xp).tone;
  const spans: { before: number; after: number }[] = [];
  let after = xp;
  for (let i = gains.length - 1; i >= 0; i--) {
    const before = Math.max(0, after - gains[i].xp);
    spans[i] = { before, after };
    after = before;
  }
  const rank = (total: number) => JUMP_LEVELS.indexOf(computeLevel(total));
  const revealing = reached
    ? spans.findIndex(
        ({ before, after }) =>
          rank(before) < JUMP_LEVELS.indexOf(reached) &&
          rank(after) >= JUMP_LEVELS.indexOf(reached),
      )
    : -1;

  const items: Celebration[] = gains.map((gain, i) => {
    if (i !== revealing || reached === null) {
      return {
        kind: 'xp',
        ...gain,
        bar: barWithin(spans[i].before, spans[i].after),
        reached: null,
      };
    }
    return {
      kind: 'xp',
      ...gain,
      ack: { ...gain.ack, levelUpTo: xp },
      bar: barInto(reached, spans[i].before),
      reached: { level: reached, tone },
    };
  });
  if (reached && revealing === -1) {
    items.push({
      kind: 'level',
      level: reached,
      tone,
      key: levelKey(reached),
      ack: { levelUpTo: xp },
    });
  }
  return items;
}

/**
 * The marks of `items` as one acknowledgement: what a page sends once it has
 * queued them, so it marks what it plays and nothing it left out.
 */
export function ackOf(items: readonly Owed[]): CelebrationAck {
  const ack: CelebrationAck = {};
  for (const { ack: mark } of items) {
    if (mark.workshopUpTo) {
      ack.workshopUpTo = [...(ack.workshopUpTo ?? []), ...mark.workshopUpTo];
    }
    if (mark.badges) ack.badges = [...(ack.badges ?? []), ...mark.badges];
    if (mark.daily) ack.daily = mark.daily;
    if (mark.rank) ack.rank = mark.rank;
    if (mark.levelUpTo !== undefined) {
      ack.levelUpTo = Math.max(ack.levelUpTo ?? 0, mark.levelUpTo);
    }
  }
  return ack;
}

/**
 * The bar of the level an amount ends in, filled from where it started: from
 * the start of the level when the amount came from below it.
 */
function barWithin(before: number, after: number): LevelBar | null {
  const now = levelProgress(after);
  if (!now.next) return null;
  return {
    level: now.level,
    next: now.next.level,
    from: before >= now.min ? levelProgress(before).ratio : 0,
    to: now.ratio,
  };
}

/** The bar of the level just under `reached`, filled to its end. */
function barInto(reached: JumpLevel, before: number): LevelBar {
  const left = JUMP_LEVELS[JUMP_LEVELS.indexOf(reached) - 1];
  const { min } = xpRangeForLevel(left);
  const end = xpRangeForLevel(reached).min;
  return {
    level: left,
    next: reached,
    from: before >= min ? (before - min) / (end - min) : 0,
    to: 1,
  };
}
