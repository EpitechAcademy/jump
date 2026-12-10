/**
 * The world the E2E suite drives, and nothing more.
 *
 * Deliberately NOT the seed generator (`scripts/seed/`): that builds a dataset
 * shaped like production, and a spec anchored to it breaks the next time
 * somebody adjusts a scenario. This seeds the accounts and the few events
 * the specs actually assert on. Who those accounts are is declared in
 * `./identities.ts`, which the config and the specs share.
 *
 * Re-running is a full purge and rebuild rather than an upsert: the suite must
 * start from a known state whatever the last run left behind, including a run
 * that died halfway through the mutating spec.
 */
import { prisma } from './db';
import { E2E, E2E_DOMAIN } from './identities';
// The real domain helpers, imported across the tree rather than restated here.
// All are pure (no SvelteKit module, no Prisma), so they resolve fine outside Vite,
// and a fixture that re-derived the school-year cutover would be a second copy of
// the rule the guard reads.
import { currentSchoolYearLabel } from '../../../src/lib/domain/schoolYear';
import { EVENT_MODULES } from '../../../src/lib/domain/eventModules';
import { toDateKey } from '../../../src/lib/domain/eventPresence';
import {
  eventEndInstant,
  eventStartInstant,
} from '../../../src/lib/domain/event';

/** The campus this fixture writes, and the clock its event is read on. */
const CAMPUS_TIMEZONE = 'Europe/Paris';

/**
 * Today ON THE CAMPUS CLOCK, stored the way the Salesforce sync stores a
 * campaign's days: the start at midnight and the end at 23:59, campus time.
 * Every reader of an event's day reads the
 * campus clock, so a fixture built off the UTC date read « hier » for the last
 * one or two hours of every Paris evening, which is when somebody runs `verify`
 * after work.
 *
 * The émargement page lands on today's half-day (`defaultActiveSlotKey`), and
 * the dashboard leads with today's activity, so an event spanning today is what
 * makes both deterministic without the spec having to navigate anything.
 */
function campusToday(): { date: Date; endDate: Date } {
  const key = toDateKey(new Date(), CAMPUS_TIMEZONE);
  return {
    date: eventStartInstant(key, CAMPUS_TIMEZONE),
    endDate: eventEndInstant(key, CAMPUS_TIMEZONE),
  };
}

/** Drop everything this fixture owns. Safe to run against a dirty database. */
export async function purgeE2eData(): Promise<void> {
  // The events first: EventConfig_Module, Participation, EventPresence and the
  // closures all cascade off them. Every event on the fixture's campuses, not a
  // list of ids: an event a past run seeded under an id since renamed would
  // otherwise survive and hold its campus in place below.
  await prisma.event.deleteMany({
    where: { campusId: { in: [E2E.campusId, E2E.genericCampusId] } },
  });
  // Then the talents. Talent -> bauth_user is SetNull, not Cascade, so deleting
  // the accounts first would leave orphan Talent rows behind (the same order the
  // load-test cleanup documents).
  await prisma.talent.deleteMany({
    where: {
      OR: [
        { user: { email: { endsWith: E2E_DOMAIN } } },
        // A guardian's children with no account of their own.
        { parentEmail: { endsWith: E2E_DOMAIN } },
        // The roster's talents have no account to find them by.
        { id: { in: E2E.rosterTalents.map((t) => t.id) } },
      ],
    },
  });
  await prisma.bauth_user.deleteMany({
    where: { email: { endsWith: E2E_DOMAIN } },
  });
  // The badges after the talents: an award Restricts onto its badge, and goes
  // with its talent.
  await prisma.badge_Definition.deleteMany({
    where: { key: { in: E2E_BADGE_KEYS } },
  });
  // The activities last, then their host: the link and the participation both
  // Restrict onto an activity, so it cannot go before the event (which
  // cascades the link) and the talents (which cascade the participation), and
  // an activity Restricts onto its host in turn. Every activity on the host and
  // not only this fixture's own: a database migrated from before the split
  // holds one carrying the host's id, and it would hold the host in place.
  await prisma.workshop_Activity.deleteMany({
    where: { instanceId: E2E.workshopInstanceId },
  });
  await prisma.workshop_Instance.deleteMany({
    where: { id: E2E.workshopInstanceId },
  });
  await prisma.campus.deleteMany({
    where: { id: { in: [E2E.campusId, E2E.genericCampusId] } },
  });
  // A submission Restricts onto its form, so the answers the feedback spec sent
  // go first; sections, questions and options cascade off the form.
  await prisma.feedback_Submission.deleteMany({
    where: { formId: E2E.feedbackFormId },
  });
  await prisma.feedback_Form.deleteMany({ where: { id: E2E.feedbackFormId } });
}

const E2E_BADGE_KEYS = E2E.badges.map((badge) => badge.key);

/** A day `offset` days from today on the campus clock, stored as the sync does. */
function campusDay(offset: number): { date: Date; endDate: Date } {
  const key = toDateKey(
    new Date(Date.now() + offset * 86_400_000),
    CAMPUS_TIMEZONE,
  );
  return {
    date: eventStartInstant(key, CAMPUS_TIMEZONE),
    endDate: eventEndInstant(key, CAMPUS_TIMEZONE),
  };
}

export async function seedE2eData(): Promise<void> {
  await purgeE2eData();

  const now = new Date();
  const schoolYear = currentSchoolYearLabel();

  await prisma.campus.create({
    data: {
      id: E2E.campusId,
      name: 'E2E Campus',
      externalName: 'E2E_CAMPUS',
      timezone: CAMPUS_TIMEZONE,
      homeNote: {
        create: {
          markdown: `## Bienvenue\n\nRejoins [le Discord du campus](${E2E.homeNoteLink}).`,
        },
      },
    },
  });
  // A campus that invites « toute l'année » and points at no event: the
  // generic invitation, which never retires.
  await prisma.campus.create({
    data: {
      id: E2E.genericCampusId,
      name: 'E2E Campus Ateliers',
      externalName: 'E2E_CAMPUS_GENERIC',
      timezone: CAMPUS_TIMEZONE,
      homeHighlight: {
        create: {
          title: E2E.homeInvitationTitle,
          text: 'Deux heures pour coder ton propre Snake.',
          url: E2E.homeInvitationUrl,
        },
      },
    },
  });

  // ── Staff ────────────────────────────────────────────────────────────────
  // The role lives on StaffProfile, not on bauth_user.role, and `campusId` is
  // not optional in practice: `getCampusId` throws without it, which is what
  // every campus-scoped dev page calls first.
  for (const [account, staffRole] of [
    [E2E.dev, 'dev'],
    [E2E.admin, 'admin'],
  ] as const) {
    await prisma.bauth_user.create({
      data: {
        id: account.userId,
        email: account.email,
        emailVerified: true,
        name: staffRole === 'admin' ? 'E2E Admin' : 'E2E Dev',
        role: 'staff',
        staffProfile: { create: { staffRole, campusId: E2E.campusId } },
      },
    });
  }

  // ── The curated activity the event offers ────────────────────────────────
  // A non-routable host, exactly as the generator seeds one: this fixture never
  // hands anybody over, it only needs the row the dashboard and the callback
  // are built from.
  await prisma.workshop_Instance.create({
    data: {
      id: E2E.workshopInstanceId,
      slug: E2E.workshopInstanceSlug,
      baseUrl: 'https://e2e.ctfd.invalid',
      activities: {
        create: [
          {
            id: E2E.workshopActivityId,
            slug: E2E.workshopSlug,
            label: E2E.workshopLabel,
          },
          {
            id: E2E.secondWorkshopActivityId,
            slug: E2E.secondWorkshopSlug,
            label: E2E.secondWorkshopLabel,
          },
        ],
      },
    },
  });

  // ── Event, with the one module the mutating spec needs ───────────────────
  // `devActivatedAt` is the visibility gate and the module row is what
  // `loadEventOr404` gates the surface on; either missing is a 404, not an
  // empty screen.
  await prisma.event.create({
    data: {
      id: E2E.eventId,
      titre: 'E2E-Emargement',
      publicName: 'Émargement E2E',
      cohortNoun: 'participant',
      ...campusToday(),
      campusId: E2E.campusId,
      devActivatedAt: now,
      modules: { create: { moduleKey: EVENT_MODULES.EMARGEMENT } },
      // What the dev space shows, as the worker gives a new event: the READY
      // members below are on the roster because this row says so.
      shownStatuses: { create: [{ status: 'READY' }, { status: 'MET' }] },
      // Two subjects for the whole event: the day's hero lays them out as a
      // choice, neither ahead of the other.
      workshops: {
        create: [
          { activityId: E2E.workshopActivityId, position: 0 },
          { activityId: E2E.secondWorkshopActivityId, position: 1 },
        ],
      },
    },
  });

  // ── What the home's hero is drawn from beyond a talent's own day ─────────
  // The camp the campus points at, twelve days out with its sign-up form and
  // activated (a talent is shown no other event, #516), and an event weeks ago
  // on each campus, which is what makes the campus the home of a talent whose
  // only enrolment it is (any event does, activated or not).
  await prisma.event.create({
    data: {
      id: E2E.highlightedEventId,
      titre: 'E2E-Camp',
      publicName: E2E.highlightedEventName,
      ...campusDay(12),
      campusId: E2E.campusId,
      signupUrl: E2E.highlightedSignupUrl,
      devActivatedAt: now,
      modules: { create: { moduleKey: EVENT_MODULES.INSCRITS } },
    },
  });
  await prisma.talentHome_Highlight.create({
    data: { campusId: E2E.campusId, eventId: E2E.highlightedEventId },
  });
  for (const [id, campusId] of [
    [E2E.pastEventId, E2E.campusId],
    [E2E.genericPastEventId, E2E.genericCampusId],
  ] as const) {
    await prisma.event.create({
      data: {
        id,
        titre: `E2E-Passe-${campusId}`,
        publicName: 'Coding Club passé E2E',
        ...campusDay(-20),
        campusId,
        shownStatuses: { create: [{ status: 'READY' }] },
      },
    });
  }

  // ── An event of a past school year, for the calendar's way back ─────────
  // A fixed 31 July, so always in a year other than today's, and on the one
  // day its school year (`schoolYearOf`, already the next one) and the
  // calendar listing it (the July closing the year before) differ.
  await prisma.event.create({
    data: {
      id: E2E.pastJulyEventId,
      titre: 'E2E-Fin-Juillet',
      publicName: E2E.pastJulyEventName,
      date: eventStartInstant(E2E.pastJulyEventDay, CAMPUS_TIMEZONE),
      endDate: eventEndInstant(E2E.pastJulyEventDay, CAMPUS_TIMEZONE),
      campusId: E2E.campusId,
      devActivatedAt: now,
      modules: { create: { moduleKey: EVENT_MODULES.INSCRITS } },
    },
  });

  // ── The roster the Inscrits filters run on ───────────────────────────────
  // Ten days out: off today's calendar cell, which the calendar spec reads.
  const rosterDay = toDateKey(
    new Date(Date.now() + 10 * 86_400_000),
    CAMPUS_TIMEZONE,
  );
  await prisma.event.create({
    data: {
      id: E2E.rosterEventId,
      titre: 'E2E-Inscrits',
      publicName: 'Inscrits E2E',
      cohortNoun: 'participant',
      date: eventStartInstant(rosterDay, CAMPUS_TIMEZONE),
      endDate: eventEndInstant(rosterDay, CAMPUS_TIMEZONE),
      campusId: E2E.campusId,
      devActivatedAt: now,
      modules: { create: { moduleKey: EVENT_MODULES.INSCRITS } },
      shownStatuses: { create: [{ status: 'READY' }] },
    },
  });
  for (const talent of E2E.rosterTalents) {
    await prisma.talent.create({
      data: {
        ...talent,
        participations: {
          create: {
            eventId: E2E.rosterEventId,
            campusId: E2E.campusId,
            sfMemberStatus: 'READY',
          },
        },
      },
    });
  }

  // ── Talents ──────────────────────────────────────────────────────────────
  /** Every rung of the ladder, plus the charte and the welcome splash. */
  const dossierComplete = {
    infoValidatedAt: now,
    highSchoolValidatedAt: now,
    parentsValidatedAt: now,
    techInterestsValidatedAt: now,
    generalInterestsValidatedAt: now,
    interestsRecapSeenAt: now,
    equipmentValidatedAt: now,
    processingCompletedAt: now,
    rulesSignedAt: now,
  };

  await prisma.bauth_user.create({
    data: {
      id: E2E.talentReady.userId,
      email: E2E.talentReady.email,
      emailVerified: true,
      role: 'student',
      name: `${E2E.talentReady.prenom} ${E2E.talentReady.nom}`,
      talent: {
        create: {
          id: E2E.talentReady.talentId,
          nom: E2E.talentReady.nom,
          prenom: E2E.talentReady.prenom,
          niveau: 'Terminale',
          ...dossierComplete,
          charterAcceptedAt: now,
          welcomeSeenAt: now,
          // The year stamp is what makes the flat columns readable as THIS
          // year's dossier: `onboardingFieldsForYear` returns "nothing done"
          // without it, and the guard would send a signed talent back through
          // the wizard.
          onboardingSchoolYear: schoolYear,
          parentEmail: E2E.parentSettled.email,
          parentRulesSignedAt: now,
          imageRightsDecision: 'accepted',
          imageRightsDecidedAt: now,
          onboardingRecords: {
            create: {
              schoolYear,
              ...dossierComplete,
              parentRulesSignedAt: now,
              imageRightsDecision: 'accepted',
              imageRightsDecidedAt: now,
            },
          },
          participations: {
            create: {
              eventId: E2E.eventId,
              campusId: E2E.campusId,
              // A visible SF status: the émargement roster mirrors the inscrits
              // filter, so CONNECTED/DESISTED would seed an invisible talent.
              sfMemberStatus: 'READY',
            },
          },
        },
      },
    },
  });

  // Signed like the talent above, but enrolled only in a session three days
  // out, activated: no subject today, so the hero says they are expected, with
  // the day and the confirmed arrival hour, ahead of the camp the campus
  // points at.
  await prisma.event.create({
    data: {
      id: E2E.upcomingEventId,
      titre: 'E2E-Prochain-Campagne-SF',
      publicName: E2E.upcomingEventName,
      cohortNoun: 'participant',
      date: eventStartInstant(
        toDateKey(new Date(Date.now() + 3 * 86_400_000), CAMPUS_TIMEZONE),
        CAMPUS_TIMEZONE,
      ),
      startMinutes: 14 * 60,
      campusId: E2E.campusId,
      devActivatedAt: now,
      modules: { create: { moduleKey: EVENT_MODULES.INSCRITS } },
    },
  });
  await prisma.bauth_user.create({
    data: {
      id: E2E.talentIdle.userId,
      email: E2E.talentIdle.email,
      emailVerified: true,
      role: 'student',
      name: `${E2E.talentIdle.prenom} ${E2E.talentIdle.nom}`,
      talent: {
        create: {
          id: E2E.talentIdle.talentId,
          nom: E2E.talentIdle.nom,
          prenom: E2E.talentIdle.prenom,
          niveau: 'Terminale',
          ...dossierComplete,
          charterAcceptedAt: now,
          welcomeSeenAt: now,
          onboardingSchoolYear: schoolYear,
          // A guardian with no account: settled here, so the talent is not
          // held, and no parent session of this suite gains a second child.
          parentEmail: `parent-idle${E2E_DOMAIN}`,
          parentRulesSignedAt: now,
          imageRightsDecision: 'accepted',
          imageRightsDecidedAt: now,
          onboardingRecords: {
            create: {
              schoolYear,
              ...dossierComplete,
              parentRulesSignedAt: now,
              imageRightsDecision: 'accepted',
              imageRightsDecidedAt: now,
            },
          },
          participations: {
            create: {
              eventId: E2E.upcomingEventId,
              campusId: E2E.campusId,
              sfMemberStatus: 'READY',
            },
          },
        },
      },
    },
  });

  // Signed like the one above, and holding three badges awarded a moment ago
  // that nobody has told them of (#556). The awards are written here rather
  // than earned: what is under test is their announcement, and a threshold
  // nobody reaches keeps every other talent of the suite clear of them.
  await prisma.bauth_user.create({
    data: {
      id: E2E.talentBadged.userId,
      email: E2E.talentBadged.email,
      emailVerified: true,
      role: 'student',
      name: `${E2E.talentBadged.prenom} ${E2E.talentBadged.nom}`,
      talent: {
        create: {
          id: E2E.talentBadged.talentId,
          nom: E2E.talentBadged.nom,
          prenom: E2E.talentBadged.prenom,
          niveau: 'Terminale',
          ...dossierComplete,
          charterAcceptedAt: now,
          welcomeSeenAt: now,
          onboardingSchoolYear: schoolYear,
          parentEmail: `parent-badged${E2E_DOMAIN}`,
          parentRulesSignedAt: now,
          imageRightsDecision: 'accepted',
          imageRightsDecidedAt: now,
          onboardingRecords: {
            create: {
              schoolYear,
              ...dossierComplete,
              parentRulesSignedAt: now,
              imageRightsDecision: 'accepted',
              imageRightsDecidedAt: now,
            },
          },
          participations: {
            create: {
              eventId: E2E.upcomingEventId,
              campusId: E2E.campusId,
              sfMemberStatus: 'READY',
            },
          },
        },
      },
    },
  });
  for (const [index, badge] of E2E.badges.entries()) {
    await prisma.badge_Definition.create({
      data: {
        key: badge.key,
        label: badge.label,
        condition: 'Atteindre 999',
        groupKey: 'succes',
        // A drawing `screenBadgeArt` stores as written.
        art: '<circle cx="40" cy="40" r="36" fill="#013afb" stroke="#ffffff" stroke-width="5"></circle>',
        counterKey: badge.counterKey,
        threshold: 999,
        // A second apart: the collection's order is the order of creation.
        createdAt: new Date(now.getTime() + index * 1000),
        awards: {
          create: { talentId: E2E.talentBadged.talentId, awardedAt: now },
        },
      },
    });
  }

  // Signed like the two above, each enrolled in one event of their campus.
  // Two of them only in an event weeks ago: nothing of their own to come, so
  // the hero speaks for the campus, the camp it points at for one, the « toute
  // l'année » invitation for the other. The third in today's event, the one
  // whose activity the activity spec enters and is rewarded for.
  for (const [account, eventId, campusId] of [
    [E2E.talentInvited, E2E.pastEventId, E2E.campusId],
    [E2E.talentGeneric, E2E.genericPastEventId, E2E.genericCampusId],
    [E2E.talentWorkshop, E2E.eventId, E2E.campusId],
  ] as const) {
    await prisma.bauth_user.create({
      data: {
        id: account.userId,
        email: account.email,
        emailVerified: true,
        role: 'student',
        name: `${account.prenom} ${account.nom}`,
        talent: {
          create: {
            id: account.talentId,
            nom: account.nom,
            prenom: account.prenom,
            niveau: 'Seconde',
            ...dossierComplete,
            charterAcceptedAt: now,
            welcomeSeenAt: now,
            onboardingSchoolYear: schoolYear,
            parentEmail: `parent-${account.talentId}${E2E_DOMAIN}`,
            parentRulesSignedAt: now,
            imageRightsDecision: 'accepted',
            imageRightsDecidedAt: now,
            onboardingRecords: {
              create: {
                schoolYear,
                ...dossierComplete,
                parentRulesSignedAt: now,
                imageRightsDecision: 'accepted',
                imageRightsDecidedAt: now,
              },
            },
            participations: {
              create: { eventId, campusId, sfMemberStatus: 'READY' },
            },
          },
        },
      },
    });
  }

  // Every rung but the signature, and no charte: the step then renders both of
  // the boxes it can render, which is what makes "exactly two" an assertion
  // rather than a coincidence. The year stamp and the dossier row matter for the
  // same reason they do above: without them the guard reads "nothing done" and
  // sends this talent back to step one instead of to the signature.
  const { rulesSignedAt: _signed, ...dossierBeforeRules } = dossierComplete;
  await prisma.bauth_user.create({
    data: {
      id: E2E.talentRules.userId,
      email: E2E.talentRules.email,
      emailVerified: true,
      role: 'student',
      name: `${E2E.talentRules.prenom} ${E2E.talentRules.nom}`,
      talent: {
        create: {
          id: E2E.talentRules.talentId,
          nom: E2E.talentRules.nom,
          prenom: E2E.talentRules.prenom,
          niveau: 'Seconde',
          ...dossierBeforeRules,
          welcomeSeenAt: now,
          onboardingSchoolYear: schoolYear,
          parentEmail: E2E.parentPending.email,
          onboardingRecords: {
            create: { schoolYear, ...dossierBeforeRules },
          },
        },
      },
    },
  });

  await prisma.bauth_user.create({
    data: {
      id: E2E.talentFresh.userId,
      email: E2E.talentFresh.email,
      emailVerified: true,
      role: 'student',
      name: `${E2E.talentFresh.prenom} ${E2E.talentFresh.nom}`,
      talent: {
        create: {
          id: E2E.talentFresh.talentId,
          nom: E2E.talentFresh.nom,
          prenom: E2E.talentFresh.prenom,
          niveau: 'Seconde',
          parentEmail: E2E.parentPending.email,
          participations: {
            create: {
              eventId: E2E.eventId,
              campusId: E2E.campusId,
              sfMemberStatus: 'READY',
            },
          },
        },
      },
    },
  });

  // ── Feedback form ────────────────────────────────────────────────────────
  // One required free-text question: the chat asks it, the talent answers, and
  // the conversation ends on the submit the spec asserts.
  await prisma.feedback_Form.create({
    data: {
      id: E2E.feedbackFormId,
      slug: E2E.feedbackFormSlug,
      title: 'Feedback E2E',
      status: 'published',
      allowsAuthenticatedAccess: true,
      dashboardNudge: true,
      questions: {
        create: {
          key: 'avis',
          position: 0,
          prompt: "Qu'as-tu pensé de la journée ?",
          type: 'textarea',
          required: true,
        },
      },
    },
  });

  // Two days ago and asked about, for a talent who already has a next session:
  // the one to come must not hide the one they lived (#566).
  await prisma.event.create({
    data: {
      id: E2E.askedEventId,
      titre: 'E2E-Raconter',
      publicName: E2E.askedEventName,
      cohortNoun: 'participant',
      ...campusDay(-2),
      campusId: E2E.campusId,
      devActivatedAt: now,
      modules: { create: { moduleKey: EVENT_MODULES.INSCRITS } },
      feedbackFormId: E2E.feedbackFormId,
    },
  });
  await prisma.bauth_user.create({
    data: {
      id: E2E.talentAsked.userId,
      email: E2E.talentAsked.email,
      emailVerified: true,
      role: 'student',
      name: `${E2E.talentAsked.prenom} ${E2E.talentAsked.nom}`,
      talent: {
        create: {
          id: E2E.talentAsked.talentId,
          nom: E2E.talentAsked.nom,
          prenom: E2E.talentAsked.prenom,
          niveau: 'Terminale',
          ...dossierComplete,
          charterAcceptedAt: now,
          welcomeSeenAt: now,
          onboardingSchoolYear: schoolYear,
          parentEmail: `parent-asked${E2E_DOMAIN}`,
          parentRulesSignedAt: now,
          imageRightsDecision: 'accepted',
          imageRightsDecidedAt: now,
          onboardingRecords: {
            create: {
              schoolYear,
              ...dossierComplete,
              parentRulesSignedAt: now,
              imageRightsDecision: 'accepted',
              imageRightsDecidedAt: now,
            },
          },
          participations: {
            create: [E2E.askedEventId, E2E.upcomingEventId].map((eventId) => ({
              eventId,
              campusId: E2E.campusId,
              sfMemberStatus: 'READY',
            })),
          },
        },
      },
    },
  });

  // ── Guardians ────────────────────────────────────────────────────────────
  // A guardian is "pending" while they still owe either act on any child
  // (`parentBlockedWhere`): the fresh talent above owes both, the ready one
  // owes neither. So the two accounts differ only by which child they point at,
  // which is exactly the rule the guard reads.
  for (const account of [
    E2E.parentPending,
    E2E.parentSettled,
    E2E.parentSigning,
  ]) {
    await prisma.bauth_user.create({
      data: {
        id: account.userId,
        email: account.email,
        emailVerified: true,
        role: 'parent',
        name: 'E2E Parent',
      },
    });
  }

  // The signing guardian's two children, both owing both acts. The guardian the
  // talent named during onboarding pre-fills the form: a mother, so « mère ».
  for (const child of E2E.parentSigning.children) {
    await prisma.talent.create({
      data: {
        id: child.id,
        prenom: child.prenom,
        nom: child.nom,
        niveau: 'Seconde',
        parentEmail: E2E.parentSigning.email,
        parentPrenom: 'Anne',
        parentNom: child.nom,
        parentType: 'mere',
        parentCivilite: 'femme',
      },
    });
  }
}
