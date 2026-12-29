/**
 * Runs in the PAGE's world (chrome.scripting, world: 'MAIN'), so it must stay
 * self-contained: no imports, no outer variables, it is sent as source text.
 *
 * For an editable message box only: a textarea is written from the content script
 * (content/composeUi). The content is selected and replaced by `insertText`, the
 * path a real keystroke takes, so an editor that keeps its own model sees it.
 * A custom emoji is an image YouTube reads back by its id, and typed text does not recreate it: the
 * images stay, and only the words around them are replaced. `text` holds one `[emote:n:name]` for
 * each (content/composeUi), in the order of the box.
 * YouTube's box was measured signed in on 2026-12-18 (an editable block), but this
 * function never ran against the real one.
 *
 * `box` is the mark of this very write (content/composeUi writeFromPage): gone, the text changed since or
 * the wait is over. It is taken before the words move, and given back when nothing did.
 *
 * Returns false when there is no box, when it no longer holds `before` or as many
 * custom emoji (the viewer typed on), or when the browser refused the insert: the caller then
 * falls back to a DOM write, then to the clipboard.
 */
export function writeToYouTubeComposer(text: string, before: string, box: string): boolean {
  const el = document.querySelector<HTMLElement>(`[data-kt-composer="${CSS.escape(box)}"]`);
  const sel = window.getSelection();
  if (!el || !sel || el.textContent !== before) return false;
  const parts = text.split(/\[emote:\d+:[^\]\s]+\]/);
  const emoji = el.querySelectorAll('img[data-emoji-id]');
  if (emoji.length !== parts.length - 1) return false;
  // Past the length limit YouTube wraps the end in a span: an edit across it can draw the images anew. Clipboard.
  if (emoji.length > 0 && el.querySelector('span')) return false;
  el.removeAttribute('data-kt-composer');
  el.focus();
  // Last stretch first: parts[i] goes before emoji i, the last part after the last one.
  for (let i = parts.length - 1; i >= 0; i--) {
    const range = document.createRange();
    range.selectNodeContents(el);
    const from = emoji[i - 1];
    const to = emoji[i];
    if (from) range.setStartAfter(from);
    if (to) range.setEndBefore(to);
    const part = parts[i] ?? '';
    // Nothing to see there: 'delete' would act as Backspace on the emoji before it.
    if (!part && emoji.length > 0 && !range.toString().trim()) continue;
    sel.removeAllRanges();
    sel.addRange(range);
    if (!(part ? document.execCommand('insertText', false, part) : document.execCommand('delete'))) {
      if (el.textContent === before) el.dataset.ktComposer = box;
      return false;
    }
  }
  if (emoji.length > 0) {
    sel.selectAllChildren(el);
    sel.collapseToEnd();
  }
  return true;
}
