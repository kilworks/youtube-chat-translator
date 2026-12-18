/**
 * Runs in the PAGE's world (chrome.scripting, world: 'MAIN'), so it must stay
 * self-contained: no imports, no outer variables, it is sent as source text.
 *
 * For an editable message box only: a textarea is written from the content script
 * (content/composeUi). The content is selected and replaced by `insertText`, the
 * path a real keystroke takes, so an editor that keeps its own model sees it.
 * YouTube's box was measured signed in on 2026-12-18 (an editable block), but this
 * function never ran against the real one.
 *
 * Returns false when there is no box, when it no longer holds `before` (the viewer typed
 * on), or when the browser refused the insert: the caller then falls back to a DOM write,
 * then to the clipboard.
 */
export function writeToYouTubeComposer(text: string, before: string): boolean {
  const el = document.querySelector<HTMLElement>('[data-kt-composer]');
  const sel = window.getSelection();
  if (!el || !sel || el.textContent !== before) return false;
  el.focus();
  const range = document.createRange();
  range.selectNodeContents(el);
  sel.removeAllRanges();
  sel.addRange(range);
  return document.execCommand('insertText', false, text);
}
