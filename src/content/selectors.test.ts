import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildSyntheticId,
  extractEmoteNames,
  extractMessageText,
  extractDisplayName,
  extractUsername,
  findAllRows,
  findChatContainer,
  findChatPanel,
  findComposer,
  isShown,
  matchesMessageRow,
  pickInjectionTarget,
} from './selectors';
import { youtubeChat, emoji, messageRow, paidRow, roomMessage } from './youtubeFixtures';

/** Mount markup and return the first row it holds. */
function mount(html: string): Element {
  document.body.innerHTML = html;
  return findAllRows(document.body)[0]!;
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('rows', () => {
  it('counts the viewer messages and Super Chats, and leaves YouTube notices out', () => {
    document.body.innerHTML = youtubeChat(messageRow('hola') + roomMessage('Welcome to live chat!') + paidRow('gracias'));
    expect(findAllRows(document.body)).toHaveLength(2);
    const notice = document.querySelector('yt-live-chat-viewer-engagement-message-renderer')!;
    expect(matchesMessageRow(notice)).toBe(false);
    expect(matchesMessageRow(findAllRows(document.body)[0]!)).toBe(true);
  });

  // The name and the message are inline runs of `#content` (recon 2026-12-18): a translation
  // appended there stays on the line in the inline style.
  it('injects in the block that holds the name and the message', () => {
    const row = mount(youtubeChat(messageRow('hola', '@viewer-one')));
    const target = pickInjectionTarget(row);
    expect(target.id).toBe('content');
    expect(target.querySelector('#author-name')?.textContent).toBe('@viewer-one');
    expect(target.querySelector('#message')?.textContent).toBe('hola');
  });

  it('injects a Super Chat under its message, not in its header', () => {
    const row = mount(youtubeChat(paidRow('gracias')));
    const target = pickInjectionTarget(row);
    expect(target.id).toBe('content');
    expect(target.closest('#header')).toBeNull();
  });

  it('falls back to the row when it holds no content block', () => {
    const row = mount(youtubeChat(messageRow('hola')));
    row.querySelector('#content')!.removeAttribute('id');
    expect(pickInjectionTarget(row)).toBe(row);
  });
});

describe('extractMessageText', () => {
  it('reads the message without timestamp, name or badges', () => {
    expect(extractMessageText(mount(youtubeChat(messageRow('qué tal', '@viewer-one'))))).toBe('qué tal');
  });

  it('reads the text of a Super Chat, not its amount', () => {
    expect(extractMessageText(mount(youtubeChat(paidRow('muchas gracias', '@viewer-two', '$5.00'))))).toBe('muchas gracias');
  });

  it('keeps emoji out of a mixed message', () => {
    const row = mount(youtubeChat(messageRow('buenas', '@viewer-one', emoji('stayhome'))));
    expect(extractMessageText(row)).toBe('buenas');
  });

  // YouTube draws an emoji as an image between two runs of text: textContent glued the two
  // words into one ("holaamigo"), which the engine could not read.
  it('reads an emoji between two words as a space', () => {
    const row = mount(youtubeChat(messageRow('', '@viewer-one', `hola${emoji('😮')}amigo${emoji('stayhome')}qué tal`)));
    expect(extractMessageText(row)).toBe('hola amigo qué tal');
  });

  it('reads nothing from a message made only of emoji', () => {
    const row = mount(youtubeChat(messageRow('', '@viewer-one', emoji('stayhome') + emoji('😮'))));
    expect(extractMessageText(row)).toBe('');
  });

  // The greeting YouTube draws as a viewer's message, in the reader's YouTube language.
  it.each(['said hi', 'a dit bonjour'])('reads nothing from the greeting "%s"', (said) => {
    expect(extractMessageText(mount(youtubeChat(messageRow(said))))).toBe('');
  });

  it('still reads a message that only starts like the greeting', () => {
    expect(extractMessageText(mount(youtubeChat(messageRow('said hi to everyone'))))).toBe('said hi to everyone');
  });

  it('never reads our own translation back', () => {
    const row = mount(youtubeChat(messageRow('hola')));
    pickInjectionTarget(row).insertAdjacentHTML('beforeend', '<div class="kt-translation"><span id="message">hello</span></div>');
    expect(extractMessageText(row)).toBe('hola');
  });
});

describe('extractUsername', () => {
  it('reads the handle without its @, in lower case', () => {
    expect(extractUsername(mount(youtubeChat(messageRow('x', '@Viewer-One'))))).toBe('viewer-one');
  });

  it('leaves the badges nested in the name out', () => {
    const row = mount(youtubeChat(messageRow('x', '@viewer-one')));
    row.querySelector('#chip-badges')!.textContent = 'Moderator';
    expect(extractUsername(row)).toBe('viewer-one');
  });

  it('reads the author of a Super Chat and of an emoji-only message', () => {
    expect(extractUsername(mount(youtubeChat(paidRow('x', '@viewer-two'))))).toBe('viewer-two');
    expect(extractUsername(mount(youtubeChat(messageRow('', '@viewer-three', emoji()))))).toBe('viewer-three');
  });
});

describe('findChatContainer', () => {
  it('finds the scroller of the list', () => {
    document.body.innerHTML = youtubeChat(messageRow('a'));
    expect(findChatContainer(document)?.id).toBe('item-scroller');
  });

  // Chat not rendered yet: returning null keeps the caller polling instead of
  // binding to an element that will never receive a message.
  it('returns null while the list holds no message', () => {
    document.body.innerHTML = youtubeChat(roomMessage('Welcome to live chat!'));
    expect(findChatContainer(document)).toBeNull();
  });

  it('prefers the list on screen over a hidden one holding rows', () => {
    document.body.innerHTML = `<div style="display:none">${youtubeChat(messageRow('old'))}</div>${youtubeChat(messageRow('new'))}`;
    expect(findChatContainer(document)?.textContent).toContain('new');
  });

  // The watch page around the chat iframe: no list, nothing to bind to.
  it('finds neither list nor panel on a page without a chat', () => {
    document.body.innerHTML = '<ytd-live-chat-frame><div id="chatframe"></div></ytd-live-chat-frame>';
    expect(findChatContainer(document)).toBeNull();
    expect(findChatPanel(document)).toBeNull();
  });
});

describe('findChatPanel', () => {
  it('takes the chat holding the messages', () => {
    document.body.innerHTML = `<div style="display:none"><yt-live-chat-renderer data-which="dead"></yt-live-chat-renderer></div>${youtubeChat(messageRow('hello'))}`;
    expect(findChatPanel(document)?.querySelector('yt-live-chat-item-list-renderer #item-scroller')).not.toBeNull();
  });

  it('still finds the only panel when the chat has no messages yet', () => {
    document.body.innerHTML = youtubeChat('');
    expect(findChatPanel(document)?.tagName).toBe('YT-LIVE-CHAT-RENDERER');
  });
});

describe('findComposer', () => {
  it('finds nothing for a signed-out viewer', () => {
    document.body.innerHTML = youtubeChat(messageRow('a'));
    expect(findComposer()).toBeNull();
  });

  it('finds the message box of a signed-in viewer', () => {
    document.body.innerHTML = youtubeChat(messageRow('a'), { composer: true });
    const box = findComposer();
    expect(box?.getAttribute('contenteditable')).toBe('');
    expect(box?.parentElement?.tagName).toBe('YT-LIVE-CHAT-TEXT-INPUT-FIELD-RENDERER');
  });

  it('takes neither a locked box nor an editable element elsewhere for the message box', () => {
    document.body.innerHTML =
      '<yt-live-chat-text-input-field-renderer><div id="input" contenteditable="false"></div></yt-live-chat-text-input-field-renderer>' +
      '<textarea></textarea><div id="input" contenteditable="true"></div>';
    expect(findComposer()).toBeNull();
  });
});

describe('buildSyntheticId', () => {
  // The same words twice from the same viewer are two messages: both must be translated,
  // not the second dropped as already seen.
  it('tells apart two rows with the same author and text', () => {
    document.body.innerHTML = youtubeChat(messageRow('666', '@viewer-one') + messageRow('666', '@viewer-one'));
    const [a, b] = findAllRows(document.body);
    expect(buildSyntheticId(a!, '', '666')).not.toBe(buildSyntheticId(b!, '', '666'));
    expect(buildSyntheticId(a!, '', '666')).toBe(buildSyntheticId(a!, '', '666'));
  });

  it('changes when the text of the same row changes', () => {
    const row = mount(youtubeChat(messageRow('a')));
    expect(buildSyntheticId(row, '', 'a')).not.toBe(buildSyntheticId(row, '', 'b'));
  });
});

// The two container watchers ask this twice a second while the chat runs.
// Asked through boxes, each question forced a layout of a page the chat keeps
// dirty; computed style answers it without one.
describe('isShown', () => {
  it('asks computed style, not geometry, where the browser can', () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    const check = vi.fn(() => false);
    const rects = vi.spyOn(el, 'getClientRects');
    Object.assign(el, { checkVisibility: check });
    expect(isShown(el)).toBe(false);
    expect(check).toHaveBeenCalledTimes(1);
    expect(rects).not.toHaveBeenCalled();
    el.remove();
  });

  it('falls back on the box count elsewhere', () => {
    const el = document.createElement('div');
    // The DOM this suite runs on has checkVisibility; Firefox before 106 does not.
    Object.assign(el, { checkVisibility: undefined });
    const rects = vi.spyOn(el, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
    expect(isShown(el)).toBe(true);
    expect(rects).toHaveBeenCalledTimes(1);
  });
});

// Chat add-ons put a character nobody sees at the end of a message, so that the same words can be sent twice.
describe('characters nobody sees', () => {
  const read = (text: string): string => extractMessageText(mount(youtubeChat(messageRow(text))));

  it('are not part of the message', () => {
    for (const mark of ['\u{E0000}', '\u034F', '\u200B', '\u2060', '\u00AD']) {
      expect(read(`KEKW ${mark}`)).toBe('KEKW');
      expect(read(`ca${mark}sino`)).toBe('casino');
      expect(read(mark)).toBe('');
    }
  });

  it('stay where they make an emoji or a Persian word', () => {
    for (const text of ['🏳️‍🌈', '🏴󠁧󠁢󠁥󠁮󠁧󠁿', 'می‌خوام']) expect(read(text)).toBe(text);
  });
});

describe('extractEmoteNames', () => {
  it('names the emoji of the message as YouTube does, not the badge beside the author', () => {
    const row = mount(youtubeChat(messageRow('hola', '@viewer-one', emoji('stayhome') + emoji('hand-pink-waving'))));
    row.querySelector('#chat-badges')!.innerHTML = '<img alt="Moderator">';
    expect(extractEmoteNames(row)).toEqual(['stayhome', ':stayhome:', 'hand-pink-waving', ':hand-pink-waving:']);
    expect(extractEmoteNames(mount(youtubeChat(messageRow('hola'))))).toEqual([]);
  });

  it('gives a standard emoji as its character alone, not as the words YouTube shows on it', () => {
    const row = mount(youtubeChat(messageRow('hola', '@viewer-one', emoji('🔥').replace(':🔥:', ':fire:'))));
    expect(extractEmoteNames(row)).toEqual(['🔥']);
  });

  it('names those of a Super Chat', () => {
    const row = mount(youtubeChat(paidRow('gracias')));
    row.querySelector('#message')!.insertAdjacentHTML('beforeend', emoji('stayhome'));
    expect(extractEmoteNames(row)).toContain('stayhome');
  });
});

describe('extractDisplayName', () => {
  it('reads the author with their capitals, which the name used to compare has lost, without the at sign', () => {
    const row = mount(youtubeChat(messageRow('hola', '@BlueMoon')));
    expect(extractUsername(row)).toBe('bluemoon');
    expect(extractDisplayName(row)).toBe('BlueMoon');
  });

  it('leaves out the badges drawn in the same box', () => {
    const row = mount(youtubeChat(messageRow('hola', '@BlueMoon')));
    row.querySelector('#chip-badges')!.textContent = 'Verified';
    expect(extractDisplayName(row)).toBe('BlueMoon');
  });
});
