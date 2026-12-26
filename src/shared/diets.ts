/**
 * Diets (design section 5, Tags, Diet): the starter tags of the Diet group the
 * app gives a dish when it is added. A diet tag is a promise about what is not
 * in the dish, and a wrong one tells someone a dish is safe for them when it
 * is not, so these rules give nothing when in doubt:
 *
 * - only from an ingredient list of three lines or more, never from the name;
 * - a line rules a diet out when anything it names could be what the diet
 *   leaves out ("chicken or vegetable broth" rules out Vegetarian);
 * - Gluten-free is ruled out by anything whose gluten depends on the brand too
 *   (a soy sauce, a stock, oats, a sausage), since the list does not say which.
 *
 * What the recipe's own page says it suits (`suitableForDiet`) counts as well.
 *
 * The fake Api and the server both use these, so they cannot disagree.
 */
import { readIngredient } from './groceries';
import type { Recipe } from './types';

/** The Diet group's starter tags, by key, in the order they are shown. */
export const DIET_KEYS = [
  'vegan',
  'vegetarian',
  'pescatarian',
  'dairy-free',
  'gluten-free',
] as const;
export type DietKey = (typeof DIET_KEYS)[number];

/**
 * A stricter diet answers for a looser one when dishes are looked for: a vegan
 * dish is found by Vegetarian, Pescatarian and Dairy-free too.
 */
export const DIET_ANSWERS_FOR: Readonly<Record<string, readonly DietKey[]>> = {
  vegan: ['vegetarian', 'pescatarian', 'dairy-free'],
  vegetarian: ['pescatarian'],
};

/** Does a dish with the tag `has` answer for the diet `wanted`? */
export function answersFor(has: string | null, wanted: string | null): boolean {
  if (has === null || wanted === null) return false;
  return has === wanted || (DIET_ANSWERS_FOR[has]?.includes(wanted as DietKey) ?? false);
}

/** An ingredient list shorter than this says too little to judge by. */
export const DIET_MIN_LINES = 3;

const w = (...words: string[]) => new RegExp(`\\b(?:${words.join('|')})\\b`, 'i');
const strip = (...words: string[]) => new RegExp(`\\b(?:${words.join('|')})\\b`, 'gi');

// What a line may say that sounds like an animal product and is not one.
const SUBSTITUTE = '(?:vegan|plant-based|vegetable|veggie|vegetarian|meatless|mushroom|soy)';
const NOT_MEAT = strip(
  `${SUBSTITUTE} (?:[a-z-]+ ){0,2}(?:stock|broth|bouillon|sausages?|burgers?|bacon|mince|ground|crumbles?|chicken|meatballs?|chorizo|gelatin)`,
  'soyrizo',
  'ribs? (?:of )?celery|celery ribs?|stalks? (?:of )?celery',
  '(?:chicken|hen) of the woods',
  'coconut meat',
  'beefsteak tomato(?:es)?',
);
const NOT_FISH = strip(
  'oyster mushrooms?',
  'crab ?apples?',
  `${SUBSTITUTE} (?:fish|oyster|worcestershire) sauce`,
  `${SUBSTITUTE} worcestershire`,
);
const NOT_DAIRY = strip(
  '(?:coconut|almond|oat|soy|rice|cashew|nut|hemp|pea|macadamia|non-dairy|nondairy|dairy-free|vegan|plant-based) (?:milk|cream cheese|sour cream|cream|butter|yogurt|yoghurt|cheese|creamer|mozzarella|parmesan|chocolate)',
  '(?:peanut|almond|cashew|cocoa|apple|sunflower|sunflower seed|seed|nut|pumpkin|hazelnut|pecan) butter',
  'butter (?:beans?|lettuce)',
  'cream of (?:tartar|coconut)',
  'coconut cream',
);
const NOT_EGG = strip('vegan (?:mayonnaise|mayo|aioli|egg)', 'egg ?plants?', 'egg replacer');

const MEAT = w(
  'chicken|turkey|beef|pork|lamb|mutton|bacon|ham|sausages?|prosciutto|pancetta|chorizo|veal|duck|goose',
  'steaks?|ground (?:meat|chuck|round|sirloin)|chuck|sirloin|meatballs?|meatloaf mix|ribs?|brisket',
  'salami|pepperoni|guanciale|mortadella|nduja|pastrami|andouille|kielbasa|bratwurst|hot dogs?|spam',
  'lard|lardons?|suet|tallow|drippings?|schmaltz|gelatine?|marshmallows?|jell-?o|bone marrow',
  'mince|oxtail|venison|bison|rabbit|quail|pheasant|liver|foie gras|tripe|meat',
  'thighs?|drumsticks?|wings?|tenderloins?|cutlets?',
  // A stock that does not say what it is made of is taken for meat.
  'stock|broth|bouillon|gravy|demi-glace',
);
/** Fish and seafood for certain, and the sauces made of them. */
const FISH = w(
  'fish|salmon|tuna|cod|halibut|tilapia|trout|sea bass|striped bass|branzino|snapper|sardines?',
  'anchov(?:y|ies)|shrimps?|prawns?|scallops?|crab|crabmeat|mussels?|clams?|lobsters?|calamari|squid',
  'oysters?|mackerel|haddock|pollock|swordfish|mahi|octopus|crawfish|crayfish|catfish|flounder|herring',
  'eel|lox|seafood|caviar|roe|surimi|fish sauce|oyster sauce|worcestershire|dashi|bonito|shrimp paste',
  'clam juice|nam pla',
);
/** What often has fish or meat in it without saying so: enough to rule out Vegetarian. */
const MAYBE_ANIMAL = w(
  'kimchi|curry paste|caesar dressing|furikake|xo sauce|refried beans|pie crust',
);
const DAIRY = w(
  'milk|butter|cream|cheese|parmesan|parmigiano|mozzarella|cheddar|feta|ricotta|yogurt|yoghurt|ghee',
  'whey|buttermilk|creme fraiche|crème fraîche|half-and-half|half and half|mascarpone|gruy[eè]re',
  'pecorino|gouda|brie|paneer|halloumi|cotija|queso|custard|kefir|labneh|burrata|provolone',
  'monterey jack|romano|asiago|fontina|gorgonzola|comt[eé]|manchego|emmental|crema|curds?|casein',
  // Made with dairy more often than not.
  'chocolate|caramel|dulce de leche|nutella|pesto|ranch|alfredo|b[eé]chamel|frosting|pudding',
  'ice cream|puff pastry|pie crust|croissants?|brioche|naan|biscuits?|cake mix',
);
const EGG = w(
  'eggs?|yolks?|egg whites?|mayonnaise|mayo|aioli|meringues?|hollandaise|custard',
  // Made with egg more often than not.
  'egg noodles|fresh pasta|ravioli|tortellini|gnocchi|brioche|challah|cake mix',
);
const HONEY = w('honey');

// What a line may say that sounds like gluten and is not.
const NOT_GLUTEN = strip(
  // "gluten-free tamari", "certified gluten-free rolled oats": the words it is said of.
  'gluten[- ]free(?: (?!or\\b|and\\b)[a-z-]+){1,3}',
  '(?:almond|rice|brown rice|white rice|sweet rice|glutinous rice|coconut|chickpea|gram|corn|tapioca|potato|cassava|buckwheat|sorghum|millet|teff|quinoa|arrowroot|chestnut|hazelnut|nut|soy|masa) flour',
  'rice (?:noodles?|vermicelli|sticks?|pasta|cakes?|crackers?|paper(?: wrappers?| rolls?)?)',
  '(?:glass|cellophane|mung bean|bean thread|kelp|shirataki|konjac|sweet potato|zucchini|squash) noodles?',
  'corn tortillas?(?: chips)?',
  'ginger ale',
);
/** Wheat, barley and rye, and what is made of them. */
const GLUTEN = w(
  'gluten|wheat|flour|barley|rye|spelt|farro|kamut|einkorn|freekeh|triticale|durum|semolina|bulgh?ur',
  'couscous|seitan|malt(?:ed)?|beer|ale|lager|stout|brewer.s yeast',
  'bread|breads|breadcrumbs?|bread crumbs|crumbs|panko|croutons?|stuffing|breading|toasts?',
  'cornbread|shortbread|gingerbread|flatbreads?|baguettes?|ciabatta|brioche|challah|sourdough|focaccia',
  'bagels?|buns?|rolls?|english muffins?|crumpets?|pitt?as?|naan|roti|chapati|paratha|lavash|tortillas?|wraps?',
  'pasta|spaghetti|noodles?|macaroni|orzo|penne|lasagn[ae]|linguine|fettuccine|rigatoni|ziti|fusilli',
  'farfalle|bucatini|tagliatelle|pappardelle|cannelloni|vermicelli|shells|tortellini|ravioli|gnocchi',
  'udon|ramen|soba|wontons?|wrappers?|dumplings?|gyoza|potstickers?|tempura',
  'pastry|phyllo|filo|dough|crusts?|crackers?|graham|pretzels?|matzoh?|matzah',
  'cookies?|biscuits?|cakes?|cupcakes?|muffins?|brownies?|waffles?|pancakes?|crepes?|croissants?|scones?',
  'doughnuts?|donuts?|ladyfingers|wafers?|oreos?|cake mix|baking mix|pancake mix|bisquick',
  'roux|b[eé]chamel|gravy',
);
/** What has gluten in some brands and not in others: enough to rule out Gluten-free. */
const MAYBE_GLUTEN = w(
  'soy sauce|shoyu|tamari|miso|hoisin|teriyaki|worcestershire|oyster sauce|ponzu|gochujang|doubanjiang',
  'black bean sauce|kecap manis|tonkatsu sauce|eel sauce|stir[- ]fry sauce|bulgogi sauce|marmite|vegemite',
  'barbecue sauce|bbq sauce',
  'stock|broth|bouillon|soup mix|condensed (?:[a-z]+ ){0,3}soup|cream of [a-z]+ soup',
  'seasoning (?:mix|packet|blend)|(?:taco|fajita|ranch|chili) seasoning',
  'oats?|oatmeal|granola|muesli|cereal|corn ?flakes|crisped rice|rice krispies',
  'sausages?|hot dogs?|bratwurst|kielbasa|chorizo|andouille|salami|pepperoni|mortadella|meatballs?',
  'burgers?|patties|nuggets|fish sticks|fish fingers|imitation crab|surimi|crab sticks|soyrizo',
  '(?:veggie|vegetarian|vegan|meatless|plant-based) (?:[a-z-]+ ){0,2}(?:bacon|mince|ground|crumbles?|chicken|beef)',
  'mock (?:duck|chicken|meat)|fried onions|crispy onions|fried shallots|onion rings|french fries|tater tots',
  'licorice|liquorice|asafoetida|hing',
);
/** A meat substitute that says vegetarian, not vegan: it may hold egg or dairy. */
const VEGETARIAN_SUBSTITUTE = /\b(?:veggie|vegetarian|meatless)\b/i;

/** Does anything this line names match, once what only sounds like it is taken out? */
const names = (line: string, words: RegExp, not?: RegExp) =>
  words.test(not ? line.replace(not, ' ') : line);

/** Is this line fish or seafood for certain: whichever of its alternatives is used? */
function surelyFish(line: string): boolean {
  const food = (readIngredient(line)?.food ?? line).replace(NOT_FISH, ' ');
  const alternatives = food.split(/\bor\b|\//i).filter((a) => a.trim() !== '');
  return alternatives.length > 0 && alternatives.every((a) => FISH.test(a));
}

/**
 * The diets an ingredient list fits, by key: the strictest of Vegan,
 * Vegetarian and Pescatarian, Dairy-free beside it unless it is Vegan, and
 * Gluten-free. None for a list too short to judge by.
 */
export function dietKeysFromIngredients(lines: readonly string[]): DietKey[] {
  // Headings ("For the crust:") are not ingredients.
  const foods = lines.filter((line) => readIngredient(line, { water: true }) !== null);
  if (foods.length < DIET_MIN_LINES) return [];
  const any = (test: (line: string) => boolean) => foods.some(test);

  const meat = any((l) => names(l, MEAT, NOT_MEAT));
  const fish = any((l) => names(l, FISH, NOT_FISH));
  const unsure = any((l) => MAYBE_ANIMAL.test(l));
  const dairy = any((l) => names(l, DAIRY, NOT_DAIRY));
  const egg = any((l) => names(l, EGG, NOT_EGG) || VEGETARIAN_SUBSTITUTE.test(l));
  const honey = any((l) => HONEY.test(l));
  const gluten = any((l) => names(l, GLUTEN, NOT_GLUTEN) || names(l, MAYBE_GLUTEN, NOT_GLUTEN));

  const out: DietKey[] = [];
  if (!meat && !fish && !unsure) out.push(!dairy && !egg && !honey ? 'vegan' : 'vegetarian');
  else if (!meat && !unsure && any(surelyFish)) out.push('pescatarian');
  if (!dairy && !out.includes('vegan')) out.push('dairy-free');
  if (!gluten) out.push('gluten-free');
  return out;
}

/** The diets the recipe's own page says it suits (`suitableForDiet`), of those the app has tags for. */
export function statedDietKeys(recipe: Recipe | null | undefined): DietKey[] {
  const value: unknown = recipe?.suitableForDiet;
  const words = (Array.isArray(value) ? value : [value]).filter(
    (v): v is string => typeof v === 'string',
  );
  const says = (re: RegExp) => words.some((word) => re.test(word));
  const out: DietKey[] = [];
  if (says(/vegan/i)) out.push('vegan');
  if (says(/vegetarian/i)) out.push('vegetarian');
  if (says(/gluten[\s-]*free/i)) out.push('gluten-free');
  return out;
}

/**
 * The diet tags the app gives a dish, by key, in the order they are shown:
 * what its page says, and what its ingredient list fits. Of Vegan, Vegetarian
 * and Pescatarian it gets the strictest one.
 */
export function dietKeys(recipe: Recipe | null | undefined): DietKey[] {
  const found = new Set<DietKey>([
    ...statedDietKeys(recipe),
    ...dietKeysFromIngredients(recipe?.recipeIngredient ?? []),
  ]);
  if (found.has('vegan')) {
    found.delete('vegetarian');
    found.delete('pescatarian');
    found.delete('dairy-free');
  } else if (found.has('vegetarian')) {
    found.delete('pescatarian');
  }
  return DIET_KEYS.filter((key) => found.has(key));
}
