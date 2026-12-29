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
