/** Closer than this to the end counts as reading the newest message (a wheel notch is about 100 px). */
const SLACK_PX = 30;

/**
 * Keeps the chat on its newest message when translations change the height of the list.
 *
 * Measured live on 2026-12-14: after a language change the list grew by 340 px, YouTube took the
 * reader for someone who had scrolled up, and held every new message behind "1 条新消息".
 * Going up past the slack is the reader's move and wins, going down to the end takes it up again.
 * Reaching the end on the way up is the browser shortening the list, which decides nothing, and
 * so is a move down that comes with a new height: the browser keeping the visible lines in place
 * while the translations above come back before those below (gate, 4 runs in 8 under load).
 */
export function followBottom(list: HTMLElement): () => void {
  const atEnd = (): boolean => list.scrollHeight - list.scrollTop - list.clientHeight <= SLACK_PX;
  let following = atEnd();
  let top = list.scrollTop;
  let height = list.scrollHeight;
  const onScroll = (): void => {
    const before = top;
    const sameHeight = list.scrollHeight === height;
    top = list.scrollTop;
    height = list.scrollHeight;
    if (top > before && sameHeight && atEnd()) following = true;
    else if (top < before && !atEnd()) following = false;
  };
  // Records the browser's own move too when not following: the scroll it fires later decides nothing.
  const resize = new ResizeObserver(() => {
    if (following) list.scrollTop = list.scrollHeight;
    top = list.scrollTop;
    height = list.scrollHeight;
  });
  list.addEventListener('scroll', onScroll, { passive: true });
  for (const part of [list, ...list.children]) resize.observe(part);
  return () => {
    list.removeEventListener('scroll', onScroll);
    resize.disconnect();
  };
}
