import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Settings } from '~/shared/settings';
import { defaultSettings, watchSettings } from '~/shared/settings';
import { DEEPL_KEY_SETTLE_MS } from '~/shared/constants';
import { fetchSettings } from '~/shared/settingsClient';
import { send } from '~/shared/messages';
import { I18nProvider, useLoadedLocale } from '~/shared/i18nContext';
import { DiscordLink } from '~/shared/discord';
import { makeT, resolveUiLocale, isRtlLocale, UI_LOCALES, UI_LOCALE_NAMES } from '~/shared/i18n';
import type { UiLocale } from '~/shared/i18n';
import { flagClass } from '~/shared/flags';
import type { ProviderStatus, UsageStats } from '~/shared/types';
import { ProviderSection } from './sections/ProviderSection';
import { DisplaySection } from './sections/DisplaySection';
import { FilterSection } from './sections/FilterSection';
import { AdvancedSection } from './sections/AdvancedSection';
import { DebugSection } from './sections/DebugSection';
import { UsageTrend } from './sections/UsageTrend';
import { AboutSection } from './sections/AboutSection';

type Tab = 'providers' | 'display' | 'filters' | 'advanced' | 'activity' | 'about';

const TABS: { id: Tab; label: string }[] = [
  { id: 'providers', label: 'Providers' },
  { id: 'display', label: 'Display' },
  { id: 'filters', label: 'Filters' },
  { id: 'advanced', label: 'Advanced' },
  // Not debugging: the total of translated messages, what the cache saved and
  // the languages seen. Calling it Debug told the reader it was not for them.
  { id: 'activity', label: 'Activity' },
  { id: 'about', label: 'About' },
];

/** What decides which engines are in the chain and whether each one can answer. */
const ENGINE_SETTINGS = ['providerOrder', 'deeplApiKey', 'lingvaInstance'] as const satisfies readonly (keyof Settings)[];

const DEFAULTS = defaultSettings();
/** Between two rounds of asking for the settings, when a whole round got no answer. */
const ASK_AGAIN_MS = 1000;

export function App() {
  // Nothing until the worker answers: a list typed over the defaults was saved in place of the real one.
  const [stored, setSettings] = useState<Settings>();
  const settings = stored ?? DEFAULTS;
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [stats, setStats] = useState<UsageStats | undefined>(undefined);
  // `#filters` and the like open on that tab: the popup links straight to the
  // setting that explains why a channel is not translated. Without a hash the
  // page lands on Display, where the language and the look are: a newcomer's
  // first question, where Providers is the most technical tab.
  // `#filters-langs` opens the tab before the dash, then brings that card's
  // heading (id `filters-langs`) into view once the settings are in.
  const [tab, setTab] = useState<Tab>(() => {
    const asked = location.hash.slice(1).split('-')[0];
    return TABS.some((tb) => tb.id === asked) ? (asked as Tab) : 'display';
  });
  const [savedAt, setSavedAt] = useState<number | undefined>(undefined);
  const [saveError, setSaveError] = useState<string | undefined>(undefined);
  const [unread, setUnread] = useState(false);
  const closed = useRef(false);
  useEffect(() => () => void (closed.current = true), []);
  const tabRefs = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});

  const locale = useLoadedLocale(resolveUiLocale(settings.uiLang));
  const t = useMemo(() => makeT(locale), [locale]);
  const problem = saveError ?? (unread && !stored ? t('unavailable') : undefined);

  useEffect(() => {
    void refresh().then(() => {
      // Read late, the reader may be typing already: the focus stays theirs.
      if (!location.hash.includes('-') || document.activeElement !== document.body) return;
      requestAnimationFrame(() => {
        const card = document.getElementById(location.hash.slice(1));
        if (!card) return;
        card.scrollIntoView({ block: 'start' });
        card.focus({ preventScroll: true });
      });
    });
  }, []);

  // The worker lets DeepL try a corrected key once the typing has stopped (background/index.ts). Read right
  // after the save, its state was still "Paused", and stayed so on the page.
  useEffect(() => {
    const timer = setTimeout(() => void loadProviders().catch(() => undefined), DEEPL_KEY_SETTLE_MS + 200);
    return () => clearTimeout(timer);
  }, [settings.deeplApiKey, settings.deeplPlan]);

  // Changed in another tab (a second options page, the popup, the bar, a shortcut): shown here,
  // or the next edit of a list on this page writes over it.
  const shown = useRef(settings);
  shown.current = settings;
  useEffect(() => {
    if (!chrome.storage?.onChanged) return undefined;
    return watchSettings((next) => {
      const engines = ENGINE_SETTINGS.some((k) => JSON.stringify(next[k]) !== JSON.stringify(shown.current[k]));
      setSettings(next);
      if (engines) void loadProviders().catch(() => undefined);
    });
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = isRtlLocale(locale) ? 'rtl' : 'ltr';
  }, [locale]);

  /** The worker can take a while to wake, or be busy: all asked again until the settings come, or this page stays empty. */
  async function refresh() {
    while (!closed.current) {
      // Together, not in series: three round trips to a worker that may have to wake up first.
      // Settled, not all: the panel waits for the settings alone.
      const [read] = await Promise.allSettled([
        fetchSettings().then(setSettings),
        loadProviders(),
        send({ type: 'stats.get' }).then((res) => res.type === 'stats' && setStats(res.payload)),
      ]);
      if (read.status === 'fulfilled') return;
      setUnread(true);
      await new Promise((r) => setTimeout(r, ASK_AGAIN_MS));
    }
  }

  async function loadProviders() {
    const res = await send({ type: 'providers.status' });
    if (res.type === 'providers') setProviders(res.payload);
  }

  /**
   * Arrow keys move between tabs, Home and End jump to the ends.
   *
   * Focus has to follow the selection, not just the state: the tab that was
   * focused is about to get tabIndex -1, and a browser drops focus to the body
   * when that happens. Moved on the next frame, once the new tab has rendered
   * with tabIndex 0.
   */
  function onTabKey(e: KeyboardEvent) {
    const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    const i = TABS.findIndex((x) => x.id === tab);
    // Left and right are mirrored in a right-to-left interface, as in Segmented.
    const fwd = getComputedStyle(e.currentTarget as HTMLElement).direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    const next =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? TABS.length - 1
          : (i + (e.key === fwd ? 1 : -1) + TABS.length) % TABS.length;
    const id = TABS[next]!.id;
    setTab(id);
    requestAnimationFrame(() => tabRefs.current[id]?.focus());
  }

  async function patch(patchValue: Partial<Settings>) {
    const res = await send({ type: 'settings.set', payload: patchValue }).catch(() => undefined);
    if (res?.type === 'settings') {
      setSaveError(undefined);
      setSettings(res.payload);
      // The states were read once, at opening: a key just typed left DeepL on "Paused", and an
      // engine just added had no state at all.
      if (ENGINE_SETTINGS.some((k) => k in patchValue)) void loadProviders().catch(() => undefined);
      setSavedAt(Date.now());
      setTimeout(() => setSavedAt(undefined), 1500);
    } else {
      const why = res?.type === 'error' ? res.payload.message : '';
      // All settings are one chrome.storage.sync item, capped at 8192 bytes. The browser also
      // refuses too many writes a minute, with "quota" in its message too: no list is to blame then.
      setSaveError(
        /quota/i.test(why) && !/WRITE_OPERATIONS/.test(why)
          ? t('Not saved: your lists are too long for browser sync. Shorten the blocked words, the glossary or the user lists.')
          : t('Not saved.'),
      );
      // Drawn again even when the message is the same: the browser already flipped the control pressed.
      setSettings((s) => s && { ...s });
    }
  }

  return (
    <I18nProvider value={t}>
      <div class="mx-auto max-w-3xl px-6 py-10">
        <header class="mb-6 flex items-center gap-3">
          <div class="flex h-9 w-9 items-center justify-center rounded-md bg-kick-primary text-kick-dark font-black text-xl">
            T
          </div>
          <div>
            <h1 class="text-2xl font-bold tracking-tight">Chat Translator for YouTube</h1>
            <p class="text-xs text-kick-muted">
              v{chrome.runtime.getManifest().version} · {t('options & preferences')}
            </p>
          </div>
          <div class="ms-auto flex items-center gap-3">
            {savedAt && <span class="text-xs text-kick-primary">{t('saved')}</span>}
            <UiLangPicker value={settings.uiLang} onPick={(v) => void patch({ uiLang: v })} />
          </div>
        </header>
        {/* Always in the DOM, so a screen reader hears the message when it appears. */}
        {/* "saved" goes through the same region (hidden: the header already shows it). */}
        <p role="status" class={problem ? 'mb-4 text-xs text-red-400' : 'sr-only'}>
          {problem ?? (savedAt ? t('saved') : '')}
        </p>

        {/* The APG tabs pattern, which this was missing entirely: without
            role=tab and aria-selected a screen reader announces six unrelated
            buttons and cannot say which one is showing. Roving tabindex keeps
            the whole bar to a single tab stop (it took five before), and the
            arrows move between tabs, which is where a keyboard user reaches
            for them. */}
        {/* The Discord link sits on the tab row but outside the tablist: a link
            inside role=tablist would break the arrow-key pattern above. The
            tabs wrap rather than scroll: a scrolled-out tab still sat under
            the link at 320 and 414px (verify_overflow). */}
        <div class="mb-5 flex items-center border-b border-kick-border">
          <nav
            role="tablist"
            aria-label={t('Settings sections')}
            class="kt-tabs flex min-w-0 flex-1 flex-wrap gap-2"
            onKeyDown={onTabKey}
          >
            {TABS.map((tb) => (
              <button
                key={tb.id}
                id={`tab-${tb.id}`}
                role="tab"
                aria-selected={tab === tb.id}
                aria-controls={tab === tb.id ? `panel-${tb.id}` : undefined}
                tabIndex={tab === tb.id ? 0 : -1}
                ref={(el) => {
                  tabRefs.current[tb.id] = el as HTMLButtonElement | null;
                }}
                class={`shrink-0 whitespace-nowrap px-4 py-2 text-sm border-b-2 transition ${
                  tab === tb.id
                    ? 'border-kick-primary text-kick-text'
                    : 'border-transparent text-kick-muted hover:text-kick-text'
                }`}
                onClick={() => setTab(tb.id)}
              >
                {t(tb.label)}
              </button>
            ))}
          </nav>
          <DiscordLink class="shrink-0 px-2 py-2 text-kick-muted transition hover:text-[#5865F2]" />
        </div>

        <main>
        <div
          id={`panel-${tab}`}
          role="tabpanel"
          aria-labelledby={`tab-${tab}`}
          tabIndex={0}
          class="space-y-6 pb-12"
        >
          {stored && tab === 'providers' && (
            <ProviderSection settings={settings} providers={providers} onPatch={patch} />
          )}
          {stored && tab === 'display' && <DisplaySection settings={settings} onPatch={patch} />}
          {stored && tab === 'filters' && (
            <FilterSection settings={settings} onPatch={patch} stats={stats} />
          )}
          {stored && tab === 'advanced' && <AdvancedSection settings={settings} onPatch={patch} stats={stats} onStats={setStats} />}
          {tab === 'activity' && (
            <>
              {stats && <UsageTrend stats={stats} uiLang={settings.uiLang} />}
              <DebugSection uiLang={settings.uiLang} />
            </>
          )}
          {stored && tab === 'about' && (
            <AboutSection stats={stats} providers={providers} settings={settings} onPatch={patch} />
          )}
        </div>
        </main>
      </div>
    </I18nProvider>
  );
}

/** The flag of a UI locale: `pt` is the Brazilian interface, `pt-pt` the European one. */
function uiFlag(l: UiLocale): string | undefined {
  return flagClass(l === 'pt' ? 'pt-br' : l === 'pt-pt' ? 'pt' : l);
}

/**
 * The interface language, as a list with flags: a native <select> cannot draw
 * them. Labels stay in each language's own name, and the control's name stays
 * in English on purpose: it is what you use to leave a language you cannot read.
 */
function UiLangPicker({ value, onPick }: { value: Settings['uiLang']; onPick: (v: Settings['uiLang']) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const choices = ['auto', ...UI_LOCALES] as Settings['uiLang'][];

  useEffect(() => {
    if (!open) return;
    (list.current?.querySelector('[aria-selected="true"]') as HTMLElement | null)?.focus();
    const away = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);

  const pick = (v: Settings['uiLang']) => {
    onPick(v);
    setOpen(false);
    (box.current?.querySelector('button') as HTMLElement | null)?.focus();
  };

  const onKey = (e: KeyboardEvent) => {
    const items = [...(list.current?.querySelectorAll<HTMLElement>('[role=option]') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const go = (i: number) => items[Math.max(0, Math.min(items.length - 1, i))]?.focus();
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      (box.current?.querySelector('button') as HTMLElement | null)?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      go(at + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      go(at - 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      go(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      go(items.length - 1);
    } else if ((e.key === 'Enter' || e.key === ' ') && at >= 0) {
      e.preventDefault();
      pick(choices[at]!);
    }
  };

  const label = (l: Settings['uiLang']) => (l === 'auto' ? 'Auto' : UI_LOCALE_NAMES[l]);
  // Auto shows the flag of the language it resolved to: an empty box in front
  // of "Auto" read as a missing flag.
  const flag = (l: Settings['uiLang']) => {
    const c = uiFlag(l === 'auto' ? resolveUiLocale('auto') : l);
    return c ? <span class={`${c} shrink-0`} aria-hidden="true" /> : <span class="inline-block w-[1.33em] shrink-0" />;
  };

  return (
    <div
      ref={box}
      class="relative"
      // Tab out of the list closes it, it used to stay open on top of the page.
      onFocusOut={(e) => {
        const to = (e as FocusEvent).relatedTarget as Node | null;
        if (open && to && !box.current?.contains(to)) setOpen(false);
      }}
    >
      <button
        type="button"
        class="flex items-center gap-1.5 rounded border border-kick-stroke bg-kick-surface px-1.5 py-1 text-xs text-kick-text"
        aria-haspopup="listbox"
        aria-expanded={open}
        // The name carries the word on the button (WCAG 2.5.3), or the choice was never said.
        aria-label={`Interface language: ${label(value)}`}
        title="Interface language"
        onClick={() => setOpen(!open)}
      >
        {flag(value)}
        {/* Over inject.css too, which this page loads for its preview. */}
        <span class="break-keep wrap-normal!" lang={value === 'auto' ? undefined : value}>
          {label(value)}
        </span>
      </button>
      {open && (
        <ul
          ref={list}
          role="listbox"
          aria-label="Interface language"
          class="absolute inset-e-0 z-30 mt-1 max-h-80 w-52 overflow-y-auto rounded border border-kick-stroke bg-kick-surface py-1 text-xs text-kick-text shadow-lg"
          onKeyDown={onKey}
        >
          {choices.map((l) => (
            <li
              key={l}
              role="option"
              aria-selected={l === value}
              tabIndex={-1}
              class={`flex cursor-pointer items-center gap-2 px-2 py-1 outline-hidden hover:bg-kick-stroke/40 focus:bg-kick-stroke/60 focus:outline-solid focus:outline-2 focus:-outline-offset-2 focus:outline-kick-primary ${
                l === value ? 'font-semibold text-kick-primary' : ''
              }`}
              onClick={() => pick(l)}
            >
              {flag(l)}
              <span dir="auto" lang={l === 'auto' ? undefined : l}>{label(l)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
