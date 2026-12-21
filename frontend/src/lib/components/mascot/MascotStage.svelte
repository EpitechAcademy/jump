<!--
  The duck's stage (#540): where EpiDuck celebrates what the talent earned, in
  the middle of the screen, drawn large (`atlas="stage"`). One stage for every
  celebration, so two never overlap and each plays once: the XP of each source
  (`activityXp`, `dailyGameXp`…) and the level they reach, as
  `stageCelebrations` lays them out, then the badges they earned (#556).

  A celebration is a gift, not a receipt, so it comes in beats, and what is
  won always comes before what he says about it:
    - an amount pops and counts up as he hops with his joy, and pours into the
      bar of the talent's level, which fills towards the next one; his line
      follows;
    - an amount that takes the talent past a level fills its bar to the end,
      and the new level's badge comes out of it with confetti and a second
      hop; then his one line, the level's;
    - a level reached by XP with no celebration of its own is revealed alone;
    - the badges earned are stuck above him, one scene whatever their number
      (`StageBadges`), with nothing of the amount's in it: no bar, no
      confetti. Each has its moment: he looks up at its silhouette, its
      sticker lands and he hops, its name follows, and the count of the
      talent's collection goes up by one. Several then gather on one sheet.
      Alone, a badge gets the line he says of it in the collection; several
      get one line for the lot.
  The bar is never shown without the amount filling it: alone, it read as a
  page loading. And an amount and the level it reached are one gesture, not
  two scenes and two lines in a row. Everything said at once was read as
  nothing in particular. The figures are the code's, the words the admin's
  (`lineFor`): with no live line he is there and says nothing.

  Nothing on the stage moves to make room for what comes next: the amount and
  its bar, then the badge, share one room above him, and his line has its
  room below him from the first beat. A badge taller than what it replaced
  pushed him down the screen, off it on a short window.

  The stage is dark (`epiDark` at 90%, an `.on-dark` surface), not the
  dialogs' grey: the talent pages are white cards, and white on a grey veil
  over white cards could not be told apart. The duck's white outline and his
  white bubble are what stand out on it.

  There is one duck. When the stage opens, the header's duck steps out of sight
  (`enterStage`); when it ends, the stage fades away around him while he flies
  and shrinks onto the header's spot, and lets him go, so the header's comes
  back. A page with no header duck, or one whose duck is asleep under the
  water, fades him out instead: sleep quiets the header, never a celebration. A page left
  mid-celebration stops where it is: its beats are abandoned, and it lets him
  go at once, unless the next page's stage has taken him already.

  The badges' scene ends on the way to them: with his line comes one action,
  « Voir tous mes badges », to Mon parcours, where the collection is. A talent
  shown a badge could not say where to see theirs, and neither could the PO's
  novice (03/12/2026): the scene names the collection, and nothing on the
  home does. Offered, never taken: sending the talent there once the scene
  ends would take them from what they came for. Not on Mon parcours itself,
  where they already are. It stays as long as a bubble of his in the header.

  It asks nothing: a tap, Enter or Escape moves to the next beat. It holds the
  keyboard as it holds the pointer (#594): a modal dialog, so Tab never
  reaches the page under the veil nor the header's sleep button, a screen
  reader hears the scene and nothing behind it, and the focus goes back where
  it was once he has landed. Its focus starts on the veil, the way past a
  beat, whose outline is drawn inside the screen's edge. It is marked played
  before it plays (`ackCelebrations`), so leaving mid-animation never replays
  it, and under an admin's impersonation that mark is skipped server-side: the
  duck then remembers what his stage took (`celebrateOnce`), so the admin sees
  it once and not on every page.

  Less motion asked: no confetti, no hop, no count-up, no look up and no
  flight back; what appears fades.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import { Dialog as DialogPrimitive } from 'bits-ui';
  import { Button } from '#lib/components/ui/button/index.ts';
  import * as Dialog from '#lib/components/ui/dialog/index.ts';
  import { prefersReducedMotion } from 'svelte/motion';
  import { fade } from '#lib/motion/index.ts';
  import { triggerConfetti } from '#lib/actions/confetti.ts';
  import XpFloat from '#lib/components/talent/XpFloat.svelte';
  import LevelBadge from '#lib/components/talent/LevelBadge.svelte';
  import { DEFAULT_MASCOT_LOOK } from '#lib/domain/mascot.ts';
  import { typeset } from '#lib/domain/typography.ts';
  import {
    ackOf,
    badgeKeyOf,
    keepingBadges,
    levelKey,
    type BadgeCelebration,
    type Celebration,
    type ReachedLevel,
  } from '#lib/domain/celebrations.ts';
  import EpiDuck, { STAGE_ATLAS_URL } from './EpiDuck.svelte';
  import MascotBubble from './MascotBubble.svelte';
  import { FLIGHT_MS, laneDuck, onto } from './mascotFlight';
  import { EPIDEX_TITLE, newBadgesHeading } from '#lib/domain/badges.ts';
  import StageBadges, {
    BADGE_GHOST_MS,
    BADGE_HOLD_MS,
    BADGE_STICK_MS,
    badgeReveals,
    badgeSpreadMs,
    type BadgeBeat,
  } from './StageBadges.svelte';
  import {
    BUBBLE_MS,
    badgeQuestionOf,
    useMascot,
  } from './mascotController.svelte.ts';
  import { ackCelebrations } from './celebrations.remote';

  let {
    pending = [],
    preload = false,
  }: {
    /** What the page load found owed; new items arrive on revalidation. */
    pending?: Celebration[];
    /** Fetch the large duck now: the page is about to `play()` one. */
    preload?: boolean;
  } = $props();

  const mascot = useMascot()();

  /** When the amount starts pouring into the bar, and how long it fills. */
  const BAR_DELAY_MS = 400;
  const BAR_FILL_MS = 800;
  /** The breath between what is won and what he says about it. */
  const LINE_DELAY_MS = 800;
  /** How long his line holds once said: an amount's, a level's, a badge's. */
  const XP_LINE_MS = 2800;
  const LEVEL_LINE_MS = 3600;
  const BADGE_LINE_MS = 3600;
  /** Lets the page settle before the first beat. */
  const SETTLE_MS = 300;

  /** The kicker over an amount: where it came from, in a word. */
  const XP_LABEL: Record<string, string> = {
    arrivalXp: 'Bienvenue',
    earlyArrivalXp: 'Bienvenue',
    activityXp: 'Activité en cours',
    dailyGameXp: typeset('Défi relevé !'),
    rankXp: 'Top du campus',
  };

  let look = $derived(mascot?.look ?? DEFAULT_MASCOT_LOOK);

  /** Where his pupils go when he looks up at what is above him. */
  const LOOKING_UP = { x: 0, y: -1 };

  let current = $state<Celebration | null>(null);
  /** The level on screen once revealed, in place of the amount and its bar. */
  let revealed = $state<ReachedLevel | null>(null);
  let barRatio = $state(0);
  /** Of the badges on stage: the beat shown, and how many are stuck so far. */
  let badgeBeat = $state<BadgeBeat>(0);
  let counted = $state(0);
  /** He is looking up at a badge's silhouette, about to be stuck. */
  let watching = $state(false);
  let line = $state<string | null>(null);
  /** The way to the collection is on screen, at the end of the badges' scene. */
  let offering = $state(false);
  const collectionHref = resolve('parcours');
  /** He is flying back to the header: the stage fades away around him. */
  let landing = $state(false);
  let duck = $state<HTMLDivElement>();
  /** The veil, the way past a beat, where the keyboard starts and comes back. */
  let veil = $state<HTMLButtonElement>();
  /** The way to the collection, while it is on screen. */
  let offer = $state<HTMLDivElement>();

  const queue: Celebration[] = [];
  let running = false;
  let skip: (() => void) | null = null;
  /** Fired when the page goes: every beat still waiting is abandoned. */
  const teardown = new AbortController();
  /** Lets the duck go back to the header, while this stage holds him. */
  let release: (() => void) | null = null;

  // What was already taken into a queue, so a revalidation that brings the
  // same rewards back (their mark not yet committed) never plays them twice,
  // nor does the next page when no mark was written (`celebrateOnce`). By
  // each item's identity (`key`), never by its moment: a second challenge won
  // on another device is not the first one again. And badge by badge, since
  // their scene holds several: a revalidation that brings one more announces
  // that one alone. A page with no duck of the talent's keeps its own.
  const seen = new Set<string>();

  /** The items of `owed` this page has not taken yet. */
  function fresh(owed: readonly Celebration[]): Celebration[] {
    return owed.flatMap((item): Celebration[] => {
      if (item.kind === 'badges') {
        const left = keepingBadges(item, (badge) => once(badgeKeyOf(badge)));
        return left ? [left] : [];
      }
      if (!once(item.key)) return [];
      // A level this page already revealed is not revealed again by a later
      // amount: the amount still fills its bar.
      if (
        item.kind === 'xp' &&
        item.reached &&
        !once(levelKey(item.reached.level))
      ) {
        return [{ ...item, reached: null }];
      }
      return [item];
    });
  }

  /** True the first time `key` is met. */
  function once(key: string): boolean {
    if (mascot) return mascot.celebrateOnce(key);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }

  // An effect, not `onMount`: activity XP arrive on a page already mounted,
  // when the talent comes back to the tab and the page revalidates.
  $effect(() => {
    play(pending);
  });

  /**
   * Celebrate what this page has not queued yet: what its load found owed, or
   * what it witnessed itself, the daily challenge won on the play page
   * (`stageCelebrations` lays it out). Marked played first, with the marks of
   * those items and no other (`ackOf`), so leaving mid-animation never replays
   * them and nothing left out is marked. A mark that fails to land is logged:
   * the celebration is then owed again, and plays at the talent's next visit.
   */
  export function play(owed: readonly Celebration[]): void {
    const items = fresh(owed);
    if (items.length === 0) return;
    ackCelebrations(ackOf(items)).catch((err: unknown) => {
      console.error('[mascot] celebrations not marked played:', err);
    });
    queue.push(...items);
    void run();
  }

  /**
   * A beat's pause: over after `ms`, or at once on a tap or Escape (`skip`).
   * Rejects once the page is gone, so nothing after it plays on another page.
   */
  const wait = (ms: number) =>
    new Promise<void>((resolve, reject) => {
      const { signal } = teardown;
      if (signal.aborted) return reject(signal.reason);
      const timer = setTimeout(done, ms);
      const gone = () => {
        clearTimeout(timer);
        skip = null;
        reject(signal.reason);
      };
      signal.addEventListener('abort', gone, { once: true });
      function done() {
        clearTimeout(timer);
        signal.removeEventListener('abort', gone);
        skip = null;
        resolve();
      }
      skip = done;
    });

  /** The large duck, fetched and decoded, or given up on after a moment. */
  function stageAtlasReady(): Promise<void> {
    const img = new Image();
    img.src = STAGE_ATLAS_URL;
    return Promise.race([
      img.decode().catch(() => {}),
      new Promise<void>((resolve) => setTimeout(resolve, 800)),
    ]);
  }

  async function run(): Promise<void> {
    if (running) return;
    running = true;
    try {
      await Promise.all([stageAtlasReady(), wait(SETTLE_MS)]);
      release = mascot?.enterStage() ?? null;
      while (queue.length > 0) {
        const item = queue.shift()!;
        switch (item.kind) {
          case 'xp':
            await showXp(item);
            break;
          case 'level':
            current = item;
            await showLevel(item);
            break;
          case 'badges':
            await showBadges(item);
            break;
        }
      }
      await land();
    } catch (err) {
      // The page went mid-celebration: what was left is abandoned.
      if (!teardown.signal.aborted) throw err;
    } finally {
      current = null;
      line = null;
      offering = false;
      landing = false;
      release?.();
      release = null;
      watching = false;
      running = false;
    }
  }

  async function showXp(item: Extract<Celebration, { kind: 'xp' }>) {
    line = null;
    revealed = null;
    barRatio = item.bar?.from ?? 0;
    current = item;
    if (!item.reached) triggerConfetti();
    hop();
    // The amount pours into the bar once it has popped.
    await wait(BAR_DELAY_MS);
    barRatio = item.bar?.to ?? 0;
    await wait(BAR_FILL_MS);
    if (item.reached) return showLevel(item.reached);
    line =
      mascot?.lineFor({
        moment: item.moment,
        tokens: {
          xp: item.xp.toLocaleString('fr-FR'),
          bonus: item.bonus?.toLocaleString('fr-FR'),
        },
      }) ?? null;
    await wait(XP_LINE_MS);
  }

  /** The new level comes out: its badge, confetti and a hop, then his line. */
  async function showLevel(level: ReachedLevel) {
    line = null;
    revealed = level;
    triggerConfetti();
    hop();
    await wait(LINE_DELAY_MS);
    line =
      mascot?.lineFor({ moment: 'levelUp', tokens: { niveau: level.level } }) ??
      null;
    await wait(LEVEL_LINE_MS);
  }

  /**
   * The badges are stuck above him, in place of whatever stood there: a level
   * revealed just before gives way to them. The first ones each alone: he
   * looks up at the silhouette, hops as its sticker lands, and the count of
   * the collection goes up by one. Several then gather on one sheet, where
   * those not shown alone land together. His line comes last.
   */
  async function showBadges(item: BadgeCelebration) {
    const total = item.badges.length;
    const reveals = badgeReveals(total);
    line = null;
    revealed = null;
    counted = 0;
    badgeBeat = 0;
    current = item;
    for (let at = 0; at < reveals; at++) {
      badgeBeat = at;
      watching = true;
      await wait(BADGE_GHOST_MS);
      watching = false;
      counted = at + 1;
      hop();
      await wait(BADGE_STICK_MS);
      // The last of them holds on the sheet, or under his line when alone.
      if (total > 1) await wait(BADGE_HOLD_MS);
    }
    if (total > 1) {
      badgeBeat = 'sheet';
      if (total > reveals) {
        await wait(BADGE_GHOST_MS);
        counted = total;
        hop();
        await wait(badgeSpreadMs(total - reveals) + BADGE_STICK_MS);
      }
    }
    await wait(LINE_DELAY_MS);
    line = badgesLine(item);
    // Where they are, with what he says of them, unless the talent is there.
    offering = page.url.pathname !== collectionHref;
    await wait(offering ? BUBBLE_MS : BADGE_LINE_MS);
    withdrawOffer();
  }

  /**
   * The way to the collection goes. A keyboard on it comes back to the veil
   * first: the link turns inert as it fades out, and the focus it held fell
   * to the page under the scene (#594).
   */
  function withdrawOffer(): void {
    if (offer?.contains(document.activeElement)) {
      veil?.focus({ preventScroll: true });
    }
    offering = false;
  }

  /**
   * What he says of the badges on stage. Alone, a badge gets what he says of
   * it in the collection: one of its own lines, else its condition, so the
   * talent hears why it is theirs. Several get the one line of the lot, or
   * his silence when the PO wrote none.
   */
  function badgesLine({ badges }: BadgeCelebration): string | null {
    if (!mascot) return null;
    if (badges.length === 1) {
      return mascot.badgeLineFor(badgeQuestionOf(badges[0]));
    }
    return mascot.lineFor({
      moment: 'severalBadgesEarned',
      tokens: { nombre: String(badges.length) },
    });
  }

  /** His hop of joy, the lane's, at the stage's size. */
  function hop(): void {
    if (!duck || prefersReducedMotion.current) return;
    duck.animate(
      [
        { transform: 'translateY(0) scale(1, 1)' },
        { transform: 'translateY(-18px) scale(0.95, 1.06)', offset: 0.4 },
        { transform: 'translateY(0) scale(1.06, 0.94)', offset: 0.75 },
        { transform: 'translateY(0) scale(1, 1)' },
      ],
      { duration: 480, easing: 'ease-out' },
    );
  }

  /**
   * Back to the header: the stage fades away around him while he flies and
   * shrinks onto the spot of the header's duck, which then shows again.
   */
  async function land(): Promise<void> {
    line = null;
    landing = true;
    const target = laneDuck();
    if (!duck || !target || prefersReducedMotion.current) return;
    await duck.animate(
      [{ transform: 'none' }, { transform: onto(duck, target) }],
      { duration: FLIGHT_MS, easing: 'ease-in-out', fill: 'forwards' },
    ).finished;
  }

  /** Escape moves on, as a tap does: it never ends the scene by itself. */
  function onEscape(event: KeyboardEvent): void {
    event.preventDefault();
    skip?.();
  }

  onMount(() => {
    if (preload) void stageAtlasReady();
    return () => {
      teardown.abort();
      // At once, rather than after a flight back that has no header left to
      // land on. A no-op if the next page's stage holds him already.
      release?.();
    };
  });

  /**
   * The badges on stage, named, and where they went: the scene itself is
   * hidden from a reader. Said once, whatever beat is on screen.
   */
  function badgesSpoken({ badges, collection }: BadgeCelebration): string {
    const names = badges.map((badge) => badge.label).join(', ');
    return `${newBadgesHeading(badges.length)} : ${names}. ${EPIDEX_TITLE} : ${collection.earned} sur ${collection.total}.`;
  }

  /** Asked for less motion, his eyes do not move: his joy stays in them. */
  let looksUp = $derived(watching && !prefersReducedMotion.current);

  /** What a screen reader hears of the beat on screen. */
  let spoken = $derived.by(() => {
    if (!current) return '';
    const parts = [
      current.kind === 'xp' ? `+${current.xp} XP.` : '',
      revealed ? `Niveau ${revealed.level} atteint.` : '',
      current.kind === 'badges' ? badgesSpoken(current) : '',
      line ?? '',
    ];
    return parts.filter(Boolean).join(' ');
  });
</script>

<!-- A modal dialog, so the keyboard and a screen reader stay on the scene as
     the pointer does. Kept mounted for the fade out (`forceMount`), the scene
     drawn while there is one. -->
<Dialog.Root open={current !== null}>
  <Dialog.Portal>
    <DialogPrimitive.Content
      forceMount
      aria-label="Ton canard fête ce que tu as gagné"
      onEscapeKeydown={onEscape}
      onInteractOutside={(event) => event.preventDefault()}
    >
      {#snippet child({ props })}
        {#if current}
          <div
            {...props}
            class="on-dark fixed inset-0 z-50 flex items-center justify-center px-4"
            transition:fade
          >
            <!-- The whole screen is the way past a beat: it asks nothing. -->
            <button
              bind:this={veil}
              type="button"
              aria-label="Continuer"
              class="absolute inset-0 cursor-pointer bg-epi-dark/90 transition-opacity duration-320 focus-visible:-outline-offset-4 {landing
                ? 'opacity-0'
                : ''}"
              onclick={() => skip?.()}
            ></button>

            <div
              class="pointer-events-none relative flex w-full max-w-sm flex-col items-center text-center"
            >
              <!-- What was won: one room for the amount and its bar, the level's
                   badge, then the badges earned, so none of them moves him when it
                   gives way to the next. -->
              <div
                class="grid h-44 w-full place-items-center transition-opacity duration-200 *:col-start-1 *:row-start-1 {landing
                  ? 'opacity-0'
                  : ''}"
              >
                {#if revealed}
                  <div in:fade class="flex flex-col items-center gap-2">
                    <LevelBadge
                      level={revealed.level}
                      tone={revealed.tone}
                      decorative
                      class="size-20"
                    />
                    <p class="epi-overline text-white/70">Nouveau niveau</p>
                    <p class="font-heading text-display-xl text-white">
                      {revealed.level}
                    </p>
                  </div>
                {:else if current.kind === 'xp'}
                  <!-- Keyed: the next amount pops anew, and its bar starts where its
                       own stretch does rather than running back from the last one. -->
                  {#key current}
                    <div class="flex flex-col items-center gap-5">
                      <XpFloat
                        amount={current.xp}
                        label={XP_LABEL[current.moment]}
                      />
                      {#if current.bar}
                        <div class="w-64" aria-hidden="true">
                          <div
                            class="h-3 overflow-hidden rounded-full bg-white/15"
                          >
                            <div
                              class="level-fill h-full w-(--progress) rounded-full bg-white"
                              style:--progress="{Math.round(barRatio * 100)}%"
                            ></div>
                          </div>
                          <div
                            class="mt-2 flex justify-between epi-overline text-white/70"
                          >
                            <span>{current.bar.level}</span>
                            <span>{current.bar.next}</span>
                          </div>
                        </div>
                      {/if}
                    </div>
                  {/key}
                {:else if current.kind === 'badges'}
                  <!-- Keyed: a second scene, come with a revalidation, plays anew. -->
                  {#key current}
                    <StageBadges scene={current} beat={badgeBeat} {counted} />
                  {/key}
                {/if}
              </div>

              <!-- His joy from the first beat: everything on this stage is good news.
                   But for the moment a badge's silhouette stands alone: he looks up
                   at it, and his joy comes back as its sticker lands. -->
              <div bind:this={duck} class="mt-2 origin-bottom">
                <EpiDuck
                  atlas="stage"
                  pose="front"
                  {look}
                  eyes={looksUp ? 'open' : 'joy'}
                  gaze={LOOKING_UP}
                  class="h-44 w-29 sm:h-56 sm:w-37"
                />
              </div>

              <!-- His line's room, held from the first beat: the line arrives under
                   him without moving him. Under it, at the end of the badges' scene,
                   the way to them: the one thing on the stage that is not the way
                   past a beat, so it alone takes a click of its own. -->
              <div class="mt-4 flex h-32 w-full flex-col items-center gap-3">
                {#if line}
                  <div transition:fade>
                    <MascotBubble class="max-w-72">{line}</MascotBubble>
                  </div>
                {/if}
                {#if offering}
                  <div
                    bind:this={offer}
                    transition:fade
                    class="pointer-events-auto"
                  >
                    <Button variant="overlay" href={collectionHref}>
                      Voir tous mes badges
                      <ArrowRight aria-hidden="true" />
                    </Button>
                  </div>
                {/if}
              </div>
            </div>

            <!-- What a screen reader hears of the scene, inside the dialog,
                 which is all it reads meanwhile. The header's lane holds the
                 one live region for what he says there, silent while he is
                 out of it. -->
            <p class="sr-only" role="status" aria-live="polite">{spoken}</p>
          </div>
        {/if}
      {/snippet}
    </DialogPrimitive.Content>
  </Dialog.Portal>
</Dialog.Root>

<style>
  /* The amount pouring into the bar (`BAR_FILL_MS`). */
  @media (prefers-reduced-motion: no-preference) {
    .level-fill {
      transition: width 800ms cubic-bezier(0.4, 0, 0.2, 1);
    }
  }
</style>
