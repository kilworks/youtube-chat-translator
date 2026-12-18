import { afterEach, describe, expect, it, vi } from 'vitest';
import { findComposerRow, mountLangChip, unmountLangChip } from './langChip';
import { findComposer } from './selectors';
import { youtubeChat, messageRow } from './youtubeFixtures';
import { mountFloatingBar, unmountFloatingBar } from './injector';
import { defaultSettings } from '~/shared/settings';

/** Signed in (box measured 2026-12-18): the chip goes at the head of the message box row. */
describe('language chip anchoring on YouTube', () => {
  afterEach(() => {
    unmountLangChip();
    document.body.innerHTML = '';
  });

  it('takes the row of the message box', () => {
    document.body.innerHTML = youtubeChat(messageRow('hola'), { composer: true });
    const row = findComposerRow(findComposer()!);
    expect(row.id).toBe('top');
    expect(row.parentElement?.closest('yt-live-chat-message-input-renderer')).not.toBeNull();
  });

  it('mounts the chip at the head of that bar, outside the message box', () => {
    document.body.innerHTML = youtubeChat(messageRow('hola'), { composer: true });
    mountLangChip(findComposer()!, { mode: 'pinned', code: 'ja', favorites: ['ja'] }, { onPick: () => undefined, onAuto: () => undefined });
    const host = document.querySelector('.kt-chip-host')!;
    expect(host.parentElement?.id).toBe('top');
    expect(host.parentElement?.firstElementChild).toBe(host);
  });
});

/**
 * Without an account there is nothing to write in, so the chip, which sets the language you
 * WRITE in, has no place. What a visitor changes is the language they READ, and that control
 * lives on the bar at the head of the chat, account or not.
 */
describe('changing the reading language without an account', () => {
  afterEach(() => {
    unmountFloatingBar();
    document.body.innerHTML = '';
  });

  it('opens the language list from the one bar of the chat and reports the pick', () => {
    document.body.innerHTML = youtubeChat(messageRow('hola'));
    const panel = document.querySelector('yt-live-chat-renderer')!;
    const onTargetLang = vi.fn();
    const handlers = { onToggle: vi.fn(), onTargetLang, onOpenOptions: vi.fn(), onEnableLocal: vi.fn(), onUsageAnswer: vi.fn() };
    mountFloatingBar(panel, defaultSettings(), handlers);
    mountFloatingBar(panel, defaultSettings(), handlers);

    expect(document.querySelectorAll('#kt-floating-bar')).toHaveLength(1);
    expect(document.querySelector('#kt-floating-bar')?.parentElement).toBe(panel);
    document.querySelector<HTMLButtonElement>('.kt-float-lang')!.click();
    const japanese = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent?.includes('日本語'))!;
    japanese.click();
    expect(onTargetLang).toHaveBeenCalledWith('ja');
  });
});
