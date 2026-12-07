/**
 * The cooking view's amounts (design section 5, Cooking amounts): a line at a
 * multiple, and the ingredients each step names. The lines and steps are from
 * the household's own recipes.
 */
import { describe, expect, it } from 'vitest';
import {
  COOKING_MULTIPLIERS,
  cookingMultiplier,
  cookingRecipe,
  hasOwnAmount,
  leadingAmount,
  scaleIngredient,
  scaleYield,
  stepIngredients,
  stepMultiplier,
} from '../../src/shared/cooking';
import { recipeFromText } from '../../src/shared/recipe';

const at = (line: string, m: number) => scaleIngredient(line, m).text;

/** The lines each step is given, by step. */
function placed(ingredients: string[], steps: string[]): string[][] {
  return stepIngredients(ingredients, steps).map((uses) => uses.map((i) => ingredients[i] ?? ''));
}

describe('the multiples', () => {
  it('are the Groceries steps without Skip', () => {
    expect(COOKING_MULTIPLIERS).toEqual([0.5, 1, 1.5, 2, 3, 4]);
  });

  it('cook a skipped or unlisted dish at ×1', () => {
    expect(cookingMultiplier(undefined)).toBe(1);
    expect(cookingMultiplier(0)).toBe(1);
    expect(cookingMultiplier(2)).toBe(2);
    expect(cookingMultiplier(7)).toBe(1);
  });

  it('step up and down within the steps', () => {
    expect(stepMultiplier(1, 1)).toBe(1.5);
    expect(stepMultiplier(1, -1)).toBe(0.5);
    expect(stepMultiplier(0.5, -1)).toBe(0.5);
    expect(stepMultiplier(4, 1)).toBe(4);
    // From Skip, the step is from ×1.
    expect(stepMultiplier(0, 1)).toBe(1.5);
  });
});

describe('multiplying an ingredient line', () => {
  it('leaves every line exactly as written at ×1', () => {
    const line = '1 15-ounce can (1 3/4 cups) pumpkin puree';
    expect(scaleIngredient(line, 1)).toEqual({ text: line, asWritten: false });
  });

  it('multiplies the amount the line starts with', () => {
    expect(at('2 cups heavy cream', 2)).toBe('4 cups heavy cream');
    expect(at('1/4 teaspoon ground black pepper', 2)).toBe('½ teaspoon ground black pepper');
    expect(at('2 1/2 cups chopped celery', 1.5)).toBe('3¾ cups chopped celery');
    expect(at('1½ teaspoons kosher salt', 2)).toBe('3 teaspoons kosher salt');
    expect(at('12 egg whites', 0.5)).toBe('6 egg whites');
    expect(at('½ lemon', 2)).toBe('1 lemon');
  });

  it('reads past a leading word such as "about" or "scant"', () => {
    expect(at('Scant ½ teaspoon ground cinnamon', 2)).toBe('Scant 1 teaspoon ground cinnamon');
    expect(at('about 2 pounds apples', 1.5)).toBe('about 3 pounds apples');
  });

  it('multiplies both measures of a line', () => {
    expect(at('½ cup/115 grams unsalted butter', 2)).toBe('1 cup/230 grams unsalted butter');
    expect(at('2 cups (260 grams) all-purpose flour', 2)).toBe(
      '4 cups (520 grams) all-purpose flour',
    );
    expect(at('1/2 pound (8 ounces or 225 grams) unsalted butter', 2)).toBe(
      '1 pound (16 ounces or 450 grams) unsalted butter',
    );
    expect(at('1/4 cup (60ml) extra-virgin olive oil', 2)).toBe(
      '½ cup (120ml) extra-virgin olive oil',
    );
    expect(at('420 grams/about 3½ cups all-purpose flour', 0.5)).toBe(
      '210 grams/about 1¾ cups all-purpose flour',
    );
    expect(at('¼ cup plus 2 tablespoons/90 grams corn flour', 2)).toBe(
      '½ cup plus 4 tablespoons/180 grams corn flour',
    );
  });

  it('leaves a size alone', () => {
    expect(at('1 15-ounce can (1 3/4 cups) pumpkin puree', 2)).toBe(
      '2 15-ounce can (3½ cups) pumpkin puree',
    );
    expect(at('3 medium carrots, sliced ½-inch-thick', 2)).toBe(
      '6 medium carrots, sliced ½-inch-thick',
    );
    expect(at('1 (28-ounce) can diced tomatoes, drained', 2)).toBe(
      '2 (28-ounce) can diced tomatoes, drained',
    );
    expect(at('2 (14 ounce) cans chickpeas', 2)).toBe('4 (14 ounce) cans chickpeas');
    expect(at('1 can (28 ounces) diced tomatoes in juice', 2)).toBe(
      '2 cans (28 ounces) diced tomatoes in juice',
    );
    expect(at('2 (16- to 18-ounce) packages potato gnocchi', 2)).toBe(
      '4 (16- to 18-ounce) packages potato gnocchi',
    );
    expect(at('1 28 ounce can crushed tomatoes', 2)).toBe('2 28 ounce can crushed tomatoes');
    expect(at('1 cup lukewarm water (100° to 115°F)', 2)).toBe(
      '2 cups lukewarm water (100° to 115°F)',
    );
    expect(at('3 2/3 cups 61 percent semisweet chocolate', 2)).toBe(
      '7⅓ cups 61 percent semisweet chocolate',
    );
  });

  it('multiplies both ends of a range', () => {
    expect(at('4 to 4 ½ pounds russet potatoes', 2)).toBe('8 to 9 pounds russet potatoes');
    expect(at('2-3 tablespoons olive oil', 2)).toBe('4-6 tablespoons olive oil');
    expect(at('1 bundle (3 to 4 ounces or 85 to 115 grams) scallions', 2)).toBe(
      '2 bundles (6 to 8 ounces or 170 to 230 grams) scallions',
    );
  });

  it("makes a measure's word follow its number, and nothing else", () => {
    expect(at('1 cup arborio rice', 2)).toBe('2 cups arborio rice');
    expect(at('2 cups granulated sugar', 0.5)).toBe('1 cup granulated sugar');
    expect(at('1 tablespoon olive oil', 0.5)).toBe('½ tablespoon olive oil');
    expect(at('2 cloves garlic', 0.5)).toBe('1 clove garlic');
    expect(at('1 stick butter', 2)).toBe('2 sticks butter');
    // An abbreviation is written one way.
    expect(at('1 tbsp butter', 2)).toBe('2 tbsp butter');
    expect(at('1 lb ground beef', 2)).toBe('2 lb ground beef');
    // A counted food keeps the recipe's spelling (accepted for now).
    expect(at('1 cinnamon stick', 2)).toBe('2 cinnamon stick');
    expect(at('2 large eggs', 0.5)).toBe('1 large eggs');
  });

  it('does not change a measure into a larger one', () => {
    expect(at('1 ½ teaspoons active dry yeast', 2)).toBe('3 teaspoons active dry yeast');
    expect(at('8 tablespoons butter', 2)).toBe('16 tablespoons butter');
  });

  it('shows US amounts in eighths and thirds and metric ones as whole numbers', () => {
    expect(at('1/3 cup water', 2)).toBe('⅔ cup water');
    expect(at('1/3 cup water', 1.5)).toBe('½ cup water');
    expect(at('1/8 teaspoon salt', 0.5)).toBe('⅛ teaspoon salt');
    expect(at('115 grams starter', 1.5)).toBe('173 grams starter');
    expect(at('5 grams yeast', 1.5)).toBe('7.5 grams yeast');
    expect(at('1,000 grams flour', 1.5)).toBe('1500 grams flour');
  });

  it('multiplies another amount offered after "or"', () => {
    expect(at('1 medium shallot or 3 scallions, thinly sliced', 2)).toBe(
      '2 medium shallot or 6 scallions, thinly sliced',
    );
    expect(at('2 teaspoons kosher salt or 1 teaspoon fine sea salt', 2)).toBe(
      '4 teaspoons kosher salt or 2 teaspoons fine sea salt',
    );
  });

  it('leaves the rest of the line as the recipe has it', () => {
    expect(at('2 pounds bone-in, skin-on chicken thighs (4 to 6 thighs)', 2)).toBe(
      '4 pounds bone-in, skin-on chicken thighs (4 to 6 thighs)',
    );
    expect(at('1 pound chicken, cut into 8 pieces', 2)).toBe(
      '2 pounds chicken, cut into 16 pieces',
    );
  });

  it('marks a line whose amount it cannot reach, and leaves it whole', () => {
    expect(scaleIngredient('Finely grated zest from 4 large oranges', 2)).toEqual({
      text: 'Finely grated zest from 4 large oranges',
      asWritten: true,
    });
    // A later measure is not multiplied when the line's own amount is not.
    expect(scaleIngredient('Half of one 8-ounce (225g) yellow onion, finely minced', 2)).toEqual({
      text: 'Half of one 8-ounce (225g) yellow onion, finely minced',
      asWritten: true,
    });
    expect(scaleIngredient('Juice of 1 lemon (about 2 tablespoons)', 2)).toEqual({
      text: 'Juice of 1 lemon (about 2 tablespoons)',
      asWritten: true,
    });
    expect(
      scaleIngredient('A 250-gram or 8.8-ounce package dried thin egg noodles', 2).asWritten,
    ).toBe(true);
  });

  it('does not mark a line with no amount, or a heading', () => {
    expect(scaleIngredient('Kosher salt and black pepper', 2)).toEqual({
      text: 'Kosher salt and black pepper',
      asWritten: false,
    });
    expect(scaleIngredient('For the crust:', 2).asWritten).toBe(false);
    expect(scaleIngredient('Two pinches of ground cloves', 2).asWritten).toBe(false);
  });
});

describe('the amount of a line', () => {
  const amount = (line: string) => {
    const span = leadingAmount(line);
    return span && line.slice(span[0], span[1]);
  };

  it('is the number a line starts with, and its measure', () => {
    expect(amount('3¾ cups chopped yellow onion')).toBe('3¾ cups');
    expect(amount('1 1/2 cups arborio rice')).toBe('1 1/2 cups');
    expect(amount('⅜ teaspoon dried thyme')).toBe('⅜ teaspoon');
    expect(amount('12 ounces bulk breakfast sausage')).toBe('12 ounces');
    expect(amount('1½ sticks room temperature unsalted butter, divided')).toBe('1½ sticks');
    expect(amount('2 tbsp. olive oil')).toBe('2 tbsp');
  });

  it('is the number alone when no measure follows it', () => {
    expect(amount('6 large eggs, beaten')).toBe('6');
    expect(amount('1 shallot, minced')).toBe('1');
    expect(amount('2 15-ounce can pumpkin puree')).toBe('2');
    expect(amount('2 (6 ounce) fillets')).toBe('2');
  });

  it('takes a range whole, and only the first of two measures', () => {
    expect(amount('2 to 3 tablespoons olive oil')).toBe('2 to 3 tablespoons');
    expect(amount('1 cup/230 grams unsalted butter')).toBe('1 cup');
    expect(amount('1 can (28 ounces) whole tomatoes')).toBe('1 can');
  });

  it('leaves out a word before it', () => {
    expect(amount('About 2 cups chicken stock')).toBe('2 cups');
    expect(amount('- 1 lb cranberries')).toBe('1 lb');
  });

  it('is nothing for a line that starts with a size or with no number', () => {
    expect(leadingAmount('Kosher salt and black pepper')).toBeNull();
    expect(leadingAmount('Finely grated zest from 4 large oranges')).toBeNull();
    expect(leadingAmount('15-ounce can chickpeas')).toBeNull();
    expect(leadingAmount('9-inch pie crust')).toBeNull();
    expect(leadingAmount('For the crust:')).toBeNull();
  });
});

describe('multiplying the yield line', () => {
  it('multiplies every number but a size', () => {
    expect(scaleYield('Serves 6', 2).text).toBe('Serves 12');
    expect(scaleYield('Serves 6 to 8', 2).text).toBe('Serves 12 to 16');
    expect(scaleYield('Makes 1 10-inch cheesecake', 2).text).toBe('Makes 2 10-inch cheesecake');
    expect(scaleYield('Makes about 2 1/2 cups', 2).text).toBe('Makes about 5 cups');
    expect(scaleYield('Makes 8 slices, serves 4', 1.5).text).toBe('Makes 12 slices, serves 6');
    expect(scaleYield('Serves 4', 0.5).text).toBe('Serves 2');
  });

  it('is as written at ×1, and marked when it has no number to multiply', () => {
    expect(scaleYield('Serves 4', 1)).toEqual({ text: 'Serves 4', asWritten: false });
    expect(scaleYield('Makes one 9-inch pie', 2)).toEqual({
      text: 'Makes one 9-inch pie',
      asWritten: true,
    });
  });
});

describe('which ingredients a step names', () => {
  it('gives a line to the first step that names it', () => {
    expect(
      placed(
        ['2 cups heavy cream', '2 medium cloves garlic, minced', '2 tablespoons unsalted butter'],
        [
          'Combine the cream and garlic in a bowl.',
          'Grease a casserole dish with butter. Pour the cream over the potatoes.',
        ],
      ),
    ).toEqual([
      ['2 cups heavy cream', '2 medium cloves garlic, minced'],
      ['2 tablespoons unsalted butter'],
    ]);
  });

  it('matches ignoring case and plurals', () => {
    expect(
      placed(
        ['1 pound fresh cranberries', '3 medium carrots', '2 large eggs'],
        ['Combine the Cranberries and the carrot with the egg.'],
      ),
    ).toEqual([['1 pound fresh cranberries', '3 medium carrots', '2 large eggs']]);
  });

  it('gives a line that says "divided" to every step that names it', () => {
    const butter = '1 stick room temperature unsalted butter, divided';
    expect(
      placed(
        [butter, '2 cups chopped celery'],
        [
          'Grease the tin with 1 tablespoon of the butter.',
          'Cook the celery.',
          'Dot the tops with butter.',
        ],
      ),
    ).toEqual([[butter], ['2 cups chopped celery'], [butter]]);
  });

  it('does not take "the remaining butter" for a new mention', () => {
    const lines = ['½ cup butter', '½ cup butter', '1 cup flour'];
    expect(
      placed(lines, [
        'Add half of the butter to the flour.',
        'Add the remaining butter.',
        'Add the rest of the melted butter.',
        'For the topping, rub in the butter.',
      ]),
    ).toEqual([['½ cup butter', '1 cup flour'], [], [], ['½ cup butter']]);
  });

  it('takes the same food listed twice in the order of the list', () => {
    const lines = ['1 tablespoon toasted sesame oil', '2 tablespoons toasted sesame oil'];
    expect(stepIngredients(lines, ['Toss with sesame oil.', 'Drizzle with sesame oil.'])).toEqual([
      [0],
      [1],
    ]);
  });

  it('finds a food whose last word steps leave off', () => {
    expect(
      placed(
        [
          '1 tablespoon fresh thyme leaves',
          '1 teaspoon vanilla extract',
          '2 pounds chicken thighs',
          '1/2 teaspoon baking powder',
        ],
        ['Line a baking sheet.', 'Add the thyme and the vanilla to the chicken.'],
      ),
    ).toEqual([
      [],
      ['1 tablespoon fresh thyme leaves', '1 teaspoon vanilla extract', '2 pounds chicken thighs'],
    ]);
  });

  it('chooses between ingredients that share a word', () => {
    const lines = ['2 1/2 cups chopped celery', '1/4 cup chopped celery leaves'];
    expect(placed(lines, ['Add the celery.', 'Stir in the celery leaves.'])).toEqual([
      ['2 1/2 cups chopped celery'],
      ['1/4 cup chopped celery leaves'],
    ]);
    const peppers = ['1 red bell pepper, chopped', '1/4 teaspoon ground black pepper'];
    expect(placed(peppers, ['Add the bell pepper.', 'Season with black pepper.'])).toEqual([
      ['1 red bell pepper, chopped'],
      ['1/4 teaspoon ground black pepper'],
    ]);
    // Neither named in full: both are shown.
    expect(placed(peppers, ['Add the peppers.'])).toEqual([peppers]);
  });

  it('looks for either food of a choice', () => {
    expect(
      placed(
        [
          '3 cups cherry or grape tomatoes',
          '2 quarts hot chicken or vegetable stock or low-sodium chicken broth',
          '2 cups short- or medium-grain risotto rice',
        ],
        ['Add the rice.', 'Add the tomatoes and a ladle of stock.'],
      ),
    ).toEqual([
      ['2 cups short- or medium-grain risotto rice'],
      [
        '3 cups cherry or grape tomatoes',
        '2 quarts hot chicken or vegetable stock or low-sodium chicken broth',
      ],
    ]);
  });

  it('shows only lines with an amount, and never a heading', () => {
    expect(
      placed(
        ['For the sauce:', 'Kosher salt and black pepper', '1 cup tomato sauce'],
        ['Season the sauce with salt and pepper.'],
      ),
    ).toEqual([['1 cup tomato sauce']]);
  });

  it('lets a line without an amount take its turn', () => {
    // The oil in the step is the olive oil, which has no amount: nothing is shown for it.
    expect(
      placed(
        ['Olive oil or a neutral oil', '1 tablespoon toasted sesame oil'],
        ['Toss with a splash of olive oil.', 'Drizzle with sesame oil.'],
      ),
    ).toEqual([[], ['1 tablespoon toasted sesame oil']]);
    expect(
      placed(
        ['Softened butter, for the baking dish', '4 tablespoons unsalted butter, sliced'],
        ['Grease a baking dish with butter.', 'Top with the butter slices.'],
      ),
    ).toEqual([[], ['4 tablespoons unsalted butter, sliced']]);
  });

  it("does not take a food's word for the food when it is something done", () => {
    const lines = ['1/2 pound unsalted butter', '3 cups all-purpose flour', '1/2 cup heavy cream'];
    expect(
      placed(lines, [
        'Heat the oven. Butter and flour a 10-inch bundt pan.',
        'Cream the butter and sugar, then add the flour.',
        'Melt the chocolate with the heavy cream.',
      ]),
    ).toEqual([
      [],
      ['1/2 pound unsalted butter', '3 cups all-purpose flour'],
      ['1/2 cup heavy cream'],
    ]);
    // "Add the stock a ladle at a time" names the stock.
    expect(placed(['6 cups chicken stock'], ['Add the stock a ladle at a time.'])).toEqual([
      ['6 cups chicken stock'],
    ]);
  });

  it('counts water as an ingredient', () => {
    expect(placed(['1/3 cup water'], ['Combine the sugar and water.'])).toEqual([
      ['1/3 cup water'],
    ]);
  });

  it('leaves an ingredient no step names to the list', () => {
    expect(placed(['2 ounces finely grated Parmesan'], ['Combine the cheeses.'])).toEqual([[]]);
  });
});

describe("a step's own amounts", () => {
  it('finds an amount written into the step', () => {
    expect(hasOwnAmount('Grease the tin with 1 tablespoon of the butter.')).toBe(true);
    expect(hasOwnAmount('Add 1/2 cup of stock and season lightly with salt.')).toBe(true);
    expect(hasOwnAmount('Add 250 g of the flour.')).toBe(true);
  });

  it('does not take a size, a temperature, a time or a count for one', () => {
    expect(hasOwnAmount('Heat the oven to 400 degrees and bake for 30 minutes.')).toBe(false);
    expect(hasOwnAmount('Roll the dough into a 12-inch round.')).toBe(false);
    expect(hasOwnAmount('Butter a 9-by-13-inch pan. Divide among 4 bowls.')).toBe(false);
    expect(hasOwnAmount('Cook in a 12-inch (30-cm) skillet for 5 to 10 minutes.')).toBe(false);
  });
});

describe('a recipe set out for cooking', () => {
  const risotto = recipeFromText(
    'Serves 4\n\nIngredients\n- 6 cups chicken stock\n- 2 tablespoons butter\n- 1 shallot, minced\n- 1 1/2 cups arborio rice\n- 1/2 cup dry white wine\n- 1 ounce Parmesan, grated\n\nSteps\n1. Warm the stock in a saucepan.\n2. Melt the butter and soften the shallot.\nFinish\n3. Toast the rice for 2 minutes, then add the wine.\n4. Stir in 1 tablespoon of the Parmesan off the heat.',
  )!;

  it('is the recipe as written at ×1, each step with the lines it names', () => {
    const c = cookingRecipe(risotto, 1);
    expect(c.scalable).toBe(true);
    expect(c.recipeYield).toEqual({ text: 'Serves 4', asWritten: false });
    expect(c.ingredientCount).toBe(6);
    expect(c.ingredients.map((i) => i.text)).toEqual(risotto.recipeIngredient);
    expect(c.steps.map((s) => [s.section, s.needs.map((n) => n.text)])).toEqual([
      [null, ['6 cups chicken stock']],
      [null, ['2 tablespoons butter', '1 shallot, minced']],
      ['Finish', ['1 1/2 cups arborio rice', '1/2 cup dry white wine']],
      [null, ['1 ounce Parmesan, grated']],
    ]);
    expect(c.steps.some((s) => s.ownAmount)).toBe(false);
    expect(c.text).toBeNull();
  });

  it('follows the multiple in the yield, the list and the steps, and marks a step with its own amount', () => {
    const c = cookingRecipe(risotto, 2);
    expect(c.recipeYield?.text).toBe('Serves 8');
    expect(c.ingredients[0]?.text).toBe('12 cups chicken stock');
    expect(c.steps[0]?.needs).toEqual([
      { text: '12 cups chicken stock', asWritten: false, amount: [0, 7] },
    ]);
    expect(c.steps.map((s) => s.ownAmount)).toEqual([false, false, false, true]);
  });

  it('shows a free-text recipe as written, with no multiple', () => {
    const text = 'Marinate 2 lb boneless thighs in olive oil.\n\nGrill 5–6 minutes a side.';
    const c = cookingRecipe(recipeFromText(text)!, 2);
    expect(c).toMatchObject({
      scalable: false,
      text,
      steps: [],
      ingredients: [],
      recipeYield: null,
    });
  });

  it('keeps headings in the ingredient list without counting them', () => {
    const c = cookingRecipe(
      {
        '@context': 'https://schema.org',
        '@type': 'Recipe',
        recipeIngredient: ['For the crust:', '1 cup flour', 'For the filling:', '2 apples'],
        recipeInstructions: [{ '@type': 'HowToStep', text: 'Mix the flour. Slice the apples.' }],
      },
      2,
    );
    expect(c.ingredientCount).toBe(2);
    expect(c.ingredients.map((i) => [i.text, i.heading])).toEqual([
      ['For the crust:', true],
      ['2 cups flour', false],
      ['For the filling:', true],
      ['4 apples', false],
    ]);
    expect(c.steps[0]?.needs.map((n) => n.text)).toEqual(['2 cups flour', '4 apples']);
  });
});
