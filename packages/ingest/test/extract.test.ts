import { expect, it } from 'vitest';
import { extractRecipe } from '../src/extract';

function published(datePublished: unknown) {
  const recipe = { '@type': 'Recipe', name: 'Bread', recipeIngredient: ['flour', 'water'], datePublished };
  const page = `<script type="application/ld+json">${JSON.stringify(recipe)}</script>`;
  return extractRecipe(page, 'https://example.com/bread', 'example')?.published;
}

it.each([
  ['2026-12-10T07:19:58.123Z', '2026-12-10'],
  ['2026-12-10T07:19:58.001+01:00', '2026-12-10'],
  ['2026-12-10T00:15:00.123+01:00', '2026-12-09'],
  ['2026-12-10T23:59:59.999-05:00', '2026-12-11'],
  ['2026-12-10T07:19:58.5Z', '2026-12-10'],
  ['2026-12-10T07:19:58.123456+0100', '2026-12-10'],
  ['2026-12-10T07:19:58Z', '2026-12-10'],
  ['2026-12-10', '2026-12-10'],
  ['Dec. 10, 2026 7:19 a.m.', new Date(2026, 11, 10, 7, 19).toISOString().slice(0, 10)],
  ['Dec. 10, 2026 7:19 p.m. UTC', '2026-12-10']
])('extracts the UTC publication day from %s', (value, day) => {
  expect(published(value)).toBe(day);
});

// A native-first fallback would reinterpret ambiguous dotted dates as US month/day.
it.each(['01.02.2026', 'not a date', '2026-12-10T07:19:58.123.456Z', null, 123, undefined])(
  'leaves an unknown publication day null for %j',
  (value) => expect(published(value)).toBeNull()
);
