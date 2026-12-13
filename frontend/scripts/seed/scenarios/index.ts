/**
 * The scenario list, in run order.
 *
 * Order is a dependency, not a preference: `platform` builds the campuses,
 * schools and staff everything else attaches to, and `operations` reads rows the
 * event scenarios created. Adding a scenario means adding it here, which is also
 * how the manifest learns about it.
 */

import { platform } from './platform';
import { stage } from './stage';
import { club } from './club';
import { longTail } from './longTail';
import { campusHome } from './campusHome';
import { edgeTalents } from './edgeTalents';
import { minigames } from './minigames';
import { careers } from './careers';
import { sfStatuses } from './sfStatuses';
import { operations } from './operations';
import { activityWalks } from './activityWalks';
import { levels } from './levels';
import { homeHero } from './homeHero';
import { mascot } from './mascot';
import { selfGuided } from './selfGuided';
import type { Scenario } from './types';

export const SCENARIOS: readonly Scenario[] = [
  platform,
  stage,
  club,
  longTail,
  // After the events, so its persona's session can sit beside the drawn ones.
  campusHome,
  edgeTalents,
  // After every cohort, because it draws its players from the whole talent
  // population: run earlier, and the 12.4% who play would all come from
  // whichever campaign happened to have been built by then.
  minigames,
  // After `minijeux`, and that is a dependency. A rank is computed from the
  // field (`World.rankMinigameFields`), so placing a WIN means placing a better
  // result than the rest of the field - which has to exist first.
  careers,
  // Between these two on purpose: the status draw is consumed in enrol order,
  // so inserting here leaves every existing enrolment at the position it had.
  sfStatuses,
  operations,
  // After every cohort and its Salesforce statuses: an activity is put in
  // front of the enrolments the dev space shows. It draws from its own stream,
  // so it moves nothing before or after it.
  activityWalks,
  levels,
  // Last, for the reason `niveaux` gives: it places a talent in each state of
  // the home's hero, and the draws it takes move nothing before it.
  homeHero,
  // After every other one, for the same reason: the talents it places draw
  // names, and those draws move nothing before it.
  mascot,
  // Last, for the same reason again: the two talents it places draw names.
  selfGuided,
];

export type { Scenario };
