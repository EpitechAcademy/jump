/**
 * The events of a périmètre, one row each.
 *
 * The gap this closes is not a missing figure, it is a missing address. Every
 * other answer in this folder counts events; none of them lists them, so the id
 * that twelve operations take as a parameter was obtainable only from a list of
 * the events still to prepare (which by construction excluded anything already
 * visible), from a since-retired attendance rate (past events only) and from
 * `ops_emargement_coverage` (only where that section is on). An event that was
 * visible and had not happened yet - the most ordinary state an event can be in -
 * had its id in no read at all, and for a leadership token no non-past event id
 * existed anywhere. Asking "quels événements tourne-t-on en ce moment" is one
 * question, so it is one call.
 *
 * Two projections, one list, because the two tiers are asking different things.
 * The core team asks what still needs doing to an event, so it gets the
 * configuration state and what is missing. National leadership asks what is
 * running and how big it is, and has no business reading a configuration screen:
 * it gets identity, dates and enrolments. Varying the payload by tier inside one
 * operation was the alternative, and it makes an answer depend on who asked,
 * which no other entry in this catalogue does.
 *
 * Built on `scopedEvents`, so no query is added: the view model the admin events
 * cockpit renders already carries every field either projection needs.
 *
 * It is also the one list of the events still to prepare (`state: to_prepare`):
 * a second operation answering exactly that with fewer fields was retired, and
 * the weekly digest reads this. Which is why the order is the order of what to
 * act on rather than of the calendar: what is coming, soonest first, then what
 * is over, most recent first. The cap then keeps the rows that matter for every
 * filter, the list of events to prepare reads in order of urgency, and a past
 * event never pushes an upcoming one out of the page.
 */

import {
  EVENT_CONFIG_STATE_LABELS,
  activationBlockers,
  eventMissingConfig,
  isEventToPrepare,
  IMMINENT_WITHIN_DAYS,
  PREPARATION_HORIZONS,
  SOON_WITHIN_DAYS,
  type EventConfigState,
  type PreparationHorizon,
} from '#lib/domain/eventReadiness.ts';
import type { EventLifecycleStatus } from '#lib/domain/eventLifecycle.ts';
import type { EventModuleKey } from '#lib/domain/eventModules.ts';
import {
  HIDDEN_PARTICIPATION_DEFINITION,
  SYNCED_PARTICIPATION_DEFINITION,
  VISIBLE_PARTICIPATION_DEFINITION,
} from '#lib/domain/sfMemberStatus.ts';
import { metric, type Metric } from '#lib/server/adminApi/metrics.ts';
import { UnknownScopeError, type Scope } from '#lib/server/adminApi/scope.ts';
import { prisma } from '#lib/server/db.ts';
import type { AdminEventVM } from '#lib/server/services/events.ts';
import { hiddenEnrolmentsByEvent, scopedEvents } from './cohort';
import {
  sinceLabelFr,
  withSince,
  type SinceFilter,
  type WithSince,
} from './since';

/** Hard cap on the returned list, whatever the filters. */
export const EVENTS_LIST_LIMIT = 100;

/**
 * Which events the configuration list keeps. The three `EventConfigState` values
 * plus `to_prepare`, the readiness bucket: not past and not yet shown, which is
 * the one question the admin dashboard actually asks and is not a config state.
 */
export const EVENTS_LIST_STATES = [
  'shown',
  'ready',
  'unconfigured',
  'to_prepare',
] as const;
export type EventsListState = (typeof EVENTS_LIST_STATES)[number];

/** What both projections carry: which event this is, when, and how big. */
type EventIdentity = {
  eventId: string;
  /** The name the teams and the talents see: `publicName`, else the SF title. */
  event: string;
  campus: string;
  dateLabel: string;
  schoolYear: string;
  status: EventLifecycleStatus;
  participants: number;
};

/** The leadership row: identity only, no configuration state. */
export type EventDirectoryRow = EventIdentity;

/** The core row: identity plus everything the config wizard owns. */
export type EventConfigRow = EventIdentity & {
  /** Salesforce campaign name, the internal identifier. */
  salesforceName: string;
  /** The kind of event it is, or null when uncategorised. */
  category: { key: string; label: string } | null;
  configState: EventConfigState;
  configStateLabel: string;
  modules: EventModuleKey[];
  feedbackFormId: string | null;
  /** The Salesforce statuses the dev space shows for this event. */
  shownStatuses: string[];
  /** What is not filled in yet. Descriptive: see `activationBlockers`. */
  missing: string[];
  /** What actually stops it from being made visible. Empty = nothing does. */
  activationBlockers: string[];
  /** Synced into Jump but masked from the dev space, beside `participants`. */
  hiddenFromDevSpace: number;
  /** Everything Jump holds for the event, shown or masked. */
  syncedEnrolments: number;
  /** When the event arrived in Jump, synced or created by hand (ISO 8601). */
  addedAt: string;
  /** How soon it starts (`preparationHorizon`), or null once it is over. */
  horizon: PreparationHorizon | null;
};

/** The configuration answer: the list, plus how its events split by horizon. */
export type EventsConfigList = EventsList<EventConfigRow> & {
  byHorizon: Metric<Record<PreparationHorizon, number>>;
};

/** What the configuration list adds when asked `since` an instant. */
export type EventsConfigSince = {
  /** Events of the list that arrived in Jump at or after `since`. */
  addedSince: Metric;
};

export type EventsList<Row> = {
  filters: {
    schoolYear: string;
    campus: string;
    status: string;
    state: string;
    category: string;
  };
  events: Metric;
  list: Metric<Row[]>;
  truncated: boolean;
};

export type EventsListParams = {
  status?: EventLifecycleStatus;
  state?: EventsListState;
  /** Keep only the events of this category, archived or not. */
  categoryKey?: string;
};

/**
 * Refuses a category no event could carry, listing the ones that exist: an
 * unknown filter is a refusal, never an empty list that reads as « none ».
 */
async function assertCategoryExists(key: string): Promise<void> {
  const categories = await prisma.eventConfig_Category.findMany({
    select: { key: true },
    orderBy: { key: 'asc' },
  });
  if (!categories.some((category) => category.key === key)) {
    throw new UnknownScopeError(
      `Catégorie « ${key} » introuvable. Les clés existantes sont : ${categories.map((c) => c.key).join(', ')}.`,
    );
  }
}

const identityOf = (event: AdminEventVM): EventIdentity => ({
  eventId: event.id,
  event: event.displayName,
  campus: event.campusName,
  dateLabel: event.dateLabel,
  schoolYear: event.schoolYearLabel,
  status: event.status,
  participants: event.participations,
});

const HORIZON_DEFINITION = `« horizon » dit dans combien de temps l'événement commence, en jours calendaires dans le fuseau horaire du campus : imminent s'il est en cours ou commence dans les ${IMMINENT_WITHIN_DAYS} jours, soon dans les ${SOON_WITHIN_DAYS} jours, later au-delà, et null s'il est terminé.`;

const IDENTITY_DEFINITION =
  "Un événement par ligne : d'abord ceux à venir ou en cours, du plus proche au plus lointain, puis ceux qui sont terminés, du plus récent au plus ancien. « eventId » est l'identifiant à passer aux opérations qui prennent un événement en filtre. « event » est le nom que voient les équipes et les talents. « status » vaut upcoming (à venir), ongoing (en cours) ou past (terminé), calculé dans le fuseau horaire du campus.";

/**
 * What is coming first, soonest first; then what is over, most recent first.
 * See the header for why the list is not in calendar order.
 */
function byActionability(a: AdminEventVM, b: AdminEventVM): number {
  const aPast = a.status === 'past';
  const bPast = b.status === 'past';
  if (aPast !== bPast) return aPast ? 1 : -1;
  return aPast ? b.dateTs - a.dateTs : a.dateTs - b.dateTs;
}

/** The rows a scope selects, filtered and capped once for both projections. */
async function selectEvents(
  scope: Scope,
  params: EventsListParams,
): Promise<{ matching: AdminEventVM[]; page: AdminEventVM[] }> {
  if (params.categoryKey !== undefined) {
    await assertCategoryExists(params.categoryKey);
  }
  const { events } = await scopedEvents(scope);

  const matching = events
    .filter((event) => {
      if (params.status && event.status !== params.status) return false;
      if (
        params.categoryKey !== undefined &&
        event.category?.key !== params.categoryKey
      ) {
        return false;
      }
      if (!params.state) return true;
      if (params.state === 'to_prepare') return isEventToPrepare(event);
      return event.configState === params.state;
    })
    .sort(byActionability);

  return { matching, page: matching.slice(0, EVENTS_LIST_LIMIT) };
}

function labels(scope: Scope, params: EventsListParams) {
  return {
    schoolYear: scope.schoolYear ?? 'toutes',
    campus: scope.campus?.name ?? 'tous',
    status: params.status ?? 'tous',
    state: params.state ?? 'tous',
    category: params.categoryKey ?? 'toutes',
  };
}

const countDefinition =
  "Événements du périmètre, après application des filtres. C'est le total : la liste ci-dessous peut être plus courte, « truncated » dit alors que le plafond a été atteint.";

/**
 * The configuration answer: what each event is, where it stands, and what is
 * still owed on it before its cohort arrives.
 */
export async function getEventsConfigList<F extends SinceFilter = SinceFilter>(
  scope: Scope = {},
  params: EventsListParams = {},
  filters?: F,
): Promise<WithSince<EventsConfigList, EventsConfigSince, F>> {
  const { matching, page } = await selectEvents(scope, params);
  const hidden = await hiddenEnrolmentsByEvent(page.map((event) => event.id));
  const byHorizon = Object.fromEntries(
    PREPARATION_HORIZONS.map((h) => [
      h,
      matching.filter((event) => event.horizon === h).length,
    ]),
  ) as Record<PreparationHorizon, number>;

  const answer: EventsConfigList = {
    filters: labels(scope, params),
    events: metric(matching.length, countDefinition),
    list: metric(
      page.map((event) => {
        const masked = hidden.get(event.id) ?? 0;
        return {
          ...identityOf(event),
          salesforceName: event.titre,
          category: event.category && {
            key: event.category.key,
            label: event.category.label,
          },
          configState: event.configState,
          configStateLabel: EVENT_CONFIG_STATE_LABELS[event.configState],
          modules: event.modules,
          feedbackFormId: event.feedbackFormId || null,
          shownStatuses: event.shownStatuses,
          missing: eventMissingConfig(event),
          activationBlockers: activationBlockers(event),
          hiddenFromDevSpace: masked,
          syncedEnrolments: event.participations + masked,
          addedAt: new Date(event.createdTs).toISOString(),
          horizon: event.horizon,
        };
      }),
      `${IDENTITY_DEFINITION} « configState » est l'état affiché par la page Événements de l'espace admin : unconfigured (aucune section activée), ready (configuré mais masqué) ou shown (activé : visible dans l'espace dev, et par ses talents et leurs parents). « missing » liste ce qui n'est pas renseigné, y compris ce qui n'empêche rien ; « activationBlockers » liste ce qui empêche vraiment de le rendre visible, et une liste vide veut dire qu'un simple basculement suffit. « category » est sa catégorie (« key », la clé que prend write_event_config, et « label », son libellé), ou null s'il n'en a pas. « shownStatuses » liste les statuts Salesforce dont l'espace dev affiche les inscriptions sur cet événement. « participants » compte les inscriptions, ${VISIBLE_PARTICIPATION_DEFINITION}. « hiddenFromDevSpace » compte les ${HIDDEN_PARTICIPATION_DEFINITION} « syncedEnrolments » compte les ${SYNCED_PARTICIPATION_DEFINITION} « addedAt » est la date à laquelle l'événement est arrivé dans Jump, par la synchronisation Salesforce ou créé à la main. ${HORIZON_DEFINITION} Limité à ${EVENTS_LIST_LIMIT} lignes.`,
    ),
    byHorizon: metric(
      byHorizon,
      `Ces événements répartis selon leur « horizon », comptés sur le total et non sur la liste plafonnée : ${HORIZON_DEFINITION}`,
    ),
    truncated: matching.length > EVENTS_LIST_LIMIT,
  };
  // Counted over every match, not over the capped page, like `events`.
  return withSince(answer, filters, (since) => ({
    addedSince: metric(
      matching.filter((event) => event.createdTs >= since.getTime()).length,
      `Parmi ces événements, ceux arrivés dans Jump depuis ${sinceLabelFr(since)}, par la synchronisation Salesforce ou créés à la main. Compté sur le total, pas sur la liste plafonnée.`,
    ),
  }));
}

/**
 * The steering answer: which events exist on the périmètre, when, and how many
 * people they drew. No configuration state: this tier does not run the wizard.
 */
export async function getEventsDirectory(
  scope: Scope = {},
  params: EventsListParams = {},
): Promise<EventsList<EventDirectoryRow>> {
  const { matching, page } = await selectEvents(scope, params);

  return {
    filters: labels(scope, params),
    events: metric(matching.length, countDefinition),
    list: metric(
      page.map(identityOf),
      `${IDENTITY_DEFINITION} « participants » compte les inscriptions, ${VISIBLE_PARTICIPATION_DEFINITION} : c'est le nombre d'inscrits, pas le nombre de personnes venues. Limité à ${EVENTS_LIST_LIMIT} lignes.`,
    ),
    truncated: matching.length > EVENTS_LIST_LIMIT,
  };
}
