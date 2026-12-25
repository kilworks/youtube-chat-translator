import { render } from 'preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings, type Settings } from '~/shared/settings';

/** What DeepL says, by key. A refused key or an unreachable DeepL comes back as 0 / 0. */
const accounts: Record<string, number> = { 'first:fx': 1000, 'second:fx': 2000 };
let saved = '';
const send = vi.fn(async (m: { type: string }) =>
  m.type === 'deepl.usage'
    ? { type: 'deepl.usage', payload: { configured: true, count: accounts[saved] ?? 0, limit: accounts[saved] ? 500_000 : 0 } }
    : { type: 'none' },
);
vi.mock('~/shared/messages', () => ({ send }));
const { ProviderSection } = await import('./ProviderSection');

let host: HTMLDivElement;
async function show(over: Partial<Settings>): Promise<string> {
  saved = over.deeplApiKey ?? '';
  render(<ProviderSection settings={{ ...defaultSettings(), ...over }} providers={[]} onPatch={() => {}} />, host);
  // Preact runs effects after a frame; the question waits for the typing to stop.
  await vi.advanceTimersByTimeAsync(2000);
  return host.textContent ?? '';
}

beforeEach(() => {
  vi.useFakeTimers();
  send.mockClear();
  host = document.createElement('div');
  document.body.append(host);
});
afterEach(() => {
  render(null, host);
  host.remove();
  vi.useRealTimers();
});

describe('the DeepL allowance in the options', () => {
  it('shows nothing rather than "0 / 0" when DeepL did not say', async () => {
    expect(await show({ deeplApiKey: 'wrong' })).not.toContain('characters used');
  });

  it('follows the key', async () => {
    expect(await show({ deeplApiKey: 'first:fx' })).toContain((1000).toLocaleString());
    expect(await show({ deeplApiKey: 'second:fx' })).toContain((2000).toLocaleString());
    expect(await show({ deeplApiKey: 'wrong' })).not.toContain('characters used');
  });

  // DeepL's free plan gives its characters once, not each month, and the numbers
  // are DeepL's own count for the key: the extension counts no month.
  it('names no month next to the numbers', async () => {
    const text = await show({ deeplApiKey: 'first:fx' });
    expect(text).toContain('characters used');
    expect(text).not.toMatch(/month/i);
  });

  it('asks once for a key typed letter by letter', async () => {
    for (const k of ['s', 'se', 'sec', 'second:fx']) {
      saved = k;
      render(<ProviderSection settings={{ ...defaultSettings(), deeplApiKey: k }} providers={[]} onPatch={() => {}} />, host);
      await vi.advanceTimersByTimeAsync(100);
    }
    await vi.advanceTimersByTimeAsync(2000);
    expect(send.mock.calls.filter(([m]) => m.type === 'deepl.usage')).toHaveLength(1);
    expect(host.textContent).toContain('characters used');
  });
});
