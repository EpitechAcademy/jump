/**
 * EpiDuck's flight between the header and a larger self drawn elsewhere on the
 * screen (#540): his stage sends him back to the header with it, his
 * invitation (#566) brings him out of it and back. One flight, so he leaves and
 * returns the same way whatever he came for.
 */

/** How long he flies. */
export const FLIGHT_MS = 650;

/**
 * The header's duck, whose spot he flies from or to. Null on a page with no
 * header, and while he is asleep under the water.
 */
export function laneDuck(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-mascot-lane-duck]');
}

/**
 * The transform that puts `duck`, at rest and scaled from the middle of his
 * feet (`origin-bottom`), on `target`. The feet are the point carried: a
 * translation measured between the two top-left corners, applied to a duck
 * shrinking towards his feet, left him short of the header, shrunk in the
 * middle of the screen.
 *
 * Measured when called: the page may have scrolled since the last flight.
 */
export function onto(duck: Element, target: Element): string {
  const from = duck.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.bottom - from.bottom;
  return `translate(${dx}px, ${dy}px) scale(${to.height / from.height})`;
}
