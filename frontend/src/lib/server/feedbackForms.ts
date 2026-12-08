import type { Prisma } from '@prisma/client';
import { resolve } from '$app/paths';
import { prisma } from '#lib/server/db.ts';
import { shownEnrolmentWhere } from '#lib/domain/eventReadiness.ts';
import type {
  FormSchema,
  Question,
  QuestionType,
  InputKind,
  IdentityField,
} from '#lib/domain/feedbackForms/schema.ts';
import {
  projectQuestionToSchema,
  buildPersonaIconUrl,
} from '#lib/domain/feedbackForms/schema.ts';

/** Who a projected form is rendered for; mirrors Feedback_SubmissionSource. */
export type FormAudience = 'public' | 'authenticated';

/**
 * Server-side data layer for the DB-backed feedback forms.
 *
 * The chat UI is driven by the flat `FormSchema` shape (questions carry their own
 * `section`/`sectionIntro`/`options`). The DB stores that normalized
 * (Form -> Section -> Question -> Option). `toFormSchema` projects the graph back
 * to the UI shape so the conversation controller and components never change; only
 * the source moved from JSON to the database.
 */

const FORM_GRAPH_INCLUDE = {
  sections: { orderBy: { position: 'asc' } },
  questions: {
    orderBy: { position: 'asc' },
    include: {
      section: true,
      options: { orderBy: { position: 'asc' } },
    },
  },
} satisfies Prisma.Feedback_FormInclude;

export type FeedbackFormGraph = Prisma.Feedback_FormGetPayload<{
  include: typeof FORM_GRAPH_INCLUDE;
}>;

type GraphQuestion = FeedbackFormGraph['questions'][number];

export function getFormGraphBySlug(
  slug: string,
): Promise<FeedbackFormGraph | null> {
  return prisma.feedback_Form.findUnique({
    where: { slug },
    include: FORM_GRAPH_INCLUDE,
  });
}

export function getFormGraphById(
  id: string,
): Promise<FeedbackFormGraph | null> {
  return prisma.feedback_Form.findUnique({
    where: { id },
    include: FORM_GRAPH_INCLUDE,
  });
}

/** Minimal event shape the form resolver reads. */
export type EventFormRef = {
  feedbackFormId: string | null;
};

/**
 * The feedback form an event uses (full question graph): its explicit
 * `feedbackFormId`, or null, without a query, when the event names none.
 */
function resolveEventForm(
  event: EventFormRef,
): Promise<FeedbackFormGraph | null> {
  return event.feedbackFormId
    ? getFormGraphById(event.feedbackFormId)
    : Promise.resolve(null);
}

/**
 * Same resolution as `resolveEventForm`, then the publication gate the dev
 * surfaces share: a form is only live (its stats, QR and export agree) when it
 * is published AND accepts authenticated access. A draft/archived/public-only
 * form yields null here, exactly as a missing form would, so the three callers
 * (page, qr.png, export) never disagree.
 */
export async function resolvePublishedEventForm(
  event: EventFormRef,
): Promise<FeedbackFormGraph | null> {
  const graph = await resolveEventForm(event);
  return graph &&
    graph.status === 'published' &&
    graph.allowsAuthenticatedAccess
    ? graph
    : null;
}

/**
 * The enrolments through which a talent answers an event's feedback form, or is
 * reminded to: shown in the dev space, on an event an admin activated (#516).
 * One rule for the duck's invitation (`loadFeedbackInvitation`), the form's page
 * and its submission, so he never leads to a page that refuses, nor the page to
 * a POST that does.
 * The bilan reads answers on the shown cohort only (`shownCohortOf`), so an
 * answer through any other enrolment would be collected and never read.
 */
export function feedbackParticipationWhere(
  talentId: string,
): Prisma.ParticipationWhereInput {
  return { talentId, ...shownEnrolmentWhere() };
}

function projectQuestion(q: GraphQuestion): Question {
  // Stored once per section; the controller only emits the intro at the section
  // transition, so carrying it on every question in the section is harmless.
  return projectQuestionToSchema(
    {
      key: q.key,
      prompt: q.prompt,
      type: q.type as QuestionType,
      required: q.required,
      identityField: (q.identityField ?? null) as IdentityField | null,
      inputKind: (q.inputKind ?? null) as InputKind | null,
      minSelections: q.minSelections,
      maxSelections: q.maxSelections,
      placeholder: q.placeholder,
      options: q.options.map((o) => ({
        label: o.label,
        kind: o.kind as 'choice' | 'extra',
        reaction: o.reaction,
      })),
    },
    q.section ? { title: q.section.title, intro: q.section.intro } : undefined,
  );
}

/**
 * Projects a DB form graph into the flat `FormSchema` the chat UI consumes.
 * Identity questions are dropped for authenticated talents (Jump already holds
 * their identity); public respondents are asked them.
 */
export function toFormSchema(
  graph: FeedbackFormGraph,
  audience: FormAudience,
): FormSchema {
  const questions = graph.questions
    .filter((q) => audience === 'public' || q.identityField == null)
    .map(projectQuestion);
  return {
    id: graph.slug,
    title: graph.title,
    intro: graph.intro ?? undefined,
    outro: graph.outro ?? undefined,
    personaName: graph.personaName ?? undefined,
    personaIconUrl: buildPersonaIconUrl(graph.id, graph.personaIconKey),
    questions,
  };
}

/**
 * Route path a talent opens to answer a form for an event: the authenticated
 * bilan link. Single-sourced so the projected QR image and the shareable URL
 * shown beside it always target the exact same route. Callers prepend `ORIGIN`
 * for an absolute URL.
 */
export function feedbackFormPath(eventId: string, formSlug: string): string {
  return resolve('/(talent)/feedback/[eventId]/[formId]', {
    eventId,
    formId: formSlug,
  });
}

/**
 * Where an admin sees a form as its respondents meet it, drafts included: its
 * page in the admin space. Handed to the admin API's reads and writes as a
 * finished French sentence (`apercu`), the way a certificate's preview is
 * (`diplomaTemplatePreviewLink`): a model told "show the link" cannot know
 * whether its reader's client renders anything, so the wording is ours. The
 * page needs an admin session, which is who calls this API.
 */
export function feedbackFormPreviewLink(form: {
  formId: string;
  title: string;
  origin: string;
}): { url: string; apercu: string } {
  const url = `${form.origin}${resolve('/(staff)/staff/admin/feedback-forms/[id]', { id: encodeURIComponent(form.formId) })}`;
  return {
    url,
    apercu: `Aperçu de « ${form.title} » : ${url} (le formulaire tel qu'un talent ou un répondant public le voit, brouillon compris ; rien n'y est enregistré). Ouvrez ce lien pour le voir.`,
  };
}
