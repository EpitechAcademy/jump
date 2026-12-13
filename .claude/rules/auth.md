---
paths:
  - "frontend/src/lib/server/auth/**"
  - "frontend/src/lib/server/auth.ts"
  - "frontend/src/lib/auth-client.ts"
  - "frontend/src/lib/domain/permissions.ts"
  - "frontend/src/hooks.server.ts"
  - "frontend/src/routes/**/login/**"
  - "frontend/src/routes/**/oauth/**"
  - "frontend/src/routes/api/auth/**"
  - "frontend/src/routes/api/avatars/**"
  - "frontend/src/routes/api/jobs/**"
  - "frontend/src/lib/server/cronJob.ts"
  - "frontend/src/lib/server/services/microsoftProfile.ts"
  - "frontend/src/routes/api/test/login-as/**"
  - "frontend/scripts/{accept-invitation,bootstrap-admins}.ts"
  - "frontend/src/lib/server/services/__integration__/{avatarAccess,emailOtpAudience,microsoftOAuthCallback,staffDoor}.integration.test.ts"
  - "frontend/src/lib/server/services/__integration__/microsoftSignIn.ts"
  - "frontend/tests/e2e/auth.setup.ts"
---

# Auth and role gating

## Guards and role gating

Route guards in `src/lib/server/auth/guards.ts` enforce role-based access. Session data is loaded in `hooks.server.ts` into `event.locals` (user, session, staffProfile, talent).

Staff are routed by `StaffProfile.staffRole` (Prisma `StaffRole` enum: `admin`, `superdev`, `dev`). After login, staff redirect to their role-specific space. Guards block cross-space access and redirect to correct space. Role-to-path mapping lives in `src/lib/domain/staff.ts` (`getStaffRoleRedirectPath`).

| StaffRole         | Space                                |
| ----------------- | ------------------------------------ |
| `admin`           | `/staff/admin/`                      |
| `superdev`, `dev` | `/staff/dev/`                        |
| `null`            | blocked, shown "contact admin" error |

Client-side auth at `src/lib/auth-client.ts` (browser-side BetterAuth).

### Role groups

Inside a workspace, role-based gating goes through **one table** of named role groups in `src/lib/domain/permissions.ts`:

| Group            | Roles             | Use for                                                  |
| ---------------- | ----------------- | -------------------------------------------------------- |
| `devMember`      | `superdev`, `dev` | Dev workspace daily ops (participants, closings, update) |
| `realSendArmers` | `admin`           | Arming real outbound sends / login-redirect pin          |

- **Client:** `const canEdit = $derived(can('devMember', page.data.staffProfile?.staffRole))`, then apply one of the UI patterns below. Import: `#lib/domain/permissions`.
- **Server:** `requireStaffGroup(locals, 'devMember')`. Import: `#lib/server/auth/guards`. Call it in every mutating action, or at the top of a `load` to gate a whole route.

**There is no superdev-only group today.** `superdev` and `dev` are permission-identical; the only thing the enum still separates is which roles a superdev may invite (`INVITABLE_STAFF_ROLES`, a catalogue, not a gate). Add a group back to `STAFF_GROUPS` the day a lead-only action exists. Never inline a `['superdev']` array at a call site.

**UI pattern rule: pick one per site, do not mix:**

| Pattern           | When                                                     |
| ----------------- | -------------------------------------------------------- |
| Hide              | Nav entries to restricted destinations (sidebar, menus)  |
| Disable + tooltip | Mutating controls visible on shared screens              |
| Redirect / 403    | Direct URL access, via `requireStaffGroup` in the `load` |

### Remote functions carry their own gate

No route guard reaches a remote function. `applyRouteGuards` reads `event.route.id`: a `query` arrives on `/_app/remote/…` with no route at all, and a `command` names the page it came from in `x-sveltekit-pathname`, a header the caller writes. So a remote function is declared only through `gatedQuery` / `gatedCommand` (`#lib/server/remoteFunctions.ts`), which take a `RemoteGate` and run it before the schema and the body; `remoteFunctions.test.ts` refuses kit's own `query`, `command`, `form` and `prerender` anywhere else.

- `{ admin: true }` and `{ staff: group }` are `requireAdminSession` and `requireStaffGroup`.
- `{ talent: 'appOpen' }` is what every talent page past the welcome splash, the wizard and `/charte` asks, read off `talentStanding`, which the route guards read too. `{ talent: 'signedIn' }` is for what the wizard itself needs, never for the talent's own data before the charte.
- `form` stays out: Jump's forms are superforms, and a second form system is a decision for the whole codebase.

A file named `remote.<ext>` is a remote module to kit wherever it sits, so name a server helper otherwise (`images/copy.ts` was `images/remote.ts`).

### Machine secrets: one comparison

`/api/*` routes authenticate themselves (`applyRouteGuards` skips them). The env-var credentials a machine sends as `Authorization: Bearer …` (`CRON_SECRET`, `WORKER_API_TOKEN`, `LOAD_TEST_SECRET`) are compared by `bearerMatches` / `requireBearerSecret` (`auth/bearerSecret.ts`) and nowhere else: an unset secret refuses everything, the comparison is constant time. A cron job is `export const POST = cronJob(name, run)` (`#lib/server/cronJob.ts`), never a handler that checks the secret itself; `cronJob.gate.test.ts` calls every export under `routes/api/jobs/` without the secret and fails on anything but a 401. The block used to be copied into each job, and the copy is where the `!==` comparison every job carried until 27/05/2026 lived on.

### A file route names its reader

A session is not an authorization. A route under `/api` that streams one person's file (a photo, a signature, a document) decides who may read it, and that decision lives in the module that owns the file, not in the handler: `readAvatar` sits beside `syncMicrosoftAvatar`, which writes the photo. `GET /api/avatars/[userId]` checked only `locals.user`, so a talent read an admin's photo by id (#588); an id that is hard to guess is no gate, since ids show up in staff pages, imports and shared links. A refusal answers 404, like a missing file, so it discloses neither the account nor the file.

## Auth System

Uses **BetterAuth** (`src/lib/server/auth.ts`) with two methods:

- **Microsoft OAuth** for staff and admins (must be `@epitech.eu`)
- **Email OTP** (6-digit, sent via Resend) for students and parents

**The two doors are disjoint, and that is now enforced rather than described.**
It was not for a long time: the role filter lived in the `/login` page action,
and BetterAuth's own routes are mounted **under** it (`/api/auth/*`, which
`guards.ts` treats as public), so a code request followed by a code sign-in on a
staff address minted a full staff session - the Azure tenant restriction and its
MFA bypassed, against a code stored in plaintext, on an `admin` account that
carries impersonation of every talent. `disableSignUp: true` only ever stopped
account creation.

- **`resolveOtpIdentity`** (`server/auth/otpAudience.ts`) is the one answer to
  "may this address use the OTP door", read by the gate, by the server-side mint
  path and by the `/login` action, so the page and the routes underneath it
  cannot drift apart again. It is a **positive allowlist and staff-deny comes
  first**: a `StaffProfile` **or** a staff `bauth_user.role` refuses. Both halves
  earn their place - the profile is the truth about what someone can do, the
  column is what BetterAuth's admin plugin gates impersonation on, and testing
  `talent` first (as the action did) admits the row carrying both that bad
  Salesforce data produces.
- **`emailOtpAudienceGate`** (`server/auth/emailOtpAudienceGate.ts`) is a
  BetterAuth `before` hook over every path carrying `email-otp`, so an endpoint a
  future release adds is covered on arrival, inside the `/email-otp/` prefix or
  beside it (two of today's nine already are). It is **not** a check inside
  `sendVerificationOTP`, and that is the load-bearing part: the send endpoint
  writes the `bauth_verification` row **before** it looks the user up, and awaits
  the callback through `runInBackgroundOrAwait`, which swallows the rejection and
  still answers `200`. Refusing in the callback leaves a live code behind under
  the refused address. A `before` hook also covers `auth.api.*`, since both
  surfaces reach the endpoint through the same dispatcher.
- **A refusal discloses nothing, because it is not an answer of ours.** The hook
  substitutes an address BetterAuth has never seen (`.invalid`, one per request)
  and lets the plugin's own unknown-address path reply: `200 {success:true}` on
  the emitting routes under `disableSignUp`, `INVALID_OTP` on the consuming
  ones. Reproducing those two responses instead is the shape that shipped and
  had to be replaced, and the reason is the one a `before` hook cannot avoid: it
  runs ahead of body validation, so it would also have to answer for every
  request the endpoint rejects before its user lookup (`{email}` with no `type`,
  or `type: 'change-email'`), where a 400 for an eligible address against a 200
  for every other one discloses on an unauthenticated route precisely the bit
  the silent success exists to hide. Substituting keeps validation, error
  shapes and timing upstream where they belong; the parity is asserted per
  route, per malformed body, in `emailOtpAudience.integration.test.ts`.
- **None of the plugin's routes is served over HTTP**, by the allowlist below.
  Jump never needed them (every caller uses `auth.api.*`), and mounted they
  skipped the per-email ledger in `server/auth/rateLimiter.ts`: one address
  mailed 100 codes to a talent in a minute. That ledger is the only OTP limit
  on purpose, because a per-IP one locks out a whole cohort behind a campus
  NAT. A new caller that sends or checks a code for a visitor goes
  through it.
- **The plugin's two server-only endpoints carry no path**, so a matcher cannot
  see them. `server/auth/otpSession.ts` owns both halves of the credential
  (`mintSigninOtp`, `establishOtpSession`) and checks the audience itself.
- **The admin plugin is not served over HTTP either**, by the same allowlist.
  An admin session reached its routes directly: `impersonate-user` opened a
  session on a guardian, whom Jump never offers, with no
  `Audit_ImpersonationEvent` row, and `set-role` wrote `bauth_user.role`
  without the `StaffProfile.staffRole` it pairs with (security audit run-1). Impersonation starts and stops only through
  `server/auth/impersonate.ts` (`POST /api/impersonation/stop` for the way
  back, under `/api` so an impersonated session reaches it), and a role
  changes only through `updateStaffRole` in `services/staffAdminService.ts`.
  The browser ships no `adminClient()`.
- **An impersonation holds only while its admin is still one**, checked by
  `hooks.server.ts` on every request (`loadImpersonator`), not revoked where
  a role changes. The session is a row on the target whose `impersonatedBy`
  has no relation, so a demoted or deleted admin kept acting as a talent for
  as long as they stayed active (security audit run-1). Role writers are
  spread over services, scripts and reconciliation, and BetterAuth's cookie
  cache serves a deleted row for five minutes, so a check at the writers
  would be neither complete nor immediate. A refused session goes through
  `revokeImpersonation`: back to the admin's own session if they still have
  one, signed out otherwise, audit window closed either way.
- **Over HTTP, BetterAuth serves the staff door and nothing else:**
  `POST /sign-in/social` and `/callback/microsoft`, the two routes the browser
  client calls. `server/auth/httpSurface.ts` is an allowlist (an `onRequest`
  plugin), not BetterAuth's `disabledPaths` denylist, so a route a release
  adds, core or plugin, is closed on arrival. It also holds the sign-in to
  the body the login page sends: `scopes` would bring the refresh token back,
  and `idToken` signs in with a token minted elsewhere. Every other flow (OTP, the
  session read in `hooks.server.ts`, logout, impersonation) runs through
  `auth.api.*`, which the allowlist never sees. The core account, user and
  session routes act on `session.user`, which for an impersonation session is
  the target: mounted, an admin acting as a member of staff read their stored
  Microsoft tokens (`get-access-token`), renamed them and signed them out
  everywhere, unaudited (security audit run-1). A new browser call to
  `/api/auth` means a new entry there, argued for; prefer a Jump route that
  calls `auth.api.*`.
- **A write a browser sends from another site is refused in `hooks.server.ts`,
  for every route** (`security/crossSite.ts`, the rule of Go's
  `CrossOriginProtection`). Kit's `csrf.checkOrigin` covers form content types
  only, the session cookie is `SameSite=Lax`, and the CTFd instances share
  production's site (`*.epiboost.fr`): a script on one could POST a bodyless
  `fetch` to any JSON `+server.ts` as a logged-in admin, such as the test send
  from the official sender (security audit run-1). A caller with neither
  `Sec-Fetch-Site` nor `Origin` is a server and passes on its own secret. A
  new flow where a browser writes to Jump from another origin (a `form_post`
  OAuth return, an embedded form) is refused until argued for here.
- **Opening a staff session locally, without Azure:** `POST /api/test/login-as`
  with `Authorization: Bearer $LOAD_TEST_SECRET`, then paste the returned cookie
  into the browser. No new mechanism and nothing to arm in production: the
  endpoint exists for the load-test driver, is gated by `assertLoadTestAuth`
  (secret set, bearer matching, and never where `OUTBOUND_MODE=real`, #577),
  and `tests/e2e/auth.setup.ts` already mints every role's session
  through it for the same reason ("staff authenticate through Microsoft OAuth and
  talents through an emailed OTP, neither of which a headless run can walk").
  The OTP door used to be what stood in for this; it is not a substitute for a
  door being open in production.

**A staff `bauth_user` carries `emailVerified = true`, and that is an invariant
rather than a detail of its row.** It is the only thing standing between the
staff door and a lockout, because BetterAuth's account-link path ANDs two tests
(`oauth2/link-account.mjs`) and `accountLinking.trustedProviders` answers only
the first. The second, `requireLocalEmailVerified`, defaults to true and reads
the LOCAL column; Entra ID emits no `email_verified` claim unless it is declared
as an optional claim on the app registration, so BetterAuth stamps `false` on
every account it creates and the link is refused with `account_not_linked` the
day that member's `bauth_account` row is gone. Which is not hypothetical: 134 of
139 staff profiles were locked out of preprod when
`20260831120000_add_bauth_account_issuer` deleted every OAuth link and claimed
`trustedProviders` would rebuild them (#348).

Three things hold the invariant, and they are not interchangeable.
`mapProfileToUser` on the Microsoft provider in `server/auth.ts` holds it at
creation, which is where it belongs: reaching that callback means the tenant in
`MICROSOFT_TENANT_ID` authenticated the address and the staff door refuses
anything outside `@epitech.eu`. That reading holds because the server refuses to
boot unless the value is one directory's id (`server/auth/microsoftTenant.ts`):
blank, the provider falls back to `common` without a word, and any directory's
administrator could assert an admin's address and be linked onto their account
(security audit run-1). The migration
`20260915140000_verify_staff_emails_for_oauth_relink` holds it for the rows that
predate that, scoped on `StaffProfile` because that row is the proof the
member was provisioned. And the provisioning scripts (`bootstrap-admins.ts`,
`accept-invitation.ts`) write it themselves, which is the only reason five
accounts could still sign in while the other 134 could not. One script
provisions an admin: a second one, `add-admin-user.ts`, promoted a talent's or
a parent's login that `bootstrap-admins.ts` refuses, and was deleted rather
than kept in step.

**Do not answer a linking refusal by setting `requireLocalEmailVerified: false`.**
It is one line and it works, and it would open implicit linking to every
pre-existing local row rather than to the staff rows the refusal was about. Keep
it at its default. But do not mistake it for a guard over who reaches the staff
space, which is the reading it invites and which is false: it refuses only a row
that has **never authenticated**. A guardian's row is written
`emailVerified: true` at creation (`setParentLogin`),
and a talent's is promoted to `true` by BetterAuth itself the first time they
use the OTP door (`sign-in/email-otp` calls `revokeUnprovenAccountAccess` on an
unverified row). Both link today, and the `bauth_user` rows carrying an
`@epitech.eu` address with `role: 'student'` and a `Talent` attached, which is
what a Salesforce contact holding a staff address produces, are exactly the ones
that do.

**So the thing that protects a non-staff identity is the staff door, not the
link test, and it decides before BetterAuth writes anything.**
`staffDoorRefusal` (`server/auth/staffDoor.ts`) is wired as
`user.validateUserInfo` in `server/auth.ts`, which BetterAuth calls ahead of
each Microsoft write: creating a `bauth_user`, linking onto an existing one (by
address, or through `/link-social`), and signing in on an account already
linked. One rule for all three: outside `@epitech.eu` nobody; a `StaffProfile`
with a role admits; a row carrying a `Talent` or `role: 'parent'` is refused
(`NotStaffAccount`) even when an invitation names its address, because turning
it into staff locks that talent or guardian out of the OTP door and the clash is
a human's to resolve; otherwise a `StaffInvitation` admits and its absence
refuses (`NotInvited`). The codes reach `/staff/login` through
`onAPIError.errorURL`.

**`staff/oauth/callback` provisions, it does not admit.** It used to hold the
whole decision, and could not: BetterAuth redirects there only after it has
created or linked the row and set the session cookie, and only because the
client names it as `callbackURL`. A `sign-in/social` naming `/` kept the session
and the link (security audit run-1). Deciding first also means a refusal leaves
nothing to undo, which retired the release-or-delete logic the callback once
needed. Do not move a refusal back into the callback. What it does check is
that the session's user holds a Microsoft account, the proof the door ran:
the route is public to the guards, so an OTP session reaches it with a GET
and was provisioned from an invitation naming its address, the very clash
the door refuses (`staffOAuthCallback.integration.test.ts`). The suites sign in with
`callbackURL: '/'` on purpose, through `services/__integration__/microsoftSignIn.ts`:
`staffDoor.integration.test.ts` asserts that a refusal leaves no session, no
link and no new row, and the `Talent` row intact;
`microsoftOAuthCallback.integration.test.ts` carries the BetterAuth half, the
register path beside the relink.
