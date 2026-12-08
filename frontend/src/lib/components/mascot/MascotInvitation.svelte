<!--
  EpiDuck asks what the talent thought of an event (#566). He leaves the header
  and flies down to the bottom of the screen, where his bubble holds the
  event's name, his line and the two answers, until the talent picks one. It
  replaced a banner on the home, a second voice asking for something he hosts.

  Neither of his other two ways to speak could carry a question: his header
  bubble lasts five seconds and takes no click, and his stage covers the page
  for a reward. So this one waits and blocks nothing: no veil, no focus taken,
  and only the bubble itself takes clicks.

  « Plus tard » and Escape send him back to the header, where a small bubble
  on him (`MascotLane`) says a tap calls him back. So does leaving the page: he asks
  where he was asked, and never follows a talent into a game.

  When he comes is the controller's (`offerInvitation`); this draws it. Mounted
  once, in the talent layout, since a tap on the header's duck opens it on any
  page.

  The event's name and the answers are the code's, the sentence the PO's
  (`feedbackInvite`): with no live line, the question can still be answered.

  Focus moves to his question only for a talent who called him back: the duck
  they pressed went away, so they land on the first answer. « Plus tard » takes
  the focus away with its button, whoever came first, so it goes to the duck he
  is again. The page never scrolls for it: the header may be far above.

  Asleep, or asked for less motion, he fades in and out: there is no duck in
  the header to fly from, or no flight wanted.
-->
<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { onNavigate } from '$app/navigation';
  import { Button } from '#lib/components/ui/button/index.ts';
  import { fade } from '#lib/motion/index.ts';
  import { DEFAULT_MASCOT_LOOK } from '#lib/domain/mascot.ts';
  import { Blink } from './blink.svelte.ts';
  import EpiDuck from './EpiDuck.svelte';
  import MascotBob from './MascotBob.svelte';
  import MascotBubble from './MascotBubble.svelte';
  import { FLIGHT_MS, laneDuck, onto } from './mascotFlight';
  import { useMascot } from './mascotController.svelte.ts';

  const mascotOf = useMascot();
  let mascot = $derived(mascotOf());
  let look = $derived(mascot?.look ?? DEFAULT_MASCOT_LOOK);

  /** What he is asking about, while he asks. */
  let asking = $derived(mascot?.inviting ? mascot.invitation : null);
  let open = $derived(asking !== null);
  let line = $derived(
    asking
      ? (mascot?.lineFor({
          moment: 'feedbackInvite',
          tokens: { evenement: asking.eventName },
        }) ?? null)
      : null,
  );

  let panel = $state<HTMLElement>();
  let duck = $state<HTMLDivElement>();
  let answer = $state<HTMLElement | null>(null);
  /** He has landed, and says it. */
  let speaking = $state(false);
  const blink = new Blink();

  let flight: Animation | undefined;

  /** Flies him in from the header, or back to it. */
  async function fly(direction: 'normal' | 'reverse'): Promise<void> {
    flight?.cancel();
    const target = laneDuck();
    if (!duck || !target || mascot?.reducedMotion) return;
    flight = duck.animate(
      [{ transform: onto(duck, target) }, { transform: 'none' }],
      { duration: FLIGHT_MS, easing: 'ease-in-out', fill: 'both', direction },
    );
    // Cut short by the page going: whoever waits for it checks for itself.
    await flight.finished.catch(() => {});
  }

  // On his asking, never on his element being made: called back while he is
  // still fading out, he is the same element, and an effect waiting for a new
  // one left him there without his bubble.
  $effect(() => {
    if (!open) return;
    return untrack(() => {
      let here = true;
      const stopBlinking = blink.start();
      void fly('normal').then(async () => {
        if (!here) return;
        speaking = true;
        await tick();
        if (here && mascot?.inviting === 'asked') answer?.focus();
      });
      return () => {
        here = false;
        speaking = false;
        stopBlinking();
      };
    });
  });

  // Answered on another device, or no longer asked for: he has nothing left
  // to ask, and goes back rather than being held by an empty question.
  $effect(() => {
    if (mascot?.inviting && !mascot.invitation) mascot.postponeInvitation();
  });

  onNavigate(({ from, to }) => {
    if (from?.url.pathname === to?.url.pathname) return;
    // Asking, or about to come back to it after a celebration that cut in.
    mascot?.postponeInvitation();
    mascot?.withdrawInvitation();
  });

  async function later(): Promise<void> {
    if (!speaking) return;
    const hadFocus = panel?.contains(document.activeElement) ?? false;
    speaking = false;
    const land = mascot?.declineInvitation();
    await fly('reverse');
    // A celebration or another page took him on the way: the focus is theirs.
    if (!open) return;
    land?.();
    if (!hadFocus) return;
    await tick();
    laneDuck()?.focus({ preventScroll: true });
  }

  function onkeydown(event: KeyboardEvent): void {
    // A dialog or a menu open over the page takes Escape first.
    if (event.key === 'Escape' && !event.defaultPrevented) void later();
  }
</script>

<svelte:window {onkeydown} />

{#if asking}
  <section
    bind:this={panel}
    aria-label="Question de {look.name}"
    class="pointer-events-none fixed inset-x-4 bottom-4 z-40 flex flex-col items-end gap-3 sm:left-auto sm:w-84"
    in:fade
    out:fade
  >
    {#if speaking}
      <div class="pointer-events-auto w-full" in:fade out:fade>
        <MascotBubble tail="bottom" tailAt="end">
          <p class="epi-overline text-muted-foreground">{asking.eventName}</p>
          {#if line}<p class="mt-1.5">{line}</p>{/if}
          <div class="mt-3 flex flex-wrap gap-2 font-sans">
            <Button bind:ref={answer} href={asking.href}>Donner mon avis</Button
            >
            <Button variant="ghost" onclick={later}>Plus tard</Button>
          </div>
        </MascotBubble>
      </div>
    {/if}
    <!-- Under the tail of his bubble. -->
    <div bind:this={duck} class="-mr-4 origin-bottom">
      <MascotBob>
        <EpiDuck
          pose="front"
          {look}
          eyes={blink.shut ? 'shut' : 'open'}
          class="h-24 w-22"
        />
      </MascotBob>
    </div>
  </section>
{/if}

<!-- What a screen reader hears when he comes: the header's live region is
     silent while he is out of it. -->
<div class="sr-only" role="status">
  {#if asking && speaking}{asking.eventName}. {line ?? ''}{/if}
</div>
