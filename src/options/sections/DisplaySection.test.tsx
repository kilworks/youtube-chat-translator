import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { defaultSettings, type Settings } from '~/shared/settings';
import { I18nProvider } from '~/shared/i18nContext';
import { fr } from '~/shared/i18n/fr';
import { DisplaySection } from './DisplaySection';

const SAMPLE = '¿alguien más está viendo esto?';

function mount(patch: Partial<Settings>, onPatch: (p: Partial<Settings>) => void = () => undefined): HTMLElement {
  const root = document.createElement('div');
  document.body.appendChild(root);
  // act flushes the effect synchronously for a sync callback; the thenable it
  // hands back is only useful for async ones, so it is deliberately dropped.
  void act(() => {
    render(
      <DisplaySection settings={{ ...defaultSettings(), ...patch }} onPatch={onPatch} />,
      root,
    );
  });
  return root;
}

afterEach(() => {
  document.body.innerHTML = '';
  document.documentElement.classList.remove('kt-hide-original');
});

// The preview is built by the content script's own inject(), so the class it ends
// up with is the same one a real chat line would get. Picking a style has to move
// that class, otherwise the preview is decoration rather than an answer to "what
// does this style look like".
describe('what the writing preview uses', () => {
  const OFF = 'On-device only sends nothing online: the compose preview is off.';
  it('claims no shared engine, and says it is off under on-device only', () => {
    expect(mount({}).textContent).not.toMatch(/same engine/i);
    expect(mount({}).textContent).not.toContain(OFF);
    expect(mount({ engineMode: 'local-only' }).textContent).toContain(OFF);
  });
});

describe('display style preview', () => {
  it.each([
    ['below', 'kt-translation'],
    ['inline', 'kt-translation-inline'],
    ['replace', 'kt-translation-replace'],
  ] as const)('renders %s with the real %s class', (style, cls) => {
    const root = mount({ displayStyle: style });
    const shown = root.querySelector(`.${cls}`);
    expect(shown).not.toBeNull();
    expect(shown?.textContent).toContain('is anyone else seeing this?');
  });

  /**
   * `hover` shows nothing until you point at the line, so a preview that drew a
   * finished translation described one of the other three styles.
   *
   * "Nothing" is now literal. It used to append a green "Hover to translate"
   * under every message, worth +61% of row height measured against an untouched
   * line, so the preview has to show the absence rather than the label.
   */
  it('previews hover as the nothing it draws', () => {
    const root = mount({ displayStyle: 'hover' });
    const mark = root.querySelector('.kt-hover-armed');
    expect(mark, 'the row was never armed').not.toBeNull();
    expect(mark!.textContent, 'the marker is bookkeeping, not a label').toBe('');
    expect(
      root.querySelector('.kt-translation'),
      'a finished translation is exactly what hover does not show',
    ).toBeNull();
  });

  it('offers every value the schema accepts', () => {
    const root = mount({});
    const labels = [...root.querySelectorAll('button')].map((b) => b.textContent ?? '');
    for (const label of ['Below', 'Inline', 'Replace', 'On hover']) {
      expect(
        labels.some((l) => l.includes(label)),
        `no card for ${label}`,
      ).toBe(true);
    }
  });

  it('keeps the sample original next to the translation', () => {
    const root = mount({ displayStyle: 'below' });
    expect(root.textContent).toContain(SAMPLE);
  });

  it('shows the source badge only when that setting is on', () => {
    // .kt-src-flag since the drawn 16x12 flags took the .kt-flag name; this
    // preview renders through injector.ts, so it follows the badge's real class.
    expect(mount({ showSourceBadge: true }).querySelector('.kt-src-flag')).not.toBeNull();
    document.body.innerHTML = '';
    expect(mount({ showSourceBadge: false }).querySelector('.kt-src-flag')).toBeNull();
  });

  // The hide-original rule lives on the document root, so the preview shows what
  // the toggle does rather than describing it.
  it('follows the keep-original toggle', () => {
    mount({ showOriginal: false });
    expect(document.documentElement.classList.contains('kt-hide-original')).toBe(true);
    document.body.innerHTML = '';
    mount({ showOriginal: true });
    expect(document.documentElement.classList.contains('kt-hide-original')).toBe(false);
  });
});

/**
 * `replace` hides the original itself, so "keep original text visible" cannot
 * do anything while it is selected. Leaving the switch live would put the same
 * defect back that this style was just fixed for: a control that moves and
 * changes nothing.
 */
describe('keep-original while Replace is selected', () => {
  const keepOriginal = (root: HTMLElement) =>
    [...root.querySelectorAll('input[type=checkbox]')].find((i) =>
      (i.closest('label')?.textContent ?? '').includes('Keep original text visible'),
    ) as HTMLInputElement | undefined;

  it('turns the switch off and says why', () => {
    const root = mount({ displayStyle: 'replace' });
    const box = keepOriginal(root);
    expect(box, 'the keep-original switch was not found at all').toBeDefined();
    expect(box!.disabled).toBe(true);
    expect(root.textContent).toContain('The Replace style always hides it.');
  });

  // Control: the switch is live under the styles that do leave an original
  // standing, or the assertion above would pass on a switch that is never
  // usable at all.
  it.each(['below', 'inline'] as const)('leaves it usable under %s', (style) => {
    const root = mount({ displayStyle: style });
    expect(keepOriginal(root)!.disabled).toBe(false);
    expect(root.textContent).not.toContain('The Replace style always hides it.');
  });
});

const group = (root: HTMLElement, name: string) =>
  [...root.querySelectorAll<HTMLElement>('[role=radiogroup]')].find(
    (g) => document.getElementById(g.getAttribute('aria-labelledby') ?? '')?.textContent === name,
  );

// Three to five choices behind a <select> cost a click and hide the options.
describe('small sets are shown as choices, not dropdowns', () => {
  it.each([
    ['Font', 5],
    ['Density', 3],
    ['Chat theme', 3],
    ['Accent colour', 4],
    ['Clicking the preview', 2],
    ['Key that swaps in the translation', 2],
  ])('%s is a radio group of %i', (name, n) => {
    const root = mount({});
    const g = group(root, name);
    expect(g, `no radio group named ${name}`).toBeDefined();
    expect(g!.querySelectorAll('[role=radio]')).toHaveLength(n);
  });

  it('leaves the language pickers as the only dropdowns', () => {
    expect(mount({}).querySelectorAll('select')).toHaveLength(2);
  });

  it('names each accent swatch by its colour and reports the pick', () => {
    const onPatch = vi.fn();
    const root = mount({ accent: 'kick' }, onPatch);
    const swatches = [...group(root, 'Accent colour')!.querySelectorAll<HTMLElement>('[role=radio]')];
    expect(swatches.map((s) => s.getAttribute('aria-label'))).toEqual(['Cyan', 'Violet', 'Green', 'Amber']);
    swatches[2]!.click();
    expect(onPatch).toHaveBeenCalledWith({ accent: 'green' });
  });

  it('maps the compose choices onto their stored values', () => {
    const onPatch = vi.fn();
    const root = mount({ composeInsertMode: 'insert', composeInsertKey: 'tab-and-enter' }, onPatch);
    const pick = (name: string, label: string) =>
      [...group(root, name)!.querySelectorAll<HTMLElement>('[role=radio]')].find((r) => r.textContent === label)!.click();
    pick('Clicking the preview', 'Copies it');
    expect(onPatch).toHaveBeenCalledWith({ composeInsertMode: 'copy' });
    pick('Key that swaps in the translation', 'Ctrl/Cmd+Enter only');
    expect(onPatch).toHaveBeenCalledWith({ composeInsertKey: 'ctrl-enter' });
    expect(onPatch).toHaveBeenCalledTimes(2);
  });

  it('maps the compose choices back the other way', () => {
    const onPatch = vi.fn();
    const root = mount({ composeInsertMode: 'copy', composeInsertKey: 'ctrl-enter' }, onPatch);
    const pick = (name: string, label: string) =>
      [...group(root, name)!.querySelectorAll<HTMLElement>('[role=radio]')].find((r) => r.textContent === label)!.click();
    pick('Clicking the preview', 'Puts it in the chat box');
    expect(onPatch).toHaveBeenLastCalledWith({ composeInsertMode: 'insert' });
    pick('Key that swaps in the translation', 'Tab or Ctrl/Cmd+Enter');
    expect(onPatch).toHaveBeenLastCalledWith({ composeInsertKey: 'tab-and-enter' });
    expect(onPatch).toHaveBeenCalledTimes(2);
  });
});

// The settings that change the preview sat below it and changed out of view.
describe('preview stays in view', () => {
  it('is pinned at the top of its card, above every setting it shows', () => {
    const root = mount({});
    const preview = root.querySelector<HTMLElement>('[data-kt-preview]');
    expect(preview, 'no pinned preview').not.toBeNull();
    expect(preview!.classList.contains('sticky')).toBe(true);
    expect(preview!.classList.contains('bg-kick-surface')).toBe(true);
    // No hard cut under it, and no 43% of a 400% zoom viewport.
    expect(preview!.classList.contains('border-b')).toBe(true);
    expect(preview!.classList.contains('border-kick-stroke')).toBe(true);
    expect(preview!.className).toContain('[@media(max-height:500px)]:static');
    const card = preview!.closest('section')!;
    const first = card.querySelector('button, input, select');
    expect(preview!.compareDocumentPosition(first!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('style cards state', () => {
  const cards = (root: HTMLElement) =>
    [...root.querySelectorAll<HTMLElement>('button[aria-pressed]')];

  it('presses only the chosen card and ticks it', () => {
    const root = mount({ displayStyle: 'inline' });
    const c = cards(root);
    expect(c.map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false', 'false']);
    expect(c.map((b) => b.querySelector('use')?.getAttribute('href') ?? null)).toEqual([null, '#i-card-check', null, null]);
    expect(root.querySelector('symbol#i-card-check path')?.getAttribute('d')).toBe('M20 6 9 17l-5-5');
  });
});

describe('labels are tied to their control', () => {
  it('every label has a for that resolves to a control', () => {
    const root = mount({});
    // A switch is its own label element and needs no for.
    const labels = [...root.querySelectorAll('label:not(.kt-switch)')];
    expect(labels.length).toBeGreaterThanOrEqual(4);
    for (const l of labels) {
      const f = l.getAttribute('for');
      expect(f, l.textContent ?? '').toBeTruthy();
      expect(document.getElementById(f!)).not.toBeNull();
    }
  });
});

// Segments hugged the start while switches hugged the end (critic minor): the
// compact controls now sit on the switches' end column, label at the start.
describe('one shared column', () => {
  it('puts sliders and segmented groups on the end column, like the switches', () => {
    const root = mount({});
    const rows = [...root.querySelectorAll<HTMLElement>('.kt-row-inline')];
    // 2 sliders + 4 groups in Display style, 2 groups in Compose preview.
    expect(rows).toHaveLength(8);
    for (const r of rows) {
      expect(r.querySelector(':scope > .ms-auto'), r.textContent ?? '').not.toBeNull();
      expect(r.querySelector(':scope > .kt-label')).toBeNull();
    }
    for (const s of root.querySelectorAll('.kt-switch')) expect(s.hasAttribute('data-reverse')).toBe(true);
  });

  it('keeps 8px under a label when a row wraps', () => {
    const css = readFileSync('src/options/styles.css', 'utf8');
    const rule = css.slice(css.indexOf('.kt-row-inline {'), css.indexOf('}', css.indexOf('.kt-row-inline {')));
    expect(rule).toMatch(/gap-y-2\b/);
    expect(rule).toMatch(/justify-between/);
  });
});

describe('plain words', () => {
  it('drops the warning and the "(off = ...)" phrasing', () => {
    const text = mount({}).textContent ?? '';
    expect(text).not.toContain('may still change');
    expect(text).not.toContain('(off =');
    expect(text).not.toContain('(toggle live)');
  });

  it('keeps meaningful text at 12px or more', () => {
    const src = readFileSync('src/options/sections/DisplaySection.tsx', 'utf8');
    expect(src.match(/text-\[(9|10|11)px\]/g)).toBeNull();
  });
});

describe('style cards at 320px', () => {
  // The recommended badge ran out of its card over the next one.
  it('lets the card heading wrap', () => {
    const root = mount({});
    const head = root.querySelector('button[aria-pressed] > div')!;
    expect(head.className).toContain('flex-wrap');
  });
});

// UI-06 and UI-16.
describe('the preview follows the accent, and the sliders speak their value', () => {
  // R-09: the accent went on the root, so the whole options page took the previewed colour.
  it('stamps the accent on the preview box only, never on the page', () => {
    const root = mount({ accent: 'violet' });
    expect(root.querySelector('[data-kt-preview]')?.getAttribute('data-kt-accent')).toBe('violet');
    expect(document.documentElement.getAttribute('data-kt-accent')).toBeNull();
    expect(document.documentElement.getAttribute('data-kt-scheme')).toBeNull();
    expect(readFileSync('src/shared/theme.css', 'utf8')).toContain("[data-kt-preview][data-kt-accent='violet']");
  });

  it('shows each accent in the colour theme.css gives it', () => {
    const theme = readFileSync('src/shared/theme.css', 'utf8');
    const section = readFileSync('src/options/sections/DisplaySection.tsx', 'utf8');
    const swatches = [...section.matchAll(/value: '(\w+)', label: t\('\w+'\), color: 'rgb\(([\d ]+)\)'/g)];
    expect(swatches.map((m) => m[1])).toEqual(['kick', 'violet', 'green', 'amber']);
    for (const [, value, rgb] of swatches) {
      const from = value === 'kick' ? theme.indexOf(':root {') : theme.indexOf(`[data-kt-preview][data-kt-accent='${value}'] {`);
      expect(/--kt-green-rgb:\s*([\d ]+);/.exec(theme.slice(from))?.[1]).toBe(rgb);
    }
  });

  it('gives every slider its value as the screen writes it', () => {
    const root = mount({ translatedFontScale: 0.85 });
    const sliders = [...root.querySelectorAll<HTMLInputElement>('input[type="range"]')];
    expect(sliders.length).toBeGreaterThan(0);
    for (const s of sliders) expect(s.getAttribute('aria-valuetext')).not.toBeNull();
    expect(sliders.some((s) => s.getAttribute('aria-valuetext')?.includes('85'))).toBe(true);
  });
});

describe('manual start', () => {
  const find = (root: HTMLElement) =>
    [...root.querySelectorAll('label')].find((l) => (l.textContent ?? '').includes('Translate a channel only after I switch it on in the bar'))
      ?.querySelector('input') as HTMLInputElement | undefined;

  it('is off by default and turns the manual mode on', () => {
    const onPatch = vi.fn();
    const root = mount({}, onPatch);
    const box = find(root);
    expect(box).toBeDefined();
    expect(box!.checked).toBe(false);
    void act(() => box!.click());
    expect(onPatch).toHaveBeenCalledWith({ startMode: 'manual' });
  });

  it('shows the manual mode as on and turns it off', () => {
    const onPatch = vi.fn();
    const root = mount({ startMode: 'manual' }, onPatch);
    const box = find(root);
    expect(box!.checked).toBe(true);
    void act(() => box!.click());
    expect(onPatch).toHaveBeenCalledWith({ startMode: 'auto' });
  });
});

// Writing in YouTube chat needs a YouTube account, so the sending half never ran for real. The
// person reads that beside the switch, in the language of the interface.
describe('the compose preview says it was never tested', () => {
  const UNTESTED = 'Not tested with a real account: writing in YouTube chat requires a YouTube account.';
  const section = (root: HTMLElement) =>
    [...root.querySelectorAll('section')].find((s) => s.querySelector('#compose-untested'));

  it('in English, in the section of its switch', () => {
    const root = mount({});
    const note = root.querySelector('#compose-untested');
    expect(note?.textContent).toBe(UNTESTED);
    expect(section(root)?.querySelector('h2')?.textContent).toBe('Compose preview');
  });

  it('in French when the interface is in French', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    void act(() => {
      render(
        <I18nProvider value={(k) => fr[k] ?? k}>
          <DisplaySection settings={defaultSettings()} onPatch={() => undefined} />
        </I18nProvider>,
        root,
      );
    });
    expect(root.querySelector('#compose-untested')?.textContent).toBe(
      "Non testé avec un vrai compte : écrire dans le chat YouTube demande un compte YouTube.",
    );
  });
});

describe('keeping deleted messages', () => {
  const box = (root: HTMLElement) =>
    [...root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].find((i) =>
      i.closest('label')?.textContent?.includes('Keep messages deleted by a moderator'),
    );

  it('is a switch, off by default, that saves keepDeleted', () => {
    const patches: Partial<Settings>[] = [];
    const root = mount({}, (p) => patches.push(p));
    const input = box(root);
    expect(input, 'no switch for it').toBeDefined();
    expect(input!.checked).toBe(false);
    void act(() => {
      input!.click();
    });
    expect(patches).toContainEqual({ keepDeleted: true });
  });
});
// Browser sync takes 120 writes a minute. A slider that saved at every step of a drag spent
// them in a few back and forth moves, and the settings were then refused.
describe('dragging a slider', () => {
  it('shows every step in the preview and saves once, on release', () => {
    const onPatch = vi.fn();
    const root = mount({}, onPatch);
    const slider = root.querySelector<HTMLInputElement>('input[type="range"]')!;
    const drag = (v: string) =>
      void act(() => {
        slider.value = v;
        slider.dispatchEvent(new Event('input', { bubbles: true }));
      });
    for (const v of ['1.05', '1.1', '1.2']) drag(v);
    expect(slider.getAttribute('aria-valuetext')).toBe('120%');
    expect(document.documentElement.style.cssText).toContain('1.2');
    expect(onPatch).not.toHaveBeenCalled();
    void act(() => void slider.dispatchEvent(new Event('change', { bubbles: true })));
    expect(onPatch.mock.calls).toEqual([[{ translatedFontScale: 1.2 }]]);
  });

  it('goes back to the saved value when the save is refused', async () => {
    const root = mount({}, () => undefined);
    const slider = root.querySelector<HTMLInputElement>('input[type="range"]')!;
    await act(async () => {
      slider.value = '1.2';
      slider.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(slider.getAttribute('aria-valuetext')).toBe('120%');
    await act(async () => void slider.dispatchEvent(new Event('change', { bubbles: true })));
    expect(slider.getAttribute('aria-valuetext')).toBe('100%');
    expect(slider.value).toBe('1');
  });
});
