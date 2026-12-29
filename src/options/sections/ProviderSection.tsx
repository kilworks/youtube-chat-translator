import type { ComponentProps } from 'preact';
import { useEffect, useId, useMemo, useRef, useState } from 'preact/hooks';
import type { CloudProviderId, Settings } from '~/shared/settings';
import { send } from '~/shared/messages';
import type { ProviderStatus } from '~/shared/types';
import { localNumber, type TFunc } from '~/shared/i18n';
import { I18nProvider, useT } from '~/shared/i18nContext';
import { Check } from '../components/Check';
import { useOnLeave } from '../useOnLeave';
import { EngineCard } from './EngineCard';

const PROVIDER_LABELS: Record<CloudProviderId, string> = {
  google: 'Google Translate (free, no key)',
  deepl: 'DeepL (best quality, needs key)',
  mymemory: 'MyMemory (free, ~1000/day)',
  lingva: 'Lingva (Google Translate front end, configurable)',
};

/** What a row says about its provider, in words, so colour is never the only cue. */
function statusText(t: (k: string) => string, s: ProviderStatus, hasKey: boolean, hasLingvaUrl: boolean): string {
  if (s.available) return t('Ready');
  const left = s.cooldownLeftSec ?? 0;
  if (left > 0) return t('Paused, back in {n} min').replace('{n}', String(Math.ceil(left / 60)));
  if (s.id === 'deepl' && !hasKey) return t('Needs a key');
  if (s.id === 'lingva' && !hasLingvaUrl) return t('Needs a server URL');
  return t('Paused');
}

/** A whole https address: "https://lin" is one still being typed, not a server. */
function isHttps(address: string): boolean {
  if (!address.startsWith('https://')) return false;
  try {
    return /\d$|[.:][^.]{2,}$|^localhost$/.test(new URL(address).hostname);
  } catch {
    return false;
  }
}

interface Props {
  settings: Settings;
  providers: ProviderStatus[];
  /** The promise it may give settles once the worker has answered. */
  onPatch: (p: Partial<Settings>) => unknown;
}

/**
 * Ce que DeepL dit du quota de la cle : sa periode a lui, un mois pour les offres payantes, une seule fois pour l'offre gratuite.
 *
 * Demande une fois a l'ouverture : c'est un appel reseau vers l'API de DeepL,
 * pas une valeur locale, et le rafraichir en continu depenserait du quota pour
 * mesurer du quota.
 */
function DeeplQuota({ apiKey, plan, uiLang }: { apiKey: string; plan: Settings['deeplPlan']; uiLang: string }) {
  const t = useT();
  const configured = apiKey !== '';
  const [usage, setUsage] = useState<{ count: number; limit: number } | undefined>(undefined);

  useEffect(() => {
    // Another key is another account: its numbers replace these ones, or nothing does.
    setUsage(undefined);
    if (!configured) return;
    let stale = false;
    // The key is saved letter by letter: ask DeepL once the typing stops.
    const timer = setTimeout(() => {
      void (async () => {
        const res = await send({ type: 'deepl.usage' });
        if (!stale && res.type === 'deepl.usage' && res.payload.configured) setUsage(res.payload);
      })().catch(() => undefined);
    }, 600);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [configured, apiKey, plan]);

  if (!configured) {
    return <p class="kt-hint">{t('No key yet, so DeepL is skipped and the chain moves on.')}</p>;
  }
  // No limit means DeepL did not say (a wrong key or plan, no network): "0 / 0" is not an answer.
  if (usage === undefined || usage.limit <= 0) return null;

  const pct = Math.round((usage.count / usage.limit) * 100);
  return (
    <div role="status">
      <div class="mb-1 flex items-baseline justify-between text-[12px]">
        <span class="text-kick-muted">{t('characters used')}</span>
        <span class="tabular-nums text-kick-text">
          {localNumber(usage.count, uiLang)} / {localNumber(usage.limit, uiLang)} ({pct}%)
        </span>
      </div>
      {/* La barre double le chiffre, elle ne le remplace pas : une jauge seule
          ne se lit ni au clavier ni au lecteur d'ecran. */}
      <div class="h-1.5 w-full overflow-hidden rounded-full bg-kick-border/60">
        <div class="h-full rounded-full bg-kick-primary" style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
    </div>
  );
}

/**
 * The engine card, shared with the sister extensions. Under their on-device only, what you type and the
 * lines you translate again still go to the cloud. Here the worker sends nothing (background/index.ts),
 * and the card has to say so.
 */
function OwnEngineCard(props: ComponentProps<typeof EngineCard>) {
  const t = useT();
  const own = useMemo<TFunc>(
    () => (key) => {
      if (key === 'On-device only (incoming chat)') return t('On-device only (nothing sent online)');
      if (key.startsWith('What you type, the lines you translate again')) return t('On-device only sends nothing online: the compose preview is off.');
      return t(key);
    },
    [t],
  );
  return (
    <I18nProvider value={own}>
      <EngineCard {...props} />
    </I18nProvider>
  );
}

export function ProviderSection({ settings, providers, onPatch }: Props) {
  const t = useT();
  const [showKey, setShowKey] = useState(false);
  const hasKey = settings.deeplApiKey !== '';
  const hasLingvaUrl = settings.lingvaInstance.startsWith('https://');
  const last = settings.providerOrder.length - 1;
  const keyId = useId();
  const planId = useId();
  const keyHint = useId();
  const emailId = useId();
  const emailHintId = useId();
  const emailErrId = useId();
  const lingvaId = useId();
  const [myMemoryEmail, setMyMemoryEmail] = useState(settings.myMemoryEmail);
  useEffect(() => setMyMemoryEmail(settings.myMemoryEmail), [settings.myMemoryEmail]);
  const [emailErr, setEmailErr] = useState(false);
  // Saved at every letter, shown from here: an answer to an earlier letter wrote over the later ones.
  const [key, setKey] = useState(settings.deeplApiKey);
  const unanswered = useRef(0);
  const [answers, setAnswers] = useState(0);
  // Once every letter is answered, the saved key shows: a refused save or a change from elsewhere too.
  useEffect(() => {
    if (unanswered.current === 0 && key.trim() !== settings.deeplApiKey) setKey(settings.deeplApiKey);
  }, [settings.deeplApiKey, answers]);
  async function saveKey(typed: string): Promise<void> {
    setKey(typed);
    unanswered.current++;
    await onPatch({ deeplApiKey: typed.trim() });
    unanswered.current--;
    setAnswers((n) => n + 1);
  }
  // The field is not controlled (it saves on change), so a reset or an import reaches it here, and
  // only while it is not being typed in: re-creating it on commit threw focus away on Enter.
  const lingvaRef = useRef<HTMLInputElement>(null);
  /** Typed since the field last saved: an address already saved is not put back over a change from elsewhere. */
  const lingvaTyped = useRef(false);
  useEffect(() => {
    const el = lingvaRef.current;
    if (el && el.value !== settings.lingvaInstance && document.activeElement !== el) el.value = settings.lingvaInstance;
  }, [settings.lingvaInstance]);
  const list = useRef<HTMLUListElement>(null);
  const refocus = useRef<string | undefined>(undefined);
  // Show a provider's card once, then keep it: clearing its field must not unmount it while editing.
  const deeplWanted = settings.providerOrder.includes('deepl') || hasKey;
  const [deeplShown, setDeeplShown] = useState(deeplWanted);
  if (deeplWanted && !deeplShown) setDeeplShown(true);
  const myMemoryWanted = settings.providerOrder.includes('mymemory') || settings.myMemoryEmail !== '';
  const [myMemoryShown, setMyMemoryShown] = useState(myMemoryWanted);
  if (myMemoryWanted && !myMemoryShown) setMyMemoryShown(true);
  const lingvaWanted = settings.providerOrder.includes('lingva') || settings.lingvaInstance !== '';
  const [lingvaShown, setLingvaShown] = useState(lingvaWanted);
  if (lingvaWanted && !lingvaShown) setLingvaShown(true);

  function commitMyMemoryEmail(raw: string) {
    const trimmed = raw.trim();
    setMyMemoryEmail(trimmed);
    const valid = trimmed === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
    setEmailErr(!valid);
    if (valid && trimmed !== settings.myMemoryEmail) onPatch({ myMemoryEmail: trimmed });
  }
  // Closed with one of these fields still focused: saved like a field left, but only what can be used.
  // Nobody is there any more to read the warning about the rest.
  useOnLeave(() => {
    commitMyMemoryEmail(myMemoryEmail);
    const address = lingvaRef.current?.value.trim() ?? '';
    if (lingvaTyped.current && address !== settings.lingvaInstance && (address === '' || isHttps(address))) onPatch({ lingvaInstance: address });
  });
  // The row moves in the DOM and the browser may drop focus: put it back on the
  // button that was pressed, which is aria-disabled (still focusable) at an end.
  useEffect(() => {
    if (refocus.current) list.current?.querySelector<HTMLElement>(`[data-move="${refocus.current}"]`)?.focus();
    refocus.current = undefined;
  }, [settings.providerOrder]);

  function move(id: CloudProviderId, dir: -1 | 1) {
    const order = [...settings.providerOrder];
    const idx = order.indexOf(id);
    if (idx < 0) return;
    const swap = idx + dir;
    if (swap < 0 || swap >= order.length) return;
    const tmp = order[idx];
    const other = order[swap];
    if (tmp === undefined || other === undefined) return;
    refocus.current = `${id}:${dir}`;
    order[idx] = other;
    order[swap] = tmp;
    onPatch({ providerOrder: order });
  }

  function toggle(id: CloudProviderId) {
    const order = [...settings.providerOrder];
    const idx = order.indexOf(id);
    if (idx >= 0) order.splice(idx, 1);
    else order.push(id);
    onPatch({ providerOrder: order });
  }

  const all: CloudProviderId[] = ['google', 'deepl', 'mymemory', 'lingva'];

  // What the list is for follows the strategy above. It used to say "used when
  // on-device is off" while the default, cloud first, sends every line to it
  // first. Same rule as the pipeline (engineMode.combos.test.ts).
  const local = settings.localEnabled && 'Translator' in self;
  const cloudRole =
    settings.engineMode === 'local-only'
      ? t('Not used: the strategy above is on-device only.')
      : !local
        ? t('Tried in this order. One that fails is skipped for a while.')
        : settings.engineMode === 'cloud-first'
          ? t('Tried first, in this order. One that fails is skipped for a while. On-device steps in when they all fail.')
          : t('Used when on-device cannot translate a line, in this order. One that fails is skipped for a while.');

  return (
    <>
      <OwnEngineCard settings={settings} onPatch={onPatch} />

      <section class="kt-card">
        <h2 class="kt-section mb-3">{t('Cloud engines')}</h2>
        <p class="text-xs text-kick-muted mb-3">{cloudRole}</p>
        {/* lucide chevron-up, chevron-down and x, verbatim from the kit's icons.js. */}
        <svg width="0" height="0" class="absolute" aria-hidden="true">
          <symbol id="i-chevron-up" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="m18 15-6-6-6 6" />
          </symbol>
          <symbol id="i-chevron-down" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="m6 9 6 6 6-6" />
          </symbol>
          <symbol id="i-x" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
          </symbol>
        </svg>
        {/* Unused under "on-device only": greyed out rather than hidden, so the
            order is still there when the strategy changes back. */}
        <fieldset disabled={settings.engineMode === 'local-only'} class="m-0 min-w-0 border-0 p-0 disabled:opacity-60">
        <ul ref={list} class="flex flex-col gap-1.5">
          {settings.providerOrder.map((id, i) => {
            const status = providers.find((p) => p.id === id);
            return (
              <li key={id} class="flex flex-wrap items-center gap-2 kt-setting">
                <span class="font-mono text-xs text-kick-muted w-5">{i + 1}.</span>
                {/* 160px at least: at 400% zoom the buttons squeezed the name to one letter, and the status cut a Tamil word. */}
                <span class="min-w-40 flex-1 truncate text-sm max-[699px]:wrap-break-word max-[699px]:whitespace-normal" title={t(PROVIDER_LABELS[id])}>
                  {t(PROVIDER_LABELS[id])}
                </span>
                {status && (
                  <span
                    class={`shrink-0 text-xs font-medium ${status.available ? 'text-kick-primary' : 'text-red-300'}`}
                    title={status.lastError}
                  >
                    {statusText(t, status, hasKey, hasLingvaUrl)}
                  </span>
                )}
                {status && !status.available && status.lastError && (
                  <span class="min-w-0 max-w-36 shrink truncate text-xs text-kick-muted">
                    {status.lastError}
                  </span>
                )}
                <button
                  class="kt-btn-ghost kt-btn-icon text-xs aria-disabled:cursor-not-allowed aria-disabled:opacity-40"
                  aria-label={`${t('Move up')}: ${t(PROVIDER_LABELS[id])}`}
                  data-move={`${id}:-1`}
                  aria-disabled={i === 0}
                  onClick={() => move(id, -1)}
                >
                  <svg width="16" height="16" aria-hidden="true"><use href="#i-chevron-up" /></svg>
                </button>
                <button
                  class="kt-btn-ghost kt-btn-icon text-xs aria-disabled:cursor-not-allowed aria-disabled:opacity-40"
                  aria-label={`${t('Move down')}: ${t(PROVIDER_LABELS[id])}`}
                  data-move={`${id}:1`}
                  aria-disabled={i === last}
                  onClick={() => move(id, +1)}
                >
                  <svg width="16" height="16" aria-hidden="true"><use href="#i-chevron-down" /></svg>
                </button>
                <button
                  class="kt-btn-ghost kt-btn-icon text-xs"
                  aria-label={`${t('Remove')}: ${t(PROVIDER_LABELS[id])}`}
                  onClick={() => toggle(id)}
                >
                  <svg width="16" height="16" aria-hidden="true"><use href="#i-x" /></svg>
                </button>
              </li>
            );
          })}
        </ul>
        <div class="mt-3 flex flex-wrap gap-2">
          {all
            .filter((id) => !settings.providerOrder.includes(id))
            .map((id) => (
              <button key={id} class="kt-btn-ghost text-xs" onClick={() => toggle(id)}>
                + {t(PROVIDER_LABELS[id])}
              </button>
            ))}
        </div>
        </fieldset>
      </section>

      {/* Only once DeepL is in the chain, or a key was already saved. */}
      {deeplShown && (
      <section class="kt-card space-y-3">
        <h2 class="kt-section">DeepL</h2>
        {/* Quota lives next to the key and plan so the reader sees remaining allowance where they configure it. */}
        <DeeplQuota apiKey={settings.deeplApiKey} plan={settings.deeplPlan} uiLang={settings.uiLang} />
        <div class="kt-row">
          <label class="kt-label" for={keyId}>{t('API key')}</label>
          <div class="flex items-center gap-2">
            <input
              id={keyId}
              aria-label={t('API key')}
              class="kt-input font-mono"
              // One branch per type: Preact 11 types an input by its `type`, and a type that may be either fits neither.
              {...(showKey ? { type: 'text' as const } : { type: 'password' as const })}
              // A password manager offered to save the DeepL key as a login.
              autoComplete="off"
              dir="ltr"
              aria-describedby={keyHint}
              value={key}
            placeholder="••••••••-••••-••••-••••-••••••••••••:fx"
              onInput={(e) => void saveKey((e.target as HTMLInputElement).value)}
            />
            {/* Text, not an eye glyph: the kit's icons.js has no eye or eye-off.
                The label says what a press does, so no aria-pressed on top: a
                pressed "Hide key" would read backwards. */}
            <button
              type="button"
              class="kt-btn-ghost shrink-0 text-xs"
              aria-controls={keyId}
              onClick={() => setShowKey((v) => !v)}
            >
              {showKey ? t('Hide key') : t('Show key')}
            </button>
          </div>
          <p id={keyHint} class="text-xs text-kick-muted">
            {t('Free keys end with :fx.')} {t('Get a key:')}{' '}
            <a
              class="text-kick-primary underline"
              href="https://www.deepl.com/pro#developer"
              target="_blank"
              rel="noreferrer"
            >
              deepl.com/pro#developer
            </a>
            .
          </p>
        </div>
        <div class="kt-row">
          <label class="kt-label" for={planId}>{t('Plan')}</label>
          <select
            id={planId}
            aria-label={t('Plan')}
            class="kt-select"
            value={settings.deeplPlan}
            onChange={(e) =>
              onPatch({ deeplPlan: (e.target as HTMLSelectElement).value as 'free' | 'pro' })
            }
          >
            <option value="free">{t('Free (api-free.deepl.com)')}</option>
            <option value="pro">{t('Pro (api.deepl.com)')}</option>
          </select>
        </div>
        {/* Control on the end, like every other switch on the page. */}
        <div class="kt-setting">
          <Check
            checked={settings.deeplSmartRouting}
            onChange={(v) => onPatch({ deeplSmartRouting: v })}
            label={t('Save DeepL for European languages')}
            // The switch's own hint, as on the on-device switch: a sibling
            // paragraph sat as close to the Plan select above as to this.
            hint={t(
              'What counts is the language you translate into. Into most European languages, DeepL keeps its place in the order above. Into any other (Japanese, Arabic, Hindi...), the free engines go first, so your DeepL allowance lasts longer.',
            )}
            reverse
          />
        </div>
      </section>
      )}

      {myMemoryShown && (
      <section class="kt-card space-y-3">
        <h2 class="kt-section">MyMemory</h2>
        <div class="kt-row">
          <label class="kt-label" for={emailId}>
            {t('Contact email (optional)')}
          </label>
          <input
            id={emailId}
            class="kt-input font-mono"
            type="email"
            dir="ltr"
            autocomplete="email"
            value={myMemoryEmail}
            placeholder="name@example.com"
            aria-describedby={`${emailHintId} ${emailErrId}`}
            onInput={(e) => {
              setMyMemoryEmail((e.target as HTMLInputElement).value);
              if (emailErr) setEmailErr(false);
            }}
            onChange={(e) => commitMyMemoryEmail((e.target as HTMLInputElement).value)}
          />
          <p id={emailHintId} class="text-xs text-kick-muted">
            {t("Raises MyMemory's free limit from 5,000 to 50,000 words/day. Stays on this device.")}
          </p>
          <p id={emailErrId} class="text-xs text-red-400" role="status">
            {emailErr ? t('Enter a valid email address, like name@example.com.') : ''}
          </p>
        </div>
      </section>
      )}

      {lingvaShown && (
      <section class="kt-card space-y-3">
        <h2 class="kt-section">{t('Lingva instance')}</h2>
        <div class="kt-row">
          <label class="kt-label" for={lingvaId}>
            {t('Custom URL (optional)')}
          </label>
          {/* Saved when the field is left, not per keystroke: "h" is not a URL, the schema refused
              it, and the warning below showed from the first letter. */}
          <input
            id={lingvaId}
            ref={lingvaRef}
            class="kt-input font-mono"
            type="url"
            autoComplete="off"
            dir="ltr"
            aria-describedby={`${lingvaId}-hint ${lingvaId}-note`}
            defaultValue={settings.lingvaInstance}
            placeholder="https://lingva.example.com"
            onInput={() => (lingvaTyped.current = true)}
            onChange={(e) => {
              lingvaTyped.current = false;
              onPatch({ lingvaInstance: (e.target as HTMLInputElement).value.trim() });
            }}
          />
          <p id={`${lingvaId}-hint`} class="text-xs text-kick-muted">
            {t('No public server is built in. Enter your own https:// Lingva server to use it.')}
          </p>
          {/* Always in the DOM, so a screen reader hears the sentence when it appears. */}
          <p id={`${lingvaId}-note`} class="text-xs text-red-400" role="status">
            {settings.lingvaInstance && !settings.lingvaInstance.startsWith('https://')
              ? t('Not used: only an https:// address is accepted, so chat text never travels unencrypted.')
              : ''}
          </p>
        </div>
      </section>
      )}
    </>
  );
}
