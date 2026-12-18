import { decodeModelBytes, lidPredict, type LidModel, type LidPrediction } from '~/shared/lid/model';
import { rootLogger } from '~/shared/logger';

const log = rootLogger.child('lid');
const MODEL_PATH = 'lid/st3all-lin.bin';

let modelPromise: Promise<LidModel | undefined> | undefined;

function loadModel(): Promise<LidModel | undefined> {
  modelPromise ??= (async () => {
    try {
      const url = chrome.runtime.getURL(MODEL_PATH);
      const res = await fetch(url);
      if (!res.ok) {
        log.warn('failed to fetch LID weights', res.status);
        return undefined;
      }
      const bytes = new Uint8Array(await res.arrayBuffer());
      const decoded = decodeModelBytes(bytes);
      if (!decoded) log.warn('LID weights failed integrity check');
      return decoded;
    } catch (err: unknown) {
      log.warn('LID load failed', err);
      return undefined;
    }
  })();
  return modelPromise;
}

/** Run on-device language identification in the service worker; fails open to undefined. */
export async function classifyLine(text: string): Promise<LidPrediction | undefined> {
  const m = await loadModel();
  return lidPredict(text, m);
}

/** Reset cached promise (tests only). */
export function resetLidCache(): void {
  modelPromise = undefined;
}
