import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Headless the pipeline: stub the DOM/runtime side-effecting modules so we can drive
// the message path and assert on what gets dispatched to the service worker.
const { sendMock, memSet } = vi.hoisted(() => ({ sendMock: vi.fn(), memSet: vi.fn() }));
vi.mock('~/shared/messages', () => ({ send: sendMock }));
vi.mock('./injector', () => ({
  inject: vi.fn(),
  incrementFloatingCount: vi.fn(),
  armHoverTranslate: vi.fn(),
  markSkipped: vi.fn(),
  removeAllArtifacts: vi.fn(),
  showError: vi.fn(),
  showLoading: vi.fn(),
  showThrottleIndicator: vi.fn(),
  showLangBlocked: vi.fn(),
  showToast: vi.fn(),
  updateActiveProvider: vi.fn(),
}));
vi.mock('./localEngine', () => ({
  localEngine: { present: () => false, noteSeen: vi.fn(), isReady: () => false, translate: vi.fn() },
}));
vi.mock('./memcache', () => ({ memCache: { get: () => undefined, set: memSet } }));

import { TranslationPipeline } from './pipeline';
import { setSyncLidPredictor } from './langDetect';
import { armHoverTranslate, inject, markSkipped, removeAllArtifacts, showError, showLoading, showThrottleIndicator } from './injector';
import { defaultSettings } from '~/shared/settings';

/** onDomMessage does not await the translate path, so let it settle before asserting. */
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

// The option has promised an on-device fallback since it shipped, and a cloud that
// failed showed an error whatever model was ready. It is the default now.
describe('TranslationPipeline, cloud first', () => {
  const LINE = 'jestem tutaj dzisiaj';
  const domMsg = () => {
    const rowElement = document.createElement('div');
    rowElement.className = 'chat-line__message';
    const injectionTarget = document.createElement('span');
    injectionTarget.className = 'font-normal';
    injectionTarget.setAttribute('data-a-target', 'chat-message-text');
    injectionTarget.textContent = LINE;
    rowElement.appendChild(injectionTarget);
    document.body.appendChild(rowElement);
    return { rowElement, injectionTarget, id: 'c1', text: LINE, channel: 'chan', username: 'user', isBot: false };
  };
  const reader = (settings: Partial<ReturnType<typeof defaultSettings>> = {}) =>
    new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false, ...settings });
  const failure = (code: string) => ({ type: 'translate.result', payload: { ok: false, error: { code, message: code } } });
  const success = { type: 'translate.result', payload: { ok: true, result: { translatedText: 'je suis ici', detectedLang: 'pl', provider: 'google', cached: false } } };
  const onDevice = vi.fn(async () => 'je suis ici sur appareil');
  const shown = () => vi.mocked(inject).mock.calls.map((c) => (c[1] as { provider: string }).provider);

  beforeEach(async () => {
    const { localEngine } = await import('./localEngine');
    onDevice.mockClear();
    Object.assign(localEngine, { present: () => true, isReady: () => true, translate: onDevice });
    sendMock.mockReset();
    vi.mocked(inject).mockClear();
    vi.mocked(showError).mockClear();
  });

  it('is the default, and asks the cloud before the model', async () => {
    expect(defaultSettings().engineMode).toBe('cloud-first');
    sendMock.mockResolvedValue(success);
    await reader().onDomMessage(domMsg());
    await flush();
    expect(onDevice).not.toHaveBeenCalled();
    expect(shown()).toEqual(['google']);
  });

  // Seen on a real live: a line asked in Japanese came back after the switch to Arabic, showed
  // in Japanese, and was cached as the Arabic answer, so the re-run drew it in Japanese again.
  it('drops an answer that comes back after the reading language changed', async () => {
    memSet.mockClear();
    let answer!: (v: unknown) => void;
    sendMock.mockReturnValue(new Promise((r) => (answer = r)));
    const p = reader({ localEnabled: false });
    await p.onDomMessage(domMsg());
    await flush();
    p.updateSettings({ ...defaultSettings(), enabled: true, targetLang: 'ar', pauseWhenHidden: false });
    answer(success);
    await flush();
    expect(inject).not.toHaveBeenCalled();
    expect(memSet).not.toHaveBeenCalled();
  });

  it('puts no waiting mark and no error on a row re-run in another language', async () => {
    vi.useFakeTimers();
    try {
      vi.mocked(showLoading).mockClear();
      let answer!: (v: unknown) => void;
      sendMock.mockReturnValue(new Promise((r) => (answer = r)));
      const p = reader({ localEnabled: false });
      await p.onDomMessage(domMsg());
      await vi.advanceTimersByTimeAsync(0);
      expect(sendMock).toHaveBeenCalled();
      p.updateSettings({ ...defaultSettings(), enabled: true, targetLang: 'ar', pauseWhenHidden: false });
      await vi.advanceTimersByTimeAsync(2_000);
      expect(showLoading).not.toHaveBeenCalled();
      answer(failure('timeout'));
      await vi.advanceTimersByTimeAsync(0);
      expect(showError).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('takes its own waiting mark off a row nothing re-ran', async () => {
    let answer!: (v: unknown) => void;
    sendMock.mockReturnValue(new Promise((r) => (answer = r)));
    const p = reader({ localEnabled: false });
    const { rowElement, ...rest } = domMsg();
    const msg = { ...rest, rowElement, injectionTarget: rowElement };
    await p.onDomMessage(msg);
    await flush();
    msg.injectionTarget.insertAdjacentHTML('beforeend', '<span class="kt-loading"> …</span>');
    p.updateSettings({ ...defaultSettings(), enabled: false, targetLang: 'ar', pauseWhenHidden: false });
    answer(success);
    await flush();
    expect(msg.injectionTarget.querySelector('.kt-loading')).toBeNull();
  });

  it('leaves the waiting mark of the new request when the old answer lands', async () => {
    const answers: ((v: unknown) => void)[] = [];
    sendMock.mockImplementation(() => new Promise((r) => answers.push(r)));
    const p = reader({ localEnabled: false });
    const { rowElement, ...rest } = domMsg();
    const msg = { ...rest, rowElement, injectionTarget: rowElement };
    await p.onDomMessage(msg);
    await flush();
    p.updateSettings({ ...defaultSettings(), enabled: true, targetLang: 'ar', pauseWhenHidden: false });
    await p.onDomMessage({ ...msg });
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    rowElement.insertAdjacentHTML('beforeend', '<span class="kt-loading"> …</span>');
    answers[0]!(success);
    await flush();
    expect(rowElement.querySelector('.kt-loading')).not.toBeNull();
  });

  // Four paths look at the reading language before they wait, then draw an error or wipe the row.
  it('leaves the row alone when a pressed retry fails after the reading language changed', async () => {
    const { localEngine } = await import('./localEngine');
    Object.assign(localEngine, { isReady: () => false });
    const answers: ((v: unknown) => void)[] = [];
    sendMock.mockImplementation(() => new Promise((r) => answers.push(r)));
    const p = reader();
    await p.onDomMessage(domMsg());
    await vi.waitFor(() => expect(answers).toHaveLength(1));
    answers[0]!(failure('no_provider'));
    await flush();
    vi.mocked(showError).mock.calls[0]![2]!();
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    p.updateSettings({ ...defaultSettings(), enabled: true, targetLang: 'ar', pauseWhenHidden: false });
    answers[1]!(failure('no_provider'));
    await flush();
    expect(showError).toHaveBeenCalledTimes(1);
  });

  it('leaves the row alone when the second attempt fails after the reading language changed', async () => {
    const answers: ((v: unknown) => void)[] = [];
    sendMock.mockImplementation(() => new Promise((r) => answers.push(r)));
    const p = reader({ localEnabled: false });
    const msg = domMsg();
    msg.injectionTarget.textContent = 'muuuuy biennnn';
    await p.onDomMessage({ ...msg, text: 'muuuuy biennnn' });
    await vi.waitFor(() => expect(answers).toHaveLength(1));
    answers[0]!({ type: 'translate.result', payload: { ok: true, result: { translatedText: 'muuuuy biennnn', detectedLang: 'es', provider: 'google', cached: false } } });
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    vi.mocked(removeAllArtifacts).mockClear();
    vi.mocked(markSkipped).mockClear();
    p.updateSettings({ ...defaultSettings(), enabled: true, targetLang: 'ar', pauseWhenHidden: false });
    answers[1]!(failure('no_provider'));
    await flush();
    expect(removeAllArtifacts).not.toHaveBeenCalled();
    expect(markSkipped).not.toHaveBeenCalled();
  });

  it('draws no error when the language changes while the model is answering', async () => {
    let give!: (v: string) => void;
    onDevice.mockImplementationOnce(() => new Promise<string>((_, no) => (give = () => no(new Error('gone')))));
    sendMock.mockResolvedValue(failure('no_provider'));
    const p = reader();
    await p.onDomMessage(domMsg());
    await vi.waitFor(() => expect(onDevice).toHaveBeenCalled());
    p.updateSettings({ ...defaultSettings(), enabled: true, targetLang: 'ar', pauseWhenHidden: false });
    give('');
    await flush();
    expect(showError).not.toHaveBeenCalled();
  });

  it('drops the second answer of a line moved to another row, too', async () => {
    memSet.mockClear();
    const stretched = 'muuuuy biennnn';
    const answers: ((v: unknown) => void)[] = [];
    sendMock.mockImplementation(() => new Promise((r) => answers.push(r)));
    const p = reader({ localEnabled: false });
    const gone = domMsg();
    gone.injectionTarget.textContent = stretched;
    const now = domMsg();
    now.injectionTarget.textContent = stretched;
    vi.spyOn(p as unknown as { findRowWithText: () => unknown }, 'findRowWithText').mockReturnValue({ row: now.rowElement, target: now.injectionTarget });
    await p.onDomMessage({ ...gone, text: stretched });
    await flush();
    gone.rowElement.remove();
    const back = (translatedText: string) => ({ type: 'translate.result', payload: { ok: true, result: { translatedText, detectedLang: 'es', provider: 'google', cached: false } } });
    answers[0]!(back(stretched));
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    p.updateSettings({ ...defaultSettings(), enabled: true, targetLang: 'ar', pauseWhenHidden: false });
    answers[1]!(back('très bien'));
    await flush();
    expect(inject).not.toHaveBeenCalled();
    expect(memSet).not.toHaveBeenCalled();
  });

  // The language changed while translation was paused: the armed rows are not re-run.
  it('translates a line armed for hover into the language read when it is hovered', async () => {
    sendMock.mockResolvedValue(success);
    const p = reader({ localEnabled: false, displayStyle: 'hover' });
    await p.onDomMessage(domMsg());
    p.updateSettings({ ...defaultSettings(), enabled: true, targetLang: 'ar', pauseWhenHidden: false, displayStyle: 'hover' });
    vi.mocked(armHoverTranslate).mock.calls.at(-1)![1]();
    await flush();
    expect(sendMock.mock.calls[0]![0].payload.targetLang).toBe('ar');
    expect(shown()).toEqual(['google']);
  });

  // The options name what still goes online in this mode: a line only hovered is not in the list.
  it('asks no service for a line armed for hover once the chat stays on the device', async () => {
    const p = reader({ displayStyle: 'hover' });
    await p.onDomMessage(domMsg());
    p.updateSettings({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false, displayStyle: 'hover', engineMode: 'local-only', localEnabled: true });
    vi.mocked(armHoverTranslate).mock.calls.at(-1)![1]();
    await flush();
    expect(sendMock.mock.calls.filter((c) => c[0]?.type === 'translate')).toEqual([]);
    expect(shown()).toEqual(['local']);
  });

  it('falls back to a ready model when the cloud fails', async () => {
    sendMock.mockResolvedValue(failure('no_provider'));
    await reader().onDomMessage(domMsg());
    await flush();
    expect(shown()).toEqual(['local']);
    expect(showError).not.toHaveBeenCalled();
  });

  it('still shows the error when no model is ready', async () => {
    const { localEngine } = await import('./localEngine');
    Object.assign(localEngine, { isReady: () => false });
    sendMock.mockResolvedValue(failure('no_provider'));
    await reader().onDomMessage(domMsg());
    await flush();
    expect(inject).not.toHaveBeenCalled();
    expect(showError).toHaveBeenCalled();
  });

  it('shows readable text on the line, never the machine code', async () => {
    const { localEngine } = await import('./localEngine');
    Object.assign(localEngine, { isReady: () => false });
    sendMock.mockResolvedValue(failure('rate_limit'));
    await reader().onDomMessage(domMsg());
    await flush();
    expect(vi.mocked(showError).mock.calls[0]?.[1]).toBe('Translation failed');
  });

  // The reasons were built at import, before the catalogue arrived (side note of the perf audit).
  it('speaks the catalogue for a drop reason installed after the import', async () => {
    const { setChatTable } = await import('./msg');
    setChatTable({ dropUserBlocked: 'BLOCKED-JA' });
    try {
      await reader({ blacklistUsers: ['user'] }).onDomMessage(domMsg());
      await flush();
      expect(vi.mocked(markSkipped).mock.calls.at(-1)?.[1]).toBe('BLOCKED-JA');
    } finally {
      setChatTable(undefined);
    }
  });

  // R-07: the six drop reasons were looked up for every line, dropped or not.
  it('looks the drop reasons up only for a line that was dropped', async () => {
    const { setChatTable } = await import('./msg');
    let reads = 0;
    setChatTable(new Proxy({}, { get: (_t, k) => (k === 'dropBot' ? (reads++, 'x') : undefined) }) as Record<string, string>);
    try {
      sendMock.mockResolvedValue(success);
      await reader().onDomMessage(domMsg());
      await flush();
      expect(reads).toBe(0);
    } finally {
      setChatTable(undefined);
    }
  });

  // With every provider cooling down the worker refuses at once. A red marker on each
  // line in that window is never re-run; a bare line is, by the next sweep.
  it('leaves a line bare when every provider is cooling down, so a later sweep can retry it', async () => {
    const { localEngine } = await import('./localEngine');
    Object.assign(localEngine, { isReady: () => false });
    sendMock.mockResolvedValue(failure('saturated'));
    await reader().onDomMessage(domMsg());
    await flush();
    expect(showError).not.toHaveBeenCalled();
    expect(vi.mocked(removeAllArtifacts)).toHaveBeenCalled();
    expect(sendMock.mock.calls.filter((c) => c[0]?.type === 'translate')).toHaveLength(1);
  });

  it('leaves the channel budget alone, it is not a failure of the engine', async () => {
    sendMock.mockResolvedValue(failure('channel_budget'));
    await reader().onDomMessage(domMsg());
    await flush();
    expect(onDevice).not.toHaveBeenCalled();
  });

  it('stays off the model when the reader turned it off', async () => {
    sendMock.mockResolvedValue(failure('no_provider'));
    await reader({ localEnabled: false }).onDomMessage(domMsg());
    await flush();
    expect(onDevice).not.toHaveBeenCalled();
  });
});

describe('TranslationPipeline, waiting on the worker', () => {
  const line = (n: number) => {
    const rowElement = document.createElement('div');
    rowElement.className = 'chat-line__message';
    const injectionTarget = document.createElement('span');
    injectionTarget.className = 'font-normal';
    injectionTarget.setAttribute('data-a-target', 'chat-message-text');
    injectionTarget.textContent = `jestem tutaj dzisiaj numer ${n}`;
    rowElement.appendChild(injectionTarget);
    document.body.appendChild(rowElement);
    return { rowElement, injectionTarget, id: `w${n}`, text: injectionTarget.textContent, channel: 'chan', username: `u${n}`, isBot: false };
  };
  const reader = () =>
    new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false, localEnabled: false });
  const success = { type: 'translate.result', payload: { ok: true, result: { translatedText: 'je suis ici', detectedLang: 'pl', provider: 'google', cached: false } } };

  beforeEach(() => {
    vi.useFakeTimers();
    sendMock.mockReset();
    vi.mocked(inject).mockClear();
    vi.mocked(showError).mockClear();
    vi.mocked(showThrottleIndicator).mockClear();
    vi.mocked(showLoading).mockClear();
  });
  afterEach(() => vi.useRealTimers());

  // "…" went on every line sent and came off when the answer did. A refusal
  // answers in milliseconds, so on a chat over its budget most lines flashed it
  // for nothing, and each flash cost the page two layouts.
  it('shows no placeholder on a line the worker answers at once', async () => {
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: false, error: { code: 'channel_budget', message: 'x' } } });
    await reader().onDomMessage(line(200));
    await vi.advanceTimersByTimeAsync(1_000);
    sendMock.mockResolvedValue(success);
    await reader().onDomMessage(line(201));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(inject).toHaveBeenCalledTimes(1);
    expect(showLoading).not.toHaveBeenCalled();
  });

  // The delay opened a window the immediate "…" never had: Kick reuses a row
  // for the next message, and a timer left from the old one marked the new
  // one as waiting, where nothing would ever take it off.
  it('puts no placeholder on a row recycled for another message meanwhile', async () => {
    sendMock.mockReturnValue(new Promise(() => undefined));
    const m = line(203);
    await reader().onDomMessage(m);
    m.injectionTarget.textContent = 'otra persona escribe otra cosa';
    await vi.advanceTimersByTimeAsync(1_100);
    expect(showLoading).not.toHaveBeenCalled();
  });

  // The success path looked for the message elsewhere; the failure paths wrote on
  // whatever the row held by then, up to 20 s later: a red error with the other
  // line's retry on it, or its translation wiped.
  for (const [code, name] of [['no_provider', 'a failure'], ['channel_budget', 'a budget refusal'], ['saturated', 'a cooldown']] as const) {
    it(`leaves a row recycled for another message alone when ${name} comes back`, async () => {
      vi.mocked(removeAllArtifacts).mockClear();
      let answer: (v: unknown) => void = () => undefined;
      sendMock.mockReturnValue(new Promise((resolve) => (answer = resolve)));
      const m = line(205);
      await reader().onDomMessage(m);
      m.injectionTarget.textContent = 'otra persona escribe otra cosa';
      m.injectionTarget.insertAdjacentHTML('beforeend', '<span class="kt-loading"></span><div class="kt-translation"></div>');
      answer({ type: 'translate.result', payload: { ok: false, error: { code, message: 'x' } } });
      await vi.advanceTimersByTimeAsync(10);
      expect(sendMock).toHaveBeenCalled();
      expect(showError).not.toHaveBeenCalled();
      expect(removeAllArtifacts).not.toHaveBeenCalled();
      expect(m.injectionTarget.querySelector('.kt-loading'), 'the "…" of the failed line').toBeNull();
      expect(m.injectionTarget.querySelector('.kt-translation')).not.toBeNull();
    });
  }

  it('leaves the waiting mark of the message that took the row when the old one fails', async () => {
    const answers: ((v: unknown) => void)[] = [];
    sendMock.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
    const p = reader();
    const m = line(206);
    await p.onDomMessage(m);
    await vi.advanceTimersByTimeAsync(10);
    m.injectionTarget.textContent = 'otra persona escribe otra cosa';
    await p.onDomMessage({ ...m, id: 'w206b', text: m.injectionTarget.textContent });
    await vi.advanceTimersByTimeAsync(10);
    expect(answers).toHaveLength(2);
    m.injectionTarget.insertAdjacentHTML('beforeend', '<span class="kt-loading"></span>');
    answers[0]!({ type: 'translate.result', payload: { ok: false, error: { code: 'no_provider', message: 'x' } } });
    await vi.advanceTimersByTimeAsync(10);
    expect(m.injectionTarget.querySelector('.kt-loading')).not.toBeNull();
  });

  it('takes the old waiting mark off a row whose new message only waits to be hovered', async () => {
    const p = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false, displayStyle: 'hover' });
    const m = line(207);
    m.injectionTarget.insertAdjacentHTML('beforeend', '<span class="kt-loading"></span>');
    await p.onDomMessage(m);
    expect(m.injectionTarget.querySelector('.kt-loading')).toBeNull();
  });

  it('shows the placeholder once an answer is slow to come', async () => {
    let answer: (v: unknown) => void = () => undefined;
    sendMock.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await reader().onDomMessage(line(202));
    await vi.advanceTimersByTimeAsync(900);
    expect(showLoading).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(showLoading).toHaveBeenCalledTimes(1);
    answer(success);
    await vi.advanceTimersByTimeAsync(10);
    expect(inject).toHaveBeenCalledTimes(1);
  });

  it('tells a reader who hovered the line sooner', async () => {
    sendMock.mockReturnValue(new Promise(() => undefined));
    const hover = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false, displayStyle: 'hover' });
    await hover.onDomMessage(line(204));
    vi.mocked(armHoverTranslate).mock.calls.at(-1)![1]();
    await vi.advanceTimersByTimeAsync(300);
    expect(showLoading).toHaveBeenCalledTimes(1);
  });

  // `send` had no deadline: a worker that never answered kept the row on "…"
  // and the message alive for as long as the page lived.
  it('gives up on an answer that never comes and offers the retry', async () => {
    sendMock.mockReturnValue(new Promise(() => undefined));
    await reader().onDomMessage(line(1));
    await vi.advanceTimersByTimeAsync(25_000);
    expect(showError).toHaveBeenCalledTimes(1);
    expect(vi.mocked(showError).mock.calls[0]?.[2]).toBeTypeOf('function');
    expect(inject).not.toHaveBeenCalled();
  });

  it('drops an answer that arrives after the deadline, never writing the line twice', async () => {
    let answer: (v: unknown) => void = () => undefined;
    sendMock.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await reader().onDomMessage(line(2));
    await vi.advanceTimersByTimeAsync(25_000);
    answer(success);
    await vi.advanceTimersByTimeAsync(10);
    expect(showError).toHaveBeenCalledTimes(1);
    expect(inject).not.toHaveBeenCalled();
  });

  // Each refusal armed its own 5 s timer, so at twice the budget hundreds ran a
  // minute and the hourglass was taken off and put back while refusals went on.
  it('keeps one hourglass timer and hides it 5 s after the last refusal', async () => {
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: false, error: { code: 'channel_budget', message: 'x' } } });
    const p = reader();
    // The pipeline's own minute interval (userDedup) is already there.
    const base = vi.getTimerCount();
    for (let n = 0; n < 10; n++) {
      await p.onDomMessage(line(100 + n));
      await vi.advanceTimersByTimeAsync(400);
    }
    const hidden = () => vi.mocked(showThrottleIndicator).mock.calls.filter((c) => c[0] === false).length;
    expect(hidden()).toBe(0);
    expect(vi.getTimerCount()).toBe(base + 1);
    // The last refusal came 400 ms ago: 4.6 s more is 5 s after it.
    await vi.advanceTimersByTimeAsync(4_500);
    expect(hidden()).toBe(0);
    await vi.advanceTimersByTimeAsync(200);
    expect(hidden()).toBe(1);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(hidden()).toBe(1);
  });

  // Seen on a live chat: 11 lines still on screen when a service answered again, and none translated after,
  // because the chat kept scrolling and only a scroll pause handed them back.
  describe('lines left without translation while no service answered', () => {
    const refusal = (code: string) => ({ type: 'translate.result', payload: { ok: false, error: { code, message: code } } });
    const asked = () => sendMock.mock.calls.map(([m]) => (m as { payload: { text: string } }).payload.text);

    it('asks each one still on screen again, once and one at a time, when a service answers', async () => {
      const p = reader();
      const lines = [1, 2, 3, 4].map((n) => line(300 + n));
      // A line refused before any request, and one whose request failed on every service.
      sendMock.mockResolvedValueOnce(refusal('network')).mockResolvedValue(refusal('saturated'));
      for (const l of lines) await p.onDomMessage(l);
      await vi.advanceTimersByTimeAsync(30_000);
      expect(sendMock).toHaveBeenCalledTimes(4);
      lines[2]!.rowElement.remove();
      sendMock.mockClear();
      sendMock.mockResolvedValue(success);
      const next = line(305);
      await p.onDomMessage(next);
      await vi.advanceTimersByTimeAsync(100);
      expect(asked()).toEqual([next.text]);
      await vi.advanceTimersByTimeAsync(500);
      expect(asked()).toEqual([next.text, lines[3]!.text]);
      await vi.advanceTimersByTimeAsync(10_000);
      expect(asked()).toEqual([next.text, lines[3]!.text, lines[1]!.text, lines[0]!.text]);
      expect(vi.mocked(inject).mock.calls.map(([el]) => el)).toEqual([next, lines[3], lines[1], lines[0]].map((l) => l!.injectionTarget));
    });

    it('stops at the first refusal, and leaves alone a line the reader asked again', async () => {
      const p = reader();
      const lines = [1, 2, 3].map((n) => line(310 + n));
      sendMock.mockResolvedValue(refusal('network'));
      for (const l of lines) await p.onDomMessage(l);
      await vi.advanceTimersByTimeAsync(0);
      sendMock.mockResolvedValueOnce(success);
      // The retry button of the first line: the service answers it, then refuses again.
      (vi.mocked(showError).mock.calls[0]![2] as () => void)();
      await vi.advanceTimersByTimeAsync(30_000);
      expect(asked().slice(3)).toEqual([lines[0]!.text, lines[2]!.text]);
      sendMock.mockResolvedValue(success);
      await p.onDomMessage(line(314));
      await vi.advanceTimersByTimeAsync(30_000);
      // The third had its one more chance.
      expect(asked().slice(6)).toEqual([lines[1]!.text]);
    });

    it('sends no more than one while the service that answered goes silent', async () => {
      const p = reader();
      sendMock.mockResolvedValue(refusal('network'));
      for (const n of [1, 2, 3]) await p.onDomMessage(line(320 + n));
      await vi.advanceTimersByTimeAsync(0);
      sendMock.mockClear();
      sendMock.mockResolvedValueOnce(success).mockReturnValue(new Promise(() => undefined));
      await p.onDomMessage(line(324));
      await vi.advanceTimersByTimeAsync(15_000);
      expect(sendMock).toHaveBeenCalledTimes(2);
    });

    it.each(['channel_budget', 'saturated'])('keeps the chance of a line turned away before any service was asked (%s)', async (code) => {
      const p = reader();
      const kept = line(330);
      sendMock.mockResolvedValueOnce(refusal('network')).mockResolvedValueOnce(success).mockResolvedValueOnce(refusal(code)).mockResolvedValue(success);
      await p.onDomMessage(kept);
      await p.onDomMessage(line(331));
      await vi.advanceTimersByTimeAsync(5_000);
      expect(asked()).toHaveLength(3);
      await p.onDomMessage(line(332));
      await vi.advanceTimersByTimeAsync(5_000);
      expect(asked().slice(4)).toEqual([kept.text]);
    });

    it('still asks a line whose retry button failed too', async () => {
      const p = reader();
      const clicked = line(340);
      sendMock.mockResolvedValue(refusal('network'));
      await p.onDomMessage(clicked);
      await vi.advanceTimersByTimeAsync(0);
      (vi.mocked(showError).mock.calls[0]![2] as () => void)();
      await vi.advanceTimersByTimeAsync(0);
      sendMock.mockResolvedValue(success);
      await p.onDomMessage(line(341));
      await vi.advanceTimersByTimeAsync(5_000);
      expect(asked().slice(3)).toEqual([clicked.text]);
    });

    it.each(['empty', 'unsupported'])('still asks them when another line is refused for itself just after (%s)', async (code) => {
      const p = reader();
      const kept = line(345);
      sendMock.mockResolvedValueOnce(refusal('network')).mockResolvedValueOnce(success).mockResolvedValueOnce(refusal(code)).mockResolvedValue(success);
      // Turned away, then the service answers the next line, and the one after has no translation.
      await p.onDomMessage(kept);
      await p.onDomMessage(line(346));
      await p.onDomMessage(line(347));
      await vi.advanceTimersByTimeAsync(60_000);
      expect(asked().filter((t) => t === kept.text)).toHaveLength(2);
    });

    it.each(['unsupported', 'empty'])('goes on past a line refused for itself (%s)', async (code) => {
      const p = reader();
      const lines = [1, 2, 3].map((n) => line(340 + n));
      sendMock.mockResolvedValue(refusal('network'));
      for (const l of lines) await p.onDomMessage(l);
      await vi.advanceTimersByTimeAsync(0);
      sendMock.mockClear();
      // The service is back; the newest line asked again is one it cannot translate.
      sendMock.mockResolvedValueOnce(success).mockResolvedValueOnce(refusal(code)).mockResolvedValue(success);
      const next = line(344);
      await p.onDomMessage(next);
      await vi.advanceTimersByTimeAsync(10_000);
      expect(asked()).toEqual([next.text, lines[2]!.text, lines[1]!.text, lines[0]!.text]);
    });

    it('goes on when the reader asks again, meanwhile, a line refused for itself', async () => {
      const p = reader();
      const lines = [1, 2, 3].map((n) => line(350 + n));
      sendMock.mockResolvedValue(refusal('network'));
      for (const l of lines) await p.onDomMessage(l);
      await vi.advanceTimersByTimeAsync(0);
      sendMock.mockClear();
      sendMock.mockResolvedValueOnce(success).mockResolvedValueOnce(refusal('unsupported')).mockResolvedValue(success);
      await p.onDomMessage(line(354));
      (vi.mocked(showError).mock.calls[0]![2] as () => void)();
      await vi.advanceTimersByTimeAsync(10_000);
      expect(asked().slice(2)).toEqual(expect.arrayContaining([lines[2]!.text, lines[1]!.text]));
    });

    it('keeps the slow retry of a quiet chat when a line is refused for itself', async () => {
      const p = reader();
      const kept = line(348);
      sendMock.mockResolvedValueOnce(refusal('network')).mockResolvedValueOnce(refusal('empty')).mockResolvedValue(success);
      await p.onDomMessage(kept);
      await p.onDomMessage(line(349));
      await vi.advanceTimersByTimeAsync(60_000);
      expect(asked()).toContain(kept.text);
      expect(asked().filter((t) => t === kept.text)).toHaveLength(2);
    });

    it('sends nothing more once the reader keeps the chat on the device', async () => {
      const p = reader();
      sendMock.mockResolvedValueOnce(refusal('network')).mockResolvedValue(success);
      await p.onDomMessage(line(350));
      await p.onDomMessage(line(351));
      await vi.advanceTimersByTimeAsync(0);
      p.updateSettings({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false, localEnabled: false, engineMode: 'local-only' });
      await vi.advanceTimersByTimeAsync(10_000);
      expect(sendMock).toHaveBeenCalledTimes(2);
    });
  });
});

// A model that never answers left one pending line per message, holding its row,
// for the life of the page. The cloud path had a deadline; this one had none.
describe('TranslationPipeline, an on-device model that stalls', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    sendMock.mockReset();
    vi.mocked(showError).mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it('falls back once the engine gives up on it, and shows the failure', async () => {
    const { localEngine } = await import('./localEngine');
    Object.assign(localEngine, { present: () => true, isReady: () => true, translate: () => new Promise<string>((_, no) => setTimeout(() => no(new Error('local_timeout')), 20_000)) });
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: false, error: { code: 'no_provider', message: 'x' } } });
    const rowElement = document.createElement('div');
    rowElement.className = 'chat-line__message';
    const injectionTarget = document.createElement('span');
    injectionTarget.className = 'font-normal';
    injectionTarget.setAttribute('data-a-target', 'chat-message-text');
    injectionTarget.textContent = 'jestem tutaj dzisiaj wieczorem';
    rowElement.appendChild(injectionTarget);
    document.body.appendChild(rowElement);
    const p = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false });
    await p.onDomMessage({ rowElement, injectionTarget, id: 'stall', text: injectionTarget.textContent, channel: 'chan', username: 'u', isBot: false });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(showError).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(25_000);
    expect(showError).toHaveBeenCalledTimes(1);
  });
});

// Last in the file: it removes the model the setup installed, as in the extension, where the worker holds it.
// The question about the language comes before the translation: unanswered, the line was never sent.
it('translates a line whose language question the worker never answers', async () => {
  vi.useFakeTimers();
  setSyncLidPredictor(undefined);
  const unanswered = vi.fn();
  vi.stubGlobal('chrome', { runtime: { sendMessage: unanswered } });
  try {
    vi.mocked(inject).mockClear();
    sendMock.mockReset();
    sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: true, result: { translatedText: 'le jeu est amusant', detectedLang: 'de', provider: 'google', cached: false } } });
    const text = 'das spiel macht heute spass';
    const rowElement = document.createElement('div');
    rowElement.className = 'chat-line__message';
    const injectionTarget = rowElement.appendChild(document.createElement('span'));
    injectionTarget.className = 'font-normal';
    injectionTarget.setAttribute('data-a-target', 'chat-message-text');
    injectionTarget.textContent = text;
    document.body.appendChild(rowElement);
    const p = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false });
    void p.onDomMessage({ rowElement, injectionTarget, id: 'lid', text, channel: 'chan', username: 'user', isBot: false });
    await vi.advanceTimersByTimeAsync(4_900);
    expect(unanswered).toHaveBeenCalledWith({ type: 'lid.detect', text }, expect.any(Function));
    expect(sendMock).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(inject).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});
