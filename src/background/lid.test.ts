import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { classifyLine, resetLidCache } from './lid';

const BIN_PATH = resolve(import.meta.dirname, '../../public/lid/st3all-lin.bin');
const rawBytes = readFileSync(BIN_PATH);

describe('service worker LID loader', () => {
  const origFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = origFetch;
    vi.unstubAllGlobals();
    resetLidCache();
  });

  it('fetches public/lid/st3all-lin.bin once and classifies lines across calls', async () => {
    vi.stubGlobal('chrome', {
      runtime: { getURL: (p: string) => `chrome-extension://id/${p}` },
    });
    const fetchSpy = vi.fn(async () => new Response(rawBytes, { status: 200 }));
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const a = await classifyLine('je ne sais pas ce qu il fait');
    const b = await classifyLine('no se que esta haciendo este tio');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith('chrome-extension://id/lid/st3all-lin.bin');
    expect(a?.lang).toBe('fr');
    expect(a?.p ?? 0).toBeGreaterThanOrEqual(0.9);
    expect(b?.lang).toBe('es');
  });

  it('fails open to undefined when weights cannot be fetched or are corrupt', async () => {
    vi.stubGlobal('chrome', {
      runtime: { getURL: (p: string) => `chrome-extension://id/${p}` },
    });
    globalThis.fetch = vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { status: 200 })) as unknown as typeof fetch;
    expect(await classifyLine('bonjour tout le monde')).toBeUndefined();
  });
});
