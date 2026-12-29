import { describe, expect, it, vi } from 'vitest';
import { flood } from '~/test/emojiFlood';
import { answerAround, LINK_RE, linkFree, linkMark, linksIn, maskLinks, placeholders, placeLinks, trimLink, unmaskLinks } from './links';

const found = (t: string): string[] => (t.match(LINK_RE) ?? []).map(trimLink);

describe('LINK_RE', () => {
  // Each one came back rewritten from the free Google endpoint, or passed by the old list.
  it('finds the links chat writes without https', () => {
    for (const [line, link] of [
      ['follow me on x.com/someone please', 'x.com/someone'],
      ['read the article on lemonde.fr it is good', 'lemonde.fr'],
      ['join us on t.me/mygroup now', 't.me/mygroup'],
      ['the rules are on example.co.uk/rules', 'example.co.uk/rules'],
      ['buy it at amazon.es/ofertas today', 'amazon.es/ofertas'],
      ['the shop is at boutique.de/angebote', 'boutique.de/angebote'],
      ['go to www.example.com/path for it', 'www.example.com/path'],
      ['my discord is discord.gg/abcd come', 'discord.gg/abcd'],
      ['on x.com', 'x.com'],
    ] as const) {
      expect(found(line), line).toEqual([link]);
    }
  });

  // The free Google endpoint answered "go see my portfolio.⟦2⟧ page" with "portafolio.⟦2⟧" (2026-12-28):
  // only the end was taken for a link, and the reader was shown another address.
  it('takes an address with a subdomain whole', () => {
    for (const [line, link] of [
      ['go see my portfolio.github.io page', 'portfolio.github.io'],
      ['new game on studio.itch.io today', 'studio.itch.io'],
      ['sign up on promo.example.link now', 'promo.example.link'],
      ['the song is on artist.example.ly tonight', 'artist.example.ly'],
      ['sign up on promo.example.bet now', 'promo.example.bet'],
    ] as const) {
      expect(found(line), line).toEqual([link]);
    }
  });

  // The path ran to the next space, so a sentence with no spaces went with the link and was never translated.
  it('ends a link where a script written without spaces begins', () => {
    for (const [line, link] of [
      ['x.com/aを見てください', 'x.com/a'],
      ['discord.gg/abc来て', 'discord.gg/abc'],
      ['clips.twitch.tv/abcดูนี่', 'clips.twitch.tv/abc'],
      ['x.com/a、見て', 'x.com/a'],
      ['youtube.comを見て', 'youtube.com'],
      ['https://example.comを見て', 'https://example.com'],
      // A name in such a script is still a link, and never reaches an engine.
      ['see https://日本語.jp/a now', 'https://日本語.jp/a'],
      ['see www.한국어.kr now', 'www.한국어.kr'],
      ['see https://例え.中国/a now', 'https://例え.中国/a'],
      ['www.example.comを見て.GG', 'www.example.com'],
      ['watch x.com/a！nice stream', 'x.com/a'],
      ['https://ko.wikipedia.org/wiki/한국어', 'https://ko.wikipedia.org/wiki/한국어'],
      ['https://ja.wikipedia.org/wiki/日本_(曖昧) 見て', 'https://ja.wikipedia.org/wiki/日本_(曖昧)'],
    ] as const) {
      expect(found(line), line).toEqual([link]);
    }
  });

  // A video link pasted before its particle: the link was shown with it, and the sentence went out without it.
  it('leaves a Korean particle glued behind a query to the sentence', () => {
    for (const [line, link] of [
      ['https://example.com/p?v=Ab1에서 봐요', 'https://example.com/p?v=Ab1'],
      ['https://example.com/a?b=1&t=12부터 보세요', 'https://example.com/a?b=1&t=12'],
      ['www.example.com/a?b=1는 재밌다', 'www.example.com/a?b=1'],
      ['이거 https://example.com/a?b=1에서도, 봤어', 'https://example.com/a?b=1'],
      // Words of the address itself stay in it, and so does all that a sign of an address follows.
      ['https://example.com/s?q=한국에서 봐요', 'https://example.com/s?q=한국에서'],
      ['https://example.com/s?q=K팝 봐요', 'https://example.com/s?q=K팝'],
      ['https://example.com/a?b=1에서&token=abc 봐요', 'https://example.com/a?b=1에서&token=abc'],
      ['https://example.com/s?price=5만 봐요', 'https://example.com/s?price=5만'],
      ['https://example.com/a?b=1#T1의 봐요', 'https://example.com/a?b=1#T1의'],
      ['https://ko.wikipedia.org/wiki/T1의 봐요', 'https://ko.wikipedia.org/wiki/T1의'],
    ] as const) {
      expect(found(line), line).toEqual([link]);
    }
  });

  // Cut after "C", the end of the address went to an engine as words. A full address ends at the space.
  it('takes a full address to the space once it is in its path', () => {
    for (const [line, link] of [
      ['https://ja.wikipedia.org/wiki/C言語 is good', 'https://ja.wikipedia.org/wiki/C言語'],
      ['https://ko.wikipedia.org/wiki/K-팝 봐요', 'https://ko.wikipedia.org/wiki/K-팝'],
      ['https://th.wikipedia.org/wiki/2ภาษา ok', 'https://th.wikipedia.org/wiki/2ภาษา'],
      ['www.example.com/pathカタカナ ok', 'www.example.com/pathカタカナ'],
      ['https://example.com?q=C言語 ok', 'https://example.com?q=C言語'],
      ['（https://example.com/a）。', 'https://example.com/a'],
      ['https://ja.wikipedia.org/wiki/C言語。', 'https://ja.wikipedia.org/wiki/C言語'],
      ['https://ja.wikipedia.org/wiki/C（言語） ok', 'https://ja.wikipedia.org/wiki/C（言語）'],
    ] as const) {
      expect(found(line), line).toEqual([link]);
    }
  });

  // The address ran to the next space, and the Chinese sentence behind it was never translated.
  it.each([
    ['https://b23.tv/abc，太好笑了兄弟们', 'https://b23.tv/abc'],
    ['https://b23.tv/abc。太好笑了', 'https://b23.tv/abc'],
    ['https://b23.tv/abc！太好笑了', 'https://b23.tv/abc'],
    ['https://b23.tv/abc？你看了吗', 'https://b23.tv/abc'],
    ['https://b23.tv/abc、见到了', 'https://b23.tv/abc'],
    ['https://b23.tv/abc……太好笑了', 'https://b23.tv/abc'],
    ['https://b23.tv/abc～太好笑了', 'https://b23.tv/abc'],
    ['www.example.com/a：快看这个', 'www.example.com/a'],
    ['https://b23.tv，太好笑了', 'https://b23.tv'],
    ['https://例え，太好笑了', 'https://例え'],
    ['看【https://b23.tv/abc】太好笑了', 'https://b23.tv/abc'],
    ['（https://b23.tv/abc）太好笑了', 'https://b23.tv/abc'],
    ['https://b23.tv/abc（哈哈，太好笑了）', 'https://b23.tv/abc'],
    ['https://b23.tv/abc「太好笑了」', 'https://b23.tv/abc'],
    ['https://ja.wikipedia.org/wiki/C（言語）、見て', 'https://ja.wikipedia.org/wiki/C（言語）'],
    ['https://zh.wikipedia.org/wiki/中文，快看', 'https://zh.wikipedia.org/wiki/中文'],
    ['https://b23.tv/abc，还有https://example.com/?a=1&b=2', 'https://b23.tv/abc'],
    ['https://b23.tv/abc（还有https://example.com/a）', 'https://b23.tv/abc'],
  ])('ends a full address at the wide punctuation of the sentence: %s', (line, link) => expect(found(line)[0]).toBe(link));
  // Cut too early, the end of an address went to an engine: in doubt it stays whole.
  it.each([
    'https://b23.tv/abc?p=2；快看',
    'https://example.com/s?token=abc&q=猫、犬',
    'https://example.com/s?q=猫、犬&token=abc',
    'https://example.com/s?q=猫、犬/鳥&token=abc',
    'https://example.com/a，b/c?token=abc&x=1',
    'https://example.com/a，token=abc',
    'https://example.com/a#猫、犬',
    'https://example.com/C（言語、入門）/edit?token=abc',
    'https://example.com/C（言語、入門）?token=abc',
    'https://例え，b/c?token=abc',
    // An https glued behind a letter starts no link: what follows it is still this address.
    'https://example.com/a，seehttps://example.academy/x?token=abc',
    'http://example.com/a，seehttp://example.academy/x?token=abc',
    'HTTPS://EXAMPLE.COM/A，SEEHTTPS://EXAMPLE.ACADEMY/X?TOKEN=abc',
    'www.example.com/a，seehttps://example.academy/x?token=abc',
    'https://example.com/a，seewww.example.academy/x?token=abc',
    'https://example.com/a。1https://example.academy/x?token=abc',
    'https://example.com/a（seehttps://example.academy/x?token=abc）',
    'https://example.com，seehttps://example.academy/x?token=abc',
    'https://例え，seehttps://example.academy/x?token=abc',
    'https://example.com/ahttps://example.academy/x?token=abc',
    'https://example.com/a，b%3Ftoken%3Dabc',
    'https://example.com/a%3Ftoken%3Dabc%26q%3D猫、犬',
    'https://example.com/a%23猫、犬',
    'https://example.com，b/c?token=abc',
    'https://example.com:8080、a?token=abc',
    'https://example.com（a）/edit?token=abc',
    'www.example.com/けいおん！/曲',
  ])('keeps an address whole when more of it may follow the sign: %s', (link) => {
    expect(found(`${link} 見て`)).toEqual([link]);
    expect(maskLinks(`${link} 見て`).text).toBe('\u27e61\u27e7 見て');
  });
  // A quote or an apostrophe ended the address, and the token behind it went out as words.
  it.each([
    "https://example.com/a'b?token=abc",
    'https://example.com/a"b?token=abc',
    "https://example.com/a'?token=abc",
    "https://example.com/a?q=it's&token=abc",
    "https://example.com/a?q='x'&token=abc",
    'https://example.com/a?token=ab"cd',
    "https://example.com/a#it's",
    "https://example.com/a'b%3Ftoken%3Dabc",
    "https://example.com/a'日本?token=abc",
    "https://example.com/a?q=it's&w=猫、犬",
    "https://example.com'b?token=abc",
    'https://example.com"/x?token=abc',
    'https://"x?token=abc',
    "https://example.com/wiki/Don't_Panic",
    "https://example.com/a，it's?token=abc",
    'https://example.com/a，"b?token=abc',
    "www.example.com/a'b?token=abc",
    "x.com/a'b?token=abc",
    'x.com/a"b?token=abc',
    "x.com/a?q=it's&token=abc",
    "x.com'b?token=abc",
    'x.com’b?token=abc',
    "example.de/a'b?token=abc",
    "x.com/wiki/Don't_Panic",
  ])('keeps an address whole around a quote in it: %s', (link) => {
    for (const line of [`${link} 見て`, `${link}, ok`]) expect(found(line), line).toEqual([link]);
    expect(maskLinks(`voir ${link} ok`).text).toBe('voir \u27e61\u27e7 ok');
  });
  it('keeps the token of an address in quotes too', () => {
    expect(maskLinks(`voir "https://example.com/a"b?token=abc" et 'x.com/a'b?token=abc' ok`).text).not.toContain('token');
  });
  // Without https the address ended at the wide sign, and its token went out as words.
  it.each([
    'x.com/a，b?token=abc',
    'example.com/a（b）?token=abc',
    'example.com/a。b/c?token=abc',
    'example.com/a，b/abc',
    'example.com/a，看这个?token=abc',
    'example.com/a，b%3Ftoken%3Dabc',
    'example.com/日本/edit?token=abc',
    'example.com/a?q=猫、犬&token=abc',
    'example.com，b/c?token=abc',
    'example.com:8080/a，b?token=abc',
    'example.de/a，b?token=abc',
    'clips.twitch.tv/a，b?token=abc',
    'discord.gg/a，b?token=abc',
    'X.COM/A，B?TOKEN=ABC',
    'x.com/a，jean@example.com/b?token=abc',
    'x.com/a，seehttps://example.academy/x?token=abc',
  ])('keeps an address without https whole when more of it follows: %s', (link) => {
    expect(found(`${link} 見て`)).toEqual([link]);
    expect(maskLinks(`voir ${link} ok`).text).toBe('voir \u27e61\u27e7 ok');
  });
  it.each([
    ["j'adore x.com, c'est top", "j'adore ⟦1⟧, c'est top"],
    ["l'appli x.com/a c'est bien", "l'appli ⟦1⟧ c'est bien"],
    ["l'adresse 'https://x.com/a' marche", "l'adresse '⟦1⟧' marche"],
    ['"https://x.com/a?b=1", dit-il', '"⟦1⟧", dit-il'],
    ['"x.com/a" et "x.com"', '"⟦1⟧" et "⟦2⟧"'],
    ["'https://x.com/a','https://example.com/b?c=1'", "'⟦1⟧','⟦2⟧'"],
    ["'x.com/a','example.com/b?c=1'", "'⟦1⟧','⟦2⟧'"],
    ['"https://b23.tv/abc"太好笑了兄弟们', '"⟦1⟧"太好笑了兄弟们'],
    ['"https://x.com/a"太好笑了，a/b', '"⟦1⟧"太好笑了，a/b'],
    ['"https://x.com/a"，你看了吗?ok', '"⟦1⟧"，你看了吗?ok'],
    ["'https://x.com/a'c'est top", "'⟦1⟧'c'est top"],
    ['"x.com/a"is great', '"⟦1⟧"is great'],
    ['"https://x.com/a","example.com/b"', '"⟦1⟧","⟦2⟧"'],
    ['"https://x.com/a"、"youtube.com/watch?v=1"', '"⟦1⟧"、"⟦2⟧"'],
    ['youtube.com/@bob，24/7直播', '⟦1⟧，24/7直播'],
    ['x.com/a，5/2/10', '⟦1⟧，5/2/10'],
    ['"https://x.com/a?b=c"[emote:1:KEKW]and/or', '"⟦1⟧"[emote:1:KEKW]and/or'],
    ['x.com/a?b=c，[emote:1:KEKW]and/or', '⟦1⟧，[emote:1:KEKW]and/or'],
    ["x.com's new look", "⟦1⟧'s new look"],
    ['x.com/a，太好笑了兄弟们', '⟦1⟧，太好笑了兄弟们'],
    ['x.com/a，你看了吗?', '⟦1⟧，你看了吗?'],
    ['x.com/a，我觉得5/2/10很好', '⟦1⟧，我觉得5/2/10很好'],
    ['x.com/aを見て、笑った/泣いた', '⟦1⟧を見て、笑った/泣いた'],
    ['x.com，太好笑了a/b', '⟦1⟧，太好笑了a/b'],
    ['x.com/aを見てからyoutube.com/watch?v=1も見て', '⟦1⟧を見てから⟦2⟧も見て'],
    ['x.com/a，看https://example.academy/x?token=abc', '⟦1⟧，看⟦2⟧'],
    ['x.com/a，看www.example.com/x?token=abc', '⟦1⟧，看⟦2⟧'],
  ])('leaves the sentence around an address to be translated: %s', (line, text) => expect(maskLinks(line).text).toBe(text));
  it.each([
    ['https://example.com/a，看https://example.academy/x?token=abc', '，看'],
    ['https://example.com/a，https://example.academy/x?token=abc', '，'],
    ['https://example.com/a（看https://example.academy/x?token=abc', '（看'],
  ])('gives two whole addresses when the second starts a link: %s', (line, between) => {
    expect(maskLinks(`${line} 見て`).text).toBe(`\u27e61\u27e7${between}\u27e62\u27e7 見て`);
  });
  // Its first run alone takes the browser tens of milliseconds, and a flood paid for each line.
  it('never runs the rule on a line with no sign of an address', () => {
    const runs = [vi.spyOn(LINK_RE, Symbol.replace as never), vi.spyOn(LINK_RE, Symbol.matchAll as never)];
    const lines = (['A', 'B', 'E'] as const).flatMap((kind) => flood(kind, 100)).map((l) => l.parts.map((p) => ('text' in p ? p.text : `[emote:1:${p.emote}]`)).join(' '));
    for (const line of [...lines, 'wait... what', '太好笑了。', 'ok. fine', 'a : b // c', '@bob hi']) {
      expect(maskLinks(line).text).toBe(line);
      expect(linksIn(line)).toEqual([]);
    }
    for (const run of runs) expect(run).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
  it('still finds every address by the sign it holds', () => {
    for (const line of ['http://a', 'HTTPS://"x?token=abc', 'www..', 'WWW.a', 'x.com', 'a.b.gg/x', 'jean@example.com', '@stream.tv', 'página.com.br', 'x.com/a，b?token=abc', '...x.com', '草www...https://a']) {
      expect(linksIn(line).map((l) => l[0]), line).toEqual(line.match(LINK_RE));
    }
  });
  it('reads a trap of 2000 characters in no time', () => {
    const traps = ['，', '（', '（a', 'a）', '，http', '，xhttps:/', '，%3', "'", "'a", '"，', "'-", '，-a', "'a.", '，a.a.a.a.', 'を', 'を?a', "'?", '，&a', '"\'', '，----'];
    for (const start of ['https://example.com/', 'https://example.com/?', 'https://', 'example.com/', 'example.com', '']) {
      for (const trap of traps) {
        const from = performance.now();
        maskLinks(start + trap.repeat(2000 / trap.length));
        expect(performance.now() - from, start + trap).toBeLessThan(500);
      }
    }
  });
  it('sends the sentence behind that punctuation, and puts the address back', () => {
    const sent = maskLinks('https://b23.tv/abc，太好笑了兄弟们');
    expect(sent.text).toBe('\u27e61\u27e7，太好笑了兄弟们');
    expect(unmaskLinks('\u27e61\u27e7, trop drôle les gars', sent.links)).toBe('https://b23.tv/abc, trop drôle les gars');
  });

  it.each([
    ['Arabic question mark', 'هل رأيت discord.gg/abc؟', 'discord.gg/abc'],
    ['Arabic comma', 'ادخل https://example.com/a، شكرا', 'https://example.com/a'],
    ['Arabic semicolon', 'ادخل x.com/a؛ شكرا', 'x.com/a'],
    ['Urdu full stop', 'x.com/a۔', 'x.com/a'],
    ['Hindi full stop', 'यहाँ देखो x.com/a।', 'x.com/a'],
  ])('leaves out the punctuation of another script: %s', (_sign, line, link) => expect(found(line)).toEqual([link]));
  it('leaves the punctuation of the sentence out, and keeps the brackets of an address', () => {
    for (const [line, link] of [
      ['have you seen x.com/a?', 'x.com/a'],
      ['(see x.com/a) ok', 'x.com/a'],
      ['look: https://example.com/a...', 'https://example.com/a'],
      ['"www.example.com/a!!"', 'www.example.com/a'],
      ['x.com/wiki/A_(b)', 'x.com/wiki/A_(b)'],
      ['x.com/watch?v=1', 'x.com/watch?v=1'],
    ] as const) {
      expect(found(line), line).toEqual([link]);
    }
  });

  // The name before the @ stayed a word and the rest a link: the address came back in two pieces.
  it('takes a mail address whole, never its domain alone', () => {
    expect(found('mail me at jean.paul@mail.orange.fr please')).toEqual(['jean.paul@mail.orange.fr']);
    expect(found('hi @mail.orange.fr')).toEqual([]);
  });

  it('takes the port, the query and the accents of an address, and the path behind a name after an at sign', () => {
    for (const [line, link] of [
      ['example.com?x=1 hi', 'example.com?x=1'],
      ['example.com:8080/path is up', 'example.com:8080/path'],
      ['ver minha página.com.br/x ok', 'página.com.br/x'],
      ['promoção.com/x', 'promoção.com/x'],
      ['hi @mysite.com/drop come', 'mysite.com/drop'],
      ['lemonde.fr: read it', 'lemonde.fr'],
    ] as const) {
      expect(found(line), line).toEqual([link]);
    }
  });

  // Any two to six letters before a slash passed for the ending of an address.
  it('leaves words joined by a dot and a slash alone', () => {
    for (const line of ['gracias.amigos/as los quiero', 'es genial.chicos/as', 'what.is/this', 'and.or/maybe']) {
      expect(found(line), line).toEqual([]);
    }
  });

  it('leaves words joined by a dot alone', () => {
    for (const line of ['ok.so what now', 'e.g. this one', 'look.at this', 'kkk.eu também quero', 'isso.ca sim', 'nice.thanks', '1.5/10 game', 'es.es verdad']) {
      expect(found(line), line).toEqual([]);
    }
  });
});

describe('maskLinks and unmaskLinks', () => {
  it('numbers links after the placeholders a line already has, and puts them back as typed', () => {
    const sent = maskLinks('⟦1⟧ on x.com/someone and t.me/group');
    expect(sent.text).toBe('⟦1⟧ on ⟦2⟧ and ⟦3⟧');
    expect(unmaskLinks('⟦1⟧ sur ⟦ 2 ⟧ et ⟦3⟧', sent.links)).toBe('⟦1⟧ sur x.com/someone et t.me/group');
  });

  it('adds a link the engine dropped at the end, never loses it', () => {
    const sent = maskLinks('see lemonde.fr');
    expect(unmaskLinks('voir', sent.links)).toBe('voir lemonde.fr');
  });

  // Links never reach an engine (PRIVACY.md): with no placeholder to trust, they stay home.
  it('sends a line with brackets of its own without its links, and adds them to the answer', () => {
    const sent = maskLinks('⟦ see x.com/a now');
    expect(sent.text).toBe('⟦ see now');
    expect(unmaskLinks('⟦ voir maintenant', sent.links)).toBe('⟦ voir maintenant x.com/a');
  });

  it('takes away the pieces of a placeholder the engine pulled apart, and keeps whole ones', () => {
    const sent = maskLinks('⟦1⟧ go to x.com/a now');
    expect(unmaskLinks('⟦1⟧ allez à ⟦ 2 maintenant ⟧', sent.links)).toBe('⟦1⟧ allez à maintenant x.com/a');
  });
});

describe('a chat line, from marks to placeholders to links', () => {
  const same = (t: string): string => t;

  it('numbers the links after the names, whatever the case of the mark, and gives each back', () => {
    const many = Array.from({ length: 800 }, (_, i) => `l${i}.com`);
    const sent = placeholders(many.map((_, i) => linkMark(i)).join(' ').toLowerCase().replace(/kturl/g, 'KTURL'));
    expect(sent.startsWith('\u27e62\u27e7 \u27e63\u27e7')).toBe(true);
    expect(placeLinks(sent, many.join(' '), many, same).text).toBe(many.join(' '));
  });

  // The Turkish small letter of I is not i: the ninth mark was no mark any more.
  it('survives a line in capitals lowered as Turkish', () => {
    const marks = Array.from({ length: 30 }, (_, i) => linkMark(i)).join(' ');
    expect(placeholders(marks.toLocaleLowerCase('tr'))).toBe(placeholders(marks));
  });

  it('reads a language on the words, a name included', () => {
    expect(linkFree('\u27e61\u27e7 see \u27e62\u27e7 now')).toBe('\u27e61\u27e7 see now');
  });

  it('leaves the brackets the reader typed alone, and puts the links after', () => {
    expect(placeLinks('\u27e62\u27e7 vois', '\u27e62\u27e7 see x.com/a', ['x.com/a'], same).text).toBe('\u27e62\u27e7 vois x.com/a');
  });
});

describe('a table answer beside a name or a link', () => {
  const table = (words: string) => (words === 'merci' ? 'thanks' : undefined);
  it('keeps each place where it was, the signs at the end too', () => {
    expect(answerAround('merci \u27e62\u27e7', table)).toBe('thanks \u27e62\u27e7');
    expect(answerAround('merci \u27e62\u27e7!!', table)).toBe('thanks \u27e62\u27e7!!');
    expect(answerAround('\u27e62\u27e7 merci', table)).toBe('\u27e62\u27e7 thanks');
  });
  it('gives none when a place is among the words, or before a question', () => {
    expect(answerAround('good \u27e62\u27e7 luck', () => 'x')).toBeUndefined();
    expect(answerAround('merci \u27e62\u27e7?', () => 'x')).toBeUndefined();
  });
});

describe('the space around a link', () => {
  const same = (t: string) => t;
  const links = ['x.com/a', 'x.com/b'];
  it('is there whatever stood around the link in the typed line', () => {
    expect(placeLinks('regarde \u27e62\u27e7 \u27e63\u27e7maintenant', 'watch x.com/abc x.com/a now', ['x.com/abc', 'x.com/a'], same).text).toBe('regarde x.com/abc x.com/a maintenant');
    expect(placeLinks('regarde \u27e62\u27e7maintenant', 'watch x.com/a, now', ['x.com/a'], same).text).toBe('regarde x.com/a maintenant');
    expect(unmaskLinks('regarde \u27e61\u27e7maintenant', maskLinks('watch x.com/a, now').links)).toBe('regarde x.com/a maintenant');
    // A kept name (glossary.ts) is a word too, once it is back.
    expect(unmaskLinks('\u27e61\u27e7\u27e62\u27e7', maskLinks('\u27e61\u27e7 x.com/a').links)).toBe('\u27e61\u27e7 x.com/a');
    expect(unmaskLinks('\u27e62\u27e7\u27e61\u27e7', maskLinks('\u27e61\u27e7 x.com/a').links)).toBe('x.com/a \u27e61\u27e7');
  });
  it('comes back between two links, and beside a word', () => {
    expect(placeLinks('regarde \u27e62\u27e7\u27e63\u27e7', 'watch x.com/a x.com/b', links, same).text).toBe('regarde x.com/a x.com/b');
    expect(placeLinks('regarde \u27e62\u27e7maintenant', 'watch x.com/a now', ['x.com/a'], same).text).toBe('regarde x.com/a maintenant');
    expect(placeLinks('regarde\u27e62\u27e7', 'watch x.com/a', ['x.com/a'], same).text).toBe('regarde x.com/a');
    const { links: masked } = maskLinks('watch x.com/a x.com/b now');
    expect(unmaskLinks('regarde\u27e61\u27e7\u27e62\u27e7maintenant', masked)).toBe('regarde x.com/a x.com/b maintenant');
  });
  it('is not added in a script without spaces, nor before a sign', () => {
    expect(placeLinks('\u27e62\u27e7を見て', 'watch x.com/a', ['x.com/a'], same).text).toBe('x.com/aを見て');
    expect(placeLinks('ดู\u27e62\u27e7นี่', 'watch x.com/a this', ['x.com/a'], same).text).toBe('ดูx.com/aนี่');
    expect(placeLinks('regarde \u27e62\u27e7!', 'watch x.com/a now!', ['x.com/a'], same).text).toBe('regarde x.com/a!');
    expect(unmaskLinks('\u27e61\u27e7を見て', maskLinks('x.com/aを見て').links)).toBe('x.com/aを見て');
  });
});

describe('a site name typed as an @name', () => {
  it('is kept whole', () => {
    expect(maskLinks('hola @stream.tv que tal').text).toBe('hola \u27e61\u27e7 que tal');
    expect(maskLinks('hola @stream.tv, que tal').links[0]?.link).toBe('@stream.tv');
  });
  it('is not found in an address, nor in a name before a sentence', () => {
    expect(maskLinks('mail jean@stream.tv').links[0]?.link).toBe('jean@stream.tv');
    expect(maskLinks('thanks @bob.it was great').links).toEqual([]);
  });
});

describe('placeLinks, when the glossary leaves no word', () => {
  // Shown with the link alone, the line would replace the message with the address the reader already sees.
  it('shows nothing beside a link', () => {
    expect(placeLinks('spam ⟦2⟧', 'spam x.com/a', ['x.com/a'], (t) => t.replace('spam', ''))).toEqual({ text: '', words: '' });
  });
});

describe('the edges of putting a link back', () => {
  it('shows nothing when the glossary leaves no word on a line without a link', () => {
    expect(placeLinks('drop', 'drop', [], () => '', ['@a'])).toEqual({ text: '', words: '' });
  });

  it('puts a space back before a link glued behind one letter', () => {
    expect(placeLinks('a⟦2⟧', 'a x.com/y', ['x.com/y'], (t) => t).text).toBe('a x.com/y');
  });

  it('takes the pieces of a dropped placeholder out when the line has one link and no name', () => {
    expect(unmaskLinks('salut ⟦ voila', [{ mark: 1, link: 'x.com/a' }])).toBe('salut voila x.com/a');
  });

  it('leaves a link before the end of a sentence to the engine', () => {
    expect(answerAround('gg x.com/a!', () => 'bien joué')).toBeUndefined();
  });
});
