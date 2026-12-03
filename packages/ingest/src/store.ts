import type { Recipe } from '@vegdex/core';
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';

/** r = recipe, n = not a recipe, e = fetch error, b = blocked by robots */
export type UrlStatus = 'r' | 'n' | 'e' | 'b';

export interface UrlState {
  s: UrlStatus;
  /** Sitemap lastmod seen when fetched. */
  lm: string | null;
  /** Date checked (YYYY-MM-DD). */
  at: string;
  /** Consecutive errors. */
  err?: number;
  id?: string;
}

/** Everything the pipeline remembers between runs. Persisted as one gzip JSON file. */
export interface Store {
  version: 1;
  urls: Record<string, UrlState>;
  /** Every extracted recipe, vegan-checked or not: the check runs at emit time so it can be tuned. */
  recipes: Record<string, Recipe>;
}

/** A missing file is a fresh start; a file that is not a store throws, so a run never mistakes it for an empty one. */
export function loadStore(file: string): Store {
  if (!fs.existsSync(file)) return { version: 1, urls: {}, recipes: {} };
  return readStore(file);
}

/** Read and check a store file: gzip (by extension) of a v1 JSON store with `urls` and `recipes` maps. */
export function readStore(file: string): Store {
  const raw = fs.readFileSync(file);
  let json: string;
  try {
    json = file.endsWith('.gz') ? gunzipSync(raw).toString('utf8') : raw.toString('utf8');
  } catch (err) {
    throw new Error(`${file} is not valid gzip: ${(err as Error).message}`);
  }
  let store: unknown;
  try {
    store = JSON.parse(json);
  } catch (err) {
    throw new Error(`${file} is not valid JSON: ${(err as Error).message}`);
  }
  const isMap = (v: unknown) => typeof v === 'object' && v !== null && !Array.isArray(v);
  const s = store as Partial<Store> | null;
  if (!isMap(s) || s!.version !== 1 || !isMap(s!.urls) || !isMap(s!.recipes))
    throw new Error(`${file} is not a v1 store with urls and recipes maps`);
  return s as Store;
}

export function saveStore(file: string, store: Store): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const json = JSON.stringify(store);
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, file.endsWith('.gz') ? gzipSync(json) : json);
  fs.renameSync(tmp, file);
}
