<!--
  What the duck's stage shows above him when the talent has earned badges
  (#556): the stickers of their Epidex, stuck into place.

  A badge is an object the talent collects, where XP is an amount that pours
  into a bar, so nothing here counts or fills. Each badge is first the
  silhouette the collection draws for a badge still to earn, then its sticker
  lands on it, in its colours and leaning its own way, pressed on rather than
  popped: it comes down from a little larger and settles (`ease-emphatic`).
  There is no confetti, which stays the sign of XP and of a level, so a badge
  is never taken for a level's.

  One sheet whatever their number, so several badges earned at once are one
  scene and never a queue of them. One badge is drawn large with its name;
  several land one after another and are counted, their names left to the
  collection, where a click on each asks the duck. The stickers shrink as
  they grow in number so the sheet keeps to the room the stage holds above
  him (`h-44`): nothing on the stage moves him. Past `BADGE_SHEET_MAX` the
  sheet draws the first of them, in the collection's order, and the count
  still says how many there are.

  Hidden from a screen reader: the stage says what it shows in its own live
  region (`spoken`).

  Less motion asked: nothing lands, each sticker fades in where it stands.
-->
<script lang="ts" module>
  /** How long a badge's silhouette stands alone before its sticker lands. */
  export const BADGE_GHOST_MS = 400;
  /** How long one sticker takes to land. */
  export const BADGE_STICK_MS = 320;
  /** Between two stickers of a sheet, and the longest a whole sheet takes. */
  const SHEET_STEP_MS = 120;
  const SHEET_SPREAD_MS = 1200;
  /** The most stickers a sheet draws: three rows on the narrowest phone. */
  export const BADGE_SHEET_MAX = 20;

  /** How long after the first sticker the last of `count` starts to land. */
  export function badgeSpreadMs(count: number): number {
    const shown = Math.min(count, BADGE_SHEET_MAX);
    return Math.min((shown - 1) * SHEET_STEP_MS, SHEET_SPREAD_MS);
  }
</script>

<script lang="ts">
  import BadgeSticker from '#lib/components/talent/BadgeSticker.svelte';
  import type { CollectedBadge } from '#lib/domain/badges.ts';

  let { badges }: { badges: CollectedBadge[] } = $props();

  const shown = $derived(badges.slice(0, BADGE_SHEET_MAX));
  const only = $derived(badges.length === 1 ? badges[0] : null);
  const size = $derived(
    only
      ? 'size-24'
      : shown.length <= 4
        ? 'size-16'
        : shown.length <= 10
          ? 'size-12'
          : 'size-9',
  );
  /** Between two stickers: the sheet's spread, shared out among them. */
  const step = $derived(
    shown.length > 1 ? badgeSpreadMs(badges.length) / (shown.length - 1) : 0,
  );
  /** Once the last sticker has landed: what names them arrives. */
  const named = $derived(
    BADGE_GHOST_MS + badgeSpreadMs(badges.length) + BADGE_STICK_MS,
  );
</script>

<div class="flex flex-col items-center gap-3" aria-hidden="true">
  <div class="flex max-w-80 flex-wrap justify-center gap-1.5">
    {#each shown as badge, index (badge.key)}
      <div
        class="relative"
        style:--delay="{Math.round(BADGE_GHOST_MS + index * step)}ms"
      >
        <div class="badge-ghost">
          <BadgeSticker
            badgeKey={badge.key}
            art={badge.art}
            earned={false}
            class={size}
          />
        </div>
        <div class="badge-stuck absolute inset-0">
          <BadgeSticker
            badgeKey={badge.key}
            art={badge.art}
            earned
            class={size}
          />
        </div>
      </div>
    {/each}
  </div>
  <div
    class="badge-named flex flex-col items-center gap-1"
    style:--delay="{named}ms"
  >
    <p class="epi-overline text-white/70">
      {only ? 'Nouveau badge' : `${badges.length} nouveaux badges`}
    </p>
    {#if only}
      <p class="font-heading text-display-l text-white">{only.label}</p>
    {/if}
  </div>
</div>

<style>
  /* Each part waits its turn (`--delay`) and holds its first frame until
     then, its last one after. A fade is all that is left when less motion is
     asked: the landing below is added only where motion is welcome. */
  .badge-ghost {
    animation:
      badge-appear var(--dur-base) var(--motion-ease-standard) both,
      badge-leave var(--dur-base) var(--motion-ease-standard) var(--delay)
        forwards;
  }

  .badge-stuck,
  .badge-named {
    animation: badge-appear var(--dur-base) var(--motion-ease-standard)
      var(--delay) both;
  }

  @media (prefers-reduced-motion: no-preference) {
    /* `BADGE_STICK_MS`. From above 1, never from below 0.9. */
    .badge-stuck {
      animation: badge-stick 320ms var(--motion-ease-emphatic) var(--delay) both;
    }
  }

  @keyframes badge-appear {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  @keyframes badge-leave {
    from {
      opacity: 1;
    }
    to {
      opacity: 0;
    }
  }

  @keyframes badge-stick {
    from {
      opacity: 0;
      scale: 1.12;
    }
    to {
      opacity: 1;
      scale: 1;
    }
  }
</style>
