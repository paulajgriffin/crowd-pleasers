/**
 * Kinds of food (design section 5, Search by ingredient, Kinds of food): the
 * foods a word typed in search stands for. "Cheese" finds cheddar, "beans"
 * find chickpeas, "squash" finds zucchini; and two names for one food find
 * each other ("scallions", "green onions").
 *
 * A fixed list, written wide: a wrong match costs little, since the result
 * names the real ingredient. It is only for foods that do not say their kind:
 * "kabocha squash" and "goat cheese" have the word and are found without it.
 * One way: "cheddar" does not find every cheese.
 *
 * `pnpm db:food-kinds` shows what the household's own recipes have that the
 * list misses. To add a food, add its word to a kind below, in the singular,
 * with a hyphen between the words of one food ("sea-bass").
 */
import { foodWords, plainWords } from './groceries';

interface KindSpec {
  /** The words typed that mean the kind, exactly as written ("greens" is not "green"). */
  names: string;
  /** Its foods, in the singular. `@fish` takes in another kind's. */
  foods: string;
  /** A food with one of these words is not of the kind ("cherry tomatoes" are not fruit). */
  not?: string;
}

const KINDS: Record<string, KindSpec> = {
  cheese: {
    names: 'cheese cheeses',
    foods: `cheddar parmesan parm parmigiano parmigiano-reggiano reggiano pecorino romano
      grana-padano grana asiago mozzarella burrata ricotta feta chevre gruyere comte emmental
      emmentaler raclette brie camembert mascarpone monterey-jack pepper-jack colby-jack colby
      provolone gouda edam fontina taleggio manchego havarti muenster cotija queso queso-fresco
      oaxaca gorgonzola roquefort stilton paneer halloumi velveeta neufchatel quark boursin
      labneh limburger jarlsberg cheshire wensleydale caciocavallo scamorza kasseri kefalotyri
      mizithra idiazabal mahon reblochon epoisses cambozola dolcelatte`,
  },
  beans: {
    names: 'bean beans legume legumes pulse pulses',
    foods: `chickpea garbanzo lentil dal dhal cannellini borlotti flageolet edamame
      black-eyed-pea split-pea pigeon-pea adzuki azuki mung lima fava pinto soybean gigante
      great-northern`,
  },
  pasta: {
    names: 'pasta pastas',
    foods: `spaghetti spaghettini linguine fettuccine tagliatelle pappardelle bucatini capellini
      angel-hair vermicelli penne rigatoni ziti macaroni fusilli rotini farfalle orecchiette
      conchiglie cavatappi cavatelli gemelli campanelle radiatore ditalini orzo pastina fregola
      lasagna lasagne manicotti cannelloni tortellini tortelloni ravioli agnolotti gnocchi
      mafalde paccheri casarecce strozzapreti trofie stelline acini-di-pepe mezzaluna`,
  },
  noodles: {
    names: 'noodle noodles',
    foods: `ramen udon soba somen lo-mein chow-mein yakisoba spaetzle vermicelli rice-stick`,
  },
  fish: {
    names: 'fish',
    foods: `salmon cod halibut tilapia trout snapper haddock sea-bass bass branzino swordfish
      mahi mahi-mahi tuna sardine anchovy mackerel herring sole flounder catfish pollock grouper
      monkfish perch pike barramundi turbot hake whiting bream dorade arctic-char eel smelt
      kipper lox gravlax escolar wahoo amberjack yellowtail hamachi skate orange-roughy walleye
      carp sturgeon rockfish lingcod sablefish`,
  },
  shellfish: {
    names: 'shellfish',
    foods: `shrimp prawn scallop clam mussel oyster crab lobster crawfish crayfish langoustine
      cockle abalone whelk`,
    not: 'mushroom sauce apple',
  },
  seafood: {
    names: 'seafood',
    foods: '@fish @shellfish squid calamari octopus cuttlefish',
    not: 'mushroom sauce apple',
  },
  poultry: {
    names: 'poultry',
    foods: 'chicken turkey duck goose quail hen pheasant squab guinea-fowl capon',
    not: 'stock broth bouillon wood mushroom',
  },
  meat: {
    names: 'meat meats',
    foods: `@poultry @beef @pork @sausage beef pork lamb veal venison bison goat mutton rabbit
      boar meatball`,
    not: 'stock broth bouillon wood mushroom cheese milk',
  },
  pork: {
    names: 'pork',
    foods: `bacon pancetta prosciutto guanciale ham lardon speck soppressata capicola coppa
      mortadella carnitas chorizo`,
    not: 'stock broth bouillon',
  },
  beef: {
    names: 'beef',
    foods: `brisket chuck sirloin ribeye rib-eye short-rib oxtail tri-tip filet-mignon
      porterhouse t-bone prime-rib pastrami bresaola flank-steak skirt-steak hanger-steak
      strip-steak sirloin-steak rib-steak round-steak cube-steak chuck-steak flat-iron`,
    not: 'stock broth bouillon',
  },
  sausage: {
    names: 'sausage sausages',
    foods: `chorizo kielbasa bratwurst brat andouille merguez salami pepperoni hot-dog
      frankfurter mortadella nduja linguica boudin knockwurst weisswurst longaniza sujuk
      soppressata cervelat chipolata banger saucisson cotechino`,
  },
  nuts: {
    names: 'nut nuts',
    foods: `almond walnut pecan peanut cashew pistachio pinenut hazelnut macadamia chestnut
      filbert marcona`,
    not: 'water',
  },
  herbs: {
    names: 'herb herbs',
    foods: `basil parsley cilantro mint dill thyme rosemary sage tarragon chive chervil oregano
      marjoram shiso epazote sorrel lovage bay-leaf bay-leaves lemon-balm lemongrass culantro
      coriander-leaf coriander-leaves fresh-coriander curry-leaf curry-leaves`,
  },
  spices: {
    names: 'spice spices',
    foods: `cumin paprika cinnamon nutmeg clove allspice cardamom cayenne turmeric sumac zaatar
      saffron star-anise anise fenugreek garam-masala curry-powder chili-powder chile-powder
      five-spice coriander caraway mace peppercorn mustard-seed fennel-seed celery-seed
      ras-el-hanout berbere baharat old-bay nigella asafoetida juniper`,
    not: 'fresh leaf leave garlic',
  },
  greens: {
    names: 'greens',
    foods: `spinach kale chard collard arugula rocket lettuce romaine watercress bok-choy
      pak-choi pak-choy escarole endive frisee radicchio mizuna tatsoi mache dandelion
      broccoli-rabe rapini cavolo-nero lacinato sorrel purslane callaloo little-gem butterhead
      iceberg`,
  },
  lettuce: {
    names: 'lettuce lettuces',
    foods: 'romaine iceberg butterhead bibb little-gem cos',
  },
  onions: {
    names: 'onion onions',
    foods: 'shallot scallion leek cipollini vidalia ramp',
  },
  chiles: {
    names: 'chile chiles chili chilis chilies chilli chillies chillis peppers',
    foods: `chile chili chilli jalapeno serrano poblano habanero fresno anaheim ancho guajillo
      chipotle pasilla arbol cayenne thai-bird birds-eye scotch-bonnet cascabel mulato shishito
      padron aji hatch calabrian pepperoncini pimiento piquillo cubanelle gochugaru`,
  },
  squash: {
    names: 'squash squashes',
    foods: `butternut acorn kabocha delicata zucchini courgette pattypan pumpkin crookneck
      hubbard calabaza chayote cousa tromboncino red-kuri kuri buttercup sweet-dumpling
      honeynut`,
    not: 'seed',
  },
  mushrooms: {
    names: 'mushroom mushrooms',
    foods: `shiitake cremini crimini portobello portabella portabello porcini chanterelle morel
      enoki maitake hen-of-the-woods shimeji king-oyster lions-mane wood-ear cepe girolle`,
  },
  potatoes: {
    names: 'potato potatoes',
    foods: 'yukon-gold yukon russet fingerling maris-piper king-edward red-bliss',
  },
  tomatoes: {
    names: 'tomato tomatoes',
    foods: 'passata roma san-marzano pomodorini datterini',
  },
  citrus: {
    names: 'citrus',
    foods: `lemon lime orange grapefruit clementine tangerine mandarin satsuma yuzu kumquat
      pomelo bergamot calamansi citron`,
    not: 'pepper leaf leave coloring',
  },
  berries: {
    names: 'berry berries',
    foods: `strawberry blueberry raspberry blackberry cranberry gooseberry boysenberry mulberry
      elderberry huckleberry lingonberry currant goji acai`,
  },
  fruit: {
    names: 'fruit fruits',
    foods: `@berries @citrus apple pear peach nectarine plum apricot cherry grape banana mango
      pineapple papaya melon watermelon cantaloupe honeydew kiwi fig pomegranate date persimmon
      quince guava lychee`,
    not: 'tomato vinegar pepper leaf leave coloring',
  },
  rice: {
    names: 'rice',
    foods: 'arborio carnaroli basmati jasmine bomba calasparra vialone-nano',
  },
  grains: {
    names: 'grain grains',
    foods: `@rice rice quinoa barley farro bulgur couscous oat oatmeal polenta cornmeal grit
      millet buckwheat kasha freekeh spelt wheat-berry amaranth teff sorghum kamut einkorn`,
    not: 'vinegar wine paper noodle flour syrup milk cracker cake stick',
  },
  bread: {
    names: 'bread breads',
    foods: `baguette pita naan brioche sourdough ciabatta focaccia bun challah bagel
      english-muffin croissant flatbread lavash boule batard pumpernickel cornbread roti chapati
      paratha`,
  },
  vinegar: {
    names: 'vinegar vinegars',
    foods: 'balsamic',
  },
  wine: {
    names: 'wine wines',
    foods: `sherry port vermouth prosecco champagne marsala madeira cava riesling chardonnay
      sauvignon-blanc pinot-grigio pinot-noir merlot cabernet zinfandel shaoxing mirin sake`,
    not: 'vinegar',
  },
  alcohol: {
    names: 'alcohol liquor spirits booze',
    foods: `@wine wine beer stout ale lager brandy cognac rum vodka gin whiskey whisky bourbon
      tequila mezcal liqueur amaretto kirsch cointreau grand-marnier triple-sec kahlua baileys
      limoncello aperol campari pernod pastis ouzo calvados armagnac grappa schnapps`,
    not: 'vinegar extract',
  },
  stock: {
    names: 'stock stocks broth broths',
    foods: 'stock broth bouillon dashi consomme',
  },
};

/** Two names for one food: either finds the others. */
const SAME_FOOD = [
  'scallion green-onion spring-onion',
  'cilantro fresh-coriander coriander-leaf coriander-leaves',
  'zucchini courgette',
  'eggplant aubergine',
  'arugula rocket',
  'chickpea garbanzo',
  'shrimp prawn',
  'powdered-sugar confectioners-sugar icing-sugar',
  'caster-sugar superfine-sugar',
  'all-purpose-flour plain-flour',
  'baking-soda bicarbonate-of-soda bicarb',
  'bell-pepper capsicum sweet-pepper',
  'snow-pea mangetout',
  'green-bean string-bean french-bean haricot-vert',
  'rutabaga swede',
  'beet beetroot',
  'romaine cos',
  'chard swiss-chard silverbeet',
  'heavy-cream double-cream whipping-cream',
  'ground-beef minced-beef beef-mince',
  'fava broad-bean',
  'bok-choy pak-choi pak-choy',
  'rapini broccoli-rabe',
  'yogurt yoghurt',
  'ketchup catsup',
  'soy-sauce shoyu',
  'phyllo filo',
  'prosciutto parma-ham',
];

/** A food's words for this list: in the singular, a hyphen read as a space. */
const wordsOf = (text: string) => foodWords(text.replace(/-/g, ' '));
const split = (list: string) => list.split(/\s+/).filter(Boolean);

type Phrase = readonly string[];

/** What a word typed stands for: the foods, and the words that rule a food out. */
export interface MeantFoods {
  foods: readonly Phrase[];
  not: ReadonlySet<string>;
}

function foodsOfKind(key: string, seen = new Set<string>()): Phrase[] {
  const spec = KINDS[key];
  if (!spec || seen.has(key)) return [];
  seen.add(key);
  return split(spec.foods).flatMap((food) =>
    food.startsWith('@') ? foodsOfKind(food.slice(1), seen) : [wordsOf(food)],
  );
}

/** Every kind: its key, the words that mean it, and what it stands for. */
export const FOOD_KINDS: readonly { key: string; names: readonly string[]; meant: MeantFoods }[] =
  Object.entries(KINDS).map(([key, spec]) => ({
    key,
    names: split(spec.names),
    meant: { foods: foodsOfKind(key), not: new Set(split(spec.not ?? '').flatMap(wordsOf)) },
  }));

/** By the word typed, exactly as written. */
const KIND_BY_NAME = new Map(FOOD_KINDS.flatMap((kind) => kind.names.map((name) => [name, kind])));

/** By a food's name in the singular ("green onion"): the other names it has. */
const SAME_BY_NAME = new Map<string, MeantFoods>();
for (const group of SAME_FOOD) {
  const names = split(group).map(wordsOf);
  for (const name of names) {
    SAME_BY_NAME.set(name.join(' '), {
      foods: names.filter((other) => other !== name),
      not: new Set(),
    });
  }
}

/**
 * The foods these words typed stand for, or null when they name no kind and
 * no food with another name. The words are taken together: one word that is a
 * kind ("cheese"), or all of them as one name ("green onions").
 */
export function foodsMeantBy(typed: readonly string[]): MeantFoods | null {
  const written = typed.join(' ').toLowerCase().replace(/\s+/g, ' ').trim();
  if (written === '') return null;
  return KIND_BY_NAME.get(written)?.meant ?? SAME_BY_NAME.get(wordsOf(written).join(' ')) ?? null;
}

function hasPhrase(words: readonly string[], phrase: Phrase): boolean {
  for (let at = 0; at + phrase.length <= words.length; at++) {
    if (phrase.every((word, i) => words[at + i] === word)) return true;
  }
  return false;
}

/** Is this food, as a recipe writes it, one of those meant? Whole words only. */
export function isFoodMeant(food: string, meant: MeantFoods): boolean {
  const words = wordsOf(food);
  if (words.some((word) => meant.not.has(word))) return false;
  return meant.foods.some((phrase) => hasPhrase(words, phrase));
}

/** Could this line have one of the foods meant? A quick look before the line is read. */
export function mayHaveFoodMeant(line: string, meant: MeantFoods): boolean {
  const words = new Set(wordsOf(line));
  return meant.foods.some((phrase) => words.has(phrase[0]!));
}

/**
 * The kinds a food is of: those whose list has it, and those it names itself
 * ("black beans" are beans). For `pnpm db:food-kinds`.
 */
export function kindsOfFood(food: string): string[] {
  const words = wordsOf(food);
  const written = plainWords(food.replace(/-/g, ' '));
  return FOOD_KINDS.filter(
    (kind) =>
      isFoodMeant(food, kind.meant) ||
      (!words.some((word) => kind.meant.not.has(word)) &&
        kind.names.some((name) => written.includes(name))),
  ).map((kind) => kind.key);
}

/** A food among the household's ingredient lists, and how many dishes have it. */
export interface FoodCount {
  food: string;
  dishes: number;
}

/**
 * What the list knows of a household's own foods, for `pnpm db:food-kinds`:
 * the foods each kind finds, and the foods in no kind, most used first. `foods`
 * is each dish's foods as the grocery reader gives them; a food counts once
 * for a dish, singular and plural as one.
 */
export function foodKindsReport(foods: readonly (readonly string[])[]): {
  kinds: { key: string; foods: FoodCount[] }[];
  none: FoodCount[];
} {
  const counts = new Map<string, FoodCount>();
  for (const dish of foods) {
    for (const key of new Set(dish.map((food) => wordsOf(food).join(' ')))) {
      if (key === '') continue;
      const count = counts.get(key) ?? { food: key, dishes: 0 };
      count.dishes += 1;
      counts.set(key, count);
    }
  }
  const mostUsed = (a: FoodCount, b: FoodCount) =>
    b.dishes - a.dishes || a.food.localeCompare(b.food);
  const all = [...counts.values()].sort(mostUsed);
  const kindsOf = new Map(all.map((count) => [count.food, kindsOfFood(count.food)]));
  return {
    kinds: FOOD_KINDS.map(({ key }) => ({
      key,
      foods: all.filter((count) => kindsOf.get(count.food)!.includes(key)),
    })),
    none: all.filter((count) => kindsOf.get(count.food)!.length === 0),
  };
}
