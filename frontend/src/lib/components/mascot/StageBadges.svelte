<!--
  What the duck's stage shows above him when the talent has earned badges
  (#556): the stickers of their Epidex, stuck into place one moment at a time.

  A badge is an object the talent collects, where XP is an amount that pours
  into a bar, so nothing here fills. Each badge has its moment: first the
  silhouette the collection draws for a badge still to earn, then its sticker
  lands on it, in its colours and leaning its own way, pressed on rather than
  popped: it comes down from a little larger and settles (`ease-emphatic`),
  catches the light as it lands, and a ring runs out from under it. Then its
  name. There is no confetti, which stays the sign of XP and of a level, so a
  badge is never taken for a level's.

  The moment has an end, which says where the badge went: the count of the
  talent's collection, the one « Mon Epidex » shows, goes up by one as each
  sticker lands.

  One scene whatever their number, and the stage says which beat of it this
  is (`beat`): the first badges are shown one after another, each alone and
  named (`badgeReveals`), then all of them gather on one sheet and are counted.
  Past the ones shown alone, the others land on that sheet together: a talent
  owed twenty, the day badges are first announced, is not walked through
  twenty names. The stickers of a sheet shrink as they grow in number so it
  keeps to the room the stage holds above him (`h-44`): nothing on the stage
  moves him. Past `BADGE_SHEET_MAX` the sheet draws the first of them, in the
  collection's order, and its caption still says how many there are.

  Hidden from a screen reader: the stage says what it shows in its own live
  region (`spoken`).

  Less motion asked: nothing lands, shines or runs out, each part fades in
  where it stands.
-->
<script lang="ts" module>
  /** How long a badge's silhouette stands alone before its sticker lands. */
  export const BADGE_GHOST_MS = 400;
  /** How long one sticker takes to land. */
  export const BADGE_STICK_MS = 320;
  /** How long a badge shown alone holds, named, before the next beat. */
  export const BADGE_HOLD_MS = 1000;
  /** The most badges shown alone, one after another, before the sheet. */
  const BADGE_REVEAL_MAX = 4;
  /** Between two stickers of a sheet, and the longest a whole sheet takes. */
  const SHEET_STEP_MS = 120;
  const SHEET_SPREAD_MS = 1200;
  /** The most stickers a sheet draws: three rows on the narrowest phone. */
  export const BADGE_SHEET_MAX = 20;

  /** How many of `count` badges are shown alone before the sheet. */
  export function badgeReveals(count: number): number {
    return Math.min(count, BADGE_REVEAL_MAX);
  }

  /**
   * How long after the first sticker the last of `landing` starts to land,
   * for the stickers of a sheet that were not shown alone.
   */
  export function badgeSpreadMs(landing: number): number {
    return Math.min(Math.max(landing - 1, 0) * SHEET_STEP_MS, SHEET_SPREAD_MS);
  }

  /** Which beat of the scene is on screen: a badge alone, or the sheet. */
  export type BadgeBeat = number | 'sheet';
</script>

<script lang="ts">
  import BadgeSticker from '#lib/components/talent/BadgeSticker.svelte';
  import { fade } from '#lib/motion/index.ts';
  import { EPIDEX_TITLE, newBadgesHeading } from '#lib/domain/badges.ts';
  import {
    badgeCountAt,
    type BadgeCelebration,
  } from '#lib/domain/celebrations.ts';

  let {
    scene,
    beat,
    counted,
  }: {
    scene: BadgeCelebration;
    beat: BadgeBeat;
    /** How many of the scene's badges have been stuck so far. */
    counted: number;
  } = $props();

  const badges = $derived(scene.badges);
  const alone = $derived(beat === 'sheet' ? null : (badges[beat] ?? null));
  /** A long name is set smaller, so two lines of it keep to the room. */
  const nameSize = $derived(
    alone && alone.label.length > 18 ? 'text-display-m' : 'text-display-l',
  );

  const sheet = $derived(badges.slice(0, BADGE_SHEET_MAX));
  /** The stickers of the sheet already shown alone: they are there at once. */
  const shownAlone = $derived(badgeReveals(badges.length));
  const landing = $derived(sheet.length - shownAlone);
  const size = $derived(
    sheet.length <= 4 ? 'size-16' : sheet.length <= 10 ? 'size-12' : 'size-9',
  );
  /** Between two stickers landing: the sheet's spread, shared out among them. */
  const step = $derived(
    landing > 1 ? badgeSpreadMs(landing) / (landing - 1) : 0,
  );

  const count = $derived(badgeCountAt(scene, counted));
</script>

<div
  class="flex h-full w-full flex-col items-center justify-between"
  aria-hidden="true"
>
  <!-- Where they go: the collection's count, as « Mon Epidex » shows it.
       Above them, clear of his hop. -->
  <p class="badge-count epi-overline text-white/70">
    {EPIDEX_TITLE}
    {#key count}
      <span class="badge-counted text-white">{count}</span>
    {/key}
    / {scene.collection.total}
  </p>
  <div
    class="grid w-full flex-1 place-items-center *:col-start-1 *:row-start-1"
  >
    {#if alone}
      <!-- Keyed: each badge's moment plays anew, as the last one leaves. -->
      {#key alone.key}
        <div class="flex flex-col items-center gap-3" out:fade|global>
          <div class="relative">
            <div
              class="badge-ring absolute inset-1 rounded-full border-2 border-white"
            ></div>
            <div class="badge-ghost">
              <BadgeSticker
                badgeKey={alone.key}
                art={alone.art}
                earned={false}
                class="size-20"
              />
            </div>
            <div class="badge-stuck badge-shine absolute inset-0">
              <BadgeSticker
                badgeKey={alone.key}
                art={alone.art}
                earned
                class="size-20"
              />
            </div>
          </div>
          <div class="badge-named flex flex-col items-center">
            <p class="epi-overline text-white/70">{newBadgesHeading(1)}</p>
            <p class="font-heading text-balance text-white {nameSize}">
              {alone.label}
            </p>
          </div>
        </div>
      {/key}
    {:else}
      <div class="flex flex-col items-center gap-2" in:fade>
        <div class="flex max-w-80 flex-wrap justify-center gap-1.5">
          {#each sheet as badge, index (badge.key)}
            {#if index < shownAlone}
              <BadgeSticker
                badgeKey={badge.key}
                art={badge.art}
                earned
                class={size}
              />
            {:else}
              <div
                class="relative"
                style:--delay="{Math.round(
                  BADGE_GHOST_MS + (index - shownAlone) * step,
                )}ms"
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
            {/if}
          {/each}
        </div>
        <p class="epi-overline text-white/70">
          {newBadgesHeading(badges.length)}
        </p>
      </div>
    {/if}
  </div>
</div>

<style>
  /* Each part waits its turn (`--delay`, the silhouette's time by default)
     and holds its first frame until then, its last one after. A fade is all
     that is left when less motion is asked: the landing, the light and the
     ring below are added only where motion is welcome. */
  .badge-ghost {
    animation:
      badge-appear var(--dur-base) var(--motion-ease-standard) both,
      badge-leave var(--dur-base) var(--motion-ease-standard)
        var(--delay, 400ms) forwards;
  }

  .badge-stuck {
    animation: badge-appear var(--dur-base) var(--motion-ease-standard)
      var(--delay, 400ms) both;
  }

  /* Its name once it has landed (`BADGE_GHOST_MS` + `BADGE_STICK_MS`). */
  .badge-named {
    animation: badge-appear var(--dur-base) var(--motion-ease-standard) 720ms
      both;
  }

  .badge-ring {
    opacity: 0;
  }

  .badge-count,
  .badge-counted {
    animation: badge-appear var(--dur-base) var(--motion-ease-standard) both;
  }

  @media (prefers-reduced-motion: no-preference) {
    /* `BADGE_STICK_MS`. From above 1, never from below 0.9. */
    .badge-stuck {
      animation: badge-stick 320ms var(--motion-ease-emphatic)
        var(--delay, 400ms) both;
    }

    /* The light it catches as it lands, on a badge shown alone. */
    .badge-stuck.badge-shine {
      animation:
        badge-stick 320ms var(--motion-ease-emphatic) 400ms both,
        badge-shine 480ms var(--motion-ease-standard) 400ms both;
    }

    /* Unseen until the sticker is down: no first frame held before it. */
    .badge-ring {
      animation: badge-ring 560ms var(--motion-ease-standard) 520ms forwards;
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

  @keyframes badge-shine {
    from {
      filter: brightness(1.8);
    }
    to {
      filter: brightness(1);
    }
  }

  @keyframes badge-ring {
    from {
      opacity: 0.6;
      scale: 1;
    }
    to {
      opacity: 0;
      scale: 1.7;
    }
  }
</style>
