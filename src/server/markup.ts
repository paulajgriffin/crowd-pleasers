/**
 * Recipe markup in a page's HTML (design section 9, Link preview), as
 * JSON-LD-like objects that `shared/recipe.ts` reads like any other Recipe data:
 *
 * - Microdata: items marked up with `itemscope`, `itemtype` and `itemprop`.
 * - The h-recipe microformat: an `h-recipe` element with `p-name`, `p-yield`,
 *   `p-ingredient` and `e-instructions` inside, mapped to schema.org names.
 *   (Not the older hRecipe classes, by design.)
 *
 * Both are one forgiving walk over the tags, not a full HTML parser: it closes
 * `<li>` and `<p>` the way browsers do, ignores stray end tags (a `</p>` never
 * closes the `<div>` around it), and reads the
 * 2 MB a link preview fetches at most. A property's value is the element's
 * text (with line breaks at block elements), or an attribute where the
 * markup says so (`<meta content>`, `<img src>`, `u-url` links…). Microdata's
 * `itemref` and microformats' value-class pattern are not followed.
 */
import { attributes } from '../shared/html';

type Node = Record<string, unknown>;

interface Item {
  types: string[];
  props: Map<string, unknown[]>;
}

/** A property an element sets on its owner item; `attr` reads an attribute instead of the text. */
interface Prop {
  name: string;
  attr?: string;
}

/** How a markup scheme marks items and properties. */
interface Scheme {
  /** The types of the item an element starts, or null. */
  itemTypes(tag: string, attrs: Map<string, string>): string[] | null;
  /** The properties an element sets on the item around it. */
  props(tag: string, attrs: Map<string, string>): Prop[];
  /** A finished item as an object. */
  toNode(item: Item): Node;
}

interface OpenElement {
  tag: string;
  item: Item | null;
  /** Properties whose value is this element's text (or, for an item, the item). */
  props: string[];
  /** The item its properties belong to: the nearest enclosing item. */
  owner: Item | null;
  /** The text of a property that is not an item. */
  text: string[] | null;
}

const VOID = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

/** Elements a new one of the same name closes, unless one of `CONTAINERS` is in between. */
const SELF_CLOSING = new Set(['li', 'p', 'dt', 'dd', 'option']);
const CONTAINERS = new Set(['ul', 'ol', 'dl', 'table', 'div', 'section', 'article', 'body']);

/** Block elements whose start closes an open `<p>`, as browsers do (`<p><div>` is two siblings). */
const CLOSES_P = new Set([
  'address',
  'article',
  'aside',
  'blockquote',
  'div',
  'dl',
  'fieldset',
  'footer',
  'form',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hr',
  'main',
  'nav',
  'ol',
  'pre',
  'section',
  'table',
  'ul',
]);

/** End tags that close only within their container, so a stray one cannot close an outer element. */
const END_SCOPE: Record<string, Set<string>> = {
  p: CONTAINERS,
  li: new Set(['ul', 'ol']),
  dt: new Set(['dl']),
  dd: new Set(['dl']),
};

/** Elements that start or end a line of text. */
const BLOCK = new Set([
  'br',
  'p',
  'li',
  'div',
  'ul',
  'ol',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'tr',
  'section',
  'article',
]);

const words = (value: string | undefined) => (value ?? '').split(/\s+/).filter(Boolean);

function addProp(owner: Item, names: string[], value: unknown) {
  for (const name of names) {
    const values = owner.props.get(name);
    if (values) values.push(value);
    else owner.props.set(name, [value]);
  }
}

function plainNode(item: Item): Node {
  const node: Node = { '@type': item.types.length === 1 ? item.types[0] : item.types };
  for (const [name, values] of item.props) node[name] = values.length === 1 ? values[0] : values;
  return node;
}

/** Every top-level item in the page, in the order they end. */
function readItems(html: string, scheme: Scheme): Node[] {
  const text = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|template)\b[\s\S]*?<\/\1\s*>/gi, '');
  const roots: Node[] = [];
  const stack: OpenElement[] = [];
  const collecting: string[][] = [];

  const nearestItem = () => {
    for (let i = stack.length - 1; i >= 0; i--) if (stack[i]!.item) return stack[i]!.item;
    return null;
  };
  const lineBreak = () => {
    for (const buffer of collecting) buffer.push('\n');
  };
  const finishItem = (item: Item, owner: Item | null, props: string[]) => {
    const node = scheme.toNode(item);
    if (owner && props.length > 0) addProp(owner, props, node);
    else roots.push(node);
  };
  const close = (e: OpenElement) => {
    if (e.text) {
      collecting.splice(collecting.lastIndexOf(e.text), 1);
      if (e.owner) addProp(e.owner, e.props, e.text.join(''));
    }
    if (e.item) finishItem(e.item, e.owner, e.props);
    if (BLOCK.has(e.tag)) lineBreak();
  };
  /** Close the open element at `index` and everything opened inside it. */
  const closeFrom = (index: number) => {
    while (stack.length > index) close(stack.pop()!);
  };
  /** Close the nearest open `tag`, unless an element of `scope` comes first; else do nothing. */
  const closeOpen = (tag: string, scope?: Set<string>) => {
    for (let i = stack.length - 1; i >= 0; i--) {
      const open = stack[i]!.tag;
      if (open === tag) return closeFrom(i);
      if (scope?.has(open)) return;
    }
  };

  const tokens = /<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>|([^<]+)|</g;
  for (const m of text.matchAll(tokens)) {
    const [, slash, rawTag, rawAttrs, chars] = m;
    if (chars !== undefined || !rawTag) {
      const piece = chars ?? '<';
      for (const buffer of collecting) buffer.push(piece);
      continue;
    }
    const tag = rawTag.toLowerCase();

    if (slash) {
      closeOpen(tag, END_SCOPE[tag]);
      continue;
    }
    if (SELF_CLOSING.has(tag)) closeOpen(tag, CONTAINERS);
    if (CLOSES_P.has(tag)) closeOpen('p', CONTAINERS);

    const attrs = attributes(rawAttrs ?? '');
    const props = scheme.props(tag, attrs);
    const owner = props.length > 0 ? nearestItem() : null;
    const types = scheme.itemTypes(tag, attrs);
    const item: Item | null = types ? { types, props: new Map() } : null;
    const empty = VOID.has(tag) || !!rawAttrs?.trimEnd().endsWith('/');

    // Properties read from an attribute take their value now. An item is the
    // value of all its properties.
    const textProps: string[] = [];
    for (const p of props) {
      if (item) textProps.push(p.name);
      else if (p.attr) {
        const value = attrs.get(p.attr);
        if (owner && value) addProp(owner, [p.name], value);
      } else if (!empty) textProps.push(p.name);
    }

    if (BLOCK.has(tag)) lineBreak();
    if (empty) {
      if (item) finishItem(item, owner, textProps);
      continue;
    }
    const element: OpenElement = {
      tag,
      item,
      props: textProps,
      owner,
      text: owner && !item && textProps.length > 0 ? [] : null,
    };
    if (element.text) collecting.push(element.text);
    stack.push(element);
  }
  closeFrom(0);
  return roots;
}

// ---------------------------------------------------------------------------
// Microdata

/** Elements whose microdata value is an attribute. */
const MICRODATA_ATTRIBUTE: Record<string, string> = { meta: 'content', link: 'href', img: 'src' };

const microdata: Scheme = {
  itemTypes: (_, attrs) => (attrs.has('itemscope') ? words(attrs.get('itemtype')) : null),
  props: (tag, attrs) =>
    words(attrs.get('itemprop')).map((name) => ({ name, attr: MICRODATA_ATTRIBUTE[tag] })),
  toNode: plainNode,
};

/** Every top-level microdata item in the page. */
export function microdataItems(html: string): Node[] {
  return readItems(html, microdata);
}

// ---------------------------------------------------------------------------
// The h-recipe microformat (microformats2)

const MF_ROOT = /^h(?:-[a-z0-9]+)+$/;
const MF_PROP = /^(p|u|dt|e)((?:-[a-z0-9]+)+)$/;

/** The attribute a `u-` or `dt-` property reads on these elements; a `p-` reads `alt` on images. */
const MF_URL: Record<string, string> = {
  a: 'href',
  area: 'href',
  link: 'href',
  img: 'src',
  audio: 'src',
  video: 'src',
  source: 'src',
};

const microformats: Scheme = {
  itemTypes(_, attrs) {
    const types = words(attrs.get('class')).filter((c) => MF_ROOT.test(c));
    return types.length > 0 ? types : null;
  },
  props(tag, attrs) {
    const out: Prop[] = [];
    for (const c of words(attrs.get('class'))) {
      const m = MF_PROP.exec(c);
      if (!m) continue;
      const [, prefix, rest] = m;
      const attr =
        prefix === 'u'
          ? MF_URL[tag]
          : prefix === 'dt' && tag === 'time'
            ? 'datetime'
            : prefix === 'p' && tag === 'img'
              ? 'alt'
              : undefined;
      out.push({ name: rest!.slice(1), attr });
    }
    return out;
  },
  toNode(item) {
    const node = plainNode(item);
    if (!item.types.includes('h-recipe')) return node;
    // h-recipe's properties under their schema.org names.
    return {
      '@type': 'Recipe',
      name: node.name,
      recipeYield: node.yield,
      recipeIngredient: node.ingredient,
      recipeInstructions: node.instructions,
    };
  },
};

/** Every top-level microformats2 item in the page, with h-recipe as a schema.org Recipe. */
export function microformatItems(html: string): Node[] {
  return readItems(html, microformats);
}
