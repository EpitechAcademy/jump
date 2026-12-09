<script lang="ts">
  import { mergeProps } from 'bits-ui';
  import { MediaQuery } from 'svelte/reactivity';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import { Button } from '#lib/components/ui/button/index.ts';
  import * as Popover from '#lib/components/ui/popover/index.ts';
  import * as Tooltip from '#lib/components/ui/tooltip/index.ts';
  import { cn } from '#lib/utils.ts';
  import { FILL_INKS, UNCATEGORISED_FILL } from '#lib/design/color.ts';
  import type {
    BandWeight,
    CalendarCell,
    CalendarEvent,
    CalendarRun,
    CampusCalendar,
  } from '#lib/domain/campusCalendar.ts';
  import CalendarEventStatus from './CalendarEventStatus.svelte';

  // The year view of the 2027 mockup: twelve small months, each event a band of
  // its category's colour across its days, the days without school greyed. The
  // layout is decided in `buildCampusCalendar`; this only paints it.
  //
  // A click on an event's day opens a card beside it, as a calendar app does:
  // what the event is, and a real button to open it. The mockup showed that
  // card as a hover tooltip saying « Cliquer pour ouvrir », which invited a
  // click on the tooltip, where nothing can be clicked; and a tooltip does not
  // exist under a finger. Hover only lights the whole band of the day's event,
  // on every week and month it crosses, so the pointer finds a shape to click.
  //
  // Two events can share a day. The band is the longest one's, a dot in the
  // corner stands for each other, and the card holds each of them with its own
  // button, so the one behind is never out of reach.
  //
  // PROTOTYPE (`calendarPrototypes.ts`): under `preview` the day is the way in.
  // A click opens its event and the card is what hover and keyboard focus
  // show, with nothing in it to click, so nothing invites a click it cannot
  // take. A finger has no hover: there the day keeps its card and its button.
  // A day that also carries a dot keeps its card on a click too, since one
  // click cannot open two events.
  let {
    calendar,
    hrefOf,
    interaction = 'card',
  }: {
    calendar: CampusCalendar;
    /** Where an event opens: its home. */
    hrefOf: (id: string) => string;
    /** What a click on an event's day does: open its card, or the event. */
    interaction?: 'card' | 'preview';
  } = $props();

  /** True on the server, so a mouse never sees the card path first. */
  const canHover = new MediaQuery('(hover: hover)', true);
  const previews = $derived(interaction === 'preview' && canHover.current);

  const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

  /** Rounded only where the run starts or ends, so a band reads as one shape. */
  const runCorners = (run: { startsRun: boolean; endsRun: boolean }) =>
    cn(run.startsRun && 'rounded-l-md', run.endsRun && 'rounded-r-md');

  /**
   * A band's outline, drawn round the run and not between its days. A category
   * colour is the team's choice, so it can match the card it sits on (a white
   * one in the light theme, a near-black one in the dark): the edge is the fill
   * shaded toward the text colour, which parts any fill from either ground.
   */
  const runEdges = (run: { startsRun: boolean; endsRun: boolean }) =>
    cn(
      'border-y border-[color-mix(in_oklab,var(--band-color),var(--foreground)_25%)]',
      run.startsRun && 'border-l',
      run.endsRun && 'border-r',
    );

  /** The events a day answers for: the one painted on it and its dots. */
  const idsOf = (cell: CalendarCell): string[] =>
    cell.painted ? [cell.painted.id, ...cell.dots] : [];
  const eventsOf = (cell: CalendarCell): CalendarEvent[] =>
    idsOf(cell).map((id) => calendar.events[id]);

  /**
   * A band's fill at each weight, at rest and lit, and the ink on it. The full
   * colour takes the ink `inkOn` chose for it; a lighter one is mostly the
   * card, so it takes the card's own ink in both themes.
   */
  const FILLS: Record<BandWeight, { rest: string; lit: string; ink: string }> =
    {
      3: {
        rest: 'bg-[var(--band-color)]',
        lit: 'bg-[color-mix(in_oklab,var(--band-color),var(--band-ink)_25%)]',
        ink: 'text-[var(--band-ink)]',
      },
      2: {
        rest: 'bg-[color-mix(in_oklab,var(--band-color)_55%,var(--card))]',
        lit: 'bg-[color-mix(in_oklab,var(--band-color)_70%,var(--card))]',
        ink: 'text-foreground',
      },
      1: {
        rest: 'bg-[color-mix(in_oklab,var(--band-color)_22%,var(--card))]',
        lit: 'bg-[color-mix(in_oklab,var(--band-color)_38%,var(--card))]',
        ink: 'text-foreground',
      },
    };

  /** An event's fill and the ink on it, an uncategorised one on neutral tokens. */
  const bandOf = (event: CalendarEvent) =>
    event.fill
      ? { color: event.fill.color, ink: FILL_INKS[event.fill.ink] }
      : UNCATEGORISED_FILL;

  const enrolmentsLabel = (n: number) =>
    `${n} ${n > 1 ? 'inscrits' : 'inscrit'}`;

  const othersLabel = (n: number) =>
    n > 1 ? `+ ${n} autres événements ce jour` : '+ 1 autre événement ce jour';

  const dayLabel = (cell: CalendarCell, monthName: string) =>
    `${cell.dayOfMonth} ${monthName} : ${eventsOf(cell)
      .map((e) => e.name)
      .join(', ')}`;

  /** An event's day: the box its bands are painted in and its number sits on. */
  const DAY =
    'relative flex h-7.5 w-full cursor-pointer items-center justify-center font-mono text-xs font-bold';

  /** The day under the pointer or focus, the day whose card is open, and the
      events whose bands they light. */
  let pointed = $state.raw<CalendarCell | null>(null);
  let opened = $state.raw<CalendarCell | null>(null);
  const lit = $derived([
    ...(pointed ? idsOf(pointed) : []),
    ...(opened ? idsOf(opened) : []),
  ]);
  const lights = (cell: CalendarCell) => ({
    onpointerenter: () => (pointed = cell),
    onpointerleave: () => (pointed = null),
    onfocus: () => (pointed = cell),
    onblur: () => (pointed = null),
  });
</script>

{#snippet eventFacts(event: CalendarEvent)}
  <span class="inline-flex items-center gap-2 epi-overline">
    <span
      aria-hidden="true"
      class="size-2.5 shrink-0 rounded-sm border border-border bg-[var(--band-color)]"
      style:--band-color={bandOf(event).color}
    ></span>
    {event.category?.label ?? 'Sans catégorie'}
  </span>
  <span class="font-heading text-display-s">{event.name}</span>
  <span class="text-sm text-muted-foreground">{event.daysLabelLong}</span>
  <span class="flex items-center justify-between gap-2">
    <span class="font-mono text-xs">
      {enrolmentsLabel(event.shownEnrolments)}
    </span>
    <CalendarEventStatus {event} />
  </span>
{/snippet}

{#snippet eventCard(cell: CalendarCell)}
  <ul class="max-h-[40svh] divide-y overflow-y-auto">
    {#each eventsOf(cell) as event (event.id)}
      <li class="flex flex-col gap-1.5 p-4">
        {@render eventFacts(event)}
        <Button href={hrefOf(event.id)} size="sm" class="mt-2 w-full">
          Ouvrir l'événement
          <ArrowRight />
        </Button>
      </li>
    {/each}
  </ul>
{/snippet}

{#snippet band(run: CalendarRun, laidOn: boolean)}
  {@const event = calendar.events[run.id]}
  {@const fill = FILLS[event.weight]}
  <span
    aria-hidden="true"
    class={cn(
      'absolute inset-0 transition-colors',
      // Laid on a longer event's band, it leaves that band a strip to show.
      laidOn && 'inset-y-0.5',
      laidOn && run.startsRun && 'left-0.5',
      laidOn && run.endsRun && 'right-0.5',
      runCorners(run),
      runEdges(run),
      lit.includes(event.id) ? fill.lit : fill.rest,
    )}
    style:--band-color={bandOf(event).color}
    style:--band-ink={bandOf(event).ink}
  ></span>
{/snippet}

{#snippet dayFace(cell: CalendarCell, painted: CalendarRun)}
  {#if cell.under}{@render band(cell.under, false)}{/if}
  {@render band(painted, !!cell.under)}
  <span class="relative">{cell.dayOfMonth}</span>
  {#if cell.dots.length}
    <span aria-hidden="true" class="absolute top-0.5 right-0.5 flex gap-0.5">
      {#each cell.dots.slice(0, 3) as id (id)}
        <span
          class="size-1.5 rounded-full bg-[var(--band-color)] ring-1 ring-card"
          style:--band-color={bandOf(calendar.events[id]).color}
        ></span>
      {/each}
    </span>
  {/if}
{/snippet}

{#snippet cardDay(
  cell: CalendarCell,
  painted: CalendarRun,
  monthName: string,
  /** The hover card's trigger props, when the day also has one. */
  previewProps: Record<string, unknown> = {},
)}
  {@const event = calendar.events[painted.id]}
  <Popover.Root
    onOpenChange={(open) => {
      if (open) opened = cell;
      else if (opened === cell) opened = null;
    }}
  >
    <Popover.Trigger>
      {#snippet child({ props })}
        <button
          {...mergeProps(previewProps, props, lights(cell))}
          type="button"
          aria-label={dayLabel(cell, monthName)}
          class={cn(DAY, FILLS[event.weight].ink)}
          style:--band-ink={bandOf(event).ink}
        >
          {@render dayFace(cell, painted)}
        </button>
      {/snippet}
    </Popover.Trigger>
    <Popover.Content align="start" class="p-0">
      {@render eventCard(cell)}
    </Popover.Content>
  </Popover.Root>
{/snippet}

{#snippet eventDay(cell: CalendarCell, painted: CalendarRun, monthName: string)}
  {@const event = calendar.events[painted.id]}
  {#if !previews}
    {@render cardDay(cell, painted, monthName)}
  {:else}
    <Tooltip.Root disableHoverableContent>
      <Tooltip.Trigger>
        {#snippet child({ props })}
          {#if cell.dots.length}
            {@render cardDay(cell, painted, monthName, props)}
          {:else}
            <a
              {...mergeProps(props, lights(cell))}
              href={hrefOf(event.id)}
              aria-label={dayLabel(cell, monthName)}
              class={cn(DAY, FILLS[event.weight].ink)}
              style:--band-ink={bandOf(event).ink}
            >
              {@render dayFace(cell, painted)}
            </a>
          {/if}
        {/snippet}
      </Tooltip.Trigger>
      <Tooltip.Content
        showArrow={false}
        sideOffset={6}
        class="pointer-events-none flex w-64 flex-col gap-1.5 rounded-sm border bg-popover p-4 text-sm text-wrap text-popover-foreground shadow-overlay"
      >
        {@render eventFacts(event)}
        {#if cell.dots.length}
          <span class="mt-1 border-t pt-2 text-xs text-muted-foreground">
            {othersLabel(cell.dots.length)}
          </span>
        {/if}
      </Tooltip.Content>
    </Tooltip.Root>
  {/if}
{/snippet}

<div class="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-4">
  {#each calendar.months as month (month.key)}
    <section
      aria-label="{month.name} {month.year}"
      class="flex flex-col rounded-sm border bg-card"
    >
      <header
        class="flex items-center justify-between border-b px-4 pt-3.5 pb-2.5"
      >
        <span class="epi-overline">
          {month.name}
          <span class="font-normal text-muted-foreground">{month.year}</span>
        </span>
        <span
          class={cn(
            'font-mono text-xs',
            month.isCurrent ? 'text-foreground' : 'text-muted-foreground',
          )}
        >
          {#if month.isCurrent}
            AUJOURD'HUI
          {:else if month.eventCount}
            {month.eventCount} évt
          {/if}
        </span>
      </header>
      <div class="px-3 pt-2.5 pb-3.5">
        <div
          aria-hidden="true"
          class="grid grid-cols-7 pb-1 text-center font-mono text-overline text-muted-foreground"
        >
          {#each WEEKDAYS as weekday, i (i)}<span>{weekday}</span>{/each}
        </div>
        <div class="grid grid-cols-7 gap-y-1">
          {#each { length: month.leadingBlanks }, i (i)}<span></span>{/each}
          {#each month.cells as cell (cell.day)}
            {#if cell.painted}
              {@render eventDay(cell, cell.painted, month.name)}
            {:else}
              {@const day = cell}
              {#snippet plain(props: Record<string, unknown> = {})}
                <span
                  {...props}
                  class={cn(
                    'flex h-7.5 items-center justify-center font-mono text-xs',
                    day.off && 'bg-muted',
                    day.off && runCorners(day.off),
                  )}
                >
                  <span
                    class={cn(
                      'flex size-6.5 items-center justify-center rounded-full',
                      day.today && 'bg-foreground font-bold text-background',
                      !day.today &&
                        day.weekend &&
                        !day.off &&
                        'text-muted-foreground',
                    )}
                  >
                    {day.dayOfMonth}
                  </span>
                </span>
              {/snippet}
              {#if day.off}
                <Tooltip.Root>
                  <Tooltip.Trigger>
                    {#snippet child({ props })}
                      {@render plain(props)}
                    {/snippet}
                  </Tooltip.Trigger>
                  <Tooltip.Content>{day.off.name}</Tooltip.Content>
                </Tooltip.Root>
              {:else}
                {@render plain()}
              {/if}
            {/if}
          {/each}
        </div>
      </div>
    </section>
  {/each}
</div>
