import { useEffect, useId, useMemo, useRef, useState } from 'preact/hooks';
import type { Settings } from '~/shared/settings';
import type { UsageStats } from '~/shared/types';
import { sortedLanguages } from '~/shared/languages';
import { resolveUiLocale } from '~/shared/i18n';
import { useT } from '~/shared/i18nContext';
import { Check } from '../components/Check';
import { flagClass } from '~/shared/flags';
import { handleFromEntry, liveFromEntry } from '~/content/platform/youtube';
import { splitWords, withoutAccents } from '~/shared/normalize';
import { ignoredGlossaryLines } from '~/shared/glossary';
import { numberField } from '../numberField';

interface Props {
  settings: Settings;
  onPatch: (p: Partial<Settings>) => void;
  /** Ce que l'extension a vu. Absent tant que le worker n'a pas repondu. */
  stats?: UsageStats;
}

/** A name holds no space and no comma: both separate, like a line break. */
const entries = (v: string): string[] => v.split(/[\s,]+/);

/** Handles (users, bots): "@" pasted from chat is dropped, a pasted address leaves its handle; case folded. */
export function toNames(v: string): string[] {
  return entries(v)
    .map((s) => handleFromEntry(s.replace(/^@+(?=@)/, '')).toLowerCase())
    .filter(Boolean);
}

/** Lives, by video ID: a pasted address leaves it. Its case is kept, it is part of the ID. */
export function toLives(v: string): string[] {
  return entries(v).map(liveFromEntry).filter(Boolean);
}

/** Blocked words and phrases: one per line, or several with commas between them. */
const toWords = (v: string): string[] => toLines(v).flatMap(splitWords);

/**
 * Glossary rules, and blocked words before their commas: one per LINE, spaces and case kept. Splitting
 * on spaces too made "good game" two keywords and a glossary rule with a space
 * unwritable, and lowercasing ate the case of every replacement.
 */
export function toLines(v: string): string[] {
  return v
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function FilterSection({ settings, onPatch, stats }: Props) {
  const t = useT();
  const namesNote = useId();
  const readLangsTitle = useId();
  // Localised and collated for the interface language the user chose,
  // not the one their browser happens to run in.
  const langs = useMemo(() => sortedLanguages(resolveUiLocale(settings.uiLang)), [settings.uiLang]);
  // Les comptes par langue, et l'ordre qu'ils imposent. Une liste de 43 cases
  // rangees par alphabet demande de connaitre la reponse avant de chercher ;
  // rangee par ce qui est reellement passe dans le chat, elle la donne.
  // Les comptes, sans toucher a l'ordre. Le tri par usage a ete essaye et
  // retire : il remontait les deux ou trois langues vues en tete puis laissait
  // l'alphabet reprendre au milieu, si bien qu'on ne pouvait plus trouver une
  // langue ni par usage ni par alphabet. L'alphabet est le seul ordre dans
  // lequel on CHERCHE ; le compte vert signale ce qui a ete vu, et le champ de
  // filtre juste au-dessus est ce qui sert a aller vite.
  const vues = stats?.byLang ?? {};

  return (
    <>
      <section class="kt-card space-y-3">
        <h2 class="kt-section">{t('General')}</h2>
        <ToggleRow
          checked={settings.ignoreEnglish}
          onChange={(v) => onPatch({ ignoreEnglish: v })}
          label={t('Skip messages already in target language')}
          hint={t('When off, lines clearly in your language are still skipped. Only the doubtful ones may be translated.')}
        />
        <ToggleRow
          checked={settings.ignoreBots}
          onChange={(v) => onPatch({ ignoreBots: v })}
          label={t('Ignore chat bots')}
        />
        {settings.ignoreBots && (
          <ListField
            id="kt-extra-bots"
            label={t('Other bots to ignore')}
            placeholder={t('one bot name per line')}
            value={settings.extraBots}
            parse={toNames}
            onCommit={(v) => onPatch({ extraBots: v })}
          />
        )}
        <div class="grid grid-cols-[minmax(0,1fr)_minmax(0,140px)] gap-3 items-start">
          <div class="wrap-anywhere">
            <div class="text-sm">{t('Minimum message length')}</div>
            <div class="text-xs text-kick-muted">
              {t(
                'Shorter messages are left alone. Raise it to spend less provider quota on busy chats.',
              )}
            </div>
          </div>
          {/* The heading beside it is a plain div, so nothing connects the two
              for a screen reader: axe reports the field as unlabelled. */}
          <input
            aria-label={t('Minimum message length')}
            type="number"
            class="kt-input"
            min={1}
            max={50}
            value={settings.minTextLength}
            {...numberField(1, 50, settings.minTextLength, (n) => onPatch({ minTextLength: n }))}
          />
        </div>
      </section>

      <section class="kt-card space-y-3">
        <h2 id={readLangsTitle} class="kt-section">
          {t('Languages I already read')}
        </h2>
        <p class="text-xs text-kick-muted">
          {t('Messages in these languages stay as they are. Everything else is translated.')}
        </p>
        <div role="group" aria-labelledby={readLangsTitle} class="space-y-3">
          <LangPicker
            langs={langs}
            seen={vues}
            picked={settings.readLangs}
            onChange={(v) => onPatch({ readLangs: v })}
            list={t('Languages I already read')}
          />
        </div>
      </section>

      <section class="kt-card space-y-3">
        {/* The popup's allowlist line links here (#filters-langs). */}
        <h2 id="filters-langs" tabIndex={-1} class="kt-section scroll-mt-4 focus:outline-hidden">
          {t('Source languages allowlist')}
        </h2>
        <p class="text-xs text-kick-muted">
          {t(
            'Leave empty to translate every detected language. Pick specific ones to ONLY translate those (e.g. only JA + KO).',
          )}
        </p>
        {/* L'etat courant, en clair. Une liste vide et une liste de trois se
            ressemblent quand rien ne dit ce que chacune donne. */}
        <p class="kt-hint" role="status">
          {settings.sourceLangAllowlist.length === 0
            ? t('Nothing picked: every language is translated.')
            : `${settings.sourceLangAllowlist.length} ${t('picked: everything else is left alone.')}`}
        </p>
        {/* lucide check, verbatim from the kit's icons.js. */}
        <svg width="0" height="0" class="absolute" aria-hidden="true">
          <symbol id="i-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20 6 9 17l-5-5" />
          </symbol>
        </svg>
        <LangPicker
          langs={langs}
          seen={vues}
          picked={settings.sourceLangAllowlist}
          onChange={(v) => onPatch({ sourceLangAllowlist: v })}
        />
      </section>

      <section class="kt-card space-y-3">
        <h2 class="kt-section">{t('Channels & users')}</h2>
        {/* Said once for the three name lists, not three times word for word
            under each, where it read as the caption of the next field. */}
        <p id={namesNote} class="text-xs text-kick-muted">
          {t('Spaces and commas also separate names.')}
        </p>
        {/* 24px between fields, 4px from a field to its own helper: the
            helper belongs to the field above it, not the label below. */}
        <div class="space-y-6">
          <ListField
            id="kt-whitelist-channels"
            describedBy={namesNote}
            label={t('Channel allowlist (only translate on these)')}
            placeholder={t('one video ID per line (from its address, after v=)')}
            value={settings.whitelistChannels}
            parse={toLives}
            onCommit={(v) => onPatch({ whitelistChannels: v })}
          />
          <ListField
            id="kt-blacklist-channels"
            describedBy={namesNote}
            label={t('Channel blocklist')}
            placeholder={t('one video ID per line (from its address, after v=)')}
            value={settings.blacklistChannels}
            parse={toLives}
            onCommit={(v) => onPatch({ blacklistChannels: v })}
          />
          <ListField
            id="kt-blacklist-users"
            describedBy={namesNote}
            label={t('User blocklist')}
            placeholder={t('one username per line')}
            value={settings.blacklistUsers}
            parse={toNames}
            onCommit={(v) => onPatch({ blacklistUsers: v })}
          />
          <ToggleRow
            checked={settings.hideBlockedUsers}
            onChange={(v) => onPatch({ hideBlockedUsers: v })}
            label={t('Hide messages from blocked users')}
          />
          <ListField
            id="kt-blocked-keywords"
            label={t('Hide messages containing')}
            placeholder={t('one keyword per line, e.g. !fish')}
            help={`${t('One word or phrase per line, or separated by commas. The name of an emote hides the messages that use it.')} ${t('Also catches f1sh and fiiish. A star at the end catches every word that starts the same: viewbot*')}`}
            value={settings.blockedKeywords}
            parse={toWords}
            onCommit={(v) => onPatch({ blockedKeywords: v })}
          />
        </div>
      </section>

      <section class="kt-card space-y-3">
        <h2 class="kt-section">{t('Glossary')}</h2>
        <p class="text-xs text-kick-muted">
          {t(
            'Words the engines keep getting wrong for your channels. Each line replaces the left side with the right side, after translating.',
          )}
        </p>
        <ListField
          id="kt-glossary"
          label={t('Glossary')}
          hideLabel
          placeholder={`${t('one rule per line, in the form word→replacement')}\n草→lol\nkusa->lol`}
          value={settings.glossary}
          parse={toLines}
          onCommit={(v) => onPatch({ glossary: v })}
        />
        {/* A line without an arrow used to be dropped without a word. */}
        {ignoredGlossaryLines(settings.glossary).length > 0 && (
          <p role="status" class="text-xs text-red-300">
            {t('Ignored, write them as word -> replacement:')}{' '}
            <span class="font-mono">{ignoredGlossaryLines(settings.glossary).join(', ')}</span>
          </p>
        )}
      </section>
    </>
  );
}

/** The languages as toggle chips behind a filter field: one picker per list that holds languages. */
function LangPicker({
  langs,
  seen,
  picked,
  onChange,
  list,
}: {
  langs: ReturnType<typeof sortedLanguages>;
  seen: Record<string, number>;
  picked: string[];
  onChange: (v: string[]) => void;
  /** Added to every name in the second picker of the page, or two buttons would both be called "Spanish". */
  list?: string;
}) {
  const t = useT();
  const named = (name: string): string | undefined => list && `${name}, ${list}`;
  const [langQuery, setLangQuery] = useState('');
  const shown = useMemo(() => {
    const q = withoutAccents(langQuery.trim());
    if (!q) return langs;
    return langs.filter((l) => withoutAccents(l.name).includes(q) || withoutAccents(l.code).includes(q));
  }, [langs, langQuery]);
  return (
    <>
      {/* 42 languages behind a scrollbar is the same problem the chip's list
          had, and it takes the same answer: type two letters instead of
          walking the list. Matching covers the ISO code as well as the name,
          since the names render in the interface language. */}
      <input
        type="text"
        class="kt-input"
        aria-label={named(t('Filter languages')) ?? t('Filter languages')}
        placeholder={t('Filter languages')}
        value={langQuery}
        onInput={(e) => setLangQuery((e.target as HTMLInputElement).value)}
      />
      {/* A set, not a list of settings: toggle chips read as "include this
          one", where a row of OFF switches read as "not translated". */}
      {/* Three columns cut every name to a letter or two at 400% zoom. */}
      <div class="grid grid-cols-3 gap-2 max-[479px]:grid-cols-2 max-[359px]:grid-cols-1">
        {shown.length === 0 && (
          <p role="status" class="col-span-full py-2 text-xs text-kick-muted">
            {t('No language matches')}
          </p>
        )}
        {shown.map((l) => {
          const checked = picked.includes(l.code);
          return (
            <button
              key={l.code}
              type="button"
              aria-pressed={checked}
              aria-label={named(l.name)}
              title={l.name}
              class={`flex min-h-8 min-w-0 items-center gap-2 rounded border px-2 py-1 text-start text-xs transition-colors duration-150 focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kick-primary ${
                checked
                  ? 'border-kick-primary bg-kick-primary/15 text-kick-text'
                  : 'border-kick-stroke text-kick-muted hover:bg-kick-dark/40'
              }`}
              onClick={() => {
                const next = new Set(picked);
                if (next.has(l.code)) next.delete(l.code);
                else next.add(l.code);
                onChange([...next]);
              }}
            >
              {flagClass(l.code) ? (
                <span class={`${flagClass(l.code)!} shrink-0`} aria-hidden="true" />
              ) : (
                <span class="shrink-0 font-mono text-xs tracking-wider">{l.code.toUpperCase()}</span>
              )}
              <span class="truncate">{l.name}</span>
              {/* What this language actually amounted to in the chat. */}
              {(seen[l.code] ?? 0) > 0 && (
                // A bare number after the name read as part of it ("Japanese 12"): sighted readers
                // get it, the name stays the name. The same counts are on the Activity tab.
                <span aria-hidden="true" class="ms-auto shrink-0 tabular-nums text-xs text-kick-primary">{seen[l.code]}</span>
              )}
              {checked && (
                <svg class={`h-4 w-4 shrink-0 text-kick-primary ${(seen[l.code] ?? 0) > 0 ? '' : 'ms-auto'}`} aria-hidden="true">
                  <use href="#i-check" />
                </svg>
              )}
            </button>
          );
        })}
      </div>
    </>
  );
}

/**
 * A list typed one entry per line.
 *
 * Read as a list rather than a code box: proportional text, the entry count
 * beside the label (what will actually be saved, so "a, b" counts two), and a
 * plain helper line, both tied to the field with aria-describedby. The stored
 * format is unchanged: the parsed array, one entry per line.
 *
 * The text areas used to be rebuilt from the saved list on every keystroke, so
 * the line break Enter makes was dropped at once (empty line filtered out) and
 * no second entry could be typed, a space split "good game" in two, and the
 * glossary lost its case. The draft now stays as typed while the field has
 * focus; the parsed list is saved shortly after typing stops and on blur.
 */
function ListField({
  id,
  label,
  placeholder,
  value,
  parse,
  onCommit,
  hideLabel,
  help,
  describedBy,
}: {
  id: string;
  label: string;
  placeholder: string;
  /** Plain helper line under the field. */
  help?: string;
  /** A note outside the field that also describes it (a card's intro line). */
  describedBy?: string;
  value: string[];
  parse: (v: string) => string[];
  onCommit: (v: string[]) => void;
  hideLabel?: boolean;
}) {
  const t = useT();
  const countId = useId();
  const helpId = useId();
  const saved = value.join('\n');
  const [draft, setDraft] = useState(saved);
  const focused = useRef(false);
  /** Typed here and not saved yet. */
  const edited = useRef(false);
  /** That text went out to be saved, and nothing was typed since. */
  const sent = useRef(false);
  /** Every list sent for that text: an earlier one answered late is not a change from elsewhere. */
  const ours = useRef<string[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // A change from elsewhere (another tab, a reset) shows up, but never under
  // the cursor of someone typing. Our own save coming back leaves the text as typed. Once sent,
  // a text still unsaved was refused: it gives way too, or leaving the field would undo the change.
  useEffect(() => {
    if (focused.current && parse(draft).join('\n') === saved) edited.current = false;
    else if (!focused.current || !edited.current || (sent.current && !ours.current.includes(saved))) {
      setDraft(saved);
      edited.current = false;
    }
    if (!edited.current) ours.current = [];
  }, [saved]);
  // Only what was typed here: a text left behind by a change from elsewhere would undo that change.
  const commit = (text: string): void => {
    if (!edited.current) return;
    const next = parse(text);
    if (next.join('\n') !== saved) {
      sent.current = true;
      ours.current.push(next.join('\n'));
      onCommit(next);
    } else edited.current = false;
  };
  // The page closed inside the pause below: its timer never runs, so what it held goes out now.
  const leave = useRef<() => void>(undefined);
  leave.current = () => {
    clearTimeout(timer.current);
    if (!sent.current) commit(draft);
  };
  useEffect(() => {
    const onLeave = (): void => leave.current?.();
    window.addEventListener('pagehide', onLeave);
    return () => window.removeEventListener('pagehide', onLeave);
  }, []);
  // No count on an empty list (4 of 6 in a default install), and none on the
  // glossary, whose label is hidden: the count sat alone on its own row there.
  const entries = parse(draft).length;
  const counted = entries > 0 && !hideLabel;
  const describedIds = [counted && countId, help && helpId, describedBy].filter(Boolean).join(' ');
  return (
    <div class="kt-row">
      {hideLabel ? (
        <label class="sr-only" for={id}>
          {label}
        </label>
      ) : (
        <div class="flex items-baseline justify-between gap-2">
          <label class="kt-label" for={id}>
            {label}
          </label>
          {counted && (
            <span id={countId} data-kt-count class="ms-auto shrink-0 text-xs tabular-nums text-kick-muted">
              {t('Entries:')} {entries}
            </span>
          )}
        </div>
      )}
      <textarea
        id={id}
        class="kt-textarea"
        // "!fish" read as "fish!" in a right-to-left interface. Empty, the placeholder keeps the page's side.
        dir={draft ? 'auto' : undefined}
        aria-describedby={describedIds || undefined}
        value={draft}
        placeholder={placeholder}
        onFocus={() => {
          focused.current = true;
        }}
        onInput={(e) => {
          const text = (e.target as HTMLTextAreaElement).value;
          setDraft(text);
          edited.current = true;
          sent.current = false;
          clearTimeout(timer.current);
          timer.current = setTimeout(() => commit(text), 600);
        }}
        onBlur={(e) => {
          focused.current = false;
          clearTimeout(timer.current);
          const text = (e.target as HTMLTextAreaElement).value;
          if (text !== draft) edited.current = true;
          commit(text);
        }}
      />
      {help && (
        <p id={helpId} class="kt-hint">
          {help}
        </p>
      )}
    </div>
  );
}

function ToggleRow({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <div class="kt-setting">
      <Check checked={checked} onChange={onChange} label={label} hint={hint} reverse />
    </div>
  );
}
