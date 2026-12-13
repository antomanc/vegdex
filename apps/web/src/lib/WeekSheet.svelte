<script lang="ts">
  import type { CatalogRecipe, RecipeQuery } from '@vegdex/core'
  import { catalog, type Week } from './catalog-client'
  import { conceptName } from './concept-names.svelte'
  import { haptic } from './haptic'
  import { m, countArgs, formatNumber } from './i18n'
  import Icon from './Icon.svelte'
  import { formatMinutes } from './labels'
  import { latest } from './reactive/latest.svelte'
  import { closeSheet, sheet } from './sheet'
  import { saveAll, shopOnly } from './state.svelte'
  import { recipeTitle, titleLang } from './translations.svelte'

  let { query, sourceName, onopen, onlist, onclose }: {
    /** The cook's filters; the week draws its dinners from their matches. */
    query: RecipeQuery
    sourceName: (id: string) => string
    onopen: (recipe: CatalogRecipe) => void
    /** The week is saved: open the shopping list. */
    onlist: () => void
    onclose: () => void
  } = $props()

  const MIN = 3
  const MAX = 7
  /**
   * What the planner is asked: how many dinners, the ones the cook keeps (null fills a slot), and the ones
   * turned down this visit, which a swap never brings back. Only the cook's taps change it.
   */
  type Plan = { count: number; slots: (string | null)[]; avoid: string[] }
  let ask = $state.raw<Plan>({ count: 5, slots: [], avoid: [] })
  let answered = $state.raw<Plan | null>(null)
  let history = $state.raw<Plan[]>([])
  const busy = $derived(ask !== answered)
  let week = $state.raw<Week | null>(null)
  let failed = $state(false)

  latest(
    () => {
      const { count, slots, avoid } = ask
      return catalog.week($state.snapshot(query), count, slots, avoid)
    },
    (answer) => {
      answered = ask
      week = answer
      failed = false
    },
    () => {
      answered = ask
      failed = true
    }
  )

  const recipes = $derived(week?.recipes ?? [])
  const ids = $derived(recipes.map((r) => r.id))
  const stats = $derived(week?.stats)
  const shared = $derived((stats?.shared ?? []).slice(0, 6).map((s) => ({ ...s, name: conceptName(s.concept) })).filter((s) => s.name))

  // Pin the actual draw (including its order), not its random request. Keep this history local to the sheet.
  function change(plan: Plan) {
    history = [...history.slice(-9), { ...ask, slots: ids }]
    ask = plan
  }
  function undo() {
    const previous = history.at(-1)
    if (!previous || busy) return
    history = history.slice(0, -1)
    ask = previous
    haptic('select')
  }
  function swap(id: string) {
    if (busy) return
    haptic('select')
    change({ count: ask.count, slots: ids.map((s) => (s === id ? null : s)), avoid: [...ask.avoid, id] })
  }
  function reshuffle() {
    if (busy) return
    haptic('draw')
    change({ count: ask.count, slots: [], avoid: [...ask.avoid, ...ids] })
  }
  function resize(by: number) {
    const count = Math.min(Math.max(ask.count + by, MIN), MAX)
    if (!busy && !failed && count !== ask.count) change({ count, slots: ids.slice(0, count), avoid: ask.avoid })
  }
  function shop(dialog: HTMLDialogElement | null) {
    saveAll(ids)
    shopOnly(ids)
    haptic('save')
    closeSheet(dialog)
    onlist()
  }
</script>

<dialog use:sheet class="sheet week-sheet" aria-labelledby="week-title" {onclose}>
  <div class="sheet-body">
    <div class="sheet-top"><button class="close" onclick={(e) => closeSheet(e.currentTarget.closest('dialog'))} aria-label={m.close()}><Icon name="close" size={20} /></button></div>
    <h2 id="week-title">{m.week_title()}</h2>
    <p class="hint">{m.week_hint()}</p>

    <div class="week-count">
      <span class="label" id="week-count-label">{m.week_dinners_label()}</span>
      <span class="stepper" role="group" aria-labelledby="week-count-label">
        <button aria-disabled={busy || failed || ask.count === MIN} onclick={() => resize(-1)} aria-label={m.week_fewer()}>−</button>
        <span class="value" aria-live="polite">{m.week_dinners(countArgs(ask.count))}</span>
        <button aria-disabled={busy || failed || ask.count === MAX} onclick={() => resize(1)} aria-label={m.week_more()}>+</button>
      </span>
    </div>

    <div class="week-progress">
      <span role="status" aria-busy={busy}>
        {#if busy}
          {m.week_planning()}
        {:else if week && !failed}
          {m.week_ready({ found: formatNumber(ids.length), count: formatNumber(ask.count) })}
        {/if}
      </span>
      {#if history.length}
        <button class="text-btn" onclick={undo} aria-disabled={busy}>{m.week_undo()}</button>
      {/if}
    </div>

    {#if failed}
      <p class="muted" role="alert">{m.load_error()}</p>
      <button class="text-btn" onclick={() => (ask = { ...ask })} disabled={busy}>{m.try_again()}</button>
    {:else if week && !recipes.length}
      <p class="muted">{history.length ? m.week_exhausted() : m.week_none()}</p>
    {:else if week}
      {#if stats}
        <!-- The point of a planned week, in one line: one shop, fewer things. -->
        <p class="week-shop" data-testid="week-shop">
          <strong>{m.week_items(countArgs(stats.items))}</strong>
          {#if stats.separate > stats.items}<span class="muted">{m.week_instead({ count: formatNumber(stats.separate) })}</span>{/if}
        </p>
        {#if shared.length}
          <div class="week-shared-row">
            <span class="week-shared-label">{m.week_shared()}:</span>
            <ul class="week-shared" aria-label={m.week_shared()}>
              {#each shared as s (s.concept)}<li>{s.name} <span class="times">×{formatNumber(s.recipes)}</span></li>{/each}
            </ul>
          </div>
        {/if}
      {/if}
      <ol class="week-list" data-testid="week-list">
        {#each recipes as recipe, i (recipe.id)}
          <li class="week-row">
            <span class="day" aria-hidden="true">{formatNumber(i + 1)}</span>
            <button class="week-open" onclick={() => onopen(recipe)}>
              {#if recipe.image}<img src={recipe.image} alt="" loading="lazy" decoding="async" />{:else}<span class="week-thumb"></span>{/if}
              <span class="week-text">
                <span class="week-name" lang={titleLang(recipe)}>{recipeTitle(recipe)}</span>
                <span class="meta">{#if recipe.minutes}<span class="week-time">{formatMinutes(recipe.minutes)}</span>{' · '}{/if}{sourceName(recipe.source)}</span>
              </span>
            </button>
            <button class="week-swap" aria-disabled={busy} onclick={() => swap(recipe.id)} aria-label={m.week_swap({ title: recipeTitle(recipe) })} title={m.week_swap({ title: recipeTitle(recipe) })}>
              <Icon name="shuffle" size={18} />
            </button>
          </li>
        {/each}
      </ol>
    {/if}

    <div class="sheet-footer">
      <button class="text-btn" onclick={reshuffle} disabled={busy || failed || !recipes.length}>{m.week_new()}</button>
      <button class="cta" disabled={busy || failed || !recipes.length} onclick={(e) => shop(e.currentTarget.closest('dialog'))}>
        <Icon name="list" size={18} /> {m.week_shop()}
      </button>
    </div>
  </div>
</dialog>
