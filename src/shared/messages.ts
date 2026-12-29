import type {
  CacheStats,
  ProviderStatus,
  TranslationOutcome,
  TranslationRequest,
  UsageStats,
} from './types';
import type { ChannelPause } from './channelLang';
import type { Settings } from './settings';
import type { UpdateStatus } from './version';
import type { UsageCounts, UsageEnv } from './usage';
import type { LidPrediction } from './lid/model';

/** One line the pipeline made up its mind about. Kept in memory only, never stored. */
export interface Decision {
  at: number;
  text: string;
  /** "translated", or the same reason the line carries in its tooltip. */
  outcome: string;
}

export type RuntimeMessage =
  | { type: 'translate'; payload: TranslationRequest }
  | { type: 'settings.get' }
  | { type: 'settings.set'; payload: Partial<Settings>; pause?: ChannelPause }
  | { type: 'settings.reset' }
  | { type: 'stats.get' }
  | { type: 'stats.reset' }
  | { type: 'providers.status' }
  | { type: 'cache.clear' }
  | { type: 'cache.stats' }
  | { type: 'open.options' }
  | { type: 'stats.local'; payload: { lang: string; chars: number } }
  | { type: 'deepl.usage' }
  | { type: 'update.status'; force?: boolean }
  | { type: 'debug.decisions' }
  /** Write a translation into the YouTube message box, see background/youtubeWrite. */
  /** `before`: what the box held when it was translated. Anything else in it is left alone. */
  | { type: 'compose.write'; text: string; before: string; box: string }
  /** Opt-in usage counts from a page, about once a minute (shared/usage.ts). */
  | { type: 'usage.add'; counts: UsageCounts; env?: UsageEnv }
  /** The chat catalogue for one locale, kept out of the page script. */
  | { type: 'i18n.chat'; locale: string }
  /** Content scripts cannot read storage (restrictStorageAccess): the hint counter goes through the worker. */
  | { type: 'hint.get' }
  | { type: 'hint.set'; value: number | boolean }
  /** On-device language classification in the service worker (public/lid/st3all-lin.bin). */
  | { type: 'lid.detect'; text: string }
  | { type: 'ping' };

export type RuntimeResponse =
  | { type: 'translate.result'; payload: TranslationOutcome }
  | { type: 'settings'; payload: Settings }
  | { type: 'stats'; payload: UsageStats }
  | { type: 'cache.stats'; payload: CacheStats }
  | { type: 'providers'; payload: ProviderStatus[] }
  | { type: 'deepl.usage'; payload: { configured: boolean; count: number; limit: number } }
  | { type: 'update.info'; payload: UpdateStatus }
  | { type: 'debug.decisions'; payload: Decision[] }
  | { type: 'i18n.chat'; payload?: Record<string, string> }
  | { type: 'hint'; value?: number | boolean }
  | { type: 'lid.result'; payload?: LidPrediction }
  | { type: 'ack' }
  | { type: 'error'; payload: { message: string } };

export function send(msg: RuntimeMessage): Promise<RuntimeResponse> {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(msg, (res: RuntimeResponse | undefined) => {
      const err = chrome.runtime.lastError;
      if (err) {
        reject(new Error(err.message));
        return;
      }
      if (!res) {
        reject(new Error('No response'));
        return;
      }
      resolve(res);
    });
  });
}

type HandlerResult = RuntimeResponse | void;

export function onMessage(
  handler: (
    msg: RuntimeMessage,
    sender: chrome.runtime.MessageSender,
  ) => Promise<HandlerResult> | HandlerResult,
): void {
  chrome.runtime.onMessage.addListener((msg: RuntimeMessage, sender, sendResponse) => {
    const result = handler(msg, sender);
    if (result instanceof Promise) {
      result
        .then((r) => {
          if (r) sendResponse(r);
        })
        .catch((err: unknown) =>
          sendResponse({
            type: 'error',
            payload: { message: err instanceof Error ? err.message : String(err) },
          } satisfies RuntimeResponse),
        );
      return true;
    }
    if (result) sendResponse(result);
    return false;
  });
}
