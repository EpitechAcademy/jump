---
paths:
  - "frontend/src/lib/domain/badges.ts"
  - "frontend/src/lib/server/services/badgeAwards.ts"
  - "frontend/src/lib/server/adminApi/writes/badges.ts"
  - "frontend/src/routes/api/jobs/award-badges/**"
  - "frontend/scripts/seed/catalog/badges.ts"
  - "frontend/scripts/seed/catalog/badgeArt.ts"
  - "frontend/src/lib/server/badgeArtSanitize.ts"
  - "frontend/src/lib/server/services/badgeStickerPreview.ts"
  - "frontend/src/lib/server/talent/badgeCollection.ts"
  - "frontend/src/lib/components/talent/{EpidexCard,BadgeSticker}.svelte"
---

# Badges

A talent earns a badge on their journey when one of their counters reaches its rule (#448), keeps it, and finds it in « Mon Epidex » on Mon parcours, where their duck explains it (#551). They are not the printed name badges of an event (`badges.pdf`).

## A badge is data, a counter is code

- **The PO writes badges, by describing one to Claude** (`write_badge`, read back by `config_badges`). A badge is a label, a condition, a group, a drawing and a rule. Creating one on an existing counter needs no development.
- **The counters are a closed catalogue** (`BADGE_COUNTERS` in `domain/badges.ts`), each with the filters it takes. A new counter is one entry there and its query in `badgeHolders`, written when a badge needs it, and it lists the act that moves it (below). Nothing is collected for a counter: each reads facts Jump already holds (the run of days, #447, was the one addition).
- **A counter says what reaching it rewards** (`rewards`): something the talent did, or coming to Jump. Only the run of days rewards a visit. It is the counter's to say, never the badge's or the PO's: a visit is never celebrated as an effort (`mascot.md`), and a rule on the run of days marked as an effort would be exactly that. `config_badges` returns it with each counter.
- **A rule keeps exactly what its condition names, and shows it.** A filter counts every event or activity it holds, those it will be given too, so a category wider than the condition awards past it: the seed's « Finisher 2nde » (« Venir au stage de Seconde ») filtered `stage`, which holds the stage de troisième as well. `badgeRuleCoverage` names what a rule's filters keep, through the filters `badgeHolders` counts with, and `write_badge`'s dry run and `config_badges` on one badge return it (`covers`), since a number of holders cannot show a filter too wide. A format that comes back is filtered by a category made for it, never by `eventIds`, which a fixed rule keeps from counting a later edition.
- **A counter reads the rule the rest of Jump reads**, imported, never restated: an enrolment is one the talent's space shows (`shownEnrolmentWhere`), a visit is one the dev space counts on an event that is over (`attendedShownBeforeWhere`), an activity is finished as `isActivityFinished` says, a first place is the place the game finished at (`MinigameAttempt.rankAtFinish`, what the rank bonus pays, never revised). A badge that counted its own way would contradict the figures the PO reads elsewhere.

## A badge is drawn, by the model the PO talks to

- **One SVG per badge** (`Badge_Definition.art`): the mockup's stickers are each drawn for their badge, and the outline, pictogram and colours #448 picked from closed lists could draw none of them (#551). Only the inside is stored, in an 80-unit square; the frame is code (`badgeStickerSvg` in `domain/badges.ts`), shared by the collection and the preview, so every sticker has the same size and margin whatever its author wrote, and the frame clips: nothing a drawing says paints past its sticker onto the page. The style is in `write_badge`'s description, the model being the author in practice.
- **The drawing goes straight into a talent's page**, often a minor's, with no sandboxed renderer behind it, so `screenBadgeArt` is the wall, not a courtesy: an allowlist of shapes, text and presentation attributes, `font-family` Space Mono or Anton, and no `id`, `style`, address, `url()` or script. The allowlist reaches the values: each is held to its attribute's form (a number, a colour, path data, a transform's own functions), never searched for what it must not say, because the browser reads a presentation attribute as CSS, where `u\72l(` is `url(`, and fetched the address one named (review of #557). Stored as written or not at all, like a certificate's design (`sanitizeRemoved.ts` names what would have been removed). No `id` also means thirty drawings on one page cannot paint each other. The CSP's `script-src` is a backstop, never the reason the list may loosen. A stored drawing is outside the `DESIGN.md` contract, as a certificate's is.
- **The admin sees it before a talent does.** `config_badge_preview` renders the sticker earned and still to earn, and the apply of `write_badge` answers with its link rather than the drawing it was sent. A badge is drafted archived (nobody is awarded or shown an archived badge they do not hold), previewed, redrawn, then unarchived, which is when the dry run counts who receives it. `config_badges` returns a drawing only for the badge `badgeKey` names: twenty of them on every read would cost the model a few dozen kilobytes to rewrite none.

## What the talent sees

- **« Mon Epidex » is the mockup as displayed**: a count of held over shown, then every badge in the PO's order, earned ones in colour and tilted, the others as a silhouette under their name (`EpidexCard`, `BadgeSticker`). The group orders it and is never shown; nor are a date or a condition: the mockup's grouped, dated version is code it never displays, and what is displayed is what the PO approved.
- **The duck is its voice.** A click asks him (`explain`): one of the badge's lines for the state it is in (`badgeEarned`, `badgeToEarn`, each line naming its badge), or its condition when the PO wrote none. That condition is a safety net, not a voice: it is the rule (« S'inscrire à 3 événements ») and reads flat beside lines written in his, so every badge gets both its lines, in the same tone as the others, when it is created (`write_badge` asks the model for them, and the seed refuses a badge without them). `mascot.md` says how he answers, asleep included. The lines come with the page (`loadBadgeCollection`), so a click needs no request and the header's voice never grows with the catalogue.
- **A badge still to earn says exactly what earns it**: the act, the number and where, in its condition (« Venir à 5 Coding Clubs ») and in each of its `badgeToEarn` lines (« Viens à 5 Coding Clubs… »), never a hint. The mockup's lines hinted (« Encore quelques Coding Clubs… »), and the PO, after a first look, turned that down: it works for players who try hard to find out, which talents are not. The condition is the rule rather than a sentence about its holder, since the duck says it in both states when no line is written. `write_badge` and `write_mascot_line` say so to the model that writes them.
- **An archived badge stays with its holders**, with its month, and leaves everybody else's collection: nobody can earn it any more. With no badge shown at all, the collection is left out of the page rather than reading « 0 / 0 ».

## An award is a fact

- **`Badge_Award` is never taken back**: not when the counter goes down (a run of days that restarts), not when the badge is archived. So an award has to keep meaning what it says, which is why **a badge's rule is fixed once it exists**. Its label, condition, group and drawing stay editable.
- **Creating a badge is two-step (class B).** The apply awards the badge to every talent who already meets the rule, dated that day, and that cannot be undone, so the dry run says how many talents it would reach (`newHolders`) and what its filters keep (`covers`), and the admin checks the rule against both first. The count is in the plan, so a talent who comes to meet the rule between the two calls makes the apply stale rather than award a number nobody approved.
- **Only a badge nobody holds is deleted** (`remove`), the shape `write_campus` gives its own: refused while any talent holds it, so it can only take away a badge nobody has seen, which writing it again gives back, and it frees the key and the label to do so. The duck's lines about it go with it (they name it), so its dry run lists each one (`deletesLines`) and the audit row keeps them: they are the PO's words, and a delete that took them unseen would be the cascade class C forbids. The common case is a badge on an event to come with its rule written wrong. A held badge is archived instead: nobody earns it any more, its holders keep it, and a new rule takes a new badge. A delete of a held badge would take back what talents earned, on a key any model can read, which is class C.
- **An award is born owed its announcement** (`Badge_Award.seenAt`, null until the talent's duck has told them of it, #556). The mark says what the talent was shown, never whether they hold the badge, and it is written once: `markBadgeAwardsSeen` stamps only an award still owed, so a stale tab moves nothing. The migration that added it marked nothing, on purpose: the day it shipped, every badge a talent already held was owed, and announced at their next visit (decided 02/12/2026).
- **An erased account loses its badges, a reset to import too, a merge keeps the earlier day** of a badge both talents held, told once either of them was told of it (`talentScopedData.integration.test.ts`, and `talentMerge.integration.test.ts` for the day and the mark).

## Who awards, and when

One function decides, `awardDueBadges` (`services/badgeAwards.ts`): set-wise, one grouped query per live badge. Three callers:

1. **`write_badge`**, for the badge it creates or unarchives, over every talent.
2. **The talent's own acts**, in the act's transaction and only for the counters it moves, so a badge arrives with what earned it: a daily game finished (`xp`, `dailyFirstPlaces`), an activity's progress (`xp`, `finishedActivities`), a questionnaire sent (`questionnaires`), the onboarding signed (`xp`), the day's first visit (`signInStreak`). The run of days has to be awarded there: it can restart at the next visit, before any sweep has seen the day it reached.
3. **The sweep** (`POST /api/jobs/award-badges`, hourly, scheduled in `jump-k3s`), for what no act of the talent writes: an event ending (a visit only counts once its event is over, and nothing is written then), a status Salesforce sends, an émargement or a closing the staff writes, an admin's configuration, a reward granted from a file, a merge.

A new writer of a counter's facts is either one of the talent's acts, and calls `awardDueBadges` for its counters, or it is not, and the sweep covers it within the hour. Never evaluate on every request: a visit is not an achievement (`mascot.md`).

`badgeAwards.ts` takes its client as a parameter and imports nothing from SvelteKit, so the seed awards its generated world through it rather than restating the rules.
