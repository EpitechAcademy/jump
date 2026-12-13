<script lang="ts">
  import PageHero from '#lib/components/layout/PageHero.svelte';
  import TitleCursor from '#lib/components/layout/TitleCursor.svelte';
  import CopiedPicture from '#lib/components/talent/CopiedPicture.svelte';
  import StepProgress from '#lib/components/talent/StepProgress.svelte';
  import SubjectVisual from '#lib/components/talent/SubjectVisual.svelte';
  import { Button, buttonVariants } from '#lib/components/ui/button/index.ts';
  import * as Collapsible from '#lib/components/ui/collapsible/index.ts';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import CalendarDays from '@lucide/svelte/icons/calendar-days';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import { resolve } from '$app/paths';
  import { cn } from '#lib/utils.ts';
  import { liveHeroHeader } from '#lib/domain/eventHero.ts';
  import type { HomeHero } from '#lib/domain/talentHome.ts';
  import { ACTIVITY_ACTION_LABEL } from '#lib/domain/talentParcours.ts';
  import type { WorkshopActivity } from '#lib/domain/workshops.ts';

  // The hero of a day the talent is at an event (`live`). On an event day the
  // hero is there to reach the subjects and nothing else (#412, AC6), so it is
  // the one neon action of the page.
  //
  // Several subjects at once are a choice, never a ranking (#501, AC2): a stage
  // de seconde offers three for a morning and the talent does one or two,
  // whichever they like. So they come as equal cards under one header, each
  // with the same button, and a started one stands apart only by its progress.
  // Not a carousel: it would show one choice at a time, and make the talent
  // wait for the one they came for.
  //
  // The header is the event's own words when it wrote some; otherwise a lone
  // subject titles the hero with its name and line, as the 2027 mockup draws
  // it, and a choice is named as one. With no subject at this moment (between
  // two half-days), the hero still says where the talent is, with the way into
  // the event's schedule: the card that used to hold that link is gone (AC11).
  //
  // Under all of it, the subjects « en autonomie » (#584): whoever already did
  // the day's subject opens them and picks one to walk alone. Folded by
  // default, since most of the room is doing the day's one, and drawn as the
  // same tiles on the same surface.
  let { hero }: { hero: Extract<HomeHero, { kind: 'live' }> } = $props();

  const subjects = $derived(hero.subjects);
  const header = $derived(
    liveHeroHeader(hero.copy, hero.event.name, hero.subjects),
  );
  const buttonLabel = $derived(hero.copy.buttonLabel);
  const planning = $derived(hero.event.hasPlanning);
  const categoryColor = $derived(hero.event.categoryColor);
  // One subject gets the hero's two columns; several share it as tiles.
  const lone = $derived(subjects.length === 1 ? subjects[0] : null);
  const selfGuided = $derived(hero.selfGuided);
  // « ce sujet » points at the one the hero shows; with a choice, there is
  // no single subject to have done. With none, there is no list at all
  // (`selfGuidedOfferingRows`).
  const selfGuidedLabel = $derived(
    lone ? 'J’ai déjà fait ce sujet' : 'Sujets en autonomie',
  );
  let selfGuidedOpen = $state(false);

  let mascotBroken = $state<Record<string, true>>({});
</script>

{#snippet heading()}
  <div class="flex flex-col gap-2">
    <h3 class="font-heading text-display-m text-white sm:text-display-l">
      {header.title}<TitleCursor />
    </h3>
    {#if header.text}
      <p class="max-w-prose text-sm text-white/80">{header.text}</p>
    {/if}
  </div>
{/snippet}

{#snippet mascotOf(subject: WorkshopActivity)}
  {@const mascot = subject.cover.mascot}
  {#if mascot && !mascotBroken[mascot.url]}
    <!-- The subject's character, above its line, drawn no larger than a
         small sprite needs. Decorative: the words carry the meaning. -->
    <CopiedPicture
      picture={mascot}
      layout="sprite"
      onBroken={() => (mascotBroken = { ...mascotBroken, [mascot.url]: true })}
    />
  {/if}
{/snippet}

{#snippet enter(subject: WorkshopActivity, width: string, label: string)}
  <!-- A form and not a link: entering mints a ticket and opens a
       participation, and `load` runs on speculative hover-preload.
       `target="_blank"` leaves this tab alive for the talent to come back to,
       which is where the XP are celebrated. -->
  <form method="POST" action={`/activites/${subject.slug}`} target="_blank">
    <Button type="submit" variant="neon" class={cn('h-11 w-full px-5', width)}>
      {label}
      <ArrowRight class="size-4" aria-hidden="true" />
      <span class="sr-only">{subject.label} (nouvel onglet)</span>
    </Button>
  </form>
{/snippet}

{#snippet tile(subject: WorkshopActivity, label: string)}
  <li
    class="flex flex-col gap-3 rounded-lg border border-white/15 bg-epi-dark/35 p-3 sm:flex-row sm:items-center sm:gap-5"
  >
    <div class="sm:w-2/5 sm:shrink-0">
      <SubjectVisual activity={subject} {categoryColor} layout="tile" />
    </div>
    <div class="flex min-w-0 flex-1 flex-col gap-3">
      <div class="flex flex-col gap-1">
        <h4 class="font-heading text-display-s text-white">
          {subject.label}
        </h4>
        {#if subject.cover.tagline}
          <p class="line-clamp-2 text-sm text-white/80">
            {subject.cover.tagline}
          </p>
        {/if}
      </div>
      <div class="mt-auto flex flex-col gap-3">
        <StepProgress activity={subject} compact />
        {@render enter(subject, '', label)}
      </div>
    </div>
  </li>
{/snippet}

{#snippet selfGuidedChoice()}
  <Collapsible.Root
    open={selfGuidedOpen}
    onOpenChange={(open) => (selfGuidedOpen = open)}
  >
    <!-- The way in for the few who already did the day's subject, so it
         stays under the subject's own: `overlay` at `sm`, not the hero's
         44px row. An invisible hit area gives the thumb the talent space's
         44px target back, as `CardAction` does. -->
    <Collapsible.Trigger
      class={cn(
        buttonVariants({ variant: 'overlay', size: 'sm' }),
        "relative cursor-pointer before:absolute before:-inset-x-1 before:-inset-y-1.5 before:content-['']",
      )}
    >
      {selfGuidedLabel}
      <ChevronDown
        class={cn('size-4 transition-ui', selfGuidedOpen && 'rotate-180')}
        aria-hidden="true"
      />
    </Collapsible.Trigger>
    <Collapsible.Content class="flex flex-col gap-3 pt-3">
      <p class="text-sm text-white/80">
        Choisis un autre sujet à faire de ton côté.
      </p>
      <ul class="flex max-h-[40svh] flex-col gap-3 overflow-y-auto">
        {#each selfGuided as subject (subject.slug)}
          {@render tile(
            subject,
            ACTIVITY_ACTION_LABEL[subject.startedAt ? 'continue' : 'start'],
          )}
        {/each}
      </ul>
    </Collapsible.Content>
  </Collapsible.Root>
{/snippet}

{#snippet planningLink()}
  <Button
    href={resolve('calendar')}
    variant="overlay"
    class="h-11 w-full px-5 sm:w-auto"
  >
    <CalendarDays class="size-4" aria-hidden="true" />
    Voir le planning
  </Button>
{/snippet}

<section aria-labelledby="live-hero-region">
  <h2 id="live-hero-region" class="sr-only">En ce moment</h2>
  <PageHero density="compact" pixels={false} class="rounded-xl">
    <div class="flex flex-col gap-5">
      <p class="flex items-center gap-2 epi-overline text-white/80">
        <span
          class="size-2 shrink-0 rounded-full bg-epi-tech ring-3 ring-epi-tech/25"
          aria-hidden="true"
        ></span>
        En ce moment{hero.event.name ? ` · ${hero.event.name}` : ''}
      </p>

      {#if lone}
        <!-- One subject: its words and its way in on the left, its cover on
             the right, as the invitation draws an event. -->
        <div class="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-6">
          <div class="flex min-w-0 flex-1 flex-col gap-4">
            {@render mascotOf(lone)}
            {@render heading()}
            {#if !header.subjectIsHeader}
              <!-- The event wrote the header: the subject still says its
                   name, since the button opens that one. -->
              <div class="flex flex-col gap-1">
                <p class="font-bold text-white">{lone.label}</p>
                {#if lone.cover.tagline}
                  <p class="text-sm text-white/80">{lone.cover.tagline}</p>
                {/if}
              </div>
            {/if}
            <StepProgress activity={lone} />
            <div class="flex flex-col gap-3 sm:flex-row">
              {@render enter(lone, 'sm:w-auto', buttonLabel)}
              {#if planning}
                {@render planningLink()}
              {/if}
            </div>
          </div>
          <SubjectVisual activity={lone} {categoryColor} layout="hero" />
        </div>
      {:else}
        {@render heading()}
        {#if subjects.length > 0}
          <!-- Equal tiles, one per row, each with its cover, its line, its
               progress and the same way in: a choice, never a ranking (AC2).
               Side by side, the home's column held two at best, so a third
               fell alone under them and read as left over, or as the one
               that mattered once stretched across the row; one per row keeps
               every subject the same shape whatever their number. -->
          <ul class="flex flex-col gap-3">
            {#each subjects as subject (subject.slug)}
              {@render tile(subject, buttonLabel)}
            {/each}
          </ul>
        {/if}
        {#if planning}
          <div class="flex">{@render planningLink()}</div>
        {/if}
      {/if}

      {#if selfGuided.length > 0}
        {@render selfGuidedChoice()}
      {/if}
    </div>
  </PageHero>
</section>
