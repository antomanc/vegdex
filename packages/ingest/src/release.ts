import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { readStore } from './store';

/** Process boundary: tests replace gh, never the release logic. */
export type GhRunner = (args: string[], stdio?: 'inherit' | 'ignore', timeoutMs?: number) => void;
export const runGh: GhRunner = (args, stdio = 'inherit', timeout) => execFileSync('gh', args, { stdio, timeout });

/** The asset name daily.yml restores; a store under any other name is a different file to the workflow. */
export const STORE_ASSET = 'store.json.gz';

export interface RestoreOptions {
  gh?: GhRunner;
  attempts?: number;
  timeoutMs?: number;
  /** Pause before retry n (1-based). */
  wait?: (retry: number) => Promise<unknown>;
  log?: (msg: string) => void;
}

/**
 * Fetch the crawl state the daily workflow last saved into the path this run reads (#118).
 * Each attempt downloads beside the target and is checked before it replaces anything,
 * so a failed, corrupt or malformed download never becomes an empty store; after the last attempt it throws.
 */
export async function restoreStore(store: string, opts: RestoreOptions = {}): Promise<void> {
  const { gh = runGh, attempts = 3, timeoutMs = 180_000, wait = (n) => sleep(10_000 * n), log = console.log } = opts;
  const dir = path.dirname(store);
  fs.mkdirSync(dir, { recursive: true });
  let last: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    if (attempt > 1) await wait(attempt - 1);
    const tmp = fs.mkdtempSync(path.join(dir, '.restore-'));
    try {
      gh(['release', 'download', 'data', '--pattern', STORE_ASSET, '--dir', tmp], 'inherit', timeoutMs);
      const file = path.join(tmp, STORE_ASSET);
      if (!fs.existsSync(file)) throw new Error(`the data release has no ${STORE_ASSET}`);
      const { urls, recipes } = readStore(file);
      fs.renameSync(file, store);
      log(`restored ${Object.keys(recipes).length} recipes and ${Object.keys(urls).length} urls`);
      return;
    } catch (err) {
      last = err;
      log(`restore attempt ${attempt}/${attempts} failed: ${(err as Error).message}`);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
  throw new Error(`could not restore ${STORE_ASSET} from the data release after ${attempts} attempts: ${(last as Error).message}`);
}

/** Upload a locally emitted store and deploy from it, without crawling again. */
export function publishStore(store: string, gh: GhRunner = runGh): void {
  if (path.basename(store) !== STORE_ASSET)
    throw new Error(`--publish needs --store to end in ${STORE_ASSET} (the asset daily.yml restores), not ${path.basename(store)}`);
  const dir = path.dirname(store);
  try {
    gh(['release', 'view', 'data'], 'ignore');
  } catch {
    gh(['release', 'create', 'data', '--title', 'Crawl state',
      '--notes', 'Ingest store used by the daily workflow. Not a software release.']);
  }
  const report = path.join(dir, 'crawl-report.json');
  const assets = [store, path.join(dir, 'excluded.json'), ...(fs.existsSync(report) ? [report] : [])];
  gh(['release', 'upload', 'data', '--clobber', ...assets]);
  gh(['workflow', 'run', 'daily.yml', '-f', 'crawl=false']);
}
