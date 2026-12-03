import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { publishStore, restoreStore, type GhRunner } from '../src/release';

function fakeGh(fail: (args: string[]) => boolean = () => false) {
  const calls: { args: string[]; stdio?: string }[] = [];
  const gh: GhRunner = (args, stdio) => {
    calls.push({ args, stdio });
    if (fail(args)) throw new Error(`gh ${args.join(' ')} failed`);
  };
  return { gh, calls };
}

/** A store directory shaped like `.data/` after an emit. */
function emitted(assets: string[]): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vegdex-release-'));
  for (const asset of ['store.json.gz', 'excluded.json', ...assets]) fs.writeFileSync(path.join(dir, asset), '{}');
  return path.join(dir, 'store.json.gz');
}

describe('Data release', () => {
  it('creates the release when the data release is missing, uploads the run outputs and deploys without a crawl', () => {
    const store = emitted(['crawl-report.json']);
    const { gh, calls } = fakeGh((args) => args[0] === 'release' && args[1] === 'view');
    publishStore(store, gh);
    expect(calls.map((c) => c.args.slice(0, 2))).toEqual([
      ['release', 'view'],
      ['release', 'create'],
      ['release', 'upload'],
      ['workflow', 'run']
    ]);
    expect(calls[0]!.stdio).toBe('ignore');
    expect(calls[2]!.args).toEqual(['release', 'upload', 'data', '--clobber', store,
      path.join(path.dirname(store), 'excluded.json'), path.join(path.dirname(store), 'crawl-report.json')]);
    expect(calls[3]!.args).toEqual(['workflow', 'run', 'daily.yml', '-f', 'crawl=false']);
  });

  it('stops before uploading when the release cannot be created', () => {
    const store = emitted([]);
    const { gh, calls } = fakeGh((args) => args[1] === 'view' || args[1] === 'create');
    expect(() => publishStore(store, gh)).toThrow();
    expect(calls.map((c) => c.args[1])).toEqual(['view', 'create']);
  });

  it('stops before dispatching when the upload fails', () => {
    const store = emitted([]);
    const { gh, calls } = fakeGh((args) => args[1] === 'upload');
    expect(() => publishStore(store, gh)).toThrow();
    expect(calls.map((c) => c.args[1])).toEqual(['view', 'upload']);
  });

  it('leaves the release alone when it exists and uploads without a report when there is none', () => {
    const store = emitted([]);
    const { gh, calls } = fakeGh();
    publishStore(store, gh);
    expect(calls.map((c) => c.args[1])).toEqual(['view', 'upload', 'run']);
    expect(calls[1]!.args.some((arg) => arg.endsWith('crawl-report.json'))).toBe(false);
  });

  it('refuses a store the workflow would not restore', () => {
    const { gh, calls } = fakeGh();
    expect(() => publishStore('/tmp/data/custom.gz', gh)).toThrow(/store\.json\.gz/);
    expect(calls).toEqual([]);
  });
});

/** A gh whose `release download` writes each queued body (or fails on null) into the --dir it is given. */
function fakeDownloads(bodies: (Buffer | null)[]) {
  const calls: { args: string[]; timeoutMs?: number }[] = [];
  const gh: GhRunner = (args, _stdio, timeoutMs) => {
    calls.push({ args, timeoutMs });
    const body = bodies.shift();
    if (!body) throw new Error('HTTP 502');
    fs.writeFileSync(path.join(args[args.indexOf('--dir') + 1]!, 'store.json.gz'), body);
  };
  return { gh, calls };
}

const valid = gzipSync(JSON.stringify({ version: 1, urls: { 'https://a/': { s: 'r', lm: null, at: '2026-12-01' } }, recipes: { a: { id: 'a' } } }));

describe('Store restore', () => {
  function target() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vegdex-restore-'));
    return path.join(dir, 'nested', 'store.json.gz');
  }
  const opts = { wait: async () => {}, log: () => {} };

  it('restores a valid store on the first attempt, with a timeout, and leaves no temporary files', async () => {
    const store = target();
    const { gh, calls } = fakeDownloads([valid]);
    await restoreStore(store, { ...opts, gh });
    expect(fs.readFileSync(store)).toEqual(valid);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.timeoutMs).toBeGreaterThan(0);
    expect(fs.readdirSync(path.dirname(store))).toEqual(['store.json.gz']);
  });

  it('retries after a transient failure', async () => {
    const store = target();
    const { gh, calls } = fakeDownloads([null, valid]);
    await restoreStore(store, { ...opts, gh });
    expect(calls).toHaveLength(2);
    expect(fs.readFileSync(store)).toEqual(valid);
  });

  for (const [name, body] of [
    ['an unavailable download', null],
    ['a corrupt gzip', Buffer.from('not gzip')],
    ['JSON that is not a store', gzipSync(JSON.stringify({ version: 1, urls: {}, recipes: [] }))]
  ] as const) {
    it(`fails after every attempt on ${name} and keeps the store it had`, async () => {
      const store = target();
      fs.mkdirSync(path.dirname(store), { recursive: true });
      fs.writeFileSync(store, 'previous');
      const { gh, calls } = fakeDownloads([body, body, body]);
      await expect(restoreStore(store, { ...opts, gh, attempts: 3 })).rejects.toThrow(/after 3 attempts/);
      expect(calls).toHaveLength(3);
      expect(fs.readFileSync(store, 'utf8')).toBe('previous');
      expect(fs.readdirSync(path.dirname(store))).toEqual(['store.json.gz']);
    });
  }
});
