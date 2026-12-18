/**
 * The compose hint's counter, kept between page loads.
 *
 * It lives here, in storage the worker alone can reach. Content scripts are denied
 * storage.local (see restrictStorageAccess), and the value is checked on the way in
 * because the sender is the least trusted context the extension has.
 */

const HINT_KEY = 'kt.composeInsertHintDone';

export async function getHint(): Promise<number | boolean | undefined> {
  const v = (await chrome.storage.local.get(HINT_KEY))[HINT_KEY] as unknown;
  return v === true || (typeof v === 'number' && Number.isInteger(v)) ? v : undefined;
}

export async function setHint(value: unknown): Promise<boolean> {
  if (!(value === true || (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 99))) return false;
  await chrome.storage.local.set({ [HINT_KEY]: value });
  return true;
}
