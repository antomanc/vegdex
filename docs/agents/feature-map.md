# Feature map

What a cook sees, with the names to use for it and the code behind it. Web code is under `apps/web/src/`. Keep this in step with the UI: a new view, control or sheet gets a row in the same change.

## One page, three views

`App.svelte` is the whole page. Which view shows is `browseMode(filters)` in `lib/browse-mode.ts`; filters and the open recipe live in the URL (`lib/state.svelte.ts`).

| Name | What it is | How to reach it |
| --- | --- | --- |
| Catalog | The grid of every recipe, sorted by **Today's picks** unless the cook sorts or searches | Default; the logo returns here |
| Blog shelf | One blog's recipes with a link to the blog | "From the kitchen of <blog>" on a recipe sheet |
| Saved view | The cook's saved recipes, with the shopping list button; unsaving can be undone until leaving | Heart in the header |

The first page before the worker answers is **Today's picks** from `first.json` (`lib/data.ts`); the catalog is loaded, indexed and searched in a worker (`lib/catalog.worker.ts`, `lib/catalog-client.ts`, ADR 0007).

## Header and controls

| Name | What it does | Code |
| --- | --- | --- |
| Logo | Back to the catalog, keeping other filters | `App.svelte` `home()` |
| Night mode toggle | Follows the system until switched | `lib/theme.svelte.ts` |
| Search | Matches titles and ingredients; sorts by **Best match** while typed | `App.svelte` |
| Signs (meal and flavor pills) | Single compact scrolling row (with desktop overflow arrows) of meals, Savory, and Sweet | `lib/FilterBar.svelte` |
| More filters | Time limit, diet & nutrition (high protein, free-from), **Must include** and **Avoid** ingredients with suggestions; conflicts offer to retain the exclusion, never silently drop it | `lib/FilterBar.svelte`, `lib/IngredientField.svelte` |
| Active filters | Chips for each filter, removable one by one, and Clear all | `lib/ActiveFilters.svelte` |
| Sort | Today's picks, Top rated, Newest, Fastest, Best match | `App.svelte`, `lib/labels.ts` |
| Empty result | Names the one filter (or the search) whose removal brings recipes back | `App.svelte` (`loosen`) |
| Dock | **Back to top** (an arrow key on phones when the list key shows), icon-only **Shopping list** with the saved count (when anything is saved), and **Pick for me** at the bottom | `App.svelte` |
| Quick shortcuts (Tonight, My fridge, My week) | Unified shortcut strip in the controls bar alongside time and filter buttons (plus desktop inline **Pick for me**); **My fridge** turns green while `fridge=1` | `lib/FilterBar.svelte`, `lib/FridgeSheet.svelte`, `lib/WeekSheet.svelte` |
| Stall tip | One-time hint under the filters for Tonight and Pick on the landing | `App.svelte` (`vegdex:stall-tip-dismissed`) |
| Language suggestion and header switch | Switch between English (root) and Italian (`/it/`), keeping filters and saved recipes: the EN/IT button in the header, and a one-time suggestion for Italian browsers | `App.svelte` (`.language-switch`), `lib/LanguageSuggestion.svelte`, `lib/i18n.ts`, ADR 0002 |
| Units toggle | US or Metric amounts, grouped with the servings stepper inside the recipe sheet | `lib/UnitsToggle.svelte`, `lib/RecipeSheet.svelte` |

## Sheets

| Name | What it shows | Code |
| --- | --- | --- |
| Recipe sheet | Photo, facts (time, servings, rating, protein), ingredients in the page language with the originals one action away, in-place retry on incomplete downloads (also in the shopping list), clear feedback on stale shared links, compact servings + units strip, Save, Share, "Cook it on <blog>", report a problem; the title rides in the top bar once scrolled | `lib/RecipeSheet.svelte`, `lib/RecipeCard.svelte` for the card |
| Shopping list | Saved recipes merged by aisle, per-recipe amounts, check-offs that belong to this list, share or copy | `lib/GrocerySheet.svelte`, `lib/grocery-text.ts`, `packages/core/src/grocery.ts` |
| Pick for me (deck) | The best current matches dealt as cards: swipe or ♥ to save, ✕ or swipe left to skip, **Undo** (`Z` / `Backspace`) to step back, tap to open the recipe over the deck, **Shuffle again** at the end, desktop keyboard hint, and the shopping list once anything is saved | `lib/DeckSheet.svelte`, `App.svelte` (`pick`) |
| Fridge sheet | What the cook has (kept on the device, `vegdex:fridge`): one-tap common ingredients, a field for the rest, and **Cook from it** with the count. Cards then say **You have everything** or **To buy: …** | `lib/FridgeSheet.svelte`, `lib/RecipeCard.svelte` (`.fit`), `packages/core/src/kitchen.ts` (`fridgeOrder`) |
| Week planner | 3–7 dinners from the cook's filters (mains when no course is chosen) that share their shopping: things to buy for the week, what is shared, **Swap** per dinner, **New week**, planned vs requested count, **Undo** (last ten changes in this sheet), and **Save and make the list** (saves them and limits the list to them) | `lib/WeekSheet.svelte`, `packages/core/src/kitchen.ts` (`planWeek`, `weekStats`) |

Back closes a sheet instead of leaving the app (`lib/sheet.ts`).

## Behind the page

| Name | Where |
| --- | --- |
| Ingredient parsing, concepts, translations | `packages/core/src/ingredients.ts`, `concepts.ts`; vocabulary in `packages/ingest/data/vocab/` (ADR 0003, 0005, 0006) |
| Vegan guarantee | `findNonVegan` in `packages/core/src/vegan.ts`; nothing it flags is published |
| Crawl and emit | `packages/ingest` (`pnpm ingest`), daily workflow |
| Offline and updates | Service worker `sw.ts`; a new version that takes over while the app is open loads the next time the cook comes back to it, never over an open sheet (`lib/app-update.ts`) |
| Creator-link analytics | `lib/analytics.ts` (GoatCounter, only when configured) |
| Kitchen: which ingredient stands in for which, staples, the cupboard aisles | `packages/core/src/kitchen.ts`; the worker stocks the cupboard from `lookup/en.json` the first time the fridge or the week asks |

The e2e specs in `e2e/` are named after these features; `e2e/browse.spec.ts`, `saved.spec.ts` and `italian.spec.ts` cover most of the page, and `fridge.spec.ts`, `week.spec.ts` and `pick-deck.spec.ts` the three ways to decide.
