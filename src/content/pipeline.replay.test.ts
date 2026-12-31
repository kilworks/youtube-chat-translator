import { expect, it, vi } from 'vitest';

const { sendMock } = vi.hoisted(() => ({ sendMock: vi.fn() }));
vi.mock('~/shared/messages', () => ({ send: sendMock }));

import { TranslationPipeline } from './pipeline';
import { defaultSettings } from '~/shared/settings';

// YouTube has no replay chat: a line its author repeats in a live row is a repeat, not asked again.
it('a line repeated by its author in a live row is not asked again', async () => {
  sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: false, error: { code: 'x', message: 'x' } } });
  const pipeline = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false });
  const line = async (id: string) => {
    const rowElement = document.createElement('div');
    rowElement.id = 'ChwKGkNLdGVzdHJvd000001';
    const injectionTarget = rowElement.appendChild(document.createElement('div'));
    const words = injectionTarget.appendChild(document.createElement('span'));
    words.setAttribute('data-a-target', 'chat-message-text');
    words.textContent = 'これはテストメッセージです';
    document.body.append(rowElement);
    await pipeline.onDomMessage({ rowElement, injectionTarget, id, text: 'これはテストメッセージです', channel: 'chan', username: 'ana', isBot: false });
  };
  await line('a');
  sendMock.mockClear();
  await line('b');
  expect(sendMock.mock.calls.some((c) => c[0]?.type === 'translate')).toBe(false);
});

// A moderator removes the line, its author says it again: the first one no longer shows a translation.
it('a line repeated after its first copy was deleted is asked again', async () => {
  sendMock.mockResolvedValue({ type: 'translate.result', payload: { ok: false, error: { code: 'x', message: 'x' } } });
  const pipeline = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false });
  const line = async (id: string) => {
    const rowElement = document.body.appendChild(document.createElement('yt-live-chat-text-message-renderer'));
    const injectionTarget = rowElement.appendChild(document.createElement('div'));
    const words = injectionTarget.appendChild(document.createElement('span'));
    words.setAttribute('data-a-target', 'chat-message-text');
    words.textContent = 'これはテストメッセージです';
    await pipeline.onDomMessage({ rowElement, injectionTarget, id, text: 'これはテストメッセージです', channel: 'chan', username: 'eve', isBot: false });
    return rowElement;
  };
  (await line('a')).setAttribute('is-deleted', '');
  sendMock.mockClear();
  await line('b');
  expect(sendMock.mock.calls.some((c) => c[0]?.type === 'translate')).toBe(true);
});

it('a line deleted while its answer is on the way gets no translation, its words still on screen', async () => {
  let answer: (v: unknown) => void = () => undefined;
  sendMock.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
  const pipeline = new TranslationPipeline({ ...defaultSettings(), enabled: true, targetLang: 'fr', pauseWhenHidden: false });
  const rowElement = document.createElement('yt-live-chat-text-message-renderer');
  document.body.replaceChildren(rowElement);
  const injectionTarget = rowElement.appendChild(document.createElement('div'));
  const words = injectionTarget.appendChild(document.createElement('span'));
  words.setAttribute('data-a-target', 'chat-message-text');
  words.textContent = 'これはテストメッセージです';
  await pipeline.onDomMessage({ rowElement, injectionTarget, id: 'd', text: 'これはテストメッセージです', channel: 'chan', username: 'mia', isBot: false });
  rowElement.setAttribute('is-deleted', '');
  answer({ type: 'translate.result', payload: { ok: true, result: { translatedText: 'ceci est un message', detectedLang: 'ja', provider: 'google', cached: false } } });
  await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setTimeout(r, 0));
  expect(rowElement.querySelector('.kt-translation')).toBeNull();
});
