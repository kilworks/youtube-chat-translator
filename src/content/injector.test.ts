import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings } from '~/shared/settings';
import type { Settings } from '~/shared/settings';
import type { TranslationResult } from '~/shared/types';
import { sayOnBar } from './barNews';
import { HANDLED_SELECTOR, applyDisplayStyle, applyShowOriginal, armHoverTranslate, incrementFloatingCount, inject, markSkipped, mountFloatingBar, updateActiveProvider, removeAllArtifacts, showError, showLangBlocked, showLoading, showThrottleIndicator, showToast, unmountFloatingBar, updateFloatingBar } from './injector';
import { youtubeChat } from './youtubeFixtures';
// Read from disk: vitest runs with CSS processing off, so `?inline` imports
// resolve to an empty string and would make these assertions pass on anything.
const injectCss = readFileSync('src/content/inject.css', 'utf8');

const result = (translatedText: string): TranslationResult => ({
  messageId: '1',
  translatedText,
  detectedLang: 'es',
  provider: 'deepl',
  cached: false,
});

function settingsWith(displayStyle: Settings['displayStyle']): Settings {
  return { ...defaultSettings(), displayStyle, showSourceBadge: false, showProviderBadge: false };
}

/** Everything the injector adds under a chat line. */
function artifacts(el: Element): Element[] {
  return [...el.children];
}

/** One animation frame, which is when the bar's counter paints. */
const frame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => r()));

afterEach(() => {
  document.body.innerHTML = '';
  document.documentElement.classList.remove('kt-hide-original');
});

describe('injector artifacts', () => {
  it('sets the name a reply starts with apart from an Arabic or Hebrew translation', () => {
    for (const style of ['below', 'inline', 'replace'] as const) {
      const target = document.createElement('div');
      inject(target, result('@viewer_23 שלום לכולם'), settingsWith(style));
      expect(target.querySelector('[dir=auto] > bdi')?.textContent, style).toBe('@viewer_23');
    }
  });

  it('draws no badge when the source language is unknown', () => {
    const target = document.createElement('div');
    inject(target, { ...result('hola'), detectedLang: 'auto' }, { ...settingsWith('below'), showSourceBadge: true });
    expect(target.querySelector('.kt-src-flag')).toBeNull();
    inject(target, { ...result('hola'), detectedLang: 'es' }, { ...settingsWith('below'), showSourceBadge: true });
    expect(target.querySelector('.kt-src-flag')).not.toBeNull();
  });

  // A double click copies twice: the second one took the dimmed look for the normal one.
  it('gets its full opacity back after a double click', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('navigator', { ...globalThis.navigator, clipboard: { writeText: () => Promise.resolve() } });
    try {
      const target = document.createElement('div');
      inject(target, result('hola'), settingsWith('below'));
      const line = target.querySelector<HTMLElement>('.kt-translation')!;
      line.click();
      await vi.advanceTimersByTimeAsync(150);
      expect(line.style.opacity).toBe('0.4');
      line.click();
      await vi.advanceTimersByTimeAsync(1000);
      expect(line.style.opacity).toBe('');
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });

  it('shows the translated text', () => {
    const target = document.createElement('div');
    inject(target, result('hola'), settingsWith('below'));
    expect(target.textContent).toContain('hola');
  });

  // Re-injecting happens on every retry, so a second translation must replace the
  // first rather than stack under the message.
  it.each(['below', 'inline', 'replace', 'hover'] as const)(
    'replaces a previous translation in %s mode',
    (style) => {
      const target = document.createElement('div');
      inject(target, result('first'), settingsWith(style));
      inject(target, result('second'), settingsWith(style));

      expect(artifacts(target)).toHaveLength(1);
      expect(target.textContent).toContain('second');
      expect(target.textContent).not.toContain('first');
    },
  );

  it('clears a translation when an error replaces it', () => {
    const target = document.createElement('div');
    inject(target, result('hola'), settingsWith('replace'));
    showError(target, 'nope');

    expect(artifacts(target)).toHaveLength(1);
    expect(target.textContent).toContain('nope');
    expect(target.textContent).not.toContain('hola');
  });

  it('removes a loading indicator once the translation lands', () => {
    const target = document.createElement('div');
    showLoading(target);
    inject(target, result('hola'), settingsWith('below'));

    expect(artifacts(target)).toHaveLength(1);
    expect(target.textContent).toContain('hola');
  });

  it('removes every artifact it added', () => {
    const target = document.createElement('div');
    inject(target, result('hola'), settingsWith('replace'));
    removeAllArtifacts(target);
    expect(artifacts(target)).toHaveLength(0);
  });

  // A suffixed class is a *different* class: `.kt-translation` never matches
  // `.kt-translation-replace`. That is how the fourth style ended up with no
  // green cue, no copy cursor and a retry button that could never be revealed.
  describe('every display style carries the same cue', () => {
    const styleClasses = ['kt-translation', 'kt-translation-inline', 'kt-translation-replace'] as const;
    // `replace` stands in the message's place, so it is the line's body text.
    // The two that sit beside the original are the ones that owe a green cue.
    const pillClasses = ['kt-translation', 'kt-translation-inline'] as const;

    /**
     * Body of the rule whose selector list is exactly `selector`.
     *
     * Anchoring on `^.cls {` looked equivalent and was not: reformatting puts
     * each selector of a multi-selector rule on its own line, so the
     * copy-cursor list began a line with `.kt-translation-compact {` and the
     * anchor cheerfully returned the cursor rule instead. Splitting the
     * selector list is what the assertion actually means.
     */
    const soleRule = (css: string, selector: string) => {
      for (const m of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
        // Comments sit in front of the selector and carry commas of their own,
        // so they have to go before the list is split.
        // An at-rule STATEMENT (`@import ...;`) sits in front of the first
        // selector in the file and is part of the same match, so skipping any
        // head that starts with `@` skipped the first rule entirely. Drop the
        // statement and keep what follows it; a head that still starts with `@`
        // after that is a block at-rule (@media, @keyframes) and has no
        // selector of its own.
        const head = m[1]!
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/^[\s\S]*;/, '')
          .trim();
        if (head.startsWith('@')) continue;
        if (
          head
            .split(',')
            .map((x) => x.trim())
            .join(',') === selector
        )
          return m[2]!;
      }
      return '';
    };

    // The wash used to be written out as `rgba(83, 252, 24, …)` in each rule and
    // this asserted that literal. It comes from one token now, so what has to
    // hold is that all of them draw from the same one rather than that they each
    // happen to spell the same colour.
    it.each(pillClasses)('%s has the green background', (cls) => {
      // The class must own the rule, not merely appear in a shared selector
      // list such as the copy-cursor one.
      expect(soleRule(injectCss, `.${cls}`)).toMatch(/background:\s*rgb\(var\(--kt-green-rgb\)/);
    });

    // ...and that the token is the mark the art direction names, read from the
    // direction the repository states rather than from this stylesheet.
    it('builds that wash from the mark the art direction names', () => {
      const theme = readFileSync('src/shared/theme.css', 'utf8');
      expect(theme).toMatch(/--kt-green-rgb:\s*37 244 238/);
      expect(readFileSync('.agent/PROMPT.md', 'utf8')).toContain('#25F4EE');
    });

    // Control on the rule above. `replace` must own no pill rule at all: it
    // takes the message's place, so a green tile there would be a highlight
    // painted over the only text the line has left. It shares the
    // "the translation IS the message" declarations instead.
    it('gives replace no pill rule of its own', () => {
      expect(soleRule(injectCss, '.kt-translation-replace')).toBe('');
    });

    /**
     * The rule the three styles share.
     *
     * This used to be found by matching a body of exactly `cursor: copy;`,
     * which made the assertion depend on the rule declaring nothing else. The
     * day wrapping moved into it - one place deciding for all three instead of
     * `below` carrying its own - the probe stopped finding the rule and
     * reported an empty selector list rather than a changed one. Found by its
     * selector list now, which is what the test is actually about.
     */
    const shared = (() => {
      for (const m of injectCss.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
        const head = m[1]!.replace(/\/\*[\s\S]*?\*\//g, '').trim();
        const list = head.split(',').map((x) => x.trim());
        if (list.length === 3 && styleClasses.every((c) => list.includes(`.${c}`))) return m[2]!;
      }
      return '';
    })();

    it('lists every style in the shared rule', () => {
      expect(shared).not.toBe('');
      expect(shared).toMatch(/cursor:\s*copy/);
    });

    // Wrapping lives there too: a single unbreakable token used to take the
    // translation to 530px inside a 356px column and scroll the chat sideways.
    it('gives all three styles the same break behaviour', () => {
      expect(shared).toMatch(/overflow-wrap:\s*anywhere/);
    });

    // YouTube breaks its chat anywhere, as Chinese allows: inherited, it cut our lines inside Latin
    // words ("t|he host", seen live on 2026-12-14).
    it('does not inherit the site breaking inside words', () => {
      expect(shared).toMatch(/word-break:\s*normal/);
    });

    it('reveals the retry button on every style', () => {
      for (const cls of styleClasses) expect(injectCss).toContain(`.${cls}:hover .kt-retry`);
    });
  });

  // The same suffixed-class trap, this time in the "has this line been translated
  // already?" guards. Missing a style there does not just look wrong: the row reads
  // as untranslated, so it gets re-submitted and paid for again.
  describe('the already-translated guard', () => {
    it.each(['below', 'inline', 'replace', 'hover'] as const)('finds a %s translation', (style) => {
      const target = document.createElement('div');
      inject(target, result('hola'), settingsWith(style));
      expect(target.querySelector(HANDLED_SELECTOR)).not.toBeNull();
    });

    // A line whose engine gave up carries an error marker and a retry button.
    // The sweeps ask this selector whether a line is already dealt with, so if
    // it does not answer yes here, every failed line is handed back to the
    // engine on the next scroll pause, for as long as the provider stays down.
    it('counts a failed line as already dealt with', () => {
      const target = document.createElement('div');
      showError(target, 'quota', () => undefined);
      expect(target.querySelector(HANDLED_SELECTOR)).not.toBeNull();
    });

    // Control: an untouched line must still read as free, or the assertion
    // above would pass on a selector that matches anything.
    it('still counts an untouched line as free', () => {
      const target = document.createElement('div');
      target.innerHTML = '<span class="font-normal">hola</span>';
      expect(target.querySelector(HANDLED_SELECTOR)).toBeNull();
    });

    // The guard against a fourth recurrence. The three that happened all took
    // the same shape: a `*_CLASS` constant declared here and left out of the
    // list a caller consults. This fails the moment a sixth one is declared
    // without being added to ARTIFACT_CLASSES, which is what the selector is
    // built from.
    it('covers every per line class this module declares', () => {
      const source = readFileSync('src/content/injector.ts', 'utf8');
      const declared = [...source.matchAll(/const\s+\w+_CLASS\s*=\s*'(kt-[^']+)'/g)].map((m) => m[1]);
      expect(declared.length).toBeGreaterThan(3); // the probe must see something
      for (const cls of declared) expect(HANDLED_SELECTOR).toContain(`.${cls}`);
    });

    it('is not re-spelled by hand at any call site', () => {
      for (const file of ['src/content/index.ts', 'src/content/pipeline.ts']) {
        expect(readFileSync(file, 'utf8')).not.toContain("'.kt-translation, ");
      }
    });
  });

  // A line whose engine gave up lost its translation AND the retry button living
  // inside it, so it became indistinguishable from a line that was never
  // translated, with no way to ask again.
  describe('a line whose engine gave up', () => {
    it('keeps a way to try again', () => {
      const target = document.createElement('div');
      let retried = 0;
      showError(target, 'quota', () => { retried++; });
      const btn = target.querySelector<HTMLElement>('.kt-retry');
      expect(btn).not.toBeNull();
      btn?.click();
      expect(retried).toBe(1);
    });

    // Callers that offer no retry keep the old, quieter marker.
    it('offers no button when the caller passes no retry', () => {
      const target = document.createElement('div');
      showError(target, 'quota');
      expect(target.querySelector('.kt-retry')).toBeNull();
    });

    // The button is opacity:0 until its own box is hovered. Forgetting the
    // error box in that rule ships a button nothing can reveal, which is
    // exactly how the Replace style lost its own retry.
    it('can reveal that button on hover', () => {
      expect(injectCss).toContain('.kt-error:hover .kt-retry');
    });
  });

  // Kick leaves a SECOND chat panel carrying the same id, hidden behind a
  // suspense placeholder, and it comes first in document order. That is what
  // buried the bar once already. Anything that looks the bar up across the whole
  // document answers about that dead copy.
  describe('the bar an update reaches is the one on screen', () => {
    const barHandlers = () => ({
      onToggle: vi.fn(),
      onTargetLang: vi.fn(),
      onOpenOptions: vi.fn(),
      onEnableLocal: vi.fn(),
    });

    /** The stale panel first, exactly as Kick orders them, with a decoy bar in it. */
    function twoPanels(): HTMLElement {
      document.body.innerHTML =
        '<div id="channel-chatroom">'
        + '<div id="kt-floating-bar"><span class="kt-float-label">STALE</span></div>'
        + '</div>'
        + '<div id="channel-chatroom"><div data-index="0"></div><div id="live-host"></div></div>';
      return document.querySelector<HTMLElement>('#live-host')!;
    }

    it('updates the live bar and never the stale copy', () => {
      const host = twoPanels();
      mountFloatingBar(host, { ...defaultSettings(), enabled: true, targetLang: 'fr' }, barHandlers());
      updateFloatingBar({ ...defaultSettings(), enabled: false, targetLang: 'fr' });

      const bars = document.querySelectorAll('#kt-floating-bar');
      expect(bars).toHaveLength(2);
      // Control: the update must land somewhere, or both assertions would pass
      // on a lookup that simply found nothing.
      expect(bars[1]?.querySelector('.kt-float-label')?.textContent).toBe('Translation off');
      expect(bars[0]?.querySelector('.kt-float-label')?.textContent).toBe('STALE');
    });

    // Twitch Anti-Ban replaces the panel's first child with its proxy chat; a bar
    // inserted first was the node it threw away.
    it('survives an extension swapping the panel first child', () => {
      document.body.innerHTML = '<div id="live-host"><div class="chat-list"></div></div>';
      const host = document.querySelector<HTMLElement>('#live-host')!;
      mountFloatingBar(host, { ...defaultSettings(), enabled: true, targetLang: 'fr' }, barHandlers());
      host.replaceChild(document.createElement('div'), host.firstElementChild!);

      expect(host.querySelector('#kt-floating-bar')).not.toBeNull();
    });

    // Redrawn by the mount's own painter. A positional lookup used to take the
    // direction arrow for the flag, repaint the arrow and leave the old flag.
    it('redraws the language button when the language changes elsewhere', () => {
      const host = twoPanels();
      mountFloatingBar(host, { ...defaultSettings(), enabled: true, targetLang: 'fr' }, barHandlers());
      updateFloatingBar({ ...defaultSettings(), enabled: true, targetLang: 'ja' });

      const pick = document.querySelectorAll('#kt-floating-bar')[1]!.querySelector('.kt-float-lang')!;
      expect(pick.querySelector('.kt-float-dir')?.className).toBe('kt-float-dir');
      expect(pick.querySelector('.kt-flag-jp')).not.toBeNull();
      expect(pick.querySelector('.kt-flag-fr')).toBeNull();
      expect(pick.querySelector('.kt-float-lang-tag')?.textContent).toBe('JA');
    });

    // The counter and the provider tooltip are updated on every translated
    // line. Finding the panel on screen means asking for boxes, which forces a
    // layout right after the line was written: one per message on a fast chat.
    it('reaches the bar on every line without measuring the page', async () => {
      const host = twoPanels();
      mountFloatingBar(host, { ...defaultSettings(), enabled: true, targetLang: 'fr' }, barHandlers());
      const rects = vi.spyOn(Element.prototype, 'getClientRects');
      const boxes = vi.spyOn(Element.prototype, 'getBoundingClientRect');
      for (let i = 0; i < 5; i++) {
        incrementFloatingCount();
        updateActiveProvider('google');
      }
      expect(rects).not.toHaveBeenCalled();
      expect(boxes).not.toHaveBeenCalled();
      rects.mockRestore();
      boxes.mockRestore();
      // Control: the updates did land, on the live bar.
      await frame();
      const live = document.querySelectorAll('#kt-floating-bar')[1]!;
      expect(live.querySelector('.kt-float-count')?.textContent).toBe('· 5');
      expect((live as HTMLElement).dataset.provider).toBe('google');
    });

    // A bar Kick's re-render threw away is not the live one any more.
    it('finds the bar again once the one it knew is gone', async () => {
      const host = twoPanels();
      mountFloatingBar(host, { ...defaultSettings(), enabled: true, targetLang: 'fr' }, barHandlers());
      document.querySelectorAll('#kt-floating-bar')[1]!.remove();
      mountFloatingBar(host, { ...defaultSettings(), enabled: false, targetLang: 'fr' }, barHandlers());
      incrementFloatingCount();
      await frame();
      const live = document.querySelectorAll('#kt-floating-bar')[1]!;
      expect(live.querySelector('.kt-float-count')?.textContent).toBe('· 1');
    });

    // A forgotten allowlist left the bar reading "Translating" over a chat
    // where no line was translated.
    it('says when a channel list keeps this channel out, and where to change it', () => {
      history.pushState(null, '', '/live_chat?is_popout=1&v=kTestLive01');
      try {
        const host = twoPanels();
        mountFloatingBar(host, { ...defaultSettings(), enabled: true, whitelistChannels: ['kTestLive02'] }, barHandlers());
        const label = document.querySelectorAll('#kt-floating-bar')[1]!.querySelector<HTMLElement>('.kt-float-label')!;
        expect(label.textContent).toBe('Not translated here');
        expect(label.title).toContain('not on your allowed list');
        // Control: the same bar on an allowed channel says it translates.
        updateFloatingBar({ ...defaultSettings(), enabled: true, whitelistChannels: ['kTestLive01'] });
        expect(label.textContent).toBe('Translating');
      } finally {
        history.pushState(null, '', '/');
      }
    });

    // A chat resolves to its live's video id, recorded or live.
    it.each([
      ['/live_chat?is_popout=1&v=kTestLive01', 'kTestLive01'],
      ['/live_chat_replay?v=kTestLive01', 'kTestLive01'],
    ])('says a blocked channel is not translated on %s', (route, key) => {
      history.pushState(null, '', route);
      try {
        const host = twoPanels();
        mountFloatingBar(host, { ...defaultSettings(), enabled: true, blacklistChannels: [key] }, barHandlers());
        const label = document.querySelectorAll('#kt-floating-bar')[1]!.querySelector<HTMLElement>('.kt-float-label')!;
        expect(label.textContent).toBe('Not translated here');
        // Control: another channel's key on the list leaves this one translating.
        updateFloatingBar({ ...defaultSettings(), enabled: true, blacklistChannels: ['kTestLive02'] });
        expect(label.textContent).toBe('Translating');
      } finally {
        history.pushState(null, '', '/');
      }
    });

    // A first visit where nothing is translated read "Translating" all the same.
    it('says why nothing is translated: a chat in the reader\'s language, or no service that answers', () => {
      const host = twoPanels();
      mountFloatingBar(host, { ...defaultSettings(), enabled: true, targetLang: 'fr' }, barHandlers());
      const bar = document.querySelectorAll<HTMLElement>('#kt-floating-bar')[1]!;
      const label = bar.querySelector<HTMLElement>('.kt-float-label')!;
      try {
        sayOnBar('own');
        expect(label.textContent).toBe('Chat in your language');
        expect(label.title).toBe('Reading chat in FR');
        sayOnBar('down');
        expect(label.textContent).toBe('Translation failed');
        expect(label.title).toContain('Retrying shortly');
        expect(bar.dataset.news).toBe('down');
        // Off is the reader's own choice, and comes first.
        updateFloatingBar({ ...defaultSettings(), enabled: false, targetLang: 'fr' });
        expect(label.textContent).toBe('Translation off');
      } finally {
        sayOnBar(undefined);
      }
      updateFloatingBar({ ...defaultSettings(), enabled: true, targetLang: 'fr' });
      expect(label.textContent).toBe('Translating');
      expect(bar.dataset.news).toBeUndefined();
    });

    // `· 12` alone said nothing, to the eye or to a screen reader.
    it('names what the counter counts', async () => {
      const host = twoPanels();
      mountFloatingBar(host, { ...defaultSettings(), enabled: true, targetLang: 'fr' }, barHandlers());
      incrementFloatingCount();
      incrementFloatingCount();
      await frame();
      const count = document.querySelectorAll('#kt-floating-bar')[1]!.querySelector<HTMLElement>('.kt-float-count')!;
      expect(count.title).toBe('Translated on this page: 2');
      expect(count.getAttribute('aria-label')).toBe('Translated on this page: 2');
    });

    // Teardown is the one place that stays document wide, so it cannot strand a
    // copy in the panel that is off screen.
    it('takes every copy away when it unmounts', () => {
      const host = twoPanels();
      mountFloatingBar(host, { ...defaultSettings(), enabled: true, targetLang: 'fr' }, barHandlers());
      expect(document.querySelectorAll('#kt-floating-bar')).toHaveLength(2);
      unmountFloatingBar();
      expect(document.querySelectorAll('#kt-floating-bar')).toHaveLength(0);
    });
  });

  // Measured in a live Kick page: the chat panel is 340px, the bar wanted 365,
  // and the child hanging outside was the gear, at left 340 right 365. The
  // language menu was holding its full 130px because a select will not shrink
  // below its widest option unless min-width says it may.
  //
  // No layout engine here, so these read the stylesheet rather than measuring
  // boxes. They pin the ordering, not the pixels.
  describe('the bar survives a narrow chat panel', () => {
    const ruleFor = (selector: string) =>
      new RegExp(`\\${selector}\\s*\\{([^}]*)\\}`).exec(injectCss)?.[1] ?? '';

    // The gear is the only route to the options page from Kick. If it goes, the
    // user is locked out of their own settings.
    it.each(['.kt-float-opts', '.kt-float-power'])('never lets %s be squeezed out', (sel) => {
      expect(ruleFor(sel)).toMatch(/flex-shrink:\s*0/);
    });

    it('lets the language menu shrink instead', () => {
      expect(ruleFor('.kt-float-lang')).toMatch(/min-width:\s*0/);
    });

    it('gives up the label first, with an ellipsis rather than a wrap', () => {
      const label = ruleFor('.kt-float-label');
      expect(label).toMatch(/min-width:\s*0/);
      expect(label).toMatch(/text-overflow:\s*ellipsis/);
      expect(label).toMatch(/white-space:\s*nowrap/);
    });

    // Control: the probe can tell the two apart, so the assertions above are not
    // passing on any rule at all.
    it('does not claim the label is pinned', () => {
      expect(ruleFor('.kt-float-label')).not.toMatch(/flex-shrink:\s*0/);
    });
  });

  // The list a select opens is painted by the browser. Without a declared scheme
  // it paints light, and our light option text vanishes into it: white on white
  // in the chat bar, pale grey on white in the options page. Reported on both
  // surfaces, so both are asserted here.
  describe('every select we style declares a colour scheme', () => {
    const onDisk = (p: string) => readFileSync(p, 'utf8');
    /** The rule body for a selector, read from the file rather than a bundle.
     *  Escapes properly rather than prefixing a backslash: that trick works on a
     *  class selector but turns "select option" into the \s class followed by
     *  "elect option", which matches nothing and hands back an empty body, so an
     *  assertion fails on a rule that is right there in the file. */
    const ruleFor = (css: string, selector: string) =>
      new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';

    // The bar picker is no longer a <select>, so there is no browser painted
    // list left to declare a scheme for. Measured on a live channel, that list
    // covered 845 of the chat panel's 890 pixels and nothing in CSS could reach
    // it. What replaced it is painted here, so this asserts the replacement
    // rather than the workaround it made unnecessary.
    it('opens a panel this stylesheet paints, not a browser list', () => {
      expect(ruleFor(injectCss, '.kt-float-lang')).not.toMatch(/color-scheme/);
      expect(ruleFor(injectCss, '.kt-lang-panel')).toMatch(/background:/);
    });

    // The bar is the only one of the three with a light theme, so there the
    // scheme has to follow it instead of being frozen dark.
    //
    // Keyed on the stamp the content script writes, not on the OS media query
    // it used to sit behind: Kick owns its theme, and a light desktop reading a
    // dark chat was handed the light palette on a dark ground.
    //
    // CE QUE CE TEST TIENT A CHANGE, et c'est le point : il exigeait un bloc
    // html[data-kt-scheme='light'] .kt-lang-panel, donc il tenait un mecanisme.
    // Ce bloc redeclarait douze jetons dont onze etaient identiques a ceux du
    // bloc sombre, puisque ce sont les triplets de theme.css qui basculent, et
    // le douzieme, --kt-lp-accent, est couvert par --kt-green-ink, que
    // theme.css bascule deja lui aussi. Le supprimer ne change aucun pixel.
    // L'invariant a tenir est celui que le bloc servait a obtenir : le panneau
    // n'ecrit aucune couleur en dur, donc il ne peut pas geler un theme.
    it('follows the light theme on the chat bar rather than freezing dark', () => {
      expect(ruleFor(injectCss, "html[data-kt-scheme='light'] .kt-float-lang")).toMatch(
        /background:/,
      );
      const panneau = ruleFor(injectCss, '.kt-lang-panel');
      expect(panneau).toMatch(/--kt-lp-accent:\s*var\(--kt-green-ink\)/);
      expect(panneau).not.toMatch(/#[0-9a-fA-F]{3}|rgba?\(/);
    });

    // Control for the one above: the desktop must no longer decide anything.
    it('no longer keys any injected style on the OS scheme', () => {
      expect(injectCss).not.toContain('@media (prefers-color-scheme');
    });

    it.each(['src/options/styles.css', 'src/popup/styles.css'])('does so in %s', (path) => {
      expect(ruleFor(onDisk(path), '.kt-select')).toMatch(/color-scheme:\s*dark/);
    });

    // The scheme alone was not enough, seen on screen in both surfaces: the list
    // stayed white with near white text and only the highlighted row could be
    // read. The browser paints that list from the control's own colours, so the
    // colours have to be named on the options. The earlier rule here forbade
    // exactly that; it was reasoned from the stylesheet and the screenshots
    // disproved it.
    it.each([
      ['src/options/styles.css', 'select option'],
      ['src/popup/styles.css', 'select option'],
    ])('names the option colours in %s', (path, selector) => {
      const block = ruleFor(onDisk(path), selector);
      expect(block).toMatch(/background-color:/);
      expect(block).toMatch(/color:/);
    });

    // A transparent control is what let the list paint white in the first place.
    it('leaves the chat bar picker opaque', () => {
      expect(ruleFor(injectCss, '.kt-float-lang')).not.toMatch(/background:\s*transparent/);
    });

    // The header language picker carries its own classes and never had
    // .kt-select, which is why the first attempt never reached it.
    it.each(['src/options/App.tsx', 'src/popup/App.tsx'])('opens no transparent select in %s', (path) => {
      const selects = onDisk(path).match(/<select[\s\S]{0,400}?>/g) ?? [];
      for (const s of selects) expect(s).not.toMatch(/bg-transparent/);
    });
  });

  // The bar was read only apart from the gear. These are the two settings people
  // reach for most, and both used to mean opening a whole page.
  describe('the bar can be acted on', () => {
    const handlers = () => ({
      onToggle: vi.fn(),
      onTargetLang: vi.fn(),
      onOpenOptions: vi.fn(),
      onEnableLocal: vi.fn(),
    });
    const mount = (h: ReturnType<typeof handlers>, over: Partial<Settings> = {}) => {
      const host = document.createElement('div');
      document.body.appendChild(host);
      mountFloatingBar(host, { ...defaultSettings(), enabled: true, targetLang: 'auto', ...over }, h);
      return host.querySelector<HTMLElement>('#kt-floating-bar')!;
    };

    it('offers the reading language, starting on the one in use', () => {
      const bar = mount(handlers(), { targetLang: 'fr' });
      const pick = bar.querySelector<HTMLElement>('.kt-float-lang');
      expect(pick).not.toBeNull();
      expect(pick?.querySelector('.kt-float-lang-tag')?.textContent).toBe('FR');
    });

    it('reports a new reading language', () => {
      const h = handlers();
      const bar = mount(h);
      const pick = bar.querySelector<HTMLElement>('.kt-float-lang')!;
      pick.click();
      // Le panneau pend du document, plus de la barre : un backdrop-filter sur
      // la barre lui volait son bloc conteneur et un position:fixed y rendait
      // 489px plus bas que son propre `top`. Les tests le cherchent la ou il
      // est, sinon ils testent une version qui n'existe plus.
      const row = document.querySelector<HTMLElement>('.kt-lang-row[data-code="ja"]');
      expect(row).not.toBeNull();
      row!.click();
      expect(h.onTargetLang).toHaveBeenCalledWith('ja');
      // The button has to say what was picked, or the bar disagrees with itself.
      expect(pick.querySelector('.kt-float-lang-tag')?.textContent).toBe('JA');
    });

    // The panel is the whole point of the change: bounded, filterable, and it
    // shuts after a pick instead of staying over the chat.
    it('shuts the panel once a language is picked', () => {
      const h = handlers();
      const bar = mount(h);
      const pick = bar.querySelector<HTMLElement>('.kt-float-lang')!;
      pick.click();
      const panel = document.querySelector<HTMLElement>('.kt-lang-panel')!;
      expect(panel.hidden).toBe(false);
      // Et il n'est pas dans la barre : c'est la moitie du correctif, donc
      // c'est une assertion et pas un detail d'implementation.
      expect(bar.contains(panel)).toBe(false);
      document.querySelector<HTMLElement>('.kt-lang-row[data-code="ja"]')!.click();
      expect(panel.hidden).toBe(true);
    });

    // The favourites are what the streamer switching between three or four
    // languages actually clicks, so they have to be on top and reachable.
    it('puts the favourites above the list', () => {
      const h = handlers();
      const bar = mount(h, { favoriteLangs: ['ja', 'tr'] });
      bar.querySelector<HTMLElement>('.kt-float-lang')!.click();
      const tiles = [...document.querySelectorAll<HTMLElement>('.kt-lang-fav')];
      // By code, not by visible text: the tile used to print the ISO code under
      // the flag at 9px, which nobody read and which repeated the accessible
      // name. The flag has that room now, so the assertion follows the identity
      // rather than the label that carried it.
      expect(tiles.map((t) => t.dataset.code)).toEqual(['ja', 'tr']);
      expect(tiles.map((t) => t.getAttribute('aria-label'))).not.toContain(null);
      tiles[0]!.click();
      expect(h.onTargetLang).toHaveBeenCalledWith('ja');
    });

    // Only the power button pauses: a mis-click on the bar's padding used to (UI-24).
    it('does not pause when the bar itself is clicked', () => {
      const h = handlers();
      const bar = mount(h);
      bar.querySelector<HTMLElement>('.kt-float-label')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      bar.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      expect(h.onToggle).not.toHaveBeenCalled();
    });

    it('names its glyph buttons and announces the state label', () => {
      const bar = mount(handlers());
      const power = bar.querySelector<HTMLElement>('.kt-float-power')!;
      const opts = bar.querySelector<HTMLElement>('.kt-float-opts')!;
      expect(power.getAttribute('aria-label')).toBe(power.title);
      expect(opts.getAttribute('aria-label')).toBe(opts.title);
      expect(power.textContent).toContain('︎');
      expect(bar.querySelector('.kt-float-label')?.getAttribute('role')).toBe('status');
      power.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      expect(power.getAttribute('aria-label')).toBe(power.title);
    });

    it('announces a toast and leaves it visible under reduced motion', () => {
      showToast('quota');
      expect(document.querySelector('.kt-toast')?.getAttribute('role')).toBe('status');
      const block = injectCss.slice(injectCss.lastIndexOf('@media (prefers-reduced-motion: reduce) {', injectCss.indexOf('Light theme. Kick publishes')));
      expect(block).toMatch(/\.kt-toast\s*\{\s*animation:\s*none;/);
    });

    // The bar toggles when clicked, so touching the picker must not also pause it.
    it('does not pause when the language picker is used', () => {
      const h = handlers();
      const bar = mount(h);
      const pick = bar.querySelector<HTMLSelectElement>('.kt-float-lang')!;
      pick.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      expect(h.onToggle).not.toHaveBeenCalled();
    });

    it('pauses and resumes from its own button', () => {
      const h = handlers();
      const bar = mount(h);
      const power = bar.querySelector<HTMLElement>('.kt-float-power')!;
      power.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      expect(h.onToggle).toHaveBeenCalledWith(false);
      power.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      expect(h.onToggle).toHaveBeenLastCalledWith(true);
    });

    // opacity:0 until revealed was how the Replace style lost its retry button.
    it('can be seen in a light theme too', () => {
      expect(injectCss).toContain('.kt-float-lang');
      expect(injectCss).toContain('.kt-float-power');
    });
  });

  // Why a line was left alone used to be knowable only by instrumenting the
  // pipeline by hand. It now sits in the line's own tooltip.
  describe('the reason a line was left alone', () => {
    it('goes in the tooltip', () => {
      const target = document.createElement('div');
      markSkipped(target, 'it is only chat slang');
      expect(target.getAttribute('title')).toBe('Not translated: it is only chat slang');
    });

    // The chat reuses its rows, so a reason has to be removable, or it ends up
    // explaining a message it was never about.
    it('is dropped again when there is no reason to give', () => {
      const target = document.createElement('div');
      markSkipped(target, 'it is only chat slang');
      markSkipped(target, '');
      expect(target.hasAttribute('title')).toBe(false);
    });
  });

  // `showOriginal` shipped as a stored setting no content-script code ever read.
  describe('hiding the original text', () => {
    it('marks the document root only when the original must be hidden', () => {
      applyShowOriginal(false);
      expect(document.documentElement.classList.contains('kt-hide-original')).toBe(true);
      applyShowOriginal(true);
      expect(document.documentElement.classList.contains('kt-hide-original')).toBe(false);
    });

    // The rule keys off the element that HOLDS the translation, so a row the
    // virtual scroller recycled without one shows its text again with no
    // per-row bookkeeping to undo.
    //
    // Note on what this test can and cannot prove: it reads the rule as text.
    // The DOM this suite runs on cannot evaluate `:has()` at all (a relative
    // `~` throws, a relative `>` silently matches nothing), so no test here can
    // exercise the selector against a row. The shapes it has to cover were
    // measured in a browser instead, see the round 16 journal entry.
    it('hides the original text only on lines that carry a translation', () => {
      const rule = /\.kt-hide-original[^{]*\{[^}]*\}/.exec(injectCss)?.[0] ?? '';
      // Zeroed rather than `display: none`, which took the emotes with it: Kick
      // renders them as images INSIDE these same spans. Measured in a browser
      // across an emote-only span, a mixed one and a 7TV token, the image was
      // gone in all three.
      expect(rule).toMatch(/font-size:\s*0/);
      expect(rule, 'display:none would take the emotes too').not.toMatch(/display:\s*none/);
      for (const cls of ['kt-translation', 'kt-translation-inline', 'kt-translation-replace']) {
        // The holder is matched by its child, never by a sibling of the text:
        // in a reply Kick nests the message a level deeper and a sibling rule
        // cannot reach it.
        expect(rule).toMatch(new RegExp(String.raw`(div|\[data-kt-tr\]):has\(> \.${cls}\)`));
      }
      expect(rule).not.toContain('~ .kt-translation');
      // The original is YouTube's text runs; the emoji images beside them stay.
      expect(rule).toContain('#message');
      expect(rule).not.toContain('data-a-target');
    });

    /**
     * Zeroing the type is only half of it. Kick sizes some emotes in em, and an
     * em against a zero font-size is zero, so the image needs a size handed
     * back or it collapses just as thoroughly as the words did.
     */
    it('hands the emote its own size back', () => {
      const exempt = injectCss
        .split('\n')
        .filter((l) => l.includes('img') && l.includes(':has('));
      expect(exempt.length, 'nothing exempts the emote from the zeroed type').toBeGreaterThan(0);
      for (const cls of ['kt-translation', 'kt-translation-inline', 'kt-translation-replace']) {
        expect(exempt.some((l) => new RegExp(String.raw`(div|\[data-kt-tr\]):has\(> \.${cls}\)`).test(l))).toBe(true);
      }
      const body = /:is\(img, svg, video\)\s*\{([^}]*)\}/.exec(injectCss)?.[1] ?? '';
      expect(body).toMatch(/font-size:\s*1rem/);
    });

    // With the text gone there is nothing on the pill's left for the gap to
    // separate it from, so it reads as a stray indent.
    it('closes the gap in front of a pill that no longer follows anything', () => {
      // `margin-inline-start`, because "in front of" is a reading direction and
      // not a side of the screen. Written as margin-left it put the gap on the
      // wrong end of an Arabic line.
      expect(injectCss).toMatch(
        /\.kt-hide-original[^{]*\.kt-translation-inline[^{]*\{[^}]*margin-inline-start:\s*0/,
      );
    });

    // `replace` hides the original whether or not "keep original" is on, so its
    // rule must NOT be gated on that class, that gate is exactly what made the
    // style a duplicate of `inline` for everyone who never went looking for the
    // toggle.
    it('hides the original for replace without waiting for the toggle', () => {
      const line = injectCss
        .split('\n')
        .find((l) => l.includes('div:has(> .kt-translation-replace)'));
      expect(line, 'no hide rule reaches the replace style').toBeDefined();
      expect(line).not.toContain('.kt-hide-original');
    });

    // A `div:has()` rule with nothing above it is re-checked on every mutation
    // of Kick's page. Each one is scoped to something on the root, so it costs
    // nothing until a line could match it.
    it('scopes every div:has() rule to the root', () => {
      const lines = injectCss.split('\n').filter((l) => l.includes('div:has('));
      expect(lines.length).toBeGreaterThan(0);
      for (const l of lines) expect(l).toMatch(/^(\.kt-hide-original|html\[data-kt-display='replace'\]) /);
    });

    it('stamps the root when a replace line is drawn, whoever draws it', () => {
      applyDisplayStyle('below');
      inject(document.createElement('div'), result('hola'), settingsWith('replace'));
      expect(document.documentElement.getAttribute('data-kt-display')).toBe('replace');
      applyDisplayStyle('below');
    });

    it('stamps the root only while the style is replace', () => {
      applyDisplayStyle('replace');
      expect(document.documentElement.getAttribute('data-kt-display')).toBe('replace');
      applyDisplayStyle('below');
      expect(document.documentElement.hasAttribute('data-kt-display')).toBe(false);
    });
  });

  it('leaves the original message content alone', () => {
    const target = document.createElement('div');
    const original = document.createElement('span');
    original.textContent = 'mensaje';
    target.appendChild(original);

    inject(target, result('message'), settingsWith('below'));
    removeAllArtifacts(target);

    expect(artifacts(target)).toEqual([original]);
    expect(target.textContent).toBe('mensaje');
  });
});

// P11: the bar was rewritten, five attributes and a text node, for every translated line.
describe('the bar counter and the provider tooltip', () => {
  it('paint once per frame however many lines arrived, and rewrite nothing for the same provider', async () => {
    const bar = mountBarInto(document.body);
    const count = bar.querySelector<HTMLElement>('.kt-float-count')!;
    const writes = vi.spyOn(count, 'setAttribute');
    for (let i = 0; i < 30; i++) incrementFloatingCount();
    expect(count.textContent).toBe('');
    await frame();
    expect(count.textContent).toBe('· 30');
    expect(writes.mock.calls.filter((c) => c[0] === 'aria-label')).toHaveLength(1);

    updateActiveProvider('google');
    const label = bar.querySelector<HTMLElement>('.kt-float-label')!;
    const title = vi.spyOn(label, 'title', 'set');
    updateActiveProvider('google');
    updateActiveProvider('google');
    expect(title).not.toHaveBeenCalled();
    updateActiveProvider('deepl');
    expect(title).toHaveBeenCalledTimes(1);
  });
});

describe('the rules that reach the message text', () => {
  it("name YouTube's text run and no Twitch target", () => {
    // Filtered on what the rule REACHES, not on the class that gates it.
    const rules = injectCss.split('\n').filter((l) => l.includes('div:has(') || l.includes('[data-kt-tr]:has('));
    expect(rules.length, 'no rule reaches the message text').toBeGreaterThan(0);
    for (const rule of rules) {
      expect(rule, `this rule misses YouTube: ${rule.trim()}`).toContain('#message');
      expect(rule).not.toMatch(/data-a-target|text-token|seventv/);
    }
  });
});

// P05: with "keep original" off, `div:has()` was live on every div of the page.
describe('the hide-original rules', () => {
  it('are scoped to the stamp inject() writes, not to every div', () => {
    expect(injectCss).not.toMatch(/\.kt-hide-original div:has\(/);
    expect(injectCss).toContain('.kt-hide-original [data-kt-tr]:has(> .kt-translation)');
    expect(injectCss).toContain('.kt-hide-original [data-kt-tr]:has(> .kt-translation-inline)');
  });

  it('are reachable: inject() stamps the node it writes into', () => {
    const row = document.createElement('div');
    document.body.appendChild(row);
    inject(row, result('hola'), settingsWith('below'));
    expect(row.hasAttribute('data-kt-tr')).toBe(true);
  });
});

/**
 * The bar is on screen the whole time someone reads chat, on a panel measured
 * at 420px. Anything permanent in it has to earn its width.
 */
describe('floating bar, width discipline', () => {
  it('states what it is doing without repeating the language menu', () => {
    const bar = mountBarInto(document.body);
    const label = bar.querySelector<HTMLElement>('.kt-float-label')!;
    // "Translating → EN" was 133px of 420 and the "→ EN" duplicated the picker.
    expect(label.textContent).toBe('Translating');
    expect(label.textContent).not.toMatch(/→|EN/);
  });

  it('keeps the resolved language reachable, in the tooltip', () => {
    const bar = mountBarInto(document.body);
    const label = bar.querySelector<HTMLElement>('.kt-float-label')!;
    expect(label.title).toMatch(/Reading chat in [A-Z]{2}/);
  });

  it('does not print the provider name in the bar', () => {
    const bar = mountBarInto(document.body);
    updateActiveProvider('google');
    expect(bar.querySelector('.kt-float-provider')).toBeNull();
    expect(bar.dataset.provider).toBe('google');
  });

  it('still says which provider answered, one hover away', () => {
    const bar = mountBarInto(document.body);
    updateActiveProvider('deepl');
    expect(bar.querySelector<HTMLElement>('.kt-float-label')!.title).toContain('via deepl');
  });

  // Control: a second provider must replace the first in the tooltip, not
  // append to it, otherwise the title grows without bound over a session.
  it('replaces the provider rather than appending to it', () => {
    const bar = mountBarInto(document.body);
    updateActiveProvider('google');
    updateActiveProvider('lingva');
    const title = bar.querySelector<HTMLElement>('.kt-float-label')!.title;
    expect(title).toContain('via lingva');
    expect(title).not.toContain('google');
    expect(title.match(/via/g)).toHaveLength(1);
  });
});

function mountBarInto(host: HTMLElement): HTMLElement {
  host.innerHTML = '<div id="channel-chatroom"><div data-index="0"></div></div>';
  const panel = host.querySelector('#channel-chatroom')!;
  mountFloatingBar(panel, defaultSettings(), {
    onToggle: () => {}, onTargetLang: () => {}, onOpenOptions: () => {}, onEnableLocal: () => {},
  });
  return panel.querySelector<HTMLElement>('#kt-floating-bar')!;
}

/**
 * Hover-to-translate, after the label came off.
 *
 * It used to append a green "Hover to translate" under every message, and that
 * is what it cost, measured in a real browser against an untouched row: 31.4px
 * became 50.6px, +61%, and a 420px window went from 13 messages to 8. The style
 * whose entire purpose is to spend less was the most expensive one on screen,
 * and it charged that on lines nobody had asked to translate.
 *
 * The row is the target now, which is a far bigger one than a line of small
 * text, so a pointer crossing the chat on its way to the message box would
 * translate everything it passed over. Hence the dwell.
 */
describe('hover to translate', () => {
  const armed = (): { row: HTMLElement; fired: number[] } => {
    const row = document.createElement('div');
    const said = document.createElement('span');
    said.className = 'font-normal';
    said.textContent = 'hola a todos';
    row.appendChild(said);
    document.body.appendChild(row);
    const fired: number[] = [];
    armHoverTranslate(row, () => fired.push(Date.now()));
    return { row, fired };
  };

  afterEach(() => {
    vi.useRealTimers();
    document.body.textContent = '';
  });

  it('leaves no text behind, only a marker the sweep can see', () => {
    const { row } = armed();
    const mark = row.querySelector('.kt-hover-armed');
    expect(mark).not.toBeNull();
    expect(mark!.textContent).toBe('');
    // The whole point: the line reads exactly as it did before we touched it.
    expect(row.textContent).toBe('hola a todos');
  });

  it('counts as a line already dealt with, so no sweep re-arms it', () => {
    const { row } = armed();
    expect(row.querySelector(HANDLED_SELECTOR)).not.toBeNull();
  });

  it('arms a row once, however many times it is offered', () => {
    const { row } = armed();
    armHoverTranslate(row, () => undefined);
    expect(row.querySelectorAll('.kt-hover-armed')).toHaveLength(1);
  });

  /**
   * Why that guard walks children instead of asking for `:scope > .marker`.
   *
   * happy-dom 15 returned null for a `:scope` selector that a browser matches,
   * so a guard written that way was right in production and invisible here: the
   * row above armed itself twice and nothing in the suite could say so. It was
   * asserted rather than left as a comment, and happy-dom 20 answers it: the
   * shorter form would now be seen by the suite, and the walk stays because it
   * is just as short.
   *
   * `showLoading` carried the same shape and now walks children too, so its
   * guard is asserted below rather than trusted.
   */
  it('does not stack a second loading marker on a line that already has one', () => {
    const row = document.createElement('div');
    showLoading(row);
    showLoading(row);
    showLoading(row);
    expect(row.querySelectorAll('.kt-loading')).toHaveLength(1);
  });

  // Control: the guard must be looking at THIS line's own children, not at any
  // marker anywhere beneath it, or a nested quote carrying one would silence
  // the real line.
  it('still marks a line whose marker belongs to something nested', () => {
    const row = document.createElement('div');
    const quoted = document.createElement('div');
    const stale = document.createElement('span');
    stale.className = 'kt-loading';
    quoted.appendChild(stale);
    row.appendChild(quoted);
    showLoading(row);
    expect(row.querySelectorAll('.kt-loading')).toHaveLength(2);
    expect([...row.children].filter((c) => c.classList.contains('kt-loading'))).toHaveLength(1);
  });

  it('records that this DOM answers a scope selector', () => {
    const row = document.createElement('div');
    const mark = document.createElement('span');
    mark.className = 'kt-hover-armed';
    row.appendChild(mark);
    expect(row.querySelector('.kt-hover-armed')).not.toBeNull();
    expect(row.querySelector(':scope > .kt-hover-armed')).toBe(mark);
  });

  it('translates when the pointer rests on the line', () => {
    vi.useFakeTimers();
    const { row, fired } = armed();
    row.dispatchEvent(new MouseEvent('mouseenter'));
    expect(fired, 'fired before the dwell was up').toHaveLength(0);
    vi.advanceTimersByTime(200);
    expect(fired).toHaveLength(1);
    expect(row.querySelector('.kt-hover-armed')).toBeNull();
  });

  // The reason the dwell exists. A row is a big target and the pointer crosses
  // the whole chat to reach the message box.
  it('does not translate a line the pointer merely passed over', () => {
    vi.useFakeTimers();
    const { row, fired } = armed();
    row.dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(80);
    row.dispatchEvent(new MouseEvent('mouseleave'));
    vi.advanceTimersByTime(500);
    expect(fired).toHaveLength(0);
    expect(row.querySelector('.kt-hover-armed'), 'the line is still armed').not.toBeNull();
  });

  /**
   * Kick recycles its rows, so the listener can outlive the message it was
   * armed for. The marker cannot: anything that re-processes the line takes it
   * out. Firing on a stale closure would put one viewer's translation on
   * another viewer's line.
   */
  it('stays quiet once its marker is gone', () => {
    vi.useFakeTimers();
    const { row, fired } = armed();
    removeAllArtifacts(row);
    row.dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(500);
    expect(fired).toHaveLength(0);
  });

  // Each arming added a mouseenter and mouseleave pair that only a completed
  // hover took off. A recycled row re-armed ten times carried ten pairs, nine of
  // them holding a message that was no longer on screen.
  it('keeps one pair of listeners on a row re-armed after each recycle', () => {
    vi.useFakeTimers();
    const row = document.createElement('div');
    document.body.appendChild(row);
    const add = vi.spyOn(row, 'addEventListener');
    const remove = vi.spyOn(row, 'removeEventListener');
    const fired: number[] = [];
    for (let k = 0; k < 10; k++) {
      removeAllArtifacts(row);
      armHoverTranslate(row, () => fired.push(k));
    }
    const live = (type: string): number =>
      add.mock.calls.filter((c) => c[0] === type).length - remove.mock.calls.filter((c) => c[0] === type).length;
    expect(live('mouseenter')).toBe(1);
    expect(live('mouseleave')).toBe(1);
    row.dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(500);
    expect(fired).toEqual([9]);
  });

  it('re-arms a recycled row without the old listener speaking up', () => {
    vi.useFakeTimers();
    const { row, fired } = armed();
    removeAllArtifacts(row);
    const second: number[] = [];
    armHoverTranslate(row, () => second.push(1));
    row.dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(500);
    expect(fired, 'the previous message translated itself onto a recycled row').toHaveLength(0);
    expect(second).toHaveLength(1);
  });
});

// P19: the on-device model button measured 77x21 on Twitch, under WCAG 2.5.8's 24px.
describe('the on-device model button', () => {
  it('is never shorter than a 24px target', () => {
    const rule = /\n\.kt-float-local \{[^}]*\}/.exec(injectCss)?.[0] ?? '';
    expect(rule, 'no .kt-float-local rule found').not.toBe('');
    expect(rule).toMatch(/min-height:\s*24px/);
  });
});

// The language allowlist left lines untranslated with nothing on the bar. It
// gets its own mark beside the language button; the state label keeps saying
// "Translating", which is still true, in the bar's narrowest slot.
describe('floating bar, language filter', () => {
  afterEach(() => showLangBlocked(0));
  const mark = (bar: HTMLElement) => bar.querySelector<HTMLElement>('.kt-float-langfilter');

  it('shows a named filter mark before the language button, then clears', () => {
    const bar = mountBarInto(document.body);
    const label = bar.querySelector<HTMLElement>('.kt-float-label')!;
    showLangBlocked(4);
    expect(label.textContent).toBe('Translating');
    const m = mark(bar)!;
    expect(m.getAttribute('role')).toBe('img');
    expect(m.getAttribute('aria-label')).toBe(
      'Source languages allowlist: 4 of the last 10 lines not translated (Options, Filters)',
    );
    expect(m.title).toBe(m.getAttribute('aria-label'));
    expect(m.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
    expect(m.nextElementSibling?.className).toBe('kt-float-lang-host');
    showLangBlocked(0);
    expect(mark(bar)).toBeNull();
    expect(label.textContent).toBe('Translating');
  });

  // A bar Twitch remounts must come back saying the same thing.
  it('carries the state onto a bar mounted later', () => {
    showLangBlocked(3);
    const bar = mountBarInto(document.body);
    expect(mark(bar)?.getAttribute('aria-label')).toContain('3 of the last 10');
  });

  // Control: paused stays paused, the filter has nothing to say then.
  it('leaves a paused bar saying it is off', () => {
    showLangBlocked(5);
    document.body.innerHTML = youtubeChat('');
    const panel = document.querySelector('yt-live-chat-renderer')!;
    mountFloatingBar(panel, { ...defaultSettings(), enabled: false }, {
      onToggle: () => {}, onTargetLang: () => {}, onOpenOptions: () => {}, onEnableLocal: () => {},
    });
    expect(panel.querySelector<HTMLElement>('.kt-float-label')!.textContent).toBe('Translation off');
    expect(panel.querySelector('.kt-float-langfilter')).toBeNull();
  });
});

// The rate-limit mark was the hourglass emoji; the UI carries none.
describe('floating bar, rate limit', () => {
  it('draws an icon with a name, not an emoji', () => {
    const bar = mountBarInto(document.body);
    showThrottleIndicator(true);
    const ind = bar.querySelector<HTMLElement>('.kt-float-throttle')!;
    expect(ind.querySelector('svg')).not.toBeNull();
    expect(ind.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
    expect(ind.getAttribute('role')).toBe('img');
    expect(ind.getAttribute('aria-label')).toBe('Rate-limited, some messages skipped');
    expect(ind.textContent).toBe('');
    expect(ind.outerHTML).not.toMatch(/\p{Extended_Pictographic}/u);
    showThrottleIndicator(false);
    expect(bar.querySelector('.kt-float-throttle')).toBeNull();
  });
});

describe('floating bar, remounted by the guard', () => {
  // The page drops the bar on a re-render and the guard mounts a new one. The
  // language panel hangs off the body and its outside-click listener off the
  // document; neither went with the bar, so every remount left one more of each.
  it('leaves one language panel and one outside-click listener after ten remounts', () => {
    // Earlier tests leave a mounted bar behind: start from none.
    unmountFloatingBar();
    document.body.innerHTML = '<div id="channel-chatroom"><div data-index="0"></div><div id="hote"></div></div>';
    const host = document.querySelector('#hote')!;
    const add = vi.spyOn(document, 'addEventListener');
    const remove = vi.spyOn(document, 'removeEventListener');
    const handlers = { onToggle: vi.fn(), onTargetLang: vi.fn(), onOpenOptions: vi.fn(), onEnableLocal: vi.fn() };
    const settings = { ...defaultSettings(), enabled: true, targetLang: 'fr' };
    for (let k = 0; k < 10; k++) {
      mountFloatingBar(host, settings, handlers);
      document.querySelector('#kt-floating-bar')!.remove();
    }
    mountFloatingBar(host, settings, handlers);
    const capture = (calls: unknown[][]): number => calls.filter((c) => c[0] === 'click' && c[2] === true).length;
    expect(document.querySelectorAll('#kt-float-lang-menu')).toHaveLength(1);
    expect(capture(add.mock.calls) - capture(remove.mock.calls)).toBe(1);
    add.mockRestore();
    remove.mockRestore();
    unmountFloatingBar();
    document.body.innerHTML = '';
  });
});

describe('the stats question under the bar', () => {
  const mount = (asked: boolean, onUsageAnswer = vi.fn()) => {
    unmountFloatingBar();
    document.body.innerHTML = '<div id="channel-chatroom"><div data-index="0"></div><div id="hote"></div></div>';
    const handlers = { onToggle: vi.fn(), onTargetLang: vi.fn(), onOpenOptions: vi.fn(), onEnableLocal: vi.fn(), onUsageAnswer };
    mountFloatingBar(document.querySelector('#hote')!, { ...defaultSettings(), enabled: true, usageStatsAsked: asked }, handlers);
    return onUsageAnswer;
  };
  const ask = () => document.querySelector<HTMLElement>('#kt-usage-ask');
  afterEach(() => unmountFloatingBar());

  it('waits for twenty translated lines, then asks with two answers of the same weight', () => {
    mount(false);
    for (let i = 0; i < 19; i++) incrementFloatingCount();
    expect(ask()).toBeNull();
    incrementFloatingCount();
    expect(ask()?.getAttribute('aria-label')).toBe('Help improve Chat Translator for YouTube?');
    expect([...ask()!.querySelectorAll('button')].map((b) => [b.textContent, b.className])).toEqual([
      ['Share', ''],
      ['No thanks', ''],
    ]);
    // Right under the bar, not over the chat.
    expect(document.querySelector('#kt-floating-bar')!.nextElementSibling).toBe(ask());
  });

  it('never asks a reader who already answered (Firefox answers at install)', () => {
    mount(true);
    for (let i = 0; i < 30; i++) incrementFloatingCount();
    expect(ask()).toBeNull();
  });

  // A script on the page can click; only the reader's click is an answer.
  it('takes no answer from a synthetic click', () => {
    const answer = mount(false);
    for (let i = 0; i < 20; i++) incrementFloatingCount();
    ask()!.querySelector('button')!.click();
    expect(answer).not.toHaveBeenCalled();
    expect(ask()).not.toBeNull();
  });

  it('goes when the question is answered elsewhere, and with the bar', () => {
    mount(false);
    for (let i = 0; i < 20; i++) incrementFloatingCount();
    updateFloatingBar({ ...defaultSettings(), usageStatsAsked: true });
    expect(ask()).toBeNull();
    for (let i = 0; i < 20; i++) incrementFloatingCount();
    expect(ask()).toBeNull();
    mount(false);
    for (let i = 0; i < 20; i++) incrementFloatingCount();
    unmountFloatingBar();
    expect(ask()).toBeNull();
  });
});

describe('the counter when YouTube drops the bar', () => {
  afterEach(() => {
    unmountFloatingBar();
    history.replaceState(null, '', '/');
  });

  it('goes on from where it was', async () => {
    history.replaceState(null, '', '/live_chat?is_popout=1&v=kTestLive01');
    const mount = (): void => {
      document.body.innerHTML = '<div id="channel-chatroom"><div data-index="0"></div><div id="hote"></div></div>';
      const handlers = { onToggle: vi.fn(), onTargetLang: vi.fn(), onOpenOptions: vi.fn(), onEnableLocal: vi.fn() };
      mountFloatingBar(document.querySelector('#hote')!, { ...defaultSettings(), enabled: true }, handlers);
    };
    const count = (): HTMLElement => document.querySelector<HTMLElement>('.kt-float-count')!;

    mount();
    expect(count().style.display).toBe('none');
    for (let i = 0; i < 5; i++) incrementFloatingCount();
    mount();
    expect(count().title).toBe('Translated on this page: 5');
    expect(count().textContent).toBe('· 5');
    expect(count().style.display).toBe('');
    incrementFloatingCount();
    await frame();
    expect(count().textContent).toBe('· 6');
  });

  it('does not bring the second question on the page that asked the first', () => {
    history.replaceState(null, '', '/live_chat?is_popout=1&v=kTestLive01');
    const bar = (asked: boolean): void => {
      document.body.innerHTML = '<div id="channel-chatroom"><div data-index="0"></div><div id="hote"></div></div>';
      const handlers = { onToggle: vi.fn(), onTargetLang: vi.fn(), onOpenOptions: vi.fn(), onEnableLocal: vi.fn(), onUsageAnswer: vi.fn(), onHelpAsked: vi.fn() };
      mountFloatingBar(document.querySelector('#hote')!, { ...defaultSettings(), enabled: true, usageStatsAsked: asked, helpAsked: false }, handlers);
    };
    bar(false);
    for (let i = 0; i < 250; i++) incrementFloatingCount();
    expect(document.querySelector('#kt-usage-ask')).not.toBeNull();
    bar(true);
    incrementFloatingCount();
    expect(Number(document.querySelector<HTMLElement>('.kt-float-count')!.dataset.n)).toBeGreaterThan(250);
    expect(document.querySelector('#kt-help-ask')).toBeNull();
  });
});

describe('a line with a deleted message kept under it', () => {
  // A translation that came late went under the kept block, and read as that of the deleted message.
  it('keeps its own waiting mark, error and translation above it', () => {
    const target = document.body.appendChild(document.createElement('div'));
    const kept = target.appendChild(document.createElement('div'));
    kept.className = 'kt-kept';
    showLoading(target);
    expect(target.lastElementChild).toBe(kept);
    showError(target, 'no answer');
    expect(target.lastElementChild).toBe(kept);
    for (const style of ['below', 'inline', 'replace'] as const) {
      inject(target, result('hello'), settingsWith(style));
      expect(target.lastElementChild).toBe(kept);
      expect(target.children).toHaveLength(2);
    }
    target.remove();
  });
});

// The report is posted where anyone reads it, and its shared rule ends a name at "-" and "·".
describe('the report of a line that names someone', () => {
  const report = (original: string, translated: string, better: string): string[] => {
    const target = document.body.appendChild(document.createElement('div'));
    inject(target, result(translated), settingsWith('below'), undefined, original);
    target.querySelector<HTMLElement>('.kt-report')!.click();
    const box = document.querySelector('#kt-report')!;
    const field = box.querySelector<HTMLInputElement>('input[type=text]')!;
    field.value = better;
    field.dispatchEvent(new Event('input'));
    const lines = box.querySelector('textarea')!.value.split('\n');
    return ['Original line: ', 'What you got: ', 'What it should say: '].map((name) => lines.find((l) => l.startsWith(name))!.slice(name.length));
  };

  it('carries no part of a handle with "-", "." or "·" inside', () => {
    expect(report('hey @user-a1b2c3 and @viewer_23', 'salut @user-a1b2c3 et @viewer_23', 'yo @user-a1b2c3 et @viewer_23')).toEqual([
      'hey @user and @user',
      'salut @user et @user',
      'yo @user et @user',
    ]);
    expect(report('thanks @some·one', 'merci @some·one', 'bravo @some·one')).toEqual(['thanks @user', 'merci @user', 'bravo @user']);
    expect(report('ok @하늘-별 ＠some-one', 'oui @하늘-별 ＠some-one', 'si @하늘-별')).toEqual(['ok @user @user', 'oui @user @user', 'si @user']);
  });

  it('is not fooled by a name that starts like a site', () => {
    for (const name of ['@first.last-one', '@first.last_one', '@first.last.77', '@first.last·one', '@first.last.one-two']) {
      expect(report(`${name} hola`, `${name} salut, ${name}さん`, '')[0]).toBe('@user hola');
      expect(report(`${name} hola`, `${name} salut, ${name}さん`, '')[1]).toBe('@user salut, @userさん');
    }
    // One that is nothing but a site name goes out as the link it may be, and the words glued on after it stay.
    expect(report('@first.last hola', 'salut @first.last.', '')).toEqual(['[link] hola', 'salut [link].', '']);
    expect(report('see @my-site.comを見て @some-one', 'see @my-site.com @some-one', '').slice(0, 2)).toEqual(['see [link]を見て @user', 'see [link] @user']);
    expect(report('@my-site.com...hello @some-one', '@my-site.com・を見て @some-one', '').slice(0, 2)).toEqual(['[link]...hello @user', '@user・を見て @user']);
    // An engine may write the middle dot of a name as the wide one.
    expect(report('@first.last·太郎 hi', '@first.last・太郎 salut', '').slice(0, 2)).toEqual(['@user hi', '@user salut']);
  });

  it('is not fooled by a name that starts another', () => {
    expect(report('@some and @some-one', '@some et @some-one', '@some-one et @some')).toEqual(['@user and @user', '@user et @user', '@user et @user']);
    expect(report('hey@some-one, @viewer1たなか', 'salut @some-one, @viewer1たなか', '@viewer1たなか @some-one')).toEqual(['hey@user, @user', 'salut @user, @user', '@user @user']);
    expect(report('@some-one/@some-two hi', '@some-one/@some-two salut', '@some-one/@some-two yo')).toEqual(['@user/@user hi', '@user/@user salut', '@user/@user yo']);
  });

  it('keeps the words written right after a name, without a space', () => {
    expect(report('thanks @user-a1b2c3', '@user-a1b2c3さんに感謝', '@user-a1b2c3、感謝')).toEqual(['thanks @user', '@userさんに感謝', '@user、感謝']);
    // Where such a name ends, the line itself says.
    expect(report('thanks @some_たろう @some-one', '@some_たろうさん @some-oneさんに感謝', '').slice(0, 2)).toEqual(['thanks @user @user', '@userさん @userさんに感謝']);
    expect(report('@some_たろうさん @some-one', '@some_たろう @some-one', '').slice(0, 2)).toEqual(['@user @user', '@user @user']);
    // The engine may write a wide at sign as the plain one.
    expect(report('＠some_たろう @some-one', '@some_たろうさん @some-one', '').slice(0, 2)).toEqual(['@user @user', '@userさん @user']);
    expect(report('thanks @viewer1', '@viewer1さんに感謝', '@viewer1さん感謝')).toEqual(['thanks @user', '@userさんに感謝', '@userさん感謝']);
  });

  it('ends a name at three dots', () => {
    expect(report('@some-one...hello you', '@some-one...bonjour toi', '').slice(0, 2)).toEqual(['@user...hello you', '@user...bonjour toi']);
  });

  it('keeps the words behind a sign where the line says that the name ends before it', () => {
    for (const sign of ['～', '・', '-', '..', '❤️']) expect(report('thanks @some-one', `@some-one${sign}感謝`, '')[1]).toBe(`@user${sign}感謝`);
    expect(report('thanks @İsim-bir', '@İsim-birさんに感謝', '')[1]).toBe('@userさんに感謝');
    // Not where it holds another name that starts the same.
    expect(report('@some @some-oneさん', '@some-oneに感謝 @some', '').slice(0, 2)).toEqual(['@user @user', '@userに感謝 @user']);
    expect(report('@하늘 @하늘★별', '@하늘★별さん @하늘', '').slice(0, 2)).toEqual(['@user @user', '@userさん @user']);
    // Not a word cut in two where both lines start alike, nor one behind the same sign in both.
    expect(report('@some-one感謝します', '@some-one感谢你', '').slice(0, 2)).toEqual(['@user', '@user感谢你']);
    expect(report('@some-one❤️ありがとう', '@some-one❤️thank you', '').slice(0, 2)).toEqual(['@user', '@user❤️thank you']);
    // An emoji right after a name is no part of it.
    expect(report('@하늘❤️ love you', '@하늘さん大好き', '@하늘さん愛してる')).toEqual(['@user love you', '@userさん大好き', '@userさん愛してる']);
  });

  it('takes out the whole of a name that holds a sign, as that of a channel may', () => {
    for (const name of ['@하늘★별', '＠田中・太郎', '@می\u200Cخواهم', '@some..one-two', '@first.last・one']) {
      expect(report(`${name} hi`, `${name} salut`, '').slice(0, 2)).toEqual(['@user hi', '@user salut']);
      expect(report(`${name} @some-one hi`, `${name} @some-one salut`, '').slice(0, 2)).toEqual(['@user @user hi', '@user @user salut']);
    }
    // No handle holds a star: after a Latin one it starts a word. Such a line, or one with a site, is for the shared rule.
    expect(report('@viewer1★ありがとう', '@viewer1★thank you', '@viewer1さん感謝').slice(1)).toEqual(['@user★thank you', '@userさん感謝']);
    expect(report('@viewer1 see @my-site.com', '@viewer1 voir @my-site.com', '@viewer1さん感謝').slice(1)).toEqual(['@user voir [link]', '@userさん感謝']);
    expect(report('thanks @some·one', '@some・one、感謝', '').slice(0, 2)).toEqual(['thanks @user', '@user、感謝']);
    // Behind a wide at sign an engine reads the name too, and may change its letters.
    expect(report('＠中島-愛子 こんにちは', '@中岛-爱子 你好', '').slice(0, 2)).toEqual(['@user こんにちは', '@user 你好']);
    expect(report('＠中島愛子 ＠中村 @some-one', '@中岛爱子 @中村 @some-one', '').slice(0, 2)).toEqual(['@user @user @user', '@user @user @user']);
    expect(report('＠some-king ＠some hi', '@some-roi @some salut', '').slice(0, 2)).toEqual(['@user @user hi', '@user @user salut']);
    expect(report('＠some-king hi', '@some王 你好', '').slice(0, 2)).toEqual(['@user hi', '@user 你好']);
    expect(report('＠ali_می\u200Cخواهم hi', '@ali_می\u200Cخواهد salut', '').slice(0, 2)).toEqual(['@user hi', '@user salut']);
    expect(report('＠some_太郎-x hi', '@some_太朗-x salut', '').slice(0, 2)).toEqual(['@user hi', '@user salut']);
    // In doubt the words glued on go out too: the sign may stand in a name.
    expect(report('＠田中★太郎 hi', '@田中★Taro salut', '').slice(0, 2)).toEqual(['@user hi', '@user salut']);
    expect(report('＠some★king-one hi', '@some★roi-one salut', '').slice(0, 2)).toEqual(['@user hi', '@user salut']);
    expect(report('＠some-one感謝します', '@some-one感谢你', '').slice(0, 2)).toEqual(['@user', '@user']);
    expect(report('@하늘~사랑해', '@하늘~love you', '').slice(0, 2)).toEqual(['@user', '@user you']);
  });

  it('still takes an address out whole', () => {
    expect(report('@some-one bob@mail.comに', '@some-one bob@mail.comさん', '').slice(0, 2)).toEqual(['@user [link]に', '@user [link]さん']);
    expect(report('@some-one bob-x@mail.com @my-site.gg/abc youtube.com/@some-one', '@some-one @my-site.gg/abc bob-x@mail.com', 'bob-x@mail.com')).toEqual([
      '@user [link] [link] [link]',
      '@user [link] [link]',
      '[link]',
    ]);
  });
});
