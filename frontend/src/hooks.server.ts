import type { Handle } from '@sveltejs/kit/hooks';
import { auth } from '#lib/server/auth.ts';
import { prisma } from '#lib/server/db.ts';
import { recordUsage } from '#lib/server/usage/record.ts';
import {
  USAGE_FEATURE_DEFS,
  USAGE_VIEW_ROUTES,
  usageConnectionFeature,
} from '#lib/domain/usage.ts';
import { applyRouteGuards } from '#lib/server/auth/guards.ts';
import {
  loadImpersonator,
  slideImpersonationExpiry,
} from '#lib/server/auth/impersonation.ts';
import { revokeImpersonation } from '#lib/server/auth/impersonate.ts';
import { impersonatedBy } from '#lib/domain/impersonation.ts';
import { markRecipientOpened } from '#lib/server/services/broadcast/tracking.ts';
import { resolveTalentCampus } from '#lib/server/services/talentCampus.ts';
import { recordSignInDay } from '#lib/server/services/signInStreak.ts';
import { readDevPhaseOverride } from '#lib/server/devPhaseOverride.ts';
import { runWithRequestContext } from '#lib/server/requestContext.ts';
import { readArmedState, effectiveUserId } from '#lib/server/armRealSends.ts';
import { readDevRedirectPin } from '#lib/server/devRedirectPin.ts';
import { staffBulkDevRedirectEmails } from '#lib/server/email/dev-redirect.ts';
import { JUMP_GAMES_URL } from '$app/env/private';
import {
  formActionDirective,
  frameSrcDirective,
  LOCKED_DOWN_CSP,
} from '#lib/security/csp.ts';
import { workshopBaseUrls } from '#lib/server/workshops/origins.ts';
import { isCrossSiteWrite } from '#lib/security/crossSite.ts';
import { createInitialModeExpression } from 'mode-watcher';

// Every CSP directive that is a fixed constant (or gone with the recorder, issue
// #275) lives in kit's `csp` (vite.config.ts) now, which hands out a real
// per-request script-src nonce. The two values below are what a build-time
// config cannot express; both live in `#lib/security/csp`, which says why.
//
// Computed once at module load rather than per request: `JUMP_GAMES_URL` is a
// container env var, so it cannot change while the process runs.
const FRAME_SRC_DIRECTIVE = frameSrcDirective(JUMP_GAMES_URL);

/**
 * The light/dark class, applied before the first paint.
 *
 * `<ModeWatcher />` injects this script itself, and the copy it injects carries
 * no nonce, so kit's `csp` blocks it: the theme class then lands only once
 * hydration has run, and a talent whose mode is dark gets a flash of the light
 * theme on every full page load. `%sveltekit.nonce%` is substituted in
 * `src/app.html` and nowhere else, so the app template is the only place a
 * nonce-carrying inline script can live, and the component is passed
 * `disableHeadScriptInjection` so it stops emitting the blocked one.
 *
 * The expression comes from mode-watcher's own public generator rather than
 * being written out here, which is what keeps this from drifting from the
 * component's runtime on an upgrade. `{}` means its documented defaults, which
 * is exactly what a bare `<ModeWatcher />` uses.
 */
const THEME_INIT_TOKEN = '/* jump:theme-init */';
const THEME_INIT = createInitialModeExpression({});

async function setSecurityHeaders(response: Response) {
  // A header already set is kit's, so append to it. Nothing here rebuilds a
  // policy, and `security/csp.test.ts` fails if that changes.
  const renderedCsp = response.headers.get('Content-Security-Policy');
  // Only for a rendered page: a guard redirect or a JSON result takes the
  // locked-down policy, which needs no origins and so costs no read.
  const formAction = renderedCsp
    ? formActionDirective(await workshopBaseUrls())
    : '';
  response.headers.set(
    'Content-Security-Policy',
    renderedCsp
      ? `${renderedCsp}; ${FRAME_SRC_DIRECTIVE}; ${formAction}`
      : LOCKED_DOWN_CSP,
  );
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=()',
  );
  response.headers.set(
    'Strict-Transport-Security',
    'max-age=31536000; includeSubDomains',
  );
  // Never let the browser reuse a cached HTML document without revalidating.
  // The document references content-hashed `_app/immutable` chunks; a stale
  // cached page points at hashes a later deploy has deleted -> 404 on boot.
  // (The immutable assets themselves are served by adapter-node's static
  // handler before this hook, so their long-lived caching is untouched.) Only
  // stamp pages that haven't already set their own policy, so endpoints with
  // explicit cache headers - e.g. the no-store diploma PDFs - keep theirs.
  if (
    !response.headers.has('Cache-Control') &&
    response.headers.get('Content-Type')?.includes('text/html')
  ) {
    response.headers.set('Cache-Control', 'no-cache');
  }
}

// Cuid v2 (default Prisma) is 24+ lowercase alphanumeric chars. We keep the
// shape check loose to remain forward-compatible with cuid2 / id changes,
// but tight enough to reject obvious garbage before hitting the DB.
const TRACKING_ID_RE = /^[a-z0-9]{20,40}$/i;

function recordOpenIfTracked(event: Parameters<Handle>[0]['event']) {
  const trackingId = event.url.searchParams.get('tracking_id');
  if (!trackingId || !TRACKING_ID_RE.test(trackingId)) return;
  markRecipientOpened(trackingId);
}

/**
 * One connection row per request into a space, and one visit row when the
 * route is in the map. The connection matches by prefix and the visit by exact
 * route id, which is why the two are not one call: a day spent on a page the
 * map does not name is still a day this person came.
 *
 * GET only: a form POST is an action, and actions record themselves on site.
 *
 * AN EVENT-SCOPED VIEW CARRIES ITS EVENT, and it has to come from the route
 * params here because nothing else in the request knows it. Leaving it null cost
 * twice over: `stats_feature_usage` filtered by `eventId` answered zero for
 * every dev view, and, worse, `eventId` is part of the composed dedupe key, so
 * one member opening two events' émargement inside the same 30-minute bucket
 * wrote a single row and the second was silently dropped by `skipDuplicates`.
 *
 * Read only when the catalogue says the feature is event-scoped, so a route with
 * an `[id]` that is not an event (the talent fiche) cannot leak that id into the
 * event column. `[id]` on the dev event routes and `[eventId]` on the talent
 * feedback route are the two spellings in the map.
 */
function recordVisit(event: Parameters<Handle>[0]['event']) {
  if (event.request.method !== 'GET') return;
  const routeId = event.route.id;
  if (!routeId) return;
  const ctx = { locals: event.locals };
  const view = USAGE_VIEW_ROUTES[routeId];
  if (view) {
    const eventId =
      USAGE_FEATURE_DEFS[view].scope === 'event'
        ? (event.params.eventId ?? event.params.id ?? null)
        : null;
    recordUsage(view, { ...ctx, eventId });
  }
  const connection = usageConnectionFeature(routeId);
  if (connection) recordUsage(connection, ctx);
}

export const handle: Handle = async ({ event, resolve }) => {
  // 0. A write a browser sent from another site is refused before anything
  // runs, for every route: see `security/crossSite.ts` for why kit's own check
  // is not enough.
  if (isCrossSiteWrite(event.request, event.url.origin)) {
    const refused = new Response('Cross-site requests are forbidden', {
      status: 403,
    });
    await setSecurityHeaders(refused);
    return refused;
  }

  recordOpenIfTracked(event);

  // 1. Get session from BetterAuth
  const sessionData = await auth.api.getSession({
    headers: event.request.headers,
  });

  event.locals.user = sessionData?.user ?? null;
  event.locals.session = sessionData?.session ?? null;
  event.locals.staffProfile = null;
  event.locals.talent = null;
  event.locals.stagePhaseOverride = null;
  event.locals.impersonator = null;
  event.locals.talentCampusName = null;
  event.locals.talentCampusId = null;
  event.locals.talentTimezone = null;
  event.locals.armedRealSends = false;
  event.locals.armedRealSendsUntil = null;
  event.locals.devRedirectPin = null;

  // 1.5 An impersonated session acts on the admin's authority, so it holds
  // only while that admin still is one (see `loadImpersonator`). Checked
  // before anything is loaded for the target: a revoked session is answered
  // on this very request, by `revokeImpersonation`. BetterAuth stores the
  // admin's user id in `session.impersonatedBy`.
  const impersonatedById = impersonatedBy(event.locals.session);
  if (impersonatedById && event.locals.session) {
    const impersonator = await loadImpersonator(impersonatedById);
    if (impersonator) {
      // The real admin, so analytics attribute actions to the actor and not
      // to the impersonated user.
      event.locals.impersonator = impersonator;
      // Keep an actively-used impersonation session from hitting its hard
      // wall: slide its expiry forward so an admin testing a talent's flow is
      // never bounced to login (which would drop their own admin session
      // too). An abandoned session still lapses after the idle window.
      slideImpersonationExpiry(event.locals.session);
    } else {
      const revoked = await revokeImpersonation(
        event.request,
        impersonatedById,
      );
      await setSecurityHeaders(revoked);
      return revoked;
    }
  }

  // 2. Load profiles + refresh role from DB in a single query.
  // BetterAuth caches the session payload (including role) in a cookie for 5
  // minutes, so locals.user.role can lag behind the DB after admin changes,
  // OAuth provisioning, or first login. Hydrating from bauth_user every
  // request gives every consumer a fresh role.
  if (event.locals.user) {
    const record = await prisma.bauth_user.findUnique({
      where: { id: event.locals.user.id },
      select: {
        role: true,
        name: true,
        image: true,
        staffProfile: { include: { campus: true } },
        // Staff notes about a talent live in their own table (`Note_TalentNote`),
        // never on the Talent row, so there is nothing staff-only to strip from
        // `locals.talent` here: the leak the old `note` column had to omit is
        // structurally gone.
        talent: true,
      },
    });

    if (record) {
      event.locals.user.role = record.role;
      event.locals.user.name = record.name ?? event.locals.user.name;
      event.locals.user.image = record.image ?? event.locals.user.image;
      event.locals.staffProfile = record.staffProfile;
      event.locals.talent = record.talent;
    }

    // Talents have no direct Campus relation; their effective campus is the
    // one from their most recent participation. Resolve it here for analytics
    // (talentCampusName) so the root layout doesn't re-run the same lookup, and
    // for the timezone their sign-in day is read in (2.5).
    // Staff carry their campus on the profile, so only talents need this.
    // Shared with onboarding's early-bird scope via resolveTalentCampus.
    const talentCampus =
      !event.locals.staffProfile?.campusId && event.locals.talent
        ? await resolveTalentCampus(prisma, event.locals.talent.id)
        : null;
    if (talentCampus) {
      event.locals.talentCampusName = talentCampus.campusName;
      event.locals.talentCampusId = talentCampus.campusId;
    }
    if (event.locals.talent && !event.locals.staffProfile?.campusId) {
      // A talent with no enrolment has no campus; `Europe/Paris` is the
      // `Campus.timezone` default.
      event.locals.talentTimezone =
        talentCampus?.campusTimezone ?? 'Europe/Paris';
    }

    event.locals.stagePhaseOverride = readDevPhaseOverride(event);

    // 2.5 Stamp the talent's activity projections (fire-and-forget, but for
    // the run of days, which the page may have to tell of). Three durable
    // facts derived from this real request:
    //   - `firstLoginAt`: set once, on the first real request, and cleared only
    //     by a reset to import.
    //     It is the durable source for "première connexion" / the cohort funnel's
    //     "connected" gate, replacing a probe of bauth_session (whose rows are
    //     deleted by logout, identity repair and account relinks, so a real
    //     login would read "Jamais" once its session vanished).
    //   - `lastActiveAt`: throttled to once per day.
    //   - the run of consecutive days (`streakDays` / `streakLastDay`, and the
    //     visit day before it, `streakPreviousDay`), counted on calendar days
    //     in the campus timezone, which the rolling 24 hours of `lastActiveAt`
    //     cannot tell apart: a visit at 9:00 then one at 8:00 the next morning
    //     is two days, and that throttle skips the second.
    //     Before the route guards, like the other two: a talent sent on to the
    //     charte has still opened Jump that day. Not usage tracking, which is
    //     recorded at 3.5 and never names the talent.
    // Skip all three while impersonated: the request is an admin testing the
    // talent's experience, not the talent being active. Counting it would
    // falsely mark a never-logged-in talent as connected.
    if (event.locals.talent && !impersonatedById) {
      const now = new Date();
      const talent = event.locals.talent;
      // Awaited, unlike the two stamps below: the day's first visit may earn
      // a run-of-days badge (#448), and the page this request renders is the
      // one that tells the talent of it (#556). Left to finish on its own, the
      // award raced that page's load, and the badge was told a visit late, or
      // after the greeting had already said the same run of days. It writes
      // once per talent and per day; every other request returns at once.
      await recordSignInDay(
        talent,
        event.locals.talentTimezone ?? 'Europe/Paris',
        now,
      ).catch((e) => console.warn('[talent streak] update failed:', e.message));
      const needFirstLogin = talent.firstLoginAt == null;
      const lastActive = talent.lastActiveAt;
      const lastActiveStale =
        !lastActive ||
        now.getTime() - lastActive.getTime() > 1000 * 60 * 60 * 24;
      if (needFirstLogin || lastActiveStale) {
        prisma.talent
          .update({
            where: { id: talent.id },
            data: {
              lastActiveAt: now,
              ...(needFirstLogin ? { firstLoginAt: now } : {}),
            },
          })
          .catch((e) =>
            console.warn('[talent activity] update failed:', e.message),
          );
        talent.lastActiveAt = now;
        if (needFirstLogin) talent.firstLoginAt = now;
      }
    }

    // 2.6 The same two projections for a staff member, and the same reasoning
    // line for line. `StaffProfile` carried no activity column at all until
    // this, so an account invited and never opened was indistinguishable from
    // one in daily use.
    //
    // They are not redundant with `Usage_FeatureUse`: that table is purged at
    // the raw retention window, so a MAX over it loses exactly the interesting
    // case, "never opened since the invitation", which has no row at any
    // retention. Skipped under impersonation for the same reason as above, and
    // because an admin testing a dev screen is not that dev working.
    if (event.locals.staffProfile && !impersonatedById) {
      const now = new Date();
      const profile = event.locals.staffProfile;
      const needFirstLogin = profile.firstLoginAt == null;
      const lastActive = profile.lastActiveAt;
      const lastActiveStale =
        !lastActive ||
        now.getTime() - lastActive.getTime() > 1000 * 60 * 60 * 24;
      if (needFirstLogin || lastActiveStale) {
        prisma.staffProfile
          .update({
            where: { id: profile.id },
            data: {
              lastActiveAt: now,
              ...(needFirstLogin ? { firstLoginAt: now } : {}),
            },
          })
          .catch((e) =>
            console.warn('[staff activity] update failed:', e.message),
          );
        profile.lastActiveAt = now;
        if (needFirstLogin) profile.firstLoginAt = now;
      }
    }
  }

  // 3. Route guards
  const guardResponse = await applyRouteGuards(event);
  if (guardResponse) {
    await setSecurityHeaders(guardResponse);
    return guardResponse;
  }

  // 3.5 Record the visit and the connection (fire-and-forget, see `recordUsage`).
  //
  // AFTER the guards, so a request that gets redirected is never counted as a
  // visit to the page it never reached. Every `*_view` and `*_connection` key is
  // recorded here and nowhere else: one rule instead of a judgement call per
  // page, and it keeps usage writes out of `load` functions, which SvelteKit
  // also runs on speculative hover-preload.
  //
  // A hover-preload is indistinguishable from a click on the server, so visit
  // counts do include preloads. That is what the 30-minute bucket is for, and it
  // is also why no product decision rests on a visit count alone: the keys that
  // carry decisions are the actions, exports and documents, which a hover never
  // reaches.
  recordVisit(event);

  // Run the route (loads + actions) inside a request context carrying the
  // acting human's email, so the dev-redirect trap can route trapped mail to
  // whoever drove the request rather than the shared env list. Captured here,
  // after `locals.user` is hydrated; inherited by fire-and-forget sends the
  // route schedules (e.g. the onboarding parent-welcome mail).
  //
  // Prefer the impersonator: when staff impersonate a talent to test the
  // onboarding flow, the *real* human is the admin behind the session, and
  // their `@epitech.eu` address is a real mailbox, whereas the impersonated
  // talent's email is often a seeded placeholder no one can receive. So the
  // designed "experience it as a talent" path (impersonation) traps mail to
  // the tester regardless of the talent's email. The same human owns the
  // personal dev-redirect lists the trap prefers over the env fallback.
  const actingStaff = event.locals.impersonator ?? event.locals.staffProfile;
  // Armed real sends: a deliberate, signed, auto-expiring per-user override
  // that lifts the dev-redirect trap for the human's own session.
  const armed = readArmedState(event);
  event.locals.armedRealSends = armed.armed;
  event.locals.armedRealSendsUntil = armed.until;

  // Dev-redirect pin (trapped envs only). Two roles:
  //   - logged OUT: make the arming admin look like the request actor, so the
  //     OTP login mail routes to their inbox: the functional case the pin
  //     exists for (a logged-out send otherwise has no actor and falls to the
  //     shared env list). The pin can only pick a destination inside the trap,
  //     never lift it.
  //   - logged IN as the armer: cosmetic only, surface the amber confirmation
  //     banner (mirrors the real-sends banner) so the admin sees the pin is
  //     armed and can log out to test. The actor is already correct here, so
  //     we do NOT let the pin override it.
  let pinnedStaff: {
    email: string | null;
    devRedirectEmails: string[];
    devRedirectPhones: string[];
  } | null = null;
  const pin = readDevRedirectPin(event);
  if (pin) {
    const loggedOut = !event.locals.user;
    const isArmer = pin.userId === effectiveUserId(event.locals);
    if (loggedOut || isArmer) {
      const pinned = await prisma.bauth_user.findUnique({
        where: { id: pin.userId },
        select: {
          email: true,
          staffProfile: {
            select: { devRedirectEmails: true, devRedirectPhones: true },
          },
        },
      });
      if (pinned) {
        const staff = {
          email: pinned.email ?? null,
          devRedirectEmails: pinned.staffProfile?.devRedirectEmails ?? [],
          devRedirectPhones: pinned.staffProfile?.devRedirectPhones ?? [],
        };
        // Predict the destination with the same helper the live routing uses,
        // so the banner can never claim an inbox the send won't reach.
        event.locals.devRedirectPin = {
          until: pin.until,
          to: staffBulkDevRedirectEmails(staff.devRedirectEmails, staff.email),
        };
        // Override the actor only when logged out; a logged-in armer already
        // routes to themselves and must not be impersonated by their own pin.
        if (loggedOut) pinnedStaff = staff;
      }
    }
  }

  const response = await runWithRequestContext(
    {
      actorEmail:
        event.locals.impersonator?.email ??
        event.locals.user?.email ??
        pinnedStaff?.email ??
        null,
      devRedirectEmails:
        actingStaff?.devRedirectEmails ?? pinnedStaff?.devRedirectEmails ?? [],
      devRedirectPhones:
        actingStaff?.devRedirectPhones ?? pinnedStaff?.devRedirectPhones ?? [],
      armedRealSends: armed.armed,
    },
    () =>
      resolve(event, {
        // A function replacer, not the string itself: `String.replace` reads `$&`
        // and `$1` out of a replacement, and the expression below is generated by
        // a dependency, so a future version of it containing either would be
        // silently corrupted here.
        transformPageChunk: ({ html }) =>
          html.replace(THEME_INIT_TOKEN, () => THEME_INIT),
      }),
  );
  await setSecurityHeaders(response);

  return response;
};
