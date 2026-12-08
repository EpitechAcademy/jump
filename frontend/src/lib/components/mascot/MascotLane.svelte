<!--
  EpiDuck's stretch of water in the talent header (#539): the free space
  between the logo and the account controls, where he swims, stops, turns to
  the talent, blinks, looks around, preens and answers a tap.

  Everything here is how he moves; what he does and says is the controller's
  (`mascotController.svelte.ts`), which outlives the page. The lane only reads
  it, and writes back where he was when the page changes, so the next header
  puts him back on the same spot of the screen. That spot is read off his swim
  animation, never off the page: by the time a page's teardown runs, its
  elements are already out of the document and measure nothing.

  He stops whenever he is not free to swim: while he speaks (he turns to the
  talent, and his bubble stays under him), and on his way under the water.

  The row keeps its height: the lane is as tall as the controls, and the duck
  sits on its bottom edge (the water line) and rises into the header's top
  padding. What goes under the water line is clipped, which is how he dives.

  He stays in front of the page while it changes, twice over:
    - a change of page is a View Transition (`crossfadePageChanges` in
      `#lib/motion/viewTransition.ts`), which cross-fades a picture of the
      old page into one of the new. Drawn into those pictures, his bubble
      blended with the new page's cards for the length of the fade, and a
      duck caught mid-turn flickered. The lane is its own layer of the
      transition (`view-transition-name`), painted above both pictures and
      moved from his old spot to his new one;
    - the new page then brings its cards in with a transform, and anything
      animated that way paints over whatever comes before it in the document.
      The lane is stacked above the page (`z-30`), still under every popover
      and dialog.
  The bubble asks nothing, so a click on it reaches what it covers.

  Good news (a line whose moment is `joy`, or a `rejoice` with no word, #540)
  gets a hop and his eyes squeezed in joy for as long as it lasts. While a celebration draws him in
  the middle of the screen, or his question at the bottom of it, the lane's duck is out of sight, so there is never
  two of him.

  What he says is seen. The header scrolls away with its page, and a talent
  far down it who clicks a badge of their collection asked him a question
  whose answer was said out of sight (QA, 03/12/2026). So when he has a line
  to say, or comes up from his sleep to answer, while his water is above the
  screen, his water comes to the talent (`surfaced`): pinned to the screen
  where the header draws it on a page not scrolled, so a talent who scrolls
  back up finds him exactly where he is. He goes back once he has said it.
  The same duck, never a second one drawn elsewhere: his spot, his turn to
  the talent, his way up and his way back under are the lane's as ever.

  Feedback the talent still owes (#566) shows as a small « … » bubble beside
  him, on every page: it calls him back to his question (`MascotInvitation`).

  Less motion asked: he stays put, does not bob, hop, squash or follow the
  pointer, and his dives are fades. His bubble still fades in, and his joy is
  in his eyes alone.

  Asleep, he is under the water and nothing marks the spot, as in the mockup:
  the sleep button's « zz » says where he went, and a talent who sent him to
  sleep asked for calm.

  The randomness is the client's alone (nothing is drawn on the server, which
  renders him still), so it breaks no "rotate by a key" rule: that one is for
  lines, and what he says is picked by the controller.
-->
<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { page } from '$app/state';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import * as Tooltip from '#lib/components/ui/tooltip/index.ts';
  import { DURATION, fade } from '#lib/motion/index.ts';
  import { EASE_STANDARD_POINTS } from '#lib/motion/tokens.ts';
  import { DEFAULT_MASCOT_LOOK } from '#lib/domain/mascot.ts';
  import EpiDuck, { eyesOnScreen, type DuckEyes } from './EpiDuck.svelte';
  import { Blink } from './blink.svelte.ts';
  import MascotBob from './MascotBob.svelte';
  import MascotBubble from './MascotBubble.svelte';
  import { DIVE_MS, EMERGE_MS, useMascot } from './mascotController.svelte.ts';

  // Read once: the lane is remounted with the page, and a sign-in that makes
  // the duck happens on a page that draws no header.
  const mascot = useMascot()();

  /** Width of the duck in profile, at the header's size (h-11). */
  const DUCK_WIDTH = 48;
  /**
   * Half his bubble at its widest (`max-w-56`) and a margin: the room a
   * bubble centred under him needs on each side.
   */
  const BUBBLE_REACH = 120;
  /** How far he stands above the water line, the lane's bottom edge. */
  const DUCK_HEIGHT = 44;
  /** Swimming speed, pixels per second: unhurried, a duck on a pond. */
  const SPEED = 28;
  /**
   * How far from his eyes, in pixels, a pointer has to be for him to look
   * all the way towards it; nearer, his pupils move less.
   */
  const GAZE_REACH = 160;
  /** The share of the way to where he looks that his pupils cover per frame. */
  const GAZE_EASE = 0.22;

  let look = $derived(mascot?.look ?? DEFAULT_MASCOT_LOOK);

  let lane = $state<HTMLDivElement>();
  let water = $state<HTMLDivElement>();
  let swimmer = $state<HTMLDivElement>();
  let diver = $state<HTMLDivElement>();
  let squasher = $state<HTMLDivElement>();
  let turner = $state<HTMLDivElement>();

  // Taken from the controller on mount: the page being left writes it back
  // only after this one is made.
  let facingLeft = $state(false);
  let idleFront = $state(false);
  const blink = new Blink();
  let gaze = $state({ x: 0, y: 0 });
  /** Where his pupils are heading; `gaze` eases towards it every frame. */
  let gazeTarget = { x: 0, y: 0 };
  let lookingAround = false;
  let bubbleAlign = $state<'start' | 'center' | 'end'>('center');

  let phase = $derived(mascot?.state ?? 'awake');
  let front = $derived(
    phase === 'awake' && (mascot?.facingTalent || idleFront),
  );
  // On stage, he waits where he was: the stage lands him on this spot, and a
  // spot that swam on during the flight was missed.
  let swimming = $derived(
    phase === 'awake' && !mascot?.facingTalent && !mascot?.onStage,
  );
  // He still has feedback to ask for (#566): a small bubble beside him while
  // he swims, not while he speaks, sleeps or is drawn elsewhere, nor on the
  // page where the talent is answering it.
  let question = $derived(
    swimming &&
      !mascot?.asleep &&
      mascot?.invitation != null &&
      page.url.pathname !== mascot.invitation.href,
  );
  // Good news, said or not, lights his eyes up (#540).
  let eyes = $derived<DuckEyes>(
    mascot?.joy != null ? 'joy' : blink.shut ? 'shut' : 'open',
  );

  // He has something for the talent to see: a line, or his way up from his
  // sleep to answer and his way back under. His joy without a word is not
  // worth following the talent for.
  let showing = $derived(
    mascot != null &&
      !mascot.onStage &&
      (mascot.bubble !== null || (mascot.asleep && phase !== 'under')),
  );
  /** His water is pinned to the screen: the header is above it. */
  let surfaced = $state(false);
  /** Where the header draws his water on a page not scrolled. */
  let berth = $state.raw({ left: 0, top: 0, width: 0 });

  // Decided when he starts, and held until he is done: a talent who scrolls
  // while he speaks does not send him back and forth.
  $effect(() => {
    if (!lane || !water) return;
    const pinned = untrack(() => surfaced);
    if (!showing) {
      if (!pinned) return;
      // He leaves as anything does (`fast`), then his water is the header's.
      const leaving = water.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: DURATION.fast,
        fill: 'forwards',
      });
      const back = () => {
        leaving.cancel();
        surfaced = false;
      };
      leaving.finished.then(back, () => {});
      return () => leaving.cancel();
    }
    if (pinned) return;
    const at = lane.getBoundingClientRect();
    // In sight when all of him is, head included.
    if (at.bottom >= DUCK_HEIGHT) return;
    berth = { left: at.left, top: at.top + window.scrollY, width: at.width };
    surfaced = true;
    water.animate(
      mascot?.reducedMotion
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [
            { opacity: 0, transform: 'translateY(-12px)' },
            { opacity: 1, transform: 'translateY(0)' },
          ],
      {
        duration: DURATION.base,
        easing: `cubic-bezier(${EASE_STANDARD_POINTS.join(', ')})`,
      },
    );
  });

  // State, so the effect that pauses the swim follows each new leg.
  let swimAnimation = $state.raw<Animation | null>(null);
  /**
   * The current leg, in pixels from the lane's left edge. State, so where his
   * bubble sits follows him being put back on his spot when a page comes in:
   * the bubble is already there before he is.
   */
  let leg = $state.raw({ from: 0, to: 0 });
  /** The lane's left edge on screen, read while it is in the document. */
  let laneLeft = 0;

  const rand = (min: number, max: number) => min + Math.random() * (max - min);

  /**
   * Where he is right now in the lane, from the swim animation's own clock:
   * valid mid-leg, paused, and after the page has left the document.
   */
  function currentX(): number {
    const progress = swimAnimation?.effect?.getComputedTiming().progress;
    if (progress == null) return leg.to;
    return leg.from + (leg.to - leg.from) * progress;
  }

  function measureLane(): void {
    if (lane?.isConnected) laneLeft = lane.getBoundingClientRect().left;
  }

  function place(x: number): void {
    leg = { from: x, to: x };
    swimmer?.animate([{ transform: `translateX(${x}px)` }], {
      duration: 0,
      fill: 'forwards',
    });
  }

  /** A quick squeeze to nothing and back: how a flat drawing turns round. */
  async function turn(change: () => void): Promise<void> {
    if (!turner || mascot?.reducedMotion) {
      change();
      return;
    }
    await turner.animate(
      [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }],
      { duration: 110, easing: 'ease-in' },
    ).finished;
    change();
    await turner.animate(
      [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }],
      { duration: 110, easing: 'ease-out' },
    ).finished;
  }

  function onPoke(): void {
    if (!mascot || phase !== 'awake') return;
    mascot.poke();
    if (squasher && !mascot.reducedMotion) {
      squasher.animate(
        [
          { transform: 'scale(1, 1)' },
          { transform: 'scale(1.12, 0.86)' },
          { transform: 'scale(0.96, 1.05)' },
          { transform: 'scale(1, 1)' },
        ],
        { duration: 320, easing: 'ease-out' },
      );
    }
  }

  // Good news gets a hop: up, a squash on landing, and his joy on his face for
  // as long as it lasts. Keyed on the joy's id, so each one hops once. Asked
  // for less motion, only his eyes say it.
  $effect(() => {
    if (mascot?.joy == null || !squasher) return;
    if (mascot.reducedMotion) return;
    squasher.animate(
      [
        { transform: 'translateY(0) scale(1, 1)' },
        { transform: 'translateY(-7px) scale(0.94, 1.08)', offset: 0.4 },
        { transform: 'translateY(0) scale(1.1, 0.9)', offset: 0.75 },
        { transform: 'translateY(0) scale(1, 1)' },
      ],
      { duration: 420, easing: 'ease-out' },
    );
  });

  // Pause the swim while he talks, sleeps or dives; resume where he stopped.
  // Only a leg under way is paused, and only a paused one is played: `play()`
  // on a leg already swum rewinds it, and he jumped back to where it started
  // and swam it again, as soon as a bubble said at the end of a leg was over.
  $effect(() => {
    if (!swimAnimation) return;
    const state = swimAnimation.playState;
    if (swimming && state === 'paused') swimAnimation.play();
    else if (!swimming && state === 'running') swimAnimation.pause();
  });

  // Down and up. The controller times the phases; this only draws them, and a
  // phase's motion lasts only as long as the phase: leaving it cancels it, so
  // whatever comes next starts from the duck at rest. A dive held at its end
  // would keep him under the water line after the controller put him back on
  // it (a sleep the server refused), drawn nowhere while he swims.
  $effect(() => {
    if (!diver) return;
    const reduced = mascot?.reducedMotion;
    let motion: Animation | undefined;
    if (phase === 'diving') {
      motion = diver.animate(
        reduced
          ? [{ opacity: 1 }, { opacity: 0 }]
          : [
              { transform: 'translateY(0) rotate(0)' },
              { transform: 'translateY(-6px) rotate(-12deg)', offset: 0.35 },
              { transform: 'translateY(60px) rotate(35deg)' },
            ],
        {
          duration: reduced ? 200 : DIVE_MS,
          easing: 'ease-in',
          fill: 'forwards',
        },
      );
    } else if (phase === 'emerging') {
      motion = diver.animate(
        reduced
          ? [{ opacity: 0 }, { opacity: 1 }]
          : [
              { transform: 'translateY(60px) rotate(-25deg)' },
              { transform: 'translateY(-6px) rotate(6deg)', offset: 0.7 },
              { transform: 'translateY(0) rotate(0)' },
            ],
        {
          duration: reduced ? 200 : EMERGE_MS,
          easing: 'ease-out',
          fill: 'forwards',
        },
      );
    }
    return () => motion?.cancel();
  });

  // Keep his bubble on screen: centred under him where the screen has the
  // room, else opening from him towards the side that has it. Judged on the
  // screen, never on the lane: on a phone his lane is hardly wider than he
  // is, and a bubble aligned on its edge ran off the screen's (QA,
  // 03/12/2026).
  $effect(() => {
    if (!mascot?.bubble || !lane) return;
    const centre =
      lane.getBoundingClientRect().left + currentX() + DUCK_WIDTH / 2;
    const fits =
      centre - BUBBLE_REACH >= 0 && centre + BUBBLE_REACH <= window.innerWidth;
    bubbleAlign = fits
      ? 'center'
      : centre < window.innerWidth / 2
        ? 'start'
        : 'end';
  });

  onMount(() => {
    if (!mascot || !lane || !swimmer) return;
    let alive = true;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        const t = setTimeout(() => {
          timers.delete(t);
          resolve();
        }, ms);
        timers.add(t);
      });
    const maxX = () => Math.max(0, (lane?.clientWidth ?? 0) - DUCK_WIDTH);

    // Back on the spot the last page left him, facing the same way and,
    // if he was under way, still heading where he was going. On a first draw,
    // where the server put him: the lane's left edge.
    measureLane();
    const inLane = (windowX: number) =>
      Math.min(Math.max(0, windowX - laneLeft), maxX());
    let x = mascot.x === null ? 0 : inLane(mascot.x);
    let resumeTo = mascot.heading === null ? null : inLane(mascot.heading);
    mascot.heading = null;
    facingLeft = mascot.facingLeft;
    place(x);
    mascot.arrive();

    /** What he does at a stop: turn to the talent, look around, preen. */
    async function idle(): Promise<void> {
      const roll = Math.random();
      if (roll < 0.35) {
        idleFront = true;
        await wait(rand(1400, 2200));
        idleFront = false;
      } else if (roll < 0.6) {
        lookingAround = true;
        for (const x of [-1, 1, 0]) {
          gazeTarget = { x, y: 0 };
          await wait(rand(450, 700));
        }
        lookingAround = false;
      } else if (roll < 0.8 && squasher) {
        // Preening: a shake of the feathers.
        await squasher.animate(
          [
            { transform: 'rotate(0)' },
            { transform: 'rotate(-9deg)' },
            { transform: 'rotate(8deg)' },
            { transform: 'rotate(-4deg)' },
            { transform: 'rotate(0)' },
          ],
          { duration: 640, easing: 'ease-in-out' },
        ).finished;
      }
      await wait(rand(1500, 3500));
    }

    async function swim(): Promise<void> {
      while (alive) {
        const room = maxX();
        if (mascot!.reducedMotion || room < 24 || !swimming) {
          await wait(800);
          continue;
        }
        let to = resumeTo ?? rand(0, room);
        if (resumeTo === null && Math.abs(to - x) < room * 0.25) {
          to = x < room / 2 ? room : 0;
        }
        resumeTo = null;
        const left = to < x;
        if (left !== facingLeft) await turn(() => (facingLeft = left));
        const durationMs = Math.max(1500, (Math.abs(to - x) / SPEED) * 1000);
        measureLane();
        leg = { from: x, to };
        swimAnimation = swimmer!.animate(
          [
            { transform: `translateX(${x}px)` },
            { transform: `translateX(${to}px)` },
          ],
          { duration: durationMs, easing: 'ease-in-out', fill: 'forwards' },
        );
        if (!swimming) swimAnimation.pause();
        try {
          await swimAnimation.finished;
        } catch {
          // Cancelled: on the way out, or cut short by a narrower lane, which
          // has already put him back inside it.
          if (!alive) return;
          x = leg.to;
          continue;
        }
        x = to;
        if (alive) await idle();
      }
    }

    // His eyes follow a mouse; a finger has nothing to follow. The pointer is
    // only remembered when it moves: where he looks is aimed from his eyes on
    // every frame, so it stays true while he swims under a still pointer, and
    // his pupils ease there rather than jump.
    let frame = 0;
    let pointer: { x: number; y: number } | null = null;
    const finePointer = window.matchMedia('(pointer: fine)');
    const onPointer = (event: PointerEvent) => {
      pointer = finePointer.matches
        ? { x: event.clientX, y: event.clientY }
        : null;
    };
    const onPointerGone = () => (pointer = null);

    /** Where to look for the pointer to be in his eyes' line, or ahead. */
    function aimAtPointer(): { x: number; y: number } {
      const drawn = turner?.querySelector('svg');
      if (!pointer || !drawn) return { x: 0, y: 0 };
      const mirrored = !front && facingLeft;
      const eyes = eyesOnScreen(drawn, front ? 'front' : 'side', mirrored);
      // A mirrored drawing looks the other way for the same pupil offset.
      const dx = (pointer.x - eyes.x) * (mirrored ? -1 : 1);
      const dy = pointer.y - eyes.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 1) return { x: 0, y: 0 };
      const reach = Math.min(1, distance / GAZE_REACH) / distance;
      return { x: dx * reach, y: dy * reach };
    }

    function look(): void {
      if (mascot!.reducedMotion) gazeTarget = { x: 0, y: 0 };
      else if (!lookingAround) gazeTarget = aimAtPointer();
      const dx = gazeTarget.x - gaze.x;
      const dy = gazeTarget.y - gaze.y;
      if (Math.abs(dx) > 0.004 || Math.abs(dy) > 0.004) {
        gaze = mascot!.reducedMotion
          ? gazeTarget
          : { x: gaze.x + dx * GAZE_EASE, y: gaze.y + dy * GAZE_EASE };
      }
      frame = requestAnimationFrame(look);
    }

    window.addEventListener('pointermove', onPointer, { passive: true });
    document.documentElement.addEventListener('pointerleave', onPointerGone);
    frame = requestAnimationFrame(look);

    // A narrower window (a phone turned, a window resized) would leave him
    // over the controls: bring him back to the lane's new end.
    const resized = new ResizeObserver(() => {
      measureLane();
      if (currentX() <= maxX()) return;
      // Dropped, not only cancelled: a cancelled animation that is played
      // again starts its leg over.
      swimAnimation?.cancel();
      swimAnimation = null;
      x = maxX();
      place(x);
    });
    resized.observe(lane);

    void swim();
    const stopBlinking = blink.start();

    return () => {
      alive = false;
      stopBlinking();
      for (const t of timers) clearTimeout(t);
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onPointer);
      document.documentElement.removeEventListener(
        'pointerleave',
        onPointerGone,
      );
      resized.disconnect();
      mascot.x = laneLeft + currentX();
      mascot.facingLeft = facingLeft;
      const progress = swimAnimation?.effect?.getComputedTiming().progress;
      mascot.heading =
        progress != null && progress < 1 ? laneLeft + leg.to : null;
      swimAnimation?.cancel();
    };
  });
</script>

{#if mascot}
  <div
    bind:this={lane}
    class="lane relative z-30 h-8 min-w-12 flex-1 self-stretch sm:min-w-24"
  >
    <!-- His water: the lane's own room, or the same room pinned to the
         screen while he has something to say and the header is above it
         (`surfaced`). Pinned, it lets a click through to the page under it,
         but for him. -->
    <div
      bind:this={water}
      class={surfaced
        ? 'pointer-events-none fixed top-(--berth-top) left-(--berth-left) h-8 w-(--berth-width)'
        : 'absolute inset-0'}
      style:--berth-top="{berth.top}px"
      style:--berth-left="{berth.left}px"
      style:--berth-width="{berth.width}px"
    >
      <!-- Out of sight, not out of the page, while a celebration draws him in
         the middle of the screen: he holds still, so the spot the scene
         measures is still his when it lands him back on it. -->
      <div
        bind:this={swimmer}
        class="absolute bottom-0 left-0 w-12"
        class:invisible={mascot.onStage}
      >
        <!-- The water line is this box's bottom edge. -->
        <div
          class="absolute bottom-0 left-1/2 h-12 w-16 -translate-x-1/2 overflow-hidden"
        >
          {#if phase !== 'under'}
            <div
              bind:this={diver}
              class="absolute inset-x-0 bottom-0 flex justify-center"
            >
              <MascotBob>
                <div bind:this={squasher} class="origin-bottom">
                  <div bind:this={turner}>
                    <button
                      type="button"
                      data-mascot-lane-duck
                      onclick={onPoke}
                      disabled={phase !== 'awake'}
                      aria-label="Parler à {look.name}"
                      class="pointer-events-auto block cursor-pointer rounded-full disabled:cursor-default"
                    >
                      {#if front}
                        <EpiDuck
                          pose="front"
                          {look}
                          {eyes}
                          {gaze}
                          class="h-11 w-10"
                        />
                      {:else}
                        <EpiDuck
                          pose="side"
                          {look}
                          {eyes}
                          {gaze}
                          class="h-11 w-12 {facingLeft ? '-scale-x-100' : ''}"
                        />
                      {/if}
                    </button>
                  </div>
                </div>
              </MascotBob>
            </div>
          {/if}
        </div>

        {#if question}
          <!-- A button of its own: a tap on him stays a game. Over his back,
               the one corner of his box he leaves empty, so it never hides his
               face nor reaches the controls beside the lane. -->
          <div
            in:fade
            out:fade
            class="pointer-events-auto absolute bottom-5 {facingLeft
              ? '-right-1'
              : '-left-1'}"
          >
            <Tooltip.Root>
              <Tooltip.Trigger>
                {#snippet child({ props })}
                  <button
                    {...props}
                    type="button"
                    data-mascot-question
                    onclick={() => mascot.openInvitation()}
                    aria-label="{look.name} a une question pour toi"
                    class="flex size-6 cursor-pointer items-center justify-center rounded-full border-2 border-primary bg-card text-primary shadow-raised {facingLeft
                      ? 'rounded-bl-none'
                      : 'rounded-br-none'}"
                  >
                    <Ellipsis class="size-4" aria-hidden="true" />
                  </button>
                {/snippet}
              </Tooltip.Trigger>
              <Tooltip.Content side="bottom">
                <p>{look.name} a une question pour toi</p>
              </Tooltip.Content>
            </Tooltip.Root>
          </div>
        {/if}

        {#if mascot.bubble}
          {#key mascot.bubble.id}
            <div
              in:fade
              out:fade
              aria-hidden="true"
              class="pointer-events-none absolute top-full z-30 mt-3 w-max max-w-56
              {bubbleAlign === 'start'
                ? 'left-0'
                : bubbleAlign === 'end'
                  ? 'right-0'
                  : 'left-1/2 -translate-x-1/2'}"
            >
              <MascotBubble size="sm" tailAt={bubbleAlign} class="text-center">
                {mascot.bubble.text}
              </MascotBubble>
            </div>
          {/key}
        {/if}
      </div>
    </div>
    <!-- One live region for everything he says, so a screen reader hears each
         line once; the drawn bubble is for the eyes. -->
    <p class="sr-only" aria-live="polite">{mascot.bubble?.text ?? ''}</p>
  </div>
{/if}

<style>
  /* His own layer of a page change: see the comment at the top. One lane per
     page, so the name is unique in the document, as it has to be. */
  .lane {
    view-transition-name: epiduck;
  }
</style>
