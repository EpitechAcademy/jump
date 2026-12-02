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
    - the badges earned are stuck above him, one sheet whatever their number
      (`StageBadges`), a scene with nothing of the amount's in it: no count,
      no bar, no confetti. Alone, a badge gets the line he says of it in the
      collection; several get one line for the lot.
  A badge that rewards a visit is no celebration and never plays here: the
  stage takes it with the rest, since it is where a page hands over what the
  duck owes, marks it with the rest, and gives it to him to say in the
  header's bubble once the scenes are over (`tell`).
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

  It asks nothing: a tap or Escape moves to the next beat. It is marked played
  before it plays (`ackCelebrations`), so leaving mid-animation never replays
  it, and under an admin's impersonation that mark is skipped server-side.

  Less motion asked: no confetti, no hop, no count-up and no flight back; what
  appears fades.
-->
<script lang="ts">
  import { onMount } from 'svelte';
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
    type BadgeNotice,
    type Celebration,
    type Owed,
    type ReachedLevel,
  } from '#lib/domain/celebrations.ts';
  import EpiDuck, { STAGE_ATLAS_URL } from './EpiDuck.svelte';
  import MascotBubble from './MascotBubble.svelte';
  import StageBadges, {
    BADGE_GHOST_MS,
    BADGE_STICK_MS,
    badgeSpreadMs,
  } from './StageBadges.svelte';
  import { badgeQuestionOf, useMascot } from './mascotController.svelte.ts';
  import { ackCelebrations } from './celebrations.remote';

  let {
    pending = [],
    preload = false,
  }: {
    /** What the page load found owed; new items arrive on revalidation. */
    pending?: Owed[];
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
  const LANDING_MS = 650;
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

  let current = $state<Celebration | null>(null);
  /** The level on screen once revealed, in place of the amount and its bar. */
  let revealed = $state<ReachedLevel | null>(null);
  let barRatio = $state(0);
  let line = $state<string | null>(null);
  /** He is flying back to the header: the stage fades away around him. */
  let landing = $state(false);
  let duck = $state<HTMLDivElement>();

  const queue: Celebration[] = [];
  /** What he says in the header once the scenes are over, never on stage. */
  const notices: BadgeNotice[] = [];
  let running = false;
  let skip: (() => void) | null = null;
  /** Fired when the page goes: every beat still waiting is abandoned. */
  const teardown = new AbortController();
  /** Lets the duck go back to the header, while this stage holds him. */
  let release: (() => void) | null = null;

  // What this page already took into the queue, so a revalidation that brings
  // the same rewards back (their mark not yet committed) never plays them
  // twice. By each item's identity (`key`), never by its moment: a second
  // challenge won on another device is not the first one again. And badge by
  // badge, since their scene holds several: a revalidation that brings one
  // more announces that one alone.
  const seen = new Set<string>();

  /** The items of `owed` this page has not taken yet. */
  function fresh(owed: readonly Owed[]): Owed[] {
    return owed.flatMap((item): Owed[] => {
      if (item.kind === 'badges' || item.kind === 'badgeNotice') {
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

  /** True the first time `key` is met on this page. */
  function once(key: string): boolean {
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
   * the celebration is then owed again, and plays on the next page.
   *
   * What he only says (`BadgeNotice`) is marked with the rest and waits for
   * the scenes to end: said at once, it would be cut short by the stage
   * taking him a moment later.
   */
  export function play(owed: readonly Owed[]): void {
    const items = fresh(owed);
    if (items.length === 0) return;
    ackCelebrations(ackOf(items)).catch((err: unknown) => {
      console.error('[mascot] celebrations not marked played:', err);
    });
    for (const item of items) {
      if (item.kind === 'badgeNotice') notices.push(item);
      else queue.push(item);
    }
    if (queue.length > 0 || running) void run();
    else tellNotices();
  }

  /** Hands him what he has to say in the header, now that he is free to. */
  function tellNotices(): void {
    for (const notice of notices.splice(0)) mascot?.tell(notice.badges);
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
      landing = false;
      release?.();
      release = null;
      running = false;
      // Also when the page went mid-scene: he outlives it, and says it on
      // the next one, since it is already marked.
      tellNotices();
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
   * The badges are stuck above him, and he hops as the first one lands; then
   * his line, once the last has landed. In place of whatever stood there: a
   * level revealed just before gives way to them.
   */
  async function showBadges(item: BadgeCelebration) {
    line = null;
    revealed = null;
    current = item;
    await wait(BADGE_GHOST_MS);
    hop();
    await wait(badgeSpreadMs(item.badges.length) + BADGE_STICK_MS);
    await wait(LINE_DELAY_MS);
    line = badgesLine(item);
    await wait(BADGE_LINE_MS);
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
   * Measured now, since the header's swam on meanwhile.
   *
   * He scales from the middle of his feet (`origin-bottom`), so that is the
   * point carried onto the header duck's: a translation measured between the
   * two top-left corners, applied to a duck shrinking towards his feet, left
   * him short of the header, shrunk in the middle of the screen.
   */
  async function land(): Promise<void> {
    line = null;
    landing = true;
    const target = document.querySelector('[data-mascot-lane-duck]');
    if (!duck || !target || prefersReducedMotion.current) return;
    const from = duck.getBoundingClientRect();
    const to = target.getBoundingClientRect();
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.bottom - from.bottom;
    await duck.animate(
      [
        { transform: 'translate(0, 0) scale(1)' },
        {
          transform: `translate(${dx}px, ${dy}px) scale(${to.height / from.height})`,
        },
      ],
      { duration: LANDING_MS, easing: 'ease-in-out', fill: 'forwards' },
    ).finished;
  }

  onMount(() => {
    if (preload) void stageAtlasReady();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') skip?.();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      teardown.abort();
      window.removeEventListener('keydown', onKey);
      // At once, rather than after a flight back that has no header left to
      // land on. A no-op if the next page's stage holds him already.
      release?.();
    };
  });

  /** The badges on stage, named: the sheet itself is hidden from a reader. */
  function badgesSpoken({ badges }: BadgeCelebration): string {
    const names = badges.map((badge) => badge.label).join(', ');
    return badges.length === 1
      ? `Nouveau badge : ${names}.`
      : `${badges.length} nouveaux badges : ${names}.`;
  }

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

{#if current}
  <div
    class="on-dark fixed inset-0 z-50 flex items-center justify-center px-4"
    transition:fade
  >
    <!-- The whole screen is the way past a beat: it asks nothing. -->
    <button
      type="button"
      aria-label="Continuer"
      class="absolute inset-0 cursor-pointer bg-epi-dark/90 transition-opacity duration-320 {landing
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
              <XpFloat amount={current.xp} label={XP_LABEL[current.moment]} />
              {#if current.bar}
                <div class="w-64" aria-hidden="true">
                  <div class="h-3 overflow-hidden rounded-full bg-white/15">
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
          <!-- Keyed: a second sheet, come with a revalidation, lands anew. -->
          {#key current}
            <StageBadges badges={current.badges} />
          {/key}
        {/if}
      </div>

      <!-- His joy from the first beat: everything on this stage is good news. -->
      <div bind:this={duck} class="mt-2 origin-bottom">
        <EpiDuck
          atlas="stage"
          pose="front"
          {look}
          eyes="joy"
          class="h-44 w-29 sm:h-56 sm:w-37"
        />
      </div>

      <!-- His line's room, held from the first beat: the line arrives under
           him without moving him. -->
      <div class="mt-4 flex h-32 w-full justify-center">
        {#if line}
          <div transition:fade class="h-max">
            <MascotBubble class="max-w-72">{line}</MascotBubble>
          </div>
        {/if}
      </div>
    </div>
  </div>
{/if}

<!-- Present only while he is on stage: the header's lane holds the one live
     region for what he says there, and stays silent meanwhile. -->
{#if current}
  <p class="sr-only" role="status" aria-live="polite">{spoken}</p>
{/if}

<style>
  /* The amount pouring into the bar (`BAR_FILL_MS`). */
  @media (prefers-reduced-motion: no-preference) {
    .level-fill {
      transition: width 800ms cubic-bezier(0.4, 0, 0.2, 1);
    }
  }
</style>
