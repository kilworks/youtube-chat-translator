import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { render } from 'preact';
import { channelBlockedBy } from '~/content/filters';
import { FilterSection } from './FilterSection';
import { defaultSettings } from '~/shared/settings';
import { LANGUAGES } from '~/shared/languages';

let host: HTMLDivElement | undefined;

function mount() {
  host = document.createElement('div');
  document.body.appendChild(host);
  render(<FilterSection settings={defaultSettings()} onPatch={() => {}} />, host);
  return host;
}

afterEach(() => {
  if (host) render(null, host);
  host?.remove();
  host = undefined;
});

/** The card under a heading: two of them hold a language picker. */
const card = (el: HTMLElement, title: string) =>
  [...el.querySelectorAll<HTMLElement>('section')].find((s) => s.querySelector('h2')?.textContent === title)!;
const allowlist = (el: HTMLElement) => card(el, 'Source languages allowlist');
const filter = (el: HTMLElement) =>
  allowlist(el).querySelector<HTMLInputElement>('input[type=text].kt-input')!;
// Scoped to the grid: the section also carries two toggle rows of its own,
// and counting those made the list look two entries longer than it is.
const grid = (el: HTMLElement) => allowlist(el).querySelector<HTMLElement>('.grid.grid-cols-3')!;
const rows = (el: HTMLElement) => grid(el).querySelectorAll('button[aria-pressed]');

async function type(el: HTMLElement, value: string) {
  const f = filter(el);
  f.value = value;
  f.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
}

/**
 * The allowlist listed all 42 languages inside a 260px scroll box, the same
 * "walk the list" problem the chip's menu had, and it takes the same answer.
 */
describe('source language allowlist', () => {
  // P3-4: a scroll box inside a long page traps the wheel; the filter field
  // already shortens the list, so the grid takes its full height.
  it('does not scroll inside the page', () => {
    expect(grid(mount()).className).not.toMatch(/overflow|max-h/);
  });

  // A set, not applied-at-once settings: a row of OFF switches read as "not translated".
  it('draws each language as a toggle chip with a tick, not a switch', () => {
    const el = mount();
    expect(grid(el).querySelector('[role=switch], input[type=checkbox]')).toBeNull();
    let patched: string[] | undefined;
    render(null, el);
    render(
      <FilterSection settings={{ ...defaultSettings(), sourceLangAllowlist: ['ja'] }} onPatch={(p) => (patched = p.sourceLangAllowlist)} />,
      el,
    );
    const on = [...rows(el)].filter((b) => b.getAttribute('aria-pressed') === 'true');
    expect(on).toHaveLength(1);
    expect(on[0]!.querySelector('use[href="#i-check"]')).not.toBeNull();
    expect(grid(el).querySelectorAll('use[href="#i-check"]')).toHaveLength(1);
    (([...rows(el)].find((b) => b.getAttribute('aria-pressed') === 'false')) as HTMLElement).click();
    expect(patched).toHaveLength(2);
  });

  it('offers every language before anything is typed', () => {
    const el = mount();
    expect(rows(el)).toHaveLength(LANGUAGES.length);
  });

  it('narrows as you type', async () => {
    const el = mount();
    const before = rows(el).length;
    await type(el, 'fr');
    expect(rows(el).length).toBeGreaterThan(0);
    expect(rows(el).length).toBeLessThan(before);
  });

  it('matches the ISO code, not only the name', async () => {
    const el = mount();
    await type(el, 'ja');
    expect(el.textContent?.toUpperCase()).toContain('JA');
  });

  // Accent folding is real but has nothing to bite on here: the default test
  // locale renders the names in English. It is covered where accented names
  // actually appear, in matchesQuery (langChip.test.ts).
  it('ignores case in the query', async () => {
    const el = mount();
    await type(el, 'FRENCH');
    expect(rows(el).length).toBeGreaterThan(0);
  });

  it('says so when nothing matches instead of showing an empty grid', async () => {
    const el = mount();
    await type(el, 'zzzzzz');
    expect(rows(el)).toHaveLength(0);
    expect(grid(el).querySelector('[role=status]')?.textContent).toBeTruthy();
  });

  it('gives the filter an accessible name', () => {
    const el = mount();
    expect(filter(el).getAttribute('aria-label')).toBeTruthy();
  });

  // Control: clearing the box has to bring every language back, or the filter
  // is a one-way trip.
  it('restores the full list when the query is cleared', async () => {
    const el = mount();
    await type(el, 'fr');
    await type(el, '');
    expect(rows(el)).toHaveLength(LANGUAGES.length);
  });
});

// A glossary line without an arrow used to vanish without a word.
describe('glossary', () => {
  it('names the lines it cannot read, and only those', () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    const settings = { ...defaultSettings(), glossary: ['kusa->lol', 'kusa=lol'] };
    render(<FilterSection settings={settings} onPatch={() => {}} />, host);
    const status = [...host.querySelectorAll('[role=status]')].find((n) => n.textContent?.includes('kusa'));
    expect(status?.textContent).toContain('kusa=lol');
    expect(status?.textContent).not.toContain('kusa->lol');
  });

  it('says nothing when every line reads', () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    const settings = { ...defaultSettings(), glossary: ['kusa->lol', '草→lol'] };
    render(<FilterSection settings={settings} onPatch={() => {}} />, host);
    expect(host.textContent).not.toContain('word -> replacement:');
  });
});

// P3-4: the lists read as code boxes ("one per line", monospace). They now
// read as lists: proportional text, the count of entries, a plain helper line.
describe('channel and user lists', () => {
  const field = (el: HTMLElement, id: string) => el.querySelector<HTMLTextAreaElement>(`#${id}`)!;
  const described = (ta: HTMLTextAreaElement) =>
    (ta.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join(' | ');

  it('shows how many entries each list holds, tied to the field', () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    const settings = { ...defaultSettings(), blacklistUsers: ['a', 'b', 'c'] };
    render(<FilterSection settings={settings} onPatch={() => {}} />, host);
    expect(described(field(host, 'kt-blacklist-users'))).toContain('Entries: 3');
    // An empty list carries no "Entries: 0", and the glossary (hidden label) no count at all.
    expect(described(field(host, 'kt-whitelist-channels'))).not.toContain('Entries');
    expect(host.querySelectorAll('[data-kt-count]').length).toBe(1);
  });

  it('says once, for the three name lists, that spaces and commas separate', () => {
    const el = mount();
    for (const id of ['kt-whitelist-channels', 'kt-blacklist-channels', 'kt-blacklist-users']) {
      expect(described(field(el, id))).toContain('Spaces and commas also separate names.');
    }
    expect(el.textContent!.split('Spaces and commas also separate names.').length - 1).toBe(1);
    expect(described(field(el, 'kt-blocked-keywords'))).toContain('One word or phrase per line, or separated by commas. The name of an emote hides the messages that use it.');
  });

  it('counts what will be saved while typing, not raw lines', async () => {
    const el = mount();
    // Let the mount effects run first, as a frame does before anyone types.
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    const ta = field(el, 'kt-blacklist-channels');
    ta.dispatchEvent(new Event('focus'));
    ta.value = '@One, two\n\nthree';
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    expect(described(field(el, 'kt-blacklist-channels'))).toContain('Entries: 3');
  });

  it('saves the words a comma separates as two, spaces and capitals kept', () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    let saved: string[] | undefined;
    render(<FilterSection settings={defaultSettings()} onPatch={(p) => (saved = p.blockedKeywords)} />, host);
    const ta = field(host, 'kt-blocked-keywords');
    ta.value = 'Good game, spam\n!fish\n10,000 viewers';
    ta.dispatchEvent(new Event('blur'));
    expect(saved).toEqual(['Good game', 'spam', '!fish', '10,000 viewers']);
  });

  // The stored format does not move: the parsed array, saved on blur.
  it('still saves the parsed list', () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    let saved: string[] | undefined;
    render(<FilterSection settings={defaultSettings()} onPatch={(p) => (saved = p.blacklistUsers)} />, host);
    const ta = field(host, 'kt-blacklist-users');
    ta.value = '@Alice, bob\ncarol';
    ta.dispatchEvent(new Event('blur'));
    expect(saved).toEqual(['alice', 'bob', 'carol']);
  });

  it('does not draw the lists in a code font', () => {
    const css = readFileSync('src/options/styles.css', 'utf8');
    const at = css.indexOf('.kt-textarea {');
    expect(css.slice(at, css.indexOf('}', at))).not.toContain('font-mono');
  });
});

// UI-22: names cut by the 3 column grid had no tooltip, and the count after a name was read as part of it.
describe('allowlist chips', () => {
  it('carry their full name as a tooltip', () => {
    const chips = [...rows(mount())];
    expect(chips.length).toBeGreaterThan(0);
    for (const c of chips) expect(c.getAttribute('title')).toBeTruthy();
  });

  it('keep the seen-count out of the accessible name', () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    const stats = { byLang: { ja: 12 } } as never;
    render(<FilterSection settings={defaultSettings()} onPatch={() => {}} stats={stats} />, host);
    const count = [...host.querySelectorAll('button[aria-pressed] span')].find((s) => s.textContent === '12');
    expect(count?.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('languages I already read', () => {
  const picker = (el: HTMLElement) => card(el, 'Languages I already read');
  it('ticks its own list and leaves the allowlist alone', () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    let patch: unknown;
    render(<FilterSection settings={{ ...defaultSettings(), readLangs: ['es'] }} onPatch={(p) => (patch = p)} />, host);
    const chips = [...picker(host).querySelectorAll<HTMLElement>('button[aria-pressed]')];
    expect(chips).toHaveLength(LANGUAGES.length);
    const on = chips.filter((b) => b.getAttribute('aria-pressed') === 'true');
    expect(on.map((b) => b.title)).toEqual(['Spanish']);
    expect([...rows(host)].some((b) => b.getAttribute('aria-pressed') === 'true')).toBe(false);
    chips.find((b) => b.title === 'French')!.click();
    expect(patch).toEqual({ readLangs: ['es', 'fr'] });
    on[0]!.click();
    expect(patch).toEqual({ readLangs: [] });
  });

  it('shares no name with the other picker', () => {
    const names = [...mount().querySelectorAll('button[aria-pressed], input[type=text].kt-input')].map((c) => c.getAttribute('aria-label') ?? c.textContent);
    expect(names).toHaveLength(2 * (LANGUAGES.length + 1));
    expect(new Set(names).size).toBe(names.length);
  });

  it('is empty on a new install', () => {
    expect(picker(mount()).querySelector('[aria-pressed=true]')).toBeNull();
  });
});

describe('blocked users', () => {
  it('can be hidden, which is off until asked', () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    let patch: unknown;
    render(<FilterSection settings={defaultSettings()} onPatch={(p) => (patch = p)} />, host);
    const label = [...host.querySelectorAll('.kt-setting')].find((n) => n.textContent?.includes('Hide messages from blocked users'))!;
    const box = label.querySelector<HTMLInputElement>('input[type=checkbox], [role=switch]')!;
    expect(box.checked ?? box.getAttribute('aria-checked') === 'true').toBe(false);
    box.click();
    expect(patch).toEqual({ hideBlockedUsers: true });
  });
});

describe('a pasted address', () => {
  const typed = (id: string, value: string): unknown => {
    host = document.createElement('div');
    document.body.appendChild(host);
    let patch: unknown;
    render(<FilterSection settings={{ ...defaultSettings(), ignoreBots: true }} onPatch={(p) => (patch = p)} />, host);
    const ta = host.querySelector<HTMLTextAreaElement>(`#${id}`)!;
    ta.value = value;
    ta.dispatchEvent(new Event('blur'));
    return patch;
  };

  it.each([
    ['kt-extra-bots', 'extraBots'],
    ['kt-blacklist-users', 'blacklistUsers'],
  ])('leaves its handle in %s', (id, key) => {
    expect(typed(id, 'https://www.youtube.com/@One, youtube.com/@two-2/videos\nThree https://www.youtube.com/feed/you')).toEqual({ [key]: ['one', 'two-2', 'three'] });
  });

  // Lower-cased, as names are, the ID of a live matched none: the allowlist then stopped every live.
  it.each([
    ['kt-whitelist-channels', 'whitelistChannels'],
    ['kt-blacklist-channels', 'blacklistChannels'],
  ])('leaves its live in %s, and the live is known by it', (id, key) => {
    const patch = typed(id, 'https://www.youtube.com/watch?v=kTestLive01&t=5s, https://youtu.be/kTestLive02?si=x\nkTestLive03 https://www.youtube.com/feed/you');
    expect(patch).toEqual({ [key]: ['kTestLive01', 'kTestLive02', 'kTestLive03'] });
    const allowed = channelBlockedBy({ ...defaultSettings(), ...(patch as object) }, 'kTestLive01') === undefined;
    expect(allowed).toBe(key === 'whitelistChannels');
  });
});

describe('skipping my own language', () => {
  it('says what turning it off does not change', () => {
    expect(mount().textContent).toContain('When off, lines clearly in your language are still skipped.');
  });
});
