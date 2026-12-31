import { afterEach, describe, expect, it, vi } from 'vitest';
import { localEngine } from './localEngine';

// The engine is a module singleton with no reset, so each test uses its own
// language pair rather than trying to clear shared state.
function stubTranslator(availability: string, translate?: (t: string) => Promise<string>) {
  vi.stubGlobal('Translator', {
    availability: () => Promise.resolve(availability),
    create: () => Promise.resolve({ translate: translate ?? ((t: string) => Promise.resolve(`[${t}]`)) }),
  });
}

describe('localEngine', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reports absent when the browser has no Translator API', () => {
    vi.unstubAllGlobals();
    expect(localEngine.present()).toBe(false);
  });

  it('treats regional variants as the same pair', async () => {
    stubTranslator('available');
    await localEngine.probe('pt-BR', 'EN-US');
    expect(localEngine.stateOf('pt', 'en')).toBe('available');
    expect(localEngine.isReady('PT', 'en')).toBe(true);
  });

  it('ignores pairs that cannot be translated on device', () => {
    stubTranslator('available');
    localEngine.noteSeen('auto', 'de');
    localEngine.noteSeen('und', 'de');
    localEngine.noteSeen('de', 'de');
    localEngine.noteSeen('', 'de');
    // No probe was issued for any of them.
    expect(localEngine.stateOf('auto', 'de')).toBe('unknown');
    expect(localEngine.stateOf('und', 'de')).toBe('unknown');
    expect(localEngine.hasReadyForTarget('de')).toBe(false);
  });

  it('marks a pair unavailable when availability throws', async () => {
    vi.stubGlobal('Translator', {
      availability: () => Promise.reject(new Error('boom')),
      create: () => Promise.reject(new Error('boom')),
    });
    await localEngine.probe('sv', 'fi');
    expect(localEngine.stateOf('sv', 'fi')).toBe('unavailable');
  });

  // Only pairs actually seen in chat are offered, so probing a pair is not enough
  // on its own to put it in front of the user.
  it('lists only pairs seen in chat that a user gesture could enable', async () => {
    stubTranslator('downloadable');
    await localEngine.probe('is', 'mt');
    expect(localEngine.downloadablePairs()).not.toContainEqual({ src: 'is', tgt: 'mt' });

    localEngine.noteSeen('nl', 'da');
    await localEngine.probe('nl', 'da');
    expect(localEngine.downloadablePairs()).toContainEqual({ src: 'nl', tgt: 'da' });
  });

  it('refuses to translate a pair that is not downloaded, so the caller can use the cloud', async () => {
    stubTranslator('downloadable');
    await localEngine.probe('el', 'hu');
    await expect(localEngine.translate('el', 'hu', 'x')).rejects.toThrow('not_ready');
  });

  it('translates once the pair is available', async () => {
    stubTranslator('available');
    await localEngine.probe('ro', 'sk');
    await expect(localEngine.translate('ro', 'sk', 'buna')).resolves.toBe('[buna]');
  });

  it('rejects a blank on-device result instead of showing an empty translation', async () => {
    stubTranslator('available', () => Promise.resolve('   '));
    await localEngine.probe('lt', 'lv');
    await expect(localEngine.translate('lt', 'lv', 'x')).rejects.toThrow('empty');
  });

  it('notifies listeners when a probe changes state', async () => {
    stubTranslator('available');
    const seen = vi.fn();
    const off = localEngine.onChange(seen);
    await localEngine.probe('et', 'bg');
    off();
    expect(seen).toHaveBeenCalled();
  });

  // Chrome's Translator lists `zh-Hant` beside `zh`. Cut at the hyphen, a zh-tw
  // reader got simplified characters from the device where the cloud answers zh-TW.
  it('asks the API for traditional Chinese by its own tag', async () => {
    const asked: string[] = [];
    vi.stubGlobal('Translator', {
      availability: (o: { sourceLanguage: string; targetLanguage: string }) => {
        asked.push(`${o.sourceLanguage}>${o.targetLanguage}`);
        return Promise.resolve('available');
      },
      create: () => Promise.resolve({ translate: (t: string) => Promise.resolve(t) }),
    });
    await localEngine.probe('ja', 'zh-TW');
    await localEngine.probe('zh-tw', 'uk');
    await localEngine.probe('ja', 'zh');
    expect(asked).toEqual(['ja>zh-Hant', 'zh-Hant>uk', 'ja>zh']);
  });

  it('treats simplified to traditional as a pair, not as the same language', async () => {
    stubTranslator('downloadable');
    localEngine.noteSeen('zh', 'zh-tw');
    await localEngine.probe('zh', 'zh-tw');
    expect(localEngine.downloadablePairs()).toContainEqual({ src: 'zh', tgt: 'zh-tw' });
  });

  // The bar filters the offer with `p.tgt === settings.targetLang`, so the pair
  // has to come back in the caller's codes or a zh-tw reader is never offered it.
  it('offers a pair in the codes it was seen with', async () => {
    stubTranslator('downloadable');
    localEngine.noteSeen('ko', 'zh-tw');
    await localEngine.probe('ko', 'zh-tw');
    expect(localEngine.downloadablePairs()).toContainEqual({ src: 'ko', tgt: 'zh-tw' });
  });
});

// P06: every line of a burst loaded the model, and a stalled model held its line for good.
describe('localEngine under a burst and a stall', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('creates one translator for the lines that arrive while it loads', async () => {
    let created = 0;
    let finish: (v: { translate: (t: string) => Promise<string> }) => void = () => undefined;
    vi.stubGlobal('Translator', {
      availability: () => Promise.resolve('available'),
      create: () => {
        created += 1;
        return new Promise((r) => (finish = r));
      },
    });
    await localEngine.probe('it', 'en');
    const lines = Array.from({ length: 12 }, (_, i) => localEngine.translate('it', 'en', `riga ${i}`));
    finish({ translate: (t) => Promise.resolve(`[${t}]`) });
    expect(await Promise.all(lines)).toHaveLength(12);
    expect(created).toBe(1);
  });

  it('gives up on a model that never answers, so the line can fall back', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('Translator', {
      availability: () => Promise.resolve('available'),
      create: () => Promise.resolve({ translate: () => new Promise<string>(() => undefined) }),
    });
    await localEngine.probe('nl', 'en');
    const out = localEngine.translate('nl', 'en', 'hallo daar').then(
      () => 'answered',
      (e: Error) => e.message,
    );
    await vi.advanceTimersByTimeAsync(25_000);
    expect(await out).toBe('local_timeout');
  });

  it('makes a new translator after the one it kept breaks', async () => {
    let created = 0;
    vi.stubGlobal('Translator', {
      availability: () => Promise.resolve('available'),
      create: () => {
        const n = ++created;
        return Promise.resolve({
          translate: (t: string) => (n === 1 ? Promise.reject(new Error('InvalidStateError')) : Promise.resolve(`[${t}]`)),
        });
      },
    });
    await localEngine.probe('pl', 'en');
    await expect(localEngine.translate('pl', 'en', 'dzień dobry')).rejects.toThrow('InvalidStateError');
    expect(await localEngine.translate('pl', 'en', 'dobry wieczór')).toBe('[dobry wieczór]');
    expect(await localEngine.translate('pl', 'en', 'dobranoc')).toBe('[dobranoc]');
    expect(created).toBe(2);
  });

  it('does not wait twice for a model that stalls, while it loads or while it translates', async () => {
    vi.useFakeTimers();
    let created = 0;
    const never = new Promise<never>(() => undefined);
    vi.stubGlobal('Translator', {
      availability: () => Promise.resolve('available'),
      create: () => {
        const n = ++created;
        if (n === 1) return never;
        return Promise.resolve({ translate: (t: string) => (n === 2 ? never : Promise.resolve(`[${t}]`)) });
      },
    });
    await localEngine.probe('sv', 'en');
    for (const line of ['hej alla', 'hur mår ni']) {
      const out = localEngine.translate('sv', 'en', line).catch((e: Error) => e.message);
      await vi.advanceTimersByTimeAsync(25_000);
      expect(await out).toBe('local_timeout');
    }
    expect(await localEngine.translate('sv', 'en', 'god natt')).toBe('[god natt]');
  });

  it('keeps its translator when one line comes back blank', async () => {
    let created = 0;
    vi.stubGlobal('Translator', {
      availability: () => Promise.resolve('available'),
      create: () => {
        created += 1;
        return Promise.resolve({ translate: (t: string) => Promise.resolve(t === 'ok' ? 'fine' : '  ') });
      },
    });
    await localEngine.probe('da', 'en');
    await expect(localEngine.translate('da', 'en', 'tom')).rejects.toThrow('empty');
    expect(await localEngine.translate('da', 'en', 'ok')).toBe('fine');
    expect(created).toBe(1);
  });

  it('keeps a model that finishes loading after its first line gave up', async () => {
    vi.useFakeTimers();
    let created = 0;
    let finish: (v: { translate: (t: string) => Promise<string> }) => void = () => undefined;
    vi.stubGlobal('Translator', {
      availability: () => Promise.resolve('available'),
      create: () => {
        created += 1;
        return new Promise((r) => (finish = r));
      },
    });
    await localEngine.probe('fi', 'en');
    const out = localEngine.translate('fi', 'en', 'hei').catch((e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(25_000);
    expect(await out).toBe('local_timeout');
    finish({ translate: (t) => Promise.resolve(`[${t}]`) });
    await vi.advanceTimersByTimeAsync(0);
    expect(await localEngine.translate('fi', 'en', 'moi')).toBe('[moi]');
    expect(created).toBe(1);
  });

  it('keeps a slow model that still answers, or that has just loaded', async () => {
    vi.useFakeTimers();
    let created = 0;
    const later = (ms: number, v: string) => new Promise<string>((r) => setTimeout(() => r(v), ms));
    vi.stubGlobal('Translator', {
      availability: () => Promise.resolve('available'),
      create: async () => {
        created += 1;
        await later(18_000, '');
        return { translate: (t: string) => later(t === 'slow' ? 30_000 : 1_000, `[${t}]`) };
      },
    });
    await localEngine.probe('cs', 'en');
    const ask = (t: string) => localEngine.translate('cs', 'en', t).catch((e: Error) => e.message);
    const first = ask('slow');
    await vi.advanceTimersByTimeAsync(21_000);
    expect(await first).toBe('local_timeout');
    const slow = ask('slow');
    const quick = ask('quick');
    await vi.advanceTimersByTimeAsync(21_000);
    expect(await quick).toBe('[quick]');
    expect(await slow).toBe('local_timeout');
    expect(created).toBe(1);
  });

  it('frees a translator it lets go', async () => {
    vi.useFakeTimers();
    const destroy = vi.fn();
    vi.stubGlobal('Translator', {
      availability: () => Promise.resolve('available'),
      create: () => Promise.resolve({ translate: () => Promise.reject(new Error('gone')), destroy }),
    });
    await localEngine.probe('hu', 'en');
    await expect(localEngine.translate('hu', 'en', 'szia')).rejects.toThrow('gone');
    expect(destroy, 'other lines may still wait on it').not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(25_000);
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it('does not load a model again for every line when it never works', async () => {
    vi.useFakeTimers();
    let created = 0;
    vi.stubGlobal('Translator', {
      availability: () => Promise.resolve('available'),
      create: () => {
        created += 1;
        return Promise.resolve({ translate: () => Promise.reject(new Error('broken')) });
      },
    });
    await localEngine.probe('ro', 'en');
    for (let i = 0; i < 20; i++) await localEngine.translate('ro', 'en', `linia ${i}`).catch(() => undefined);
    expect(created).toBe(3);
    await vi.advanceTimersByTimeAsync(60_000);
    await localEngine.translate('ro', 'en', 'mai târziu').catch(() => undefined);
    expect(created).toBe(4);
  });

  it('does not leave alone a slow model that answers in the end', async () => {
    vi.useFakeTimers();
    let created = 0;
    vi.stubGlobal('Translator', {
      availability: () => Promise.resolve('available'),
      create: () => {
        const wait = [Infinity, Infinity, 22_000, 10][created++]!;
        return Promise.resolve({
          translate: (t: string) => new Promise<string>((r) => { if (wait < Infinity) setTimeout(() => r(`[${t}]`), wait); }),
        });
      },
    });
    await localEngine.probe('sk', 'en');
    const ask = (t: string) => localEngine.translate('sk', 'en', t).catch((e: Error) => e.message);
    for (let i = 0; i < 3; i++) {
      const out = ask(`riadok ${i}`);
      await vi.advanceTimersByTimeAsync(20_000);
      expect(await out).toBe('local_timeout');
    }
    expect(await ask('teraz nie')).toBe('not_ready');
    await vi.advanceTimersByTimeAsync(2_500); // the third one answers, late
    const out = ask('ahoj');
    await vi.advanceTimersByTimeAsync(50);
    expect(await out).toBe('[ahoj]');
    expect(created).toBe(4);
  });
});

describe('localEngine when a model cannot be loaded', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('leaves a pair alone after three loads that failed', async () => {
    const create = vi.fn().mockRejectedValue(new Error('oom'));
    vi.stubGlobal('Translator', { availability: () => Promise.resolve('available'), create });
    await localEngine.probe('ka', 'en');
    for (let i = 0; i < 5; i++) await expect(localEngine.translate('ka', 'en', `hej ${i}`)).rejects.toThrow();
    expect(create).toHaveBeenCalledTimes(3);
  });

  it('counts one failed load once, however many lines waited on it', async () => {
    const create = vi.fn().mockRejectedValue(new Error('oom'));
    vi.stubGlobal('Translator', { availability: () => Promise.resolve('available'), create });
    await localEngine.probe('mn', 'en');
    await Promise.allSettled(Array.from({ length: 6 }, (_, i) => localEngine.translate('mn', 'en', `hej ${i}`)));
    await expect(localEngine.translate('mn', 'en', 'igen')).rejects.toThrow('oom');
    expect(create).toHaveBeenCalledTimes(2);
  });

  it('is not set back by an answer older than the download', async () => {
    let late: (s: string) => void = () => undefined;
    vi.stubGlobal('Translator', { availability: () => new Promise((ok) => (late = ok)), create: () => Promise.resolve({ translate: (t: string) => Promise.resolve(t) }) });
    const asked = localEngine.probe('kk', 'en');
    await localEngine.download([{ src: 'kk', tgt: 'en' }]);
    late('downloadable');
    await asked;
    expect(localEngine.stateOf('kk', 'en')).toBe('available');
  });

  it('downloads a pair once when the button is pressed twice', async () => {
    let first: (v: unknown) => void = () => undefined;
    const create = vi.fn().mockImplementationOnce(() => new Promise((ok) => (first = ok))).mockRejectedValue(new Error('no gesture'));
    vi.stubGlobal('Translator', { availability: () => Promise.resolve('downloadable'), create });
    const pressed = [localEngine.download([{ src: 'az', tgt: 'en' }]), localEngine.download([{ src: 'az', tgt: 'en' }])];
    first({ translate: (t: string) => Promise.resolve(t) });
    await Promise.all(pressed);
    expect(create).toHaveBeenCalledTimes(1);
    expect(localEngine.stateOf('az', 'en')).toBe('available');
  });
});
