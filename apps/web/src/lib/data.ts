import { shardOf, unpackCatalog, type Catalog, type GroceryConcepts, type IngredientLookup, type LanguageVocabulary, type ParsedLine } from '@vegdex/core'
import { BASE_LOCALE } from './locales'

const base = import.meta.env.BASE_URL

/** catalog.json as bytes, for the catalog worker to parse off the page's thread. */
export async function loadCatalogData(): Promise<ArrayBuffer> {
  const res = await fetch(`${base}data/catalog.json`)
  if (!res.ok) throw new Error(`Could not load recipes (HTTP ${res.status})`)
  return res.arrayBuffer()
}

/** Today's picks, a few kilobytes; null when the dataset predates it or it fails. */
export async function loadFirstPage(): Promise<Catalog | null> {
  try {
    const res = await fetch(`${base}data/first.json`)
    return res.ok ? unpackCatalog(await res.json()) : null
  } catch {
    return null
  }
}

export interface LookupFile {
  aliases: IngredientLookup
  /** English only: the shopping-list name and aisle per concept. */
  grocery?: GroceryConcepts
}

/** Requested after the catalog; contains only names of concepts used in that catalog. */
export async function loadLookup(language: string): Promise<LookupFile> {
  try {
    const res = await fetch(`${base}data/lookup/${language}.json`)
    if (!res.ok) throw new Error(`Could not load ingredient names (HTTP ${res.status})`)
    return await res.json()
  } catch (error) {
    if (navigator.onLine) throw error
    // An unvisited UI language must still browse the cached English catalog offline.
    return language === BASE_LOCALE.code ? { aliases: {} } : loadLookup(BASE_LOCALE.code)
  }
}

const suggestions = new Map<string, Promise<string[]>>()

/** Ingredient names the filter inputs suggest, most used first; empty when the dataset predates them or they fail. */
export function loadSuggestions(language: string): Promise<string[]> {
  let names = suggestions.get(language)
  if (!names) {
    names = fetch(`${base}data/suggest/${language}.json`).then((res) => (res.ok ? res.json() : [])).catch(() => {
      suggestions.delete(language)
      return []
    })
    suggestions.set(language, names)
  }
  return names
}

export interface RecipeDetails {
  ingredients: string[]
  parsedIngredients?: ParsedLine[]
}

const shards = new Map<number, Promise<Record<string, string[] | RecipeDetails>>>()

/** Original lines and parsed ingredients for one recipe, from its detail shard. */
export async function loadDetails(id: string): Promise<RecipeDetails> {
  const n = shardOf(id)
  let shard = shards.get(n)
  if (!shard) {
    shard = fetch(`${base}data/details/${String(n).padStart(2, '0')}.json`).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return r.json()
    })
    shard.catch(() => shards.delete(n))
    shards.set(n, shard)
  }
  const detail = (await shard)[id]
  const result = Array.isArray(detail) ? { ingredients: detail } : detail
  // A stale shard can be valid JSON but miss a recipe. Don't present an incomplete shopping list as done.
  if (!Array.isArray(result?.ingredients) || !result.ingredients.length) {
    if (shards.get(n) === shard) shards.delete(n)
    throw new Error('Recipe details unavailable')
  }
  return result
}

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const text = (value: unknown): value is string => typeof value === 'string' && !!value
const entries = <T>(value: unknown, valid: (v: unknown) => boolean): Record<string, T> =>
  record(value) ? Object.fromEntries(Object.entries(value).filter(([, v]) => valid(v))) as Record<string, T> : {}

/** Display vocabulary is optional: older builds and offline visits keep original text, and a malformed entry is dropped. */
export async function loadOverlay(language: string): Promise<LanguageVocabulary | null> {
  try {
    const res = await fetch(`${base}data/overlay/${language}.json`)
    if (!res.ok) return null
    const value = await res.json()
    if (value?.language !== language) return null
    return {
      language,
      titles: entries(value.titles, text),
      names: entries(value.names, (v) => record(v) && text(v.one) && text(v.other)),
      terms: entries(value.terms, (v) => text(v) || (record(v) && Object.values(v).every(text))),
      units: entries(value.units, (v) => Array.isArray(v) && v.length === 2 && v.every(text))
    }
  } catch {
    return null
  }
}
