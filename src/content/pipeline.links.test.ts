import { describe, it, expect, vi, beforeEach } from 'vitest';

// A link the parser knew was taken out of the line before translation, and the sentence
// lost it: measured on the free Google endpoint, "go to www.example.com/path for the
// giveaway" reached a French reader as "allez pour le cadeau". Its place now travels.
const { sendMock } = vi.hoisted(() => ({ sendMock: vi.fn() }));
vi.mock('~/shared/messages', () => ({ send: sendMock }));
vi.mock('./injector', () => ({
  inject: vi.fn(),
  incrementFloatingCount: vi.fn(),
  armHoverTranslate: vi.fn(),
  markSkipped: vi.fn(),
  removeAllArtifacts: vi.fn(),
  showError: vi.fn(),
  showLoading: vi.fn(),
  showThrottleIndicator: vi.fn(),
  showLangBlocked: vi.fn(),
  showToast: vi.fn(),
  updateActiveProvider: vi.fn(),
}));
vi.mock('./localEngine', () => ({
  localEngine: { present: () => false, noteSeen: vi.fn(), isReady: () => false, translate: vi.fn() },
}));
vi.mock('./memcache', () => ({ memCache: { get: () => undefined, set: vi.fn() } }));

import { TranslationPipeline } from './pipeline';
import { inject } from './injector';
import { defaultSettings } from '~/shared/settings';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const domMsg = (line: string) => {
  const rowElement = document.createElement('div');
  rowElement.className = 'chat-line__message';
  const injectionTarget = document.createElement('span');
  injectionTarget.className = 'font-normal';
  injectionTarget.setAttribute('data-a-target', 'chat-message-text');
  injectionTarget.textContent = line;
  rowElement.appendChild(injectionTarget);
  document.body.appendChild(rowElement);
  return { rowElement, injectionTarget, id: 'l1', text: line, channel: 'chan', username: 'user', isBot: false };
};
const reader = (settings: Partial<ReturnType<typeof defaultSettings>> = {}) =>
  new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false, ...settings });
const sentText = (): string => (sendMock.mock.calls[0]?.[0] as { payload: { text: string } }).payload.text;
const shownText = (): string => (vi.mocked(inject).mock.calls[0]?.[1] as { translatedText: string }).translatedText;

describe('TranslationPipeline, links', () => {
  beforeEach(() => {
    sendMock.mockReset();
    vi.mocked(inject).mockClear();
  });

  it('sends the place of a link in the sentence', async () => {
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: true, result: { translatedText: 'x', detectedLang: 'en', provider: 'google', cached: false } } });
    await reader({ localEnabled: false }).onDomMessage(domMsg('go to www.example.com/path for the giveaway'));
    await flush();
    expect(sentText()).toBe('go to \u27e62\u27e7 for the giveaway');
  });

  it('says the slang of a sentence plainly around its link', async () => {
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: true, result: { translatedText: 'x', detectedLang: 'fr', provider: 'google', cached: false } } });
    await reader({ localEnabled: false, targetLang: 'en' }).onDomMessage(domMsg('mais osef de ce lien www.example.com/path je ne vais pas cliquer dessus'));
    await flush();
    expect(sentText()).toBe("mais on s'en fiche de ce lien \u27e62\u27e7 je ne vais pas cliquer dessus");
  });

  it('lowers an all caps line around its link', async () => {
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: true, result: { translatedText: 'x', detectedLang: 'en', provider: 'google', cached: false } } });
    await reader({ localEnabled: false }).onDomMessage(domMsg('WATCH IT ON YOUTUBE.COM/WATCH?V=AbC12 NOW'));
    await flush();
    expect(sentText()).toBe('watch it on \u27e62\u27e7 now');
  });

  it('gives the on-device model a placeholder and the reader the link as typed', async () => {
    const { localEngine } = await import('./localEngine');
    const seen: string[] = [];
    Object.assign(localEngine, {
      present: () => true,
      isReady: () => true,
      translate: vi.fn(async (_s: string, _t: string, text: string) => {
        seen.push(text);
        return text.replace('follow me on', 'suivez-moi sur');
      }),
    });
    await reader({ localEnabled: true, engineMode: 'local-first' }).onDomMessage(domMsg('follow me on x.com/someone'));
    await flush();
    expect(seen).toEqual(['follow me on \u27e62\u27e7']);
    expect(shownText()).toBe('suivez-moi sur x.com/someone');
  });
});

describe('TranslationPipeline, links in a long or repeated line', () => {
  beforeEach(() => {
    sendMock.mockReset();
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: true, result: { translatedText: 'x', detectedLang: 'en', provider: 'google', cached: false } } });
  });

  // The worker refuses a text past the size limit: a link no longer counts, only its place.
  it('sends the words and the place of a link longer than the limit', async () => {
    await reader({ localEnabled: false }).onDomMessage(domMsg(`look at this https://example.com/${'a'.repeat(900)}`));
    await flush();
    expect(sentText()).toBe('look at this \u27e62\u27e7');
  });

  // A link hid the repetition, the lone word and the command at its side from what shortens a line.
  it.each([
    ['join now x.com/a join now x.com/a join now x.com/a join now x.com/a', 'join now \u27e62\u27e7'],
    ['gol gol gol gol x.com/a', 'gol \u27e62\u27e7'],
    ['x.com/a !drop hola amigo mio que tal', '\u27e62\u27e7 hola amigo mio que tal'],
    ['!tts /hola amigo mio que tal x.com/a', '/hola amigo mio que tal \u27e62\u27e7'],
    ['BANANA x.com/a', 'BANANA \u27e62\u27e7'],
    // One capital word and an emote's name: a link beside them does not make a shouted sentence.
    ['MICROWAVE \u041f\u0420\u0418\u0412\u0415\u0422 x.com/a', '\u041f\u0420\u0418\u0412\u0415\u0422 \u27e62\u27e7'],
    ['I use macOS every day x.com/a', 'I use macOS every day \u27e62\u27e7'],
  ])('shortens and lowers a line as if its link were not there: %s', async (line, sent) => {
    await reader({ localEnabled: false }).onDomMessage(domMsg(line));
    await flush();
    expect(sentText()).toBe(sent);
  });

  // The word dedup keys a word by its letters and digits: a mark made of its index was a typed "0".
  it('keeps the link of a repeated line that also says 0', async () => {
    await reader({ localEnabled: false }).onDomMessage(domMsg('0 go go go go go go go go go x.com/a'));
    await flush();
    expect(sentText()).toContain('\u27e62\u27e7');
  });
});

// The checks that run once the answer is back read the words alone, as the ones before the request do.
describe('TranslationPipeline, a link beside words whose language is in doubt', () => {
  let n = 0;
  const line = (text: string) => ({ ...domMsg(text), id: `d${++n}`, username: `user${n}` });
  const answer = (translatedText: string, detectedLang: string) => ({
    type: 'translate.result',
    payload: { ok: true, result: { translatedText, detectedLang, provider: 'google', cached: false } },
  });
  beforeEach(() => {
    sendMock.mockReset();
    vi.mocked(inject).mockClear();
  });

  it('translates a kanji line of a Japanese chat the service calls Chinese, link or not', async () => {
    const p = reader({ localEnabled: false, targetLang: 'zh', minTextLength: 2 });
    sendMock.mockResolvedValue(answer('x', 'ja'));
    for (let i = 0; i < 40; i++) await p.onDomMessage(line(`\u3053\u308c\u306f\u672c\u5f53\u306b\u9762\u767d\u3044\u3067\u3059\u306d${i}`));
    await flush();
    vi.mocked(inject).mockClear();
    sendMock.mockResolvedValue(answer('\u4eca\u5929 \u27e62\u27e7', 'zh'));
    await p.onDomMessage(line('\u4eca\u65e5 x.com/abc'));
    await flush();
    expect(shownText()).toBe('\u4eca\u5929 x.com/abc');
  });

  it.each([
    ['a few words read as another language', 'abi naber lan x.com/a', 'ha', 'interdit', 2],
    ['one word handed back', 'gelirsin x.com/a', 'id', undefined, 1],
  ])('asks in the language of the channel by the words alone: %s', async (_why, text, detected, first, asks) => {
    const p = reader({ localEnabled: false });
    p.setChannelLang('chan', 'tr');
    sendMock.mockImplementation(async (m: { payload: { text: string } }) => answer(first ?? m.payload.text, detected));
    await p.onDomMessage(line(text));
    await flush();
    await flush();
    expect(sendMock.mock.calls.filter((c) => (c[0] as { type: string }).type === 'translate')).toHaveLength(asks);
  });

  it('shows nothing when the engine changed nothing but the place of the link', async () => {
    sendMock.mockResolvedValue(answer('mira hermano \u27e62\u27e7', 'es'));
    await reader({ localEnabled: false }).onDomMessage(line('mira x.com/a hermano'));
    await flush();
    expect(vi.mocked(inject)).not.toHaveBeenCalled();
  });
});

describe('TranslationPipeline, what the reader is shown around a link', () => {
  const shownFor = async (typed: string, answers: (text: string) => string, settings: Partial<ReturnType<typeof defaultSettings>> = {}) => {
    sendMock.mockReset();
    vi.mocked(inject).mockClear();
    sendMock.mockImplementation(async (m: { type: string; payload: { text: string } }) => ({
      type: 'translate.result',
      payload: { ok: true, result: { translatedText: answers(m.payload.text ?? ''), detectedLang: 'en', provider: 'google', cached: false } },
    }));
    await reader({ localEnabled: false, ...settings }).onDomMessage(domMsg(typed));
    await flush();
    await flush();
    return shownText();
  };

  it('never flattens a link when it flattens the words for a second try', async () => {
    expect(await shownFor('bieeen cooool.com!', (t) => (t.startsWith('bien') ? t.replace('bien', 'bon') : t))).toBe('bon cooool.com!');
  });

  it('keeps a mail address whole', async () => {
    expect(await shownFor('mail me at jean.paul@orange.fr please', (t) => t.replace('mail me at', 'ecris-moi a').replace('please', 'stp'))).toBe('ecris-moi a jean.paul@orange.fr stp');
  });

  it.each([
    ['have you seen x.com/a?', 'have you seen \u27e62\u27e7?', 'as-tu vu x.com/a?'],
    ['(see x.com/a) ok', '(see \u27e62\u27e7) ok', '(vois x.com/a) ok'],
    ['see x.com/wiki/A_(b), it is good', 'see \u27e62\u27e7, it is good', 'vois x.com/wiki/A_(b), it is good'],
  ])('leaves the punctuation around a link to the sentence: %s', async (typed, sent, shown) => {
    expect(await shownFor(typed, (t) => t.replace('have you seen', 'as-tu vu').replace('see', 'vois'))).toBe(shown);
    expect(sentText()).toBe(sent);
  });

  it('runs the glossary on words glued to a link', async () => {
    const said = await shownFor('https://www.twitch.tv/ watch the drop', (t) => t.replace(/(\S+) watch the drop/, '$1\u914d\u4fe1\u3092\u898b\u3066'), { targetLang: 'ja', glossary: ['\u914d\u4fe1 -> LIVE'] });
    expect(said).toBe('https://www.twitch.tv/LIVE\u3092\u898b\u3066');
  });

  it('never lets a glossary rule about a number touch the place of a link', async () => {
    expect(await shownFor('watch 2 of them x.com/a', (t) => t.replace('watch', 'regarde'), { glossary: ['2 -> deux'] })).toBe('regarde deux of them x.com/a');
  });

  it('adds a link the engine dropped at the end, and removes the pieces of one it broke', async () => {
    expect(await shownFor('go to x.com/a now', () => 'va la maintenant')).toBe('va la maintenant x.com/a');
    expect(await shownFor('go to x.com/a now', (t) => t.replace('go to', 'va a').replace('\u27e6', '\u27e6 ').replace('\u27e7', '').replace('now', 'la \u27e7'))).toBe('va a la x.com/a');
  });

  it('asks nothing about a link: the engines get its place alone', async () => {
    await shownFor('go to www.example.com/path now', (t) => t.replace('go to', 'va sur'));
    expect(sentText()).toBe('go to \u27e62\u27e7 now');
  });

  // Measured (2026-12-24): "merci à @a et @b pour le raid" came back as "@a @b thanks to and for the raid".
  it('keeps a name in its place in the sentence', async () => {
    const back = (t: string) => t.replace('thanks to', 'merci à').replace(' and ', ' et ').replace('for the raid', 'pour le raid');
    expect(await shownFor('thanks to @Alice and @bob_2 for the raid', back)).toBe('merci à @Alice et @bob_2 pour le raid');
    expect(sentText()).toBe('thanks to \u27e62\u27e7 and \u27e63\u27e7 for the raid');
  });

  it('never sends the name itself, and answers who the line is for in front', async () => {
    expect(await shownFor('@Bob @carl i think @Alice is right about this', (t) => t.replace('i think', 'je pense que').replace('is right about this', 'a raison'))).toBe('@Bob @carl je pense que @Alice a raison');
    expect(sentText()).toBe('i think \u27e62\u27e7 is right about this');
  });

  it('puts a name in front when its place is lost or cannot travel', async () => {
    expect(await shownFor('i think @Alice is right about x.com/abc', () => 'elle a raison')).toBe('@Alice elle a raison x.com/abc');
    expect(await shownFor('i think @Alice is right about \u27e6this\u27e7', () => 'elle a raison')).toBe('@Alice elle a raison');
  });

  it('puts a name in front once, however often and in whatever case it was typed', async () => {
    expect(await shownFor('@Bob i think @bob is right and @Carl knows @carl is', () => 'il a raison')).toBe('@Bob @Carl il a raison');
  });

  it('says slang plainly beside a name, which then goes in front', async () => {
    expect(await shownFor('oh la vache @Alice', () => 'oh my God', { targetLang: 'en' }))
      .toBe('@Alice oh my God');
    expect(sentText()).toBe('oh mon Dieu');
  });

  it('takes no name out of an address typed after an at sign', async () => {
    expect(await shownFor('hi @mysite.com/drop come', (t) => t.replace('hi', 'salut').replace('come', 'viens'))).toBe('salut @mysite.com/drop viens');
  });
});

describe('TranslationPipeline, a table answer beside a name that travels as a placeholder', () => {
  const ask = async (typed: string, readLangs: string[]) => {
    sendMock.mockReset();
    vi.mocked(inject).mockClear();
    sendMock.mockImplementation(async (m: { payload: { text: string } }) => ({
      type: 'translate.result',
      payload: { ok: true, result: { translatedText: m.payload.text.replace('dommage', '\u6b8b\u5ff5'), detectedLang: 'fr', provider: 'local', cached: false } },
    }));
    await reader({ localEnabled: false, targetLang: 'ja', readLangs }).onDomMessage(domMsg(typed));
    await flush();
    return vi.mocked(inject).mock.calls.length;
  };

  it('is left alone when its language is one the reader reads', async () => {
    expect(await ask('FACEIT dommage', ['fr'])).toBe(0);
    expect(await ask('FACEIT dommage x.com/a', ['fr'])).toBe(0);
    expect(await ask('FACEIT dommage', [])).toBe(1);
  });
});

describe('TranslationPipeline, names and the game kept as typed', () => {
  beforeEach(() => {
    sendMock.mockReset();
    vi.mocked(inject).mockClear();
  });
  const from = (username: string, line: string) => ({ ...domMsg(line), username, id: `${username}:${line}` });
  const sent = (): string[] => sendMock.mock.calls.map((c) => (c[0] as { payload: { text: string } }).payload.text);

  it('keeps the name of someone already seen in this chat, typed without its @', async () => {
    sendMock.mockImplementation(async (m: { payload: { text: string } }) => ({
      type: 'translate.result',
      payload: { ok: true, result: { translatedText: `bravo ${m.payload.text.match(/\u27e6\d+\u27e7/)?.[0] ?? ''} bien joué`, detectedLang: 'en', provider: 'google', cached: false } },
    }));
    const p = reader({ localEnabled: false });
    await p.onDomMessage(from('Bob_99', 'hello everyone in the chat tonight'));
    await flush();
    vi.mocked(inject).mockClear();
    await p.onDomMessage(from('ana', 'gg Bob_99 that was a clean play'));
    await flush();
    expect(sent().at(-1)).toBe('gg \u27e62\u27e7 that was a clean play');
    expect(shownText()).toBe('bravo Bob_99 bien joué');
  });

  it('knows a name by the capitals the row shows, which the username has lost', async () => {
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: true, result: { translatedText: 'x', detectedLang: 'en', provider: 'google', cached: false } } });
    const p = reader({ localEnabled: false });
    const first = from('bluemoon', 'hello everyone in the chat tonight');
    const name = document.createElement('button');
    name.className = 'font-bold';
    name.setAttribute('data-a-target', 'chat-message-username');
    name.textContent = 'BlueMoon';
    first.rowElement.prepend(name);
    await p.onDomMessage(first);
    await p.onDomMessage(from('ana', 'gg BlueMoon that was a clean play'));
    await p.onDomMessage(from('leo', 'i think bluemoon is right about that'));
    await flush();
    expect(sent().slice(1)).toEqual(['gg \u27e62\u27e7 that was a clean play', 'i think \u27e62\u27e7 is right about that']);
  });

  it('keeps the name of the game being played', async () => {
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: true, result: { translatedText: 'x', detectedLang: 'en', provider: 'google', cached: false } } });
    const p = reader({ localEnabled: false });
    p.setChannelGame('chan', 'Among Us');
    await p.onDomMessage(from('ana', 'who wants to play Among Us after the stream'));
    await flush();
    expect(sent().at(-1)).toBe('who wants to play \u27e62\u27e7 after the stream');
  });
});

describe('TranslationPipeline, a kept name on a line the chat moved to another row', () => {
  it('still comes back as typed', async () => {
    sendMock.mockReset();
    vi.mocked(inject).mockClear();
    let land: (v: unknown) => void = () => undefined;
    sendMock.mockImplementation(() => new Promise((r) => (land = r)));
    const p = reader({ localEnabled: false });
    p.setChannelGame('chan', 'Among Us');
    const line = 'who wants to play Among Us after the stream';
    const gone = domMsg(line);
    const now = domMsg(line);
    vi.spyOn(p as unknown as { findRowWithText: () => unknown }, 'findRowWithText').mockReturnValue({ row: now.rowElement, target: now.injectionTarget });
    await p.onDomMessage(gone);
    await flush();
    gone.rowElement.remove();
    land({ type: 'translate.result', payload: { ok: true, result: { translatedText: 'qui veut jouer à \u27e62\u27e7 après le stream', detectedLang: 'en', provider: 'google', cached: false } } });
    await vi.waitFor(() => expect(inject).toHaveBeenCalled());
    expect(shownText()).toBe('qui veut jouer à Among Us après le stream');
  });
});

describe('TranslationPipeline, kept words beside emote names and the glossary', () => {
  beforeEach(() => {
    sendMock.mockReset();
    vi.mocked(inject).mockClear();
  });
  const from = (username: string, line: string) => ({ ...domMsg(line), username, id: `${username}:${line}` });
  const sent = (): string[] => sendMock.mock.calls.map((c) => (c[0] as { payload: { text: string } }).payload.text);

  it('keeps a name an emote stripper would take for an emote', async () => {
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: true, result: { translatedText: 'x', detectedLang: 'en', provider: 'google', cached: false } } });
    const p = reader({ localEnabled: false });
    await p.onDomMessage(from('bobTheBuilder', 'hello everyone in the chat tonight'));
    await p.onDomMessage(from('darknight12345', 'good evening to all of you here'));
    await flush();
    await p.onDomMessage(from('ana', 'gg bobTheBuilder that was clean'));
    await p.onDomMessage(from('eve', 'darknight12345 you were right about that'));
    await flush();
    expect(sent()).toContain('gg \u27e62\u27e7 that was clean');
    expect(sent()).toContain('\u27e62\u27e7 you were right about that');
  });

  it("lets the reader's glossary change a kept word", async () => {
    sendMock.mockImplementation(async (m: { payload: { text: string } }) => ({
      type: 'translate.result',
      payload: { ok: true, result: { translatedText: `qui joue à ${m.payload.text.match(/\u27e6\d+\u27e7/)?.[0] ?? ''} ce soir`, detectedLang: 'en', provider: 'google', cached: false } },
    }));
    const p = reader({ localEnabled: false, glossary: ['Among Us -> AU'] });
    p.setChannelGame('chan', 'Among Us');
    await p.onDomMessage(from('ana', 'who plays Among Us tonight with me'));
    await flush();
    expect(shownText()).toBe('qui joue à AU ce soir');
  });

  it('still applies a glossary entry that names a kept word among others', async () => {
    sendMock.mockImplementation(async (m: { payload: { text: string } }) => ({
      type: 'translate.result',
      payload: { ok: true, result: { translatedText: `rejoins ${m.payload.text.match(/\u27e6\d+\u27e7/)?.[0] ?? ''} lobby ce soir`, detectedLang: 'en', provider: 'google', cached: false } },
    }));
    const p = reader({ localEnabled: false, glossary: ['Among Us -> AU', 'among us lobby -> salon AU'] });
    p.setChannelGame('chan', 'Among Us');
    await p.onDomMessage(from('ana', 'join the Among Us lobby tonight with me'));
    await flush();
    expect(shownText()).toBe('rejoins salon AU ce soir');
  });

  it('leaves a kept word alone for a glossary entry that is only part of it', async () => {
    sendMock.mockImplementation(async (m: { payload: { text: string } }) => ({
      type: 'translate.result',
      payload: { ok: true, result: { translatedText: `qui joue à ${m.payload.text.match(/\u27e6\d+\u27e7/)?.[0] ?? ''} ce soir`, detectedLang: 'en', provider: 'google', cached: false } },
    }));
    const p = reader({ localEnabled: false, glossary: ['strike -> grève'] });
    p.setChannelGame('chan', 'Counter-Strike 2');
    await p.onDomMessage(from('ana', 'who plays counter-strike 2 tonight with me'));
    await flush();
    expect(shownText()).toBe('qui joue à counter-strike 2 ce soir');
  });
});
