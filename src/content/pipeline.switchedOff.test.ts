/**
 * Switched off, the worker knows before the tab does: a line that arrives in between is answered
 * "disabled". That is the reader's choice, not a failed translation.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultSettings } from '~/shared/settings';
import { TranslationPipeline } from './pipeline';

afterEach(() => vi.unstubAllGlobals());

describe('a line the worker answers "disabled"', () => {
  it('shows no failure, and is left unread for when translation is back', async () => {
    let asked = 0;
    vi.stubGlobal('chrome', {
      runtime: {
        lastError: undefined,
        sendMessage: (m: { type: string }, reply: (r: unknown) => void) => {
          if (m.type !== 'translate') return reply({ type: 'ack' });
          asked++;
          reply({ type: 'translate.result', payload: { ok: false, error: { code: 'disabled', message: 'Extension disabled' } } });
        },
      },
    });
    const pipeline = new TranslationPipeline({ ...defaultSettings(), targetLang: 'de', localEnabled: false });
    // A row both sites read their words from.
    document.body.innerHTML = '<div data-index="0" class="chat-line__message" data-kt-id="line"><span class="font-normal" data-a-target="chat-message-text">hola amigos como estan todos</span></div>';
    const row = document.body.firstElementChild as HTMLElement;
    await pipeline.onDomMessage({ rowElement: row, injectionTarget: row, id: 'line', text: 'hola amigos como estan todos', channel: 'somechannel', username: 'someone', isBot: false });
    // The request is not awaited by onDomMessage: let the answer land.
    await new Promise((r) => setTimeout(r, 50));
    expect(asked).toBe(1);
    expect(row.textContent).toBe('hola amigos como estan todos');
    expect(row.querySelector('.kt-error, .kt-retry, .kt-loading')).toBeNull();
    expect(row.hasAttribute('data-kt-id')).toBe(false);
  });

  it('the same for the second request of a line the engine handed back', async () => {
    const asked: string[] = [];
    vi.stubGlobal('chrome', {
      runtime: {
        lastError: undefined,
        sendMessage: (m: { type: string; payload?: { text: string } }, reply: (r: unknown) => void) => {
          if (m.type !== 'translate') return reply({ type: 'ack' });
          asked.push(m.payload!.text);
          // First the line unchanged, then off: the second request is the flattened line.
          const payload =
            asked.length === 1
              ? { ok: true, result: { messageId: 'm', translatedText: m.payload!.text, detectedLang: 'es', provider: 'google', cached: false } }
              : { ok: false, error: { code: 'disabled', message: 'Extension disabled' } };
          reply({ type: 'translate.result', payload });
        },
      },
    });
    const pipeline = new TranslationPipeline({ ...defaultSettings(), targetLang: 'de', localEnabled: false });
    const text = 'muuuuy biennnnn amigos queridooos';
    document.body.innerHTML = `<div data-index="0" class="chat-line__message" data-kt-id="line"><span class="font-normal" data-a-target="chat-message-text">${text}</span></div>`;
    const row = document.body.firstElementChild as HTMLElement;
    await pipeline.onDomMessage({ rowElement: row, injectionTarget: row, id: 'line', text, channel: 'somechannel', username: 'another', isBot: false });
    await new Promise((r) => setTimeout(r, 50));
    expect(asked).toHaveLength(2);
    expect(row.textContent).toBe(text);
    expect(row.hasAttribute('title')).toBe(false);
    expect(row.hasAttribute('data-kt-id')).toBe(false);
  });
});
