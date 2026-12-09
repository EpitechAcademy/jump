<script lang="ts">
  import CalendarX from '@lucide/svelte/icons/calendar-x';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import SegmentedFilter from '#lib/components/staff/SegmentedFilter.svelte';
  import { CALENDAR_PROTOTYPES } from '#lib/domain/calendarPrototypes.ts';
  import PageHeader from '#lib/components/layout/PageHeader.svelte';
  import ResultsNotice from '#lib/components/staff/ResultsNotice.svelte';
  import CampusYearGrid from '#lib/components/calendar/CampusYearGrid.svelte';
  import CampusEventList from '#lib/components/calendar/CampusEventList.svelte';
  import CampusCalendarLegend from '#lib/components/calendar/CampusCalendarLegend.svelte';
  import CalendarViewToggle, {
    type CampusCalendarView,
  } from '#lib/components/calendar/CalendarViewToggle.svelte';
  import { selectedEvent } from '#lib/components/dev/selectedEvent.ts';
  import { eventSurfacePath } from '#lib/domain/eventModules.ts';

  let { data } = $props();

  let view = $state<CampusCalendarView>('year');
  const selected = selectedEvent();

  /** An event opens on its home, the page a pick in the menu lands on. */
  const hrefOf = (id: string) => resolve(eventSurfacePath(id, 'home'));

  // PROTOTYPE: the candidate calendars, beside the one in production.
  const protoOptions = [
    { value: '', label: 'Actuel' },
    ...Object.entries(CALENDAR_PROTOTYPES).map(([value, { label }]) => ({
      value,
      label,
    })),
  ];
  function showProto(proto: string) {
    const params = new URLSearchParams(page.url.search);
    if (proto) params.set('proto', proto);
    else params.delete('proto');
    goto(`${resolve('staff/dev')}?${params}`, { reset: false });
  }
</script>

<svelte:head>
  <title>Calendrier</title>
</svelte:head>

<div class="space-y-7 pb-10">
  <PageHeader title={data.greeting} typeTitle subtitle="Calendrier">
    {#snippet actions()}
      {#if !data.calendar.empty}
        <div class="flex flex-wrap items-center gap-x-6 gap-y-3">
          <CampusCalendarLegend legend={data.calendar.legend} />
          <CalendarViewToggle bind:value={view} />
        </div>
      {/if}
    {/snippet}
  </PageHeader>

  {#if !data.calendar.empty && view === 'year'}
    <div class="flex flex-wrap items-center gap-3">
      <span class="epi-overline text-muted-foreground">Prototype</span>
      <SegmentedFilter
        options={protoOptions}
        value={data.proto ?? ''}
        onChange={showProto}
        ariaLabel="Variante du calendrier"
      />
    </div>
  {/if}

  {#if data.calendar.empty}
    <ResultsNotice
      icon={CalendarX}
      title="Aucun événement"
      description="Aucun événement de votre campus sur l'année {data.calendar
        .schoolYear}."
    />
  {:else if view === 'year'}
    <CampusYearGrid
      calendar={data.calendar}
      {hrefOf}
      interaction={data.proto ? 'preview' : 'card'}
    />
  {:else}
    <CampusEventList
      calendar={data.calendar}
      {hrefOf}
      selectedId={selected.id}
    />
  {/if}
</div>
