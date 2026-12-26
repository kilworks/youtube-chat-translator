import { useState } from 'preact/hooks';
import { DISCORD_BUG_URL, DISCORD_REPORT_URL, EXT_NAME } from '~/shared/constants';
import { resolveUiLocale, UI_LOCALE_NAMES } from '~/shared/i18n';
import { useT } from '~/shared/i18nContext';
import { copyAndOpen, langLabel } from '~/shared/report';
import type { Settings } from '~/shared/settings';

/** The two forms follow the fields the Discord forums ask for. No channel, no list, no key. */
function bugForm(version: string, s: Settings | undefined): string {
  return [
    `Version: ${EXT_NAME} ${version}`,
    'What happened: ',
    'What you expected: ',
    'Steps: ',
    `Engine: ${s ? `${s.engineMode}, ${s.providerOrder.join(' > ')}` : 'unknown'}`,
    `Reading language: ${s?.targetLang ?? 'unknown'}, display: ${s?.displayStyle ?? 'unknown'}`,
    `Browser: ${navigator.userAgent}`,
  ].join('\n');
}

function interfaceForm(version: string, locale: string): string {
  return [
    `Interface language: ${langLabel(locale)}`,
    'Text as shown: ',
    'What it should say: ',
    'Where: ',
    `Version: ${EXT_NAME} ${version}`,
  ].join('\n');
}

export function HelpSection({ version, settings }: { version: string; settings?: Settings }) {
  const t = useT();
  const [refused, setRefused] = useState('');
  const locale = resolveUiLocale(settings?.uiLang);
  const send = async (text: string, url: string) => setRefused((await copyAndOpen(text, url)) ? '' : text);

  return (
    <section class="kt-card space-y-3">
      <h3 class="kt-section">{t('Help out')}</h3>
      <p class="text-sm text-kick-muted">
        {t('Each button copies a form and opens Discord. Nothing is sent until you paste it in a post there.')}
      </p>
      <div class="flex flex-wrap gap-2">
        <button class="kt-btn-ghost" onClick={() => void send(bugForm(version, settings), DISCORD_BUG_URL)}>
          {t('Report a bug')}
        </button>
        {locale !== 'en' && (
          <button class="kt-btn-ghost" onClick={() => void send(interfaceForm(version, locale), DISCORD_REPORT_URL)}>
            {t('Correct the interface text')} ({UI_LOCALE_NAMES[locale]})
          </button>
        )}
      </div>
      {refused && (
        <label class="block space-y-1 text-sm">
          <span role="status">{t('The browser refused the copy. Select the text and copy it yourself.')}</span>
          <textarea class="kt-textarea w-full" rows={7} readOnly value={refused} />
        </label>
      )}
    </section>
  );
}
