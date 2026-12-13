<script lang="ts">
  import { flip } from 'svelte/animate'
  import { latest } from './reactive/latest.svelte'
  import { flash } from './reactive/timing.svelte'
  import { cubicOut } from 'svelte/easing'
  import { display, recipeTitle } from './translations.svelte'
  import { groceryListText } from './grocery-text'
  import { compileGroceryList, displayGroceryName, parseIngredient, type CatalogRecipe, type GroceryItem, type ParsedLine } from '@vegdex/core'
  import { loadDetails, loadLookup, type LookupFile } from './data'
  import { BASE_LOCALE } from './locales'
  import { m, countArgs, formatNumber, pageLocale } from './i18n'
  import { AISLE_LABELS, MAX_BATCHES, formatGroceryAmount, perBatch, stepsLabel } from './labels'
  import Icon from './Icon.svelte'
  import { closeSheet, sheet } from './sheet'
  import { EXCLUDED_KEY, amounts, prefs, saved, setAmount } from './state.svelte'
  import UnitsToggle from './UnitsToggle.svelte'

  let { recipes, onclose }: { recipes: CatalogRecipe[]; onclose: () => void } = $props()

  function loadExcluded(): string[] {
    try { const value = JSON.parse(localStorage.getItem(EXCLUDED_KEY) ?? '[]'); return Array.isArray(value) ? value.filter((id) => typeof id === 'string' && saved.ids.includes(id)) : [] }
    catch { return [] }
  }
  let excluded = $state<string[]>(loadExcluded())
  function toggleRecipe(id: string) {
    excluded = excluded.includes(id) ? excluded.filter((item) => item !== id) : [...excluded, id]
    try { localStorage.setItem(EXCLUDED_KEY, JSON.stringify(excluded)) } catch { /* the choice still applies for this visit */ }
  }
  const selected = $derived(recipes.filter((r) => !excluded.includes(r.id)))

  // Newest saved first, like the saved view.
  const rows = $derived([...recipes].sort((a, b) => saved.ids.indexOf(a.id) - saved.ids.indexOf(b.id)))
  const adjusted = $derived(selected.filter((r) => steps(r) !== perBatch(r)).length)
  // Check-offs survive closing the sheet: the list is used aisle by aisle in the store.
  const CHECKED_KEY = 'vegdex:grocery-checked'
  let checked = $state<Record<string, boolean>>(loadChecked())
  const anyChecked = $derived(Object.values(checked).some(Boolean))

  function loadChecked(): Record<string, boolean> {
    try {
      const v = JSON.parse(localStorage.getItem(CHECKED_KEY) ?? '{}')
      return v && typeof v === 'object' ? v : {}
    } catch {
      return {}
    }
  }

  $effect(() => {
    localStorage.setItem(CHECKED_KEY, JSON.stringify(checked))
  })

  const loadLines = () => Promise.all(recipes.map(async (r) => ({ id: r.id, contentLanguage: r.contentLanguage, ...await loadDetails(r.id) })))
  let lines = $derived(loadLines())
  // English concept names keep rows and checked state stable across UI and content languages.
  // Without them (an older dataset) the list still merges by name.
  const english = loadLookup(BASE_LOCALE.code).catch((): LookupFile => ({ aliases: {} }))
  const ready = $derived(Promise.all([lines, english]))
  const options = (file: LookupFile) => ({ lookup: file.aliases, concepts: file.grocery })
  // Canned and fresh tomatoes are two rows with one name, in different aisles.
  const key = (item: GroceryItem) => `${item.aisle}/${item.name}`

  // A tick belongs to this list: items no longer on it lose theirs, so next week's olive oil isn't pre-ticked.
  // Ticks stored by name alone (before concepts), or under a row name that has since changed,
  // move to the row now holding that ingredient.
  latest(
    () => ready,
    ([all, file]) => {
      // Without the English names the rows are not the real ones: keep every tick for later.
      if (!file.grocery && recipes.some((r) => r.concepts)) return
      const items = compileGroceryList(all.map((r) => ({ ...r, recipeId: r.id, multiplier: 1 })), options(file))
      const kept: Record<string, boolean> = {}
      for (const [k, on] of Object.entries(checked)) {
        if (!on) continue
        const slash = k.indexOf('/')
        const aisle = slash > 0 && k.slice(0, slash) in AISLE_LABELS ? k.slice(0, slash) : null
        const name = aisle ? k.slice(slash + 1) : k
        let found = items.filter((i) => i.name === name)
        if (!found.length) found = items.filter((i) => i.lines.some((line) => parseIngredient(line).name === name))
        if (aisle && found.some((i) => i.aisle === aisle)) found = found.filter((i) => i.aisle === aisle)
        if (new Set(found.map((i) => i.name)).size !== 1) continue
        for (const item of found) kept[key(item)] = true
      }
      if (JSON.stringify(kept) !== JSON.stringify(Object.fromEntries(Object.entries(checked).filter(([, on]) => on)))) checked = kept
    },
    () => { /* Preserve ticks on incomplete loads. The sheet offers a retry below. */ }
  )

  /** The stored amount in steps, snapped to the grid: a recipe's yield can change between crawls. */
  function steps(r: CatalogRecipe, by = 0): number {
    return Math.min(Math.max(Math.round((amounts[r.id] ?? 1) * perBatch(r)) + by, 1), MAX_BATCHES * perBatch(r))
  }

  const nudge = (r: CatalogRecipe, by: number) => setAmount(r.id, steps(r, by) / perBatch(r))

  function compile(all: { id: string; ingredients: string[]; parsedIngredients?: ParsedLine[]; contentLanguage?: string }[], file: LookupFile): [string, GroceryItem[]][] {
    const byId = new Map(recipes.map((r) => [r.id, r]))
    const multiplier = (id: string) => {
      const r = byId.get(id)
      return r ? steps(r) / perBatch(r) : 1
    }
    const items = compileGroceryList(all.filter((r) => !excluded.includes(r.id)).map((r) => ({ ...r, recipeId: r.id, multiplier: multiplier(r.id) })), { units: prefs.units, ...options(file) })
    const byAisle = new Map<string, GroceryItem[]>()
    for (const item of items) byAisle.set(item.aisle, [...(byAisle.get(item.aisle) ?? []), item])
    // Checked items sink to the bottom of their aisle, so what's left to grab stays on top.
    return [...byAisle].map(([aisle, list]) => [aisle, [...list].sort((a, b) => Number(!!checked[key(a)]) - Number(!!checked[key(b)]))])
  }

  const aisleLabel = (aisle: string) => AISLE_LABELS[aisle]?.() ?? m.aisle_other()
  const itemName = (item: GroceryItem) => displayGroceryName(item, pageLocale.code === BASE_LOCALE.code ? undefined : display.overlay ?? undefined, pageLocale.code)
  const itemAmount = (item: GroceryItem) => item.toTaste ? m.to_taste() : item.amounts.map((a) => formatGroceryAmount(a, display.overlay)).join(' + ')

  const canShare = typeof navigator.share === 'function'
  const copied = flash(2000)
  /** The list to copy by hand, when the clipboard refused it. */
  let manualText = $state('')

  /** The list as shown, minus what is already in the basket. */
  async function shareList() {
    const [all, file] = await ready
    const text = groceryListText({
      title: m.shopping_list(),
      aisles: compile(all, file).map(([aisle, items]) => ({ label: aisleLabel(aisle), items: items.map((item) => ({ name: itemName(item), amount: itemAmount(item), checked: !!checked[key(item)] })) })),
      recipesHeading: m.list_for(),
      recipes: rows.map((r) => ({ title: recipeTitle(r), excluded: excluded.includes(r.id) }))
    })
    if (canShare) {
      try {
        // Text only: a title is pasted above it by some apps, and the text already starts with one.
        return await navigator.share({ text })
      } catch (e) {
        // Closing the share sheet is a choice, not a failure.
        if ((e as DOMException).name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(text)
      copied.show()
    } catch {
      manualText = text
    }
  }
  const selectAll = (field: HTMLTextAreaElement) => { field.focus(); field.select() }
</script>

<dialog use:sheet class="sheet grocery-sheet" {onclose} aria-labelledby="grocery-title">
  <div class="sheet-body">
    <div class="sheet-top"><button class="close" onclick={(e) => closeSheet(e.currentTarget.closest('dialog'))} aria-label={m.close()}><Icon name="close" size={20} /></button></div>
    <h2 id="grocery-title">{m.shopping_list()}</h2>
    <details class="amounts">
      <summary class="meta"><span class="for">{m.list_recipes(countArgs(selected.length))}{adjusted ? m.adjusted_count(countArgs(adjusted)) : ''}</span> <span class="choose">{m.shop_choose()}</span></summary>
      <ul>
        {#each rows as r (r.id)}
          {@const n = steps(r)}
          <li>
            <label class="title"><input type="checkbox" checked={!excluded.includes(r.id)} onchange={() => toggleRecipe(r.id)} aria-label={m.shop_exclude({ title: recipeTitle(r) })} /> {recipeTitle(r)}</label>
            <span class="stepper">
              <button aria-disabled={n === 1} onclick={() => nudge(r, -1)} aria-label={m.fewer_servings({ title: recipeTitle(r) })}>−</button>
              <span class="value" aria-live="polite">{stepsLabel(r, n)}</span>
              <button aria-disabled={n === MAX_BATCHES * perBatch(r)} onclick={() => nudge(r, 1)} aria-label={m.more_servings({ title: recipeTitle(r) })}>+</button>
            </span>
          </li>
        {/each}
      </ul>
    </details>
    <div class="row units-row">
      <span class="label">{m.units()}</span>
      <UnitsToggle />
      <button class="text-btn uncheck" disabled={!anyChecked} onclick={() => (checked = {})}>{m.uncheck()}</button>
    </div>
    {#await ready}
      <p class="muted">{m.loading_ingredients()}</p>
    {:then [all, file]}
      {#if selected.length === 0}<p class="muted">{m.shop_empty()}</p>{/if}
      {#each compile(all, file) as [aisle, items] (aisle)}
        <h3 class="aisle">{aisleLabel(aisle)}</h3>
        <ul class="grocery" data-testid="grocery-list">
          {#each items as item (item.name)}
            <li animate:flip={{ duration: () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180, easing: cubicOut }}>
              <label class:done={checked[key(item)]}>
                <input type="checkbox" bind:checked={checked[key(item)]} />
                <span class="name">{itemName(item)}</span>
                <span class="amount">{itemAmount(item)}</span>
              </label>
            </li>
          {/each}
        </ul>
      {/each}
      <p class="muted small">{m.grocery_note()}</p>
      {#if selected.length}
        {#if manualText}
          <label class="share-link">
            <span class="muted small">{m.list_by_hand()}</span>
            <textarea readonly rows="8" value={manualText} use:selectAll onfocus={(e) => e.currentTarget.select()}></textarea>
          </label>
        {/if}
        <div class="sheet-footer">
          <button class="save share" class:copied={copied.on} onclick={shareList}>
            <span class="swap"><Icon name="share" size={18} /><Icon name="check" size={18} /></span>
            {canShare ? m.share_list() : m.copy_list()}
            <span class="bubble" aria-hidden="true">{m.list_copied()}</span>
          </button>
          <span class="visually-hidden" role="status">{copied.on ? m.list_copied() : ''}</span>
        </div>
      {/if}
    {:catch}
      <p class="muted" role="status">{m.grocery_error()}</p>
      <button class="text-btn" onclick={() => (lines = loadLines())}>{m.try_again()}</button>
    {/await}
  </div>
</dialog>
