import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { defaultSettings } from '~/shared/settings';
import { FilterSection } from './FilterSection';

/** A list changed elsewhere (another device or tab) while the cursor is in its field here. */
let host: HTMLDivElement;
let saved: string[][];
const wait = (ms = 20): Promise<void> => new Promise((r) => setTimeout(r, ms));
const show = async (blacklistUsers: string[]): Promise<void> => {
  render(<FilterSection settings={{ ...defaultSettings(), blacklistUsers }} onPatch={(p) => p.blacklistUsers && saved.push(p.blacklistUsers)} />, host);
  await wait();
};
const field = (): HTMLTextAreaElement => host.querySelector<HTMLTextAreaElement>('#blocked-users-under-test')!;
const on = async (type: string, value?: string): Promise<void> => {
  if (value !== undefined) field().value = value;
  field().dispatchEvent(new Event(type, { bubbles: true }));
  await wait();
};

beforeEach(async () => {
  vi.useRealTimers();
  saved = [];
  host = document.createElement('div');
  document.body.append(host);
  await show(['first_one']);
  [...host.querySelectorAll('textarea')].find((a) => a.value === 'first_one')!.id = 'blocked-users-under-test';
});
afterEach(() => {
  render(null, host);
  host.remove();
});

it('shows it when nothing was typed, and leaving the field writes nothing', async () => {
  await on('focus');
  await show(['first_one', 'from_elsewhere']);
  expect(field().value).toBe('first_one\nfrom_elsewhere');
  await on('blur');
  expect(saved).toEqual([]);
});

it('keeps what is being typed, line break included, once it is saved', async () => {
  await on('focus');
  await on('input', 'first_one\nsecond\n');
  await wait(650);
  expect(saved).toEqual([['first_one', 'second']]);
  await show(['first_one', 'second']);
  expect(field().value).toBe('first_one\nsecond\n');
  // Saved, so a change from elsewhere shows again: typing on starts from it.
  await show(['first_one', 'second', 'from_elsewhere']);
  expect(field().value).toBe('first_one\nsecond\nfrom_elsewhere');
  await on('blur');
  expect(saved).toHaveLength(1);
});

it('never replaces a text not saved yet, and saves it on leaving', async () => {
  await on('focus');
  await on('input', 'first_one\nmine');
  await show(['first_one', 'from_elsewhere']);
  expect(field().value).toBe('first_one\nmine');
  await on('blur');
  expect(saved).toEqual([['first_one', 'mine']]);
});

it('back in the field with nothing typed, a change from elsewhere shows and stays', async () => {
  await on('focus');
  await on('input', 'first_one\nmine');
  await on('blur');
  await show(['first_one', 'mine']);
  await on('focus');
  await show(['first_one', 'mine', 'from_elsewhere']);
  expect(field().value).toBe('first_one\nmine\nfrom_elsewhere');
  await on('blur');
  expect(saved).toEqual([['first_one', 'mine']]);
});

it.each([false, true])('after a refused save, a change from elsewhere is not written over (left and came back: %s)', async (left) => {
  await on('focus');
  await on('input', 'first_one\nmine');
  await wait(650);
  if (left) {
    await on('blur');
    await on('focus');
  }
  const sent = saved.length;
  expect(sent).toBeGreaterThan(0);
  await show(['first_one', 'from_elsewhere']);
  expect(field().value).toBe('first_one\nfrom_elsewhere');
  await on('blur');
  expect(saved).toHaveLength(sent);
});

it('after a refused save, leaving the field tries again, and typing on is kept', async () => {
  await on('focus');
  await on('input', 'first_one\nmine');
  await wait(650);
  await on('input', 'first_one\nmine\nmore');
  await show(['first_one', 'from_elsewhere']);
  expect(field().value).toBe('first_one\nmine\nmore');
  await wait(650);
  await on('blur');
  expect(saved).toEqual([['first_one', 'mine'], ['first_one', 'mine', 'more'], ['first_one', 'mine', 'more']]);
});

it('an earlier save answered late never takes back what was typed after it', async () => {
  await on('focus');
  await on('input', 'first_one\na');
  await wait(650);
  await on('input', 'first_one\na\nb');
  await wait(650);
  expect(saved).toHaveLength(2);
  await show(['first_one', 'a']);
  expect(field().value).toBe('first_one\na\nb');
  await on('blur');
  expect(saved.at(-1)).toEqual(['first_one', 'a', 'b']);
});

it('saves the last word at once when the page closes before the typing pause is over', async () => {
  await on('focus');
  await on('input', 'first_one\nmine');
  expect(saved).toEqual([]);
  window.dispatchEvent(new Event('pagehide'));
  expect(saved).toEqual([['first_one', 'mine']]);
  // Sent once: neither the pending timer nor a second event sends it again.
  window.dispatchEvent(new Event('pagehide'));
  await wait(650);
  expect(saved).toHaveLength(1);
});

it('writes nothing when the page closes on a list nobody typed in', async () => {
  await on('focus');
  window.dispatchEvent(new Event('pagehide'));
  expect(saved).toEqual([]);
});
