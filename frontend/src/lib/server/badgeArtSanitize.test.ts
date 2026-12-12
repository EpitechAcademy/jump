/**
 * The wall in front of a badge's drawing (#551). It is drawn straight into a
 * talent's page, so unlike a certificate's design there is no sandboxed
 * renderer behind this screen: what it lets through runs where a minor reads.
 */

import { describe, it, expect } from 'vitest';
import { BADGE_ART_MAX, badgeStickerSvg } from '#lib/domain/badges.ts';
import { BADGE_ART } from '../../../scripts/seed/catalog/badgeArt';
import { screenBadgeArt } from './badgeArtSanitize';

const DISC =
  '<circle cx="40" cy="40" r="36" fill="#013AFB" stroke="#FFFFFF" stroke-width="5"></circle>';

function problemsOf(art: string): string {
  return screenBadgeArt(art).problems.join(' ');
}

describe('what a drawing keeps', () => {
  // The seed's drawings are the mockup's stickers, so they are what the PO
  // asked for: any of them altered on the way in would be a sticker the
  // collection no longer draws as designed.
  it.each(Object.entries(BADGE_ART))('keeps %s byte for byte', (_key, art) => {
    expect(screenBadgeArt(art)).toEqual({ art, problems: [] });
  });
});

describe('what a drawing refuses, naming it', () => {
  it.each([
    ['a script', `${DISC}<script>alert(1)</script>`, '<script>'],
    [
      'an event handler',
      '<circle r="3" onclick="alert(1)"></circle>',
      'onclick',
    ],
    [
      'HTML smuggled in',
      `${DISC}<foreignObject><p>x</p></foreignObject>`,
      '<foreignobject>',
    ],
    [
      'an image',
      `${DISC}<image href="https://x.test/a.png"></image>`,
      '<image>',
    ],
    ['a link', `<a href="https://x.test">${DISC}</a>`, '<a>'],
    ['a reused shape', `${DISC}<use href="#c" x="4"></use>`, '<use>'],
    [
      'an address on a shape',
      '<circle r="3" xlink:href="https://x.test"></circle>',
      'xlink:href',
    ],
    ['a style sheet', `${DISC}<style>circle { fill: red }</style>`, '<style>'],
    ['a style attribute', '<circle r="3" style="fill:red"></circle>', 'style'],
    ['an id', '<circle id="c" r="3"></circle>', 'id'],
    ['a reference', '<circle r="3" fill="url(#g)"></circle>', 'fill'],
    // Chrome reads a presentation attribute as CSS, so this is `url(...)`
    // to it, and it fetched the address (review of #557).
    [
      'a reference spelled with a CSS escape',
      '<circle r="3" fill="u\\72l(https://x.test/a.svg#p)"></circle>',
      'fill="u\\72l(',
    ],
    ['a CSS function', '<circle r="3" stroke="var(--x)"></circle>', 'stroke'],
    [
      'a function in a transform that is not its own',
      '<g transform="translate(2 2) url(#x)"><circle r="3"></circle></g>',
      'transform',
    ],
    [
      'a face the page does not load',
      '<text font-family="Comic Sans MS">A</text>',
      'font-family',
    ],
    [
      'an animation',
      `${DISC}<animate attributeName="r"></animate>`,
      '<animate>',
    ],
  ])('refuses %s', (_name, art, named) => {
    expect(problemsOf(art)).toContain(named);
  });

  // The author is a model relaying to a human: a refused value says what its
  // attribute takes, or the next attempt is the same one.
  it('says what form a refused value takes', () => {
    const problems = problemsOf('<circle r="3" fill="red;x"></circle>');
    expect(problems).toContain('fill prend une couleur');
    expect(problems).not.toContain('ne peuvent pas y figurer');
  });

  // Closing the frame is how a drawing would leave the SVG context and write
  // HTML into the page around it.
  it('refuses a drawing that closes its frame', () => {
    expect(problemsOf(`${DISC}</svg><img src=x onerror="alert(1)">`)).not.toBe(
      '',
    );
    expect(problemsOf(`${DISC}</svg>texte`)).toContain('</svg>');
  });

  it('refuses a frame inside the frame, and a drawing of nothing', () => {
    expect(problemsOf(`<svg>${DISC}</svg>`)).toContain('<svg>');
    expect(problemsOf('du texte seul')).toContain('au moins une forme');
  });

  // The screen cannot bound every coordinate, size and transform, so the
  // frame clips instead: a 10 000-unit rectangle stays inside its sticker
  // rather than covering the talent's page (review of #557).
  it('is framed by a box that clips what it draws', () => {
    const framed = badgeStickerSvg(
      '<rect x="-5000" y="-5000" width="10000" height="10000"></rect>',
    );
    expect(framed).not.toMatch(/overflow/);
  });

  // Before #577 each of these took minutes, past the test's own timeout: a
  // list of numbers ending in a bad value was retried in every way its digit
  // runs could be split.
  it.each([
    [
      'a list of lengths',
      (n: string) => `<line stroke-dasharray="${n}"></line>`,
    ],
    ['a transform', (n: string) => `<rect transform="rotate(${n})"></rect>`],
  ])('refuses a long %s ending in a bad value at once', (_label, draw) => {
    const numbers = `${Array(2000).fill('11').join(' ')} x`;
    expect(problemsOf(draw(numbers))).not.toBe('');
  });

  it('refuses a drawing over the ceiling, before parsing it', () => {
    expect(problemsOf(DISC.repeat(BADGE_ART_MAX / DISC.length + 1))).toContain(
      String(BADGE_ART_MAX),
    );
  });
});
