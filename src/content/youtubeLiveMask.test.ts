import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { bottomRow, youtubeChat, mentionRow, messageRow } from './youtubeFixtures';

// The capture tool (test/e2e/youtube_live.py) screenshots a real room: this runs its masking on an
// invented chat, offline. NAMES are made up; none may survive.
const mask = (0, eval)(`(${readFileSync(resolve(process.cwd(), 'test/e2e/youtube-mask.js'), 'utf8')})`) as () => void;

// The masking the tool had before notices were covered: the control that must leak.
const OLD_MASK = (0, eval)(`(() => { for (const s of document.querySelectorAll('.webcast-chatroom [data-index] span, .webcast-chatroom [data-index] a')) {
  if (s.closest('[class*="kt-"]') || s.children.length) continue; const t = s.textContent.trim();
  if (/[：:]$/.test(t)) s.textContent = '***：'; else if (/^@/.test(t)) s.textContent = '@***'; } })`) as () => void;

const NAMES = ['路人甲号', '张三丰', '李四光', '被提到的人'] as const;

function page(): void {
  const noticeLoose = `<div class="webcast-chatroom___item webcast-chatroom___bottom_message" data-id="1"><span class="v8LY0gZF">${NAMES[1]}</span><span>来了</span></div>`;
  const noticeOneSpan = `<div class="webcast-chatroom___item webcast-chatroom___bottom_message" data-id="2"><span>${NAMES[2]}：为主播点赞了</span></div>`;
  document.body.innerHTML = youtubeChat(
    messageRow('hello', NAMES[0]) + mentionRow('hi', NAMES[3], NAMES[0]),
    { bottom: bottomRow('like', NAMES[1]) + noticeLoose + noticeOneSpan },
  );
}

const shown = (): string => document.body.textContent ?? '';

describe('youtube_live masking', () => {
  beforeEach(page);

  it('the old masking leaves names in the notices (control)', () => {
    OLD_MASK();
    expect(NAMES.filter((n) => shown().includes(n)).length).toBeGreaterThan(0);
    expect(shown()).toContain(NAMES[1]);
    expect(shown()).toContain(NAMES[2]);
  });

  it('the new masking leaves no name, and keeps what the notices said', () => {
    mask();
    for (const n of NAMES) expect(shown()).not.toContain(n);
    expect(shown()).toContain('为主播点赞了');
    expect(shown()).toContain('来了');
    expect(shown()).toContain('hello');
  });
});
