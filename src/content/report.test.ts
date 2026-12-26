import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings } from '~/shared/settings';
import { DISCORD_REPORT_URL } from '~/shared/constants';
import { incrementFloatingCount, inject, mountFloatingBar, unmountFloatingBar } from './injector';

const result = { messageId: '1', translatedText: 'hello', detectedLang: 'pl', provider: 'google', cached: false } as const;
const settings = { ...defaultSettings(), targetLang: 'fr' };
const box = () => document.querySelector<HTMLDialogElement>('#kt-report');

function line(original?: string): HTMLElement {
  document.body.innerHTML = '<div id="row"></div>';
  const row = document.querySelector<HTMLElement>('#row')!;
  inject(row, result, settings, () => undefined, original);
  return row;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  unmountFloatingBar();
  document.body.innerHTML = '';
});

describe('reporting one translated line', () => {
  it('offers the flag only when the original is known', () => {
    expect(line().querySelector('.kt-report')).toBeNull();
    expect(line('hej').querySelector('.kt-report')).not.toBeNull();
  });

  it('shows the exact text, follows the choices, and copies that text', async () => {
    const written: string[] = [];
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: (t: string) => (written.push(t), Promise.resolve()) } });
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    line('hej @kto').querySelector<HTMLElement>('.kt-report')!.click();
    // The click on the flag must not run the click-to-copy of the line under it.
    expect(written).toEqual([]);
    const text = box()!.querySelector('textarea')!;
    expect(text.value).toContain('Original line: hej @user\nIts language: Polish (pl)\nRead in: French (fr)');
    const slang = box()!.querySelectorAll<HTMLInputElement>('input[type=radio]')[1]!;
    slang.checked = true;
    slang.dispatchEvent(new Event('change'));
    const better = box()!.querySelector<HTMLInputElement>('input[type=text]')!;
    better.value = 'hi';
    better.dispatchEvent(new Event('input'));
    expect(text.value).toContain('What it should say: hi\nProblem: Slang');
    const shown = text.value;
    box()!.querySelector<HTMLButtonElement>('button')!.click();
    await vi.waitFor(() => expect(open).toHaveBeenCalledWith(DISCORD_REPORT_URL, '_blank', 'noopener'));
    expect(written).toEqual([shown]);
    expect(box()).toBeNull();
  });

  it('stays open and opens nothing when the browser refuses the copy', async () => {
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: () => Promise.reject(new Error('denied')) } });
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    line('hej').querySelector<HTMLElement>('.kt-report')!.click();
    box()!.querySelector<HTMLButtonElement>('button')!.click();
    await vi.waitFor(() => expect(box()!.querySelector('p')!.textContent).toContain('refused'));
    expect(open).not.toHaveBeenCalled();
  });
});

describe('the one invitation to report', () => {
  const mount = (patch: object, onHelpAsked = vi.fn()) => {
    document.body.innerHTML = '<div id="channel-chatroom"><div data-index="0"></div><div id="hote"></div></div>';
    const h = { onToggle: vi.fn(), onTargetLang: vi.fn(), onOpenOptions: vi.fn(), onEnableLocal: vi.fn(), onUsageAnswer: vi.fn(), onHelpAsked };
    mountFloatingBar(document.querySelector('#hote')!, { ...settings, enabled: true, ...patch }, h);
    return onHelpAsked;
  };
  const read = (n: number) => {
    for (let i = 0; i < n; i++) incrementFloatingCount();
  };
  const ask = () => document.querySelector('#kt-help-ask');

  it('comes after 200 lines and is recorded as soon as it shows, answered or not', () => {
    const shown = mount({ usageStatsAsked: true });
    read(199);
    expect(ask()).toBeNull();
    read(1);
    expect(ask()).not.toBeNull();
    expect(shown).toHaveBeenCalledTimes(1);
    ask()!.querySelectorAll('button')[1]!.click();
    read(300);
    expect(ask()).toBeNull();
    expect(shown).toHaveBeenCalledTimes(1);
  });

  it('never comes twice, nor on the page that asks about the stats', () => {
    mount({ usageStatsAsked: true, helpAsked: true });
    read(250);
    expect(ask()).toBeNull();
    unmountFloatingBar();
    mount({ usageStatsAsked: false });
    read(250);
    expect(ask()).toBeNull();
  });
});
