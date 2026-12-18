import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { AboutSection } from './AboutSection';
import { GITHUB_REPO, TWITCH_EXTENSION_URLS } from '~/shared/constants';
import { defaultSettings } from '~/shared/settings';

let host: HTMLDivElement | undefined;

function mount(extensionUrl: string) {
  vi.stubGlobal('chrome', {
    runtime: { getURL: () => extensionUrl, getManifest: () => ({ version: '1.0.0' }) },
    permissions: { getAll: () => Promise.resolve({}) },
  });
  host = document.createElement('div');
  document.body.appendChild(host);
  render(<AboutSection />, host);
  return host;
}

afterEach(() => {
  if (host) render(null, host);
  host?.remove();
  host = undefined;
  vi.unstubAllGlobals();
});

const sisterLink = (el: HTMLElement) =>
  [...el.querySelectorAll<HTMLAnchorElement>('a')].find((a) => a.textContent?.trim() === 'Twitch Chat Translator');

// The owner asked for the sister extension to be named here, by its own name.
describe('About tab, the sister extension', () => {
  it('names Twitch Chat Translator and links its Chrome Web Store listing', () => {
    const el = mount('chrome-extension://abc/');
    expect(el.textContent).toContain('Also for Twitch');
    expect(sisterLink(el)?.href).toBe(TWITCH_EXTENSION_URLS.chrome);
  });

  it('sends a Firefox reader to its addons.mozilla.org listing instead', () => {
    const el = mount('moz-extension://abc/');
    expect(sisterLink(el)?.href).toBe(TWITCH_EXTENSION_URLS.firefox);
  });
});

// No statistics account exists for this product: the switch would change nothing.
describe('About tab, usage statistics', () => {
  it('offers no switch while nothing can be sent', () => {
    vi.stubGlobal('chrome', { runtime: { getURL: () => 'chrome-extension://abc/', getManifest: () => ({ version: '1.0.0' }) } });
    host = document.createElement('div');
    document.body.appendChild(host);
    render(<AboutSection settings={defaultSettings()} />, host);
    expect(host.textContent).toContain('Version');
    expect(host.textContent).not.toContain('Share anonymous usage statistics');
  });
});

// A copied tree links the changelog, privacy policy and issues of the repository it came from.
describe('About tab, links', () => {
  it('points changelog, repository, privacy policy and issues at this repository', () => {
    const hrefs = [...mount('chrome-extension://abc/').querySelectorAll<HTMLAnchorElement>('a')].map((a) => a.href);
    // The research card links other public repositories on purpose; only the Links card is held to this repository.
    const research = ['kct-detection-langue', 'twitch-chat-translator-request', 'kick-translator-research'];
    const github = hrefs.filter((h) => h.startsWith('https://github.com/') && !research.some((r) => h.includes(`/${r}`)));
    expect(github.filter((h) => !h.includes('/docs/'))).toHaveLength(4);
    for (const h of github) expect(h.startsWith(`https://github.com/${GITHUB_REPO}`)).toBe(true);
  });

  it('links the research repositories from the research card', () => {
    const hrefs = [...mount('chrome-extension://abc/').querySelectorAll<HTMLAnchorElement>('a')].map((a) => a.href);
    for (const r of ['kct-detection-langue', 'twitch-chat-translator-request', 'kick-translator-research'])
      expect(hrefs).toContain(`https://github.com/kilworks/${r}`);
  });
});
