/**
 * The grocery list (design section 5, Grocery list, and 6.11): ingredient
 * lines read into amount, unit and food, like foods added up, and each food
 * put in a section of the shop. Pure functions, used by the Groceries screen
 * on the view from GET /api/groceries. Nothing here is stored.
 */

/** How many days, today first, the grocery list can be built from. */
export const GROCERY_DAYS = 14;
/** How many of them are chosen at first: the coming week, today included. */
export const DEFAULT_SHOPPING_DAYS = 7;
/** The multiplier steps (design 6.11). 0 is Skip: the dish is left off the list. */
export const MULTIPLIERS = [0, 0.5, 1, 1.5, 2, 3, 4] as const;

// ---------------------------------------------------------------------------
// Numbers

const GLYPHS: Record<string, string> = {
  '¼': '1/4',
  '½': '1/2',
  '¾': '3/4',
  '⅓': '1/3',
  '⅔': '2/3',
  '⅛': '1/8',
  '⅜': '3/8',
  '⅝': '5/8',
  '⅞': '7/8',
  '⅕': '1/5',
  '⅖': '2/5',
  '⅗': '3/5',
  '⅘': '4/5',
  '⅙': '1/6',
  '⅚': '5/6',
};

const SHOWN_FRACTIONS: [number, string][] = [
  [1 / 8, '⅛'],
  [1 / 4, '¼'],
  [1 / 3, '⅓'],
  [3 / 8, '⅜'],
  [1 / 2, '½'],
  [5 / 8, '⅝'],
  [2 / 3, '⅔'],
  [3 / 4, '¾'],
  [7 / 8, '⅞'],
];

/**
 * A US measure or a count for people: a whole number and one of the eighths or
 * thirds, rounded to the nearest, never down to nothing ("1½", "⅝", "3").
 */
export function formatQuantity(value: number): string {
  if (value <= 0) return '0';
  let whole = Math.floor(value);
  const rest = value - whole;
  let best: [number, string] = [0, ''];
  for (const f of [[0, ''] as [number, string], ...SHOWN_FRACTIONS, [1, ''] as [number, string]]) {
    if (Math.abs(rest - f[0]) < Math.abs(rest - best[0]) - 1e-9) best = f;
  }
  if (best[0] === 1) {
    whole += 1;
    best = [0, ''];
  }
  if (whole === 0 && best[1] === '') return '⅛';
  return `${whole || ''}${best[1]}` || '0';
}

/** A multiplier as the stepper shows it: "Skip", "×½", "×1½", "×2". */
export function formatMultiplier(m: number): string {
  return m === 0 ? 'Skip' : `×${formatQuantity(m)}`;
}

const NUMBER = String.raw`(?:\d+(?:\.\d+)?(?:\s+\d+\/\d+)?|\d+\/\d+)`;
const AMOUNT_RE = new RegExp(
  String.raw`^(${NUMBER})(?:\s*(?:-|–|—|to|or)\s*(${NUMBER}))?(?=[\s(-]|$|[a-zA-Z])-?\s*`,
);

/** A number as written: "2", "1.5", "1/2", "1 1/2", "½", "1½", "1,000". */
export function parseNumber(text: string): number {
  return text
    .replace(/[¼½¾⅓⅔⅛⅜⅝⅞⅕⅖⅗⅘⅙⅚]/g, (g) => ` ${GLYPHS[g]}`)
    .replace(/⁄/g, '/')
    .replace(/(\d),(?=\d{3})/g, '$1')
    .trim()
    .split(/\s+/)
    .reduce((sum, part) => {
      const [n, d] = part.split('/');
      return sum + (d ? Number(n) / Number(d) : Number(n));
    }, 0);
}

// ---------------------------------------------------------------------------
// Units

type Measure = 'us-volume' | 'metric-volume' | 'us-weight' | 'metric-weight';

interface MeasureUnit {
  kind: 'measure';
  measure: Measure;
  /** In the measure's base: teaspoons, millilitres, ounces, grams. */
  factor: number;
}
interface CountUnit {
  kind: 'count';
  key: string;
  singular: string;
  plural: string;
  /** A container: its contents are kept apart from the loose food ("can tomatoes"). */
  container?: boolean;
  /** Read as no amount at all ("a pinch of salt"). */
  unmeasured?: boolean;
}
export type Unit = MeasureUnit | CountUnit;

const MEASURE_SPELLINGS: [string[], Measure, number][] = [
  [['teaspoon', 'teaspoons', 'tsp', 'tsps', 't'], 'us-volume', 1],
  [['tablespoon', 'tablespoons', 'tbsp', 'tbsps', 'tbs', 'tbl', 'tbls', 'T'], 'us-volume', 3],
  [['cup', 'cups', 'c'], 'us-volume', 48],
  [['fluid ounce', 'fluid ounces', 'fl oz', 'fl. oz', 'fl.oz'], 'us-volume', 6],
  [['pint', 'pints', 'pt'], 'us-volume', 96],
  [['quart', 'quarts', 'qt'], 'us-volume', 192],
  [['gallon', 'gallons', 'gal'], 'us-volume', 768],
  [['millilitre', 'millilitres', 'milliliter', 'milliliters', 'ml', 'mL'], 'metric-volume', 1],
  [['centilitre', 'centilitres', 'centiliter', 'centiliters', 'cl'], 'metric-volume', 10],
  [['decilitre', 'decilitres', 'deciliter', 'deciliters', 'dl'], 'metric-volume', 100],
  [['litre', 'litres', 'liter', 'liters', 'l', 'L'], 'metric-volume', 1000],
  [['ounce', 'ounces', 'oz'], 'us-weight', 1],
  [['pound', 'pounds', 'lb', 'lbs'], 'us-weight', 16],
  [['gram', 'grams', 'g', 'gr'], 'metric-weight', 1],
  [['kilogram', 'kilograms', 'kg', 'kgs', 'kilo', 'kilos'], 'metric-weight', 1000],
];

const COUNT_UNITS: (Omit<CountUnit, 'kind'> & { spellings?: string[] })[] = [
  { key: 'clove', singular: 'clove', plural: 'cloves' },
  { key: 'can', singular: 'can', plural: 'cans', container: true, spellings: ['tin', 'tins'] },
  { key: 'jar', singular: 'jar', plural: 'jars', container: true },
  {
    key: 'package',
    singular: 'package',
    plural: 'packages',
    container: true,
    spellings: ['pkg', 'pkgs', 'pack', 'packs', 'packet', 'packets'],
  },
  { key: 'bag', singular: 'bag', plural: 'bags', container: true },
  { key: 'box', singular: 'box', plural: 'boxes', container: true },
  { key: 'bottle', singular: 'bottle', plural: 'bottles', container: true },
  { key: 'carton', singular: 'carton', plural: 'cartons', container: true },
  { key: 'container', singular: 'container', plural: 'containers', container: true },
  { key: 'envelope', singular: 'envelope', plural: 'envelopes', container: true },
  { key: 'bunch', singular: 'bunch', plural: 'bunches', spellings: ['bundle', 'bundles'] },
  { key: 'head', singular: 'head', plural: 'heads' },
  { key: 'stick', singular: 'stick', plural: 'sticks' },
  { key: 'slice', singular: 'slice', plural: 'slices' },
  { key: 'sprig', singular: 'sprig', plural: 'sprigs' },
  { key: 'stalk', singular: 'stalk', plural: 'stalks' },
  { key: 'piece', singular: 'piece', plural: 'pieces' },
  { key: 'fillet', singular: 'fillet', plural: 'fillets' },
  { key: 'ear', singular: 'ear', plural: 'ears' },
  { key: 'knob', singular: 'knob', plural: 'knobs' },
  { key: 'loaf', singular: 'loaf', plural: 'loaves', spellings: ['loaves'] },
  { key: 'sheet', singular: 'sheet', plural: 'sheets' },
  { key: 'block', singular: 'block', plural: 'blocks' },
  { key: 'handful', singular: 'handful', plural: 'handfuls' },
  { key: 'pinch', singular: 'pinch', plural: 'pinches', unmeasured: true },
  { key: 'dash', singular: 'dash', plural: 'dashes', unmeasured: true },
  { key: 'splash', singular: 'splash', plural: 'splashes', unmeasured: true },
  { key: 'drizzle', singular: 'drizzle', plural: 'drizzles', unmeasured: true },
  { key: 'drop', singular: 'drop', plural: 'drops', unmeasured: true },
];

/** Every unit spelling, longest first, to its unit. */
const UNIT_SPELLINGS: [string, Unit][] = (() => {
  const list: [string, Unit][] = [];
  for (const [spellings, measure, factor] of MEASURE_SPELLINGS) {
    for (const s of spellings) list.push([s, { kind: 'measure', measure, factor }]);
  }
  for (const { spellings = [], ...u } of COUNT_UNITS) {
    const unit: CountUnit = { kind: 'count', ...u };
    for (const s of new Set([u.singular, u.plural, ...spellings])) list.push([s, unit]);
  }
  return list.sort((a, b) => b[0].length - a[0].length);
})();

/** Single-letter and capital-sensitive spellings ("T" is a tablespoon, "t" a teaspoon). */
const CASE_SENSITIVE = new Set(['t', 'T', 'c', 'l', 'L', 'g', 'mL']);

/**
 * The unit a text starts with, in any of its spellings: the unit, the word as
 * written (without a closing full stop) and what follows it.
 */
export function readUnit(text: string): { unit: Unit; word: string; rest: string } | null {
  for (const [spelling, unit] of UNIT_SPELLINGS) {
    const head = text.slice(0, spelling.length);
    const same = CASE_SENSITIVE.has(spelling)
      ? head === spelling
      : head.toLowerCase() === spelling.toLowerCase();
    if (!same) continue;
    const after = text.slice(spelling.length);
    // A whole word only, optionally with a full stop ("tbsp.", "oz.").
    const m = /^\.?(?=\s|$|[(),;/])/.exec(after);
    if (!m) continue;
    return { unit, word: head, rest: after.slice(m[0].length).trimStart() };
  }
  return null;
}

/** Spellings that are short for a unit: never given an "s" ("2 tbsp", "2 lb"). */
const ABBREVIATIONS = new Set(['tsp', 'tbsp', 'tbs', 'tbl', 'lb', 'kg', 'pkg', 'gal']);

/** Each unit word that is written differently for one and for many, to both. */
const WORD_FORMS: Map<string, [string, string]> = (() => {
  const forms = new Map<string, [string, string]>();
  const pair = (one: string, many: string) => {
    forms.set(one, [one, many]);
    forms.set(many, [one, many]);
  };
  for (const u of COUNT_UNITS) pair(u.singular, u.plural);
  const spellings = [
    ...MEASURE_SPELLINGS.map(([s]) => s),
    ...COUNT_UNITS.map((u) => u.spellings ?? []),
  ];
  for (const list of spellings) {
    for (const s of list) {
      if (!ABBREVIATIONS.has(s) && s.length > 2 && list.includes(`${s}s`)) pair(s, `${s}s`);
    }
  }
  return forms;
})();

/**
 * A unit's word for an amount: "cup" for 1 or less, "cups" for more. A word
 * that is not written two ways ("tbsp", "oz", "g") comes back as it is.
 */
export function unitWord(word: string, amount: number): string {
  const forms = WORD_FORMS.get(word.toLowerCase());
  if (!forms) return word;
  const next = amount > 1 + 1e-9 && formatQuantity(amount) !== '1' ? forms[1] : forms[0];
  return /^[A-Z]/.test(word) ? next.charAt(0).toUpperCase() + next.slice(1) : next;
}

/** A size before a counted unit: "(14-ounce)", "14-oz", "(400 g)". */
const SIZE_RE =
  /^(?:\(([^)]*)\)|(\d+(?:\.\d+)?\s*-?\s*(?:ounces?|oz\.?|grams?|g|ml|pounds?|lbs?\.?|inch(?:es)?|-inch)))\s*/i;

/**
 * A size, written one way so "(15-oz.)" and "15 ounce" are the same can; null
 * for a note that is not just a size ("3 to 4 ounces or 85 to 115 grams").
 */
function asSize(size: string): string | null {
  const s = size.trim().replace(/\s+/g, ' ');
  if (
    !/^[\d.]+(?:\s*-?\s*(?:to|-)\s*[\d.]+)?\s*-?\s*(?:ounces?|oz\.?|grams?|g|ml|pounds?|lbs?\.?|inch(?:es)?)(?:\s+each)?$/i.test(
      s,
    )
  ) {
    return null;
  }
  const m =
    /^(\d+(?:\.\d+)?)\s*-?\s*(ounces?|oz\.?|grams?|g|ml|pounds?|lbs?\.?)(?:\s+each)?$/i.exec(s);
  if (!m) return s;
  const unit = (m[2] ?? '').toLowerCase().replace(/\.$/, '');
  const name = /^(?:ounces?|oz)$/.test(unit)
    ? 'ounce'
    : /^(?:grams?|g)$/.test(unit)
      ? 'gram'
      : unit === 'ml'
        ? 'ml'
        : 'pound';
  return `${m[1]}-${name}`;
}

// ---------------------------------------------------------------------------
// Foods

/** Words in front of an amount: "about 2 cups", "Heaped ¼ teaspoon". */
export const BEFORE_AMOUNT_RE =
  /^(?:about|approximately|approx\.?|around|roughly|heaping|heaped|scant|generous|good|level|rounded)\s+/i;

/** Numbers written as words. */
const WORD_NUMBERS: [RegExp, number][] = [
  [/^a couple(?: of)?\s+/i, 2],
  [/^a few\s+/i, 3],
  [/^few\s+/i, 3],
  [/^half(?: an?| of(?: an?| one)?)?\s+/i, 0.5],
  [/^a dozen\s+/i, 12],
  ...[
    'one',
    'two',
    'three',
    'four',
    'five',
    'six',
    'seven',
    'eight',
    'nine',
    'ten',
    'eleven',
    'twelve',
  ].map((w, i) => [new RegExp(String.raw`^${w}\s+`, 'i'), i + 1] as [RegExp, number]),
];

/** Size words, which describe the food rather than what to buy. */
const SIZE_WORDS = [
  'large',
  'medium',
  'small',
  'medium-size',
  'medium-sized',
  'large-size',
  'small-size',
  'extra-large',
  'extra large',
  'jumbo',
  'big',
  'heaping',
  'heaped',
  'level',
  'generous',
  'scant',
  'good',
  'extra',
  'packed',
  'lightly packed',
  'firmly packed',
  'loosely packed',
  'loosely filled',
  'filled',
];
const PREP_WORDS = [
  'freshly ground',
  'fresh ground',
  'freshly squeezed',
  'squeezed',
  'chopped',
  'finely',
  'roughly',
  'coarsely',
  'thinly',
  'thickly',
  'freshly',
  'diced',
  'minced',
  'sliced',
  'grated',
  'shredded',
  'torn',
  'crushed',
  'melted',
  'softened',
  'cubed',
  'peeled',
  'halved',
  'quartered',
  'trimmed',
  'beaten',
  'lightly',
  'sifted',
  'firmly',
  'loosely',
  'cold',
  'chilled',
  'room-temperature',
  'room temperature',
  'cooked',
  'uncooked',
  'bone-in',
  'boneless',
  'skin-on',
  'skinless',
  'skin-off',
  'and',
  'or',
];

function leadingWordsRe(words: string[]): RegExp {
  const alternatives = [...words].sort((a, b) => b.length - a.length).join('|');
  return new RegExp(String.raw`^(?:${alternatives})(?=[\s,]|$)[\s,]*`, 'i');
}
const SIZE_WORD_RE = leadingWordsRe(SIZE_WORDS);
const LEADING_WORD_RE = leadingWordsRe([...SIZE_WORDS, ...PREP_WORDS]);

function stripLeading(text: string, re: RegExp): string {
  for (let i = 0; i < 8; i++) {
    const next = text.replace(re, '');
    if (next === text || !next.trim()) break;
    text = next;
  }
  return text;
}

/** Closing words that are about using the food, not buying it, or offer another. */
const TRAILING_RE =
  /\s*(?:\bto (?:taste|finish|serve)\b|\bfor\s+\w|\bas needed\b|\bplus\b|\bor more\b|\bif needed\b|\boptional\b|\bsuch as\b|\bof choice\b|\bat room temperature\b|\bor\s+(?:about\s+)?\d).*$/i;

/** Unit words that come after the food as often as before it ("2 garlic cloves"). */
const TRAILING_UNITS = new Set(['clove', 'cloves', 'stalk', 'stalks', 'sprig', 'sprigs']);

const WATER_RE =
  /^(?:(?:cold|warm|hot|boiling|lukewarm|ice|iced|tap|filtered|room-temperature|tepid)\s+)*water$/;

/** One word in the singular, for comparing foods only (never shown). */
function singular(word: string): string {
  if (word.length <= 3) return word;
  if (/(?:ss|us|is)$/.test(word)) return word;
  if (/ies$/.test(word)) return word.slice(0, -3) + 'y';
  if (/(?:oes|ches|shes|xes|sses|zes)$/.test(word)) return word.slice(0, -2);
  if (/s$/.test(word)) return word.slice(0, -1);
  return word;
}

/** A text's words as written: lower-cased, without accents or punctuation. */
export function plainWords(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

/** A food's words, lower-cased, without punctuation, each in the singular. */
export function foodWords(food: string): string[] {
  return plainWords(food).map(singular);
}

function pluralize(food: string): string {
  const m = /^(.*?)(\w+)$/.exec(food);
  if (!m) return food;
  const head = m[1] ?? '';
  const word = m[2] ?? '';
  const lower = word.toLowerCase();
  if (/s$/.test(lower)) return food;
  let plural: string;
  if (/(?:ch|sh|x|z)$/.test(lower) || /^(?:tomato|potato)$/.test(lower)) plural = `${word}es`;
  else if (/[^aeiou]y$/.test(lower)) plural = `${word.slice(0, -1)}ies`;
  else plural = `${word}s`;
  return head + plural;
}

// ---------------------------------------------------------------------------
// Reading one line

export interface ReadIngredient {
  /** The number, the larger of a range; null when the line has none. */
  amount: number | null;
  unit: Unit | null;
  /** A size that belongs to a counted unit ("14-ounce"), never multiplied. */
  size: string | null;
  /** The food as written, without amount, unit, size or preparation words. */
  food: string;
}

function readAmount(text: string): { amount: number; rest: string } | null {
  const am = AMOUNT_RE.exec(text);
  if (am) {
    const amount = Math.max(parseNumber(am[1] ?? ''), am[2] ? parseNumber(am[2]) : 0);
    return { amount, rest: text.slice(am[0].length) };
  }
  for (const [re, amount] of WORD_NUMBERS) {
    const m = re.exec(text);
    if (m) return { amount, rest: text.slice(m[0].length) };
  }
  return null;
}

/**
 * Reads an ingredient line into amount, unit and food (design section 5,
 * Grocery list). Returns null for a line that is not something to buy: a
 * heading ("For the crust:"), the bracketed end of the line before, or water.
 * A line it cannot make sense of keeps its whole text as the food.
 */
export function readIngredient(
  line: string,
  /** `water: true` reads water like any food: it is not bought, but it is cooked with. */
  { water = false }: { water?: boolean } = {},
): ReadIngredient | null {
  let text = line
    .replace(/[¼½¾⅓⅔⅛⅜⅝⅞⅕⅖⅗⅘⅙⅚]/g, (g) => ` ${GLYPHS[g]}`)
    .replace(/⁄/g, '/')
    .replace(/\s+/g, ' ')
    .replace(/^[-•*–]\s*/, '')
    .trim();
  if (!text || text.endsWith(':') || text.startsWith('(')) return null;

  text = stripLeading(text, BEFORE_AMOUNT_RE);

  let amount: number | null = null;
  const read = readAmount(text);
  if (read) {
    amount = read.amount;
    text = read.rest.replace(/^of\s+(?:one|an?)\s+/i, '');
  } else {
    const a = /^an?\s+/i.exec(text);
    if (a && readUnit(stripLeading(text.slice(a[0].length), SIZE_WORD_RE))) {
      amount = 1;
      text = text.slice(a[0].length);
    }
  }

  // "2 medium cloves garlic", "1 packed cup brown sugar": size words before a unit.
  const unsized = stripLeading(text, SIZE_WORD_RE);
  if (readUnit(unsized) || SIZE_RE.test(unsized)) text = unsized;

  let size: string | null = null;
  let unit: Unit | null = null;
  const sm = SIZE_RE.exec(text);
  if (sm) {
    const afterSize = text.slice(sm[0].length);
    const u = readUnit(afterSize);
    if (u?.unit.kind === 'count') {
      size = asSize(sm[1] ?? sm[2] ?? '');
      unit = u.unit;
      text = u.rest;
    } else {
      // A note in brackets ("(330 grams)"), or a size that describes the food
      // ("one 8-ounce onion"): dropped.
      text = afterSize;
    }
  }
  if (!unit) {
    const u = readUnit(text);
    // Without a number, only a counted unit is read ("Handful fresh basil").
    if (u && (amount != null || u.unit.kind === 'count')) {
      unit = u.unit;
      text = u.rest;
      if (amount == null) amount = 1;
    }
  }

  if (unit) {
    text = text.replace(/^\((?:e?s)\)\s*/i, '');
    // What follows the unit: a size or note in brackets, the same amount in
    // other units ("½ cup/120 ml"), or more of it ("¼ cup plus 2 tablespoons").
    for (let i = 0; i < 4; i++) {
      const bracket = /^\(([^)]*)\)\s*/.exec(text);
      if (bracket) {
        if (unit.kind === 'count' && !size) size = asSize(bracket[1] ?? '');
        text = text.slice(bracket[0].length);
        continue;
      }
      const slash = /^\/\s*(?:about\s+)?/.exec(text);
      if (slash) {
        const other = readAmount(text.slice(slash[0].length));
        const otherUnit = other && readUnit(other.rest);
        if (otherUnit) {
          text = otherUnit.rest;
          continue;
        }
        break;
      }
      const plus = /^plus\s+/i.exec(text);
      if (plus && unit.kind === 'measure' && amount != null) {
        const more = readAmount(text.slice(plus[0].length));
        const moreUnit = more && readUnit(more.rest);
        if (more && moreUnit?.unit.kind === 'measure' && moreUnit.unit.measure === unit.measure) {
          amount += (more.amount * moreUnit.unit.factor) / unit.factor;
          text = moreUnit.rest;
          continue;
        }
        // More in another measure ("410 grams/about 1¾ cups plus 1½ teaspoons"): dropped.
        if (moreUnit) {
          text = moreUnit.rest;
          continue;
        }
      }
      break;
    }
  }
  if (unit?.kind === 'count' && unit.unmeasured) {
    amount = null;
    unit = null;
  }

  text = text.replace(/^of\s+/i, '');
  // Notes in brackets go, and so does a bracket the line cuts short.
  let food = text.replace(/\([^)]*\)/g, ' ').replace(/\(.*$/, '');
  const container = unit?.kind === 'count' && unit.container;
  // "boneless, skinless chicken thighs": descriptions can run past a comma.
  food = stripLeading(food.trim(), container ? SIZE_WORD_RE : LEADING_WORD_RE);
  food = (food.split(/[,;]/)[0] ?? '').replace(TRAILING_RE, '');
  food = food.replace(/\s+/g, ' ').trim();
  food = stripLeading(food, container ? SIZE_WORD_RE : LEADING_WORD_RE);
  food = food
    .replace(/\s+/g, ' ')
    .replace(/[\s.;:*]+$/, '')
    .trim();

  if (!unit) {
    const m = /^(.+?)\s+(\w+)$/.exec(food);
    const [before, last] = [m?.[1] ?? '', m?.[2] ?? ''];
    if (TRAILING_UNITS.has(last.toLowerCase()) && !/^(?:whole|ground)$/i.test(before)) {
      const u = readUnit(last);
      if (u) {
        unit = u.unit;
        food = before;
      }
    }
  }
  // A stick of butter is 8 tablespoons, so it adds up with butter measured by the spoon.
  if (unit?.kind === 'count' && unit.key === 'stick' && /\bbutter\b/i.test(food)) {
    unit = { kind: 'measure', measure: 'us-volume', factor: 24 };
  }

  if (!food) food = line.trim();
  if (!water && WATER_RE.test(foodWords(food).join(' '))) return null;
  return { amount, unit, size, food };
}

// ---------------------------------------------------------------------------
// Shop sections

export const SHOP_SECTIONS = [
  { key: 'produce', title: 'Produce' },
  { key: 'meat', title: 'Meat and seafood' },
  { key: 'dairy', title: 'Dairy and eggs' },
  { key: 'bakery', title: 'Bakery' },
  { key: 'pantry', title: 'Pantry' },
  { key: 'spices', title: 'Spices and seasonings' },
  { key: 'frozen', title: 'Frozen' },
  { key: 'drinks', title: 'Drinks' },
  { key: 'other', title: 'Other' },
] as const;
export type ShopSection = (typeof SHOP_SECTIONS)[number]['key'];

export function isShopSection(value: unknown): value is ShopSection {
  return SHOP_SECTIONS.some((s) => s.key === value);
}

const HERBS = new Set([
  'basil',
  'parsley',
  'cilantro',
  'mint',
  'dill',
  'thyme',
  'rosemary',
  'sage',
  'tarragon',
  'chive',
  'chervil',
  'lemongrass',
  'coriander',
  'oregano',
  'marjoram',
]);

/** Foods by section, written in the singular. Longer phrases win (see `shopSection`). */
const SECTION_WORDS: Record<Exclude<ShopSection, 'other'>, string> = {
  produce: `onion red-onion shallot garlic ginger scallion green-onion spring-onion leek potato
    sweet-potato yam carrot celery celeriac tomato cherry-tomato grape-tomato tomatillo lettuce
    romaine spinach kale arugula rocket cabbage broccoli broccolini cauliflower zucchini courgette
    squash butternut pumpkin cucumber bell-pepper red-bell-pepper green-bell-pepper jalapeno
    serrano poblano habanero chile chili fresno corn pea snap-pea snow-pea green-bean haricot
    mushroom shiitake cremini portobello eggplant aubergine avocado lemon lime orange clementine
    grapefruit apple banana berry strawberry blueberry raspberry blackberry cranberry grape pear
    peach nectarine plum apricot cherry mango pineapple papaya melon watermelon cantaloupe kiwi
    fig pomegranate rhubarb beet beetroot radish turnip parsnip rutabaga fennel asparagus
    artichoke bok-choy chard collard green salad microgreen watercress endive radicchio frisee
    okra sprout brussels-sprout bean-sprout jicama plantain herb lemon-juice lime-juice
    lemon-zest lime-zest orange-zest kohlrabi daikon edamame porcini orange-juice basil parsley cilantro coriander
    mint dill thyme rosemary sage tarragon chive chervil oregano marjoram`,
  meat: `chicken chicken-breast chicken-thigh thigh drumstick wing beef steak ground-beef mince
    brisket chuck sirloin ribeye short-rib pork pork-chop pork-shoulder pork-belly tenderloin
    bacon pancetta prosciutto guanciale ham sausage chorizo kielbasa salami pepperoni lamb
    turkey duck veal venison meatball hot-dog fish salmon cod halibut tilapia trout snapper
    haddock sea-bass bass swordfish mahi shrimp prawn scallop clam mussel oyster crab lobster
    squid calamari octopus`,
  dairy: `egg egg-yolk egg-white milk whole-milk butter unsalted-butter salted-butter cream
    heavy-cream whipping-cream double-cream single-cream sour-cream cream-cheese cheese parmesan
    parmigiano parmigiano-reggiano pecorino romano cheddar mozzarella burrata ricotta feta
    goat-cheese chevre gruyere emmental brie camembert mascarpone yogurt yoghurt greek-yogurt
    creme-fraiche buttermilk half-and-half cottage-cheese monterey-jack jack provolone
    swiss-cheese paneer halloumi gouda fontina manchego queso cotija blue-cheese gorgonzola
    stilton kefir`,
  bakery: `bread baguette roll bun hamburger-bun burger-bun hot-dog-bun tortilla flour-tortilla
    corn-tortilla pita naan brioche sourdough ciabatta focaccia croissant english-muffin bagel
    flatbread lavash challah rye-bread sandwich-bread pizza-dough`,
  pantry: `flour all-purpose-flour bread-flour cake-flour sugar brown-sugar powdered-sugar
    confectioners-sugar caster-sugar granulated-sugar baking-powder baking-soda bicarbonate yeast
    cornstarch cornflour vanilla vanilla-extract extract almond-extract chocolate chocolate-chip
    cocoa cocoa-powder honey maple-syrup syrup corn-syrup molasses treacle agave oil olive-oil
    vegetable-oil canola-oil sesame-oil coconut-oil peanut-oil sunflower-oil vinegar
    soy-sauce tamari sauce fish-sauce hot-sauce oyster-sauce hoisin worcestershire
    worcestershire-sauce mustard dijon ketchup mayonnaise mayo rice arborio basmati jasmine
    pasta spaghetti linguine fettuccine penne rigatoni macaroni orzo lasagna noodle ramen
    udon soba couscous quinoa oat oatmeal barley farro bulgur polenta cornmeal grit semolina
    lentil bean black-bean kidney-bean pinto-bean cannellini chickpea garbanzo white-bean
    butter-bean stock broth bouillon bouillon-cube tomato-paste tomato-sauce passata
    crushed-tomato canned-tomato tomato-puree nut almond walnut pecan peanut cashew pistachio
    pine-nut hazelnut macadamia seed sesame-seed sunflower-seed pumpkin-seed chia-seed flaxseed
    raisin currant date prune dried-fruit coconut shredded-coconut coconut-milk coconut-cream
    panko breadcrumb bread-crumb crumb cracker graham-cracker cookie tahini peanut-butter
    almond-butter jam jelly preserve marmalade olive caper pickle cornichon salsa curry-paste
    miso gochujang sriracha harissa pesto chip tortilla-chip cereal gelatin evaporated-milk
    condensed-milk sweetened-condensed-milk mirin rice-wine shaoxing anchovy tuna sardine
    water-chestnut bamboo-shoot nori seaweed wonton-wrapper dumpling-wrapper rice-paper
    marshmallow sprinkle food-coloring cream-of-tartar starch tapioca puree pumpkin-puree gnocchi
    tortellini ravioli chipotle-in-adobo`,
  spices: `salt kosher-salt sea-salt flaky-salt pepper black-pepper white-pepper peppercorn
    ground-pepper red-pepper-flake chili-flake pepper-flake cumin cumin-seed coriander-seed
    ground-coriander fennel-seed mustard-seed caraway caraway-seed celery-seed paprika
    smoked-paprika cinnamon nutmeg clove ground-clove allspice cardamom cayenne
    chili-powder chile-powder curry-powder garam-masala turmeric ground-ginger garlic-powder
    onion-powder powder sumac zaatar five-spice star-anise anise saffron bay-leaf bay
    seasoning italian-seasoning spice msg old-bay herbes-de-provence dried-oregano
    dried-thyme dried-basil fenugreek ancho-chile-powder chipotle-powder
    dried-chile rubbed-sage`,
  frozen: `ice-cream puff-pastry phyllo filo frozen-pea sorbet`,
  drinks: `wine white-wine red-wine dry-white-wine beer stout ale lager sake vermouth brandy
    cognac rum vodka gin whiskey whisky bourbon tequila mezcal champagne prosecco port sherry
    cider juice apple-juice soda club-soda sparkling-water seltzer tonic
    ginger-beer ginger-ale coffee espresso tea kombucha`,
};

const SECTION_OF_PHRASE = (() => {
  const map = new Map<string, ShopSection>();
  for (const [section, words] of Object.entries(SECTION_WORDS)) {
    for (const w of words.split(/\s+/).filter(Boolean)) {
      map.set(foodWords(w.replace(/-/g, ' ')).join(' '), section as ShopSection);
    }
  }
  return map;
})();

/**
 * The section of the shop a food is in (design section 5, Shop sections):
 * the phrase of its words that the word list knows, preferring phrases that
 * end later in the food and then longer ones ("red wine vinegar" is vinegar).
 */
export function shopSection(food: string, unit: Unit | null = null): ShopSection {
  const words = foodWords(food.replace(/-/g, ' '));
  if (words.includes('frozen')) return 'frozen';
  // The food's main word usually comes last: try phrases ending at the last
  // word first, longest first, then those ending one word earlier, and so on.
  let found: { section: ShopSection; phrase: string } | null = null;
  outer: for (let end = words.length; end >= 1; end--) {
    for (let start = Math.max(0, end - 4); start < end; start++) {
      const phrase = words.slice(start, end).join(' ');
      const section = SECTION_OF_PHRASE.get(phrase);
      if (section) {
        found = { section, phrase };
        break outer;
      }
    }
  }
  let section = found?.section ?? 'other';
  if (words.includes('dried') && section === 'produce') {
    section = found && HERBS.has(found.phrase) ? 'spices' : 'pantry';
  }
  if (unit?.kind === 'count' && (unit.key === 'can' || unit.key === 'jar')) section = 'pantry';
  return section;
}

// ---------------------------------------------------------------------------
// The list

export interface GroceryDishInput {
  cookId: string;
  dishId: string;
  dishName: string;
  /** One of MULTIPLIERS; 0 leaves the dish off. */
  multiplier: number;
  ingredients: string[];
}

export interface GroceryDishRef {
  dishId: string;
  name: string;
  /** How much of the food this dish needs, after its multiplier ("2 tbsp"), or null for none. */
  amount: string | null;
}

export interface GroceryLine {
  /** Stable for the same food (and container), whatever the amounts. */
  key: string;
  /** Changes when the amount does: what a tick is kept against (design 6.11). */
  tickKey: string;
  section: ShopSection;
  /** The section the word list chose, before any the household dragged it to. */
  listedSection: ShopSection;
  /** The amount, or amounts joined by " + ", or null for none ("3", "⅝ cup", "1 lb + 2"). */
  amount: string | null;
  /** The food as shown, plural where the amount needs it. */
  food: string;
  /** "3 onions", "⅝ cup butter", "Kosher salt", "Onions: none needed". */
  text: string;
  /**
   * Negative items added by hand leave nothing to buy (design section 5,
   * Negative amounts): shown as done, not counted, not tickable.
   */
  covered: boolean;
  /** The dishes that use it, in the order given, each once. */
  dishes: GroceryDishRef[];
  /** The ids of the items added by hand on this line, in the order given. */
  added: string[];
  /** How much of it was added by hand, with a sign when negative ("2 lb", "−1"), or null for none. */
  addedAmount: string | null;
}

/** Something to buy that is in no recipe, typed onto the list (design section 5). */
export interface AddedItem {
  id: string;
  text: string;
}

export interface GrocerySection {
  key: ShopSection;
  title: string;
  lines: GroceryLine[];
}

interface Part {
  /** 'us-volume' etc., or 'count:<unit key>|<size>' for a counted unit or none. */
  measure: string;
  total: number;
  unit: Unit | null;
  size: string | null;
}

interface Group {
  key: string;
  section: ShopSection;
  foods: string[];
  /** Foods as written after a bare count of more than one ("2 onions"): already plural. */
  manyFoods: string[];
  /** Foods as written after a bare count of one or less ("1 large onion"): already singular. */
  oneFoods: string[];
  /** Whether an item added by hand takes something away (design section 5). */
  hasNegative: boolean;
  parts: Part[];
  dishes: { dishId: string; name: string; parts: Part[] }[];
  added: string[];
  addedParts: Part[];
}

function measureKey(unit: Unit | null, size: string | null): string {
  if (unit?.kind === 'measure') return unit.measure;
  return `count:${unit?.key ?? ''}|${(size ?? '').toLowerCase()}`;
}

function formatMeasure(measure: Measure, total: number): string {
  switch (measure) {
    case 'us-volume':
      if (total >= 12 - 1e-9) return withUnit(total / 48, 'cup', 'cups');
      if (total >= 3 - 1e-9) return `${formatQuantity(total / 3)} tbsp`;
      return `${formatQuantity(total)} tsp`;
    case 'us-weight':
      if (total >= 16 - 1e-9) return `${formatQuantity(total / 16)} lb`;
      return `${formatQuantity(total)} oz`;
    case 'metric-volume':
      return total >= 1000 ? `${round1(total / 1000)} l` : `${Math.max(1, Math.round(total))} ml`;
    case 'metric-weight':
      return total >= 1000 ? `${round1(total / 1000)} kg` : `${Math.max(1, Math.round(total))} g`;
  }
}

function round1(n: number): string {
  return String(Math.round(n * 10) / 10);
}

function withUnit(value: number, singular: string, plural: string): string {
  const q = formatQuantity(value);
  return `${q} ${value > 1 + 1e-9 && q !== '1' ? plural : singular}`;
}

function formatPart(part: Part): { text: string; many: boolean } {
  if (part.unit?.kind === 'measure') {
    return { text: formatMeasure(part.unit.measure, part.total), many: false };
  }
  const q = formatQuantity(part.total);
  const many = part.total > 1 + 1e-9 && q !== '1';
  if (!part.unit) return { text: q, many };
  const unit = many ? part.unit.plural : part.unit.singular;
  return { text: [q, part.size, unit].filter(Boolean).join(' '), many: false };
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * The grocery list for the given dishes (design section 5, Grocery list):
 * like foods on one line with their amounts added up where the units allow,
 * in the shop's sections, alphabetical within each. Empty sections are left out.
 */
export function groceryList(
  dishes: GroceryDishInput[],
  addedItems: AddedItem[] = [],
  /** Sections a food was dragged to (design 6.11), by `GroceryLine.key`. */
  movedTo: Record<string, ShopSection> = {},
): GrocerySection[] {
  const groups = new Map<string, Group>();

  /** Adds `read`'s amount, times `multiplier`, to `parts`. */
  function addTo(parts: Part[], read: ReadIngredient, multiplier: number) {
    if (read.amount == null) return;
    const measure = measureKey(read.unit, read.size);
    const factor = read.unit?.kind === 'measure' ? read.unit.factor : 1;
    const amount = read.amount * factor * multiplier;
    const part = parts.find((p) => p.measure === measure);
    if (part) part.total += amount;
    else {
      const unit = read.unit?.kind === 'measure' ? baseUnit(read.unit.measure) : read.unit;
      parts.push({ measure, total: amount, unit, size: read.size });
    }
  }

  function add(read: ReadIngredient, multiplier: number): Group {
    const container = read.unit?.kind === 'count' && read.unit.container;
    const foodKey = foodWords(read.food).join(' ') || read.food.toLowerCase();
    const key = container ? `${foodKey}|${measureKey(read.unit, read.size)}` : foodKey;
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        section: shopSection(read.food, read.unit),
        foods: [],
        manyFoods: [],
        oneFoods: [],
        hasNegative: false,
        parts: [],
        dishes: [],
        added: [],
        addedParts: [],
      };
      groups.set(key, group);
    }
    group.foods.push(read.food);
    if (read.amount != null && !read.unit) {
      (read.amount > 1 ? group.manyFoods : group.oneFoods).push(read.food);
    }
    addTo(group.parts, read, multiplier);
    return group;
  }

  for (const dish of dishes) {
    if (dish.multiplier <= 0) continue;
    for (const line of dish.ingredients) {
      const read = readIngredient(line);
      if (!read) continue;
      const group = add(read, dish.multiplier);
      let source = group.dishes.find((d) => d.dishId === dish.dishId);
      if (!source) {
        source = { dishId: dish.dishId, name: dish.dishName, parts: [] };
        group.dishes.push(source);
      }
      addTo(source.parts, read, dish.multiplier);
    }
  }
  // Items added by hand: never multiplied, and nothing typed is left out. A
  // minus sign before the number takes the amount away (design section 5).
  for (const item of addedItems) {
    const typed = item.text.trim();
    if (!typed) continue;
    const minus = NEGATIVE_RE.exec(typed);
    const text = minus ? typed.slice(minus[0].length) : typed;
    const sign = minus ? -1 : 1;
    const read = readIngredient(text) ?? { amount: null, unit: null, size: null, food: text };
    const group = add(read, sign);
    group.added.push(item.id);
    if (minus) group.hasNegative = true;
    addTo(group.addedParts, read, sign);
  }

  const lines: GroceryLine[] = [...groups.values()].map((g) => {
    // A measure taken down to nothing or less has nothing to buy.
    const left = g.parts.filter((p) => p.total > 1e-9);
    const covered = left.length === 0 && g.hasNegative;
    const lastPart = left[left.length - 1];
    const last = lastPart && formatPart(lastPart);
    const amount = formatAmount(left);
    // A bare count wants the plural for more than one ("3 onions") and the
    // singular for one or less ("1 onion", even when a recipe said "2 onions").
    const first = g.foods[0] ?? '';
    const plural = g.manyFoods[0] ?? pluralize(first);
    const bareCount = g.parts.some((p) => !p.unit);
    const food = covered
      ? bareCount
        ? plural
        : first
      : last?.many
        ? plural
        : lastPart && !lastPart.unit
          ? (g.oneFoods[0] ?? singularize(first))
          : first;
    return {
      key: g.key,
      tickKey: `${g.key}|${covered ? 'covered' : (amount ?? '')}`,
      section: movedTo[g.key] ?? g.section,
      listedSection: g.section,
      amount,
      food,
      text: covered
        ? `${capitalize(food)}: none needed`
        : amount
          ? `${amount} ${food}`
          : capitalize(food),
      covered,
      dishes: g.dishes.map((d) => ({
        dishId: d.dishId,
        name: d.name,
        amount: formatAmount(d.parts),
      })),
      added: g.added,
      addedAmount: formatSigned(g.addedParts),
    };
  });

  return SHOP_SECTIONS.map(({ key, title }) => ({
    key,
    title,
    lines: lines
      .filter((l) => l.section === key)
      .sort((a, b) => a.food.toLowerCase().localeCompare(b.food.toLowerCase())),
  })).filter((s) => s.lines.length > 0);
}

/** A minus sign before a number, on an item added by hand: "-1 onion", "− 2 cups milk". */
const NEGATIVE_RE = /^[-−–]\s*(?=[\d¼½¾⅓⅔⅛⅜⅝⅞⅕⅖⅗⅘⅙⅚])/;

/** Amounts that may be negative: "2", "−1", "1 cup + −250 ml"; none for nothing. */
function formatSigned(parts: Part[]): string | null {
  const texts = parts
    .filter((p) => Math.abs(p.total) > 1e-9)
    .map((p) =>
      p.total < 0 ? `−${formatPart({ ...p, total: -p.total }).text}` : formatPart(p).text,
    );
  return texts.length ? texts.join(' + ') : null;
}

/** The last word in the singular, for showing ("onions" to "onion"). */
function singularize(food: string): string {
  const m = /^(.*?)(\w+)$/.exec(food);
  if (!m) return food;
  const head = m[1] ?? '';
  const word = m[2] ?? '';
  if (word.length <= 3 || /(?:ss|us|is)$/i.test(word)) return food;
  if (/ies$/i.test(word)) return `${head}${word.slice(0, -3)}y`;
  if (/(?:oes|ches|shes|xes|sses|zes)$/i.test(word)) return `${head}${word.slice(0, -2)}`;
  if (/s$/i.test(word)) return `${head}${word.slice(0, -1)}`;
  return food;
}

/** Amounts as one: "⅝ cup", "1 lb + 2", or null for none. */
function formatAmount(parts: Part[]): string | null {
  return parts.length ? parts.map((p) => formatPart(p).text).join(' + ') : null;
}

/**
 * Under a line (design 6.11): its dishes with how much each needs, then what
 * was added by hand. "Black bean soup (1) · Hamburgers (1) · Added (2)".
 */
export function lineSources(line: GroceryLine): string {
  const named = (name: string, amount: string | null) => (amount ? `${name} (${amount})` : name);
  return [
    ...line.dishes.map((d) => named(d.name, d.amount)),
    ...(line.added.length ? [named('Added', line.addedAmount)] : []),
  ].join(' · ');
}

function baseUnit(measure: Measure): MeasureUnit {
  return { kind: 'measure', measure, factor: 1 };
}
