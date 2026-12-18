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
    rowElement.className = 'webcast-chatroom___item';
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
