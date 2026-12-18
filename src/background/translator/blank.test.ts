import { afterEach, expect, it, vi } from 'vitest';
import { defaultSettings } from '~/shared/settings';
import { translateGroup } from './index';

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

// Google leaves a line of a group blank now and then (28 of 7910 real lines), and asked alone it
// can refuse. That one refusal used to throw away the whole group and put Google on cooldown.
it('keeps the group when one blank line is refused, and hands that line to the next service', async () => {
  const seen: string[] = [];
  globalThis.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const u = new URL(url);
    if (u.host.includes('mymemory')) {
      seen.push(`mymemory:${u.searchParams.get('q')}`);
      return new Response(JSON.stringify({ responseData: { translatedText: 'deux' }, responseStatus: 200 }), { status: 200 });
    }
    if (u.pathname.endsWith('/single')) {
      seen.push(`single:${u.searchParams.get('q')}`);
      return new Response('', { status: 429 });
    }
    const q = (init?.body as URLSearchParams).getAll('q');
    seen.push(`group:${q.length}`);
    return new Response(JSON.stringify(q.map((l) => [l === 'line two' ? '' : `T:${l}`, 'en'])), { status: 200 });
  }) as unknown as typeof fetch;

  const lines = ['line one', 'line two', 'line three'].map((text, i) => ({ messageId: `${i}`, text, targetLang: 'fr' }));
  const settings = { ...defaultSettings(), providerOrder: ['google', 'mymemory'] as ('google' | 'mymemory')[] };
  const out = await translateGroup(lines, settings, 2);

  expect(out.map((o) => (o.ok ? `${o.result.provider} ${o.result.translatedText}` : o.error.code))).toEqual([
    'google T:line one',
    'mymemory deux',
    'google T:line three',
  ]);
  expect(seen.filter((s) => s.startsWith('mymemory'))).toEqual(['mymemory:line two']);
  // Google answered, so it is asked first again.
  await translateGroup([lines[0]!, lines[2]!], settings, 2);
  expect(seen.at(-1)).toBe('group:2');
});
