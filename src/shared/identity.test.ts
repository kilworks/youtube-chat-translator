import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CHROME_STORE_ID,
  EXT_NAME,
  FIREFOX_ADDON_ID,
  GA_API_SECRET,
  GA_MEASUREMENT_ID,
  GITHUB_REPO,
} from './constants';
import { defaultSettings } from './settings';

// The tree was copied from Douyin Chat Translator, itself from Twitch: any id left over would
// send this product's updates, store links or statistics to a sister listing.
describe('YouTube identity', () => {
  it('names itself and points at its own repository', () => {
    expect(EXT_NAME).toBe('Chat Translator for YouTube');
    expect(GITHUB_REPO).toBe('kilworks/youtube-chat-translator');
    expect(FIREFOX_ADDON_ID).toBe('youtube-translator@pkkls.dev');
    expect(CHROME_STORE_ID).toBe('fmalmjidgfikhcmgkcoicfgeopcnabhp');
  });

  it('points at no sister listing', () => {
    const sisters = [...readFileSync('scripts/stores/sisters.mjs', 'utf8').matchAll(/^\s*'([^']+)',/gm)].map((m) => m[1] ?? '');
    expect(sisters.length).toBeGreaterThan(8);
    for (const v of [CHROME_STORE_ID, FIREFOX_ADDON_ID, GITHUB_REPO]) {
      expect(sisters.filter((id) => String(v).includes(id))).toEqual([]);
    }
  });

  it('ships no usage statistics stream', () => {
    expect(GA_MEASUREMENT_ID).toBe('');
    expect(GA_API_SECRET).toBe('');
  });

  it('does not ask the reader to share statistics that go nowhere', () => {
    expect(defaultSettings()).toMatchObject({ usageStats: false, usageStatsAsked: true });
  });

  it('starts at 1.0.0 under its own package name', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { name: string; version: string };
    expect(pkg.name).toBe('youtube-chat-translator');
    expect(pkg.version).toBe('1.0.0');
  });
});
