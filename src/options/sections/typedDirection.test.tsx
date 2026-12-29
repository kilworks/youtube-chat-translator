import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import type { VNode } from 'preact';
import { defaultSettings } from '~/shared/settings';

/**
 * In an Arabic, Hebrew or Persian interface the page runs right to left, and a
 * box that inherits it shows "!fish" as "fish!" and "viewbot*" as "*viewbot".
 * What was typed, or said in the chat, takes its own direction.
 */
const decisions = [{ at: 1, text: '!مرحبا بالجميع', outcome: 'translated' }];
vi.mock('~/shared/messages', () => ({ send: vi.fn(async () => ({ type: 'noop' })) }));

const { FilterSection } = await import('./FilterSection');
const { DebugSection } = await import('./DebugSection');
const { ProviderSection } = await import('./ProviderSection');

let host: HTMLDivElement | undefined;

function mount(node: VNode): HTMLDivElement {
  host = document.createElement('div');
  document.body.appendChild(host);
  render(node, host);
  return host;
}

afterEach(() => {
  if (host) render(null, host);
  host?.remove();
  host = undefined;
  vi.unstubAllGlobals();
});

const textareas = (el: HTMLElement) => [...el.querySelectorAll('textarea')];

describe('a list typed in a right-to-left interface', () => {
  it('reads in the direction of its own text', () => {
    const settings = { ...defaultSettings(), blockedKeywords: ['!fish', 'viewbot*'], glossary: ['kusa -> lol'], blacklistUsers: ['some_user'] };
    const filled = textareas(mount(<FilterSection settings={settings} onPatch={() => {}} />)).filter((t) => t.value);
    expect(filled).toHaveLength(3);
    for (const t of filled) expect(t.getAttribute('dir')).toBe('auto');
  });

  // An empty box keeps the page's direction, so the translated placeholder stays on its side.
  it('leaves an empty one to the page', () => {
    for (const t of textareas(mount(<FilterSection settings={defaultSettings()} onPatch={() => {}} />))) {
      expect(t.getAttribute('dir')).toBeNull();
    }
  });

  it('keeps addresses and keys left to right', () => {
    const settings = { ...defaultSettings(), providerOrder: ['deepl', 'mymemory', 'lingva'] as const, deeplApiKey: 'abc:fx' };
    const el = mount(<ProviderSection settings={{ ...settings, providerOrder: [...settings.providerOrder] }} providers={[]} onPatch={() => {}} />);
    const inputs = [...el.querySelectorAll<HTMLInputElement>('input[type=password], input[type=email], input[type=url]')];
    expect(inputs).toHaveLength(3);
    for (const i of inputs) expect(i.getAttribute('dir')).toBe('ltr');
  });
});

describe('the last decisions', () => {
  it('shows each chat line in the direction it was written', async () => {
    vi.stubGlobal('chrome', {
      tabs: {
        query: vi.fn(async () => [{ id: 1 }]),
        sendMessage: vi.fn(async () => ({ type: 'debug.decisions', payload: decisions })),
      },
    });
    const el = mount(<DebugSection />);
    el.querySelector('button')!.click();
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
    expect(el.querySelector('td[title]')!.getAttribute('dir')).toBe('auto');
  });

  it.each([['en', /[AP]M$/], ['fr', /^\d\d:\d\d:\d\d$/]])('writes the time as the interface language does (%s)', async (uiLang, as) => {
    vi.stubGlobal('chrome', {
      tabs: {
        query: vi.fn(async () => [{ id: 1 }]),
        sendMessage: vi.fn(async () => ({ type: 'debug.decisions', payload: decisions })),
      },
    });
    const el = mount(<DebugSection uiLang={uiLang} />);
    el.querySelector('button')!.click();
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
    expect(el.querySelector('td')!.textContent!.trim()).toMatch(as);
  });
});
