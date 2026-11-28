<script lang="ts">
  import { Card } from '#lib/components/ui/card/index.ts';
  import CardAction from '#lib/components/talent/CardAction.svelte';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import Star from '@lucide/svelte/icons/star';
  import { UNCATEGORISED_FILL } from '#lib/design/color.ts';
  import type {
    Parcours,
    ParcoursActivity,
    ParcoursActivityAction,
    ParcoursEvent,
  } from '#lib/domain/talentParcours.ts';
  import { cn } from '#lib/utils.ts';

  // A talent's journey as the 2027 mockup draws it: one step per event down a
  // line, newest first, under the year it begins in, its kind's colour as the
  // marker (a star for a key event), its name and its days, and under it the
  // activities done there. What is running or coming is marked where it falls
  // (« En ce moment », « À venir »), as the mockup's fiche does, not set apart.
  //
  // Every activity is one compact line with the XP it earned, as the mockup
  // draws it. One still to walk is also the way back in: its name carries an
  // arrow and opens it. Only that: the PO wants this page to be the talent's
  // Jump CV, light and on one page, and an activity's cover and pitch here
  // mixed a second goal into it (#551, after #445 drew them as cards).
  //
  // A journey that has not begun says so, and points to the event the campus
  // puts forward when there is one: the home's hero already invites, so this
  // is one quiet link, not a second hero.
  let {
    parcours,
    invitation,
  }: {
    parcours: Parcours;
    invitation: { name: string; signupUrl: string } | null;
  } = $props();

  const titleId = $props.id();
  const empty = $derived(parcours.length === 0);

  const PHASE_LABEL: Record<ParcoursEvent['phase'], string | null> = {
    live: 'En ce moment',
    upcoming: 'À venir',
    past: null,
  };

  const fr = (n: number) => n.toLocaleString('fr-FR');
  const signed = (n: number) => (n > 0 ? `+${fr(n)}` : fr(n));
  const actionLabel = (next: ParcoursActivityAction) =>
    next === 'start' ? 'Commencer' : 'Continuer';
  // A name cut before its last word, so the arrow after it can hold on to it.
  function splitLastWord(label: string): { head: string; last: string } {
    const cut = label.lastIndexOf(' ') + 1;
    return { head: label.slice(0, cut), last: label.slice(cut) };
  }
</script>

{#snippet activityLine(activity: ParcoursActivity)}
  <li
    class="flex min-h-11 items-center justify-between gap-3 rounded-lg bg-muted/60 px-3 py-1.5"
  >
    {#if activity.next}
      {@const name = splitLastWord(activity.label)}
      <!-- A form and not a link: entering mints a ticket, and the new tab
           keeps this one alive for the XP. The whole name is the target. -->
      <form
        method="POST"
        action={`/activites/${activity.slug}`}
        target="_blank"
        class="min-w-0"
      >
        <button
          type="submit"
          class="group/open -my-1.5 flex min-h-11 cursor-pointer items-center text-left text-sm text-foreground"
        >
          <!-- The arrow rides on the name's last word, which never breaks
               from it: a name that wraps keeps it beside its end. -->
          <span>
            <span class="sr-only">{`${actionLabel(activity.next)} `}</span><span
              class="group-hover/open:underline">{name.head}</span
            ><span class="whitespace-nowrap"
              ><span class="group-hover/open:underline">{name.last}</span
              >&nbsp;<ArrowRight
                class="inline size-3.5 align-[-0.1em] text-primary transition-ui group-hover/open:translate-x-0.5"
                aria-hidden="true"
              /></span
            ><span class="sr-only"> (nouvel onglet)</span>
          </span>
        </button>
      </form>
    {:else}
      <span class="min-w-0 text-sm text-foreground">{activity.label}</span>
    {/if}
    {#if activity.xp !== null}
      <span class="shrink-0 text-sm font-bold text-success">
        {signed(activity.xp)} XP
      </span>
    {/if}
  </li>
{/snippet}

{#snippet steps(events: ParcoursEvent[])}
  <ol class="flex flex-col">
    {#each events as step, index (step.id)}
      {@const phase = PHASE_LABEL[step.phase]}
      <li
        class="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-4"
        style:--marker={step.color ?? UNCATEGORISED_FILL.color}
      >
        <span class="flex flex-col items-center" aria-hidden={!step.keyEvent}>
          {#if step.keyEvent}
            <Star
              class="mt-0.5 size-5.5 shrink-0 fill-(--marker) text-(--marker)"
              role="img"
              aria-label="Événement clé"
            />
          {:else}
            <span class="mt-1 size-3.5 shrink-0 rounded-xs bg-(--marker)"
            ></span>
          {/if}
          {#if index < events.length - 1}
            <span class="my-1 w-0.5 flex-1 bg-border"></span>
          {/if}
        </span>

        <div class="flex min-w-0 flex-col gap-2 pb-6">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <h4 class="text-base font-semibold text-foreground">
                {step.name}
              </h4>
              <p class="text-sm text-muted-foreground">{step.days}</p>
            </div>
            {#if phase}
              <span
                class={cn(
                  'shrink-0 rounded-full px-2 py-0.5 epi-chip',
                  step.phase === 'live'
                    ? 'bg-epi-tech/20 text-epi-tech-ink'
                    : 'bg-primary/10 text-primary',
                )}
              >
                {phase}
              </span>
            {/if}
          </div>

          {#if step.activities.length > 0}
            <ul class="flex flex-col gap-1">
              {#each step.activities as activity (activity.slug)}
                {@render activityLine(activity)}
              {/each}
            </ul>
          {/if}
        </div>
      </li>
    {/each}
  </ol>
{/snippet}

<Card class="gap-5 p-6" role="region" aria-labelledby={titleId}>
  <h2 id={titleId} class="epi-overline text-muted-foreground">
    Tes événements
  </h2>

  {#if empty}
    <div class="flex flex-col items-start gap-3 py-2">
      <p class="font-heading text-display-s text-foreground">
        Ton parcours commence ici
      </p>
      <p class="max-w-prose text-sm text-muted-foreground">
        À ton premier événement, il prendra sa place ici, avec les activités que
        tu y feras et les XP que tu y gagneras.
      </p>
      {#if invitation}
        <CardAction href={invitation.signupUrl} external>
          Découvrir {invitation.name}
        </CardAction>
      {/if}
    </div>
  {:else}
    <!-- Not bounded in a box of its own (`ui.md`, lists whose length data
         decides): that rule keeps a list from pushing the controls after it
         off the screen, and nothing follows this one. The journey is the
         page, so the page scrolls; a box inside it would cut an activity in
         half on a phone and scroll inside a scroll. -->
    <div class="flex flex-col gap-2">
      {#each parcours as stretch (stretch.year)}
        {@const yearId = `${titleId}-${stretch.year}`}
        <section aria-labelledby={yearId} class="flex flex-col gap-3">
          <h3 id={yearId} class="font-heading text-display-s text-foreground">
            {stretch.year}
          </h3>
          {@render steps(stretch.events)}
        </section>
      {/each}
    </div>
  {/if}
</Card>
