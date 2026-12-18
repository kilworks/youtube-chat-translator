import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { messageRow, paidRow, youtubeChat } from './youtubeFixtures';

// The capture tool (test/e2e/youtube_live.py) screenshots a real chat: this runs its masking on an
// invented one, offline. NAMES are made up; none may survive.
const mask = (0, eval)(`(${readFileSync(resolve(process.cwd(), 'test/e2e/youtube-mask.js'), 'utf8')})`) as () => void;

const NAMES = ['@passer-by', 'Old Style Name', '@张三丰', '@quoted.viewer'] as const;

it('leaves no viewer name in a capture, and keeps what they said', () => {
  document.body.innerHTML = youtubeChat(
    messageRow('hello', NAMES[0]) + messageRow(`${NAMES[3]} hi there`, NAMES[1]) + paidRow('thanks', NAMES[2]),
  );
  document.querySelector('#content')!.insertAdjacentHTML('beforeend', `<div class="kt-translation">${NAMES[3]} bonjour</div>`);
  const shown = (): string => document.body.textContent ?? '';
  for (const n of NAMES) expect(shown()).toContain(n);
  mask();
  for (const n of NAMES) expect(shown()).not.toContain(n.replace('@', ''));
  for (const said of ['hello', 'hi there', 'thanks', 'bonjour']) expect(shown()).toContain(said);
});
