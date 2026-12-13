/**
 * The catalogue of curated admin operations. One list, three consumers:
 *
 *   - the HTTP endpoints under `src/routes/api/admin/` (thin wrappers),
 *   - the MCP tools on `POST /api/mcp` (same names, same params, same answers),
 *   - the `operation` value written to `AdminApi_Call` for every call.
 *
 * Curated named operations only: there is no generic query surface here, and no
 * parameter flexible enough to reconstruct row-level data. Adding a question to
 * the API means adding an entry to this list, which is the point (the lesson from
 * the Salesforce MCP: a generic access path gets used generically).
 *
 * Each entry carries ONE strict schema, built here and used by both consumers, so
 * an unknown parameter is refused identically over HTTP and over MCP. It used to
 * be a raw Zod shape that HTTP wrapped in `.strict()` itself, which left the MCP
 * side on the SDK's default object mode: unknown keys were silently stripped, so
 * a misspelled `campusID` returned platform-wide figures over MCP and a 400 over
 * HTTP. One schema, one behaviour.
 *
 * Values are checked as well as shapes: `resolveScope` refuses a campus, event or
 * school year that does not exist instead of answering zero (see `scope.ts`).
 *
 * Two axes cut across this one list, and neither is a second catalogue:
 *
 *   - `kind` tells a read from a write. It decides the HTTP verb, whether a
 *     token needs `writeEnabled`, and whether the answer lands on the audit row
 *     as a before/after.
 *   - `leadership` grants an entry to tier-2 tokens (national leadership). The
 *     default is core-team-only, so the leadership surface only ever grows by an
 *     explicit opt-in here. What qualifies: a figure or a ranking, plus the
 *     verbatim student testimonials, which were collected to be quoted and whose
 *     first reader is precisely this tier. What does not: operational internals
 *     (queues, sync errors, this API's own log), configuration state, and any
 *     free text somebody wrote ABOUT a student.
 *
 *     Ids are judged by what they are, not by being ids. Never one that
 *     identifies a person, and never one only a write could spend; an event id is
 *     a périmètre key many of these reads accept, so withholding it would leave
 *     them with a parameter this tier cannot obtain. Which operation hands out
 *     which id is declared in `handles.ts` and checked per tier, rather than
 *     counted by hand here: the count this sentence used to carry had drifted to
 *     less than half the real one. A leadership answer
 *     additionally carries `fraicheur` (see `defineOperation`), because its reader
 *     cannot go and check whether the sync is alive.
 *
 * Both are enforced in `guard.ts`, and mirrored in `mcpServer.ts` by simply not
 * registering the tool. The guard is the fence; the filtered tool list is what
 * stops a model walking into it.
 *
 * Descriptions and param docs are in ENGLISH, and carry no definitions.
 *
 * They are prompt text: nobody reads them, a model does, to pick a tool. What a
 * figure MEANS is not their job either, because it already travels with the
 * figure (`metrics.ts`) in French, ready to be quoted. Spelling the counting rule
 * out here as well put the same sentence in two places, free to drift, and made
 * the model choose between two wordings of one truth. So: English says what the
 * tool answers and how it is scoped, French says what the numbers mean, and the
 * standing "quote, never recompute" instruction is declared once on the server
 * (`mcpServer.ts`) rather than restated in every entry.
 */

import { z } from 'zod';
import type { AdminApi_TokenTier } from '@prisma/client';
import {
  EVENT_MODULES,
  EVENT_MODULE_KEYS,
  type EventModuleKey,
} from '#lib/domain/eventModules.ts';
import { isCalendarDay, isWallClock } from '#lib/domain/planningTime.ts';
import {
  EVENT_CATEGORY_COLOR_PATTERN,
  EVENT_CATEGORY_KEY_MAX,
  EVENT_CATEGORY_LABEL_MAX,
} from '#lib/domain/eventCategory.ts';
import { CATALOGUE_KEY_PATTERN } from '#lib/domain/catalogueKey.ts';
import {
  BADGE_ART_FONTS,
  BADGE_ART_MAX,
  BADGE_ART_SIZE,
  BADGE_CONDITION_MAX,
  BADGE_GROUP_KEYS,
  BADGE_KEY_MAX,
  BADGE_LABEL_MAX,
} from '#lib/domain/badges.ts';
import {
  NOTIONS_MAX,
  NOTION_LABEL_MAX,
  WORKSHOP_DOMAIN_KEY_MAX,
  WORKSHOP_DOMAIN_LABEL_MAX,
  WORKSHOP_LEVELS,
} from '#lib/domain/workshopCatalogue.ts';
import { SUPERVISOR_CODE_MAX } from '#lib/domain/workshops.ts';
import {
  HERO_BUTTON_MAX,
  HERO_TEXT_MAX,
  HERO_TITLE_MAX,
} from '#lib/domain/eventHero.ts';
import {
  SYNC_CADENCE_MAX_MINUTES,
  SYNC_CADENCE_MIN_MINUTES,
  SYNC_WORKER_TICK_MINUTES,
} from '#lib/domain/syncSchedule.ts';
import {
  TALENT_HOME_NOTE_MAX,
  TALENT_HOME_NOTE_MAX_IMAGES,
} from '#lib/domain/talentHome.ts';
import { resolveScope, UnknownScopeError } from './scope';
import { handleDescribe, handleProvenanceFr } from './handles';
import type { WriteOutcome } from './plan';
import { getOnboardingFunnel } from '#lib/server/services/adminStats/onboardingFunnel.ts';
import {
  getEventsConfigList,
  getEventsDirectory,
  EVENTS_LIST_LIMIT,
  EVENTS_LIST_STATES,
} from '#lib/server/services/adminStats/eventsList.ts';
import {
  getSyncHealth,
  getSyncRuns,
  getSyncSources,
  SYNC_RUNS_LIMIT,
} from '#lib/server/services/adminStats/syncHealth.ts';
import { getDataFreshness } from '#lib/server/services/adminStats/dataFreshness.ts';
import { getScopeVocabulary } from '#lib/server/services/adminStats/scopeVocabulary.ts';
import { getCampusComparison } from '#lib/server/services/adminStats/campusComparison.ts';
import {
  getSchoolChurn,
  CHURN_SCHOOLS_LIMIT,
} from '#lib/server/services/adminStats/schoolChurn.ts';
import {
  getApiUsage,
  API_USAGE_DEFAULT_DAYS,
  API_USAGE_MAX_DAYS,
  type ApiUsage,
} from '#lib/server/services/adminStats/apiUsage.ts';
import { getCohortProfile } from '#lib/server/services/adminStats/cohortProfile.ts';
import {
  getSchoolsReach,
  SCHOOLS_TOP_N,
} from '#lib/server/services/adminStats/schoolsReach.ts';
import {
  getInterestsBreakdown,
  INTERESTS_TOP_N,
} from '#lib/server/services/adminStats/interestsBreakdown.ts';
import { getTalentRetention } from '#lib/server/services/adminStats/talentRetention.ts';
import { getClosingInsights } from '#lib/server/services/adminStats/closingInsights.ts';
import {
  getClosingQuestion,
  CLOSING_QUESTION_GROUPS_LIMIT,
} from '#lib/server/services/adminStats/closingQuestion.ts';
import {
  getClosingQuestions,
  getClosingTemplates,
} from '#lib/server/services/adminStats/closingConfiguration.ts';
import {
  getClosingTestimonials,
  TESTIMONIALS_DEFAULT_LIMIT,
  TESTIMONIALS_MAX_LIMIT,
} from '#lib/server/services/adminStats/closingTestimonials.ts';
import {
  getFeedbackResults,
  FEEDBACK_FORMS_LIMIT,
} from '#lib/server/services/adminStats/feedbackResults.ts';
import {
  getFeedbackQuestion,
  FEEDBACK_QUESTION_GROUPS_LIMIT,
} from '#lib/server/services/adminStats/feedbackQuestion.ts';
import {
  getOnboardingVelocity,
  VELOCITY_DEFAULT_DAYS,
  VELOCITY_MAX_DAYS,
} from '#lib/server/services/adminStats/onboardingVelocity.ts';
import { getComplianceStatus } from '#lib/server/services/adminStats/complianceStatus.ts';
import { getEngagement } from '#lib/server/services/adminStats/engagement.ts';
import {
  getDiplomaTemplates,
  getEventDetail,
  getCampusOverview,
  getFeedbackForms,
  getEventTemplates,
  getEventCategories,
  getEmailActions,
  getInterests,
  getMascotLines,
  getBadges,
  getWorkshops,
  getTalentHomeContent,
} from '#lib/server/services/adminStats/configuration.ts';
import { getDiplomaTemplatePreview } from '#lib/server/diplomaTemplates.ts';
import { getBadgeStickerPreview } from '#lib/server/services/badgeStickerPreview.ts';
import { getSchoolYearReview } from '#lib/server/services/adminStats/schoolYearReview.ts';
import { getAdminDigestRecipients } from '#lib/server/services/adminStats/adminDigestRecipients.ts';
import { writeDiplomaTemplate } from './writes/diplomas';
import { writeWorkshop, writeWorkshopInstance } from './writes/workshops';
import { writeWorkshopDomain } from './writes/workshopDomains';
import {
  writeTalentHomeHighlight,
  writeTalentHomeNote,
} from './writes/talentHome';
import { writeEventConfig, writeEventTemplate } from './writes/events';
import { writeEventCategory } from './writes/eventCategories';
import { writeBadge } from './writes/badges';
import { writeEmailAction } from './writes/emailActions';
import { writeInterest } from './writes/interests';
import { writeMascotLine } from './writes/mascot';
import { writeCampus } from './writes/campuses';
import { EMAIL_ACTION_KEYS } from '#lib/domain/emailActions.ts';
import { INTEREST_KINDS } from '#lib/domain/interests.ts';
import { FEEDBACK_ASKED_DAYS } from '#lib/domain/feedback.ts';
import { MASCOT_LINE_MAX, MASCOT_MOMENT_KEYS } from '#lib/domain/mascot.ts';
import {
  retryPdfJob,
  resolveSchools,
  resetClosingById,
  SCHOOL_RESOLVE_LIMIT,
} from './writes/ops';
import {
  releasePruneHold,
  requestSync,
  writeSyncCadence,
  writeSyncMemberStatus,
  writeSyncSource,
} from './writes/sync';
import { writeClosingQuestion, writeClosingTemplate } from './writes/closings';
import { writeAdminDigestRecipient } from './writes/adminDigest';
import { writeFeedbackForm, copyFeedbackForm } from './writes/feedbackForms';
import {
  formFields,
  optionFields,
  questionFields,
  sectionFields,
  withQuestionRules,
} from '#lib/validation/feedbackForms.ts';
import { bulkEventConfig, BULK_EVENTS_LIMIT } from './writes/bulk';
import {
  getEmargementCoverage,
  EMARGEMENT_EVENTS_LIMIT,
} from '#lib/server/services/adminStats/emargementCoverage.ts';
import {
  getPdfJobsHealth,
  getAccountDeletionQueue,
  getSfConflictsSummary,
  getBroadcastDeliveries,
  PDF_JOBS_LIMIT,
  BROADCASTS_LIMIT,
  BROADCASTS_DEFAULT_DAYS,
  BROADCASTS_MAX_DAYS,
} from '#lib/server/services/adminStats/opsQueues.ts';
import {
  getFeatureUsage,
  getFeatureAdoptionGaps,
  getCampusFeatureCoverage,
} from '#lib/server/services/adminStats/featureUsage.ts';
import { getStaffActivity } from '#lib/server/services/adminStats/staffActivity.ts';
import {
  USAGE_FEATURE_KEYS,
  USAGE_RAW_RETENTION_MONTHS,
} from '#lib/domain/usage.ts';

// When a change to the sync's steering is picked up. Built from the tick Jump
// mirrors, so the four sync tools cannot each quote their own figure, as they
// all did with "within fifteen minutes".
const NEXT_WORKER_WAKE_UP = `the worker's next wake-up, within ${SYNC_WORKER_TICK_MINUTES} min`;

// One format check, two arities. The operations that compare or rank across
// campuses require a year rather than defaulting to all of them, so the required
// form is not an inlined copy of the regex.
const requiredSchoolYear = z
  .string()
  .regex(/^\d{4}-\d{4}$/, 'School year must be formatted as 2026-2027.');

const schoolYear = requiredSchoolYear
  .optional()
  .describe('School year, e.g. "2026-2027". Omit for every year.');

// A name, not an id: it is what the answers print, so it is what can be asked
// back. See `scope.ts` for why this replaced `campusId`.
const campus = z
  .string()
  .min(1)
  .optional()
  .describe(
    'Campus name as it appears in the answers, e.g. "Lille". Omit for every campus.',
  );

// The lifecycle axis, kept apart from the configuration one: an event is upcoming,
// ongoing or past by the calendar, and configured or not by what an admin did.
/**
 * The window, in days. Closed rather than free so a caller cannot ask for a span
 * the raw rows no longer cover without being told which store answered; the
 * answer's `source` field says which one did.
 */
const usageDays = z
  .enum(['7', '30', '90', '365'])
  .optional()
  .describe(
    `Window in days. Beyond ${USAGE_RAW_RETENTION_MONTHS} months the answer comes from the monthly rollup, which knows only whole months: the window is then rounded outward to the months it touches, and the answer's "source" says so. Omit for 30.`,
  );

const usageAudience = z
  .enum(['staff', 'talent'])
  .optional()
  .describe(
    'Restrict to features used by the team, or by talents. Omit for both.',
  );

const usageSpace = z
  .enum(['dev', 'admin', 'talent'])
  .optional()
  .describe('Restrict to one workspace. Omit for all of them.');

const usageFeature = z
  .string()
  .min(1)
  .optional()
  .describe(`${handleDescribe('usageFeatureKey')} Omit for every feature.`);

const eventStatus = z
  .enum(['upcoming', 'ongoing', 'past'])
  .optional()
  .describe(
    'Keep only events at this point of their life: upcoming, ongoing or past. Omit for every event.',
  );

/**
 * "What is new since then", taken by the reads whose figures move from week to
 * week (`adminStats/since.ts`). An instant rather than a day, because the
 * instant the weekly digest compares against is the moment the previous one
 * read its figures, and asking with that exact value is how a chat reads the
 * numbers the inbox printed.
 */
const since = z.iso
  .datetime({ offset: true })
  .optional()
  .describe(
    'ISO 8601 instant with offset. Adds the "…Since" figures, counted after it. config_admin_digest lastSend.newSince is the one the last weekly digest used.',
  );

const sinceFilter = (value: string | undefined) => ({
  since: value === undefined ? undefined : new Date(value),
});

// Generated from `handles.ts`, which names the sources that return every event
// for each tier. This describe used to name one operation that by construction
// excludes anything already visible, which left the parameter unusable for the
// commonest state an event can be in - and unusable outright for a leadership
// token, whose only source returned past events.
const eventId = z
  .string()
  .min(1)
  .optional()
  .describe(`${handleDescribe('eventId')} Omit for every event.`);

/**
 * Which tier the caller belongs to, mirrored from the token
 * (`AdminApi_Token.tier`). An admin browser session is always `core`.
 */
export type AdminApiTier = AdminApi_TokenTier;

/**
 * What an operation is told about its caller.
 *
 * `tier` is the tier of the credential that called.
 * `actorUserId` is the `bauth_user.id` behind the call - the token's owner, or
 * the signed-in admin - which the writes that record accountability elsewhere
 * need: a closing reset stamps its own audit row with a staff profile, and
 * that profile has to be a real person, not "the API".
 */
export type OperationContext = {
  tier: AdminApiTier;
  actorUserId: string;
  /**
   * Origin of the request being answered, for an answer that has to link back to
   * this instance (the certificate preview does).
   *
   * From the request, never from `env.ORIGIN`: a self-referencing link built from
   * config points wherever config says regardless of which instance replied. Two
   * dev servers on two ports is enough to break it, and it broke exactly that way
   * once, handing out :5173 links from the instance on :3030.
   */
  origin: string;
};

/**
 * One catalogue entry, with its params type-erased at the boundary.
 *
 * `defineOperation` / `defineWrite` keep each entry strongly typed while it is
 * authored (`run`'s argument is inferred from that entry's own `shape`), then
 * return this uniform shape so all consumers can walk the catalogue without
 * casting at every call site. The single erasure lives inside those helpers,
 * next to the strict schema that makes it safe.
 */
export type AdminApiOperation = {
  /** English, model-facing: what it answers and how it is scoped. */
  description: string;
  /** Strict object schema: an unknown param is a refusal, in every consumer. */
  schema: z.ZodObject;
  /** Reads answer a question; writes change a row and record what they changed. */
  kind: 'read' | 'write';
  /**
   * Also callable by a leadership (tier 2) token.
   *
   * An opt-in flag rather than a level number, so `core ⊇ leadership` holds by
   * construction: adding an operation never widens what leadership can reach,
   * it has to be granted here, one entry at a time. `defineWrite` does not
   * accept it at all, which is how "tier 2 is read-only" stops being a rule
   * somebody has to remember.
   */
  leadership: boolean;
  /**
   * The answer carries text typed outside the staff, by a talent or a parent,
   * returned verbatim: a closing testimonial, or a school's name as a talent
   * typed it when the annuaire did not know the UAI (`resolveSchoolByUai`). Such a read is never served to
   * a credential that can write: in one MCP session, a sentence written as an
   * instruction would otherwise sit next to the write tools it could ask a
   * model to call, with only prose telling the model not to (security audit
   * run-1). An admin reads it with a read-only or leadership token.
   */
  untrustedText: boolean;
  /** Bulk: a dry run first, then an apply echoing that plan's digest. */
  twoStep: boolean;
  /** What a write does to the world, as `defineWrite` requires it; null for a read. */
  effect: WriteEffect | null;
  run: (
    params: Record<string, unknown>,
    ctx: OperationContext,
  ) => Promise<unknown>;
};

/**
 * What a write does beyond changing a row, declared by its author rather than
 * guessed from its name: the five `ops_*` writes, a hard delete among them, are
 * the proof that a prefix says nothing about an effect.
 *
 * Each transport reads it in its own terms (MCP turns it into tool annotations),
 * and the model reads the part it needs in the description `defineWrite`
 * composes from it, since a client does not hand annotations to the model.
 */
export type WriteEffect = {
  /**
   * A second identical call has no further effect: it lands on the same state,
   * or it is refused. A model retries on timeout, so this is what it needs to
   * know before it does. Irreversibility is a different fact: a hard delete
   * whose retry is refused is safe to repeat, and says it cannot be undone in
   * its own description.
   */
  repeatSafe: boolean;
  /** It may overwrite or delete what exists; false only for a purely additive write. */
  destructive: boolean;
  /** The call itself reaches outside Jump: a caller-given address it downloads, a public directory it queries. */
  openWorld: boolean;
};

/**
 * A feature key the catalogue does not know is a refusal, not an empty answer.
 *
 * Same rule as an unknown campus in `scope.ts`, and it matters more here: the
 * honest answer for a real feature nobody used is a zero, so a typo returning a
 * zero would be indistinguishable from the finding this whole operation exists
 * to produce.
 */
function assertUsageFeature(value: string | undefined) {
  if (value === undefined) return undefined;
  const known = USAGE_FEATURE_KEYS.find((key) => key === value);
  if (!known) {
    throw new UnknownScopeError(
      `Fonctionnalité « ${value} » inconnue. ${handleProvenanceFr('usageFeatureKey')}`,
    );
  }
  return known;
}

function defineOperation<Shape extends z.ZodRawShape>(op: {
  description: string;
  /** Params as a raw Zod shape; the strict schema is derived from it. */
  shape: Shape;
  /** Grant this read to leadership tokens too. Absent = core team only. */
  leadership?: true;
  /** Returns text an admin did not write, verbatim (see the field). */
  untrustedText?: true;
  run: (
    params: z.output<z.ZodObject<Shape>>,
    ctx: OperationContext,
  ) => Promise<unknown>;
}): AdminApiOperation {
  const leadership = op.leadership ?? false;
  return {
    description: op.description,
    schema: z.strictObject(op.shape),
    kind: 'read',
    leadership,
    untrustedText: op.untrustedText ?? false,
    twoStep: false,
    effect: null,
    run: async (params, ctx) => {
      const answer = await op.run(params as z.output<z.ZodObject<Shape>>, ctx);
      return leadership ? withDataFreshness(answer) : answer;
    },
  };
}

/**
 * Stamp a leadership answer with the age of the data behind it.
 *
 * Granted here rather than in each aggregate, and only for the leadership tier,
 * because the two facts are the same fact: what makes an answer reachable by
 * national leadership is exactly what obliges it to carry its own freshness. A
 * core caller can open `stats_sync_health` or the admin sync page; a leadership
 * token can call neither, so a dead worker would let it read last week's platform
 * with no cue at all. Doing it in the helper also makes it impossible to forget on
 * a future leadership entry, the same reason `defineWrite` refuses `leadership`
 * rather than trusting an author to remember the rule.
 *
 * Throws rather than skipping quietly on an answer that is not a plain object: the
 * integration test runs every read, so a shape this cannot stamp fails there
 * instead of shipping an answer that silently lost its caveat.
 */
async function withDataFreshness(answer: unknown): Promise<unknown> {
  if (!answer || typeof answer !== 'object' || Array.isArray(answer)) {
    throw new Error(
      'A leadership operation must answer with an object, so its freshness can travel with it.',
    );
  }
  return { ...answer, fraicheur: await getDataFreshness() };
}

/**
 * A mutating entry. Deliberately a different helper rather than a `kind` flag on
 * the one above: it takes no `leadership` (tier 2 cannot write, and the type
 * system is a better place to say that than a runtime assertion), and its `run`
 * must return a {@link WriteOutcome}, so recording what changed is not something
 * an author can forget.
 *
 * Its effect is required for the same reason: a write cannot be added without
 * its author deciding whether a retry is safe, whether it overwrites, and
 * whether it reaches outside Jump (see {@link WriteEffect}).
 */
function defineWrite<Shape extends z.ZodRawShape>(op: {
  /** What it changes, without its repeat verdict: that sentence is composed from `repeat`. */
  description: string;
  shape: Shape;
  /** Bulk: dry run, then apply with the plan digest (see `plan.ts`). */
  twoStep?: true;
  /** Whether a second identical call is harmless, and why when the reason is not obvious. */
  repeat: { safe: boolean; because?: string };
  destructive: boolean;
  openWorld: boolean;
  run: (
    params: z.output<z.ZodObject<Shape>>,
    ctx: OperationContext,
  ) => Promise<WriteOutcome>;
}): AdminApiOperation {
  return {
    description: `${op.description} ${repeatSentence(op.repeat)}`,
    schema: z.strictObject(op.shape),
    kind: 'write',
    leadership: false,
    untrustedText: false,
    twoStep: op.twoStep ?? false,
    effect: {
      repeatSafe: op.repeat.safe,
      destructive: op.destructive,
      openWorld: op.openWorld,
    },
    run: (params, ctx) => op.run(params as z.output<z.ZodObject<Shape>>, ctx),
  };
}

/**
 * The sentence every write description ends with, composed rather than written
 * by hand so that no write can lack it and none can word it differently. It
 * opens with "Changes data.", which is how the server instructions tell a model
 * which tools change data: the name's prefix does not (an `ops_*` tool can).
 */
function repeatSentence(repeat: { safe: boolean; because?: string }): string {
  const verdict = repeat.safe ? 'Safe to repeat' : 'NOT safe to repeat';
  return `Changes data. ${verdict}${repeat.because ? `: ${repeat.because}.` : '.'}`;
}

/**
 * What every picture-taking write accepts, said once so the operations cannot
 * describe the same copy in different words (`images/copy.ts`).
 */
const PICTURE_RULES =
  'Any proportion and any size: Jump downloads the picture (following redirects), keeps it whole and lays it out itself, never cropping or stretching it. PNG, JPEG, WebP or GIF, animated or not, up to 20 MB (an animated GIF up to 6 MB, since talents load it as it is on their phones); Jump shows a still of an animation to talents who asked for reduced motion. Refused, with the reason: an address that is not public, a file that is not one of those formats (an SVG, AVIF or HEIC is named as such), a picture over about 16 megapixels. An address the call already holds a copy of is not downloaded again, so restating it is free and never fails; to replace a picture, give its new address.';

/**
 * An https address of a picture Jump is to download and copy. The scheme is
 * checked here, at the boundary, so every write that takes a picture refuses
 * the same thing in the same words, and the service under it can be exercised
 * against a local test server.
 */
const httpsPictureUrl = z
  .string()
  .url()
  .refine((value) => value.startsWith('https://'), {
    message:
      'An https address is required: Jump downloads the picture from it.',
  });

function pictureUrl(describe: string) {
  return httpsPictureUrl.optional().describe(describe);
}

/**
 * The words of one stage of an event's hero (#501), each null for the mockup's
 * own. Named once, so the three stages share one definition.
 */
const heroWords = z
  .strictObject({
    title: z.string().max(HERO_TITLE_MAX).nullable(),
    text: z.string().max(HERO_TEXT_MAX).nullable(),
    buttonLabel: z.string().max(HERO_BUTTON_MAX).nullable(),
  })
  .describe('French, « tu »; null: the default.')
  .meta({ id: 'EventHeroWords' });

const heroStage = heroWords
  .extend({
    imageUrl: httpsPictureUrl
      .nullable()
      .optional()
      .describe("Picture; null for the event's own visual."),
  })
  .meta({ id: 'EventHeroStage' });

/**
 * One answer option of a feedback form, as `write_feedback_form` takes it and
 * `config_feedback_forms` returns it. Strict at every depth: a misspelt
 * `optionId` silently dropped would turn a rename into a new option.
 */
const feedbackOption = z
  .strictObject({
    optionId: z
      .string()
      .min(1)
      .nullish()
      .describe(
        'The id config_feedback_forms returned for this option. Keep it to edit the option: a renamed option keeps the answers already given to it. Omit it to create an option.',
      ),
    label: optionFields.label.describe(
      'French, what the respondent picks. Unique within its question: answers are matched on it.',
    ),
    kind: optionFields.kind.describe(
      '"choice" for an ordinary option. "extra" only on a scale question, for an answer outside the scale such as "Je ne sais pas".',
    ),
    reaction: optionFields.reaction.describe(
      'French line the persona says right after this option is picked. Omit for none.',
    ),
  })
  // Named, so the JSON Schema a client reads defines it once and references it,
  // rather than inlining it in every question that carries options.
  .meta({ id: 'FeedbackOption' });

const feedbackQuestion = withQuestionRules(
  z.strictObject({
    key: questionFields.key.describe(
      'Stable identifier of the question in this form, lowercase letters, digits and _ only. It is what identifies the question: keep it to edit the question, a new key is a new question.',
    ),
    prompt: questionFields.prompt.describe(
      'French, what the persona asks. May cite {prenom}, {nom}, {campus}, {civilite}, {canard}.',
    ),
    type: questionFields.type.describe(
      'single, multiple or scale take options (a scale lists them best first); text and textarea take a free answer and no options.',
    ),
    required: questionFields.required.describe('Defaults to true.'),
    identityField: questionFields.identityField.describe(
      "Makes this a question that collects the respondent's identity, asked to public respondents only (a connected talent is already known). At most one question per field, never on a multiple choice. Omit for an ordinary question.",
    ),
    inputKind: questionFields.inputKind.describe(
      'Text questions only: checks the answer as an e-mail or a phone number. An identity question derives it from its field.',
    ),
    minSelections: questionFields.minSelections.describe(
      'Multiple choice only: fewest options to pick.',
    ),
    maxSelections: questionFields.maxSelections.describe(
      'Multiple choice only: most options to pick, no more than it has options.',
    ),
    placeholder: questionFields.placeholder.describe(
      'French hint shown in an empty text field.',
    ),
    options: z
      .array(feedbackOption)
      .default([])
      .describe('The options, in display order.'),
  }),
)
  // Named for the same reason as the option: a form takes questions in two
  // places (outside any section, and inside each one), and inlined twice the
  // question was two thirds of this tool's whole schema.
  .meta({ id: 'FeedbackQuestion' });

/** A dev-workspace section's settings when it has no sub-option to set. */
const noSubOptions = z.strictObject({}).optional();

/**
 * The sub-options per section, as an event and a preset both take them. Every
 * sub-option `domain/eventModules.ts` declares must be here, which
 * `operations.test.ts` checks against the domain.
 */
const moduleSettings = z
  .strictObject({
    [EVENT_MODULES.INSCRITS]: z
      .strictObject({
        showStatutColumn: z
          .boolean()
          .optional()
          .describe(
            "Show the dossier progress column (connexion, règlement, droit à l'image) on the Inscrits table.",
          ),
      })
      .optional(),
    // A section with no sub-option still has its key, holding nothing: the
    // reads return every enabled section's settings that way, so what a preset
    // or a write's own answer holds goes back as it is.
    [EVENT_MODULES.EMARGEMENT]: noSubOptions,
    [EVENT_MODULES.BILAN]: noSubOptions,
    [EVENT_MODULES.CLOSINGS]: noSubOptions,
  } satisfies Record<EventModuleKey, z.ZodType>)
  .describe(
    'Sub-options per section, only those you pass change. A section must be in the saved modules, so enable it in the same call if it is not.',
  )
  .meta({ id: 'EventModuleSettings' });

export const ADMIN_API_OPERATIONS = {
  stats_events: defineOperation({
    leadership: true,
    description: `Every event of a périmètre, one row each: its id, the name teams and students see, its campus, its dates, whether it is upcoming, ongoing or past, and how many enrolments the dev workspace shows for it. Answers "what is running right now", and is where an event id comes from for the operations that take one. Capped at ${EVENTS_LIST_LIMIT} rows.`,
    shape: { schoolYear, campus, status: eventStatus },
    run: async ({ status, ...scope }) =>
      getEventsDirectory(await resolveScope(scope), { status }),
  }),

  stats_onboarding_funnel: defineOperation({
    description:
      'Where the online sign-up funnel leaks: for each step of the talent onboarding ladder, how many talents are stopped on it, plus how many completed the whole thing. Counts only, no name or contact detail exists in this answer. Can be narrowed to one event, one campus or one school year.',
    shape: { eventId, campus, schoolYear },
    run: async (params) => getOnboardingFunnel(await resolveScope(params)),
  }),

  config_events: defineOperation({
    description: `Every event of a périmètre, one row each: its id, its public and Salesforce names, its category, its campus, its dates, how many enrolments Jump holds, how many of them the dev workspace shows and how many it masks, which dev-workspace sections are on, the feedback form attached to it, its configuration state, and both what is still unset and what actually stops it from being made visible. This is where an event id comes from. Filter by campus, school year, point of life, configuration state or category. Capped at ${EVENTS_LIST_LIMIT} rows; "truncated" tells you whether the cap was reached.`,
    shape: {
      schoolYear,
      campus,
      since,
      status: eventStatus,
      state: z
        .enum(EVENTS_LIST_STATES)
        .optional()
        .describe(
          'Keep only events in this configuration state: unconfigured (no section enabled), ready (configured but hidden), shown (activated: live in the dev workspace and for its talents and their parents), or to_prepare for anything not past that is not shown yet. Omit for every state.',
        ),
      categoryKey: z
        .string()
        .min(1)
        .optional()
        .describe(
          `${handleDescribe('eventCategoryKey')} Keep only the events of this category, archived or not. Omit for every event, with a category or without.`,
        ),
    },
    run: async ({ status, state, categoryKey, since: at, ...scope }) =>
      getEventsConfigList(
        await resolveScope(scope),
        { status, state, categoryKey },
        sinceFilter(at),
      ),
  }),

  stats_sync_health: defineOperation({
    description:
      'Whether Salesforce is still feeding Jump: when each pass last succeeded and how old that is, the configured cadences, what the worker will do next, whether one is running, how many sync errors are open and the age of the oldest, grouped by situation with the same explanation the admin page gives (what happened, what it prevents, who can fix it or that nobody can), and every Salesforce member status Jump holds with what the dev workspace does with it, naming the events that carry a status Jump does not know. The two passes are reported apart because only the full one detects a deletion in Salesforce.',
    shape: { since },
    run: ({ since: at }) => getSyncHealth(sinceFilter(at)),
  }),

  config_sync_sources: defineOperation({
    description:
      'Which Salesforce campaigns Jump synchronises, on which campus, and whether each is actually served to the worker. A "parent" source expands to every child campaign on each run, so new events under it are discovered without editing anything. This is where a Salesforce campaign id comes from for write_sync_source. Takes no parameter.',
    shape: {},
    run: () => getSyncSources(),
  }),

  stats_sync_runs: defineOperation({
    description: `What the synchronisation worker actually did, run by run, newest first: which pass, whether it succeeded, how long it took, what it pushed, and the error if it failed. This is the only trace of a run that exists, the worker being ephemeral. A tick with nothing due writes no row. Capped at ${SYNC_RUNS_LIMIT} runs.`,
    shape: {
      limit: z.coerce
        .number()
        .int()
        .min(1)
        .max(SYNC_RUNS_LIMIT)
        .optional()
        .describe(
          `How many runs to return, newest first. Defaults to 20, capped at ${SYNC_RUNS_LIMIT}.`,
        ),
    },
    run: (params) => getSyncRuns(params),
  }),

  config_event_detail: defineOperation({
    description:
      'Everything configured on one event: its Salesforce and public names, category, dates, campus, readiness state and what it is still missing, every dev-workspace section with its sub-options, the feedback form, certificate and closing grid it uses, the online activities it offers (and any whose day no longer falls on the event), and how many enrolments Jump holds, how many of them the dev workspace shows and how many it masks.',
    shape: {
      eventId: z.string().min(1).describe(handleDescribe('eventId')),
    },
    run: (params) => getEventDetail(params.eventId),
  }),

  config_campus_overview: defineOperation({
    description:
      'Where the events stand, in total and per campus (every campus, even one with no event in scope): how many are activated (shown in the dev workspace and to their talents and parents), ready to publish or still to configure, how many still need work, how many enrolments the dev workspace shows, which dev-workspace sections are in use, and the staff by role.',
    shape: { schoolYear, campus },
    run: async (params) => getCampusOverview(await resolveScope(params)),
  }),

  config_diploma_templates: defineOperation({
    description:
      "The certificates Jump can issue at the end of an event, plus everything needed to write a new one: the placeholders a design may use and the constraints of the template it is inserted into. Pass a code to also get that certificate's current design, which is what you edit from rather than rewriting it.",
    shape: {
      code: z
        .string()
        .min(1)
        .optional()
        .describe(
          `${handleDescribe('diplomaCode')} Pass one to also return its design; omit for the catalogue alone.`,
        ),
    },
    run: (params) => getDiplomaTemplates(params),
  }),

  config_diploma_template_preview: defineOperation({
    description:
      'What one certificate actually looks like: its first page, rendered as an image by the same engine as the real export, with placeholder names so it shows no real person. Reply by quoting the "apercu" sentence, which carries a link to that image, and quote it every time even when you also display the image: you cannot tell whether the reader\'s client renders one, and a reply that shows nothing and describes the design instead is worse than useless. Never say how a certificate looks in your own words, neither from its HTML nor from the image: send the link and let it be seen.',
    shape: {
      code: z.string().min(1).describe(handleDescribe('diplomaCode')),
    },
    run: (params, ctx) =>
      getDiplomaTemplatePreview({ ...params, origin: ctx.origin }),
  }),

  config_closing_questions: defineOperation({
    description:
      'The bank of questions a closing grid can ask, with the options each offers and how many answers it already holds. A question belongs to the bank, not to one grid: the same question asked at a stage and at a Coding Club is one row, which is what lets a distribution span both. Also returns what an author needs to know before writing one, including the accepted valence and pictogram vocabularies.',
    shape: {},
    run: () => getClosingQuestions(),
  }),

  config_closing_templates: defineOperation({
    description:
      "The closing grids that exist, how many questions each asks and how many events use it. Pass templateKey to also get that grid's composition, section by section, which is what you edit from rather than rewriting it. Returns the ids the other closing operations take.",
    shape: {
      templateKey: z
        .string()
        .min(1)
        .optional()
        .describe(
          `${handleDescribe('closingTemplateKey')} Pass one to also return its composition; omit for the catalogue alone.`,
        ),
    },
    run: (params) => getClosingTemplates(params),
  }),

  config_feedback_forms: defineOperation({
    description:
      'The feedback form catalogue: title, status (draft, published, archived), question count, response count, how many events use it, and whether it accepts public responses. Returns the form ids the other feedback operations take. Pass formId to also get that form whole, in the exact shape write_feedback_form takes, which is what you edit from rather than rewriting it, the authoring rules a write enforces, and an "apercu" sentence linking to the form as a respondent sees it: quote it whenever the reader wants to see the form, never describe it in your own words.',
    shape: {
      formId: z
        .string()
        .min(1)
        .optional()
        .describe(
          `${handleDescribe('formId')} Pass one to also return the whole form; omit for the catalogue alone.`,
        ),
    },
    run: (params, ctx) => getFeedbackForms({ ...params, origin: ctx.origin }),
  }),

  config_workshops: defineOperation({
    description:
      'The online activities Jump can send a talent to, and the CTFd instances that serve them. An activity is one content an instance serves: its slug (the name the instance gives that content), the French name a talent reads, the instance serving it, whether it is offered today and whether self-guided, how many events offer it, how many talents have entered it, how it presents itself on the talent dashboard (tagline, and each picture with the address it was copied from, which write_workshop takes back as its cover), how the subject catalogue of the dev space files it (level, notions, domains, in the shape write_workshop takes) and what still keeps it out of that catalogue. An instance is a host: its slug, its address, its supervisor code and the activities declared on it, retired ones included. A domain is a field the catalogue files activities under: its key, its label, whether it is archived and how many activities carry it, archived ones included. The subject itself (steps, wording) lives in the instance. Also returns how an activity turns into XP: exactly the points CTFd pays for the steps a talent validated. Returns the slugs write_workshop, write_workshop_instance and the workshops of write_event_config take, and the domain keys of write_workshop and write_workshop_domain.',
    shape: {},
    run: () => getWorkshops(),
  }),

  config_talent_home: defineOperation({
    description:
      "What each campus shows on its talents' home besides their own enrolments: the campus note (Markdown, in the news card) and what it puts forward: the event it points at (whether it still shows, and why not) and its generic invitation (title, text, sign-up link, button label, the address its picture was copied from), with which of the two the hero shows today. Lists every campus, including empty ones. Pass campus to read one. Read it before write_talent_home_note or write_talent_home_highlight.",
    shape: {
      campus: z
        .string()
        .optional()
        .describe('Campus name, e.g. "Lille". Omit to list every campus.'),
    },
    run: async (params) => getTalentHomeContent(await resolveScope(params)),
  }),

  config_event_templates: defineOperation({
    description:
      'Saved event-configuration presets, archived ones included, and exactly what each one holds: sections and their sub-options, shown Salesforce statuses, public name, cohort noun, category, arrival time, and the feedback form, certificate and closing grid it points at. A preset is applied by copying its values: to write_event_config for one event, or its modules, shownStatuses and categoryKey to bulk_event_config for many. An archived one is retired: do not apply it.',
    shape: {},
    run: () => getEventTemplates(),
  }),

  config_event_categories: defineOperation({
    description:
      'The event categories (Coding Club, Stage, Camp...), archived ones included, with their colour and how many events carry each. A category colours the campus calendar and counts for badges, nothing else. Takes no parameter.',
    shape: {},
    run: () => getEventCategories(),
  }),

  config_email_actions: defineOperation({
    description:
      'Every transactional mail Jump sends (login codes, parent mails, account deletion), the template it sends from and the variables it needs, plus the mail templates one can be linked to. Takes no parameter.',
    shape: {},
    run: () => getEmailActions(),
  }),

  config_interests: defineOperation({
    description:
      "The centres d'intérêt a talent picks at onboarding, archived ones included, with how many talents picked each. Takes no parameter.",
    shape: {},
    run: () => getInterests(),
  }),

  config_mascot_lines: defineOperation({
    description:
      "What EpiDuck, the talent space's duck mascot, says: every moment the duck speaks at, with the {tokens} its lines may cite and its lines, archived ones included, in the shape write_mascot_line takes. Takes no parameter.",
    shape: {},
    run: () => getMascotLines(),
  }),

  config_badges: defineOperation({
    description:
      "The badges talents earn on their journey, archived ones included, each in the shape write_badge takes with how many talents hold it, and the counters a badge rule may name with the filters each one accepts. A badge's drawing (art) and what its filters keep (covers) come back only when badgeKey names it.",
    shape: {
      badgeKey: z
        .string()
        .min(1)
        .optional()
        .describe(
          `${handleDescribe('badgeKey')} Pass one to return that badge alone, with its drawing and what its filters keep; omit for every badge without them.`,
        ),
    },
    run: (params) => getBadges(params),
  }),

  config_badge_preview: defineOperation({
    description:
      'What one badge actually looks like to talents: its sticker rendered as an image, earned on the left, still to earn on the right, framed as the collection frames it. Reply by quoting the "apercu" sentence, which carries a link to that image, every time, even when you also display the image. Never say how a badge looks in your own words, neither from its drawing nor from the image: send the link and let it be seen.',
    shape: {
      badgeKey: z.string().min(1).describe(handleDescribe('badgeKey')),
    },
    run: (params, ctx) =>
      getBadgeStickerPreview({ ...params, origin: ctx.origin }),
  }),

  config_admin_digest: defineOperation({
    description:
      'Who receives the weekly admin digest sent on Mondays: every admin account, by the address it logs in with, and whether the digest goes to it. Chosen per admin, never implied by the role; nobody chosen means no digest is sent. Also when the last one went out and how many mails left. Takes no parameter.',
    shape: {},
    run: () => getAdminDigestRecipients(),
  }),

  stats_school_year_review: defineOperation({
    leadership: true,
    // Its high-school reach is `stats_schools_reach`'s `topSchools`, names
    // included.
    untrustedText: true,
    description:
      'One school year summarised for a steering review: events run, cohort size and make-up, high-school and territorial reach, whether talents came back, and what they said in their closings. Pass compareTo to also get every headline figure as a movement against another year, already computed. Also returns "limites", stating in French what these figures cannot be read as. The school year is required.',
    shape: {
      schoolYear: requiredSchoolYear.describe(
        'School year, e.g. "2026-2027". Required for this operation.',
      ),
      compareTo: requiredSchoolYear
        .optional()
        .describe(
          'Another school year to measure against, e.g. "2025-2026". Omit for no comparison.',
        ),
      campus,
    },
    run: async ({ schoolYear, compareTo, ...rest }) => {
      const scope = await resolveScope(rest);
      return getSchoolYearReview({ ...scope, schoolYear }, { compareTo });
    },
  }),

  stats_campus_comparison: defineOperation({
    leadership: true,
    description:
      'The same figure across every campus, already ranked: cohort size, share of women, completed sign-ups, how many high schools each one reaches, whether talents came back, how much of the closing work is done, and the share of profiles the team judged favourably. One ranking per figure, sorted highest first, so nothing has to be ordered or divided afterwards. A campus the figure cannot be computed for is unranked rather than last - a campus that conducted no closing is not a campus without a compatible profile. The school year is required and no campus filter exists: this operation IS the cross-campus view, narrow it and you get one row.',
    shape: {
      schoolYear: requiredSchoolYear.describe(
        'School year, e.g. "2026-2027". Required: comparing campuses across every year folds the programme growth into the comparison.',
      ),
    },
    run: async ({ schoolYear }) =>
      getCampusComparison({ ...(await resolveScope({})), schoolYear }),
  }),

  stats_schools_churn: defineOperation({
    leadership: true,
    untrustedText: true,
    description: `Which high schools are new, which came back and which sent nobody this year, between two school years. Names the schools, most-represented first, capped at ${CHURN_SCHOOLS_LIMIT} per list. Both school years are required; there is no implicit previous year.`,
    shape: {
      schoolYear: requiredSchoolYear.describe(
        'The school year being looked at, e.g. "2026-2027".',
      ),
      compareTo: requiredSchoolYear.describe(
        'The school year it is measured against, e.g. "2025-2026".',
      ),
      campus,
    },
    run: async ({ schoolYear, compareTo, ...rest }) =>
      getSchoolChurn(await resolveScope(rest), { schoolYear, compareTo }),
  }),

  meta_scope: defineOperation({
    leadership: true,
    description:
      'The values the campus and schoolYear filters accept: every campus name with how many events it has, and every school year that has events, newest first. Call it before a filtered question rather than guessing a name, since an unknown one is refused, not answered. Takes no parameter.',
    shape: {},
    run: () => getScopeVocabulary(),
  }),

  // ── Writes ─────────────────────────────────────────────────────────────────
  // Each declares its effect (`repeat`, `destructive`, `openWorld`): the repeat
  // verdict closes its description, because a model retries on timeout and has
  // to know whether that is safe.

  write_event_config: defineWrite({
    repeat: {
      safe: true,
      because: 'it sets values rather than adjusting them',
    },
    destructive: true,
    // It copies the pictures of the event's hero from the addresses it is given.
    openWorld: true,
    description:
      "Change anything about one event's configuration in one call: names, category, arrival time, dev-workspace sections and their options, shown Salesforce statuses and those that count as a visit, the feedback form, certificate and closing grid it uses, the online activities it offers, its talents' home hero and sign-up form, and whether it shows. Its start and end days are not here: they come from the Salesforce campaign. Patch semantics: only the fields you pass change, null clears a field, a list is sent whole, everything else is left exactly as it is. All of it is saved together or not at all, and the rules are judged on the result, so the missing pieces and visible: true can come in the same call.",
    shape: {
      eventId: z.string().min(1).describe(handleDescribe('eventId')),
      // Unset is spelled one way, on both sides: null, as config_event_detail
      // reads it and as the references clear (#402). An empty string is
      // refused rather than read as a second way of saying the same thing.
      publicName: z
        .string()
        .trim()
        .min(1, 'Send null to remove it.')
        .nullable()
        .optional()
        .describe('Friendly name shown to teams and talents.'),
      cohortNoun: z
        .string()
        .trim()
        .min(1, 'Send null to remove it.')
        .nullable()
        .optional()
        .describe('What one participant is called, e.g. "stagiaire".'),
      categoryKey: z
        .string()
        .min(1)
        .nullable()
        .optional()
        .describe(
          `${handleDescribe('eventCategoryKey')} What kind of event it is, for the calendar and badges only. Null so it has none. An archived one is refused unless the event already carries it.`,
        ),
      // Through the domain predicate rather than a regex copied to here.
      startTime: z
        .string()
        .refine(isWallClock, 'Use HH:MM on a 24h clock, e.g. "09:30".')
        .nullable()
        .optional()
        .describe('Arrival time of day, HH:MM. Salesforce never sends one.'),
      modules: z
        .array(z.string())
        .optional()
        .describe(
          `The complete set of dev-workspace sections this event exposes; sections left out are turned off. One of: ${EVENT_MODULE_KEYS.join(', ')}.`,
        ),
      shownStatuses: z
        .array(z.string())
        .optional()
        .describe(
          `${handleDescribe('sfStatus')} The complete set of Salesforce member statuses whose enrolments the dev workspace shows for this event; statuses left out are masked (still synced and in Jump). Enrolments with no status at all are always shown.`,
        ),
      attendanceStatuses: z
        .array(z.string())
        .optional()
        .describe(
          `${handleDescribe('sfStatus')} The complete set of shown statuses this event counts as a visit, once it is over (« Déjà venu » in the dev workspace). Each must be shown; one hidden stops counting. An émargement present or late or a closing counts whatever the status; an activity never does.`,
        ),
      moduleSettings: moduleSettings.optional(),
      visible: z
        .boolean()
        .optional()
        .describe(
          'True to show it in the dev workspace and to its talents and parents, false to hide it. Showing needs a public name and a section, as saved by this call.',
        ),
      feedbackFormId: z
        .string()
        .min(1)
        .nullable()
        .optional()
        .describe(
          `${handleDescribe('formId')} The form its bilan section uses. Null detaches it.`,
        ),
      diplomaTemplateId: z
        .string()
        .min(1)
        .nullable()
        .optional()
        .describe(
          `${handleDescribe('diplomaTemplateId')} The certificate its Inscrits export issues. Null so it issues none.`,
        ),
      closingTemplateId: z
        .string()
        .min(1)
        .nullable()
        .optional()
        .describe(
          `${handleDescribe('closingTemplateId')} The grid its closings use. Null so it holds none.`,
        ),
      workshops: z
        .array(
          z.strictObject({
            slug: z.string().min(1).describe(handleDescribe('workshopSlug')),
            labelOverride: z
              .string()
              .nullable()
              .optional()
              .describe(
                'The words this event reads the activity aloud with, when the catalogue name does not fit the format. Wording only: every figure keeps the catalogue label.',
              ),
            day: z
              .string()
              .refine(isCalendarDay, 'A real calendar day, e.g. "2026-10-07".')
              .nullable()
              .optional()
              .describe(
                'YYYY-MM-DD, one day of the event to offer it on only; null or omitted offers it on every day.',
              ),
            slot: z
              .enum(['morning', 'afternoon'])
              .nullable()
              .optional()
              .describe(
                'With day, the half of it to offer it on (afternoon from 13:00, campus time); null or omitted, the whole day.',
              ),
          }),
        )
        .optional()
        .describe(
          'The complete ordered list of online activities this event offers, in the order a talent sees them, as config_event_detail returns it; anything left out is no longer offered, an empty list offers none. Activities offered at the same moment are presented to talents as a choice.',
        ),
      signupUrl: z
        .string()
        .min(1, 'Send null to remove it.')
        .nullable()
        .optional()
        .describe(
          "https sign-up form behind « Je m'inscris ». Null removes it.",
        ),
      hero: z
        .strictObject({
          invitation: heroStage
            .nullable()
            .optional()
            .describe(
              'Not enrolled, while the campus puts it forward. Defaults: event name, an invitation, « Je m’inscris ».',
            ),
          enrolled: heroStage
            .nullable()
            .optional()
            .describe(
              'Enrolled, until it starts. Defaults: « On a hâte de te voir », « Ajouter à mon agenda ».',
            ),
          live: heroWords
            .nullable()
            .optional()
            .describe(
              'Heads the subjects while it runs. Defaults: the subject name if only one, « Accéder au sujet ».',
            ),
        })
        .optional()
        .describe(
          "Its talents' home hero per stage: sent whole, null restores the mockup's words, left out untouched. Pictures copied like write_workshop's cover.",
        ),
    },
    run: (params) => writeEventConfig(params),
  }),

  write_feedback_form: defineWrite({
    repeat: {
      safe: false,
      because:
        'creating one (no formId) makes another form each time, so keep the formId it answers with; on an existing form a retried apply no longer matches its digest',
    },
    destructive: true,
    openWorld: true,
    twoStep: true,
    description:
      'Create a feedback form, or replace one whole. Read it first with config_feedback_forms and its formId, change what must change, and send everything back: whatever is left out is removed. Without planDigest it answers with the form as it stands, the form that would replace it, and a planDigest; the apply is refused if the form was edited or answered in between. Once a form has responses its structure is frozen: wording and settings still change, but adding, removing or reordering a section, question or option, or changing what a question collects (key, type, required, identity field, input kind, selection bounds) is refused; copy it with write_feedback_form_copy, write the copy, then archive the original. A defect a frozen structure already carries is not refused, so wording, settings and archiving stay possible. The rules stated on the parameters are checked together and every refusal comes back at once. Nothing deletes a form. Answers with the form as written, ids included, and an "apercu" sentence linking to its preview.',
    shape: {
      formId: z
        .string()
        .min(1)
        .optional()
        .describe(`${handleDescribe('formId')} Omit to create a new form.`),
      title: formFields.title.describe(
        'French, the name staff see in the catalogue.',
      ),
      intro: formFields.intro.describe(
        "French opening line the persona speaks, may cite {prenom} and {canard} (its name). Omit for Jump's default greeting.",
      ),
      outro: formFields.outro.describe(
        "French closing line the persona speaks. Omit for Jump's default goodbye.",
      ),
      personaName: formFields.personaName.describe(
        "Name the persona introduces itself by. Omit for each talent's own EpiDuck.",
      ),
      personaIconUrl: httpsPictureUrl
        .nullable()
        .optional()
        .describe(
          'https address of the persona avatar. Jump downloads it and keeps a 256 px still: PNG, JPEG or WebP up to 20 MB, or a GIF up to 6 MB whose first frame is kept, from a public address. Restating the address the icon came from downloads nothing. Null gives the avatar back to EpiDuck. Omit to leave the icon as it is, which is the only way to keep one uploaded on the preview page of the form.',
        ),
      status: formFields.status.describe(
        'draft while it is being written, published to accept responses, archived to retire it.',
      ),
      allowsAuthenticatedAccess: formFields.allowsAuthenticatedAccess.describe(
        'Connected talents can answer it from Jump.',
      ),
      allowsPublicAccess: formFields.allowsPublicAccess.describe(
        'Anybody with the public link can answer it. Requires an e-mail identity question once published.',
      ),
      dashboardNudge: formFields.dashboardNudge.describe(
        `The duck asks connected talents to answer it, up to ${FEEDBACK_ASKED_DAYS} days after their last event. Requires allowsAuthenticatedAccess.`,
      ),
      questions: z
        .array(feedbackQuestion)
        .describe('Questions outside any section, asked first, in order.'),
      sections: z
        .array(
          z.strictObject({
            sectionId: z
              .string()
              .min(1)
              .nullish()
              .describe(
                'The id config_feedback_forms returned for this section. Keep it to edit the section, omit it to create one.',
              ),
            title: sectionFields.title.describe(
              'French heading of this part of the form.',
            ),
            intro: sectionFields.intro.describe(
              'French line the persona says when the section starts. Omit for none.',
            ),
            questions: z
              .array(feedbackQuestion)
              .describe('The questions of this section, in order.'),
          }),
        )
        .describe('The sections, in order, each with its questions.'),
      planDigest: z
        .string()
        .optional()
        .describe('Digest returned by the dry run. Omit to get a dry run.'),
    },
    run: (params, ctx) => writeFeedbackForm(params, ctx),
  }),

  write_feedback_form_copy: defineWrite({
    repeat: {
      safe: false,
      because:
        'every call makes another copy, so keep the formId it answers with',
    },
    destructive: false,
    openWorld: false,
    description:
      'Copy a feedback form whole into a new draft: the same sections, questions, options, persona and icon, none of its responses. The copy starts as a draft, closed to the public, with no dashboard nudge, and its title ends in « (copie) ». Answers with the copy, ids included, and an "apercu" sentence linking to its preview.',
    shape: {
      formId: z
        .string()
        .min(1)
        .describe(`${handleDescribe('formId')} The form to copy.`),
    },
    run: (params, ctx) => copyFeedbackForm(params, ctx),
  }),

  write_diploma_template: defineWrite({
    repeat: {
      safe: true,
      because: 'the same code and the same design leave one certificate',
    },
    destructive: true,
    openWorld: false,
    description:
      'Create or replace a certificate design, identified by its code: a code that does not exist yet creates one, an existing code replaces it. Refused, saying what is wrong, if it uses an unknown placeholder, references anything remote, carries markup that cannot be printed, or does not render. Answers with what was stored (code, label, page size), whether anything changed, what a printed page weighs (reported, never refused), and an "apercu" sentence carrying a link to its preview, to quote as the preview operation says. The design itself is not repeated: config_diploma_templates returns it.',
    shape: {
      code: z
        .string()
        // A slug, because it is not only a key: it names the downloaded file, so
        // it reaches a `Content-Disposition` header. Constrained here, where the
        // value is created, rather than escaped at each place it is read.
        .regex(
          /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
          'lowercase letters, digits and single hyphens only',
        )
        .describe(
          `${handleDescribe('diplomaCode')} Creates or replaces by it, so a code that does not exist yet is a new certificate. Lowercase letters, digits and hyphens only.`,
        ),
      label: z
        .string()
        .min(1)
        .describe(
          'French name teams see and that names the downloaded file, e.g. "Certificat de participation".',
        ),
      styleCss: z
        .string()
        .describe(
          'The stylesheet, inserted once in the document head. No @import and no remote url().',
        ),
      bodyHtml: z
        .string()
        .describe(
          'The markup of ONE page, repeated per recipient, with {placeholders}. No <style> tag: put CSS in styleCss. Inline <svg> is welcome for drawings and ornaments, text included.',
        ),
      pageWidthPx: z
        .number()
        .int()
        .positive()
        .optional()
        .describe('Page width in CSS pixels. 1123 for A4 landscape.'),
      pageHeightPx: z
        .number()
        .int()
        .positive()
        .optional()
        .describe('Page height in CSS pixels. 794 for A4 landscape.'),
    },
    run: (params, ctx) =>
      writeDiplomaTemplate({ ...params, origin: ctx.origin }),
  }),

  write_workshop_instance: defineWrite({
    repeat: { safe: true, because: 'the same call leaves the same instance' },
    destructive: true,
    openWorld: false,
    description:
      "Declare or update one CTFd instance, the host online activities run on, identified by its slug: a slug that does not exist yet creates one, an existing slug updates its address. It says where Jump sends a talent and which supervisor code the catalogue shows; what the instance serves is write_workshop. The instance's /admin/workshop/jump page prints this call filled in: run that rather than typing values.",
    shape: {
      instance: z
        .string()
        .min(1)
        .regex(
          /^[a-z0-9-]+$/,
          'Lowercase letters, digits and hyphens only, e.g. "camps-2026".',
        )
        .describe(
          `${handleDescribe('workshopInstanceSlug')} It is the slug set on the instance's own CTFd admin page (/admin/workshop/jump), which the instance checks every entry against. Creates or updates by it. It names the host only, so it stays the same when the instance moves on to another content.`,
        ),
      baseUrl: z
        .string()
        .min(1)
        .describe(
          'Address of the CTFd instance, origin only with no path, e.g. "https://pacman.epiboost.fr". Jump appends the entry path itself.',
        ),
      supervisorCode: z
        .string()
        .max(SUPERVISOR_CODE_MAX)
        .nullable()
        .optional()
        .describe(
          "The code the instance asks for on /supervisor/join, as its /admin/workshop/settings page holds it, shown on each of its subjects in the staff's catalogue. Omit to leave it; null or empty clears it.",
        ),
    },
    run: (params) => writeWorkshopInstance(params),
  }),

  write_workshop: defineWrite({
    repeat: { safe: true, because: 'the same call leaves the same activity' },
    destructive: true,
    openWorld: true,
    description: `Declare or update one online activity, the content a CTFd instance serves, identified by its slug: what a talent reads (its French name), the instance serving it, whether it is offered, and to whom (selfGuided), how it presents itself on the talent dashboard (its cover) and how the subject catalogue of the dev space files it (level, notions, domains). The catalogue shows an activity once it is offered and has a tagline, a level, a domain and a picture, and its instance a supervisor code (write_workshop_instance); config_workshops says what each one still lacks. When an instance moves on to another content, declare that content as a new activity on the same instance and retire the old one with enabled false: every talent keeps the XP of the content they walked, filed under its own slug. It authors no subject content. Jump copies the cover's pictures. ${PICTURE_RULES} All or nothing: if one picture cannot be copied, nothing changes and the refusal says which and why.`,
    shape: {
      slug: z
        .string()
        .min(1)
        // The longest content name the instance accepts in an entry ticket.
        .max(128)
        .regex(
          /^[a-z0-9-]+$/,
          'Lowercase letters, digits and hyphens only, e.g. "pacman-ia".',
        )
        .describe(
          `${handleDescribe('workshopSlug')} It must be exactly the content the instance's own CTFd admin page (/admin/workshop/jump) shows as synced there: the instance refuses an entry for any other, so a typo fails at the first entry rather than losing anyone's XP. Creates or updates by it. Never rename one: it is what every past XP grant is filed under.`,
        ),
      instance: z
        .string()
        .min(1)
        .optional()
        .describe(
          `${handleDescribe('workshopInstanceSlug')} The instance serving this content. Required to create one. It can be changed only while no talent has entered the activity: another instance would start them over on fresh accounts and take back their XP. An instance that only changes address is updated with write_workshop_instance.`,
        ),
      label: z
        .string()
        .min(1)
        .optional()
        .describe(
          'French name a talent reads on their dashboard, e.g. "Pacman IA". Required to create one. An event may read it differently without changing it, see the workshops of write_event_config.',
        ),
      enabled: z
        .boolean()
        .optional()
        .describe(
          'Whether it is offered today. Omit to leave it as it stands, which is what keeps a label fix from putting a retired activity back in front of a cohort.',
        ),
      selfGuided: z
        .boolean()
        .optional()
        .describe(
          "Whether it is a self-guided subject: offered, besides what their event offers, to every talent whose event offers a subject of its own at that moment, so that one who already did the day's subject walks it alone. Its instance must let a talent progress with no supervisor validating steps. The XP go to the event they entered during. Switching it off also closes it to every talent who started it outside an event that offers it as its own: they can no longer continue it, and keep the XP they earned. False on a new activity; omit to leave it.",
        ),
      level: z
        .enum(WORKSHOP_LEVELS)
        .nullable()
        .optional()
        .describe(
          'How demanding the subject is, shown on its catalogue card; all_levels means open to anybody. Null clears it; omit to leave it.',
        ),
      notions: z
        .array(z.string().trim().max(NOTION_LABEL_MAX))
        .max(NOTIONS_MAX)
        .optional()
        .describe(
          'What a talent practises on it, short French labels in the order the catalogue shows them, e.g. ["Arbres de décision", "FSM"]. The complete list: [] clears it, a blank or a repeat is dropped. Omit to leave it.',
        ),
      domains: z
        .array(z.string().min(1))
        .optional()
        .describe(
          `${handleDescribe('workshopDomainKey')} The complete set of domains it is filed under: [] clears it. An archived domain is refused unless the activity already carries it. Omit to leave it.`,
        ),
      cover: z
        .strictObject({
          tagline: z
            .string()
            .trim()
            .min(1)
            .max(90)
            .optional()
            .describe(
              'French, one line a talent reads big, e.g. "Apprends à un fantôme à te traquer". Omit to lead with the activity name.',
            ),
          mediaUrl: pictureUrl(
            'https address of the main visual, a still or an animated GIF, any proportion. Omit for none.',
          ),
          posterUrl: pictureUrl(
            'https address of a still chosen for the visual, shown in its place to talents who reduce motion and when the visual fails to load. Optional even for an animated visual, whose first frame is used otherwise. Omit for none.',
          ),
          mascotUrl: pictureUrl(
            "https address of the subject's character, drawn small above the tagline (pixel art stays crisp). Omit for none.",
          ),
        })
        .nullable()
        .optional()
        .describe(
          'The WHOLE cover: anything it omits is removed, so to change one part read config_workshops first and pass the rest back as it stands. Null removes the cover; omit it to leave the cover as it is.',
        ),
    },
    run: (params) => writeWorkshop(params),
  }),

  write_workshop_domain: defineWrite({
    repeat: { safe: true },
    destructive: true,
    openWorld: false,
    description:
      'Create or update one domain of the subject catalogue by its key: a new key creates one (label required), on an existing one only the fields you pass change. To remove one, archive it: no activity is filed under it any more, those that carry it keep it. There is no delete. An activity gets its domains from write_workshop.',
    shape: {
      domainKey: z
        .string()
        .max(WORKSHOP_DOMAIN_KEY_MAX)
        .regex(
          CATALOGUE_KEY_PATTERN,
          'Lowercase letters, digits and hyphens only, e.g. "cybersecurite".',
        )
        .describe(
          `${handleDescribe('workshopDomainKey')} Creates or updates by it. Chosen once and never changed: rename the label instead.`,
        ),
      label: z
        .string()
        .trim()
        .min(1)
        .max(WORKSHOP_DOMAIN_LABEL_MAX)
        .optional()
        .describe(
          'French name the staff read on the catalogue, e.g. "Cybersécurité". Required to create one.',
        ),
      archived: z
        .boolean()
        .optional()
        .describe(
          'True to archive it, false to unarchive it. Omit to leave it as it stands.',
        ),
    },
    run: (params) => writeWorkshopDomain(params),
  }),

  write_talent_home_note: defineWrite({
    repeat: { safe: true, because: 'the same text leaves the same note' },
    destructive: true,
    openWorld: true,
    description: `Set or clear one campus's note on its talents' home (« le mot du campus »), the one message in the news card (« Actualité ») of every talent whose campus it is (a talent's campus is the one of their latest-dated event, upcoming ones included): welcome words, the next dates, a Discord link, pictures. The page adds no label or title of its own, so open with a heading when the message needs one. Markdown: headings, lists, emphasis, links to https:// or mailto:, and pictures written ![what it shows](https://…), at most ${TALENT_HOME_NOTE_MAX_IMAGES}. Jump copies each picture and talents see the copy, drawn whole and bounded in size in the card, larger when they open the message; the note keeps the address as written. ${PICTURE_RULES} Raw HTML is refused rather than stripped, so what is stored is exactly what talents read. At most ${TALENT_HOME_NOTE_MAX} characters, not counting the pictures' addresses. All or nothing: if one picture cannot be copied, nothing changes and the refusal says which and why.`,
    shape: {
      campus: z.string().min(1).describe('Campus name, e.g. "Lille".'),
      markdown: z
        .string()
        .nullable()
        .describe(
          'The whole note in Markdown, replacing the previous one; null removes it. Write it in French, addressing the talent as « tu ».',
        ),
    },
    run: (params) => writeTalentHomeNote(params),
  }),

  write_talent_home_highlight: defineWrite({
    repeat: { safe: true, because: 'the same values leave the same row' },
    destructive: true,
    openWorld: true,
    description: `Set or clear what a campus puts forward on its talents' home. Two halves, patch semantics (omitted: unchanged, null: cleared). eventId: one of the campus's own events, activated (visible), not past its first day, with a publicName and a signupUrl; the event then keeps its signupUrl until the campus stops pointing at it, and deactivating it takes it off the home (an event already pointed at is accepted again as it is); the hero invites talents not enrolled in it until the end of its first day, in the event's own words and picture (write_event_config hero.invitation), and tells enrolled ones they are expected. invitation: the generic invitation, the fallback when no event shows (e.g. « Les Ateliers TECH », all year). There is no date. Jump copies the invitation's picture. ${PICTURE_RULES} A picture that cannot be copied refuses the whole write.`,
    shape: {
      campus: z.string().min(1).describe('Campus name, e.g. "Lille".'),
      eventId: z
        .string()
        .min(1)
        .nullable()
        .optional()
        .describe(
          `${handleDescribe('eventId')} Null stops putting it forward.`,
        ),
      invitation: z
        .strictObject({
          title: z
            .string()
            .max(HERO_TITLE_MAX)
            .describe('French, e.g. "Les Ateliers TECH".'),
          text: z
            .string()
            .max(HERO_TEXT_MAX)
            .describe(
              'What happens and why come, in French addressing the talent as « tu ».',
            ),
          url: z
            .string()
            .describe('The sign-up form or agenda page, https only.'),
          buttonLabel: z
            .string()
            .max(HERO_BUTTON_MAX)
            .nullable()
            .optional()
            .describe('Null for « Je m’inscris ».'),
          imageUrl: pictureUrl(
            'https address of a picture shown beside the title. Omit for none.',
          ),
        })
        .nullable()
        .optional()
        .describe(
          'The whole generic invitation; null removes it and its picture.',
        ),
    },
    run: (params) => writeTalentHomeHighlight(params),
  }),

  write_closing_question: defineWrite({
    repeat: {
      safe: true,
      because: 'the same key and the same content leave one question',
    },
    destructive: true,
    openWorld: false,
    description:
      'Create or replace one question of the closing bank, identified by its key: a key that does not exist yet creates one, an existing key replaces it. Refused, saying what is wrong, if it uses an unknown valence or pictogram, or if it changes the type or drops an option of a question students have already answered. Wording stays editable on purpose.',
    shape: {
      questionKey: z
        .string()
        .min(1)
        .describe(
          `${handleDescribe('closingQuestionKey')} Creates or replaces by it, so a key that does not exist yet is a new question. A question whose meaning changes needs a NEW key, never an edit to this one.`,
        ),
      label: z
        .string()
        .min(1)
        .describe(
          'The canonical French wording, and the name every figure is quoted under. A grid that needs to phrase it differently overrides the prompt, not this.',
        ),
      kind: z
        .enum(['single', 'multi', 'rating', 'text'])
        .optional()
        .describe(
          'How it is answered. Required when creating; on an existing question it can only change while nobody has answered it.',
        ),
      hint: z
        .string()
        .optional()
        .describe('A line under the question, for the person asking it.'),
      max: z
        .number()
        .int()
        .positive()
        .optional()
        .describe('rating only: the top of the scale.'),
      maxLength: z
        .number()
        .int()
        .positive()
        .optional()
        .describe('text only: the character ceiling of the answer.'),
      placeholder: z
        .string()
        .optional()
        .describe('text only: what the input invites the team to type.'),
      notePlaceholder: z
        .string()
        .optional()
        .describe(
          "What the team's note under this question invites, in the grids that offer one.",
        ),
      testimonial: z
        .boolean()
        .optional()
        .describe(
          "Its free text is the student's own words and is meant to be quoted. At most one per grid.",
        ),
      retired: z
        .boolean()
        .optional()
        .describe(
          'Retire it: it stays readable on past closings but can no longer enter a new grid.',
        ),
      options: z
        .array(
          z.object({
            value: z
              .string()
              .min(1)
              .describe(
                'Stable stored value, quoted by analytics. Never renamed.',
              ),
            label: z.string().min(1).describe('French wording of the option.'),
            tone: z
              .string()
              .optional()
              .describe('Valence, on ordinal answers only.'),
            icon: z
              .string()
              .optional()
              .describe('Pictogram token, where one exists.'),
          }),
        )
        .optional()
        .describe(
          'The choices offered, in order. single and multi only. Omit to leave the current options untouched.',
        ),
    },
    run: (params) => writeClosingQuestion(params),
  }),

  write_closing_template: defineWrite({
    repeat: {
      safe: true,
      because:
        'an apply retried after it has landed is refused, since the digest no longer matches the world',
    },
    destructive: true,
    openWorld: false,
    twoStep: true,
    description:
      'Create or replace a closing grid, identified by its key: which bank questions it asks, in which sections, in what order. Call it WITHOUT planDigest first: it answers with the grid as it stands, the composition that would replace it, and a planDigest. The apply is refused if the grid has been recomposed in between, because a grid is replaced whole and the other edit would be lost without a trace. Refused too if it names a question that does not exist or has been retired, asks the same one twice, marks more than one as quotable, or asks nothing at all. Composing a grid never touches an answer already recorded.',
    shape: {
      templateKey: z
        .string()
        .min(1)
        .describe(
          `${handleDescribe('closingTemplateKey')} Creates or replaces by it, so a key that does not exist yet is a new grid.`,
        ),
      label: z
        .string()
        .min(1)
        .describe('French name teams see, e.g. "Closing Coding Club".'),
      sections: z
        .array(
          z.object({
            title: z
              .string()
              .min(1)
              .describe('Section heading, one step of the flow.'),
            synthesisPosition: z
              .number()
              .int()
              .min(0)
              .nullish()
              .describe(
                'Where this section sits when the closing is read back, if that differs from the order it is conducted in. Null follows the conduct order.',
              ),
            questions: z
              .array(
                z.object({
                  questionKey: z
                    .string()
                    .min(1)
                    .describe(handleDescribe('closingQuestionKey')),
                  labelOverride: z
                    .string()
                    .nullish()
                    .describe(
                      'What THIS grid reads aloud, when the canonical wording does not fit the format. Changes the prompt only: the figure keeps the bank name and stays comparable.',
                    ),
                  withNote: z
                    .boolean()
                    .optional()
                    .describe(
                      'Offer the team a free-text note under this question here. A short closing usually wants none.',
                    ),
                }),
              )
              .describe('The questions of this section, in order.'),
          }),
        )
        .describe('The whole composition, replacing the current one.'),
      planDigest: z
        .string()
        .optional()
        .describe('Digest returned by the dry run. Omit to get a dry run.'),
    },
    run: (params) => writeClosingTemplate(params),
  }),

  write_event_template: defineWrite({
    repeat: { safe: true },
    destructive: true,
    openWorld: false,
    description:
      'Create, edit or archive one event-configuration preset, by its name. It starts from the event named by eventId if given (capturing it as it stands), else from the preset as stored; the fields you pass are then laid over it, with the same patch semantics as write_event_config. So a preset can be written from values alone, or captured from an event and adjusted in one call. Creating one needs eventId or modules. To retire one, archive it: there is no delete.',
    shape: {
      name: z
        .string()
        .trim()
        .min(1)
        .max(80)
        .describe(
          `${handleDescribe('templateName')} Creates one when no preset has it.`,
        ),
      eventId: z
        .string()
        .min(1)
        .optional()
        .describe(
          `${handleDescribe('eventId')} The event whose configuration the preset captures, before the fields below are laid over it.`,
        ),
      description: z
        .string()
        .trim()
        .max(280)
        .nullable()
        .optional()
        .describe('What the preset is for, in French. Null removes it.'),
      publicName: z
        .string()
        .trim()
        .min(1, 'Send null to remove it.')
        .max(120)
        .nullable()
        .optional()
        .describe('The friendly name it gives an event.'),
      cohortNoun: z
        .string()
        .trim()
        .min(1, 'Send null to remove it.')
        .max(40)
        .nullable()
        .optional()
        .describe('What one participant is called, e.g. "stagiaire".'),
      categoryKey: z
        .string()
        .min(1)
        .nullable()
        .optional()
        .describe(
          `${handleDescribe('eventCategoryKey')} The category it gives an event. Null so it gives none.`,
        ),
      startTime: z
        .string()
        .refine(isWallClock, 'Use HH:MM on a 24h clock, e.g. "09:30".')
        .nullable()
        .optional()
        .describe('The arrival time of day it gives an event, HH:MM.'),
      modules: z
        .array(z.string())
        .optional()
        .describe(
          `The complete set of dev-workspace sections it turns on. One of: ${EVENT_MODULE_KEYS.join(', ')}.`,
        ),
      moduleSettings: moduleSettings.optional(),
      shownStatuses: z
        .array(z.string())
        .optional()
        .describe(
          `${handleDescribe('sfStatus')} The complete set of Salesforce member statuses it shows.`,
        ),
      attendanceStatuses: z
        .array(z.string())
        .optional()
        .describe(
          `${handleDescribe('sfStatus')} The complete set of shown statuses it counts as a visit. Each must be shown.`,
        ),
      feedbackFormId: z
        .string()
        .min(1)
        .nullable()
        .optional()
        .describe(
          `${handleDescribe('formId')} The form its bilan section uses. Kept only while bilan is on.`,
        ),
      diplomaTemplateId: z
        .string()
        .min(1)
        .nullable()
        .optional()
        .describe(
          `${handleDescribe('diplomaTemplateId')} The certificate its Inscrits export issues. Kept only while inscrits is on.`,
        ),
      closingTemplateId: z
        .string()
        .min(1)
        .nullable()
        .optional()
        .describe(
          `${handleDescribe('closingTemplateId')} The grid its closings use. Kept only while closings is on.`,
        ),
      archived: z
        .boolean()
        .optional()
        .describe(
          'True to archive it, false to unarchive it. Omit to leave it as it stands.',
        ),
    },
    run: (params) => writeEventTemplate(params),
  }),

  write_event_category: defineWrite({
    repeat: { safe: true },
    destructive: true,
    openWorld: false,
    description:
      'Create or update one event category by its key: a new key creates one (label and color required), on an existing one only the fields you pass change. To remove one, archive it: no event is given it any more, those that carry it keep it. There is no delete. An event gets its category from write_event_config or bulk_event_config.',
    shape: {
      categoryKey: z
        .string()
        .max(EVENT_CATEGORY_KEY_MAX)
        .regex(
          CATALOGUE_KEY_PATTERN,
          'Lowercase letters, digits and hyphens only, e.g. "coding-club".',
        )
        .describe(
          `${handleDescribe('eventCategoryKey')} Creates or updates by it. Chosen once and never changed: rename the label instead.`,
        ),
      label: z
        .string()
        .trim()
        .min(1)
        .max(EVENT_CATEGORY_LABEL_MAX)
        .optional()
        .describe(
          'French name teams and talents read, e.g. "Coding Club". Required to create one.',
        ),
      color: z
        .string()
        .regex(EVENT_CATEGORY_COLOR_PATTERN, 'Use #rrggbb, e.g. "#013afb".')
        .optional()
        .describe(
          'Its colour on the calendar, #rrggbb. Pick one the other categories do not use, so the two stay apart at a glance. Required to create one.',
        ),
      keyEvent: z
        .boolean()
        .optional()
        .describe(
          "True for a key event (événement clé), a kind that weighs in a talent's journey, e.g. the stage de seconde: its events are starred in the talent's parcours. Display only.",
        ),
      archived: z
        .boolean()
        .optional()
        .describe(
          'True to archive it, false to unarchive it. Omit to leave it as it stands.',
        ),
    },
    run: (params) => writeEventCategory(params),
  }),

  write_badge: defineWrite({
    repeat: {
      safe: true,
      because:
        'the same fields write the same badge, a retried apply is refused as stale rather than awarding twice, and a removed key is refused as unknown',
    },
    destructive: true,
    openWorld: false,
    twoStep: true,
    description:
      'Create a talent badge, or change how it reads and how it is drawn, by its key. Every talent whose counter reaches the rule (counter, threshold, filters) earns it on their own and keeps it for good, even once the counter goes back down or the badge is archived. The rule is fixed once the badge exists: to change it, remove the badge if nobody holds it yet and write it again, or else archive it and create another. Without planDigest it answers with the badge as it stands, as it would be, how many talents would receive it now (newHolders), each of whom their duck announces it to on his stage at their next visit, the events or activities its filters keep (covers) and a planDigest: show both to the human before applying and check every name in covers against the condition, since an award is never taken back. remove deletes a badge nobody holds, freeing its key and label, and the lines the duck says about it go with it, each listed by its dry run (deletesLines) so they can be written again; once held, archive it instead: nobody earns it any more and those who did keep it. To draw a badge before anybody receives it, create it with archived true (nobody is awarded or shown an archived badge they do not hold), check config_badge_preview, redraw it as needed, then unarchive it, which is when newHolders counts who receives it. Then write its two lines in the voice of the duck, in the tone of the other badges (write_mascot_line, badgeEarned and badgeToEarn): without one the duck reads the condition, which is the rule and reads flat beside them. He says the badgeEarned line when he announces the badge and whenever its holder clicks it.',
    shape: {
      badgeKey: z
        .string()
        .max(BADGE_KEY_MAX)
        .regex(
          CATALOGUE_KEY_PATTERN,
          'Lowercase letters, digits and hyphens only, e.g. "coding-club-5".',
        )
        .describe(
          `${handleDescribe('badgeKey')} Creates or updates by it. Chosen once and never changed: rename the label instead.`,
        ),
      label: z
        .string()
        .trim()
        .min(1)
        .max(BADGE_LABEL_MAX)
        .optional()
        .describe(
          'The badge\'s name in French, as the talent reads it, e.g. "Addict". Required to create one.',
        ),
      condition: z
        .string()
        .trim()
        .min(1)
        .max(BADGE_CONDITION_MAX)
        .optional()
        .describe(
          'Exactly what earns it, in French, as a talent reads it: the act, the number and where, e.g. "Venir à 5 Coding Clubs", never a hint ("Être un habitué"). The duck says it when the badge has no line for its state (write_mascot_line), earned or still to earn, so it is the rule, not a sentence about its holder. Required to create one.',
        ),
      group: z
        .enum(BADGE_GROUP_KEYS as [string, ...string[]])
        .optional()
        .describe(
          'Its family, which orders the collection without being shown: parcours (the events a talent came to) first, then succes (what they achieved), then wtf (the playful ones), each in the order its badges were created. Required to create one.',
        ),
      art: z
        .string()
        .min(1)
        .max(BADGE_ART_MAX)
        .optional()
        .describe(
          `Its sticker, drawn as the inside of an SVG with no <svg> root, in a ${BADGE_ART_SIZE}x${BADGE_ART_SIZE} square that talents see at 64 px. Like the mockup's: one bold flat shape filling the square, outlined in thick white (stroke "#ffffff", stroke-width 5), a pictogram or a few big characters on it, no gradient. Elements: g, path, circle, ellipse, rect, polygon, polyline, line, text, tspan. Attributes: geometry, transform and presentation (fill, stroke..., opacity, font-size, letter-spacing, text-anchor), font-family ${BADGE_ART_FONTS.map((f) => `"${f}"`).join(' or ')} only. No id, style, href, url() or script: refused, naming what. Colours: #013afb, #00ff97, #ff1ef7, #ff5f3a, #0b0d14, #ffffff. Draw it earned: an unearned badge is shown as its silhouette. Required to create one.`,
        ),
      counter: z
        .string()
        .min(1)
        .optional()
        .describe(
          `${handleDescribe('badgeCounterKey')} What the rule counts. Required to create one, fixed after.`,
        ),
      threshold: z
        .number()
        .int()
        .min(1)
        .optional()
        .describe(
          'The count a talent reaches to earn it, e.g. 5 for five Coding Clubs. Required to create one, fixed after.',
        ),
      eventIds: z
        .array(z.string().min(1))
        .optional()
        .describe(
          `${handleDescribe('eventId')} Counts only these events, when the counter takes the events filter, so never a later edition: a format that comes back takes a category. Fixed once the badge exists.`,
        ),
      categoryKeys: z
        .array(z.string().min(1))
        .optional()
        .describe(
          `${handleDescribe('eventCategoryKey')} Counts every event of one of these categories, archived ones included, those it will be given too, when the counter takes the categories filter. When no category holds exactly the events the condition names, create one (write_event_category) and move them into it (bulk_event_config) rather than take a wider one. Fixed once the badge exists.`,
        ),
      domains: z
        .array(z.string().min(1))
        .optional()
        .describe(
          `${handleDescribe('workshopDomainKey')} Counts only the activities filed under one of these domains, archived ones included, when the counter takes the domains filter. Fixed once the badge exists.`,
        ),
      periodFrom: z
        .string()
        .refine(isCalendarDay, 'A real calendar day, e.g. "2026-01-01".')
        .nullable()
        .optional()
        .describe(
          'Counts only the events whose first day is on or after this day, in their campus, when the counter takes the period filter. Null for no start. Fixed once the badge exists.',
        ),
      periodTo: z
        .string()
        .refine(isCalendarDay, 'A real calendar day, e.g. "2026-12-31".')
        .nullable()
        .optional()
        .describe(
          'Counts only the events whose first day is on or before this day, inclusive. Null for no end. Fixed once the badge exists.',
        ),
      archived: z
        .boolean()
        .optional()
        .describe(
          'True to archive it, false to unarchive it. Omit to leave it as it stands.',
        ),
      remove: z
        .literal(true)
        .optional()
        .describe(
          'Delete the badge, refused while any talent holds it. Every other field is ignored.',
        ),
      planDigest: z
        .string()
        .optional()
        .describe('Digest returned by the dry run. Omit to get a dry run.'),
    },
    run: (params, ctx) =>
      writeBadge(params as Parameters<typeof writeBadge>[0], ctx),
  }),

  write_email_action: defineWrite({
    repeat: { safe: true },
    destructive: true,
    openWorld: false,
    description:
      'Choose the mail template one transactional mail sends from. Refused for a template missing a variable the mail cannot do without, and for unlinking such a mail.',
    shape: {
      emailAction: z
        .enum(EMAIL_ACTION_KEYS as [string, ...string[]])
        .describe(handleDescribe('emailActionKey')),
      messageTemplateId: z
        .string()
        .min(1)
        .nullable()
        .describe(`${handleDescribe('messageTemplateId')} Null unlinks it.`),
    },
    run: (params) =>
      writeEmailAction(params as Parameters<typeof writeEmailAction>[0]),
  }),

  write_interest: defineWrite({
    repeat: { safe: true },
    destructive: true,
    openWorld: false,
    description:
      "Create, rename or archive one centre d'intérêt. Without interestId it creates one; with it, only the fields you pass change. Archived, it is no longer offered and its talents keep it; there is no delete.",
    shape: {
      interestId: z
        .string()
        .min(1)
        .optional()
        .describe(`${handleDescribe('interestId')}`),
      kind: z
        .enum(INTEREST_KINDS)
        .optional()
        .describe('Required to create one, never changed after.'),
      label: z
        .string()
        .trim()
        .min(1)
        .max(80)
        .optional()
        .describe('Its French name. Required to create one.'),
      shortLabel: z
        .string()
        .trim()
        .min(1)
        .max(20)
        .optional()
        .describe(
          'Tech interests only, required to create one: the word the dev workspace shows, e.g. "IA" for "Intelligence artificielle".',
        ),
      emoji: z
        .string()
        .trim()
        .max(16)
        .nullable()
        .optional()
        .describe('Null removes it.'),
      archived: z
        .boolean()
        .optional()
        .describe(
          'True to archive it, false to unarchive it. Omit to leave it as it stands.',
        ),
    },
    run: (params) => writeInterest(params),
  }),

  write_mascot_line: defineWrite({
    repeat: {
      safe: false,
      because:
        'without mascotLineId every call adds another line, so keep the id it answers with; an update is safe to repeat',
    },
    destructive: true,
    openWorld: false,
    description: `Create, rewrite, date or archive one line EpiDuck says, common to every campus. Without mascotLineId it creates one at a moment; with it, only the fields you pass change. Lines are French and say "tu" to a talent, often a minor: short, warm, no developer jargon, never a reproach, never at the talent's expense. At most ${MASCOT_LINE_MAX} characters. There is no delete: archive it.`,
    shape: {
      mascotLineId: z
        .string()
        .min(1)
        .optional()
        .describe(handleDescribe('mascotLineId')),
      moment: z
        .enum(MASCOT_MOMENT_KEYS as [string, ...string[]])
        .optional()
        .describe(
          `${handleDescribe('mascotMomentKey')} Required to create one, never changed after.`,
        ),
      badgeKey: z
        .string()
        .min(1)
        .nullable()
        .optional()
        .describe(
          `${handleDescribe('badgeKey')} The badge a line of badgeEarned or badgeToEarn is about: required for those two moments, null for any other, never changed after. A badgeEarned line is said when the duck announces the badge to the talent who earns it, and again each time they click it in their collection, so it must read true on the day and a year later. A badgeToEarn line says exactly what earns it, as its condition does (the act, the number, where): a talent reads it to know what to do, and "encore quelques…" tells them nothing.`,
        ),
      text: z
        .string()
        .trim()
        .min(1)
        .optional()
        .describe(
          'The line as the talent reads it. May cite only the tokens its moment lists, e.g. {prenom}. Required to create one.',
        ),
      startsOn: z
        .string()
        .refine(isCalendarDay, 'A real calendar day, e.g. "2026-12-01".')
        .nullable()
        .optional()
        .describe(
          'First day the line is said, inclusive. Null for no start. Omit to leave it as it stands.',
        ),
      endsOn: z
        .string()
        .refine(isCalendarDay, 'A real calendar day, e.g. "2026-12-24".')
        .nullable()
        .optional()
        .describe(
          'Last day the line is said, inclusive. Null for no end. Omit to leave it as it stands.',
        ),
      archived: z
        .boolean()
        .optional()
        .describe(
          'True to archive it, false to unarchive it. Omit to leave it as it stands.',
        ),
    },
    run: (params) =>
      writeMascotLine(params as Parameters<typeof writeMascotLine>[0]),
  }),

  write_campus: defineWrite({
    repeat: { safe: true },
    destructive: true,
    openWorld: false,
    description:
      'Create a campus or change its configuration, by name: an unknown name creates one, otherwise only the fields you pass change. remove deletes one, refused while anything references it.',
    shape: {
      campus: z
        .string()
        .trim()
        .min(2)
        .max(80)
        .describe('Campus name, e.g. "Lille".'),
      rename: z
        .string()
        .trim()
        .min(2)
        .max(80)
        .optional()
        .describe('A new name for an existing campus.'),
      externalName: z
        .string()
        .trim()
        .min(1)
        .max(120)
        .nullable()
        .optional()
        .describe(
          'Its name in Salesforce, which lets the sync serve it. Null stops it.',
        ),
      timezone: z
        .string()
        .min(1)
        .optional()
        .describe('IANA time zone. Defaults to Europe/Paris.'),
      departement: z
        .string()
        .trim()
        .min(1)
        .max(3)
        .nullable()
        .optional()
        .describe(
          'INSEE département code, e.g. "59": it sets the holidays shown.',
        ),
      contactAddress: z
        .email()
        .nullable()
        .optional()
        .describe('The contact address transactional mails quote.'),
      remove: z.literal(true).optional().describe('Delete the campus.'),
    },
    run: (params) => writeCampus(params),
  }),

  write_admin_digest_recipient: defineWrite({
    repeat: { safe: true },
    destructive: true,
    openWorld: false,
    description:
      'Choose whether one admin receives the weekly admin digest, from the next Monday on. Only an admin account can, since its links need a staff session; one who loses the role stops receiving it with nothing to undo.',
    shape: {
      address: z.string().min(1).describe(handleDescribe('adminAddress')),
      receivesDigest: z
        .boolean()
        .describe('true to send it to this admin, false to stop.'),
    },
    run: (params) => writeAdminDigestRecipient(params),
  }),

  ops_retry_pdf_job: defineWrite({
    repeat: {
      safe: true,
      because: 'a document already generated is refused rather than rebuilt',
    },
    destructive: true,
    openWorld: false,
    description:
      'Regenerate one onboarding document that failed or got stuck. Sends no message to anyone, it only rebuilds a file. Answers with the resulting state, including the error if it failed again.',
    shape: {
      jobId: z.string().min(1).describe(handleDescribe('pdfJobId')),
    },
    run: (params) => retryPdfJob(params),
  }),

  write_sync_source: defineWrite({
    repeat: {
      safe: true,
      because:
        'this is an upsert on the campaign id, so the same call twice leaves the same row',
    },
    destructive: true,
    openWorld: false,
    description: `Add a Salesforce campaign to the synchronised perimeter, move it to another campus, rename it, or switch it off. Switching off sets a flag, it deletes nothing, so it can be switched back on. Adding one requires both campus and kind; changing an existing one only sends what changes. Takes effect at ${NEXT_WORKER_WAKE_UP}.`,
    shape: {
      salesforceCampaignId: z
        .string()
        .min(1)
        .describe(
          `Salesforce campaign id, 15 or 18 alphanumeric characters, copied from the campaign URL in Salesforce. ${handleDescribe('salesforceCampaignId')}`,
        ),
      kind: z
        .enum(['parent', 'orphan'])
        .optional()
        .describe(
          'How to expand this campaign. "parent" syncs every child campaign under it, re-resolved on every run, so a new event created under it in Salesforce appears on its own; "orphan" syncs this campaign alone. Required when adding a campaign, optional when changing one.',
        ),
      campus: z
        .string()
        .min(1)
        .optional()
        .describe(
          'Campus name as it appears in the answers, e.g. "Lille". Required when adding a campaign, optional when changing one.',
        ),
      enabled: z
        .boolean()
        .optional()
        .describe(
          'Whether the worker is served this campaign. Set false to stop syncing it without losing the configuration.',
        ),
      label: z
        .string()
        .optional()
        .describe(
          'What a human calls this campaign, so the list reads as something other than a column of Salesforce ids. Never sent to the worker.',
        ),
    },
    run: (params) => writeSyncSource(params),
  }),

  write_sync_member_status: defineWrite({
    repeat: { safe: true, because: 'an upsert on the word' },
    destructive: true,
    openWorld: false,
    description:
      'Add a Salesforce member status to the words Jump knows, or change whether newly created events show it and count it as a visit. A word Jump does not know is masked everywhere and reported by stats_sync_health; adding it stops the report but shows it on no existing event: write_event_config or bulk_event_config does that. Nothing is ever deleted.',
    shape: {
      memberStatus: z
        .string()
        .min(1)
        .describe(
          `${handleDescribe('sfStatus')} Stored trimmed and upper-cased, the way the sync stores it.`,
        ),
      shownByDefault: z
        .boolean()
        .optional()
        .describe(
          'Whether an event the sync creates from now on starts by showing this status. Defaults to false for a new word; existing events are never changed by it.',
        ),
      attestsByDefault: z
        .boolean()
        .optional()
        .describe(
          'Whether an event the sync creates from now on counts this status as a visit (MET). Only a word shown by default can. Defaults to false for a new word; existing events keep theirs.',
        ),
    },
    run: (params) => writeSyncMemberStatus(params),
  }),

  write_sync_cadence: defineWrite({
    repeat: { safe: true, because: 'the same value twice is the same row' },
    destructive: true,
    openWorld: false,
    description: `How often one synchronisation pass runs, in minutes. The incremental pass keeps data fresh; the full pass is the only one that detects a member removed in Salesforce, so spacing it out delays deletions. For one pass now, use ops_request_sync: a lowered cadence stays until someone raises it. Takes effect at ${NEXT_WORKER_WAKE_UP}.`,
    shape: {
      mode: z
        .enum(['full', 'incremental'])
        .describe(
          'Which pass to set. "incremental" pulls only the campaigns Salesforce reports as changed; "full" pulls the whole perimeter and is what notices a deletion.',
        ),
      intervalMinutes: z.coerce
        .number()
        .int()
        .min(SYNC_CADENCE_MIN_MINUTES)
        .max(SYNC_CADENCE_MAX_MINUTES)
        .describe(
          `Minutes between two passes of this kind. The floor is the worker's wake-up interval (${SYNC_WORKER_TICK_MINUTES} min): less would not run any more often.`,
        ),
    },
    run: (params) => writeSyncCadence(params),
  }),

  ops_request_sync: defineWrite({
    repeat: {
      safe: true,
      because: 'asking again before it runs still yields one pass',
    },
    destructive: true,
    openWorld: false,
    description: `Ask the synchronisation worker for one pass of the given kind at ${NEXT_WORKER_WAKE_UP}, without changing any cadence. Use it when someone needs a change made in Salesforce to reach Jump now rather than at the next scheduled pass. The request is satisfied by the first successful pass that starts after it, after which the configured cadences apply again with nothing to restore; a pass that fails leaves it pending. stats_sync_health shows whether a request is pending and what the worker will do next.`,
    shape: {
      mode: z
        .enum(['full', 'incremental'])
        .describe(
          'Which pass to ask for. "incremental" pulls only the campaigns Salesforce reports as changed, and is enough to see a modification; "full" pulls the whole perimeter and is the only pass that notices a member removed in Salesforce.',
        ),
    },
    run: (params) => requestSync(params),
  }),

  ops_release_prune_hold: defineWrite({
    repeat: {
      safe: true,
      because: 'releasing an already released hold changes nothing',
    },
    destructive: true,
    openWorld: false,
    description: `Confirm that the enrolments a full synchronisation pass held back on one event really are gone, so the next full pass deletes them. A full pass only deletes enrolments missing from Salesforce when the roster it received is complete; otherwise it keeps them and lists the event in stats_sync_health (prunesHeld). Use this when the campaign was genuinely emptied in Salesforce. Only a hold over an empty roster can be released: one over members Jump could not match is lifted once those contacts are completed in Salesforce, after which the next full pass prunes by itself. It deletes nothing by itself: the next full pass applies the deletions if the roster it receives is still empty. That pass comes at the full cadence; ops_request_sync with mode "full" brings it forward to ${NEXT_WORKER_WAKE_UP}. Refused when the event has no held deletions, or when the held roster was not empty.`,
    shape: {
      eventId: z.string().min(1).describe(handleDescribe('eventId')),
    },
    run: (params) => releasePruneHold(params),
  }),

  ops_resolve_schools: defineWrite({
    repeat: {
      safe: true,
      because:
        'a school that resolves drops out of the queue, one the directory still does not know is simply retried',
    },
    destructive: true,
    openWorld: true,
    description: `Retry the national directory lookup for high schools Jump only knows by a fallback name, so they stop being invisible in the reach figures. Touches at most ${SCHOOL_RESOLVE_LIMIT} per call.`,
    shape: {
      limit: z.coerce
        .number()
        .int()
        .min(1)
        .max(SCHOOL_RESOLVE_LIMIT)
        .optional()
        .describe(`How many to attempt. Defaults to ${SCHOOL_RESOLVE_LIMIT}.`),
    },
    run: (params) => resolveSchools(params),
  }),

  ops_reset_closing: defineWrite({
    repeat: {
      safe: true,
      because: 'a second call finds no closing and is refused',
    },
    destructive: true,
    openWorld: false,
    description:
      'Discard one closing so a fresh one can be conducted. Not reversible: the answers are deleted, not archived. The closing id is read off the admin closings page; no operation returns one. A reason is required and is kept in the trail.',
    shape: {
      closingId: z.string().min(1).describe(handleDescribe('closingId')),
      reason: z
        .string()
        .min(3)
        .describe('Why it is being discarded. Kept in the audit trail.'),
    },
    run: (params, ctx) =>
      resetClosingById({ ...params, actorUserId: ctx.actorUserId }),
  }),

  bulk_event_config: defineWrite({
    repeat: {
      safe: true,
      because:
        'an apply retried after it has landed is refused, since the digest no longer matches the world',
    },
    destructive: true,
    openWorld: false,
    twoStep: true,
    description: `Change the configuration of many events in one plan, named by eventIds or matched by a filter: their dev-workspace sections, the Salesforce statuses they show, their category, and whether they are activated (shown in the dev workspace and to their talents and parents). Patch semantics: only the fields you pass change. Call it without planDigest for the list of events that would change and how (events that cannot be shown are listed with what they lack, judged after the sections this call sets), then with the planDigest to apply it all in one transaction. At most ${BULK_EVENTS_LIMIT} events per call.`,
    shape: {
      eventIds: z
        .array(z.string().min(1))
        .min(1)
        .max(BULK_EVENTS_LIMIT)
        .optional()
        .describe(
          `${handleDescribe('eventId')} The events to change, when they are a hand-picked set rather than a filter. Not with campus, schoolYear or onlyUpcoming.`,
        ),
      campus,
      schoolYear,
      onlyUpcoming: z
        .boolean()
        .optional()
        .describe(
          'Leave past events alone. Recommended for sections and visibility; usually NOT wanted for a renamed status, whose old enrolments Salesforce rewrites too.',
        ),
      modules: z
        .array(z.string())
        .optional()
        .describe(
          `The complete set of sections every matching event will expose. One of: ${EVENT_MODULE_KEYS.join(', ')}. New sections get their default options; kept ones keep theirs.`,
        ),
      shownStatuses: z
        .array(z.string())
        .optional()
        .describe(
          `${handleDescribe('sfStatus')} The complete set of statuses every matching event will show, e.g. a preset's from config_event_templates. Not with showStatuses or hideStatuses.`,
        ),
      showStatuses: z
        .array(z.string())
        .optional()
        .describe(
          `${handleDescribe('sfStatus')} Statuses every matching event will show, on top of what each already shows. Made for a word Salesforce renamed: show the new one and hide the old one in one call.`,
        ),
      hideStatuses: z
        .array(z.string())
        .optional()
        .describe(
          `${handleDescribe('sfStatus')} Statuses every matching event will stop showing, and stop counting. Their enrolments stay synced and in Jump.`,
        ),
      attendanceStatuses: z
        .array(z.string())
        .optional()
        .describe(
          `${handleDescribe('sfStatus')} The complete set of statuses every matching event will count as a visit, e.g. a preset's from config_event_templates. Each must be shown there once the call applies. Not with attestStatuses or unattestStatuses.`,
        ),
      attestStatuses: z
        .array(z.string())
        .optional()
        .describe(
          `${handleDescribe('sfStatus')} Statuses every matching event will count as a visit, on top of what each already counts. Each must be shown there once the call applies.`,
        ),
      unattestStatuses: z
        .array(z.string())
        .optional()
        .describe(
          `${handleDescribe('sfStatus')} Statuses every matching event will stop counting as a visit. They stay shown.`,
        ),
      categoryKey: z
        .string()
        .min(1)
        .nullable()
        .optional()
        .describe(
          `${handleDescribe('eventCategoryKey')} The category every matching event will carry, e.g. a preset's from config_event_templates. Null removes it. An archived one is refused.`,
        ),
      visible: z
        .boolean()
        .optional()
        .describe(
          'True to show them in the dev workspace and to their talents and parents, false to hide them.',
        ),
      planDigest: z
        .string()
        .optional()
        .describe('Digest returned by the dry run. Omit to get a dry run.'),
    },
    run: (params) => bulkEventConfig(params),
  }),

  ops_api_usage: defineOperation({
    description: `This API's own call log, aggregated: how many calls over the window, how many were refused or failed, and the breakdown per operation, per token and per day. Also lists the catalogue operations nobody called, the ones with the highest refusal rate, and the operation names callers reached for that do not exist - the last two being where a question this API answers badly, or not at all, shows up - and how often a refused token got an answer within minutes, overall and per operation, which says whether a refusal's message told it what to do next. Window defaults to ${API_USAGE_DEFAULT_DAYS} days, ${API_USAGE_MAX_DAYS} maximum.`,
    shape: {
      days: z.coerce
        .number()
        .int()
        .min(1)
        .max(API_USAGE_MAX_DAYS)
        .optional()
        .describe(
          `How many days back to read. Defaults to ${API_USAGE_DEFAULT_DAYS}.`,
        ),
    },
    // The catalogue's own key list, read at call time. Annotated because the
    // reference is back into the object being defined, which TypeScript cannot
    // infer a return type through.
    run: (params): Promise<ApiUsage> =>
      getApiUsage(params, Object.keys(ADMIN_API_OPERATIONS)),
  }),

  stats_cohort_profile: defineOperation({
    leadership: true,
    description:
      'Who the talents in scope are: how many, the split by declared civilité and by school level, the share who finished the online sign-up, and the share who ever logged in. Every proportion is returned computed, with the denominator it used. Counts only, nobody is named.',
    shape: { schoolYear, campus, eventId },
    run: async (params) => getCohortProfile(await resolveScope(params)),
  }),

  stats_feature_usage: defineOperation({
    leadership: true,
    description:
      'Which features of Jump are actually used: per feature, the number of uses, the distinct people who used it in its busiest calendar month, the share of the population that could have, the last month it served, and its movement against the same months a year earlier. Every catalogued feature is listed whether or not it was used, because naming the ones nobody touches is the point. Ranked on distinct people, not on uses. Counts only, nobody is named.',
    shape: {
      schoolYear,
      campus,
      eventId,
      audience: usageAudience,
      space: usageSpace,
      days: usageDays,
      feature: usageFeature,
    },
    run: async ({ audience, space, days, feature, ...scope }) =>
      getFeatureUsage(await resolveScope(scope), {
        audience,
        space,
        days: days ? Number(days) : undefined,
        feature: assertUsageFeature(feature),
      }),
  }),

  stats_feature_adoption_gaps: defineOperation({
    leadership: true,
    description:
      'The actionable half of feature adoption: the features nobody used over the window, the features that served a year ago and serve nobody now, and the features exactly one campus uses. Three lists, because the three decisions differ. The second is the strong retire signal, since a feature that was never used may simply never have been found, while one that stopped being used was found and then abandoned; the third is a training question, not a removal one. The campus filter narrows the first two lists only: how many campuses use a feature is a national fact, so narrowing it to one campus would make it true of everything that campus uses.',
    shape: { schoolYear, campus, days: usageDays },
    run: async ({ days, ...scope }) =>
      getFeatureAdoptionGaps(await resolveScope(scope), {
        days: days ? Number(days) : undefined,
      }),
  }),

  stats_campus_feature_coverage: defineOperation({
    leadership: true,
    description:
      'Which campus uses what, ranked: one row per campus with how many of the measurable features it used, out of how many available, and its adoption rate. Pass a feature to compare that one feature across every campus, which is also the only way an actor count is returned, since people who use several features cannot be added up. Only features attached to a campus or an event appear, since an admin-space feature is national.',
    shape: { schoolYear, days: usageDays, feature: usageFeature },
    run: async ({ days, feature, ...scope }) =>
      getCampusFeatureCoverage(await resolveScope(scope), {
        days: days ? Number(days) : undefined,
        feature: assertUsageFeature(feature),
      }),
  }),

  ops_staff_activity: defineOperation({
    description:
      'Whether the team logs in at all: headcount with a role, accounts never opened, active in the last 7 days, inactive for over 30, and the median days since last activity, broken down per campus and per role. Nobody is named; open the members page for that.',
    shape: { campus },
    run: async (params) => getStaffActivity(await resolveScope(params)),
  }),

  stats_schools_reach: defineOperation({
    leadership: true,
    untrustedText: true,
    description: `Which high schools the platform reaches: how many distinct ones, how many départements they cover, the ${SCHOOLS_TOP_N} most represented with their share of the cohort, and how much of the cohort is attached to no identified school at all - split into the ones who named a school Jump could not match and the ones who named none, because those two are chased differently.`,
    shape: { schoolYear, campus, eventId },
    run: async (params) => getSchoolsReach(await resolveScope(params)),
  }),

  stats_interests_breakdown: defineOperation({
    leadership: true,
    description: `What the cohort says it is interested in, tech and non-tech ranked separately, capped at ${INTERESTS_TOP_N} each. Counts are declarations, not people: one talent can appear in several rows.`,
    shape: { schoolYear, campus, eventId },
    run: async (params) => getInterestsBreakdown(await resolveScope(params)),
  }),

  stats_talent_retention: defineOperation({
    leadership: true,
    description:
      'Whether talents come back: how many enrolled in one, two, three or more events of the scope, how many came more than once, and the average number of events per talent. Takes no event filter, since inside one event the answer can only be one.',
    shape: { schoolYear, campus },
    run: async (params) => getTalentRetention(await resolveScope(params)),
  }),

  stats_onboarding_velocity: defineOperation({
    description: `Whether the sign-up funnel is draining or stalling: completions per day over a window, the busiest day, and the median time a talent takes from being registered to finishing. Window defaults to ${VELOCITY_DEFAULT_DAYS} days, ${VELOCITY_MAX_DAYS} maximum.`,
    shape: {
      schoolYear,
      campus,
      eventId,
      days: z.coerce
        .number()
        .int()
        .min(1)
        .max(VELOCITY_MAX_DAYS)
        .optional()
        .describe(
          `How many days back to measure. Defaults to ${VELOCITY_DEFAULT_DAYS}.`,
        ),
    },
    run: async ({ days, ...scope }) =>
      getOnboardingVelocity(await resolveScope(scope), { days }),
  }),

  stats_compliance_status: defineOperation({
    description:
      'Where the paperwork stands: data charter accepted, internal rules signed by the talent and co-signed by their guardian, and the image-rights decision in three states. A refusal is a settled answer, not a missing signature, so the three states are never merged.',
    shape: { schoolYear, campus, eventId },
    run: async (params) => getComplianceStatus(await resolveScope(params)),
  }),

  stats_engagement: defineOperation({
    description:
      'How much the cohort uses the platform: how many earned experience points and their median, the split across the five Jump levels a talent sees (Explorer to Expert), minigame attempts and how many talents ever played, plus which games are in the daily rotation.',
    shape: { schoolYear, campus, eventId },
    run: async (params) => getEngagement(await resolveScope(params)),
  }),

  ops_emargement_coverage: defineOperation({
    description: `Whether the attendance register is being kept: for events that expose the émargement section, how many half-days exist, have elapsed and hold a mark, and the tally of recorded marks. Capped at ${EMARGEMENT_EVENTS_LIMIT} events in the per-event list.`,
    shape: {
      schoolYear,
      campus,
      eventId,
      since: since.describe(
        'ISO 8601 instant with offset: keeps only the events still under way then or later.',
      ),
    },
    run: async ({ since: at, ...scope }) =>
      getEmargementCoverage(await resolveScope(scope), sinceFilter(at)),
  }),

  ops_pdf_jobs_health: defineOperation({
    description: `State of the onboarding document queue: pending, processing, failed and succeeded, plus the jobs an admin can retry with their ids and ages. A job id identifies a document, never a person. Capped at ${PDF_JOBS_LIMIT} jobs.`,
    shape: { since },
    run: ({ since: at }) => getPdfJobsHealth(sinceFilter(at)),
  }),

  ops_account_deletion_queue: defineOperation({
    description:
      'Account deletion requests waiting for a decision, how many are past the delay Jump commits to, the age of the oldest, and how many were fulfilled or rejected in the last 30 days. Counts only, nobody is named.',
    shape: { since },
    run: ({ since: at }) => getAccountDeletionQueue(sinceFilter(at)),
  }),

  ops_sf_conflicts_summary: defineOperation({
    description:
      'Unresolved disagreements between Jump and Salesforce, grouped by the field they concern, split between real conflicts (both sides claim a value) and values Salesforce is simply missing. Counts only, no talent is identified. Takes no parameter.',
    shape: {},
    run: () => getSfConflictsSummary(),
  }),

  ops_broadcast_deliveries: defineOperation({
    description: `How bulk sends landed: recipients, sent, failed, pending and opens per broadcast and its campus, with delivery and open rates, and the open rate over every mail of the window. Counts only, never a recipient. Transactional mail (login codes, parent mails) is config_email_actions. Window defaults to ${BROADCASTS_DEFAULT_DAYS} days; capped at ${BROADCASTS_LIMIT} broadcasts in the list.`,
    shape: {
      days: z.coerce
        .number()
        .int()
        .min(1)
        .max(BROADCASTS_MAX_DAYS)
        .optional()
        .describe(
          `How many days back to read. Defaults to ${BROADCASTS_DEFAULT_DAYS}.`,
        ),
    },
    run: (params) => getBroadcastDeliveries(params),
  }),

  stats_closing_insights: defineOperation({
    leadership: true,
    description:
      'What the closings say: how they heard about us, what motivates them, which school specialities and tech domains they are heading for, how satisfied they were, whether they want to come back, and the team verdict. One distribution per question, plus how much of the cohort had a closing at all. A périmètre can mix several grids: a question several of them ask is aggregated once, and each carries the number of closings that actually asked it. No free text, nobody named.',
    shape: { schoolYear, campus, eventId },
    run: async (params) => getClosingInsights(await resolveScope(params)),
  }),

  stats_closing_question: defineOperation({
    leadership: true,
    description: `One question of the closing bank, in full: every answer with a count and a share, how many closings actually asked it against how many answered, and - when its answers carry a declared order - the share of favourable ones. Pass groupBy to get the same figures per campus, per event or per grid, already ranked. Grouping by grid is how a stage and a Coding Club are compared on the same question: the bank holds it once, so both formats fall into one distribution and this is what splits it back apart. A question whose options carry no order comes back unranked rather than ordered on an invented best, and a free-text question is refused. Capped at ${CLOSING_QUESTION_GROUPS_LIMIT} groups.`,
    shape: {
      // `questionKey`, not `question`: the handle registry is keyed by parameter
      // name across the whole catalogue, and `question` is already the feedback
      // form's question key. Spelling this one the same way published that this
      // read needs a value produced by `stats_feedback_results`. It is also the name the closing writes already
      // use for a bank key.
      questionKey: z
        .string()
        .min(1)
        .describe(handleDescribe('closingQuestionKey')),
      groupBy: z
        .enum(['campus', 'event', 'grid'])
        .optional()
        .describe(
          'Break the figures down per campus, per event or per closing grid, ranked. Omit to answer for the whole périmètre at once.',
        ),
      schoolYear,
      campus,
      eventId,
    },
    run: async ({ questionKey, groupBy, ...scope }) =>
      getClosingQuestion(await resolveScope(scope), { questionKey, groupBy }),
  }),

  stats_closing_testimonials: defineOperation({
    leadership: true,
    untrustedText: true,
    description: `Sentences students wrote about the event, word for word, from the one question each closing grid marks as quotable. Most recent first, no student identified. Default ${TESTIMONIALS_DEFAULT_LIMIT}, ${TESTIMONIALS_MAX_LIMIT} maximum.`,
    shape: {
      schoolYear,
      campus,
      eventId,
      limit: z.coerce
        .number()
        .int()
        .min(1)
        .max(TESTIMONIALS_MAX_LIMIT)
        .optional()
        .describe(
          `How many quotes to return. Defaults to ${TESTIMONIALS_DEFAULT_LIMIT}.`,
        ),
    },
    run: async ({ limit, ...scope }) =>
      getClosingTestimonials(await resolveScope(scope), { limit }),
  }),

  stats_feedback_results: defineOperation({
    leadership: true,
    description: `How the feedback forms of a périmètre were answered: per questionnaire, its id, how many responses, how many came from a Jump account against the public link, the response rate over the enrolments of the events it is attached to, and then every closed question with its stable key, its wording, and each of its answer options with a count and a share. Free-text answers are counted, never returned: student sentences meant to be quoted live in stats_closing_testimonials instead. Omit formId to get every questionnaire used in the périmètre, capped at ${FEEDBACK_FORMS_LIMIT}; pass one to narrow to it.`,
    shape: {
      formId: z
        .string()
        .min(1)
        .optional()
        .describe(
          'Narrow to one questionnaire, by the id this operation returns for each of them. Omit for all of them.',
        ),
      schoolYear,
      campus,
      eventId,
    },
    run: async ({ formId, ...scope }) =>
      getFeedbackResults(await resolveScope(scope), { formId }),
  }),

  stats_feedback_question: defineOperation({
    leadership: true,
    description: `One question of one feedback form, in full: every answer option in the form's own order with a count and a share, how many people answered it against how many answered the questionnaire, and - for a scale question, whose options run best to worst - the share of favourable answers. Pass groupBy to get the same figures per campus or per event, already ranked on that share. A question whose options carry no order returns no favourable share and no ranking, rather than an invented one. Capped at ${FEEDBACK_QUESTION_GROUPS_LIMIT} groups.`,
    shape: {
      formId: z.string().min(1).describe(handleDescribe('formId')),
      question: z.string().min(1).describe(handleDescribe('questionKey')),
      groupBy: z
        .enum(['campus', 'event'])
        .optional()
        .describe(
          'Break the figures down per campus or per event, ranked. Omit to answer for the whole périmètre at once.',
        ),
      schoolYear,
      campus,
      eventId,
    },
    run: async ({ formId, question, groupBy, ...scope }) =>
      getFeedbackQuestion(await resolveScope(scope), {
        formId,
        question,
        groupBy,
      }),
  }),
} as const;

export type AdminApiOperationName = keyof typeof ADMIN_API_OPERATIONS;

export const ADMIN_API_OPERATION_NAMES = Object.keys(
  ADMIN_API_OPERATIONS,
) as AdminApiOperationName[];

const entries = () =>
  Object.entries(ADMIN_API_OPERATIONS) as [
    AdminApiOperationName,
    AdminApiOperation,
  ][];

/**
 * Whether a tier may call an operation at all. The single expression of
 * `core ⊇ leadership`, read by the guard (which refuses) and by the MCP server
 * (which simply does not register the tool). Both, on purpose: hiding a tool is
 * how a model avoids asking, refusing the call is what makes it true.
 */
export function isOperationAllowedForTier(
  operation: AdminApiOperation,
  tier: AdminApiTier,
): boolean {
  return tier === 'core' || operation.leadership;
}

/**
 * Whether a credential's write capability admits an operation. The single
 * expression of that rule, read by the guard and by the MCP server like
 * {@link isOperationAllowedForTier}: a write needs the capability, and a read
 * that returns untrusted text needs its absence.
 */
export function isOperationAllowedForCapability(
  operation: AdminApiOperation,
  writeEnabled: boolean,
): boolean {
  return operation.kind === 'write'
    ? writeEnabled
    : !(operation.untrustedText && writeEnabled);
}

/** The operations a tier can call, in catalogue order. */
export function operationsForTier(
  tier: AdminApiTier,
): [AdminApiOperationName, AdminApiOperation][] {
  return entries().filter(([, op]) => isOperationAllowedForTier(op, tier));
}

/**
 * The operations a credential is *offered*: what the MCP server registers as
 * tools.
 *
 * Deliberately not the same question as "may they call it" (`guard.ts`), which
 * is answered per call. This one is about what a model is shown, and the rule is
 * that it is never shown something it would only ever be refused: a write tool
 * on a read-only token is noise that invites a failed attempt.
 */
export function operationsOfferedTo(credential: {
  tier: AdminApiTier;
  writeEnabled: boolean;
}): [AdminApiOperationName, AdminApiOperation][] {
  return operationsForTier(credential.tier).filter(([, op]) =>
    isOperationAllowedForCapability(op, credential.writeEnabled),
  );
}
