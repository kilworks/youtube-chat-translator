import { afterEach, describe, expect, it, vi } from 'vitest';
import { writeToYouTubeComposer } from './youtubeWrite';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('writing into the YouTube message box', () => {
  it('replaces the content of an editable box through insertText', () => {
    document.body.innerHTML =
      '<div class="webcast-chatroom___input-container"><div contenteditable="true">autre</div>' +
      '<div contenteditable="true" data-kt-composer="b">你好</div></div>';
    const box = document.querySelector('[data-kt-composer]')!;
    // The browser's insertText replaces the selection; the test DOM has none, so it stands in.
    const exec = vi.fn((cmd: string, _ui: boolean, text: string) => {
      const range = window.getSelection()!.getRangeAt(0);
      range.deleteContents();
      range.insertNode(document.createTextNode(text));
      return cmd === 'insertText';
    });
    Object.defineProperty(document, 'execCommand', { value: exec, configurable: true });

    expect(writeToYouTubeComposer('hello', '你好', 'b')).toBe(true);

    expect(exec).toHaveBeenCalledWith('insertText', false, 'hello');
    expect(box.textContent).toBe('hello');
  });

  it('leaves the box alone when it no longer holds the text that was translated', () => {
    document.body.innerHTML = '<div contenteditable="true" data-kt-composer="b">你好 再见</div>';
    const exec = vi.fn(() => true);
    Object.defineProperty(document, 'execCommand', { value: exec, configurable: true });
    expect(writeToYouTubeComposer('hello', '你好', 'b')).toBe(false);
    expect(exec).not.toHaveBeenCalled();
  });

  const withEmoji = (html: string): HTMLElement => {
    document.body.innerHTML = `<div contenteditable="true" data-kt-composer="b">${html}</div>`;
    const value = (cmd: string, _ui?: boolean, text = ''): boolean => {
      const range = window.getSelection()!.getRangeAt(0);
      // As in Chromium: nothing visible selected, 'delete' is a Backspace.
      if (cmd === 'delete' && !range.toString().trim()) range.startContainer.childNodes[range.startOffset - 1]?.remove();
      range.deleteContents();
      if (cmd === 'insertText') range.insertNode(document.createTextNode(text));
      return true;
    };
    Object.defineProperty(document, 'execCommand', { value, configurable: true });
    return document.querySelector<HTMLElement>('[data-kt-composer]')!;
  };
  const drawn = (el: HTMLElement): string => [...el.childNodes].map((n) => (n instanceof HTMLImageElement ? `<${n.alt}>` : n.textContent)).join('');

  it('replaces the words around the custom emoji and leaves their images in the box', () => {
    const box = withEmoji('<img alt="wave" data-emoji-id="UC/a">hola <img alt="heart" data-emoji-id="UC/b"> amigos');
    const images = [...box.querySelectorAll('img')];
    expect(writeToYouTubeComposer('[emote:0::_wave:] hello friends [emote:1::_heart:]', 'hola  amigos', 'b')).toBe(true);
    expect(drawn(box)).toBe('<wave> hello friends <heart>');
    expect([...box.querySelectorAll('img')]).toEqual(images);
  });

  it('leaves the box alone when an emoji was added or removed since', () => {
    const box = withEmoji('hola <img alt="heart" data-emoji-id="UC/b">');
    expect(writeToYouTubeComposer('hello', 'hola ', 'b')).toBe(false);
    expect(drawn(box)).toBe('hola <heart>');
  });

  it.each(['', ' '])('keeps the last emoji when only "%s" follows it', (after) => {
    const box = withEmoji('hola <img alt="heart" data-emoji-id="UC/b">');
    box.append(document.createTextNode(after));
    expect(writeToYouTubeComposer('hello [emote:0::_heart:]', `hola ${after}`, 'b')).toBe(true);
    expect(drawn(box).trim()).toBe('hello <heart>');
  });

  it.each([
    'hola <span id="overflow-text">mundo <img alt="heart" data-emoji-id="UC/b"></span>',
    'hola <img alt="heart" data-emoji-id="UC/b"><span id="overflow-text">mundo </span>',
  ])('leaves a box with emoji alone past the length limit: %s', (html) => {
    const box = withEmoji(html);
    const before = box.innerHTML;
    expect(writeToYouTubeComposer('hello world [emote:0::_heart:]', 'hola mundo ', 'b')).toBe(false);
    expect(box.innerHTML).toBe(before);
  });

  it('leaves a box whose mark was withdrawn, or is another write’s', () => {
    document.body.innerHTML = '<div contenteditable="true" data-kt-composer="b">bonjour</div>';
    const exec = vi.fn(() => true);
    Object.defineProperty(document, 'execCommand', { value: exec, configurable: true });
    expect(writeToYouTubeComposer('hello', 'bonjour', 'older')).toBe(false);
    expect(exec).not.toHaveBeenCalled();
  });

  it('answers false without throwing when the page has no message box', () => {
    document.body.innerHTML = '<div class="Iz6UoXRy">需先登录，才能开始聊天</div>';
    expect(writeToYouTubeComposer('hello', '', 'b')).toBe(false);
  });
});
