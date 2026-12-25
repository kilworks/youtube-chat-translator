import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** What the extension does for a flood, counted: work, not milliseconds, so it reads the same on every machine. */
const count = vi.hoisted(() => ({ read: 0, detected: 0 }));
const { sendMock } = vi.hoisted(() => ({ sendMock: vi.fn() }));
vi.mock('~/shared/messages', () => ({ send: sendMock }));
vi.mock('./selectors', async (original) => {
  const real = await original<typeof Selectors>();
  return { ...real, extractMessageText: (row: Element) => { count.read++; return real.extractMessageText(row); } };
});
vi.mock('./langDetect', async (original) => {
  const real = await original<typeof LangDetect>();
  return { ...real, detectLanguageWithBrowser: (text: string) => { count.detected++; return real.detectLanguageWithBrowser(text); } };
});

import type * as LangDetect from './langDetect';
import type * as Selectors from './selectors';
import { defaultSettings } from '~/shared/settings';
import { EMOJI, FLOOD_CASES, flood, type FloodCase, type FloodLine } from '~/test/emojiFlood';
import { BODY, LIST, ROW, ROWS_IN_PAGE, chatHtml, lateBodyHtml, rowHtml } from '~/test/floodSite';
import { isNoise } from './filters';
import { confidentLanguage, detectLanguage, detectLanguageWithBrowser } from './langDetect';
import { memCache } from './memcache';
import { ChatObserver } from './observer';
import { TranslationPipeline } from './pipeline';

const LINES = 100;
/** The most a line may cost: rows read (one that answers late looks for its text among the rows on screen), and writes. */
const MOST: Record<FloodCase, { read: number; writes: number }> = {
  A: { read: 1, writes: 0 },
  B: { read: 3.2, writes: 2 },
  C: { read: 2.9, writes: 1.5 },
  D: { read: 6.5, writes: 3.2 },
  E: { read: 5.3, writes: 3 },
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
/** Answers the engine owes: it gives them once the line on screen has its last look, as a real one does. */
let owed: (() => void)[] = [];
const answer = async () => {
  for (const give of owed.splice(0)) give();
  await settle();
};

interface Work {
  /** Times the text of a row was read. */
  read: number;
  /** Lines whose language was looked for. */
  detected: number;
  /** Texts sent to the worker, each one paid for from the channel's budget. */
  asked: string[];
  /** Attributes and nodes the extension wrote in the chat. */
  writes: number;
  translated: number;
}

/** Plays `lines` through the real observer, pipeline and injector, in the site's own markup. */
async function play(lines: FloodLine[]): Promise<Work> {
  document.body.innerHTML = chatHtml(rowHtml({ user: 'viewer_first', parts: [{ text: 'kkkk' }], late: false }, 0));
  const list = document.querySelector(LIST)!;
  const pipeline = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'en', pauseWhenHidden: false });
  const observer = new ChatObserver((m) => {
    void pipeline.onDomMessage({ ...m, channel: 'flood', username: m.usernameGuess ?? '', isBot: false });
  });
  observer.start();
  await settle();
  const work: Work = { read: 0, detected: 0, asked: [], writes: 0, translated: 0 };
  Object.assign(count, { read: 0, detected: 0 });
  sendMock.mockClear();
  const watcher = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'attributes') work.writes++;
      for (const n of [...r.addedNodes, ...r.removedNodes]) {
        if (n instanceof Element && n.className.startsWith('kt-')) work.writes++;
        if (n instanceof Element && n.className.startsWith('kt-translation') && n.isConnected) work.translated++;
      }
    }
  });
  watcher.observe(list, { childList: true, subtree: true, attributes: true });
  const holder = document.createElement('div');
  for (const [i, line] of lines.entries()) {
    holder.innerHTML = rowHtml(line, i + 1);
    const added = holder.firstElementChild!;
    list.append(added);
    while (list.children.length > ROWS_IN_PAGE) list.firstElementChild!.remove();
    await settle();
    if (line.late) {
      (added.matches(ROW) ? added : added.querySelector(ROW)!).querySelector(BODY)!.innerHTML = lateBodyHtml(line);
      await settle();
    }
    await answer();
  }
  await answer();
  observer.stop();
  pipeline.dispose();
  watcher.disconnect();
  work.read = count.read;
  work.detected = count.detected;
  work.asked = sendMock.mock.calls.map((c) => c[0] as { type: string; payload: { text: string } }).filter((m) => m.type === 'translate').map((m) => m.payload.text);
  return work;
}

beforeEach(() => {
  memCache.clear();
  owed = [];
  sendMock.mockImplementation((m: { type: string; payload: { text: string } }) =>
    new Promise((resolve) => {
      owed.push(() => resolve({ type: 'translate.result', payload: { ok: true, result: { messageId: 'dom', translatedText: `EN ${m.payload.text}`, detectedLang: 'auto', provider: 'google', cached: false } } }));
    }),
  );
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('a chat flooded with emoji', () => {
  for (const kind of Object.keys(FLOOD_CASES) as FloodCase[]) {
    it(`${kind}: ${FLOOD_CASES[kind]}`, async () => {
      const lines = flood(kind, LINES);
      const sentences = lines.filter((l) => l.sentence).map((l) => l.sentence!);
      const work = await play(lines);
      // The names of late emotes are part of the line until they are drawn, so it is asked again without them.
      if (kind === 'D') {
        expect(work.asked.every((t) => sentences.some((words) => t.startsWith(words)))).toBe(true);
        expect(work.asked.length).toBeLessThanOrEqual(2 * sentences.length);
      } else expect(work.asked).toEqual(sentences);
      expect(work.translated).toBe(sentences.length);
      expect(work.detected).toBe(work.asked.length);
      expect(work.read).toBeLessThanOrEqual(MOST[kind].read * LINES);
      expect(work.writes).toBeLessThanOrEqual(MOST[kind].writes * LINES);
    }, 30_000);
  }
});

describe('an emoji however it is built', () => {
  for (const e of EMOJI) {
    it(`${e} is noise, alone or repeated`, () => expect([1, 2, 30].map((n) => isNoise(e.repeat(n)))).toEqual([true, true, true]));
    it(`${e} never hides the words beside it`, () => {
      const spam = e.repeat(30);
      expect([`${spam} hola amigos`, `hola amigos ${spam}`, `hola${e}amigos`, `${spam}привет${spam}`].map(isNoise)).toEqual([false, false, false, false]);
    });
  }
});

describe('the language of a line', () => {
  it('walks the word tables once, however many times the line is asked about', async () => {
    // A seed of its own: a sentence another test asked about is already known.
    const lines = flood('E', 40, 1).map((l) => l.sentence!);
    const spy = vi.spyOn(RegExp.prototype, 'test');
    const cost = async (ask: () => unknown): Promise<number> => {
      spy.mockClear();
      await ask();
      return spy.mock.calls.length;
    };
    let once = 0;
    let all = 0;
    for (const line of lines) {
      once += await cost(() => detectLanguage(line));
      // Same words, a text not seen yet.
      all += await cost(async () => {
        await detectLanguageWithBrowser(`${line} 7`);
        confidentLanguage(`${line} 7`);
      });
    }
    spy.mockRestore();
    expect(once).toBeGreaterThan(1000);
    expect(all / once).toBeLessThan(1.8);
  });
});
