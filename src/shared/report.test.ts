import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyAndOpen, translationReport } from './report';

const line = {
  original: 'hej @kto_to zobacz https://x.pl/a?b=1\nserio, discord.gg/abc',
  translated: '@kto_to look',
  from: 'pl',
  to: 'pt-br',
  provider: 'google',
};

afterEach(() => vi.restoreAllMocks());

describe('names in a public post', () => {
  const said = (original: string) => translationReport({ ...line, original }, 'Slang', '', 'x').split('\n')[0]!.replace('Original line: ', '');

  it.each([
    ['@하늘★별 안녕', '@user 안녕'],
    ['สวัสดี @น้ำใส ครับ', 'สวัสดี @user ครับ'],
    ['@हिन्दी नमस्ते', '@user नमस्ते'],
    ['＠田中・太郎 すごい', '@user すごい'],
    ['@one, @two_2! hi', '@user, @user! hi'],
  ])('takes the whole name out of %s', (original, shown) => {
    expect(said(original)).toBe(shown);
  });
});

describe('the report a reader pastes on Discord', () => {
  it('names nobody, carries no link and keeps one field per line', () => {
    const text = translationReport(line, 'Slang', 'look at this', 'Kick Chat Translator 1.0.0');
    expect(text.split('\n')).toEqual([
      'Original line: hej @user zobacz [link] serio, [link]',
      'Its language: Polish (pl)',
      'Read in: Brazilian Portuguese (pt-br)',
      'What you got: @user look',
      'What it should say: look at this',
      'Problem: Slang',
      'Engine: google',
      'Version: Kick Chat Translator 1.0.0',
    ]);
  });

  it('leaves an unknown language without a code, so no reviewer is called', () => {
    const glued = translationReport({ ...line, original: 'thanks to @Alice for the raid', translated: '@Aliceのレイドに感謝します' }, 'Slang', '@alice、レイドありがとう', 'x');
    expect(glued).toContain('What you got: @userのレイドに感謝します\n');
    expect(glued).toContain('What it should say: @user、レイドありがとう\n');
    expect(translationReport({ ...line, from: 'auto' }, 'Slang', '', 'x')).toContain('Its language: unknown\n');
  });

  it('does not open Discord when nothing was copied', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.reject(new Error('denied')) } });
    expect(await copyAndOpen('a', 'https://discord.gg/x')).toBe(false);
    expect(open).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe('links in a public post', () => {
  const said = (original: string) => translationReport({ ...line, original }, 'Slang', '', 'x').split('\n')[0]!.replace('Original line: ', '');

  it.each([
    ['go to example.com now', 'go to [link] now'],
    ['abc.gg?x=1', '[link]'],
    ['shop.example.co.uk:8080, hurry', '[link] hurry'],
    ['EXAMPLE.COM!', '[link]!'],
    ['write to some.one+chat@example.org', 'write to [link]'],
    ['見てexample.comください', '見て[link]ください'],
  ])('takes out %s, written without https nor a path', (original, shown) => {
    expect(said(original)).toBe(shown);
  });

  it('leaves dots that are not a link', () => {
    for (const text of ['wait...what', 'e.g. this', 'v1.2 at 3.50', 'ok. bye', 'clip.mp4'])
      expect(said(text)).toBe(text);
  });
});

describe('an address in the translation of a line that also names someone', () => {
  const got = (original: string, translated: string) =>
    translationReport({ ...line, original, translated }, 'Slang', translated, 'x').split('\n').filter((l) => l.startsWith('What'));

  it.each([
    ['write bob@gmail.com @gmail', 'écris à bob@gmail.com @gmail'],
    ['mail jean.dupont@gmail.com', 'écris à jean.dupont@gmail.com'],
    ['see @stream.tv', 'regarde @stream.tv'],
    ['@bob write bob@gmail.com', '@bob écris à bob@gmail.com'],
  ])('takes the whole address out of %s', (original, translated) => {
    for (const shown of got(original, translated)) {
      expect(shown).toContain('[link]');
      expect(shown).not.toMatch(/@user\.|gmail|stream/);
    }
  });

  it('still takes out a name before a full stop', () => {
    expect(got('thanks @bob.', 'merci @bob.')[0]).toBe('What you got: merci @user.');
  });
});
