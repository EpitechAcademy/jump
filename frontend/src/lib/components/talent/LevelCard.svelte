<script module lang="ts">
  import type { LevelTone } from '#lib/domain/xp.ts';

  // Each level's colour, from the tone its row in `domain/xp.ts` gives it (the
  // badge reads the same tone). The bar takes the raw accent. The top level's
  // near-black is `foreground`, which inverts on dark where `epi-dark` would
  // vanish. Literal classes, so Tailwind keeps them.
  const TONE_FILL: Record<LevelTone, string> = {
    tech: 'bg-epi-tech',
    together: 'bg-epi-together',
    tomorrow: 'bg-epi-tomorrow',
    blue: 'bg-epi-blue',
    dark: 'bg-foreground',
  };
</script>

<script lang="ts">
  import { Card } from '#lib/components/ui/card/index.ts';
  import * as Popover from '#lib/components/ui/popover/index.ts';
  import TitleCursor from '#lib/components/layout/TitleCursor.svelte';
  import LevelBadge from '#lib/components/talent/LevelBadge.svelte';
  import { levelLadder, levelProgress, levelToNext } from '#lib/domain/xp.ts';
  import { cn } from '#lib/utils.ts';

  // A talent's Jump level at the head of Mon parcours: the badge, the level's
  // name and line, the bar, the XP earned and what is left to the next one,
  // as the mockup draws it. The five levels are behind its « ? », in the
  // mockup's own list: a talent asks once what the levels are, and a row of
  // them on every visit weighed the page down (the PO, #551), while the next
  // one is already named beside the bar. The « ? » sits by the level's name
  // rather than by the page's title, where the mockup puts it: help is found
  // beside what it explains. The total counts every XP, those earned outside
  // an event too, which the journey below does not list. The home shows the
  // level in its own card (`XpCard`).
  let { xp, class: className }: { xp: number; class?: string } = $props();

  const progress = $derived(levelProgress(xp));
  const ladder = levelLadder();
  const fr = (n: number) => n.toLocaleString('fr-FR');
</script>

<Card class={cn('p-6', className)}>
  <div class="flex flex-wrap items-center gap-6 sm:gap-8">
    <LevelBadge
      level={progress.level}
      tone={progress.tone}
      decorative
      class="h-24 sm:h-26"
    />
    <div class="flex min-w-0 flex-[1_1_16rem] flex-col gap-3">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <h2 class="font-heading text-display-xl text-foreground">
            {progress.level}<TitleCursor />
          </h2>
          <p class="mt-1 text-sm text-muted-foreground">{progress.tagline}</p>
        </div>
        {@render levels()}
      </div>
      <div
        class="h-2.5 w-full overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label={levelToNext(progress)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress.ratio * 100)}
      >
        <div
          class={cn(
            'h-full w-(--level-progress) rounded-full',
            TONE_FILL[progress.tone],
          )}
          style:--level-progress="{progress.ratio * 100}%"
        ></div>
      </div>
      <p
        class="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm text-muted-foreground"
      >
        <span
          ><strong class="font-bold text-foreground">{fr(xp)} XP</strong> gagnés</span
        >
        <span>{levelToNext(progress)}</span>
      </p>
    </div>
  </div>
</Card>

{#snippet levels()}
  <Popover.Root>
    <!-- A 44px target around the mockup's 36px circle. -->
    <Popover.Trigger
      class="group/help -m-1 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full"
      aria-label="Les niveaux"
    >
      <span
        class="flex size-9 items-center justify-center rounded-full border border-border font-mono text-sm font-bold text-foreground transition-ui group-hover/help:bg-muted group-data-[state=open]/help:bg-foreground group-data-[state=open]/help:text-background"
        aria-hidden="true">?</span
      >
    </Popover.Trigger>
    <Popover.Content
      align="end"
      class="w-80"
      role="dialog"
      aria-label="Les niveaux"
    >
      <p class="epi-overline text-muted-foreground">Les niveaux</p>
      <ol class="mt-1.5">
        {#each ladder as step (step.level)}
          {@const reached = xp >= step.min}
          <li
            class="flex min-h-10 items-center gap-2.5 border-t border-border py-1.5"
            aria-current={step.level === progress.level ? 'step' : undefined}
          >
            <LevelBadge
              level={step.level}
              tone={step.tone}
              decorative
              class={cn('h-6.5', !reached && 'opacity-25')}
            />
            <span class="flex min-w-0 flex-1 flex-col">
              <strong
                class={cn(
                  'text-sm',
                  reached ? 'text-foreground' : 'text-muted-foreground',
                )}>{step.level}</strong
              >
              <span class="text-xs text-muted-foreground">{step.tagline}</span>
            </span>
            <span
              class="font-mono text-xs font-bold whitespace-nowrap text-foreground"
              >{fr(step.min)} XP</span
            >
          </li>
        {/each}
      </ol>
    </Popover.Content>
  </Popover.Root>
{/snippet}
