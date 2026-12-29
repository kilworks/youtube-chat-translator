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

// The other per-line path: the group reply does not line up, so every line is asked alone, up to
// forty calls. Refusals there are throttling, and an answered line beside them hid it.
it('rests Google when it refuses lines asked one by one, and keeps the ones it answered', async () => {
  let google = 0;
  globalThis.fetch = vi.fn(async (url: string) => {
    const u = new URL(url);
    if (u.host.includes('mymemory')) {
      return new Response(JSON.stringify({ responseData: { translatedText: 'deux' }, responseStatus: 200 }), { status: 200 });
    }
    google += 1;
    if (!u.pathname.endsWith('/single')) return new Response(JSON.stringify([['one answer for three lines', 'en']]), { status: 200 });
    const q = u.searchParams.get('q');
    if (q === 'line two') return new Response('', { status: 429 });
    return new Response(JSON.stringify([[[`T:${q}`, q, null, null, 1]], null, 'en']), { status: 200 });
  }) as unknown as typeof fetch;

  const lines = ['line one', 'line two', 'line three'].map((text, i) => ({ messageId: `${i}`, text, targetLang: 'fr' }));
  const settings = { ...defaultSettings(), providerOrder: ['google', 'mymemory'] as ('google' | 'mymemory')[] };
  const out = await translateGroup(lines, settings, 2);
  expect(out.map((o) => (o.ok ? `${o.result.provider} ${o.result.translatedText}` : o.error.code))).toEqual([
    'google T:line one',
    'mymemory deux',
    'google T:line three',
  ]);

  const before = google;
  await translateGroup([lines[0]!, lines[2]!], settings, 2);
  expect(google, 'Google was asked again at once').toBe(before);
});

// A line Google has nothing to say about comes back blank with a 200. Beside answered lines that is
// about the line; it used to rest Google for every chat.
it.each([
  ['a blank answer', false],
  ['a refusal, then a blank from the other client', true],
])('asked one by one, %s among answered lines rests Google: %s', async (_, refusedFirst) => {
  vi.resetModules();
  const { translateGroup: fresh } = await import('./index');
  let refused = false;
  let google = 0;
  globalThis.fetch = vi.fn(async (url: string) => {
    const u = new URL(url);
    if (u.host.includes('mymemory')) {
      return new Response(JSON.stringify({ responseData: { translatedText: 'deux' }, responseStatus: 200 }), { status: 200 });
    }
    google += 1;
    if (!u.pathname.endsWith('/single')) return new Response(JSON.stringify([['one answer for three lines', 'en']]), { status: 200 });
    const q = u.searchParams.get('q');
    if (refusedFirst && q === 'line two' && !refused) {
      refused = true;
      return new Response('', { status: 429 });
    }
    return new Response(JSON.stringify([[[q === 'line two' ? '' : `T:${q}`, q, null, null, 1]], null, 'en']), { status: 200 });
  }) as unknown as typeof fetch;

  const lines = ['line one', 'line two', 'line three'].map((text, i) => ({ messageId: `${i}`, text, targetLang: 'fr' }));
  const settings = { ...defaultSettings(), providerOrder: ['google', 'mymemory'] as ('google' | 'mymemory')[] };
  const out = await fresh(lines, settings, 2);
  expect(out.map((o) => (o.ok ? o.result.provider : o.error.code))).toEqual(['google', 'mymemory', 'google']);

  const before = google;
  await fresh([lines[0]!, lines[2]!], settings, 2);
  expect(google === before).toBe(refusedFirst);
});

// The group endpoint answers nothing at all, one line asked alone is answered, and the others are refused:
// no group reply vouches for Google there, and it was asked again at once.
it('rests Google when it refuses the lines left alone by a blank group', async () => {
  vi.resetModules();
  const { translateGroup: fresh } = await import('./index');
  let google = 0;
  globalThis.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const u = new URL(url);
    if (u.host.includes('mymemory')) {
      return new Response(JSON.stringify({ responseData: { translatedText: 'deux' }, responseStatus: 200 }), { status: 200 });
    }
    google += 1;
    if (!u.pathname.endsWith('/single')) {
      const q = (init?.body as URLSearchParams).getAll('q');
      return new Response(JSON.stringify(q.map(() => ['', 'en'])), { status: 200 });
    }
    const q = u.searchParams.get('q');
    if (q !== 'line one') return new Response('', { status: 429 });
    return new Response(JSON.stringify([[[`T:${q}`, q, null, null, 1]], null, 'en']), { status: 200 });
  }) as unknown as typeof fetch;

  const lines = ['line one', 'line two', 'line three'].map((text, i) => ({ messageId: `${i}`, text, targetLang: 'fr' }));
  const settings = { ...defaultSettings(), providerOrder: ['google', 'mymemory'] as ('google' | 'mymemory')[] };
  const out = await fresh(lines, settings, 2);
  expect(out.map((o) => (o.ok ? o.result.provider : o.error.code))).toEqual(['google', 'mymemory', 'mymemory']);

  const before = google;
  await fresh(lines, settings, 2);
  expect(google, 'Google was asked again at once').toBe(before);
});
