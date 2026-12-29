import { afterEach, describe, expect, it } from 'vitest';
import { endonymFor, fillLangMenu, makeLangMenu, matchesQuery } from './langMenu';
import { setUiLocale } from '~/shared/languages';

// P3-1: each language also under its own name (Deutsch, 日本語), and a filter
// that finds the localised name, that name and the ISO code.

afterEach(() => {
  setUiLocale(undefined);
  document.body.innerHTML = '';
});

const open = (locale: string): HTMLElement => {
  setUiLocale(locale);
  const menu = makeLangMenu('kt-test-menu');
  document.body.appendChild(menu);
  fillLangMenu(menu, { code: 'auto', favorites: [] }, { onPick: () => {}, onAuto: () => {} }, () => {});
  return menu;
};
const row = (menu: HTMLElement, code: string) => menu.querySelector<HTMLElement>(`.kt-lang-row[data-code="${code}"]`)!;
const filter = (menu: HTMLElement, q: string): string[] => {
  const input = menu.querySelector<HTMLInputElement>('.kt-lang-input')!;
  input.value = q;
  input.dispatchEvent(new Event('input'));
  return [...menu.querySelectorAll<HTMLElement>('.kt-lang-row')].filter((r) => !r.hidden).map((r) => r.dataset.code!);
};

describe('endonymFor', () => {
  it('gives the own name when it differs', () => {
    expect(endonymFor('German', 'Deutsch')).toBe('Deutsch');
    expect(endonymFor('ドイツ語', 'Deutsch')).toBe('Deutsch');
  });

  // A row that says "Deutsch / Deutsch" repeats itself; case and accents alone
  // ("français" against "Français") are the same word too.
  it('gives nothing when the two are the same word', () => {
    expect(endonymFor('Deutsch', 'Deutsch')).toBeUndefined();
    expect(endonymFor('français', 'Français')).toBeUndefined();
    expect(endonymFor('German', undefined)).toBeUndefined();
  });
});

describe('matchesQuery with the own name', () => {
  it.each(['ㅎ', '하', '한ㄱ', '한국'])('finds Korean while %s is being typed', (typed) => expect(matchesQuery('Korean', 'ko', typed, '한국어')).toBe(true));

  it('finds a language by its own name', () => {
    expect(matchesQuery('ドイツ語', 'de', 'deutsch', 'Deutsch')).toBe(true);
  });

  it('still finds by localised name and code, and rejects the rest', () => {
    expect(matchesQuery('ドイツ語', 'de', 'ドイツ', 'Deutsch')).toBe(true);
    expect(matchesQuery('ドイツ語', 'de', 'de', 'Deutsch')).toBe(true);
    expect(matchesQuery('ドイツ語', 'de', 'zzz', 'Deutsch')).toBe(false);
  });
});

describe('the language panel shows and searches the own name', () => {
  it('prints the own name under the localised one in a Japanese interface', () => {
    const menu = open('ja');
    const de = row(menu, 'de');
    expect(de.querySelector('.kt-lang-name')!.textContent).not.toBe('Deutsch');
    const own = de.querySelector<HTMLElement>('.kt-lang-native')!;
    expect(own.textContent).toBe('Deutsch');
    expect(own.lang).toBe('de');
    expect(de.title).toContain('Deutsch');
  });

  // Control: the row in the interface's own language does not repeat itself.
  it('adds nothing where the two names are one', () => {
    const menu = open('de');
    expect(row(menu, 'de').querySelector('.kt-lang-native')).toBeNull();
    expect(row(menu, 'ja').querySelector('.kt-lang-native')!.textContent).toBe('日本語');
  });

  // For Unicode ł and ı are letters of their own, with no accent to take off.
  it.each([['pl', 'wloski', 'it'], ['pl', 'WŁOSKI', 'it'], ['pl', 'lotewski', 'lv'], ['tr', 'fransizca', 'fr'], ['tr', 'FRANSIZCA', 'fr'], ['tr', 'italiano', 'it']])(
    'finds a %s name typed without its marks: %s',
    (ui, typed, code) => expect(filter(open(ui), typed)).toEqual([code]),
  );

  it('filters on the own name, the localised name and the code', () => {
    const menu = open('ja');
    expect(filter(menu, 'Deutsch')).toEqual(['de']);
    expect(filter(menu, 'ドイツ')).toEqual(['de']);
    expect(filter(menu, 'pt-br')).toEqual(['pt-br']);
  });
});

// Arabic, Hebrew and Persian own names sat against the far edge of their cell
// in a left-to-right list: dir=auto was on the box. The box keeps the list's
// direction; only the text inside runs right to left.
describe('right-to-left own names', () => {
  it('isolates the text, not the box that aligns it', async () => {
    const { isolated } = await import('./langMenu');
    const el = isolated('العربية');
    expect(el.tagName).toBe('BDI');
    expect(el.dir).toBe('auto');
    expect(el.textContent).toBe('العربية');
  });
});

describe('floating bar language menu fixes', () => {
  it('labels auto as reader language, not channel language', () => {
    const menu = open('en');
    const autoRow = row(menu, 'auto');
    expect(autoRow.querySelector('.kt-lang-name')!.textContent).toBe('Auto (your language)');
  });

  it('does not accumulate Escape listeners when reopened multiple times', () => {
    const menu = makeLangMenu('kt-esc-test');
    document.body.appendChild(menu);
    let closes = 0;
    const onClose = () => {
      closes += 1;
    };
    for (let i = 0; i < 5; i++) {
      fillLangMenu(menu, { code: 'auto', favorites: [] }, { onPick: () => {}, onAuto: () => {} }, onClose);
    }
    const input = menu.querySelector<HTMLInputElement>('.kt-lang-input')!;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(closes).toBe(1);
  });
});

describe('a key the input method has, in the search', () => {
  it('leaves Enter, Escape and the arrows to it', () => {
    const menu = makeLangMenu('kt-ime-test');
    document.body.appendChild(menu);
    const did: string[] = [];
    fillLangMenu(menu, { code: 'fr', favorites: [] }, { onPick: (c) => did.push(c), onAuto: () => did.push('auto') }, () => did.push('close'));
    const input = menu.querySelector<HTMLInputElement>('.kt-lang-input')!;
    const press = (key: string, keyCode: number): KeyboardEvent => {
      const e = new KeyboardEvent('keydown', { key, keyCode, isComposing: true, bubbles: true, cancelable: true });
      input.dispatchEvent(e);
      return e;
    };
    for (const key of ['Enter', 'Escape', 'ArrowDown']) expect(press(key, 229).defaultPrevented).toBe(false);
    expect(did).toEqual([]);
    // Given back: Korean and Vietnamese have nothing to pick from.
    press('Enter', 13);
    expect(did).toEqual(['close', 'auto']);
  });
});
