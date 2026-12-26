import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings } from '~/shared/settings';
import { youtubeChat } from './youtubeFixtures';
import type { Settings } from '~/shared/settings';

/**
 * Arriving on a channel with a remembered language must not write it into the
 * global targetLang: that setting is shared by every open tab, and the write
 * retranslated the other tabs into this channel's language.
 */
const patches: Partial<Settings>[] = [];

vi.mock('~/shared/settingsClient', () => ({
  fetchSettings: () =>
    Promise.resolve({
      ...defaultSettings(),
      enabled: true,
      targetLang: 'fr',
      rememberChannelLang: true,
      channelLangs: { chaine00001: 'es' },
    }),
  patchSettings: (p: Partial<Settings>) => {
    patches.push(p);
    return Promise.resolve(defaultSettings());
  },
  watchSettings: () => () => undefined,
}));
vi.mock('./kickApi', async (orig) => ({
  ...(await orig<object>()),
  fetchChannelLangIso: () => Promise.resolve(undefined),
}));
const vues: string[] = [];
vi.mock('./pipeline', () => ({
  TranslationPipeline: class {
    setChannelLang(): void {}
    dispose(): void {}
    updateSettings(s: Settings): void {
      vues.push(s.targetLang);
    }
    resetLangBlocked(): void {}
    reapplyBlocked(): void {}
    onWordlessRow(): void {}
    recentDecisions(): unknown[] {
      return [];
    }
    onDomMessage(): Promise<void> {
      return Promise.resolve();
    }
  },
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('remembered language per channel', () => {
  it('reads the channel in its language without touching the global one', async () => {
    vi.stubGlobal('chrome', {
      runtime: { id: 'kt', onMessage: { addListener: () => undefined }, getURL: (p: string) => p },
    });
    history.replaceState(null, '', '/live_chat?is_popout=1&v=chaine00001');
    document.body.innerHTML = youtubeChat('');
    vi.resetModules();
    await import('./index');
    await new Promise((ok) => setTimeout(ok, 50));
    expect(patches.filter((p) => 'targetLang' in p)).toEqual([]);
    expect(vues.at(-1)).toBe('es');
    // The route poll outlived the test and read a `chrome` already gone: an
    // uncaught ReferenceError that failed the whole run whenever the machine was slow.
    vi.unstubAllGlobals();
    await new Promise((ok) => setTimeout(ok, 600));
  });
});
