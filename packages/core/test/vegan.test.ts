import { describe, expect, it } from 'vitest';
import { findNonVegan } from '../src';

describe('findNonVegan', () => {
  it.each([
    '1 cup unsweetened almond milk',
    '2 tbsp vegan butter, melted',
    '1 flax egg (1 tbsp ground flaxseed + 3 tbsp water)',
    '1 cup canned coconut cream',
    '2 tbsp peanut butter',
    '1/2 tsp cream of tartar',
    '1 can butter beans',
    '1 medium eggplant, cubed',
    '1 cup vegan parmesan',
    '1 tbsp vegan fish sauce',
    '2 cups vegetable broth or no-chicken broth',
    '1/2 cup dairy-free yogurt',
    '1 cup milk of choice',
    '1 butternut squash',
    '1 cup nutritional yeast',
    '10.053 oz oyster mushrooms',
    '1 lb oyster, maitake, or king trumpet/king oyster mushrooms',
    '1 tablespoon vegetarian oyster sauce',
    '1 sheet dashi kombu',
    '1 head butter or bibb lettuce',
    '12 pieces of butter leaf lettuce',
    '1/2 of a small butter squash',
    '2 15 ounce butter or cannellini beans',
    '2 large honey crisp or granny smith apples',
    '1 serving of watermelon tuna',
    'cream horn molds (see notes)',
    'vanilla ice cream or whipped topping',
    '3/4 teaspoon salt (omit for unsalted butter)',
    '1/4 cup club soda (or use more milk)',
    '60 g veganer parmesan käse',
    '1 el öl (oder vegane butter)',
    '1 tablespoon of the butter sauce from above',
    '1/4 tsp salt (black salt for an egg flavor)',
    '2 cups chicken flavor broth',
    'optional shredded parmesan (i used violife)',
    '1 (10 oz.) bag oyster crackers',
    '1 (14 ounce or 400 ml) can full-fat coconut milk',
    "6 cup lamb's lettuce",
    '2 beef tomatoes (diced)',
    '1 cup mock chicken pieces',
    '2 tsp chicken spice mix',
    '1/4 cup vegan mayo',
    '1/4 tsp salt, less if your butter is salty',
    "8 tablespoons butter, i used miyoko's plant butter (cold)",
    '1/3 cup feta cheese; i used dairy-free',
    '2 cups leftover vegan mac and cheese',
    '1 cup bread and butter pickles',
    '1 cup coconut milk (use 1/2 cup coconut cream), or 1/3 cup yogurt + 2/3 cup water',
    // Vegan foods the text check has always passed (old real catalog).
    '8 ounces Chanterelle, Oyster, or Cremini mushrooms, roughly chopped',
    '1 1/2 cups vegan cheese shreds, cheddar preferred (optional)',
    '2 cups not beef broth (or any other vegan broth)',
    'pepita parmesan (or your favorite parm recipe)',
    '“honey” mustard: 1 tablespoon each dijon mustard and maple syrup',
    '1/2 cup milk + 2 tablespoons ((150mL) any vegan milk works)'
  ])('accepts %s', (line) => {
    expect(findNonVegan([line])).toEqual([]);
  });

  it.each([
    ['2 large eggs', 'egg'],
    ['4 tbsp unsalted butter', 'butter'],
    ['1 cup whole milk', 'milk'],
    ['2 tbsp honey', 'honey'],
    ['1/2 cup grated parmesan cheese', 'cheese'],
    ['1 lb chicken breast', 'meat'],
    ['1 tbsp fish sauce', 'fish'],
    ['1 packet gelatin', 'gelatin'],
    ['1/2 cup greek yogurt', 'yogurt'],
    ['1 cup heavy cream', 'cream'],
    ['1/4 cup shredded parmesan cheese', 'cheese'],
    ['2 eggs, or 2 flax eggs', 'egg'],
    ['1/2 cup kewpie mayonnaise', 'egg'],
    ['1 large egg (wilcox organic cage free)', 'egg'],
    ['1 tbsp oyster sauce', 'fish'],
    ['2 tbsp butter or olive oil', 'butter'],
    ['1 tbsp dashi powder', 'fish']
  ])('flags %s', (line, term) => {
    expect(findNonVegan([line])[0]?.term).toBe(term);
  });
});

describe('findNonVegan in Italian', () => {
  it.each([
    '120 ml di latte veg non zuccherato',
    'stracchino veg',
    '2 cucchiai di philadelphia vegetale (o altro formaggio spalmabile veg)',
    '2 cucchiaini di burro di mele',
    '1 cucchiaio di tahina o altro burro di frutta secca',
    '50 g burro di nocciole (oppure di altra frutta secca)'
  ])('passes %s', (line) => {
    expect(findNonVegan([line], 'it')).toEqual([]);
  });

  it.each(['100 ml panna da aggiungere al momento di frullare tutto', '50 g burro', 'latte di vegetazione'])('flags %s', (line) => {
    expect(findNonVegan([line], 'it')).not.toEqual([]);
  });
});
