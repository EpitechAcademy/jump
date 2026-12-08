/**
 * Which event a talent is asked about (#566). Pinned here: an event to come
 * never hides the one just lived, nobody is asked before there is something to
 * say, and a form left on all year stops asking about an old event.
 */
import { describe, it, expect } from 'vitest';
import { eventEndInstant, eventStartInstant } from './event';
import { eventToAskAbout } from './feedback';
import { fromWallClock } from './planningTime';

const PARIS = 'Europe/Paris';

function event(
  name: string,
  day: string,
  {
    lastDay,
    startMinutes = null,
  }: { lastDay?: string; startMinutes?: number | null } = {},
) {
  return {
    name,
    date: eventStartInstant(day, PARIS),
    endDate: lastDay ? eventEndInstant(lastDay, PARIS) : null,
    startMinutes,
    timezone: PARIS,
  };
}

const at = (day: string, time: string) => fromWallClock(day, time, PARIS);

describe('eventToAskAbout', () => {
  it('asks about the last event started, whatever is still to come', () => {
    const events = [
      event('next club', '2026-12-16'),
      event('last club', '2026-12-09'),
      event('older club', '2026-12-02'),
    ];
    expect(eventToAskAbout(events, at('2026-12-10', '18:00'))?.name).toBe(
      'last club',
    );
  });

  it('tells two clubs of one day apart by their hour, in any order', () => {
    const morning = event('morning', '2026-12-09', { startMinutes: 9 * 60 });
    const afternoon = event('afternoon', '2026-12-09', {
      startMinutes: 14 * 60,
    });
    const evening = at('2026-12-09', '18:00');
    expect(eventToAskAbout([morning, afternoon], evening)).toBe(afternoon);
    expect(eventToAskAbout([afternoon, morning], evening)).toBe(afternoon);
  });

  it('waits two hours after the talents are expected', () => {
    const club = event('club', '2026-12-09', { startMinutes: 14 * 60 });
    expect(eventToAskAbout([club], at('2026-12-09', '08:00'))).toBeNull();
    expect(eventToAskAbout([club], at('2026-12-09', '15:59'))).toBeNull();
    expect(eventToAskAbout([club], at('2026-12-09', '16:00'))).toBe(club);
  });

  it('reads the default hour when nobody set one', () => {
    const club = event('club', '2026-12-09');
    expect(eventToAskAbout([club], at('2026-12-09', '11:59'))).toBeNull();
    expect(eventToAskAbout([club], at('2026-12-09', '12:00'))).toBe(club);
  });

  it('stops fourteen days after the last day, not the first', () => {
    const camp = event('camp', '2026-12-01', { lastDay: '2026-12-10' });
    expect(eventToAskAbout([camp], at('2026-12-24', '23:00'))).toBe(camp);
    expect(eventToAskAbout([camp], at('2026-12-25', '00:30'))).toBeNull();
  });
});
