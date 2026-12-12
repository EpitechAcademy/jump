import createDOMPurify from 'dompurify';
import { JSDOM } from 'jsdom';
import { BADGE_ART_FONTS, BADGE_ART_MAX } from '#lib/domain/badges.ts';
import { describeRemoved } from '#lib/server/sanitizeRemoved.ts';

/**
 * The guard on a badge's drawing (#551), written at runtime over `write_badge`
 * and drawn straight into a talent's page, often a minor's.
 *
 * A certificate's design is rendered by a Chrome with scripts and the network
 * off, so its screen only has to tell the author what will not print. A badge's
 * drawing has no such second wall: it is inserted into the live page Jump
 * serves, so this list IS the wall. That is why it is an allowlist and a short
 * one, the shapes and the text a sticker is drawn with, rather than the SVG
 * profile with the dangerous parts taken out, and why it reaches into the
 * values: each attribute's value is held to its form (`ART_VALUES`). What a
 * drawing may paint is bounded by the frame, which clips (`badgeStickerSvg`).
 * The page's CSP (`script-src`
 * without `'unsafe-inline'`) would still block an `on...` handler that got
 * through, and that is a backstop, not the reason this list may be loose.
 *
 * Left out on purpose, each for a reason an author can act on:
 * - `id`, and so `url(#...)`, `use`, gradients, clip paths, `defs`: thirty
 *   drawings share one page, and two that both say `id="g"` paint each other.
 *   The mockup's twenty-one stickers use none of them.
 * - `style`: what it can say, the presentation attributes say, and a style
 *   attribute is CSS to screen on top of markup.
 * - any address (`href`, `xlink:href`), `foreignObject`, `image`, animation:
 *   nothing a sticker needs, everything a payload does.
 *
 * Same contract as the certificate's: the drawing is stored exactly as written
 * (modulo serialisation), or not at all, and what the sanitiser would have
 * removed is the refusal.
 */

/** The elements a sticker is drawn with. `svg` is the frame this module wraps it in. */
const ART_TAGS = [
  'svg',
  'g',
  'path',
  'circle',
  'ellipse',
  'rect',
  'polygon',
  'polyline',
  'line',
  'text',
  'tspan',
];

/**
 * The values a drawing's attributes are written in, each a closed form: a
 * value is checked against its attribute's form, never searched for what it
 * must not say. Every presentation attribute is read by the browser as CSS,
 * so `fill="u\72l(...)"`, a CSS escape, is `url(...)` to it, and it fetched
 * what it named (review of #557): a regex looking for `url(` was a denylist
 * inside the allowlist. None of these forms holds a backslash, a quote, a
 * colon or a function other than a transform's own, so no escape, address or
 * CSS function has a way in. `hint` is how a refusal says what is expected.
 *
 * `NUMBER` reads a digit run one way only. Written `\d+\.?\d*`, a run like
 * `11` also split as `1` then `1`, so a list of numbers ending in a bad value
 * was retried in every split before being refused: 22 numbers took 308 ms,
 * each two more multiplied that by 4 to 5, and the pod served nobody
 * meanwhile (#577).
 */
const NUMBER = String.raw`[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?`;
const LENGTH = String.raw`${NUMBER}(?:px|em|%)?`;
const LENGTHS = String.raw`${LENGTH}(?:[\s,]+${LENGTH})*`;

const ART_VALUES = {
  length: {
    form: new RegExp(`^\\s*${LENGTH}\\s*$`),
    hint: 'un nombre',
  },
  lengths: {
    form: new RegExp(`^\\s*(?:none|${LENGTHS})\\s*$`),
    hint: 'un nombre ou une liste de nombres',
  },
  path: {
    form: /^[MmLlHhVvCcSsQqTtAaZz\d\s,.eE+-]*$/,
    hint: 'les commandes et les nombres d’un tracé (M, L, C, A, Z...)',
  },
  points: {
    form: /^[\d\s,.eE+-]*$/,
    hint: 'une liste de nombres',
  },
  transform: {
    form: new RegExp(
      `^\\s*(?:(?:matrix|translate|scale|rotate|skewX|skewY)\\s*\\(\\s*${NUMBER}(?:[\\s,]+${NUMBER})*\\s*\\)[\\s,]*)+$`,
    ),
    hint: 'translate(...), scale(...), rotate(...), skewX(...), skewY(...) ou matrix(...), de nombres',
  },
  paint: {
    form: /^\s*(?:#[\da-fA-F]{3,8}|[a-zA-Z]+)\s*$/,
    hint: 'une couleur #rrggbb, ou none',
  },
  keyword: {
    form: /^\s*[a-z\d-]+(?:\s+[a-z\d-]+)*\s*$/,
    hint: 'un mot-clé (round, middle, bold...)',
  },
  font: {
    form: new RegExp(`^\\s*(?:${BADGE_ART_FONTS.join('|')})\\s*$`),
    hint: BADGE_ART_FONTS.map((f) => `« ${f} »`).join(' ou '),
  },
} as const;

/**
 * Geometry, and the presentation attributes a drawing paints with, each with
 * the form of its value. The only list of what an attribute may be.
 */
const ART_ATTRIBUTES: Readonly<Record<string, keyof typeof ART_VALUES>> = {
  d: 'path',
  points: 'points',
  transform: 'transform',
  cx: 'length',
  cy: 'length',
  r: 'length',
  rx: 'length',
  ry: 'length',
  x1: 'length',
  y1: 'length',
  x2: 'length',
  y2: 'length',
  width: 'length',
  height: 'length',
  x: 'lengths',
  y: 'lengths',
  dx: 'lengths',
  dy: 'lengths',
  fill: 'paint',
  stroke: 'paint',
  'fill-opacity': 'length',
  'stroke-opacity': 'length',
  opacity: 'length',
  'stroke-width': 'length',
  'stroke-miterlimit': 'length',
  'stroke-dashoffset': 'length',
  'stroke-dasharray': 'lengths',
  'fill-rule': 'keyword',
  'stroke-linecap': 'keyword',
  'stroke-linejoin': 'keyword',
  'paint-order': 'keyword',
  'font-family': 'font',
  'font-size': 'length',
  'font-weight': 'keyword',
  'font-style': 'keyword',
  'letter-spacing': 'length',
  'text-anchor': 'keyword',
  'dominant-baseline': 'keyword',
};

/**
 * Its own DOMPurify, bound to its own window, so the hook below is this
 * module's alone (the reason `diplomaSanitize.ts` gives for owning one too).
 */
const purifier = createDOMPurify(new JSDOM('').window);

/** A value refused for its form, by the last `screenBadgeArt` call. */
type RefusedValue = { attribute: string; on: string; value: string };

/**
 * Written by the hook, read and reset by `screenBadgeArt`: DOMPurify is
 * synchronous, so it holds the one call in progress and no other.
 */
let refusedValues: RefusedValue[] = [];

/**
 * An allowed attribute whose value is not of its form. Dropping it is what
 * keeps it out of the drawing; recording it is what names it in the refusal,
 * apart from the attributes refused by name.
 */
purifier.addHook('uponSanitizeAttribute', (node, data) => {
  const kind = Object.hasOwn(ART_ATTRIBUTES, data.attrName)
    ? ART_ATTRIBUTES[data.attrName]
    : undefined;
  if (kind === undefined || ART_VALUES[kind].form.test(data.attrValue)) return;
  data.keepAttr = false;
  refusedValues.push({
    attribute: data.attrName,
    on: node.nodeName.toLowerCase(),
    value: data.attrValue,
  });
});

const CONFIG = {
  // `body` is the element DOMPurify parses into and returns the inside of. Not
  // listed, it is reported removed on every call; listed, an author's own
  // `<body>` merges into it and never reaches the output.
  ALLOWED_TAGS: [...ART_TAGS, 'body'],
  ALLOWED_ATTR: Object.keys(ART_ATTRIBUTES),
  ALLOW_DATA_ATTR: false,
  ALLOW_ARIA_ATTR: false,
};

/** A value as a refusal quotes it: short enough to read, whatever was sent. */
function quoted(value: string): string {
  return value.length > 40 ? `${value.slice(0, 40)}…` : value;
}

/** The refusal for values not of their form, saying the form of each. */
function refusedValuesProblem(refused: RefusedValue[]): string {
  const values = refused.map(
    (r) => `${r.attribute}="${quoted(r.value)}" (sur <${r.on}>)`,
  );
  const forms = [...new Set(refused.map((r) => r.attribute))].map(
    (a) => `${a} prend ${ART_VALUES[ART_ATTRIBUTES[a]].hint}`,
  );
  return `Le dessin du badge contient des valeurs qu'il ne peut pas lire : ${values.join(', ')}. ${forms.join(' ; ')}. Aucune valeur n'y contient d'échappement (\\), d'adresse ni de url(...).`;
}

/**
 * The drawing as it will be stored, and what is wrong with it, in French. A
 * non-empty `problems` means nothing may be stored. `art` is the inside of the
 * sticker only: the frame is `badgeStickerSvg` (`domain/badges.ts`).
 */
export function screenBadgeArt(input: string): {
  art: string;
  problems: string[];
} {
  if (input.length > BADGE_ART_MAX) {
    return {
      art: input,
      problems: [
        `Le dessin du badge fait ${input.length} caractères, pour ${BADGE_ART_MAX} au plus. Dessinez avec moins de formes : un autocollant se lit en 64 pixels, et un dessin aussi lourd est le plus souvent une image recopiée point par point.`,
      ],
    };
  }

  // Wrapped, so the parser reads the shapes as SVG: on their own, in an HTML
  // body, a `<circle>` is an unknown HTML element.
  refusedValues = [];
  const sanitized = purifier.sanitize(`<svg>${input}</svg>`, CONFIG);
  const refused = refusedValues;
  const removed = describeRemoved(purifier.removed);
  // An attribute dropped for its value is named with that value, below, not
  // as one that may not figure at all.
  const forValue = new Set(
    refused.map((r) => `${r.attribute} (sur <${r.on}>)`),
  );
  const tags = removed.tags;
  const attributes = removed.attributes.filter((a) => !forValue.has(a));
  const body = JSDOM.fragment(sanitized);

  // Each message names the construct and why, because the author is usually a
  // model relaying to a human, and "refusé" alone produces the same attempt.
  const problems: string[] = [];
  if (tags.length > 0) {
    problems.push(
      `Le dessin du badge contient des balises qui ne peuvent pas y figurer : ${tags.join(', ')}. Un badge se dessine avec ${ART_TAGS.filter(
        (t) => t !== 'svg',
      )
        .map((t) => `<${t}>`)
        .join(
          ', ',
        )}, sans dégradé, image, lien ni animation, et sans balise <svg> : le cadre est déjà posé autour du dessin.`,
    );
  }
  if (attributes.length > 0) {
    problems.push(
      `Le dessin du badge contient des attributs qui ne peuvent pas y figurer : ${attributes.join(', ')}. Seuls la géométrie et les attributs de présentation (fill, stroke, font-size...) sont reconnus, sans id, style ni adresse.`,
    );
  }
  if (refused.length > 0) problems.push(refusedValuesProblem(refused));

  const frame = body.firstElementChild;
  const outside = [...body.childNodes].some(
    (node) =>
      node !== frame &&
      !(node.nodeType === node.TEXT_NODE && !node.textContent?.trim()),
  );
  if (frame?.nodeName.toLowerCase() !== 'svg' || outside) {
    problems.push(
      'Le dessin du badge ferme son cadre : il ne doit pas contenir de balise </svg>. Donnez seulement ce qui se dessine à l’intérieur.',
    );
    return { art: input, problems };
  }
  if (frame.querySelector('svg')) {
    problems.push(
      'Le dessin du badge contient une balise <svg>. Le cadre est déjà posé autour du dessin : donnez seulement ce qui se dessine à l’intérieur.',
    );
  }
  if (frame.children.length === 0) {
    problems.push(
      'Le dessin du badge ne dessine rien : il lui faut au moins une forme.',
    );
  }
  return { art: frame.innerHTML, problems };
}
