<script lang="ts">
  import { m } from './i18n'
  import { conflictingIngredients, filters } from './state.svelte'

  const overlap = $derived(conflictingIngredients())

  // Never drop an exclusion when offering a way out of a contradictory search.
  function keepExcluded() {
    filters.include = filters.include.filter((item) => !overlap.includes(item))
  }
</script>

{#if overlap.length}
  <div class="ingredient-conflict">
    <p role="status">{m.conflicting_ingredients({ names: overlap.join(', ') })}</p>
    <button class="text-btn" onclick={keepExcluded}>{m.keep_excluded()}</button>
  </div>
{/if}
