/**
 * Configuration state, read back: one event in full, where events stand campus
 * by campus, and the two catalogues (feedback forms, event presets) whose ids the write
 * operations need.
 *
 * That last point is why the catalogues are here at all rather than "nice to
 * have". This tier hands out no ids a caller could not otherwise obtain, so a
 * write that takes a form id or a preset name is unusable until something
 * returns them. A read that exists to make a write addressable is part of the
 * write's design, not padding.
 *
 * Everything is built on `EventService.listAdminEvents`, the same view model the
 * admin events cockpit renders, so readiness means on this API exactly what it
 * means on the screen.
 */

import type { WorkshopLevel } from '@prisma/client';
import { prisma } from '#lib/server/db.ts';
import {
  EventService,
  eventHeroOf,
  eventWorkshopsOf,
  jumpOwnedFields,
  type EventHeroState,
  type EventWorkshopState,
} from '#lib/server/services/events.ts';
import { EventConfigTemplateService } from '#lib/server/services/eventConfigTemplates.ts';
import { EventCategoryService } from '#lib/server/services/eventCategories.ts';
import type { EventCategoryView } from '#lib/domain/eventCategory.ts';
import {
  EVENT_MODULE_DEFS,
  EVENT_MODULE_KEYS,
  type EventModuleKey,
} from '#lib/domain/eventModules.ts';
import {
  EVENT_CONFIG_STATE_LABELS,
  EVENT_CONFIG_STATE_HINTS,
  eventMissingConfig,
} from '#lib/domain/eventReadiness.ts';
import { getStaffRoleLabel } from '#lib/domain/staff.ts';
import { academieOf, departementName } from '#lib/domain/school.ts';
import {
  EMAIL_ACTIONS,
  EMAIL_ACTION_KEYS,
  missingRequiredVariables,
  type EmailActionKey,
} from '#lib/domain/emailActions.ts';
import {
  HIDDEN_PARTICIPATION_DEFINITION,
  SYNCED_PARTICIPATION_DEFINITION,
  VISIBLE_PARTICIPATION_DEFINITION,
} from '#lib/domain/sfMemberStatus.ts';
import { metric, type Metric } from '#lib/server/adminApi/metrics.ts';
import {
  ATTENDED_DEFINITION,
  attendedBeforeWhere,
} from '#lib/domain/attendance.ts';
import { CERTIFICATE_TOKENS } from '#lib/domain/diplomas.ts';
import {
  eventMoments,
  momentOutsideEvent,
  type WorkshopCoverKind,
} from '#lib/domain/workshops.ts';
import {
  catalogueGaps,
  type CatalogueGap,
} from '#lib/domain/workshopCatalogue.ts';
import {
  WorkshopCatalogueService,
  type WorkshopDomainListItem,
} from '#lib/server/services/workshopCatalogue.ts';
import { toDateKey } from '#lib/domain/planningTime.ts';
import { eventDisplayName } from '#lib/domain/event.ts';
import { pointedEventShown } from '#lib/domain/talentHome.ts';
import { UnknownScopeError, type Scope } from '#lib/server/adminApi/scope.ts';
import { handleProvenanceFr } from '#lib/server/adminApi/handles.ts';
import { STRUCTURE_LOCKED_MESSAGE } from '#lib/domain/feedbackForms/authoring.ts';
import {
  readFeedbackFormContent,
  type FeedbackFormContent,
} from '#lib/server/feedbackForms/content.ts';
import { feedbackFormPreviewLink } from '#lib/server/feedbackForms.ts';
import {
  MASCOT_LINE_MAX,
  MASCOT_MOMENT_KEYS,
  MASCOT_MOMENTS,
  MASCOT_TOKENS,
} from '#lib/domain/mascot.ts';
import {
  MASCOT_LINE_SELECT,
  mascotLineState,
  type MascotLineState,
} from '#lib/server/adminApi/writes/mascot.ts';
import {
  BADGE_COUNTER_KEYS,
  BADGE_COUNTERS,
  BADGE_FILTERS,
  badgeGroupRank,
} from '#lib/domain/badges.ts';
import {
  BADGE_STATE_SELECT,
  badgeCoverage,
  badgeState,
  type BadgeCoverage,
  type BadgeState,
} from '#lib/server/adminApi/writes/badges.ts';
import { hiddenEnrolmentsByEvent, scopedEvents, scopeLabels } from './cohort';
import {
  eventStateCounts,
  moduleUsage,
  summariseEvents,
  type EventStateCounts,
  type EventsSummary,
  type ModuleRow,
} from './eventsOverview';

// ── The certificate catalogue ────────────────────────────────────────────────

export type DiplomaTemplateRow = {
  templateId: string;
  code: string;
  label: string;
  pageWidthPx: number;
  pageHeightPx: number;
  attachedEvents: number;
};

/** The design itself, returned only when one certificate is asked for by code. */
export type DiplomaTemplateDesign = {
  styleCss: string;
  bodyHtml: string;
};

export type DiplomaTemplates = {
  templates: Metric<DiplomaTemplateRow[]>;
  design: Metric<DiplomaTemplateDesign | null>;
  placeholders: Metric<{ token: string; description: string }[]>;
  authoring: Metric<string[]>;
};

/**
 * What an author needs to know to write a design, returned rather than documented
 * elsewhere: the same reason `scopeVocabulary` ships the campus names, namely that
 * discovery should not have to be a deliberate error.
 */
const AUTHORING_CONTRACT = [
  "« bodyHtml » est le contenu d'UNE page, répété pour chaque inscrit ; « styleCss » est inséré une seule fois dans l'en-tête du document. Ne mettez pas de balise <style> dans bodyHtml : répéter la feuille de style à chaque page est ce qui a déjà fait expirer un rendu de 200 pages.",
  'Le document est rendu sans aucun accès réseau. Aucune image, police ou feuille de style distante ne peut être chargée : utilisez des data: URI. Les polices de la charte sont déjà là (Anton pour les titres, IBM Plex Sans pour le texte, en romain et en italique).',
  "Les éléments décoratifs (formes, cadres, sceaux, personnages, motifs) se dessinent en SVG, directement dans bodyHtml : tracés, dégradés, masques, filtres, <use> de ses propres id, et texte, qui reçoit les polices de la charte. Préférez-le aux formes construites en CSS (clip-path, ombres empilées, dégradés répétés) : c'est plus court à écrire et plus léger à imprimer. Pas de <foreignObject>, d'animation, de script ni de référence externe.",
  "Chaque enregistrement indique ce qu'une page ajoute au PDF exporté et le poids du fichier pour une grande cohorte. Rien n'est refusé sur ce poids, mais un effet que l'impression convertit en image (flou, filtre, ombre floue) se paie à chaque page : quand le rendu est équivalent, préférez un dégradé ou un SVG.",
  'Le logo Epitech est disponible en CSS via var(--epitech-logo), à utiliser comme background-image. Sa taille est à vous.',
  'Les signatures du campus sont posées par le repère {signatures}, qui produit un bloc par signataire avec les classes sig-block, sig-img, sig-img-0 (puis 1, 2...), sig-line, sig-name et sig-role. Le style de ces classes vous appartient ; les images, non.',
  'La pagination et la taille de page sont appliquées APRÈS votre CSS et ne peuvent pas être surchargées : réglez les dimensions avec pageWidthPx et pageHeightPx (1123x794 pour un A4 paysage). Utilisez la classe .page si vous devez peindre le fond de la page.',
  "Le titre du document fait partie du design : écrivez-le dans bodyHtml. Le champ « label » ne sert qu'à nommer le certificat pour les équipes et le fichier téléchargé.",
];

export async function getDiplomaTemplates(params: {
  code?: string;
}): Promise<DiplomaTemplates> {
  const rows = await prisma.diploma_Template.findMany({
    orderBy: { label: 'asc' },
    select: {
      id: true,
      code: true,
      label: true,
      pageWidthPx: true,
      pageHeightPx: true,
      _count: { select: { events: true } },
    },
  });

  // Asked for one certificate: hand back its design so it can be edited rather
  // than rewritten from scratch. Withheld from the list, where N designs would be
  // tens of kilobytes nobody asked for.
  let design: DiplomaTemplateDesign | null = null;
  if (params.code) {
    const wanted = await prisma.diploma_Template.findUnique({
      where: { code: params.code },
      select: { styleCss: true, bodyHtml: true },
    });
    if (!wanted) {
      throw new UnknownScopeError(
        `Certificat « ${params.code} » introuvable. Les codes existants sont : ${rows.map((r) => r.code).join(', ')}.`,
      );
    }
    design = wanted;
  }

  return {
    templates: metric(
      rows.map((t) => ({
        templateId: t.id,
        code: t.code,
        label: t.label,
        pageWidthPx: t.pageWidthPx,
        pageHeightPx: t.pageHeightPx,
        attachedEvents: t._count.events,
      })),
      "Les certificats que Jump sait délivrer. « label » est le nom que voient les équipes et qui nomme le fichier téléchargé, « code » la clé stable à passer à write_diploma_template pour le modifier, « templateId » l'identifiant à passer à write_event_config (diplomaTemplateId) pour le rattacher à un événement, et « attachedEvents » le nombre d'événements qui le délivrent aujourd'hui.",
    ),
    design: metric(
      design,
      "Le design du certificat demandé par « code » : sa feuille de style et le contenu d'une page. Null si aucun code n'a été demandé. C'est ce qu'il faut relire avant de modifier un certificat existant, pour repartir de l'existant au lieu de le réécrire.",
    ),
    placeholders: metric(
      // A list rather than an object keyed by token name: a payload with a key
      // called `nom` or `prenom` is precisely what the no-PII guard flags, and
      // it is right to - a field with that name is where somebody's identity
      // would sit. Here they are values, which is also the shape every other
      // list in this tier uses.
      Object.entries(CERTIFICATE_TOKENS).map(([token, description]) => ({
        token,
        description,
      })),
      "Les repères utilisables dans « bodyHtml », sous la forme {nom_du_repère}, et ce que chacun remplace. Un repère mal orthographié fait refuser l'enregistrement, parce qu'il s'imprimerait tel quel sur le document.",
    ),
    authoring: metric(
      AUTHORING_CONTRACT,
      "Les contraintes du gabarit dans lequel un design est inséré. Un design qui les ignore est refusé à l'enregistrement, ou sort visuellement faux.",
    ),
  };
}

// ── One event, in full ───────────────────────────────────────────────────────

export type ModuleState = {
  module: EventModuleKey;
  label: string;
  enabled: boolean;
  /** Sub-options as stored, defaulted; null when the module is off. */
  settings: unknown;
};

export type EventDetail = {
  event: Metric<{
    id: string;
    salesforceName: string;
    publicName: string | null;
    cohortNoun: string | null;
    campus: string;
    dateLabel: string;
    startTime: string | null;
    schoolYear: string;
    status: string;
    syncedFromSalesforce: boolean;
  }>;
  category: Metric<EventCategoryView | null>;
  configState: Metric<{ state: string; label: string; hint: string }>;
  missing: Metric<string[]>;
  modules: Metric<ModuleState[]>;
  feedbackForm: Metric<{ id: string; title: string; status: string } | null>;
  certificate: Metric<{
    templateId: string;
    code: string;
    label: string;
  } | null>;
  closingGrid: Metric<{
    templateId: string;
    key: string;
    label: string;
  } | null>;
  workshops: Metric<EventWorkshopState[]>;
  workshopsOutsideEvent: Metric<
    { slug: string; day: string; slot: string | null; because: string }[]
  >;
  signupUrl: Metric<string | null>;
  highlightedBy: Metric<string[]>;
  hero: Metric<EventHeroState>;
  shownStatuses: Metric<string[]>;
  attendanceStatuses: Metric<string[]>;
  attended: Metric;
  participants: Metric;
  hiddenFromDevSpace: Metric;
  syncedEnrolments: Metric;
};

export async function getEventDetail(eventId: string): Promise<EventDetail> {
  const all = await EventService.listAdminEvents();
  const event = all.find((e) => e.id === eventId);
  if (!event) {
    throw new UnknownScopeError(
      `Événement « ${eventId} » introuvable. ${handleProvenanceFr('eventId')}`,
    );
  }

  const form = event.feedbackFormId
    ? await prisma.feedback_Form.findUnique({
        where: { id: event.feedbackFormId },
        select: { id: true, title: true, status: true },
      })
    : null;

  const certificate = event.diplomaTemplateId
    ? await prisma.diploma_Template.findUnique({
        where: { id: event.diplomaTemplateId },
        select: { id: true, code: true, label: true },
      })
    : null;

  const closingGrid = event.closingTemplateId
    ? await prisma.closing_Template.findUnique({
        where: { id: event.closingTemplateId },
        select: { id: true, key: true, label: true },
      })
    : null;

  const workshops = await eventWorkshopsOf(event.id);
  const hero = await eventHeroOf(event.id);
  const { signupUrl, highlightedBy, ...days } =
    await prisma.event.findUniqueOrThrow({
      where: { id: event.id },
      select: {
        signupUrl: true,
        date: true,
        endDate: true,
        startMinutes: true,
        campus: { select: { timezone: true } },
        highlightedBy: {
          select: { campus: { select: { name: true } } },
          orderBy: { campus: { name: 'asc' } },
        },
      },
    });
  const moments = eventMoments(days, days.campus.timezone);
  const workshopsOutsideEvent = workshops.flatMap(({ slug, day, slot }) => {
    const outside = momentOutsideEvent({ day, slot }, moments);
    return outside && day
      ? [
          {
            slug,
            day,
            slot,
            because:
              outside === 'day'
                ? `Le ${day} n'est plus un jour de l'événement.`
                : `L'événement ne commence plus que l'après-midi du ${day}.`,
          },
        ]
      : [];
  });

  const hidden = (await hiddenEnrolmentsByEvent([event.id])).get(event.id) ?? 0;
  const attended = await prisma.participation.count({
    where: { eventId: event.id, ...attendedBeforeWhere(new Date()) },
  });

  return {
    event: metric(
      {
        id: event.id,
        salesforceName: event.titre,
        ...jumpOwnedFields(event),
        campus: event.campusName,
        dateLabel: event.dateLabel,
        schoolYear: event.schoolYearLabel,
        status: event.status,
        syncedFromSalesforce: event.synced,
      },
      "Identité de l'événement. « salesforceName » est le nom de la campagne Salesforce, « publicName » celui que voient les équipes et les talents ; null, ce dernier laisse place au premier pour les équipes, et l'accueil d'un talent ne nomme pas l'événement. « dateLabel » donne les jours de début et de fin, ceux de la campagne Salesforce : ils se corrigent dans Salesforce, pas dans Jump. « startTime », l'heure d'arrivée, appartient à Jump : Salesforce ne la fournit pas. « publicName », « cohortNoun » et « startTime » valent null quand ils ne sont pas renseignés, et c'est null qui les retire dans write_event_config.",
    ),
    category: metric(
      event.category,
      "La catégorie de l'événement (Coding Club, Stage, Camp...), ou null s'il n'en a pas. Elle donne sa couleur au calendrier et au parcours du talent, marque l'événement d'une étoile dans ce parcours quand elle est un événement clé (« keyEvent »), et compte pour les badges, sans rien changer d'autre : ce sont les sections qui décident des pages de l'événement. « key » est la clé à passer à write_event_config (categoryKey). « archived » vaut vrai pour une catégorie archivée : l'événement la garde, mais elle n'est plus donnée à un autre.",
    ),
    configState: metric(
      {
        state: event.configState,
        label: EVENT_CONFIG_STATE_LABELS[event.configState],
        hint: EVENT_CONFIG_STATE_HINTS[event.configState],
      },
      "État de configuration de l'événement, tel que l'affiche la page Événements de l'espace admin.",
    ),
    missing: metric(
      eventMissingConfig(event),
      "Ce qu'il reste à faire pour que l'événement soit activé, donc visible dans l'espace dev et par ses talents et leurs parents. Liste vide = rien ne manque.",
    ),
    modules: metric(
      EVENT_MODULE_KEYS.map((key) => ({
        module: key,
        label: EVENT_MODULE_DEFS[key].label,
        enabled: event.modules.includes(key),
        settings: event.moduleSettings[key] ?? null,
      })),
      "Les sections de l'espace dev, activées ou non, avec leurs sous-options. Une section désactivée n'apparaît pas du tout pour les équipes sur cet événement.",
    ),
    feedbackForm: metric(
      form,
      "Le formulaire de bilan rattaché à cet événement, ou null s'il n'y en a pas : la section bilan reste alors masquée. Un formulaire en brouillon est rattaché mais ne peut pas encore recevoir de réponse.",
    ),
    certificate: metric(
      certificate
        ? {
            templateId: certificate.id,
            code: certificate.code,
            label: certificate.label,
          }
        : null,
      "Le certificat que cet événement délivre depuis la page Inscrits, une page par inscrit, ou null s'il n'en délivre aucun : le bouton de génération est alors absent. « templateId » est l'identifiant à passer à write_event_config (diplomaTemplateId).",
    ),
    closingGrid: metric(
      closingGrid
        ? {
            templateId: closingGrid.id,
            key: closingGrid.key,
            label: closingGrid.label,
          }
        : null,
      "La grille de questions des closings de cet événement, ou null s'il n'en tient aucune. « templateId » est l'identifiant à passer à write_event_config (closingTemplateId).",
    ),
    workshops: metric(
      workshops,
      "Les activités en ligne que cet événement propose, dans l'ordre où un talent les voit, sous la forme exacte que prend write_event_config (« workshops ») : cette liste y remplace la liste entière, donc pour en ajouter ou en retirer une, renvoyez celle-ci modifiée. « labelOverride » est le nom qu'il lui donne à la place de celui du catalogue (null s'il garde ce dernier). « day » est le seul jour de l'événement où il la propose (AAAA-MM-JJ, null pour tous ses jours) et « slot » la demi-journée de ce jour (morning, afternoon à partir de 13 h, null pour la journée entière) : des activités proposées au même moment sont présentées au talent comme un choix. Le nom du catalogue et l'instance qui la sert sont dans config_workshops. Liste vide si l'événement n'en propose aucune.",
    ),
    workshopsOutsideEvent: metric(
      workshopsOutsideEvent,
      "Les activités de « workshops » dont le moment (« day », « slot ») ne tombe plus sur l'événement, parce que Salesforce a déplacé ses jours ou que son heure d'arrivée est passée à l'après-midi, avec « because » qui dit lequel : l'accueil des talents ne les propose jamais à ce moment-là. write_event_config les accepte renvoyées telles quelles ; donnez-leur un jour de l'événement, ou day à null pour tous ses jours. Liste vide si toutes tombent sur l'événement.",
    ),
    signupUrl: metric(
      signupUrl,
      "Le formulaire d'inscription de l'événement, vers lequel mène « Je m'inscris » quand un campus le met en avant sur l'accueil de ses talents, ou null s'il n'en a pas. Se règle avec write_event_config (« signupUrl »).",
    ),
    highlightedBy: metric(
      highlightedBy.map((row) => row.campus.name),
      "Les campus qui mettent cet événement en avant sur l'accueil de leurs talents (write_talent_home_highlight, « eventId »), liste vide sinon. Tant qu'il y figure, son formulaire d'inscription ne peut pas être retiré.",
    ),
    hero: metric(
      hero,
      "Ce que l'événement dit sur l'accueil de ses talents, étape par étape, sous la forme exacte que prend write_event_config (« hero ») : « invitation » pour un talent pas inscrit quand le campus le met en avant, « enrolled » pour un talent inscrit jusqu'au début de l'événement, « live » pendant l'événement, au-dessus des sujets proposés. Chaque étape vaut null quand elle garde les mots de la maquette ; sinon « title », « text » et « buttonLabel » valent null quand ils gardent les leurs, et « imageUrl » est l'adresse d'où son image a été copiée (null sans image, et absente pendant l'événement, qui n'en a pas).",
    ),
    shownStatuses: metric(
      event.shownStatuses,
      "Les statuts Salesforce dont l'espace dev affiche les inscriptions sur cet événement. Les inscriptions aux autres statuts restent synchronisées et enregistrées dans Jump, seul l'espace dev les masque ; celles sans statut sont toujours affichées. Se règle avec write_event_config (« shownStatuses »).",
    ),
    attendanceStatuses: metric(
      event.attendanceStatuses,
      "Parmi les statuts affichés, ceux que cet événement compte comme une venue : un talent qui porte l'un d'eux est venu, une fois l'événement terminé. C'est ce que compte « Déjà venu » dans l'espace dev. Se règle avec write_event_config (« attendanceStatuses »).",
    ),
    attended: metric(attended, `Talents ${ATTENDED_DEFINITION}.`),
    participants: metric(
      event.participations,
      `Inscriptions à cet événement, ${VISIBLE_PARTICIPATION_DEFINITION}.`,
    ),
    hiddenFromDevSpace: metric(
      hidden,
      `Nombre d'${HIDDEN_PARTICIPATION_DEFINITION}`,
    ),
    syncedEnrolments: metric(
      event.participations + hidden,
      `Nombre d'${SYNCED_PARTICIPATION_DEFINITION}`,
    ),
  };
}

// ── Where events stand, campus by campus ────────────────────────────────────

/** A campus's own configuration, in the shape `write_campus` takes it. */
export type CampusConfiguration = {
  externalName: string | null;
  timezone: string;
  departement: string | null;
  departementName: string | null;
  academie: string | null;
  contactAddress: string | null;
};

export type CampusRow = { campus: string } & EventStateCounts & {
    configuration: CampusConfiguration;
    staff: { role: string; label: string; count: number }[];
    modules: ModuleRow[];
  };

export type CampusOverview = {
  filters: { schoolYear: string; campus: string };
} & EventsSummary & {
    campuses: Metric<CampusRow[]>;
  };

export async function getCampusOverview(
  scope: Scope = {},
): Promise<CampusOverview> {
  const [{ events }, staff, campuses] = await Promise.all([
    scopedEvents(scope),
    prisma.staffProfile.groupBy({
      by: ['campusId', 'staffRole'],
      _count: { _all: true },
    }),
    prisma.campus.findMany({
      where: scope.campus ? { id: scope.campus.id } : {},
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        externalName: true,
        timezone: true,
        departement: true,
        contactEmail: true,
      },
    }),
  ]);

  // Every campus, including one with no event in scope: a campus that ran
  // nothing this year is the row somebody needs to see, and it is the commoner
  // case on a narrowed périmètre.
  const rows: CampusRow[] = campuses.map((campus) => {
    const own = events.filter((e) => e.campusId === campus.id);
    return {
      campus: campus.name,
      configuration: {
        externalName: campus.externalName,
        timezone: campus.timezone,
        departement: campus.departement,
        departementName: departementName(campus.departement),
        academie: academieOf(campus.departement),
        contactAddress: campus.contactEmail,
      },
      ...eventStateCounts(own),
      staff: staff
        .filter((s) => s.campusId === campus.id && s.staffRole)
        .map((s) => ({
          role: s.staffRole as string,
          label: getStaffRoleLabel(s.staffRole),
          count: s._count._all,
        }))
        .sort((a, b) => b.count - a.count),
      modules: moduleUsage(own),
    };
  });

  const labels = scopeLabels(scope);
  return {
    filters: { schoolYear: labels.schoolYear, campus: labels.campus },
    ...summariseEvents(events),
    campuses: metric(
      rows,
      `Les mêmes chiffres campus par campus, chaque campus compris, même sans événement sur le périmètre : « events » est le total, que « visible », « readyToPublish » et « unconfigured » répartissent ; « visibleShare » est la part des événements du campus activés, donc visibles dans l'espace dev et par leurs talents et leurs parents ; « toPrepare » compte ceux qui ne sont pas passés et pas encore activés ; « participants » compte les participations, ${VISIBLE_PARTICIPATION_DEFINITION} ; « modules » compte les événements où chaque section est activée, sans tenir compte de l'activation. Les effectifs d'équipe (« staff ») sont ceux d'aujourd'hui, ils ne dépendent pas de l'année scolaire demandée. « configuration » est le réglage du campus, tel que write_campus le prend : « externalName » est le nom du campus dans Salesforce (null tant que la synchronisation ne le sert pas), « timezone » son fuseau horaire, « departement » son code de département, dont « departementName » et « academie » donnent le nom et l'académie (ils décident des vacances scolaires et des jours fériés du calendrier), « contactAddress » l'adresse de contact que les mails transactionnels citent.`,
    ),
  };
}

// ── Catalogues ───────────────────────────────────────────────────────────────

export type FormRow = {
  formId: string;
  title: string;
  status: string;
  questions: number;
  submissions: number;
  attachedEvents: number;
  openToPublic: boolean;
};

export type FeedbackForms = {
  forms: Metric<FormRow[]>;
  form: Metric<FeedbackFormContent | null>;
  /** With formId, the sentence linking to its preview, to quote as it is. */
  apercu: string | null;
  authoring: Metric<string[]>;
};

/**
 * What an author is told before writing a form, as rules the write applies.
 * Each one is enforced by `domain/feedbackForms/authoring.ts` or the question
 * schema; this is their statement, so a model reads them before its first
 * refusal rather than learning them one refusal at a time.
 */
const FEEDBACK_AUTHORING_CONTRACT = [
  "Un formulaire s'écrit en entier : relisez-le avec « formId », modifiez ce qui doit changer, renvoyez le tout. Ce qui n'est pas renvoyé est retiré, sauf l'icône du persona, qui n'est touchée que si « personaIconUrl » est donné.",
  "L'ordre des tableaux est l'ordre affiché : d'abord les questions hors section, puis chaque section avec ses questions.",
  "Une question est identifiée par sa clé, une section et une option par leur identifiant. Renvoyez « sectionId » et « optionId » tels que lus : renommer une option en gardant son identifiant garde les réponses déjà données, l'omettre crée une nouvelle option.",
  `${STRUCTURE_LOCKED_MESSAGE} Une fois des réponses reçues, seuls les textes (titres, intros, énoncés, libellés, réactions, persona) et les réglages du formulaire (statut, accès, relance) changent encore ; ajouter, retirer, déplacer ou réordonner une section, une question ou une option, ou changer la clé, le type ou le caractère obligatoire d'une question, est refusé. La sortie : write_feedback_form_copy, modifier la copie, archiver l'original. Un défaut que cette structure figée porte déjà ne bloque pas ce qui reste modifiable.`,
  "Une question à choix (single, multiple, scale) a au moins une option ; une question libre (text, textarea) n'en a aucune ; une option « extra » (hors échelle, comme « je ne sais pas ») n'existe que sur une question scale. Une question multiple ne demande pas plus de choix (minSelections) qu'elle n'a d'options. Deux options d'une même question ne portent jamais le même libellé.",
  "Une donnée d'identité (identityField) n'est collectée qu'une fois par formulaire, n'est posée qu'au public, et prend le type qui lui correspond : text pour email, phone, firstName et lastName, single pour civility et campus.",
  "Un formulaire publié et ouvert au public (allowsPublicAccess) doit demander l'e-mail ; la relance par le canard (dashboardNudge) suppose l'accès des talents connectés (allowsAuthenticatedAccess).",
  'Les textes du persona peuvent citer {prenom}, {nom}, {campus}, {civilite} et {canard}, le nom de qui parle : le persona du formulaire, ou à défaut le canard EpiDuck du talent, sous le nom que le talent lui a donné. Une intro ou une conclusion vide laisse le message par défaut.',
  "Retirer un formulaire, c'est l'archiver (status archived). Aucune opération ne supprime un formulaire.",
];

export async function getFeedbackForms(params: {
  formId?: string;
  origin: string;
}): Promise<FeedbackForms> {
  const rows = await prisma.feedback_Form.findMany({
    orderBy: [{ status: 'asc' }, { title: 'asc' }],
    select: {
      id: true,
      title: true,
      status: true,
      allowsPublicAccess: true,
      _count: { select: { questions: true, submissions: true, events: true } },
    },
  });

  // Asked for one form: hand it back whole so it can be edited rather than
  // rewritten. Withheld from the list, where every form's questions would be
  // pages nobody asked for.
  let content: FeedbackFormContent | null = null;
  if (params.formId) {
    content = await readFeedbackFormContent(prisma, params.formId);
    if (!content) {
      throw new UnknownScopeError(
        `Formulaire « ${params.formId} » introuvable. ${handleProvenanceFr('formId')}`,
      );
    }
  }

  return {
    forms: metric(
      rows.map((form) => ({
        formId: form.id,
        title: form.title,
        status: form.status,
        questions: form._count.questions,
        submissions: form._count.submissions,
        attachedEvents: form._count.events,
        openToPublic: form.allowsPublicAccess,
      })),
      "Les formulaires de bilan existants. « status » vaut brouillon, publié ou archivé : seul un formulaire publié peut recevoir des réponses. « attachedEvents » compte les événements qui l'utilisent, « formId » est l'identifiant à passer aux opérations qui lisent ses résultats ou le rattachent à un événement.",
    ),
    apercu: content
      ? feedbackFormPreviewLink({
          formId: params.formId!,
          title: content.title,
          origin: params.origin,
        }).apercu
      : null,
    form: metric(
      content,
      "Le formulaire demandé par « formId », en entier et dans la forme exacte que write_feedback_form accepte : ses réglages, son persona, puis ses questions hors section et ses sections, dans l'ordre où un répondant les rencontre. Null si aucun formulaire n'a été demandé. « locked » vaut vrai dès qu'il a reçu une réponse : sa structure est alors figée. « personaIcon » est null quand le canard EpiDuck du talent sert d'avatar ; son « sourceUrl » est l'adresse d'où l'icône a été copiée, ou null si elle a été déposée sur la page d'aperçu du formulaire.",
    ),
    authoring: metric(
      FEEDBACK_AUTHORING_CONTRACT,
      "Ce qu'il faut savoir avant d'écrire un formulaire. Ce sont des règles appliquées : ce qui les enfreint est refusé à l'enregistrement, pas corrigé en silence.",
    ),
  };
}

export type TemplateRow = {
  name: string;
  description: string | null;
  publicName: string | null;
  cohortNoun: string | null;
  categoryKey: string | null;
  startTime: string | null;
  modules: EventModuleKey[];
  moduleSettings: Record<string, unknown>;
  feedbackFormId: string | null;
  diplomaTemplateId: string | null;
  closingTemplateId: string | null;
  shownStatuses: string[];
  attendanceStatuses: string[];
};

export type EventTemplates = { templates: Metric<TemplateRow[]> };

export async function getEventTemplates(): Promise<EventTemplates> {
  const rows = await EventConfigTemplateService.list();

  return {
    templates: metric(
      rows.map((template) => ({
        name: template.name,
        description: template.description,
        publicName: template.publicName,
        cohortNoun: template.cohortNoun,
        categoryKey: template.categoryKey,
        startTime: template.startTime,
        modules: template.modules,
        moduleSettings: template.moduleSettings,
        feedbackFormId: template.feedbackFormId,
        diplomaTemplateId: template.diplomaTemplateId,
        closingTemplateId: template.closingTemplateId,
        shownStatuses: template.shownStatuses,
        attendanceStatuses: template.attendanceStatuses,
        archived: template.archived,
      })),
      "Les modèles de configuration enregistrés, archivés compris, et ce que chacun applique à un événement. Un modèle est une copie prise à un instant donné : l'appliquer recopie ces réglages, et l'événement ne reste pas lié au modèle ensuite. Le nom est ce qui l'identifie. « moduleSettings » porte les sous-options de chaque section du modèle, « diplomaTemplateId » et « closingTemplateId » le certificat et la grille de closing qu'il désigne, null s'il n'en désigne aucun. « categoryKey » est la clé de la catégorie qu'il donne. « attendanceStatuses » liste ceux de ses statuts affichés qu'il compte comme une venue. Une catégorie archivée depuis n'est plus donnée à un événement : write_event_config la refuse, sauf sur un événement qui la porte déjà, et bulk_event_config la refuse toujours. « publicName », « cohortNoun », « categoryKey » et « startTime » valent null quand le modèle n'en porte pas. « archived » vaut vrai pour un modèle retiré : il n'est plus à appliquer.",
    ),
  };
}

// ── The event category catalogue ─────────────────────────────────────────────

export type EventCategoryRow = EventCategoryView & { attachedEvents: number };

export type EventCategories = { categories: Metric<EventCategoryRow[]> };

export async function getEventCategories(): Promise<EventCategories> {
  const rows = await EventCategoryService.list();

  return {
    categories: metric(
      rows,
      "Les catégories d'événement, archivées comprises, par ordre alphabétique de libellé. « key » est la clé qui l'identifie et que prennent write_event_category, write_event_config et bulk_event_config (categoryKey) ; elle ne change jamais, le libellé (« label ») se renomme. « color » est sa couleur sur le calendrier et dans le parcours du talent, en code hexadécimal (#rrggbb). « keyEvent » vaut vrai pour un événement clé, un format qui compte dans le parcours d'un talent (le stage de seconde) : ses événements y sont marqués d'une étoile. « archived » vaut vrai pour une catégorie archivée : elle n'est plus donnée à un événement, ceux qui la portent la gardent. « attachedEvents » compte les événements qui la portent.",
    ),
  };
}

// ── The activity catalogue ───────────────────────────────────────────────────

export type WorkshopActivityRow = {
  slug: string;
  label: string;
  /** The slug of the instance serving it now. */
  instance: string;
  enabled: boolean;
  /** A subject « en autonomie » (#584), in the shape `write_workshop` takes. */
  selfGuided: boolean;
  attachedEvents: number;
  talentsEntered: number;
  /** How it presents itself on the talent dashboard, as last written. */
  cover: {
    tagline: string | null;
    images: { kind: WorkshopCoverKind; sourceUrl: string }[];
  };
  /** How the subject catalogue files it, in the shape `write_workshop` takes. */
  level: WorkshopLevel | null;
  notions: string[];
  /** Domain keys, alphabetical. */
  domains: string[];
  /** What keeps it out of the subject catalogue; empty when it is shown. */
  missingForCatalogue: CatalogueGap[];
};

export type WorkshopInstanceRow = {
  slug: string;
  baseUrl: string;
  /** In the shape `write_workshop_instance` takes: null when it has none. */
  supervisorCode: string | null;
  /** The slugs of every activity declared on it, retired ones included. */
  activities: string[];
};

export type Workshops = {
  activities: Metric<WorkshopActivityRow[]>;
  instances: Metric<WorkshopInstanceRow[]>;
  domains: Metric<WorkshopDomainListItem[]>;
  scale: Metric<string>;
};

/**
 * The activities Jump can send a talent to, the CTFd instances serving them,
 * and how much each activity is used.
 *
 * The subject itself (its steps, its wording) lives in CTFd. What Jump holds is
 * how the dashboard presents it, with the address each picture was copied from,
 * so an admin can restate a cover without having kept it anywhere, and how the
 * staff's subject catalogue files it, with what still keeps it out of there. It
 * also carries the slugs every activity and instance write takes, the domain
 * keys, and the two counts that say whether an activity is still worth keeping.
 *
 * `talentsEntered` is a count and never a list: this tier returns no talent
 * identity, at any level.
 */
export async function getWorkshops(): Promise<Workshops> {
  const [activities, instances, domains] = await Promise.all([
    prisma.workshop_Activity.findMany({
      orderBy: { label: 'asc' },
      select: {
        slug: true,
        label: true,
        enabled: true,
        selfGuided: true,
        instance: { select: { slug: true, supervisorCode: true } },
        _count: { select: { events: true, participations: true } },
        tagline: true,
        coverImages: {
          select: { kind: true, sourceUrl: true },
          orderBy: { kind: 'asc' },
        },
        level: true,
        notions: true,
        domains: {
          select: { domainKey: true },
          orderBy: { domainKey: 'asc' },
        },
      },
    }),
    prisma.workshop_Instance.findMany({
      orderBy: { slug: 'asc' },
      select: {
        slug: true,
        baseUrl: true,
        supervisorCode: true,
        activities: { select: { slug: true }, orderBy: { slug: 'asc' } },
      },
    }),
    WorkshopCatalogueService.listDomains(),
  ]);

  return {
    activities: metric(
      activities.map((activity) => ({
        slug: activity.slug,
        label: activity.label,
        instance: activity.instance.slug,
        enabled: activity.enabled,
        selfGuided: activity.selfGuided,
        attachedEvents: activity._count.events,
        talentsEntered: activity._count.participations,
        cover: {
          tagline: activity.tagline,
          images: activity.coverImages,
        },
        level: activity.level,
        notions: activity.notions,
        domains: activity.domains.map((d) => d.domainKey),
        missingForCatalogue: catalogueGaps({
          enabled: activity.enabled,
          tagline: activity.tagline,
          level: activity.level,
          domainCount: activity.domains.length,
          pictureCount: activity.coverImages.length,
          supervisorCode: activity.instance.supervisorCode,
        }),
      })),
      "Les activités en ligne que Jump sait proposer. Une activité est un contenu servi par une instance. « slug » est la clé stable que prennent les opérations d'écriture sur les activités, et le nom que l'instance donne à ce contenu, « label » le nom que lit un talent, « instance » l'instance qui le sert, « enabled » si l'activité est proposée aujourd'hui, « selfGuided » si c'est un sujet en autonomie, proposé en plus des activités de son événement à tout talent dont un événement proposant des activités est en cours (ses XP vont à l'événement pendant lequel il y est entré), « attachedEvents » le nombre d'événements qui la proposent et « talentsEntered » le nombre de talents qui y sont entrés au moins une fois. « cover » est la façon dont l'activité se présente sur l'accueil des talents, saisie par write_workshop (« cover ») : son accroche (null si elle n'en a pas, l'accueil affiche alors « label ») et ses images, chacune avec l'adresse d'où Jump l'a copiée (« media » le visuel, « poster » l'image fixe, « mascot » la mascotte). « level », « notions » et « domains » sont la façon dont le catalogue des sujets de l'espace dev la présente, saisie par write_workshop : son niveau (« beginner » débutant, « intermediate » intermédiaire, « expert », « all_levels » tous niveaux, null s'il n'est pas renseigné), les notions qu'un talent y travaille, dans l'ordre affiché, et les clés des domaines où elle est rangée. « missingForCatalogue » liste ce qui l'empêche encore d'apparaître dans ce catalogue, vide si elle y apparaît : « enabled » si elle n'est pas proposée, « tagline » sans accroche, « level » sans niveau, « domains » sans domaine, « picture » sans aucune image, « supervisorCode » quand son instance n'a pas de code superviseur (il s'écrit sur l'instance, par write_workshop_instance). Le sujet lui-même (étapes, énoncé) n'est pas ici : il vit dans l'instance.",
    ),
    instances: metric(
      instances.map((instance) => ({
        slug: instance.slug,
        baseUrl: instance.baseUrl,
        supervisorCode: instance.supervisorCode,
        activities: instance.activities.map((a) => a.slug),
      })),
      "Les instances qui servent ces activités. « slug » est la clé de l'instance, celle que son administration affiche et que prend write_workshop_instance, « baseUrl » l'adresse vers laquelle un talent est envoyé, « supervisorCode » le code que l'instance demande sur sa page d'inscription superviseur, montré au staff sur chacun de ses sujets dans le catalogue (null si Jump n'en a pas, et alors le catalogue n'en montre aucun), « activities » les activités qu'elle sert, y compris celles qui ne sont plus proposées. Une instance passe d'un contenu à l'autre au fil des demandes : chaque contenu reste une activité à part, et les XP d'un talent restent rangés sous celle qu'il a faite.",
    ),
    domains: metric(
      domains,
      "Les domaines du catalogue des sujets, archivés compris, par ordre alphabétique de libellé. « key » est la clé stable que prennent write_workshop (« domains ») et write_workshop_domain, elle ne change jamais ; « label » le nom que lit l'équipe, qui peut être renommé ; « archived » vaut vrai pour un domaine qui n'est plus donné à une activité, celles qui le portent le gardent ; « subjects » le nombre d'activités qui le portent.",
    ),
    scale: metric(
      "Une activité rapporte exactement les points que CTFd attribue aux étapes que le talent y a validées : 1 point CTFd vaut 1 XP. Changer la valeur d'une étape dans CTFd ne s'applique à un talent qu'à sa prochaine étape validée, à la hausse comme à la baisse : tant qu'il n'en valide pas d'autre, et c'est toujours le cas d'un talent qui a déjà tout validé, il garde les XP calculés avec l'ancienne valeur.",
      "Comment une activité se transforme en XP, et ce qu'un changement de valeur dans CTFd fait aux talents déjà entrés.",
    ),
  };
}

// ─── Talent home content ───────────────────────────────────────────────────

/**
 * What each campus puts on its talents' home, as written: the note's Markdown,
 * the event it points at and its generic invitation. Campuses with none are
 * listed too, because the question this answers is usually « which campuses
 * are still empty ».
 */
export async function getTalentHomeContent(
  scope: Scope,
  now: Date = new Date(),
) {
  const rows = await prisma.campus.findMany({
    where: scope.campus ? { id: scope.campus.id } : undefined,
    orderBy: { name: 'asc' },
    select: {
      id: true,
      name: true,
      timezone: true,
      homeNote: { select: { markdown: true, updatedAt: true } },
      homeHighlight: {
        select: {
          title: true,
          text: true,
          url: true,
          buttonLabel: true,
          updatedAt: true,
          image: { select: { sourceUrl: true } },
          event: {
            select: {
              id: true,
              titre: true,
              publicName: true,
              date: true,
              campusId: true,
              signupUrl: true,
              devActivatedAt: true,
              modules: { select: { moduleKey: true } },
            },
          },
        },
      },
    },
  });

  return {
    campuses: metric(
      rows.map(({ id, name, timezone, homeNote, homeHighlight }) => {
        const pointed = homeHighlight?.event ?? null;
        const shown = pointed && pointedEventShown(id, timezone, pointed, now);
        const notShownBecause = shown && !shown.shown ? shown.because : null;
        const event = pointed && {
          eventId: pointed.id,
          name: eventDisplayName(pointed),
          firstDay: toDateKey(pointed.date, timezone),
          shown: notShownBecause === null,
          notShownBecause,
        };
        const invitation =
          homeHighlight &&
          homeHighlight.title !== null &&
          homeHighlight.text !== null &&
          homeHighlight.url !== null
            ? {
                title: homeHighlight.title,
                text: homeHighlight.text,
                url: homeHighlight.url,
                buttonLabel: homeHighlight.buttonLabel,
                imageUrl: homeHighlight.image?.sourceUrl ?? null,
                updatedAt: homeHighlight.updatedAt,
              }
            : null;
        return {
          campus: name,
          note: homeNote,
          highlight:
            event || invitation
              ? {
                  event,
                  invitation,
                  showing: event?.shown
                    ? ('event' as const)
                    : invitation
                      ? ('invitation' as const)
                      : null,
                }
              : null,
        };
      }),
      "Ce que chaque campus affiche sur l'accueil de ses talents, en plus de leurs propres inscriptions. « note » est le mot du campus tel qu'il a été écrit (Markdown, ses images écrites par l'adresse d'où Jump les a copiées), affiché dans la carte Actualité, ou null s'il n'y en a pas. « highlight » est ce que le campus met en avant dans le bandeau bleu de l'accueil, ou null s'il ne met rien en avant. « event » est l'événement du campus qu'il met en avant : son nom, son premier jour, et « shown », qui dit si l'accueil invite encore à s'y inscrire (jusqu'à la fin de son premier jour, à l'heure du campus, s'il est activé avec au moins une section, a un nom public et un formulaire d'inscription et est toujours sur ce campus), avec « notShownBecause » qui dit pourquoi sinon. Un talent déjà inscrit à cet événement n'est pas invité à s'y inscrire : l'accueil lui dit qu'il est inscrit. « invitation » est l'invitation générique du campus (titre, texte, lien d'inscription, libellé du bouton, null pour « Je m'inscris », et « imageUrl », l'adresse d'où son image a été copiée), affichée quand l'événement ne l'est pas. « showing » dit laquelle des deux l'accueil montre aujourd'hui (« event », « invitation », ou null). Le jour où le talent a un sujet ou un événement en cours, le bandeau montre celui-ci à la place. Un talent voit le campus de son événement le plus tardif, à venir compris.",
    ),
  };
}

// ── Transactional mail ───────────────────────────────────────────────────────

export type EmailActionRow = {
  action: EmailActionKey;
  label: string;
  description: string;
  variables: readonly string[];
  requiredVariables: readonly string[];
  template: { templateId: string; name: string } | null;
  missingRequiredVariables: string[];
};

export type MailTemplateRow = {
  templateId: string;
  name: string;
  linkedTo: string[];
};

export type EmailActions = {
  actions: Metric<EmailActionRow[]>;
  unlinked: Metric<number>;
  templates: Metric<MailTemplateRow[]>;
};

/**
 * Each transactional mail Jump sends and the template it sends it from, plus
 * the mail templates one may be linked to. A template is checked against the
 * action's required variables here as well as at write, so a template edited
 * since it was linked shows up rather than failing a login in silence.
 */
export async function getEmailActions(): Promise<EmailActions> {
  const [mappings, templates] = await Promise.all([
    prisma.emailActionMapping.findMany({
      select: {
        actionKey: true,
        template: {
          select: { id: true, name: true, subject: true, body: true },
        },
      },
    }),
    prisma.messageTemplate.findMany({
      where: { channel: 'mail' },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        emailActionMappings: { select: { actionKey: true } },
      },
    }),
  ]);
  const byAction = new Map(mappings.map((m) => [m.actionKey, m.template]));

  const actions: EmailActionRow[] = EMAIL_ACTION_KEYS.map((key) => {
    const template = byAction.get(key) ?? null;
    return {
      action: key,
      label: EMAIL_ACTIONS[key].label,
      description: EMAIL_ACTIONS[key].description,
      variables: EMAIL_ACTIONS[key].variables,
      requiredVariables: EMAIL_ACTIONS[key].requiredVariables,
      template: template
        ? { templateId: template.id, name: template.name }
        : null,
      missingRequiredVariables: template
        ? missingRequiredVariables(key, template)
        : [],
    };
  });

  return {
    actions: metric(
      actions,
      "Les mails transactionnels que Jump envoie, chacun avec le modèle dont il part. « action » est la clé que prend write_email_action. « variables » liste les variables que le modèle peut citer, « requiredVariables » celles sans lesquelles le mail manque son but (le code d'un mail de connexion, le motif d'un refus de suppression). « template » vaut null quand aucun modèle n'est lié : ce mail-là ne part pas, sans erreur visible. « missingRequiredVariables » nomme les variables indispensables que le modèle lié ne cite plus, vide quand il n'en manque aucune.",
    ),
    unlinked: metric(
      actions.filter((a) => a.template === null).length,
      "Nombre de mails transactionnels sans modèle lié : aucun d'eux ne part.",
    ),
    templates: metric(
      templates.map((t) => ({
        templateId: t.id,
        name: t.name,
        linkedTo: t.emailActionMappings.map((m) => m.actionKey).sort(),
      })),
      "Les modèles de mail auxquels une action peut être liée, par ordre alphabétique. « templateId » est l'identifiant que prend write_email_action, « linkedTo » les actions qui en partent déjà. Un modèle lié à une action n'est plus proposé aux envois groupés. Les modèles s'écrivent dans l'espace admin, page des modèles de message.",
    ),
  };
}

// ── The centres d'intérêt ────────────────────────────────────────────────────

export type InterestRow = {
  interestId: string;
  kind: string;
  label: string;
  shortLabel: string | null;
  emoji: string | null;
  order: number;
  archived: boolean;
  talents: number;
};

export type Interests = { interests: Metric<InterestRow[]> };

export async function getInterests(): Promise<Interests> {
  const rows = await prisma.interest.findMany({
    orderBy: [{ kind: 'asc' }, { order: 'asc' }],
    select: {
      id: true,
      kind: true,
      nom: true,
      shortLabel: true,
      emoji: true,
      order: true,
      archivedAt: true,
      _count: { select: { talentInterests: true } },
    },
  });
  return {
    interests: metric(
      rows.map((row) => ({
        interestId: row.id,
        kind: row.kind,
        label: row.nom,
        shortLabel: row.shortLabel,
        emoji: row.emoji,
        order: row.order,
        archived: row.archivedAt !== null,
        talents: row._count.talentInterests,
      })),
      "Les centres d'intérêt qu'un talent choisit à l'inscription, archivés compris, par nature puis dans l'ordre où ils lui sont proposés. « kind » vaut tech ou general, les deux questions posées séparément. « interestId » est l'identifiant que prend write_interest. « shortLabel » est le nom court d'un centre tech, celui qu'affiche l'espace dev (null pour un centre general). « archived » vaut vrai pour un centre qui n'est plus proposé ; les talents qui l'avaient choisi le gardent. « talents » compte les talents qui l'ont choisi, sur toutes les années.",
    ),
  };
}

type MascotMomentRow = {
  moment: string;
  label: string;
  description: string;
  tokens: { token: string; meaning: string }[];
  lines: Omit<MascotLineState, 'moment'>[];
};

export type MascotLines = {
  moments: Metric<MascotMomentRow[]>;
  maxLength: Metric<number>;
};

/**
 * What EpiDuck says, moment by moment (#539): every moment the code fires, the
 * silent ones included, with the tokens its lines may cite and its lines in the
 * exact shape `write_mascot_line` takes. A line whose moment was retired is
 * not listed: nothing says it any more, and the migration retiring the moment
 * deletes it.
 */
export async function getMascotLines(): Promise<MascotLines> {
  const rows = await prisma.mascot_Line.findMany({
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: MASCOT_LINE_SELECT,
  });
  const byMoment = new Map<string, MascotLineState[]>();
  for (const row of rows) {
    const line = mascotLineState(row);
    byMoment.set(line.moment, [...(byMoment.get(line.moment) ?? []), line]);
  }
  return {
    moments: metric(
      MASCOT_MOMENT_KEYS.map((key) => ({
        moment: key,
        label: MASCOT_MOMENTS[key].label,
        description: MASCOT_MOMENTS[key].description,
        tokens: MASCOT_MOMENTS[key].tokens.map((token) => ({
          token,
          meaning: MASCOT_TOKENS[token],
        })),
        lines: (byMoment.get(key) ?? []).map(
          ({ moment: _moment, ...line }) => line,
        ),
      })),
      "Les moments où le canard EpiDuck parle, chacun avec les variables que ses phrases peuvent citer entre accolades (« {prenom} ») et ses phrases, archivées comprises, dans l'ordre de leur création. Le code décide quand le canard parle, les phrases disent ce qu'il dit, communes à tous les campus. « mascotLineId » est l'identifiant que prend write_mascot_line. « startsOn » et « endsOn » bornent la période où une phrase est dite, jours compris, null pour une borne ouverte. « archived » vaut vrai pour une phrase que le canard ne dit plus. « badgeKey » nomme le badge qu'explique une phrase des moments badgeEarned et badgeToEarn, et vaut null pour tous les autres moments. Quand un moment a plusieurs phrases en cours, elles tournent ; sans aucune, le canard se tait à ce moment-là, sauf sur un badge, dont il dit alors la condition.",
    ),
    maxLength: metric(
      MASCOT_LINE_MAX,
      "Le nombre de caractères qu'une phrase du canard ne peut pas dépasser : au-delà, elle ne tient plus dans sa bulle.",
    ),
  };
}

// ── Badges (#448) ────────────────────────────────────────────────────────────

export type BadgeCounterRow = {
  counter: string;
  label: string;
  definition: string;
  filters: string[];
};

/**
 * A badge as the read returns it: its drawing only when it was asked for by
 * key, since twenty drawings would cost a model a few dozen kilobytes on every
 * read of the catalogue, to rewrite none of them.
 */
export type BadgeRow = Omit<BadgeState, 'art'> & {
  art?: string;
  holders: number;
};

export type Badges = {
  counters: Metric<BadgeCounterRow[]>;
  badges: Metric<BadgeRow[]>;
  /** With `badgeKey` and a rule that filters: what its filters keep. */
  covers?: BadgeCoverage;
};

/**
 * The badge catalogue: the counters a rule may name, with what each counts and
 * the filters it takes, and every badge, archived ones included, in the exact
 * shape `write_badge` takes, with how many talents hold it. Sorted the way the
 * collection files them, by group, then in the order they were created.
 *
 * With `badgeKey`, that badge alone and with its drawing: what a write
 * replaces, a read returns, and one badge is what a redraw starts from.
 */
export async function getBadges(
  params: { badgeKey?: string } = {},
): Promise<Badges> {
  const one = params.badgeKey;
  const [rows, held] = await Promise.all([
    prisma.badge_Definition.findMany({
      where: one === undefined ? {} : { key: one },
      orderBy: [{ createdAt: 'asc' }, { key: 'asc' }],
      select: BADGE_STATE_SELECT,
    }),
    prisma.badge_Award.groupBy({ by: ['badgeKey'], _count: { _all: true } }),
  ]);
  if (one !== undefined && rows.length === 0) {
    throw new UnknownScopeError(
      `Badge introuvable : ${one}. ${handleProvenanceFr('badgeKey')}`,
    );
  }
  const holders = new Map(held.map((row) => [row.badgeKey, row._count._all]));
  const badges = rows
    .map((row): BadgeRow => {
      const { art, ...state } = badgeState(row);
      return {
        ...state,
        ...(one === undefined ? {} : { art }),
        holders: holders.get(row.key) ?? 0,
      };
    })
    .sort((a, b) => badgeGroupRank(a.group) - badgeGroupRank(b.group));
  // One badge only, like its drawing: a read of the whole catalogue would run
  // a query per badge to list names nobody asked about.
  const covers =
    one === undefined ? null : await badgeCoverage(badgeState(rows[0]));

  return {
    counters: metric(
      BADGE_COUNTER_KEYS.map((key) => ({
        counter: key,
        label: BADGE_COUNTERS[key].label,
        definition: BADGE_COUNTERS[key].definition,
        filters: [...BADGE_COUNTERS[key].filters],
      })),
      `Les compteurs qu'une règle de badge peut nommer, chacun avec ce qu'il compte pour un talent (« definition ») et les filtres qu'il accepte (« filters ») : ${Object.entries(
        BADGE_FILTERS,
      )
        .map(([key, label]) => `« ${key} » (${label})`)
        .join(', ')}. « counter » est la clé que prend write_badge.`,
    ),
    badges: metric(
      badges,
      "Les badges, archivés compris, rangés par groupe (parcours, succes, wtf) puis dans l'ordre de leur création. " +
        "« badgeKey » est la clé qui l'identifie et que prend write_badge ; elle ne change jamais, le nom (« label ») se renomme. " +
        "« condition » est ce que dit le canard du talent d'un badge qui n'a pas de phrase à lui. « group » range la collection sans y être affiché. « art » est le dessin de son autocollant, rendu seulement quand « badgeKey » nomme le badge. " +
        "La règle est « counter », « threshold » et ses filtres : « eventIds », « categoryKeys », « domains » (listes vides quand elle ne filtre pas) et « periodFrom » / « periodTo » (premier jour de l'événement, bornes comprises, null pour une borne ouverte). Elle ne change plus une fois le badge créé. " +
        "« archived » vaut vrai pour un badge que plus personne n'obtient ; ceux qui l'ont obtenu le gardent. « holders » compte les talents qui l'ont obtenu. " +
        '« covers », rendu seulement quand « badgeKey » nomme un badge dont la règle filtre, dit ce que ses filtres retiennent.',
    ),
    ...(covers ? { covers } : {}),
  };
}
